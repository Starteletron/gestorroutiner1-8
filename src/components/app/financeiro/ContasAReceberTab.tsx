import { Fragment, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Search, ChevronDown, ChevronRight, FileDown, HandCoins, AlertTriangle, Paperclip, FileSignature, Building2, Contact, CalendarClock, CalendarCheck, CircleDollarSign, Undo2, X } from "lucide-react";
import { format } from "date-fns";
import { cn } from "@/lib/utils";
import { SaleReceivable, useSaleReceivables } from "@/hooks/useSaleReceivables";
import { ManualReceivable, ReceivedReceipt, useManualReceivables, useReceivedReceipts, useReverseReceipt } from "@/hooks/useManualReceivables";
import { resolvePaymentLabel } from "@/lib/payment-methods";
import {
  filterBySituation, filterReceivableScope, isOverdue, plainText, receivablePeriodError, receivableTotals,
  type ReceivableKind, type ReceivableRow, type ReceivableSituation,
} from "@/lib/receivables";
import ReceivablePaymentDialog from "./ReceivablePaymentDialog";

const formatPrice = (v: number) =>
  (Number(v) || 0).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

const brDate = (value?: string | null) => (value ? format(new Date(`${String(value).slice(0, 10)}T12:00:00`), "dd/MM/yyyy") : "—");
const todayBr = () => new Date().toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo" });
const dayBr = (value?: string | null) =>
  value ? new Date(value).toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo" }) : null;

const extractClient = (exp: any): string => {
  if (exp.cliente_nome) return exp.cliente_nome;
  if (exp.destinatario?.nome) return exp.destinatario.nome;
  if (exp.nfe_details?.destinatario?.nome) return exp.nfe_details.destinatario.nome;
  const obs = exp.observacao;
  if (!obs) return "Sem cliente identificado";
  const match = obs.match(/Ref:\s*Separação\s+(.+)/i);
  return match ? match[1].trim() : obs;
};

const SITUATIONS: { value: ReceivableSituation; label: string }[] = [
  { value: "abertos", label: "Em aberto" },
  { value: "vencidos", label: "Vencidos" },
  { value: "a_vencer", label: "A vencer" },
  { value: "parciais", label: "Parciais" },
  { value: "recebidos", label: "Recebidos" },
];

const NF_LABEL: Record<string, string> = { a_faturar: "A faturar", emitida: "NF emitida", cancelada: "NF cancelada" };

/** Título da lista: venda a prazo, título lançado no financeiro ou nota de expedição. */
interface Note extends ReceivableRow {
  kind: ReceivableKind;
  label: string;
  sale?: SaleReceivable;
  title?: ManualReceivable;
}

interface Props {
  companyId: string;
}

const ContasAReceberTab = ({ companyId }: Props) => {
  const [params, setParams] = useSearchParams();
  const [expanded, setExpanded] = useState<Set<string>>(new Set());
  const [expandedNotes, setExpandedNotes] = useState<Set<string>>(new Set());
  const [baixando, setBaixando] = useState<Note | null>(null);
  const [estornando, setEstornando] = useState<ReceivedReceipt | null>(null);
  const reverse = useReverseReceipt();

  const rawSituation = params.get("cr_sit") as ReceivableSituation;
  const situacao: ReceivableSituation = SITUATIONS.some((s) => s.value === rawSituation) ? rawSituation : "abertos";
  const de = params.get("cr_de") || "";
  const ate = params.get("cr_ate") || "";
  const contrato = params.get("cr_contrato") || "";
  const busca = params.get("cr_q") || "";
  // O texto digitado fica aqui para a digitação não depender da atualização do endereço.
  const [typed, setTyped] = useState(busca);
  const hasFilter = !!(de || ate || contrato || busca || situacao !== "abertos");

  const setParam = (changes: Record<string, string>) =>
    setParams((prev) => {
      const next = new URLSearchParams(prev);
      Object.entries(changes).forEach(([key, value]) => (value ? next.set(key, value) : next.delete(key)));
      // Um link antigo com outra aba não pode tirar o usuário desta tela ao filtrar.
      if (next.get("tab") && next.get("tab") !== "contas-receber") next.delete("tab");
      return next;
    }, { replace: true });

  const toggleIn = (setter: typeof setExpanded) => (id: string) =>
    setter((prev) => {
      const next = new Set(prev);
      next.has(id) ? next.delete(id) : next.add(id);
      return next;
    });
  const toggle = toggleIn(setExpanded);
  const toggleNote = toggleIn(setExpandedNotes);

  const { data: branches = [] } = useQuery({
    queryKey: ["company-branches-receivables", companyId],
    queryFn: async () => {
      const { data, error } = await (supabase as any).rpc("get_company_branches", { p_company_id: companyId });
      if (error) return [];
      return data || [];
    },
    enabled: !!companyId,
  });

  const scopedCompanyIds = useMemo(
    () => (companyId ? [companyId, ...(branches as any[]).map((b: any) => b.id)] : []),
    [companyId, branches]
  );

  const { data, isLoading: loadingExpeditions } = useQuery({
    queryKey: ["expedition-receivables", scopedCompanyIds.join(",")],
    queryFn: async () => {
      if (scopedCompanyIds.length === 0) return { expeditions: [], payments: [] };
      const { data: expeditions, error } = await supabase
        .from("warehouse_expeditions")
        .select("*")
        .in("company_id", scopedCompanyIds)
        .neq("status", "cancelado")
        .order("data_venda", { ascending: false });
      if (error) throw error;

      const ids = (expeditions || []).map((e: any) => e.id);
      let payments: any[] = [];
      if (ids.length > 0) {
        const { data: pays, error: pErr } = await supabase
          .from("warehouse_expedition_payments")
          .select("expedition_id, valor, data_pagamento")
          .in("expedition_id", ids);
        if (pErr) throw pErr;
        payments = pays || [];
      }
      return { expeditions: expeditions || [], payments };
    },
    enabled: scopedCompanyIds.length > 0,
  });

  const { data: saleReceivables = [], isLoading: loadingSales, error: salesError } = useSaleReceivables(scopedCompanyIds);
  const { data: manualReceivables = [], isLoading: loadingManual, error: manualError } = useManualReceivables(scopedCompanyIds);
  const isLoading = loadingExpeditions || loadingSales || loadingManual;
  const loadError = salesError || manualError;

  const today = todayBr();
  const periodError = receivablePeriodError(de, ate);

  // Sem datas escolhidas, os recebimentos mostrados são os do mês atual.
  const receiptRange = useMemo(() => {
    if (periodError) return null;
    if (de || ate) return { de, ate, label: `${de ? brDate(de) : "início"} a ${ate ? brDate(ate) : "hoje"}` };
    const [y, m] = today.split("-").map(Number);
    const last = new Date(y, m, 0).getDate();
    return { de: `${today.slice(0, 7)}-01`, ate: `${today.slice(0, 7)}-${String(last).padStart(2, "0")}`, label: "neste mês" };
  }, [de, ate, today, periodError]);

  const { data: receipts = [], isLoading: loadingReceipts } = useReceivedReceipts(
    receiptRange ? scopedCompanyIds : [], receiptRange?.de || "", receiptRange?.ate || "",
  );

  const allNotes = useMemo<Note[]>(() => {
    const paid: Record<string, number> = {};
    (data?.payments || []).forEach((p: any) => {
      paid[p.expedition_id] = (paid[p.expedition_id] || 0) + Number(p.valor || 0);
    });
    const expedicoes: Note[] = (data?.expeditions || [])
      .map((exp: any) => {
        const total = Number(exp.valor_nota || exp.valor_venda || 0);
        const pago = Number(paid[exp.id] || 0);
        return {
          id: exp.id, kind: "nf" as const, cliente: extractClient(exp), total, pago,
          saldo: Number((total - pago).toFixed(2)), due: null, date: dayBr(exp.data_venda), contractId: null,
          label: `NF ${exp.numero_nota || "s/n"}`, searchText: `NF ${exp.numero_nota || ""}`,
        };
      })
      .filter((n: Note) => n.total > 0);
    const vendas: Note[] = (saleReceivables as SaleReceivable[]).map((s) => ({
      id: s.id, kind: "sale" as const, cliente: s.cliente, total: s.total, pago: s.pago, saldo: s.saldo,
      due: s.due_date, date: dayBr(s.created_at), contractId: s.contract_id,
      label: `${s.is_service_sale ? "Serviço" : "Venda"} a prazo${s.sale_number ? ` #${s.sale_number}` : ""}${s.order_numero ? ` · OS ${s.order_numero}` : ""}`,
      searchText: [s.sale_number, s.order_numero, s.order_placa, s.contract?.contract_number, s.contract?.title, s.customer_document, s.notes, ...(s.items || []).map((i) => i.product_name)].filter(Boolean).join(" "),
      sale: s,
    }));
    const titulos: Note[] = (manualReceivables as ManualReceivable[]).map((t) => ({
      id: t.id, kind: "manual" as const, cliente: t.cliente, total: Number((t.valor + t.pago).toFixed(2)), pago: t.pago, saldo: t.valor,
      due: t.data_vencimento, date: t.data_servico || dayBr((t as any).created_at), contractId: t.contract_id,
      label: t.descricao,
      searchText: [t.descricao, t.descricao_servico, t.numero_nota, t.contract?.contract_number, t.contract?.title, t.customer_document, t.observacao].filter(Boolean).join(" "),
      title: t,
    }));
    return [...titulos, ...vendas, ...expedicoes];
  }, [data, saleReceivables, manualReceivables]);

  const contracts = useMemo(() => {
    const map = new Map<string, string>();
    allNotes.forEach((n) => {
      const c = n.sale?.contract || n.title?.contract;
      if (n.contractId && c) map.set(n.contractId, `${c.contract_number} · ${c.title}`);
    });
    return [...map.entries()].sort((a, b) => a[1].localeCompare(b[1]));
  }, [allNotes]);

  const scopeFilters = useMemo(() => ({ de: periodError ? "" : de, ate: periodError ? "" : ate, contrato, busca }), [de, ate, contrato, busca, periodError]);
  const scoped = useMemo(() => filterReceivableScope(allNotes, scopeFilters), [allNotes, scopeFilters]);
  const totals = useMemo(() => receivableTotals(scoped, today), [scoped, today]);
  const visible = useMemo(() => filterBySituation(scoped, situacao, today), [scoped, situacao, today]);

  const grouped = useMemo(() => {
    const map: Record<string, { cliente: string; total: number; pago: number; saldo: number; vencido: number; notas: Note[] }> = {};
    visible.forEach((n) => {
      const key = n.cliente || "Sem cliente identificado";
      if (!map[key]) map[key] = { cliente: key, total: 0, pago: 0, saldo: 0, vencido: 0, notas: [] };
      map[key].total += n.total;
      map[key].pago += n.pago;
      map[key].saldo += n.saldo;
      if (isOverdue(n, today)) map[key].vencido += n.saldo;
      map[key].notas.push(n);
    });
    return Object.values(map)
      .map((g) => ({ ...g, notas: [...g.notas].sort((a, b) => String(a.due || a.date || "").localeCompare(String(b.due || b.date || ""))) }))
      .sort((a, b) => b.saldo - a.saldo);
  }, [visible, today]);

  const shownReceipts = useMemo(() => {
    const q = plainText(busca);
    return (receipts as ReceivedReceipt[]).filter((r) =>
      (!contrato || r.contractId === contrato) && (!q || plainText(`${r.cliente} ${r.descricao} ${r.observacao || ""}`).includes(q)));
  }, [receipts, contrato, busca]);
  const receivedTotal = shownReceipts.reduce((sum, r) => sum + Math.round(r.valor * 100), 0) / 100;

  const exportCsv = () => {
    const rows = situacao === "recebidos"
      ? [["Cliente", "Título", "Data do recebimento", "Forma de pagamento", "Valor recebido", "Observação"],
        ...shownReceipts.map((r) => [r.cliente, r.descricao, brDate(r.data), r.forma ? resolvePaymentLabel(r.forma) : "", r.valor.toFixed(2), r.observacao || ""])]
      : [["Cliente", "Documento", "Contato", "Empresa", "Título", "Contrato", "Título do contrato", "Data", "Vencimento", "Valor total", "Recebido", "Em aberto", "Situação"],
        ...grouped.flatMap((g) => g.notas.map((n) => {
          const c = n.sale?.contract || n.title?.contract;
          return [
            g.cliente,
            n.sale?.customer_document || n.title?.customer_document || "",
            n.sale?.customer_phone || n.sale?.customer_email || n.title?.customer_phone || "",
            n.sale?.company_name || "",
            n.label,
            c?.contract_number || "",
            c?.title || "",
            n.date ? brDate(n.date) : "",
            n.due ? brDate(n.due) : "",
            n.total.toFixed(2),
            n.pago.toFixed(2),
            n.saldo.toFixed(2),
            isOverdue(n, today) ? "Vencido" : n.pago > 0 ? "Parcial" : "Em aberto",
          ];
        }))];
    const csv = rows.map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(";")).join("\n");
    const blob = new Blob(["\uFEFF" + csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `contas-a-receber-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const summary = [
    { key: "total", label: "Total a receber", value: totals.saldo, hint: `${totals.titulos} título(s)`, icon: HandCoins, tone: "text-amber-500" },
    { key: "vencido", label: "Vencido", value: totals.vencido, hint: "Vencimento antes de hoje", icon: AlertTriangle, tone: "text-destructive" },
    { key: "a-vencer", label: "A vencer", value: totals.aVencer, hint: `${totals.parciais} recebido(s) em parte`, icon: CalendarClock, tone: "text-foreground" },
    { key: "recebido", label: `Recebido ${receiptRange ? (de || ate ? "no período" : "neste mês") : ""}`.trim(), value: receivedTotal, hint: `${shownReceipts.length} recebimento(s)`, icon: CalendarCheck, tone: "text-emerald-500" },
  ];

  return (
    <div className="space-y-3">
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-2">
        {summary.map((item) => (
          <Card key={item.key}><CardContent className="p-3">
            <p className="text-[11px] text-muted-foreground flex items-center gap-1"><item.icon className="h-3 w-3" /> {item.label}</p>
            <p data-testid={`receber-${item.key}`} className={cn("text-lg font-semibold", item.tone)}>{formatPrice(item.value)}</p>
            <p className="text-[10px] text-muted-foreground">{item.hint}</p>
          </CardContent></Card>
        ))}
      </div>

      <div className="flex flex-wrap gap-1.5" role="group" aria-label="Situação dos títulos">
        {SITUATIONS.map((s) => (
          <Button
            key={s.value}
            type="button"
            size="sm"
            variant={situacao === s.value ? "default" : "outline"}
            aria-pressed={situacao === s.value}
            className="h-8 text-xs"
            onClick={() => setParam({ cr_sit: s.value === "abertos" ? "" : s.value })}
          >
            {s.label}
          </Button>
        ))}
      </div>

      <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-[minmax(0,1fr)_150px_150px_220px_auto]">
        <div className="relative sm:col-span-2 lg:col-span-1">
          <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground" />
          <Input
            value={typed}
            onChange={(e) => { setTyped(e.target.value); setParam({ cr_q: e.target.value }); }}
            placeholder="Buscar cliente, placa, título ou contrato..."
            aria-label="Buscar em contas a receber"
            className="pl-8 h-9"
          />
        </div>
        <Input type="date" className="h-9" value={de} max={ate || undefined} onChange={(e) => setParam({ cr_de: e.target.value })}
          aria-label="Data inicial" title={situacao === "recebidos" ? "Recebido a partir de" : "Vencimento a partir de"} />
        <Input type="date" className="h-9" value={ate} min={de || undefined} onChange={(e) => setParam({ cr_ate: e.target.value })}
          aria-label="Data final" title={situacao === "recebidos" ? "Recebido até" : "Vencimento até"} />
        <select
          aria-label="Contrato"
          value={contrato}
          onChange={(e) => setParam({ cr_contrato: e.target.value })}
          className="h-9 rounded-md border border-input bg-background px-2 text-sm"
        >
          <option value="">Todos os contratos</option>
          {contracts.map(([id, label]) => <option key={id} value={id}>{label}</option>)}
        </select>
        <div className="flex gap-2">
          {hasFilter && (
            <Button variant="ghost" size="sm" className="h-9" onClick={() => { setTyped(""); setParam({ cr_sit: "", cr_de: "", cr_ate: "", cr_contrato: "", cr_q: "" }); }}>
              <X className="h-4 w-4 mr-1" /> Limpar
            </Button>
          )}
          <Button variant="outline" size="sm" className="h-9" onClick={exportCsv}
            disabled={situacao === "recebidos" ? shownReceipts.length === 0 : grouped.length === 0}>
            <FileDown className="h-4 w-4 mr-1.5" /> Exportar
          </Button>
        </div>
      </div>
      <p className="text-[11px] text-muted-foreground">
        {situacao === "recebidos"
          ? `As datas filtram o dia do recebimento. Mostrando recebimentos ${receiptRange?.label || ""}.`
          : "As datas filtram o vencimento dos títulos; sem vencimento, vale a data da venda."}
      </p>
      {periodError && <p role="alert" className="text-xs text-destructive">{periodError}</p>}
      {loadError && <p role="alert" className="text-xs text-destructive">Não foi possível carregar todos os títulos. Atualize a página para tentar de novo.</p>}

      {situacao === "recebidos" ? (
        <Card>
          <CardContent className="p-0">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Recebido em</TableHead>
                  <TableHead>Cliente</TableHead>
                  <TableHead>Título</TableHead>
                  <TableHead>Forma</TableHead>
                  <TableHead className="text-right">Valor</TableHead>
                  <TableHead className="w-28"></TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {loadingReceipts && (
                  <TableRow><TableCell colSpan={6} className="text-center py-8 text-muted-foreground">Carregando...</TableCell></TableRow>
                )}
                {!loadingReceipts && shownReceipts.length === 0 && (
                  <TableRow><TableCell colSpan={6} className="text-center py-8 text-muted-foreground">Nenhum recebimento neste período</TableCell></TableRow>
                )}
                {shownReceipts.map((r) => (
                  <TableRow key={`${r.kind}-${r.id}`} className="text-xs">
                    <TableCell>{brDate(r.data)}</TableCell>
                    <TableCell className="font-medium">{r.cliente}</TableCell>
                    <TableCell>
                      <span>{r.descricao}</span>
                      {r.observacao && r.kind === "sale" && <span className="block text-muted-foreground">{r.observacao}</span>}
                    </TableCell>
                    <TableCell>{r.forma ? resolvePaymentLabel(r.forma) : "—"}</TableCell>
                    <TableCell className="text-right text-emerald-500 font-medium">{formatPrice(r.valor)}</TableCell>
                    <TableCell className="text-right">
                      <span className="inline-flex items-center gap-1.5">
                        {r.comprovante_url && /^https?:/.test(r.comprovante_url) && (
                          <a href={r.comprovante_url} target="_blank" rel="noreferrer" title="Ver comprovante" className="text-muted-foreground hover:text-foreground">
                            <Paperclip className="h-3.5 w-3.5" />
                          </a>
                        )}
                        <Button size="sm" variant="outline" className="h-7 text-[11px]" onClick={() => setEstornando(r)}>
                          <Undo2 className="h-3 w-3 mr-1" /> Estornar
                        </Button>
                      </span>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      ) : (
      <Card>
        <CardContent className="p-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="w-8"></TableHead>
                <TableHead>Cliente</TableHead>
                <TableHead className="text-center">Títulos</TableHead>
                <TableHead className="text-right">Total</TableHead>
                <TableHead className="text-right">Recebido</TableHead>
                <TableHead className="text-right">Em aberto</TableHead>
                <TableHead className="w-24"></TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {isLoading && (
                <TableRow><TableCell colSpan={7} className="text-center py-8 text-muted-foreground">Carregando...</TableCell></TableRow>
              )}
              {!isLoading && grouped.length === 0 && (
                <TableRow><TableCell colSpan={7} className="text-center py-8 text-muted-foreground">
                  {hasFilter ? "Nenhum título encontrado com estes filtros" : "Nenhum título pendente de recebimento"}
                </TableCell></TableRow>
              )}
              {grouped.map((g) => {
                const isOpen = expanded.has(g.cliente);
                return (
                  <Fragment key={g.cliente}>
                    <TableRow className="cursor-pointer hover:bg-muted/40" onClick={() => toggle(g.cliente)}>
                      <TableCell>
                        <button type="button" aria-expanded={isOpen} aria-label={`Ver títulos de ${g.cliente}`} className="flex items-center">
                          {isOpen ? <ChevronDown className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}
                        </button>
                      </TableCell>
                      <TableCell className="font-medium">
                        {g.cliente}
                        {g.vencido > 0 && (
                          <Badge variant="outline" className="ml-2 text-[10px] text-destructive border-destructive/40">
                            {formatPrice(g.vencido)} vencido
                          </Badge>
                        )}
                      </TableCell>
                      <TableCell className="text-center">{g.notas.length}</TableCell>
                      <TableCell className="text-right">{formatPrice(g.total)}</TableCell>
                      <TableCell className="text-right text-emerald-500">{formatPrice(g.pago)}</TableCell>
                      <TableCell className="text-right font-semibold text-amber-500">{formatPrice(g.saldo)}</TableCell>
                      <TableCell></TableCell>
                    </TableRow>
                    {isOpen &&
                      g.notas.map((n) => {
                        const s = n.sale;
                        const t = n.title;
                        const contract = s?.contract || t?.contract;
                        const overdue = isOverdue(n, today);
                        const saleOpen = !!s && expandedNotes.has(n.id);
                        const titleOpen = !!t && expandedNotes.has(n.id);
                        return (
                          <Fragment key={`${n.kind}-${n.id}`}>
                            <TableRow className="bg-muted/30 text-xs">
                              <TableCell></TableCell>
                              <TableCell colSpan={2}>
                                <div className="flex items-center gap-2 flex-wrap">
                                  {n.kind !== "nf" && (
                                    <button
                                      type="button"
                                      onClick={() => toggleNote(n.id)}
                                      className="text-muted-foreground hover:text-foreground"
                                      aria-expanded={expandedNotes.has(n.id)}
                                      aria-label={`Ver detalhes de ${n.label}`}
                                    >
                                      {expandedNotes.has(n.id) ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronRight className="h-3.5 w-3.5" />}
                                    </button>
                                  )}
                                  <span className="font-medium">{n.label}</span>
                                  {s?.order_placa && <Badge variant="outline" className="text-[10px] font-mono">{s.order_placa}</Badge>}
                                  {contract && (
                                    <Badge variant="secondary" className="text-[10px] gap-1">
                                      <FileSignature className="h-3 w-3" /> {contract.contract_number}
                                    </Badge>
                                  )}
                                  {n.due && (
                                    <Badge variant="outline" className={cn("text-[10px]", overdue ? "text-destructive border-destructive/40" : "text-muted-foreground")}>
                                      venc. {brDate(n.due)}{overdue ? " — atrasado" : ""}
                                    </Badge>
                                  )}
                                  <Badge variant="outline" className={cn("text-[10px]", n.pago > 0 ? "text-blue-500 border-blue-500/40" : "text-amber-500 border-amber-500/40")}>
                                    {n.pago > 0 ? "Parcial" : "Em aberto"}
                                  </Badge>
                                  {t?.nf_status && NF_LABEL[t.nf_status] && (
                                    <Badge variant="outline" className="text-[10px] text-muted-foreground">
                                      {t.nf_status === "emitida" && t.numero_nota ? `NF ${t.numero_nota}` : NF_LABEL[t.nf_status]}
                                    </Badge>
                                  )}
                                  {n.kind !== "manual" && <span className="text-muted-foreground">{n.date ? brDate(n.date) : "—"}</span>}
                                </div>
                              </TableCell>
                              <TableCell className="text-right">{formatPrice(n.total)}</TableCell>
                              <TableCell className="text-right text-emerald-500">{formatPrice(n.pago)}</TableCell>
                              <TableCell className="text-right font-medium text-amber-500">{formatPrice(n.saldo)}</TableCell>
                              <TableCell className="text-right">
                                {n.kind !== "nf" && (
                                  <Button size="sm" variant="outline" className="h-7 text-[11px]" aria-label={`Baixar ${n.label}`} onClick={() => setBaixando(n)}>
                                    <HandCoins className="h-3 w-3 mr-1" /> Baixar
                                  </Button>
                                )}
                              </TableCell>
                            </TableRow>
                            {titleOpen && t && (
                              <TableRow className="bg-muted/15">
                                <TableCell></TableCell>
                                <TableCell colSpan={6} className="py-2">
                                  <div className="grid gap-4 md:grid-cols-3 text-[11px]">
                                    <div className="space-y-1">
                                      <p className="font-medium text-muted-foreground uppercase tracking-wide text-[10px] flex items-center gap-1"><CircleDollarSign className="h-3 w-3" /> Título</p>
                                      {t.descricao_servico && <p><span className="text-muted-foreground">Serviço: </span>{t.descricao_servico}</p>}
                                      {t.data_servico && <p><span className="text-muted-foreground">Data do serviço: </span>{brDate(t.data_servico)}</p>}
                                      <p><span className="text-muted-foreground">Vencimento: </span>{brDate(t.data_vencimento)}</p>
                                      {t.forma_pagamento && <p><span className="text-muted-foreground">Forma prevista: </span>{t.forma_pagamento}</p>}
                                      {t.nf_status && NF_LABEL[t.nf_status] && <p><span className="text-muted-foreground">Nota fiscal: </span>{NF_LABEL[t.nf_status]}{t.numero_nota ? ` nº ${t.numero_nota}` : ""}</p>}
                                      {t.pago > 0 && <p><span className="text-muted-foreground">Já recebido: </span><span className="text-emerald-500">{formatPrice(t.pago)}</span></p>}
                                    </div>
                                    <div className="space-y-1">
                                      <p className="font-medium text-muted-foreground uppercase tracking-wide text-[10px] flex items-center gap-1"><FileSignature className="h-3 w-3" /> Contrato</p>
                                      {t.contract ? <p className="font-medium">{t.contract.contract_number} · {t.contract.title}</p> : <p className="text-muted-foreground">Título sem contrato vinculado</p>}
                                      {t.customer_document && <p><span className="text-muted-foreground">CPF/CNPJ: </span>{t.customer_document}</p>}
                                      {t.customer_phone && <p><span className="text-muted-foreground">Telefone: </span>{t.customer_phone}</p>}
                                    </div>
                                    <div className="space-y-1">
                                      <p className="font-medium text-muted-foreground uppercase tracking-wide text-[10px]">Observações</p>
                                      {t.observacao ? <p className="whitespace-pre-line">{t.observacao}</p> : <p className="text-muted-foreground">Sem observações</p>}
                                    </div>
                                  </div>
                                </TableCell>
                              </TableRow>
                            )}
                            {saleOpen && s && (
                              <TableRow className="bg-muted/15">
                                <TableCell></TableCell>
                                <TableCell colSpan={6} className="py-2">
                                   <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4 text-[11px]">
                                    <div className="space-y-1">
                                      <p className="font-medium text-muted-foreground uppercase tracking-wide text-[10px]">
                                        {s.is_service_sale ? "Serviços" : "Itens da venda"}
                                      </p>
                                      {(s.items ?? []).length === 0 && <p className="text-muted-foreground">Sem itens registrados</p>}
                                      {(s.items ?? []).map((it) => (
                                        <div key={it.id} className="flex justify-between gap-2">
                                          <span className="truncate">{it.quantity}x {it.product_name}</span>
                                          <span className="shrink-0">{formatPrice(Number(it.total))}</span>
                                        </div>
                                      ))}
                                      {(Number(s.discount) || 0) > 0 && (
                                        <div className="flex justify-between text-muted-foreground">
                                          <span>Desconto</span>
                                          <span>-{formatPrice(Number(s.discount))}</span>
                                        </div>
                                      )}
                                      <div className="flex justify-between font-medium border-t border-border/50 pt-1">
                                        <span>Total</span>
                                        <span>{formatPrice(s.total)}</span>
                                      </div>
                                    </div>
                                    <div className="space-y-1">
                                      <p className="font-medium text-muted-foreground uppercase tracking-wide text-[10px]">Venda</p>
                                      <p><span className="text-muted-foreground">Data: </span>{format(new Date(s.created_at), "dd/MM/yyyy HH:mm")}</p>
                                      {s.payment_method && (
                                        <p><span className="text-muted-foreground">Forma: </span>{resolvePaymentLabel(s.payment_method)}</p>
                                      )}
                                      {s.customer_document && (
                                        <p><span className="text-muted-foreground">CPF/CNPJ: </span>{s.customer_document}</p>
                                      )}
                                       {s.customer_phone && <p><span className="text-muted-foreground">Telefone: </span>{s.customer_phone}</p>}
                                       {s.customer_email && <p className="break-all"><span className="text-muted-foreground">E-mail: </span>{s.customer_email}</p>}
                                       {s.company_name && (
                                         <p className="flex items-start gap-1"><Building2 className="mt-0.5 h-3 w-3 shrink-0 text-muted-foreground" /><span>{s.company_name}</span></p>
                                       )}
                                      {s.notes && <p><span className="text-muted-foreground">Obs: </span>{s.notes}</p>}
                                    </div>
                                     <div className="space-y-1">
                                       <p className="font-medium text-muted-foreground uppercase tracking-wide text-[10px] flex items-center gap-1">
                                         <FileSignature className="h-3 w-3" /> Contrato
                                       </p>
                                       {!s.contract && <p className="text-muted-foreground">Venda sem contrato vinculado</p>}
                                       {s.contract && (
                                         <>
                                           <p className="font-medium">{s.contract.contract_number} · {s.contract.title}</p>
                                           <p><span className="text-muted-foreground">Tipo: </span>{s.contract.contract_type === "convenio" ? "Convênio" : s.contract.contract_type === "venda" ? "Venda" : "Compra"}</p>
                                           <p><span className="text-muted-foreground">Situação: </span>{s.contract.status}</p>
                                           <p><span className="text-muted-foreground">Vigência: </span>{format(new Date(`${s.contract.start_date}T12:00:00`), "dd/MM/yyyy")}{s.contract.end_date ? ` a ${format(new Date(`${s.contract.end_date}T12:00:00`), "dd/MM/yyyy")}` : " · sem término"}</p>
                                           <p><span className="text-muted-foreground">Valor contratado: </span>{formatPrice(s.contract.total)}</p>
                                           <p><span className="text-muted-foreground">Prazo: </span>{s.contract.payment_term_days} dia(s){s.contract.installments > 1 ? ` · ${s.contract.installments} parcelas` : ""}</p>
                                           {s.contract.expected_payment_method && <p><span className="text-muted-foreground">Forma prevista: </span>{resolvePaymentLabel(s.contract.expected_payment_method)}</p>}
                                           {s.contract.payment_condition && <p><span className="text-muted-foreground">Condição: </span>{s.contract.payment_condition}</p>}
                                           {s.contract.responsible_name && <p className="flex items-start gap-1"><Contact className="mt-0.5 h-3 w-3 shrink-0 text-muted-foreground" /><span>{s.contract.responsible_name}</span></p>}
                                           {s.contract.document_name && <p><span className="text-muted-foreground">Documento: </span>{s.contract.document_name}</p>}
                                           {s.contract.notes && <p><span className="text-muted-foreground">Obs. contrato: </span>{s.contract.notes}</p>}
                                         </>
                                       )}
                                       {s.contract_execution && (
                                         <div className="mt-2 border-t border-border/50 pt-2 space-y-1">
                                           <p className="font-medium flex items-center gap-1"><CalendarClock className="h-3 w-3" /> Execução do contrato</p>
                                           <p><span className="text-muted-foreground">Realizada em: </span>{format(new Date(`${s.contract_execution.performed_at}T12:00:00`), "dd/MM/yyyy")}</p>
                                           {s.contract_execution.description && <p><span className="text-muted-foreground">Descrição: </span>{s.contract_execution.description}</p>}
                                           <p><span className="text-muted-foreground">Valor executado: </span>{formatPrice(s.contract_execution.total)}</p>
                                           {(s.contract_execution.discount > 0 || s.contract_execution.surcharge > 0) && (
                                             <p className="text-muted-foreground">Desconto {formatPrice(s.contract_execution.discount)} · Acréscimo {formatPrice(s.contract_execution.surcharge)}</p>
                                           )}
                                         </div>
                                       )}
                                     </div>
                                    <div className="space-y-1">
                                      <p className="font-medium text-muted-foreground uppercase tracking-wide text-[10px]">Recebimentos</p>
                                      {(s.payments ?? []).length === 0 && <p className="text-muted-foreground">Nenhum recebimento ainda</p>}
                                      {(s.payments ?? []).map((p) => (
                                        <div key={p.id} className="flex items-center justify-between gap-2">
                                          <span className="text-muted-foreground">
                                            {format(new Date(`${p.data_pagamento}T12:00:00`), "dd/MM/yyyy")}
                                            {p.forma_pagamento ? ` · ${resolvePaymentLabel(p.forma_pagamento)}` : ""}
                                          </span>
                                          <span className="flex items-center gap-1.5 shrink-0">
                                            <span className="text-emerald-500">{formatPrice(Number(p.valor))}</span>
                                            {p.comprovante_url && (
                                              <a href={p.comprovante_url} target="_blank" rel="noreferrer" title="Ver comprovante" className="text-muted-foreground hover:text-foreground">
                                                <Paperclip className="h-3 w-3" />
                                              </a>
                                            )}
                                          </span>
                                        </div>
                                      ))}
                                    </div>
                                  </div>
                                </TableCell>
                              </TableRow>
                            )}
                          </Fragment>
                        );
                      })}
                  </Fragment>
                );
              })}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
      )}

      <ReceivablePaymentDialog sale={baixando?.sale || null} title={baixando?.title || null} onClose={() => setBaixando(null)} />

      <AlertDialog open={!!estornando} onOpenChange={(open) => !open && setEstornando(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Estornar recebimento?</AlertDialogTitle>
            <AlertDialogDescription>
              {estornando && `O recebimento de ${formatPrice(estornando.valor)} de ${estornando.cliente}, em ${brDate(estornando.data)}, será desfeito e o valor volta a ficar em aberto.`}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              disabled={reverse.isPending}
              onClick={() => { if (estornando) reverse.mutate(estornando); setEstornando(null); }}
            >
              Estornar
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
};

export default ContasAReceberTab;
