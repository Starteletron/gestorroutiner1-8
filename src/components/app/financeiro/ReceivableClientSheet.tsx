import { useMemo, useState } from "react";
import { format } from "date-fns";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { ArrowLeft, ChevronDown, ChevronRight, FileSignature, HandCoins, Paperclip, Undo2 } from "lucide-react";
import { cn } from "@/lib/utils";
import type { SaleReceivable } from "@/hooks/useSaleReceivables";
import type { ManualReceivable, ReceivedReceipt } from "@/hooks/useManualReceivables";
import { resolvePaymentLabel } from "@/lib/payment-methods";
import { groupByContract, isOverdue, NO_CONTRACT, receivableTotals, type ReceivableKind, type ReceivableRow } from "@/lib/receivables";

/** Título da lista: venda a prazo, título lançado no financeiro ou nota de expedição. */
export interface Note extends ReceivableRow {
  kind: ReceivableKind;
  label: string;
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
    <div className="space-y-1 text-[11px]">
      <Heading>{s.is_service_sale ? "Serviços" : "Itens da venda"}</Heading>
      {(s.items ?? []).length === 0 && <p className="text-muted-foreground">Sem itens registrados</p>}
      {(s.items ?? []).map((it) => (
        <div key={it.id} className="flex justify-between gap-2">
          <span className="truncate">{it.quantity}x {it.product_name}</span>
          <span className="shrink-0">{brl(Number(it.total))}</span>
        </div>
      ))}
      {(Number(s.discount) || 0) > 0 && (
        <div className="flex justify-between text-muted-foreground"><span>Desconto</span><span>-{brl(Number(s.discount))}</span></div>
      )}
      <div className="flex justify-between font-medium border-t border-border/50 pt-1"><span>Total</span><span>{brl(s.total)}</span></div>

      <Heading>Venda</Heading>
      <Line label="Data">{format(new Date(s.created_at), "dd/MM/yyyy HH:mm")}</Line>
      {s.payment_method && <Line label="Forma">{resolvePaymentLabel(s.payment_method)}</Line>}
      {s.customer_document && <Line label="CPF/CNPJ">{s.customer_document}</Line>}
      {s.customer_phone && <Line label="Telefone">{s.customer_phone}</Line>}
      {s.customer_email && <Line label="E-mail"><span className="break-all">{s.customer_email}</span></Line>}
      {s.company_name && <Line label="Empresa">{s.company_name}</Line>}
      {s.notes && <Line label="Obs">{s.notes}</Line>}

      {c && (
        <>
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
        </>
      )}
      {ex && (
        <>
          <Heading>Execução do contrato</Heading>
          <Line label="Realizada em">{brDate(ex.performed_at)}</Line>
          {ex.description && <Line label="Descrição">{ex.description}</Line>}
          <Line label="Valor executado">{brl(ex.total)}</Line>
          {(ex.discount > 0 || ex.surcharge > 0) && <p className="text-muted-foreground">Desconto {brl(ex.discount)} · Acréscimo {brl(ex.surcharge)}</p>}
        </>
      )}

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
  );
};

interface Props {
  cliente: string;
  /** Títulos em aberto do cliente, já com os filtros da tela. */
  notas: Note[];
  /** Recebimentos do cliente no período mostrado na tela. */
  receipts: ReceivedReceipt[];
  receiptLabel: string;
  today: string;
  onClose: () => void;
  onBaixar: (note: Note) => void;
  onEstornar: (receipt: ReceivedReceipt) => void;
}

/** Aba lateral do cliente: cliente de contrato vê primeiro o contrato e, dentro dele, as lavagens para dar baixa. */
const ReceivableClientSheet = ({ cliente, notas, receipts, receiptLabel, today, onClose, onBaixar, onEstornar }: Props) => {
  const [open, setOpen] = useState<Set<string>>(new Set());
  const [contract, setContract] = useState<{ key: string; label: string } | null>(null);

  const groups = useMemo(() => groupByContract(notas).map((g) => {
    const c = g.rows[0]?.sale?.contract || g.rows[0]?.title?.contract;
    return { ...g, number: c?.contract_number || "", name: c?.title || "" };
  }), [notas]);
  const byContract = groups.some((g) => g.key !== NO_CONTRACT);
  const level = byContract && !contract ? "contratos" : "titulos";

  const shownNotes = contract ? notas.filter((n) => (n.contractId || NO_CONTRACT) === contract.key) : notas;
  const shownReceipts = contract ? receipts.filter((r) => (r.contractId || NO_CONTRACT) === contract.key) : receipts;
  const toggle = (id: string) => setOpen((prev) => {
    const next = new Set(prev);
    next.has(id) ? next.delete(id) : next.add(id);
    return next;
  });

  return (
    <Sheet open onOpenChange={(o) => !o && onClose()}>
      <SheetContent className="w-full sm:max-w-xl overflow-y-auto">
        <SheetHeader className="pr-6 text-left">
          <SheetTitle className="flex items-center gap-2"><HandCoins className="h-5 w-5" />{cliente}</SheetTitle>
          <SheetDescription>
            {level === "contratos" ? "Cliente de contrato: escolha o contrato para ver as lavagens e dar baixa." : contract ? contract.label : "Movimentos do cliente em contas a receber"}
          </SheetDescription>
        </SheetHeader>

        <div className="mt-4 space-y-4">
          {contract && (
            <Button variant="ghost" size="sm" className="h-8 -ml-2" onClick={() => setContract(null)}>
              <ArrowLeft className="h-4 w-4 mr-1" /> Voltar aos contratos
            </Button>
          )}

          <Totals notas={shownNotes} today={today} testId="cliente-resumo" />

          {level === "contratos" ? (
            <ul className="space-y-2" aria-label="Contratos do cliente">
              {groups.map((g) => {
                const t = receivableTotals(g.rows, today);
                const label = g.key === NO_CONTRACT ? "Títulos sem contrato" : `${g.number} · ${g.name}`;
                return (
                  <li key={g.key}>
                    <button
                      type="button"
                      aria-label={`Abrir ${label}`}
                      onClick={() => setContract({ key: g.key, label })}
                      className="w-full rounded-lg border border-border p-3 text-left hover:bg-muted/40 flex items-center gap-3"
                    >
                      <FileSignature className="h-5 w-5 shrink-0 text-muted-foreground" />
                      <span className="min-w-0 flex-1">
                        <span className="block font-medium text-sm truncate">{label}</span>
                        <span className="block text-xs text-muted-foreground">
                          {g.rows.length} {g.rows.length === 1 ? "lançamento" : "lançamentos"} em aberto
                          {t.vencido > 0 && <span className="text-destructive"> · {brl(t.vencido)} vencido</span>}
                        </span>
                      </span>
                      <span className="text-sm font-semibold text-amber-500 shrink-0">{brl(t.saldo)}</span>
                      <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground" />
                    </button>
                  </li>
                );
              })}
            </ul>
          ) : (
            <>
              <section aria-label="Títulos em aberto" className="space-y-2">
                <h3 className="text-sm font-medium">{contract && contract.key !== NO_CONTRACT ? "Lavagens e serviços em aberto" : "Em aberto"} ({shownNotes.length})</h3>
                {shownNotes.length === 0 && <p className="text-xs text-muted-foreground">Nenhum título em aberto com os filtros atuais.</p>}
                <ul className="space-y-2">
                  {shownNotes.map((n) => {
                    const overdue = isOverdue(n, today);
                    const isOpen = open.has(n.id);
                    const c = n.sale?.contract || n.title?.contract;
                    return (
                      <li key={`${n.kind}-${n.id}`} className="rounded-lg border border-border p-3 text-xs space-y-2">
                        <div className="flex items-start gap-2">
                          {n.kind !== "nf" ? (
                            <button type="button" onClick={() => toggle(n.id)} aria-expanded={isOpen} aria-label={`Ver detalhes de ${n.label}`} className="mt-0.5 text-muted-foreground hover:text-foreground">
                              {isOpen ? <ChevronDown className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}
                            </button>
                          ) : <span className="w-4" />}
                          <div className="min-w-0 flex-1 space-y-1">
                            <p className="font-medium text-sm break-words">{n.label}</p>
                            <div className="flex flex-wrap items-center gap-1.5">
                              {n.sale?.order_placa && <Badge variant="outline" className="text-[10px] font-mono">{n.sale.order_placa}</Badge>}
                              {c && !contract && <Badge variant="secondary" className="text-[10px] gap-1"><FileSignature className="h-3 w-3" /> {c.contract_number}</Badge>}
                              {n.due && (
                                <Badge variant="outline" className={cn("text-[10px]", overdue ? "text-destructive border-destructive/40" : "text-muted-foreground")}>
                                  venc. {brDate(n.due)}{overdue ? " — atrasado" : ""}
                                </Badge>
                              )}
                              <Badge variant="outline" className={cn("text-[10px]", n.pago > 0 ? "text-blue-500 border-blue-500/40" : "text-amber-500 border-amber-500/40")}>
                                {n.pago > 0 ? "Parcial" : "Em aberto"}
                              </Badge>
                              {n.title?.nf_status && NF_LABEL[n.title.nf_status] && (
                                <Badge variant="outline" className="text-[10px] text-muted-foreground">
                                  {n.title.nf_status === "emitida" && n.title.numero_nota ? `NF ${n.title.numero_nota}` : NF_LABEL[n.title.nf_status]}
                                </Badge>
                              )}
                              {n.date && <span className="text-muted-foreground">{brDate(n.date)}</span>}
                            </div>
                          </div>
                          <div className="text-right shrink-0">
                            <p className="font-semibold text-amber-500 text-sm">{brl(n.saldo)}</p>
                            {n.pago > 0 && <p className="text-[10px] text-muted-foreground">de {brl(n.total)}</p>}
                          </div>
                        </div>
                        {isOpen && <div className="border-t border-border/50 pt-2"><NoteDetails n={n} /></div>}
                        {n.kind !== "nf" && (
                          <div className="flex justify-end">
                            <Button size="sm" variant="outline" className="h-7 text-[11px]" aria-label={`Baixar ${n.label}`} onClick={() => onBaixar(n)}>
                              <HandCoins className="h-3 w-3 mr-1" /> Baixar
                            </Button>
                          </div>
                        )}
                      </li>
                    );
                  })}
                </ul>
              </section>

              <section aria-label="Recebimentos" className="space-y-2">
                <h3 className="text-sm font-medium">Recebimentos {receiptLabel} ({shownReceipts.length})</h3>
                {shownReceipts.length === 0 && <p className="text-xs text-muted-foreground">Nenhum recebimento {receiptLabel}.</p>}
                <ul className="space-y-2">
                  {shownReceipts.map((r) => (
                    <li key={`${r.kind}-${r.id}`} className="rounded-lg border border-border p-3 text-xs flex items-center gap-2">
                      <div className="min-w-0 flex-1">
                        <p className="font-medium break-words">{r.descricao}</p>
                        <p className="text-muted-foreground">{brDate(r.data)}{r.forma ? ` · ${resolvePaymentLabel(r.forma)}` : ""}</p>
                      </div>
                      <span className="font-medium text-emerald-500 shrink-0">{brl(r.valor)}</span>
                      <Button size="sm" variant="outline" className="h-7 text-[11px] shrink-0" aria-label={`Estornar ${r.descricao}`} onClick={() => onEstornar(r)}>
                        <Undo2 className="h-3 w-3 mr-1" /> Estornar
                      </Button>
                    </li>
                  ))}
                </ul>
              </section>
            </>
          )}
        </div>
      </SheetContent>
    </Sheet>
  );
};

export default ReceivableClientSheet;
