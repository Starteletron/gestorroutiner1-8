import { useMemo, useState } from "react";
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
import { Search, ChevronRight, FileDown, HandCoins, AlertTriangle, Paperclip, CalendarClock, CalendarCheck, Undo2, X } from "lucide-react";
import { format } from "date-fns";
import { cn } from "@/lib/utils";
import { usePersistentFilter } from "@/hooks/usePersistentFilter";
import { useReceivableUnits } from "@/hooks/useReceivableUnits";
import UnitSelector, { ALL_UNITS } from "./UnitSelector";
import { SaleReceivable, useSaleReceivables } from "@/hooks/useSaleReceivables";
import { ManualReceivable, ReceivedReceipt, useManualReceivables, useReceivedReceipts, useReverseReceipt } from "@/hooks/useManualReceivables";
import { resolvePaymentLabel } from "@/lib/payment-methods";
import {
  filterBySituation, filterReceivableScope, isOverdue, plainText, receivableGroupKey, receivablePeriodError, receivableTotals,
  type ReceivableKind, type ReceivableRow, type ReceivableSituation,
} from "@/lib/receivables";
import ReceivablePaymentDialog from "./ReceivablePaymentDialog";
import ReceivableClientSheet, { type Note } from "./ReceivableClientSheet";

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

interface Props {
  companyId: string;
}

const ContasAReceberTab = ({ companyId }: Props) => {
  const [params, setParams] = useSearchParams();
  // Cliente aberto na aba lateral; fica em estado local porque a tela é montada duas vezes na área do cliente.
  const [openClient, setOpenClient] = useState<{ key: string; cliente: string; contractId: string | null; contractNumber: string | null; unitId: string | null } | null>(null);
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

  // Unidades (matriz + filiais) que o usuário pode consultar, já filtradas pela RLS.
  const { units, isLoading: loadingUnits } = useReceivableUnits(companyId);
  const [storedUnit, setStoredUnit] = usePersistentFilter<string>("ContasAReceber:unit", "");
  const allowAll = units.length > 1;

  // Unidade efetiva: mantém a escolha salva na sessão quando ainda é válida;
  // senão usa a empresa do contexto e, por fim, a primeira unidade disponível.
  const unitValue = useMemo(() => {
    if (storedUnit === ALL_UNITS && allowAll) return ALL_UNITS;
    if (storedUnit && units.some((u) => u.id === storedUnit)) return storedUnit;
    if (units.some((u) => u.id === companyId)) return companyId;
    return units[0]?.id || "";
  }, [storedUnit, units, allowAll, companyId]);

  const isAllUnits = unitValue === ALL_UNITS;
  const selectedUnit = useMemo(() => units.find((u) => u.id === unitValue) || null, [units, unitValue]);
  const unitNameById = useMemo(() => {
    const map = new Map<string, string>();
    units.forEach((u) => map.set(u.id, `${u.isMatriz ? "Matriz" : "Filial"} — ${u.name}`));
    return map;
  }, [units]);
  const unitLabel = isAllUnits
    ? "Todas as unidades"
    : selectedUnit
      ? `${selectedUnit.isMatriz ? "Matriz" : "Filial"} — ${selectedUnit.name}`
      : "";

  // Escopo das consultas ao banco: uma unidade específica ou o consolidado autorizado.
  const scopedCompanyIds = useMemo(() => {
    if (!companyId) return [];
    if (isAllUnits) return units.length ? units.map((u) => u.id) : [companyId];
    return [unitValue || companyId];
  }, [companyId, isAllUnits, units, unitValue]);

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
  const isLoading = loadingUnits || loadingExpeditions || loadingSales || loadingManual;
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
          unitId: exp.company_id || null,
          label: `NF ${exp.numero_nota || "s/n"}`, searchText: `NF ${exp.numero_nota || ""}`,
        };
      })
      .filter((n: Note) => n.total > 0);
    const vendas: Note[] = (saleReceivables as SaleReceivable[]).map((s) => ({
      id: s.id, kind: "sale" as const, cliente: s.cliente, total: s.total, pago: s.pago, saldo: s.saldo,
      due: s.due_date, date: dayBr(s.created_at), contractId: s.contract_id,
      unitId: s.company_id || null,
      label: `${s.is_service_sale ? "Serviço" : "Venda"} a prazo${s.sale_number ? ` #${s.sale_number}` : ""}${s.order_numero ? ` · OS ${s.order_numero}` : ""}`,
      searchText: [s.sale_number, s.order_numero, s.order_placa, s.contract?.contract_number, s.contract?.title, s.customer_document, s.notes, ...(s.items || []).map((i) => i.product_name)].filter(Boolean).join(" "),
      sale: s,
    }));
    const titulos: Note[] = (manualReceivables as ManualReceivable[]).map((t) => ({
      id: t.id, kind: "manual" as const, cliente: t.cliente, total: Number((t.valor + t.pago).toFixed(2)), pago: t.pago, saldo: t.valor,
      due: t.data_vencimento, date: t.data_servico || dayBr((t as any).created_at), contractId: t.contract_id,
      unitId: t.company_id || null,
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
    // Títulos de contrato aparecem pelo nome do contrato; os demais, pelo cliente.
    // No consolidado, a unidade de origem entra na chave para não misturar títulos de unidades diferentes.
    const map: Record<string, { key: string; cliente: string; contractId: string | null; contractNumber: string | null; unitId: string | null; total: number; pago: number; saldo: number; vencido: number; notas: Note[] }> = {};
    visible.forEach((n) => {
      const baseKey = receivableGroupKey(n);
      const key = isAllUnits ? `${baseKey}|${n.unitId || ""}` : baseKey;
      const c = n.contractId ? n.sale?.contract || n.title?.contract : null;
      if (!map[key]) {
        map[key] = {
          key, cliente: n.contractId ? c?.title || "Contrato" : n.cliente || "Sem cliente identificado",
          contractId: n.contractId, contractNumber: n.contractId ? c?.contract_number || "s/nº" : null,
          unitId: n.unitId || null,
          total: 0, pago: 0, saldo: 0, vencido: 0, notas: [],
        };
      }
      map[key].total += n.total;
      map[key].pago += n.pago;
      map[key].saldo += n.saldo;
      if (isOverdue(n, today)) map[key].vencido += n.saldo;
      map[key].notas.push(n);
    });
    return Object.values(map)
      .map((g) => ({ ...g, notas: [...g.notas].sort((a, b) => String(a.due || a.date || "").localeCompare(String(b.due || b.date || ""))) }))
      .sort((a, b) => b.saldo - a.saldo);
  }, [visible, today, isAllUnits]);

  const shownReceipts = useMemo(() => {
    const q = plainText(busca);
    return (receipts as ReceivedReceipt[]).filter((r) =>
      (!contrato || r.contractId === contrato) && (!q || plainText(`${r.cliente} ${r.descricao} ${r.observacao || ""}`).includes(q)));
  }, [receipts, contrato, busca]);
  const receivedTotal = shownReceipts.reduce((sum, r) => sum + Math.round(r.valor * 100), 0) / 100;

  const exportCsv = () => {
    const rows = situacao === "recebidos"
      ? [["Unidade", "Cliente", "Título", "Data do recebimento", "Forma de pagamento", "Valor recebido", "Observação"],
        ...shownReceipts.map((r) => [unitNameById.get(r.company_id) || "", r.cliente, r.descricao, brDate(r.data), r.forma ? resolvePaymentLabel(r.forma) : "", r.valor.toFixed(2), r.observacao || ""])]
      : [["Unidade", "Cliente", "Documento", "Contato", "Empresa", "Título", "Contrato", "Título do contrato", "Data", "Vencimento", "Valor total", "Recebido", "Em aberto", "Situação"],
        ...grouped.flatMap((g) => g.notas.map((n) => {
          const c = n.sale?.contract || n.title?.contract;
          return [
            unitNameById.get(n.unitId || "") || "",
            n.cliente,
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
    const unitSlug = isAllUnits
      ? "todas-unidades"
      : (selectedUnit?.name || "unidade").normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-zA-Z0-9]+/g, "-").toLowerCase();
    a.download = `contas-a-receber-${unitSlug}-${new Date().toISOString().slice(0, 10)}.csv`;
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
      <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
        <UnitSelector
          units={units}
          value={unitValue}
          onChange={(v) => { setStoredUnit(v); setOpenClient(null); }}
          allowAll={allowAll}
          loading={loadingUnits}
        />
        {unitLabel && (
          <p className="text-[11px] text-muted-foreground sm:text-right">
            Exibindo: <span className="font-medium text-foreground">{unitLabel}</span>
          </p>
        )}
      </div>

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
                  {isAllUnits && <TableHead>Unidade</TableHead>}
                  <TableHead>Cliente</TableHead>
                  <TableHead>Título</TableHead>
                  <TableHead>Forma</TableHead>
                  <TableHead className="text-right">Valor</TableHead>
                  <TableHead className="w-28"></TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {loadingReceipts && (
                  <TableRow><TableCell colSpan={isAllUnits ? 7 : 6} className="text-center py-8 text-muted-foreground">Carregando...</TableCell></TableRow>
                )}
                {!loadingReceipts && shownReceipts.length === 0 && (
                  <TableRow><TableCell colSpan={isAllUnits ? 7 : 6} className="text-center py-8 text-muted-foreground">Nenhum recebimento neste período</TableCell></TableRow>
                )}
                {shownReceipts.map((r) => (
                  <TableRow key={`${r.kind}-${r.id}`} className="text-xs">
                    <TableCell>{brDate(r.data)}</TableCell>
                    {isAllUnits && <TableCell className="text-muted-foreground">{unitNameById.get(r.company_id) || "—"}</TableCell>}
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
                <TableHead>Contrato / Cliente</TableHead>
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
                return (
                    <TableRow key={g.key} className="cursor-pointer hover:bg-muted/40" onClick={() => setOpenClient({ key: g.key, cliente: g.cliente, contractId: g.contractId, contractNumber: g.contractNumber, unitId: g.unitId })}>
                      <TableCell>
                        <button type="button" aria-label={`Abrir movimentos de ${g.cliente}`} className="flex items-center">
                          <ChevronRight className="h-4 w-4" />
                        </button>
                      </TableCell>
                      <TableCell className="font-medium">
                        {g.cliente}
                        {g.contractNumber && <Badge variant="secondary" className="ml-2 text-[10px]">Contrato {g.contractNumber}</Badge>}
                        {isAllUnits && g.unitId && (
                          <Badge variant="outline" className="ml-2 text-[10px]">{unitNameById.get(g.unitId) || "Unidade"}</Badge>
                        )}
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
                );
              })}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
      )}

      {openClient && (
        <ReceivableClientSheet
          key={openClient.key}
          titulo={openClient.cliente}
          contractNumber={openClient.contractNumber}
          notas={grouped.find((g) => g.key === openClient.key)?.notas || []}
          receipts={shownReceipts.filter((r) =>
            (openClient.contractId ? r.contractId === openClient.contractId : !r.contractId && r.cliente === openClient.cliente) &&
            (!isAllUnits || !openClient.unitId || r.company_id === openClient.unitId))}
          receiptLabel={receiptRange ? (de || ate ? `de ${receiptRange.label}` : receiptRange.label) : ""}
          today={today}
          onClose={() => setOpenClient(null)}
          onBaixar={setBaixando}
          onEstornar={setEstornando}
        />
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
