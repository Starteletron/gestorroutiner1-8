import { Fragment, useMemo, useState } from "react";
import { format } from "date-fns";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { FileSignature, HandCoins, History, Paperclip, Search, Undo2, X } from "lucide-react";
import ReceivableTitlePaymentsSheet from "./ReceivableTitlePaymentsSheet";
import { cn } from "@/lib/utils";
import type { SaleReceivable } from "@/hooks/useSaleReceivables";
import type { ManualReceivable, ReceivedReceipt } from "@/hooks/useManualReceivables";
import { resolvePaymentLabel } from "@/lib/payment-methods";
import {
  advanceReceiptMatchesNote, isAdvanceReceipt, receiptPaymentLabel, type AdvanceReceipt,
} from "@/lib/advance-receipts";
import AdvanceReceiptInfo from "./AdvanceReceiptInfo";
import {
  filterReceivableRows, isOverdue, receivableStatus, receivableTotals,
  type ReceivableKind, type ReceivableRow, type ReceivableStatus,
} from "@/lib/receivables";

/** Título da lista: venda a prazo, título lançado no financeiro ou nota de expedição. */
export interface Note extends ReceivableRow {
  kind: ReceivableKind;
  label: string;
  /** Unidade (empresa) de origem do título — usada no consolidado. */
  unitId?: string | null;
  sale?: SaleReceivable;
  title?: ManualReceivable;
}

const brl = (v: number) => (Number(v) || 0).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const brDate = (value?: string | null) => (value ? format(new Date(`${String(value).slice(0, 10)}T12:00:00`), "dd/MM/yyyy") : "—");
const NF_LABEL: Record<string, string> = { a_faturar: "A faturar", emitida: "NF emitida", cancelada: "NF cancelada" };
const CONTRACT_TYPE: Record<string, string> = { convenio: "Convênio", venda: "Venda", compra: "Compra" };

const STATUS_META: Record<ReceivableStatus, { label: string; className: string }> = {
  aberto: { label: "Em aberto", className: "border-amber-500/40 bg-amber-500/10 text-amber-600 dark:text-amber-400" },
  vencido: { label: "Vencido", className: "border-destructive/40 bg-destructive/10 text-destructive" },
  parcial: { label: "Parcial", className: "border-blue-500/40 bg-blue-500/10 text-blue-600 dark:text-blue-400" },
  recebido: { label: "Recebido", className: "border-emerald-500/40 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400" },
  cancelado: { label: "Cancelado", className: "border-border bg-muted text-muted-foreground" },
};

/** Número/identificação do documento do título, quando existir. */
const docNumber = (n: Note): string | null => {
  if (n.kind === "sale") {
    if (n.sale?.sale_number) return `Venda #${n.sale.sale_number}`;
    if (n.sale?.order_numero) return `OS ${n.sale.order_numero}`;
    return null;
  }
  if (n.kind === "manual") {
    if (n.title?.numero_nota) return `Doc. ${n.title.numero_nota}`;
    return null;
  }
  return n.label || null;
};

const Line = ({ label, children }: { label: string; children: React.ReactNode }) => (
  <p><span className="text-muted-foreground">{label}: </span>{children}</p>
);
const Heading = ({ children }: { children: React.ReactNode }) => (
  <p className="font-medium text-muted-foreground uppercase tracking-wide text-[10px] pt-1">{children}</p>
);

const Totals = ({ notas, today, testId }: { notas: Note[]; today: string; testId?: string }) => {
  const t = receivableTotals(notas, today);
  const pago = notas.reduce((sum, n) => sum + Math.round(n.pago * 100), 0) / 100;
  return (
    <div className="grid grid-cols-3 gap-2 text-xs" data-testid={testId}>
      <div className="rounded-lg border border-border bg-card p-2.5">
        <p className="text-muted-foreground text-[10px] uppercase tracking-wide">Em aberto</p>
        <p className="mt-0.5 font-semibold tabular-nums text-amber-600 dark:text-amber-400">{brl(t.saldo)}</p>
      </div>
      <div className="rounded-lg border border-border bg-card p-2.5">
        <p className="text-muted-foreground text-[10px] uppercase tracking-wide">Vencido</p>
        <p className="mt-0.5 font-semibold tabular-nums text-destructive">{brl(t.vencido)}</p>
      </div>
      <div className="rounded-lg border border-border bg-card p-2.5">
        <p className="text-muted-foreground text-[10px] uppercase tracking-wide">Já recebido</p>
        <p className="mt-0.5 font-semibold tabular-nums text-emerald-600 dark:text-emerald-400">{brl(pago)}</p>
      </div>
    </div>
  );
};

const NoteDetails = ({ n, advances = [] }: { n: Note; advances?: AdvanceReceipt[] }) => {
  const s = n.sale;
  const t = n.title;
  const linkedAdvances = advances.filter((a) => advanceReceiptMatchesNote(a, n));
  const advanceBlock = linkedAdvances.length > 0 ? (
    <div className="space-y-1.5">
      <Heading>Pagamentos com utilização de adiantamento</Heading>
      {linkedAdvances.map((a) => <AdvanceReceiptInfo key={a.id} receipt={a} />)}
    </div>
  ) : null;
  if (t) {
    return (
      <div className="space-y-1 text-[11px]">
        {t.descricao_servico && <Line label="Serviço">{t.descricao_servico}</Line>}
        {t.data_servico && <Line label="Data do serviço">{brDate(t.data_servico)}</Line>}
        <Line label="Vencimento">{brDate(t.data_vencimento)}</Line>
        {t.forma_pagamento && <Line label="Forma prevista">{t.forma_pagamento}</Line>}
        {t.nf_status && NF_LABEL[t.nf_status] && <Line label="Nota fiscal">{NF_LABEL[t.nf_status]}{t.numero_nota ? ` nº ${t.numero_nota}` : ""}</Line>}
        {t.pago > 0 && <Line label="Já recebido"><span className="text-emerald-600 dark:text-emerald-400">{brl(t.pago)}</span></Line>}
        <Line label="Contrato">{t.contract ? `${t.contract.contract_number} · ${t.contract.title}` : "sem contrato vinculado"}</Line>
        {t.customer_document && <Line label="CPF/CNPJ">{t.customer_document}</Line>}
        {t.customer_phone && <Line label="Telefone">{t.customer_phone}</Line>}
        {t.observacao && <><Heading>Observações</Heading><p className="whitespace-pre-line">{t.observacao}</p></>}
        {advanceBlock}
      </div>
    );
  }
  if (!s) return null;
  const c = s.contract;
  const ex = s.contract_execution;
  return (
    <div className="grid gap-4 text-[11px] md:grid-cols-3">
      <div className="space-y-1">
        <Heading>Venda</Heading>
        <Line label="Data">{format(new Date(s.created_at), "dd/MM/yyyy HH:mm")}</Line>
        {s.payment_method && <Line label="Forma">{resolvePaymentLabel(s.payment_method)}</Line>}
        {s.customer_document && <Line label="CPF/CNPJ">{s.customer_document}</Line>}
        {s.customer_phone && <Line label="Telefone">{s.customer_phone}</Line>}
        {s.customer_email && <Line label="E-mail"><span className="break-all">{s.customer_email}</span></Line>}
        {s.company_name && <Line label="Empresa">{s.company_name}</Line>}
        {s.notes && <Line label="Obs">{s.notes}</Line>}
      </div>
      {c && (
        <div className="space-y-1">
          <Heading>Contrato</Heading>
          <p className="font-medium">{c.contract_number} · {c.title}</p>
          <Line label="Tipo">{CONTRACT_TYPE[c.contract_type] || c.contract_type}</Line>
          <Line label="Situação">{c.status}</Line>
          <Line label="Vigência">{brDate(c.start_date)}{c.end_date ? ` a ${brDate(c.end_date)}` : " · sem término"}</Line>
          <Line label="Valor contratado">{brl(c.total)}</Line>
          <Line label="Prazo">{c.payment_term_days} dia(s){c.installments > 1 ? ` · ${c.installments} parcelas` : ""}</Line>
          {c.expected_payment_method && <Line label="Forma prevista">{resolvePaymentLabel(c.expected_payment_method)}</Line>}
          {c.payment_condition && <Line label="Condição">{c.payment_condition}</Line>}
          {c.responsible_name && <Line label="Responsável">{c.responsible_name}</Line>}
          {c.document_name && <Line label="Documento">{c.document_name}</Line>}
          {c.notes && <Line label="Obs. contrato">{c.notes}</Line>}
        </div>
      )}
      {ex && (
        <div className="space-y-1">
          <Heading>Execução do contrato</Heading>
          <Line label="Realizada em">{brDate(ex.performed_at)}</Line>
          {ex.description && <Line label="Descrição">{ex.description}</Line>}
          <Line label="Valor executado">{brl(ex.total)}</Line>
          {(ex.discount > 0 || ex.surcharge > 0) && <p className="text-muted-foreground">Desconto {brl(ex.discount)} · Acréscimo {brl(ex.surcharge)}</p>}
        </div>
      )}
      <div className="space-y-1">
        <Heading>Recebimentos desta venda</Heading>
        {(s.payments ?? []).length === 0 && <p className="text-muted-foreground">Nenhum recebimento ainda</p>}
        {(s.payments ?? []).map((p) => (
          <div key={p.id} className="flex items-center justify-between gap-2">
            <span className="text-muted-foreground">{brDate(p.data_pagamento)}{p.forma_pagamento ? ` · ${resolvePaymentLabel(p.forma_pagamento)}` : ""}</span>
            <span className="flex items-center gap-1.5 shrink-0">
              <span className="text-emerald-600 dark:text-emerald-400">{brl(Number(p.valor))}</span>
              {p.comprovante_url && (
                <a href={p.comprovante_url} target="_blank" rel="noreferrer" title="Ver comprovante" className="text-muted-foreground hover:text-foreground"><Paperclip className="h-3 w-3" /></a>
              )}
            </span>
          </div>
        ))}
      </div>
      {advanceBlock}
    </div>
  );
};

interface Props {
  /** Nome do contrato ou do cliente clicado na lista. */
  titulo: string;
  /** Número do contrato, quando a linha clicada é um contrato. */
  contractNumber?: string | null;
  /** Títulos em aberto do contrato ou do cliente, já com os filtros da tela. */
  notas: Note[];
  /** Recebimentos do cliente no período mostrado na tela. */
  receipts: (ReceivedReceipt | AdvanceReceipt)[];
  /** Utilizações de adiantamento do cliente (para vincular aos títulos). */
  advances?: AdvanceReceipt[];
  receiptLabel: string;
  today: string;
  onClose: () => void;
  onBaixar: (note: Note) => void;
  onEstornar: (receipt: ReceivedReceipt) => void;
}

/** Aba lateral: ao clicar num contrato, lista as lavagens dele para dar baixa; num cliente sem contrato, os movimentos dele. */
const ReceivableClientSheet = ({ titulo, contractNumber = null, notas: shownNotes, receipts: shownReceipts, advances = [], receiptLabel, today, onClose, onBaixar, onEstornar }: Props) => {
  const isContract = !!contractNumber;
  // Pesquisa interna: independente por cliente/contrato (o componente é remontado por chave a cada grupo aberto).
  const [query, setQuery] = useState("");
  // Título aberto no histórico de pagamentos (clique na linha ou no botão "Ver pagamentos").
  const [payingNote, setPayingNote] = useState<Note | null>(null);
  const filteredNotes = useMemo(() => filterReceivableRows(shownNotes, query), [shownNotes, query]);
  const searching = query.trim().length > 0;

  return (
    <>
    <Sheet open onOpenChange={(o) => !o && onClose()}>
      <SheetContent className="w-full sm:w-[94vw] sm:max-w-6xl overflow-y-auto pb-24 sm:pb-8">
        <SheetHeader className="pr-6 text-left">
          <SheetTitle className="flex items-center gap-2 text-base sm:text-lg">
            {isContract ? <FileSignature className="h-5 w-5 shrink-0" /> : <HandCoins className="h-5 w-5 shrink-0" />}
            <span className="min-w-0 break-words">{titulo}</span>
          </SheetTitle>
          <SheetDescription>
            {isContract ? `Contrato ${contractNumber} · títulos e baixas` : "Movimentos do cliente em contas a receber"}
          </SheetDescription>
        </SheetHeader>

        <div className="mt-4 space-y-4">
          <Totals notas={shownNotes} today={today} testId="cliente-resumo" />

          <section aria-label="Títulos em aberto" className="space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-medium">
                {isContract ? "Títulos do contrato" : "Títulos do cliente"} ({searching ? `${filteredNotes.length} de ${shownNotes.length}` : shownNotes.length})
              </h3>
            </div>

            {/* Pesquisa interna dos títulos deste cliente/contrato */}
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Buscar título por descrição, número, vencimento ou valor..."
                aria-label={`Buscar títulos de ${titulo}`}
                data-testid="titulo-busca-interna"
                className="h-10 pl-9 pr-9 text-sm"
              />
              {searching && (
                <button
                  type="button"
                  onClick={() => setQuery("")}
                  aria-label="Limpar pesquisa de títulos"
                  className="absolute right-2 top-1/2 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
                >
                  <X className="h-4 w-4" />
                </button>
              )}
            </div>

            {shownNotes.length === 0 && (
              <p className="rounded-lg border border-dashed border-border p-4 text-center text-xs text-muted-foreground">
                Nenhum título em aberto com os filtros atuais.
              </p>
            )}

            {shownNotes.length > 0 && filteredNotes.length === 0 && (
              <div className="rounded-lg border border-dashed border-border p-6 text-center" role="status">
                <p className="text-sm font-medium text-foreground">Nenhum título encontrado</p>
                <p className="mt-1 text-xs text-muted-foreground">
                  Nenhum título de {titulo} corresponde a “{query.trim()}”. Limpe a pesquisa para ver todos os títulos.
                </p>
                <Button variant="outline" size="sm" className="mt-3 h-8 text-xs" onClick={() => setQuery("")}>
                  <X className="mr-1 h-3.5 w-3.5" /> Limpar pesquisa
                </Button>
              </div>
            )}

            {/* Desktop / tablet: tabela completa */}
            {filteredNotes.length > 0 && (
              <div className="hidden rounded-lg border border-border overflow-hidden md:block">
                <Table aria-label="Títulos em aberto" className="min-w-[960px] text-xs [&_th]:px-3 [&_td]:px-3 [&_td]:py-3">
                  <TableHeader className="bg-muted/50">
                    <TableRow>
                      <TableHead>Título / Cliente</TableHead>
                      <TableHead>Emissão / Vencimento</TableHead>
                      <TableHead>Serviços</TableHead>
                      <TableHead>Situação</TableHead>
                      <TableHead className="text-right">Valor original</TableHead>
                      <TableHead className="text-right">Recebido</TableHead>
                      <TableHead className="text-right">Saldo</TableHead>
                      <TableHead className="text-right">Ações</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {filteredNotes.map((n) => {
                      const overdue = isOverdue(n, today);
                      const status = receivableStatus(n, today);
                      const meta = STATUS_META[status];
                      const c = n.sale?.contract || n.title?.contract;
                      const doc = docNumber(n);
                      return (
                        <Fragment key={`${n.kind}-${n.id}`}>
                          <TableRow
                            className={cn("align-top cursor-pointer transition-colors hover:bg-muted/40", overdue && "bg-destructive/[0.04]")}
                            onClick={() => setPayingNote(n)}
                            title="Clique para ver como este título foi pago"
                          >
                            <TableCell className="min-w-[190px] align-top">
                              <p className="font-semibold">{n.label}</p>
                              {doc && doc !== n.label && <p className="mt-0.5 text-[11px] text-muted-foreground">{doc}</p>}
                              <p className="mt-1 text-muted-foreground">{n.cliente}</p>
                              {n.sale?.order_placa && <Badge variant="outline" className="mt-1 text-[10px] font-mono">{n.sale.order_placa}</Badge>}
                              {c && !isContract && <p className="mt-1 text-muted-foreground">Contrato {c.contract_number}</p>}
                            </TableCell>
                            <TableCell className="whitespace-nowrap align-top">
                              <p className="text-muted-foreground">Emissão {brDate(n.date)}</p>
                              {n.due && (
                                <p className={cn("mt-1 text-[11px]", overdue ? "font-medium text-destructive" : "text-muted-foreground")}>
                                  Venc. {brDate(n.due)}{overdue ? " · atrasado" : ""}
                                </p>
                              )}
                            </TableCell>
                            <TableCell className="min-w-[230px] align-top">
                              {(n.sale?.items ?? []).map((it) => <div key={it.id} className="flex justify-between gap-3 mb-1"><span>{it.quantity}x {it.product_name}</span><span className="whitespace-nowrap text-muted-foreground">{brl(Number(it.total))}</span></div>)}
                              {!n.sale?.items?.length && <p>{n.title?.descricao_servico || "Sem itens registrados"}</p>}
                              {(Number(n.sale?.discount) || 0) > 0 && <p className="text-muted-foreground">Desconto: {brl(Number(n.sale?.discount))}</p>}
                            </TableCell>
                            <TableCell className="align-top">
                              <Badge variant="outline" className={cn("text-[10px] whitespace-nowrap", meta.className)}>{meta.label}</Badge>
                              {n.title?.nf_status && NF_LABEL[n.title.nf_status] && <p className="mt-1 text-muted-foreground">{n.title.nf_status === "emitida" && n.title.numero_nota ? `NF ${n.title.numero_nota}` : NF_LABEL[n.title.nf_status]}</p>}
                            </TableCell>
                            <TableCell className="text-right whitespace-nowrap align-top tabular-nums">{brl(n.total)}</TableCell>
                            <TableCell className="text-right whitespace-nowrap align-top tabular-nums text-emerald-600 dark:text-emerald-400">{brl(n.pago)}</TableCell>
                            <TableCell className={cn("text-right whitespace-nowrap align-top font-semibold tabular-nums", overdue ? "text-destructive" : "text-amber-600 dark:text-amber-400")}>{brl(n.saldo)}</TableCell>
                            <TableCell className="text-right align-top">
                              <div className="flex flex-col items-end gap-1">
                                <Button
                                  size="sm"
                                  variant="ghost"
                                  className="h-7 text-[11px]"
                                  aria-label={`Ver pagamentos de ${n.label}`}
                                  onClick={(e) => { e.stopPropagation(); setPayingNote(n); }}
                                >
                                  <History className="h-3 w-3 mr-1" /> Ver pagamentos
                                </Button>
                                {n.kind !== "nf" && (
                                  <Button
                                    size="sm"
                                    variant="outline"
                                    className="h-7 text-[11px]"
                                    aria-label={`Baixar ${n.label}`}
                                    onClick={(e) => { e.stopPropagation(); onBaixar(n); }}
                                  >
                                    <HandCoins className="h-3 w-3 mr-1" /> Baixar
                                  </Button>
                                )}
                              </div>
                            </TableCell>
                          </TableRow>
                          {(n.sale || n.title) && <TableRow className="bg-muted/20"><TableCell colSpan={8}><NoteDetails n={n} advances={advances} /></TableCell></TableRow>}
                        </Fragment>
                      );
                    })}
                  </TableBody>
                </Table>
              </div>
            )}

            {/* Celular: cartões */}
            {filteredNotes.length > 0 && (
              <div className="space-y-2 md:hidden">
                {filteredNotes.map((n) => {
                  const overdue = isOverdue(n, today);
                  const status = receivableStatus(n, today);
                  const meta = STATUS_META[status];
                  const doc = docNumber(n);
                  return (
                    <div
                      key={`${n.kind}-${n.id}`}
                      className={cn(
                        "rounded-xl border border-border bg-card p-3 shadow-sm",
                        overdue && "border-destructive/40 bg-destructive/[0.03]",
                      )}
                      onClick={() => setPayingNote(n)}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="truncate text-sm font-semibold">{n.label}</p>
                          {doc && doc !== n.label && <p className="text-[11px] text-muted-foreground">{doc}</p>}
                          <p className="mt-0.5 truncate text-[11px] text-muted-foreground">{n.cliente}</p>
                        </div>
                        <Badge variant="outline" className={cn("shrink-0 text-[10px]", meta.className)}>{meta.label}</Badge>
                      </div>

                      <div className="mt-2 grid grid-cols-2 gap-x-3 gap-y-1 text-[11px]">
                        <p className="text-muted-foreground">Emissão: <span className="text-foreground">{brDate(n.date)}</span></p>
                        <p className={cn("text-muted-foreground", overdue && "text-destructive")}>
                          Venc.: <span className={cn(overdue ? "font-medium text-destructive" : "text-foreground")}>{brDate(n.due)}</span>
                        </p>
                      </div>

                      <div className="mt-2 grid grid-cols-3 gap-2 rounded-lg bg-muted/40 p-2 text-[11px]">
                        <div>
                          <p className="text-muted-foreground">Original</p>
                          <p className="font-medium tabular-nums">{brl(n.total)}</p>
                        </div>
                        <div>
                          <p className="text-muted-foreground">Recebido</p>
                          <p className="font-medium tabular-nums text-emerald-600 dark:text-emerald-400">{brl(n.pago)}</p>
                        </div>
                        <div>
                          <p className="text-muted-foreground">Saldo</p>
                          <p className={cn("font-semibold tabular-nums", overdue ? "text-destructive" : "text-amber-600 dark:text-amber-400")}>{brl(n.saldo)}</p>
                        </div>
                      </div>

                      <div className="mt-2 grid grid-cols-2 gap-2">
                        <Button
                          size="sm"
                          variant="ghost"
                          className="h-8 text-xs"
                          aria-label={`Ver pagamentos de ${n.label}`}
                          onClick={(e) => { e.stopPropagation(); setPayingNote(n); }}
                        >
                          <History className="mr-1 h-3.5 w-3.5" /> Pagamentos
                        </Button>
                        {n.kind !== "nf" && (
                          <Button
                            size="sm"
                            variant="outline"
                            className="h-8 text-xs"
                            aria-label={`Baixar ${n.label}`}
                            onClick={(e) => { e.stopPropagation(); onBaixar(n); }}
                          >
                            <HandCoins className="mr-1 h-3.5 w-3.5" /> Baixar
                          </Button>
                        )}
                      </div>

                      {(() => {
                        const linked = advances.filter((a) => advanceReceiptMatchesNote(a, n));
                        if (!linked.length) return null;
                        return (
                          <div className="mt-2 space-y-1.5 rounded-lg border border-violet-500/30 bg-violet-500/[0.04] p-2">
                            <p className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
                              Pago com adiantamento
                            </p>
                            {linked.map((a) => <AdvanceReceiptInfo key={a.id} receipt={a} compact />)}
                          </div>
                        );
                      })()}
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          <section aria-label="Recebimentos" className="space-y-2">
            <h3 className="text-sm font-medium">Recebimentos {receiptLabel} ({shownReceipts.length})</h3>
            {shownReceipts.length === 0 && <p className="text-xs text-muted-foreground">Nenhum recebimento {receiptLabel}.</p>}
            {shownReceipts.length > 0 && <div className="rounded-lg border border-border overflow-hidden">
              <Table aria-label="Histórico de recebimentos" className="min-w-[600px] text-xs">
                <TableHeader className="bg-muted/50"><TableRow><TableHead>Movimento / Cliente</TableHead><TableHead>Data</TableHead><TableHead>Forma de pagamento</TableHead><TableHead className="text-right">Valor</TableHead><TableHead className="text-right">Ações</TableHead></TableRow></TableHeader>
                <TableBody>{shownReceipts.map((r) => <TableRow key={`${r.kind}-${r.id}`} className="align-top">
                  <TableCell>
                    {isAdvanceReceipt(r) ? (
                      <AdvanceReceiptInfo receipt={r} />
                    ) : (
                      <p className="font-medium">{r.descricao}{isContract ? ` · ${r.cliente}` : ""}</p>
                    )}
                  </TableCell>
                  <TableCell className="whitespace-nowrap">{brDate(r.data)}</TableCell>
                  <TableCell>
                    {isAdvanceReceipt(r) ? (
                      <Badge variant="outline" className="border-violet-500/40 bg-violet-500/10 text-[10px] text-violet-700 dark:text-violet-300">
                        {receiptPaymentLabel(r.forma)}
                      </Badge>
                    ) : (
                      r.forma ? resolvePaymentLabel(r.forma) : "—"
                    )}
                  </TableCell>
                  <TableCell className="text-right whitespace-nowrap font-medium tabular-nums text-emerald-600 dark:text-emerald-400">{brl(r.valor)}</TableCell>
                  <TableCell className="text-right">
                    {isAdvanceReceipt(r) ? (
                      <span className="text-[10px] text-muted-foreground">Adiantamento</span>
                    ) : (
                      <Button size="sm" variant="outline" className="h-7 text-[11px]" aria-label={`Estornar ${r.descricao}`} onClick={() => onEstornar(r)}><Undo2 className="h-3 w-3 mr-1" /> Estornar</Button>
                    )}
                  </TableCell>
                </TableRow>)}</TableBody>
              </Table>
            </div>}
          </section>
        </div>
      </SheetContent>
    </Sheet>
    {payingNote && (
      <ReceivableTitlePaymentsSheet
        note={payingNote}
        advances={advances}
        today={today}
        onClose={() => setPayingNote(null)}
      />
    )}
    </>
  );
};

export default ReceivableClientSheet;
