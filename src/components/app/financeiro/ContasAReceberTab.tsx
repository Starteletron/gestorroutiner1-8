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
import { Search, ChevronRight, FileDown, Paperclip, Undo2, X, Filter } from "lucide-react";
import { format } from "date-fns";
import { usePersistentFilter } from "@/hooks/usePersistentFilter";
import { useReceivableUnits } from "@/hooks/useReceivableUnits";
import UnitSelector, { ALL_UNITS } from "./UnitSelector";
import { SaleReceivable, useSaleReceivables } from "@/hooks/useSaleReceivables";
import { ManualReceivable, ReceivedReceipt, useManualReceivables, useReceivedReceipts, useReverseReceipt } from "@/hooks/useManualReceivables";
import { resolvePaymentLabel } from "@/lib/payment-methods";
import {
  filterBySituation, filterReceivableScope, isOverdue, plainText, receivableGroupKey, receivablePeriodError,
  receivableSituationCounts, receivableTotals,
  type ReceivableSituation,
} from "@/lib/receivables";
import { useReceivableAdvanceUsages } from "@/hooks/useReceivableAdvanceUsages";
import { cn } from "@/lib/utils";
import {
  advanceReceiptHaystack, advanceReceiptMatchesNote, isAdvanceReceipt, receiptPaymentLabel,
} from "@/lib/advance-receipts";
import AdvanceReceiptInfo from "./AdvanceReceiptInfo";
import ReceivablePaymentDialog from "./ReceivablePaymentDialog";
import ReceivableClientSheet, { type Note } from "./ReceivableClientSheet";
import ReceivableKpiCards, { buildReceivableKpis } from "./ReceivableKpiCards";
import ReceivableSituationTabs, { type SituationTab } from "./ReceivableSituationTabs";
import ExportReceivablesReportDialog from "./ExportReceivablesReportDialog";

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

const SITUATIONS: { value: ReceivableSituation; label: string; tone?: string }[] = [
  { value: "abertos", label: "Em aberto" },
  { value: "vencidos", label: "Vencidos", tone: "text-destructive" },
  { value: "a_vencer", label: "A vencer", tone: "text-sky-600 dark:text-sky-400" },
  { value: "parciais", label: "Parciais", tone: "text-blue-600 dark:text-blue-400" },
  { value: "recebidos", label: "Recebidos", tone: "text-emerald-600 dark:text-emerald-400" },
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
  const [reportOpen, setReportOpen] = useState(false);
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

  // Unidade efetiva (quando o seletor ainda não carregou, usa a empresa do contexto).
  const activeUnitId = unitValue || companyId;

  // IDs de todo o grupo empresarial (matriz + filiais) para as consultas ao banco.
  // A separação por unidade é feita em memória pelo unitId efetivo de cada registro,
  // porque notas da filial podem estar gravadas com o company_id da matriz.
  const groupIds = useMemo(() => {
    const ids = units.length ? units.map((u) => u.id) : [companyId];
    return Array.from(new Set([companyId, ...ids].filter(Boolean)));
  }, [units, companyId]);

  // Títulos lançados à mão não têm filial de origem: valem pelo company_id.
  const scopedCompanyIds = useMemo(() => {
    if (!companyId) return [];
    if (isAllUnits) return groupIds;
    return [activeUnitId];
  }, [companyId, isAllUnits, groupIds, activeUnitId]);

  const { data, isLoading: loadingExpeditions } = useQuery({
    queryKey: ["expedition-receivables", groupIds.join(",")],
    queryFn: async () => {
      if (groupIds.length === 0) return { expeditions: [], payments: [] };
      const { data: expeditions, error } = await supabase
        .from("warehouse_expeditions")
        .select("*")
        .in("company_id", groupIds)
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
    enabled: groupIds.length > 0,
  });

  const { data: saleReceivables = [], isLoading: loadingSales, error: salesError } = useSaleReceivables(groupIds);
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
    receiptRange ? groupIds : [], receiptRange?.de || "", receiptRange?.ate || "",
  );
  // Utilizações de adiantamento entram no histórico como modalidade própria (não são nova entrada de caixa).
  const { data: advanceReceipts = [], isLoading: loadingAdvances } = useReceivableAdvanceUsages(
    receiptRange ? groupIds : [], receiptRange?.de || "", receiptRange?.ate || "",
  );
  const allReceipts = useMemo(() => {
    const list = [...(receipts as ReceivedReceipt[]), ...advanceReceipts];
    if (isAllUnits) return list;
    return list.filter((r) => r.company_id === activeUnitId);
  }, [receipts, advanceReceipts, isAllUnits, activeUnitId]);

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
          unitId: exp.source_branch_id || exp.issuer_company_id || exp.company_id || null,
          label: `NF ${exp.numero_nota || "s/n"}`, searchText: `NF ${exp.numero_nota || ""}`,
        };
      })
      .filter((n: Note) => n.total > 0);
    const vendas: Note[] = (saleReceivables as SaleReceivable[]).map((s) => ({
      id: s.id, kind: "sale" as const, cliente: s.cliente, total: s.total, pago: s.pago, saldo: s.saldo,
      due: s.due_date, date: dayBr(s.created_at), contractId: s.contract_id,
      unitId: s.branch_id || s.company_id || null,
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
    const list = [...titulos, ...vendas, ...expedicoes];
    // Unidade específica: só entram os títulos cuja origem real é aquela unidade.
    if (isAllUnits) return list;
    return list.filter((n) => n.unitId === activeUnitId);
  }, [data, saleReceivables, manualReceivables, isAllUnits, activeUnitId]);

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
  const situationCounts = useMemo(() => receivableSituationCounts(scoped, today), [scoped, today]);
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
    return allReceipts.filter((r) => {
      if (contrato && r.contractId !== contrato) return false;
      if (!q) return true;
      const haystack = isAdvanceReceipt(r)
        ? advanceReceiptHaystack(r)
        : `${r.cliente} ${r.descricao} ${r.observacao || ""}`;
      return plainText(haystack).includes(q);
    });
  }, [allReceipts, contrato, busca]);
  // O total "Recebido" considera apenas entradas financeiras convencionais:
  // a utilização de adiantamento não é nova entrada de caixa/banco (o recurso já entrou no adiantamento).
  const receivedTotal = shownReceipts.reduce(
    (sum, r) => (isAdvanceReceipt(r) ? sum : sum + Math.round(r.valor * 100)), 0,
  ) / 100;
  const advanceReceiptsShown = shownReceipts.filter(isAdvanceReceipt);
  const advanceTotal = advanceReceiptsShown.reduce((sum, r) => sum + Math.round(r.valor * 100), 0) / 100;

  const exportCsv = () => {
    const rows = situacao === "recebidos"
      ? [["Unidade", "Cliente", "Título", "Data do recebimento", "Forma de pagamento", "Valor recebido", "Adiantamento de origem", "Saldo anterior", "Saldo restante", "Responsável", "Observação"],
        ...shownReceipts.map((r) => isAdvanceReceipt(r)
          ? [
              unitNameById.get(r.company_id) || "", r.cliente, r.descricao, brDate(r.data), receiptPaymentLabel(r.forma),
              r.valor.toFixed(2), r.advanceLabel,
              r.previousBalance !== null ? r.previousBalance.toFixed(2) : "",
              r.remainingBalance !== null ? r.remainingBalance.toFixed(2) : "",
              r.userName || "", r.observacao || "",
            ]
          : [
              unitNameById.get(r.company_id) || "", r.cliente, r.descricao, brDate(r.data),
              r.forma ? resolvePaymentLabel(r.forma) : "", r.valor.toFixed(2), "", "", "", "", r.observacao || "",
            ])]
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
    const blob = new Blob(["﻿" + csv], { type: "text/csv;charset=utf-8;" });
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

  const kpis = buildReceivableKpis({
    saldo: totals.saldo,
    vencido: totals.vencido,
    aVencer: totals.aVencer,
    titulos: totals.titulos,
    parciais: totals.parciais,
    receivedTotal,
    receiptsCount: shownReceipts.length - advanceReceiptsShown.length,
    receiptLabel: receiptRange ? (de || ate ? "no período" : "neste mês") : "",
    advanceTotal,
    advanceCount: advanceReceiptsShown.length,
  });

  const tabs: SituationTab[] = SITUATIONS.map((s) => ({
    value: s.value,
    label: s.label,
    tone: s.tone,
    count: s.value === "recebidos" ? shownReceipts.length : situationCounts[s.value],
  }));

  const clearFilters = () => {
    setTyped("");
    setParam({ cr_sit: "", cr_de: "", cr_ate: "", cr_contrato: "", cr_q: "" });
  };

  return (
    <div className="space-y-3 pb-6 sm:space-y-4">
      {/* Cabeçalho: unidade de consulta */}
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

      {/* Indicadores */}
      <ReceivableKpiCards items={kpis} loading={isLoading} />

      {/* Abas de situação */}
      <ReceivableSituationTabs tabs={tabs} value={situacao} onChange={(v) => setParam({ cr_sit: v === "abertos" ? "" : v })} />

      {/* Filtros */}
      <div className="rounded-xl border border-border/70 bg-card p-2.5 shadow-sm sm:p-3">
        <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-[minmax(0,1fr)_150px_150px_220px_auto] lg:items-center">
          <div className="relative sm:col-span-2 lg:col-span-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={typed}
              onChange={(e) => { setTyped(e.target.value); setParam({ cr_q: e.target.value }); }}
              placeholder="Buscar cliente, CPF/CNPJ, contrato, placa ou título..."
              aria-label="Buscar em contas a receber"
              className="h-10 pl-9 text-sm"
            />
          </div>
          <div className="grid grid-cols-2 gap-2 sm:col-span-2 lg:col-span-1 lg:contents">
            <Input type="date" className="h-10 text-sm" value={de} max={ate || undefined} onChange={(e) => setParam({ cr_de: e.target.value })}
              aria-label="Data inicial" title={situacao === "recebidos" ? "Recebido a partir de" : "Vencimento a partir de"} />
            <Input type="date" className="h-10 text-sm" value={ate} min={de || undefined} onChange={(e) => setParam({ cr_ate: e.target.value })}
              aria-label="Data final" title={situacao === "recebidos" ? "Recebido até" : "Vencimento até"} />
          </div>
          <select
            aria-label="Contrato"
            value={contrato}
            onChange={(e) => setParam({ cr_contrato: e.target.value })}
            className="h-10 w-full rounded-md border border-input bg-background px-2.5 text-sm"
          >
            <option value="">Todos os contratos</option>
            {contracts.map(([id, label]) => <option key={id} value={id}>{label}</option>)}
          </select>
          <div className="flex gap-2 sm:col-span-2 lg:col-span-1">
            {hasFilter && (
              <Button variant="ghost" size="sm" className="h-10 flex-1 text-xs sm:flex-none" onClick={clearFilters}>
                <X className="mr-1 h-4 w-4" /> Limpar
              </Button>
            )}
            <Button variant="outline" size="sm" className="h-10 flex-1 text-xs sm:flex-none" onClick={() => setReportOpen(true)}
              disabled={situacao === "recebidos" ? shownReceipts.length === 0 : grouped.length === 0}>
              <FileDown className="mr-1.5 h-4 w-4" /> Relatórios
            </Button>
            <Button variant="ghost" size="sm" className="h-10 flex-1 text-xs sm:flex-none" onClick={exportCsv}
              disabled={situacao === "recebidos" ? shownReceipts.length === 0 : grouped.length === 0}>
              CSV
            </Button>
          </div>
        </div>
        <p className="mt-2 flex items-start gap-1.5 text-[11px] text-muted-foreground">
          <Filter className="mt-0.5 h-3 w-3 shrink-0" />
          {situacao === "recebidos"
            ? `As datas filtram o dia do recebimento. Mostrando recebimentos ${receiptRange?.label || ""}.`
            : "As datas filtram o vencimento dos títulos; sem vencimento, vale a data da venda."}
        </p>
      </div>
      {periodError && <p role="alert" className="text-xs text-destructive">{periodError}</p>}
      {loadError && <p role="alert" className="text-xs text-destructive">Não foi possível carregar todos os títulos. Atualize a página para tentar de novo.</p>}

      {situacao === "recebidos" ? (
        <>
          {/* Resumo por forma de recebimento (inclui Utilização de Adiantamento) */}
          {shownReceipts.length > 0 && (
            <div className="flex flex-wrap gap-2" aria-label="Resumo por forma de recebimento">
              {Object.entries(
                shownReceipts.reduce<Record<string, { label: string; total: number; count: number; advance: boolean }>>((acc, r) => {
                  const advance = isAdvanceReceipt(r);
                  const key = advance ? "adiantamento" : String(r.forma || "outros");
                  const label = advance ? receiptPaymentLabel(r.forma) : r.forma ? resolvePaymentLabel(r.forma) : "Outros";
                  const cur = acc[key] || { label, total: 0, count: 0, advance };
                  cur.total = Math.round((cur.total + r.valor) * 100) / 100;
                  cur.count += 1;
                  acc[key] = cur;
                  return acc;
                }, {}),
              )
                .sort((a, b) => b[1].total - a[1].total)
                .map(([key, v]) => (
                  <div
                    key={key}
                    className={cn(
                      "rounded-lg border px-2.5 py-1.5 text-[11px]",
                      v.advance
                        ? "border-violet-500/40 bg-violet-500/[0.06]"
                        : "border-border/70 bg-card",
                    )}
                  >
                    <p className="text-muted-foreground">
                      {v.label} <span className="text-[10px]">({v.count})</span>
                    </p>
                    <p className={cn("font-semibold tabular-nums", v.advance ? "text-violet-700 dark:text-violet-300" : "text-emerald-600 dark:text-emerald-400")}>
                      {formatPrice(v.total)}
                    </p>
                  </div>
                ))}
            </div>
          )}

          {/* Recebidos — desktop */}
          <Card className="hidden overflow-hidden md:block">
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
                  {(loadingReceipts || loadingAdvances) && (
                    <TableRow><TableCell colSpan={isAllUnits ? 7 : 6} className="py-8 text-center text-muted-foreground">Carregando...</TableCell></TableRow>
                  )}
                  {!loadingReceipts && !loadingAdvances && shownReceipts.length === 0 && (
                    <TableRow><TableCell colSpan={isAllUnits ? 7 : 6} className="py-8 text-center text-muted-foreground">Nenhum recebimento neste período</TableCell></TableRow>
                  )}
                  {shownReceipts.map((r) => (
                    <TableRow key={`${r.kind}-${r.id}`} className="text-xs align-top">
                      <TableCell className="whitespace-nowrap">{brDate(r.data)}</TableCell>
                      {isAllUnits && <TableCell className="text-muted-foreground">{unitNameById.get(r.company_id) || "—"}</TableCell>}
                      <TableCell className="font-medium">{r.cliente}</TableCell>
                      <TableCell>
                        {isAdvanceReceipt(r) ? (
                          <AdvanceReceiptInfo receipt={r} />
                        ) : (
                          <>
                            <span>{r.descricao}</span>
                            {r.observacao && r.kind === "sale" && <span className="block text-muted-foreground">{r.observacao}</span>}
                          </>
                        )}
                      </TableCell>
                      <TableCell>
                        {isAdvanceReceipt(r) ? (
                          <Badge
                            variant="outline"
                            className="border-violet-500/40 bg-violet-500/10 text-[10px] text-violet-700 dark:text-violet-300"
                          >
                            {receiptPaymentLabel(r.forma)}
                          </Badge>
                        ) : (
                          r.forma ? resolvePaymentLabel(r.forma) : "—"
                        )}
                      </TableCell>
                      <TableCell className="text-right font-medium tabular-nums text-emerald-600 dark:text-emerald-400">{formatPrice(r.valor)}</TableCell>
                      <TableCell className="text-right">
                        <span className="inline-flex items-center gap-1.5">
                          {r.comprovante_url && /^https?:/.test(r.comprovante_url) && (
                            <a href={r.comprovante_url} target="_blank" rel="noreferrer" title="Ver comprovante" className="text-muted-foreground hover:text-foreground">
                              <Paperclip className="h-3.5 w-3.5" />
                            </a>
                          )}
                          {isAdvanceReceipt(r) ? (
                            <span className="text-[10px] text-muted-foreground" title="A utilização é estornada pelo cancelamento do adiantamento ou pelo estorno do título de origem.">
                              Ver adiantamento
                            </span>
                          ) : (
                            <Button size="sm" variant="outline" className="h-7 text-[11px]" onClick={() => setEstornando(r)}>
                              <Undo2 className="mr-1 h-3 w-3" /> Estornar
                            </Button>
                          )}
                        </span>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>

          {/* Recebidos — celular */}
          <div className="space-y-2 md:hidden">
            {(loadingReceipts || loadingAdvances) && <p className="py-8 text-center text-sm text-muted-foreground">Carregando...</p>}
            {!loadingReceipts && !loadingAdvances && shownReceipts.length === 0 && (
              <p className="rounded-xl border border-dashed border-border py-8 text-center text-sm text-muted-foreground">Nenhum recebimento neste período</p>
            )}
            {shownReceipts.map((r) => (
              <div key={`${r.kind}-${r.id}`} className="rounded-xl border border-border bg-card p-3 shadow-sm">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold">{r.cliente}</p>
                    {!isAdvanceReceipt(r) && <p className="truncate text-[11px] text-muted-foreground">{r.descricao}</p>}
                    {isAllUnits && <p className="truncate text-[11px] text-muted-foreground">{unitNameById.get(r.company_id) || "—"}</p>}
                  </div>
                  <p className="shrink-0 text-sm font-semibold tabular-nums text-emerald-600 dark:text-emerald-400">{formatPrice(r.valor)}</p>
                </div>
                {isAdvanceReceipt(r) && <AdvanceReceiptInfo receipt={r} className="mt-2" />}
                <div className="mt-2 flex items-center justify-between gap-2 text-[11px] text-muted-foreground">
                  <span>{brDate(r.data)}{r.forma ? ` · ${receiptPaymentLabel(r.forma)}` : ""}</span>
                  <span className="inline-flex items-center gap-1.5">
                    {r.comprovante_url && /^https?:/.test(r.comprovante_url) && (
                      <a href={r.comprovante_url} target="_blank" rel="noreferrer" title="Ver comprovante" className="text-muted-foreground hover:text-foreground">
                        <Paperclip className="h-3.5 w-3.5" />
                      </a>
                    )}
                    {!isAdvanceReceipt(r) && (
                      <Button size="sm" variant="outline" className="h-7 text-[11px]" onClick={() => setEstornando(r)}>
                        <Undo2 className="mr-1 h-3 w-3" /> Estornar
                      </Button>
                    )}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </>
      ) : (
        <>
          {/* Lista principal — desktop / tablet */}
          <Card className="hidden overflow-hidden md:block">
            <CardContent className="p-0">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="w-10"></TableHead>
                    <TableHead>Contrato / Cliente</TableHead>
                    <TableHead className="text-center">Títulos</TableHead>
                    <TableHead className="text-right">Valor total</TableHead>
                    <TableHead className="text-right">Recebido</TableHead>
                    <TableHead className="text-right">Saldo em aberto</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {isLoading && (
                    <TableRow><TableCell colSpan={6} className="py-8 text-center text-muted-foreground">Carregando...</TableCell></TableRow>
                  )}
                  {!isLoading && grouped.length === 0 && (
                    <TableRow><TableCell colSpan={6} className="py-8 text-center text-muted-foreground">
                      {hasFilter ? "Nenhum título encontrado com estes filtros" : "Nenhum título pendente de recebimento"}
                    </TableCell></TableRow>
                  )}
                  {grouped.map((g) => (
                    <TableRow
                      key={g.key}
                      className="cursor-pointer transition-colors hover:bg-muted/40"
                      onClick={() => setOpenClient({ key: g.key, cliente: g.cliente, contractId: g.contractId, contractNumber: g.contractNumber, unitId: g.unitId })}
                    >
                      <TableCell className="pr-0">
                        <button
                          type="button"
                          aria-label={`Abrir títulos de ${g.cliente}`}
                          className="flex h-9 w-9 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-primary/10 hover:text-primary"
                          onClick={(e) => {
                            e.stopPropagation();
                            setOpenClient({ key: g.key, cliente: g.cliente, contractId: g.contractId, contractNumber: g.contractNumber, unitId: g.unitId });
                          }}
                        >
                          <ChevronRight className="h-4 w-4" />
                        </button>
                      </TableCell>
                      <TableCell className="font-medium">
                        <span className="block">{g.cliente}</span>
                        <span className="mt-1 flex flex-wrap items-center gap-1.5">
                          {g.contractNumber && <Badge variant="secondary" className="text-[10px]">Contrato {g.contractNumber}</Badge>}
                          {isAllUnits && g.unitId && (
                            <Badge variant="outline" className="text-[10px]">{unitNameById.get(g.unitId) || "Unidade"}</Badge>
                          )}
                          {g.vencido > 0 && (
                            <Badge variant="outline" className="border-destructive/40 text-[10px] text-destructive">
                              {formatPrice(g.vencido)} vencido
                            </Badge>
                          )}
                        </span>
                      </TableCell>
                      <TableCell className="text-center tabular-nums">{g.notas.length}</TableCell>
                      <TableCell className="text-right tabular-nums">{formatPrice(g.total)}</TableCell>
                      <TableCell className="text-right tabular-nums text-emerald-600 dark:text-emerald-400">{formatPrice(g.pago)}</TableCell>
                      <TableCell className="text-right font-semibold tabular-nums text-amber-600 dark:text-amber-400">{formatPrice(g.saldo)}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>

          {/* Lista principal — celular */}
          <div className="space-y-2 md:hidden">
            {isLoading && <p className="py-8 text-center text-sm text-muted-foreground">Carregando...</p>}
            {!isLoading && grouped.length === 0 && (
              <p className="rounded-xl border border-dashed border-border py-8 text-center text-sm text-muted-foreground">
                {hasFilter ? "Nenhum título encontrado com estes filtros" : "Nenhum título pendente de recebimento"}
              </p>
            )}
            {grouped.map((g) => (
              <button
                key={g.key}
                type="button"
                onClick={() => setOpenClient({ key: g.key, cliente: g.cliente, contractId: g.contractId, contractNumber: g.contractNumber, unitId: g.unitId })}
                className="w-full rounded-xl border border-border bg-card p-3 text-left shadow-sm transition-colors active:bg-muted/50"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold">{g.cliente}</p>
                    <span className="mt-1 flex flex-wrap items-center gap-1.5">
                      {g.contractNumber && <Badge variant="secondary" className="text-[10px]">Contrato {g.contractNumber}</Badge>}
                      {isAllUnits && g.unitId && <Badge variant="outline" className="text-[10px]">{unitNameById.get(g.unitId) || "Unidade"}</Badge>}
                      <Badge variant="outline" className="text-[10px]">{g.notas.length} título(s)</Badge>
                    </span>
                  </div>
                  <ChevronRight className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" />
                </div>
                <div className="mt-2 grid grid-cols-3 gap-2 rounded-lg bg-muted/40 p-2 text-[11px]">
                  <div>
                    <p className="text-muted-foreground">Total</p>
                    <p className="font-medium tabular-nums">{formatPrice(g.total)}</p>
                  </div>
                  <div>
                    <p className="text-muted-foreground">Recebido</p>
                    <p className="font-medium tabular-nums text-emerald-600 dark:text-emerald-400">{formatPrice(g.pago)}</p>
                  </div>
                  <div>
                    <p className="text-muted-foreground">Em aberto</p>
                    <p className="font-semibold tabular-nums text-amber-600 dark:text-amber-400">{formatPrice(g.saldo)}</p>
                  </div>
                </div>
                {g.vencido > 0 && (
                  <p className="mt-2 text-[11px] font-medium text-destructive">{formatPrice(g.vencido)} vencido</p>
                )}
              </button>
            ))}
          </div>
        </>
      )}

      {openClient && (
        <ReceivableClientSheet
          key={`${openClient.key}|${openClient.unitId || ""}`}
          titulo={openClient.cliente}
          contractNumber={openClient.contractNumber}
          notas={grouped.find((g) => g.key === openClient.key)?.notas || []}
          receipts={shownReceipts.filter((r) =>
            (openClient.contractId ? r.contractId === openClient.contractId : !r.contractId && r.cliente === openClient.cliente) &&
            (!isAllUnits || !openClient.unitId || r.company_id === openClient.unitId))}
          advances={advanceReceipts.filter((r) => {
            if (isAllUnits && openClient.unitId && r.company_id !== openClient.unitId) return false;
            const groupNotes = grouped.find((g) => g.key === openClient.key)?.notas || [];
            if (groupNotes.some((n) => advanceReceiptMatchesNote(r, n))) return true;
            return plainText(r.cliente) === plainText(openClient.cliente);
          })}
          receiptLabel={receiptRange ? (de || ate ? `de ${receiptRange.label}` : receiptRange.label) : ""}
          today={today}
          onClose={() => setOpenClient(null)}
          onBaixar={setBaixando}
          onEstornar={setEstornando}
        />
      )}

      <ReceivablePaymentDialog sale={baixando?.sale || null} title={baixando?.title || null} onClose={() => setBaixando(null)} />

      <ExportReceivablesReportDialog
        open={reportOpen}
        onOpenChange={setReportOpen}
        notes={visible}
        receipts={shownReceipts}
        filters={{ situacao, de, ate, contrato, busca }}
        unitLabel={unitLabel || "Todas as unidades"}
        groupIds={groupIds}
        unitNameById={unitNameById}
        today={today}
      />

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
