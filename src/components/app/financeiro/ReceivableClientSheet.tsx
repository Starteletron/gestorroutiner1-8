import { Fragment } from "react";
import { format } from "date-fns";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { FileSignature, HandCoins, Paperclip, Undo2 } from "lucide-react";
import { cn } from "@/lib/utils";
import type { SaleReceivable } from "@/hooks/useSaleReceivables";
import type { ManualReceivable, ReceivedReceipt } from "@/hooks/useManualReceivables";
import { resolvePaymentLabel } from "@/lib/payment-methods";
import { isOverdue, receivableTotals, type ReceivableKind, type ReceivableRow } from "@/lib/receivables";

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
      <div className="rounded-md border border-border p-2"><p className="text-muted-foreground text-[10px]">Em aberto</p><p className="font-semibold text-amber-500">{brl(t.saldo)}</p></div>
      <div className="rounded-md border border-border p-2"><p className="text-muted-foreground text-[10px]">Vencido</p><p className="font-semibold text-destructive">{brl(t.vencido)}</p></div>
      <div className="rounded-md border border-border p-2"><p className="text-muted-foreground text-[10px]">Já recebido</p><p className="font-semibold text-emerald-500">{brl(pago)}</p></div>
    </div>
  );
};

const NoteDetails = ({ n }: { n: Note }) => {
  const s = n.sale;
  const t = n.title;
  if (t) {
    return (
      <div className="space-y-1 text-[11px]">
        {t.descricao_servico && <Line label="Serviço">{t.descricao_servico}</Line>}
        {t.data_servico && <Line label="Data do serviço">{brDate(t.data_servico)}</Line>}
        <Line label="Vencimento">{brDate(t.data_vencimento)}</Line>
        {t.forma_pagamento && <Line label="Forma prevista">{t.forma_pagamento}</Line>}
        {t.nf_status && NF_LABEL[t.nf_status] && <Line label="Nota fiscal">{NF_LABEL[t.nf_status]}{t.numero_nota ? ` nº ${t.numero_nota}` : ""}</Line>}
        {t.pago > 0 && <Line label="Já recebido"><span className="text-emerald-500">{brl(t.pago)}</span></Line>}
        <Line label="Contrato">{t.contract ? `${t.contract.contract_number} · ${t.contract.title}` : "sem contrato vinculado"}</Line>
        {t.customer_document && <Line label="CPF/CNPJ">{t.customer_document}</Line>}
        {t.customer_phone && <Line label="Telefone">{t.customer_phone}</Line>}
        {t.observacao && <><Heading>Observações</Heading><p className="whitespace-pre-line">{t.observacao}</p></>}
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
            <span className="text-emerald-500">{brl(Number(p.valor))}</span>
            {p.comprovante_url && (
              <a href={p.comprovante_url} target="_blank" rel="noreferrer" title="Ver comprovante" className="text-muted-foreground hover:text-foreground"><Paperclip className="h-3 w-3" /></a>
            )}
          </span>
        </div>
      ))}
      </div>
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
  receipts: ReceivedReceipt[];
  receiptLabel: string;
  today: string;
  onClose: () => void;
  onBaixar: (note: Note) => void;
  onEstornar: (receipt: ReceivedReceipt) => void;
}

/** Aba lateral: ao clicar num contrato, lista as lavagens dele para dar baixa; num cliente sem contrato, os movimentos dele. */
const ReceivableClientSheet = ({ titulo, contractNumber = null, notas: shownNotes, receipts: shownReceipts, receiptLabel, today, onClose, onBaixar, onEstornar }: Props) => {
  const isContract = !!contractNumber;

  return (
    <Sheet open onOpenChange={(o) => !o && onClose()}>
      <SheetContent className="w-full sm:w-[94vw] sm:max-w-6xl overflow-y-auto">
        <SheetHeader className="pr-6 text-left">
          <SheetTitle className="flex items-center gap-2">{isContract ? <FileSignature className="h-5 w-5" /> : <HandCoins className="h-5 w-5" />}{titulo}</SheetTitle>
          <SheetDescription>
            {isContract ? `Contrato ${contractNumber} · lavagens efetuadas e baixas` : "Movimentos do cliente em contas a receber"}
          </SheetDescription>
        </SheetHeader>

        <div className="mt-4 space-y-4">
          <Totals notas={shownNotes} today={today} testId="cliente-resumo" />

          <>
              <section aria-label="Títulos em aberto" className="space-y-2">
                <h3 className="text-sm font-medium">{isContract ? "Lavagens efetuadas em aberto" : "Em aberto"} ({shownNotes.length})</h3>
                {shownNotes.length === 0 && <p className="text-xs text-muted-foreground">Nenhum título em aberto com os filtros atuais.</p>}
                {shownNotes.length > 0 && <div className="rounded-lg border border-border overflow-hidden">
                  <Table aria-label="Lavagens e títulos em aberto" className="min-w-[960px] text-xs [&_th]:px-3 [&_td]:px-3 [&_td]:py-3">
                    <TableHeader className="bg-muted/50">
                      <TableRow>
                        <TableHead>Lavagem / Cliente</TableHead>
                        <TableHead>Data / Vencimento</TableHead>
                        <TableHead>Serviços</TableHead>
                        <TableHead>Situação</TableHead>
                        <TableHead className="text-right">Total</TableHead>
                        <TableHead className="text-right">Recebido</TableHead>
                        <TableHead className="text-right">Saldo</TableHead>
                        <TableHead className="text-right">Ações</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {shownNotes.map((n) => {
                        const overdue = isOverdue(n, today);
                        const c = n.sale?.contract || n.title?.contract;
                        return (
                          <Fragment key={`${n.kind}-${n.id}`}>
                            <TableRow className="align-top">
                              <TableCell className="min-w-[180px] align-top">
                                <p className="font-semibold">{n.label}</p>
                                <p className="mt-1 text-muted-foreground">{n.cliente}</p>
                                {n.sale?.order_placa && <Badge variant="outline" className="mt-1 text-[10px] font-mono">{n.sale.order_placa}</Badge>}
                                {c && !isContract && <p className="mt-1 text-muted-foreground">Contrato {c.contract_number}</p>}
                              </TableCell>
                              <TableCell className="whitespace-nowrap align-top">
                                <p>{brDate(n.date)}</p>
                                {n.due && <p className={cn("mt-1 text-[11px]", overdue ? "text-destructive" : "text-muted-foreground")}>Venc. {brDate(n.due)}{overdue ? " · atrasado" : ""}</p>}
                              </TableCell>
                              <TableCell className="min-w-[230px] align-top">
                                {(n.sale?.items ?? []).map((it) => <div key={it.id} className="flex justify-between gap-3 mb-1"><span>{it.quantity}x {it.product_name}</span><span className="whitespace-nowrap text-muted-foreground">{brl(Number(it.total))}</span></div>)}
                                {!n.sale?.items?.length && <p>{n.title?.descricao_servico || "Sem itens registrados"}</p>}
                                {(Number(n.sale?.discount) || 0) > 0 && <p className="text-muted-foreground">Desconto: {brl(Number(n.sale?.discount))}</p>}
                              </TableCell>
                              <TableCell className="align-top">
                                <Badge variant="outline" className={cn("text-[10px] whitespace-nowrap", n.pago > 0 ? "text-blue-500 border-blue-500/40" : "text-amber-500 border-amber-500/40")}>{n.pago > 0 ? "Parcial" : "Em aberto"}</Badge>
                                {n.title?.nf_status && NF_LABEL[n.title.nf_status] && <p className="mt-1 text-muted-foreground">{n.title.nf_status === "emitida" && n.title.numero_nota ? `NF ${n.title.numero_nota}` : NF_LABEL[n.title.nf_status]}</p>}
                              </TableCell>
                              <TableCell className="text-right whitespace-nowrap align-top">{brl(n.total)}</TableCell>
                              <TableCell className="text-right whitespace-nowrap align-top text-emerald-500">{brl(n.pago)}</TableCell>
                              <TableCell className="text-right whitespace-nowrap align-top font-semibold text-amber-500">{brl(n.saldo)}</TableCell>
                              <TableCell className="text-right align-top">
                                {n.kind !== "nf" && <Button size="sm" variant="outline" className="h-7 text-[11px]" aria-label={`Baixar ${n.label}`} onClick={() => onBaixar(n)}><HandCoins className="h-3 w-3 mr-1" /> Baixar</Button>}
                              </TableCell>
                            </TableRow>
                            {(n.sale || n.title) && <TableRow className="bg-muted/20"><TableCell colSpan={8}><NoteDetails n={n} /></TableCell></TableRow>}
                          </Fragment>
                        );
                      })}
                    </TableBody>
                  </Table>
                </div>}

              </section>

              <section aria-label="Recebimentos" className="space-y-2">
                <h3 className="text-sm font-medium">Recebimentos {receiptLabel} ({shownReceipts.length})</h3>
                {shownReceipts.length === 0 && <p className="text-xs text-muted-foreground">Nenhum recebimento {receiptLabel}.</p>}
                {shownReceipts.length > 0 && <div className="rounded-lg border border-border overflow-hidden">
                  <Table aria-label="Histórico de recebimentos" className="min-w-[600px] text-xs">
                    <TableHeader className="bg-muted/50"><TableRow><TableHead>Movimento / Cliente</TableHead><TableHead>Data</TableHead><TableHead>Forma de pagamento</TableHead><TableHead className="text-right">Valor</TableHead><TableHead className="text-right">Ações</TableHead></TableRow></TableHeader>
                    <TableBody>{shownReceipts.map((r) => <TableRow key={`${r.kind}-${r.id}`}>
                      <TableCell><p className="font-medium">{r.descricao}{isContract ? ` · ${r.cliente}` : ""}</p></TableCell>
                      <TableCell className="whitespace-nowrap">{brDate(r.data)}</TableCell>
                      <TableCell>{r.forma ? resolvePaymentLabel(r.forma) : "—"}</TableCell>
                      <TableCell className="text-right whitespace-nowrap font-medium text-emerald-500">{brl(r.valor)}</TableCell>
                      <TableCell className="text-right"><Button size="sm" variant="outline" className="h-7 text-[11px]" aria-label={`Estornar ${r.descricao}`} onClick={() => onEstornar(r)}><Undo2 className="h-3 w-3 mr-1" /> Estornar</Button></TableCell>
                    </TableRow>)}</TableBody>
                  </Table>
                </div>}

              </section>
          </>
        </div>
      </SheetContent>
    </Sheet>
  );
};

export default ReceivableClientSheet;
