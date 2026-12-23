import { useMemo, useState } from "react";
import { format } from "date-fns";
import { Coins, History, Paperclip, Search, UserRound, X } from "lucide-react";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { cn } from "@/lib/utils";
import { advanceReceiptMatchesNote, type AdvanceReceipt } from "@/lib/advance-receipts";
import { isOverdue, receivableStatus, type ReceivableStatus } from "@/lib/receivables";
import {
  filterTitlePayments,
  isAdvanceForma,
  summarizeTitlePayments,
} from "@/lib/receivable-payments";
import { useTitleAdvanceReceipts, useTitlePayments } from "@/hooks/useTitlePayments";
import AdvanceReceiptInfo from "./AdvanceReceiptInfo";
import type { Note } from "./ReceivableClientSheet";

const brl = (v: number) => (Number(v) || 0).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const brDate = (value?: string | null) =>
  value ? format(new Date(`${String(value).slice(0, 10)}T12:00:00`), "dd/MM/yyyy") : "—";

const STATUS_META: Record<ReceivableStatus, { label: string; className: string }> = {
  aberto: { label: "Em aberto", className: "border-amber-500/40 bg-amber-500/10 text-amber-600 dark:text-amber-400" },
  vencido: { label: "Vencido", className: "border-destructive/40 bg-destructive/10 text-destructive" },
  parcial: { label: "Parcial", className: "border-blue-500/40 bg-blue-500/10 text-blue-600 dark:text-blue-400" },
  recebido: { label: "Recebido", className: "border-emerald-500/40 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400" },
  cancelado: { label: "Cancelado", className: "border-border bg-muted text-muted-foreground" },
};

interface Props {
  note: Note;
  /** Utilizações de adiantamento do cliente (para rastrear pagamentos feitos com crédito). */
  advances: AdvanceReceipt[];
  today: string;
  onClose: () => void;
}

/** Histórico de pagamentos de um título do Contas a Receber (somente leitura). */
const ReceivableTitlePaymentsSheet = ({ note, advances, today, onClose }: Props) => {
  const [query, setQuery] = useState("");
  const [de, setDe] = useState("");
  const [ate, setAte] = useState("");

  const companyId = note.unitId || note.sale?.company_id || note.title?.company_id || "";

  // Utilizações de adiantamento que pagaram este título (todas as datas, direto dos registros originais).
  const matchTarget = useMemo(
    () => ({
      kind: note.kind,
      cliente: note.cliente,
      label: note.label,
      sale: note.sale
        ? {
            sale_number: note.sale.sale_number,
            order_numero: note.sale.order_numero,
            customer_document: note.sale.customer_document,
          }
        : null,
      title: note.title
        ? {
            numero_nota: note.title.numero_nota,
            descricao: note.title.descricao,
            customer_document: note.title.customer_document,
          }
        : null,
    }),
    [note],
  );
  const { data: fetchedAdvances = [] } = useTitleAdvanceReceipts(companyId, matchTarget, true);
  const linkedAdvances = useMemo(() => {
    const map = new Map<string, AdvanceReceipt>();
    advances.filter((a) => advanceReceiptMatchesNote(a, note)).forEach((a) => map.set(a.id, a));
    fetchedAdvances.forEach((a) => map.set(a.id, a));
    return [...map.values()];
  }, [advances, fetchedAdvances, note]);
  const target = useMemo(
    () => ({
      kind: note.kind,
      id: note.id,
      companyId,
      salePayments: note.sale?.payments,
      manual: note.title
        ? {
            descricao: note.title.descricao,
            data_vencimento: note.title.data_vencimento,
            reference_type: note.title.reference_type,
          }
        : undefined,
    }),
    [note, companyId],
  );

  const { data: payments = [], isLoading, error } = useTitlePayments(target, linkedAdvances);

  const filtered = useMemo(
    () => filterTitlePayments(payments, query, de, ate),
    [payments, query, de, ate],
  );
  const summary = useMemo(
    () => summarizeTitlePayments(payments, note.total, note.saldo),
    [payments, note.total, note.saldo],
  );

  const status = receivableStatus(note, today);
  const meta = STATUS_META[status];
  const overdue = isOverdue(note, today);
  const hasFilter = !!(query || de || ate);

  return (
    <Sheet open onOpenChange={(o) => !o && onClose()}>
      <SheetContent className="w-full sm:w-[94vw] sm:max-w-4xl overflow-y-auto pb-24 sm:pb-8">
        <SheetHeader className="pr-6 text-left">
          <SheetTitle className="flex items-center gap-2 text-base sm:text-lg">
            <History className="h-5 w-5 shrink-0" />
            <span className="min-w-0 break-words">Pagamentos do título</span>
          </SheetTitle>
          <SheetDescription className="break-words">
            {note.label} · {note.cliente}
          </SheetDescription>
        </SheetHeader>

        <div className="mt-4 space-y-4">
          {/* Identificação e situação do título */}
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="outline" className={cn("text-[10px]", meta.className)}>{meta.label}</Badge>
            {note.due && (
              <span className={cn("text-[11px]", overdue ? "font-medium text-destructive" : "text-muted-foreground")}>
                Vencimento {brDate(note.due)}{overdue ? " · atrasado" : ""}
              </span>
            )}
            {note.date && <span className="text-[11px] text-muted-foreground">Emissão {brDate(note.date)}</span>}
          </div>

          {/* Resumo financeiro do título */}
          <div className="grid grid-cols-2 gap-2 text-xs sm:grid-cols-4">
            <div className="rounded-lg border border-border bg-card p-2.5">
              <p className="text-[10px] uppercase tracking-wide text-muted-foreground">Valor original</p>
              <p className="mt-0.5 font-semibold tabular-nums">{brl(summary.original)}</p>
            </div>
            <div className="rounded-lg border border-border bg-card p-2.5">
              <p className="text-[10px] uppercase tracking-wide text-muted-foreground">Recebido</p>
              <p className="mt-0.5 font-semibold tabular-nums text-emerald-600 dark:text-emerald-400">{brl(summary.recebido)}</p>
              <p className="mt-0.5 text-[10px] text-muted-foreground">
                {summary.quantidade} pagamento(s)
                {summary.quantidadeAdiantamento > 0 ? ` · ${summary.quantidadeAdiantamento} por adiantamento` : ""}
              </p>
            </div>
            <div className="rounded-lg border border-border bg-card p-2.5">
              <p className="text-[10px] uppercase tracking-wide text-muted-foreground">Saldo em aberto</p>
              <p className={cn("mt-0.5 font-semibold tabular-nums", overdue ? "text-destructive" : "text-amber-600 dark:text-amber-400")}>
                {brl(summary.saldo)}
              </p>
            </div>
            <div className="rounded-lg border border-border bg-card p-2.5">
              <p className="text-[10px] uppercase tracking-wide text-muted-foreground">Por adiantamento</p>
              <p className="mt-0.5 font-semibold tabular-nums text-violet-700 dark:text-violet-300">{brl(summary.recebidoAdiantamento)}</p>
              <p className="mt-0.5 text-[10px] text-muted-foreground">não é nova entrada de caixa</p>
            </div>
          </div>

          {/* Filtros do histórico */}
          <div className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_150px_150px_auto] sm:items-center">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Buscar por forma, descrição, responsável ou valor..."
                aria-label="Buscar pagamentos do título"
                className="h-10 pl-9 pr-9 text-sm"
              />
              {query && (
                <button
                  type="button"
                  onClick={() => setQuery("")}
                  aria-label="Limpar pesquisa de pagamentos"
                  className="absolute right-2 top-1/2 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
                >
                  <X className="h-4 w-4" />
                </button>
              )}
            </div>
            <Input type="date" className="h-10 text-sm" value={de} max={ate || undefined} onChange={(e) => setDe(e.target.value)} aria-label="Pago a partir de" />
            <Input type="date" className="h-10 text-sm" value={ate} min={de || undefined} onChange={(e) => setAte(e.target.value)} aria-label="Pago até" />
            {hasFilter && (
              <Button variant="ghost" size="sm" className="h-10 text-xs" onClick={() => { setQuery(""); setDe(""); setAte(""); }}>
                <X className="mr-1 h-4 w-4" /> Limpar
              </Button>
            )}
          </div>

          {error && (
            <p role="alert" className="text-xs text-destructive">
              Não foi possível carregar os pagamentos deste título. Atualize a página para tentar de novo.
            </p>
          )}

          {/* Tabela de pagamentos — desktop / tablet */}
          <div className="hidden rounded-lg border border-border overflow-hidden md:block">
            <Table aria-label="Pagamentos do título" className="min-w-[720px] text-xs [&_th]:px-3 [&_td]:px-3 [&_td]:py-3">
              <TableHeader className="bg-muted/50">
                <TableRow>
                  <TableHead>Data</TableHead>
                  <TableHead>Forma de pagamento</TableHead>
                  <TableHead>Detalhamento</TableHead>
                  <TableHead>Responsável</TableHead>
                  <TableHead className="text-right">Valor</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {isLoading && (
                  <TableRow><TableCell colSpan={5} className="py-8 text-center text-muted-foreground">Carregando pagamentos...</TableCell></TableRow>
                )}
                {!isLoading && filtered.length === 0 && (
                  <TableRow>
                    <TableCell colSpan={5} className="py-8 text-center text-muted-foreground">
                      {payments.length === 0
                        ? "Nenhum pagamento registrado para este título."
                        : "Nenhum pagamento encontrado com estes filtros."}
                    </TableCell>
                  </TableRow>
                )}
                {filtered.map((p) => (
                  <TableRow key={`${p.kind}-${p.id}`} className={cn("align-top", p.estornado && "opacity-60")}>
                    <TableCell className="whitespace-nowrap">{brDate(p.data)}</TableCell>
                    <TableCell>
                      <Badge
                        variant="outline"
                        className={cn(
                          "text-[10px] whitespace-nowrap",
                          (p.kind === "advance" || isAdvanceForma(p.forma)) &&
                            "border-violet-500/40 bg-violet-500/10 text-violet-700 dark:text-violet-300",
                        )}
                      >
                        {p.formaLabel}
                      </Badge>
                      {p.estornado && <p className="mt-1 text-[10px] text-destructive">Estornado</p>}
                    </TableCell>
                    <TableCell className="min-w-[220px]">
                      {p.advance ? (
                        <AdvanceReceiptInfo receipt={p.advance} compact />
                      ) : (
                        <>
                          {p.descricao && <p>{p.descricao}</p>}
                          {p.observacao && <p className="mt-0.5 whitespace-pre-line text-muted-foreground">{p.observacao}</p>}
                        </>
                      )}
                    </TableCell>
                    <TableCell className="whitespace-nowrap text-muted-foreground">
                      {p.responsavel ? (
                        <span className="inline-flex items-center gap-1"><UserRound className="h-3 w-3" /> {p.responsavel}</span>
                      ) : "—"}
                    </TableCell>
                    <TableCell className="text-right whitespace-nowrap align-top">
                      <span className={cn("font-medium tabular-nums", p.estornado ? "text-muted-foreground line-through" : "text-emerald-600 dark:text-emerald-400")}>
                        {brl(p.valor)}
                      </span>
                      {p.comprovanteUrl && /^https?:/.test(p.comprovanteUrl) && (
                        <a href={p.comprovanteUrl} target="_blank" rel="noreferrer" title="Ver comprovante" className="ml-1.5 inline-flex text-muted-foreground hover:text-foreground">
                          <Paperclip className="h-3.5 w-3.5" />
                        </a>
                      )}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>

          {/* Pagamentos — celular */}
          <div className="space-y-2 md:hidden">
            {isLoading && <p className="py-8 text-center text-sm text-muted-foreground">Carregando pagamentos...</p>}
            {!isLoading && filtered.length === 0 && (
              <p className="rounded-xl border border-dashed border-border py-8 text-center text-sm text-muted-foreground">
                {payments.length === 0 ? "Nenhum pagamento registrado para este título." : "Nenhum pagamento encontrado com estes filtros."}
              </p>
            )}
            {filtered.map((p) => (
              <div key={`${p.kind}-${p.id}`} className={cn("rounded-xl border border-border bg-card p-3 shadow-sm", p.estornado && "opacity-60")}>
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-sm font-semibold">{brDate(p.data)}</p>
                    <p className="mt-0.5 text-[11px] text-muted-foreground">{p.formaLabel}{p.estornado ? " · estornado" : ""}</p>
                  </div>
                  <p className={cn("shrink-0 text-sm font-semibold tabular-nums", p.estornado ? "text-muted-foreground line-through" : "text-emerald-600 dark:text-emerald-400")}>
                    {brl(p.valor)}
                  </p>
                </div>
                {p.advance ? (
                  <AdvanceReceiptInfo receipt={p.advance} compact className="mt-2" />
                ) : (
                  <>
                    {p.descricao && <p className="mt-2 text-[11px]">{p.descricao}</p>}
                    {p.observacao && <p className="mt-1 whitespace-pre-line text-[11px] text-muted-foreground">{p.observacao}</p>}
                  </>
                )}
                <div className="mt-2 flex items-center justify-between gap-2 text-[11px] text-muted-foreground">
                  <span className="inline-flex items-center gap-1">
                    {p.responsavel ? <><UserRound className="h-3 w-3" /> {p.responsavel}</> : "—"}
                  </span>
                  {p.comprovanteUrl && /^https?:/.test(p.comprovanteUrl) && (
                    <a href={p.comprovanteUrl} target="_blank" rel="noreferrer" title="Ver comprovante" className="text-muted-foreground hover:text-foreground">
                      <Paperclip className="h-3.5 w-3.5" />
                    </a>
                  )}
                </div>
              </div>
            ))}
          </div>

          {summary.recebidoAdiantamento > 0 && (
            <p className="flex items-start gap-1.5 rounded-lg border border-violet-500/30 bg-violet-500/[0.04] p-2.5 text-[11px] text-muted-foreground">
              <Coins className="mt-0.5 h-3.5 w-3.5 shrink-0 text-violet-600 dark:text-violet-300" />
              Os pagamentos com Utilização de Adiantamento não geram nova entrada de caixa ou banco: o dinheiro já foi recebido quando o adiantamento foi registrado.
            </p>
          )}
        </div>
      </SheetContent>
    </Sheet>
  );
};

export default ReceivableTitlePaymentsSheet;
