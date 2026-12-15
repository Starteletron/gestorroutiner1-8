import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useClient } from "@/contexts/ClientContext";
import { useClientThemeClasses } from "@/hooks/useClientThemeClasses";
import { cn } from "@/lib/utils";
import { format, parseISO } from "date-fns";
import { ptBR } from "date-fns/locale";
import {
  FileText, Package, DollarSign, TrendingUp, FileCheck, FileX,
  Image as ImageIcon, ShoppingBag, Building2, Ban,
  ChevronRight, Users, Download,
} from "lucide-react";

import {
  BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid,
  PieChart, Pie, Cell, Legend, AreaChart, Area,
} from "recharts";
import { SalesDrillDown } from "./SalesDrillDown";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";


const fmtBRL = (v: number) =>
  v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

const fmtCompactBRL = (v: number) => {
  if (v >= 1_000_000) return `R$${(v / 1_000_000).toFixed(1)}M`;
  if (v >= 1_000) return `R$${(v / 1_000).toFixed(0)}k`;
  return `R$${v.toFixed(0)}`;
};

const STATUS_COLORS: Record<string, string> = {
  pendente: "#94a3b8",
  separando: "#f97316",
  separado: "#6366f1",
  expedido: "#3b82f6",
  concluido: "#10b981",
};

const STATUS_LABEL: Record<string, string> = {
  pendente: "Pendente",
  separando: "Separando",
  separado: "Separado",
  expedido: "Expedido",
  concluido: "Concluído",
};

const UNIDADE_COLORS = ["#10b981", "#3b82f6", "#a855f7", "#f59e0b", "#ec4899", "#06b6d4"];

const ExpeditionSalesDashboard = () => {
  const { selectedCompany } = useClient();
  const { isDark, theme } = useClientThemeClasses();
  const companyId = selectedCompany?.id;
  const isMatriz = !(selectedCompany as any)?.matriz_id;
  const [analysisMode, setAnalysisMode] = useState<"all" | "single" | "multi">("all");
  const [selectedUnitIds, setSelectedUnitIds] = useState<string[]>([]);
  const [periodStart, setPeriodStart] = useState<string>("");
  const [periodEnd, setPeriodEnd] = useState<string>("");

  const { data: branches = [] } = useQuery({
    queryKey: ["company-branches-exp-dash-v2", companyId, isMatriz],
    queryFn: async () => {
      if (!isMatriz || !companyId) return [];
      // Try RPC first (returns only branches user can access)
      const { data: rpcData } = await (supabase as any).rpc("get_company_branches", { p_company_id: companyId });
      if (rpcData && rpcData.length > 0) return rpcData;
      // Fallback: direct query (relies on RLS)
      const { data, error } = await supabase
        .from("companies")
        .select("id, razao_social, nome_fantasia")
        .eq("matriz_id", companyId);
      if (error) throw error;
      return data || [];
    },
    enabled: !!companyId && isMatriz,
  });

  const scopedIds = useMemo(() => {
    if (!companyId) return [];
    if (!isMatriz) {
      // viewing as branch: include matriz so matriz's notes appear too
      const matrizId = (selectedCompany as any)?.matriz_id;
      return matrizId ? [companyId, matrizId] : [companyId];
    }
    return [companyId, ...branches.map((b: any) => b.id)];
  }, [companyId, isMatriz, branches, selectedCompany]);

  const { data: expeditions = [] } = useQuery({
    queryKey: ["exp-sales-dash", scopedIds.join(",")],
    queryFn: async () => {
      if (scopedIds.length === 0) return [];
      const { data, error } = await supabase
        .from("warehouse_expeditions")
        .select("*")
        .in("company_id", scopedIds)
        .order("created_at", { ascending: false });
      if (error) throw error;
      return data || [];
    },
    enabled: scopedIds.length > 0,
  });

  const expIds = expeditions.map((e: any) => e.id);
  const { data: items = [] } = useQuery({
    queryKey: ["exp-sales-dash-items", expIds],
    queryFn: async () => {
      if (expIds.length === 0) return [];
      const [linkedRes, unlinkedRes] = await Promise.all([
        supabase
          .from("warehouse_expedition_items")
          .select("*, products(name, sku, price, cost, unit)")
          .in("expedition_id", expIds),
        supabase
          .from("warehouse_expedition_unlinked_items")
          .select("*")
          .in("expedition_id", expIds),
      ]);
      if (linkedRes.error) throw linkedRes.error;
      if (unlinkedRes.error) throw unlinkedRes.error;
      const linked = (linkedRes.data || []).map((it: any) => ({ ...it, isNew: false }));
      const unlinked = (unlinkedRes.data || []).map((it: any) => ({
        id: it.id,
        expedition_id: it.expedition_id,
        product_name: it.product_description || it.product_code || "Produto novo",
        product_code: it.product_code,
        quantity: it.quantity,
        unit_price: it.unit_price,
        total_price: it.total_price,
        products: { price: it.unit_price, cost: 0, unit: null },
        isNew: true,
      }));
      return [...linked, ...unlinked];

    },
    enabled: expIds.length > 0,
  });

  // Resolve names for any company id referenced by expeditions (matriz, branches, parent)
  const extraIds = useMemo(() => {
    const known = new Set<string>([
      ...(selectedCompany ? [selectedCompany.id] : []),
      ...branches.map((b: any) => b.id),
    ]);
    return Array.from(new Set(expeditions.map((e: any) => e.company_id).filter((id: string) => id && !known.has(id))));
  }, [expeditions, selectedCompany, branches]);

  const { data: extraCompanies = [] } = useQuery({
    queryKey: ["exp-dash-extra-companies", extraIds],
    queryFn: async () => {
      if (extraIds.length === 0) return [];
      const { data, error } = await supabase
        .from("companies")
        .select("id, razao_social, nome_fantasia")
        .in("id", extraIds);
      if (error) throw error;
      return data || [];
    },
    enabled: extraIds.length > 0,
  });

  const companyNameMap = useMemo(() => {
    const map: Record<string, string> = {};
    if (selectedCompany) {
      map[selectedCompany.id] = selectedCompany.nome_fantasia || selectedCompany.razao_social || "Empresa";
    }
    branches.forEach((b: any) => {
      map[b.id] = b.nome_fantasia || b.razao_social || "Filial";
    });
    extraCompanies.forEach((c: any) => {
      map[c.id] = c.nome_fantasia || c.razao_social || "Unidade";
    });
    return map;
  }, [selectedCompany, branches, extraCompanies]);

  // Filter by analysis mode
  const activeUnitIds = useMemo(() => {
    if (analysisMode === "all" || selectedUnitIds.length === 0) return null; // null = all
    return new Set(selectedUnitIds);
  }, [analysisMode, selectedUnitIds]);

  const dashboard = useMemo(() => {
    const startTs = periodStart ? new Date(periodStart + "T00:00:00").getTime() : null;
    const endTs = periodEnd ? new Date(periodEnd + "T23:59:59.999").getTime() : null;
    const filteredExpeditions = (activeUnitIds
      ? expeditions.filter((e: any) => activeUnitIds.has(e.company_id))
      : expeditions
    ).filter((e: any) => {
      if (!startTs && !endTs) return true;
      const dateStr = e.data_venda || e.created_at;
      if (!dateStr) return false;
      const t = new Date(dateStr).getTime();
      if (startTs && t < startTs) return false;
      if (endTs && t > endTs) return false;
      return true;
    });
    const allowedExpIds = new Set(filteredExpeditions.map((e: any) => e.id));
    const filteredItems = items.filter((it: any) => allowedExpIds.has(it.expedition_id));


    const itemsByExp: Record<string, any[]> = {};
    filteredItems.forEach((it: any) => {
      (itemsByExp[it.expedition_id] ||= []).push(it);
    });

    // Determine matriz id (works whether user is viewing matriz or branch)
    const matrizId = isMatriz
      ? companyId
      : (selectedCompany as any)?.matriz_id || null;

    const rows = filteredExpeditions
      .filter((e: any) => {
        const isSite = e.observacao?.toLowerCase().includes("site") || (e.numero_nota && e.numero_nota.length > 10);
        return !isSite;
      })
      .map((e: any) => {
        const its = itemsByExp[e.id] || [];
        const qtd = its.reduce((s, i) => s + (Number(i.quantity) || 0), 0);
        const custoTotal = its.reduce((s, i) => s + (Number(i.quantity) || 0) * (Number(i.products?.cost) || 0), 0);
        const valorCalc = its.reduce((s, i) => {
          const price = Number(i.products?.price) || Number(i.unit_price) || 0;
          return s + (Number(i.quantity) || 0) * price;
        }, 0);
        const valor = Number(e.valor_nota) > 0 ? Number(e.valor_nota) : valorCalc;
        const lucro = valor - custoTotal;
        const margem = valor > 0 ? (lucro / valor) * 100 : 0;
        const effectiveCompanyId = e.source_branch_id || e.company_id;
        const tipo: "Matriz" | "Filial" = effectiveCompanyId === matrizId ? "Matriz" : "Filial";
        return {
          id: e.id,
          companyId: effectiveCompanyId,
          nota: e.numero_nota || "—",
          cliente: e.cliente_nome || e.cliente_razao_social || "Consumidor Final",
          unidade: companyNameMap[effectiveCompanyId] || "—",
          tipo,
          status: e.status,
          qtd,
          valor,
          createdAt: e.data_venda || e.created_at,
          hasNF: !!e.nota_fiscal_url,
          hasTermo: !!(e.termo_autorizacao_url || e.termo_gerado_url),
          hasFotos: Array.isArray(e.fotos) && e.fotos.length > 0,
          custo: custoTotal,
          lucro,
          margem,
          items: its,
        };
      });

    const matrizRows = rows.filter((r) => r.tipo === "Matriz");
    const filialRows = rows.filter((r) => r.tipo === "Filial");

    const ativos = rows.filter((r) => r.status !== "cancelado");
    const totalsCalculated = {
      notas: rows.length,
      valor: ativos.reduce((s, r) => s + r.valor, 0),
      itens: ativos.reduce((s, r) => s + r.qtd, 0),
      custoTotal: ativos.reduce((s, r) => s + r.custo, 0),
      lucroTotal: ativos.reduce((s, r) => s + r.lucro, 0),
      comNF: rows.filter((r) => r.hasNF).length,
      semNF: ativos.filter((r) => !r.hasNF).length,
      semTermo: ativos.filter((r) => !r.hasTermo).length,
      semDocs: ativos.filter((r) => !r.hasNF && !r.hasTermo).length,
      comFoto: rows.filter((r) => r.hasFotos).length,
      concluidas: rows.filter((r) => r.status === "concluido").length,
      canceladas: rows.filter((r) => r.status === "cancelado").length,
      matrizValor: matrizRows.filter((r) => r.status !== "cancelado").reduce((s, r) => s + r.valor, 0),
      filialValor: filialRows.filter((r) => r.status !== "cancelado").reduce((s, r) => s + r.valor, 0),
      matrizNotas: matrizRows.length,
      filialNotas: filialRows.length,
    };
    const margemMedia = totalsCalculated.valor > 0 ? (totalsCalculated.lucroTotal / totalsCalculated.valor) * 100 : 0;
    const totals = { ...totalsCalculated, margemMedia };

    const semDocsList = ativos
      .filter((r) => !r.hasNF || !r.hasTermo)
      .sort((a, b) => (b.createdAt || "").localeCompare(a.createdAt || ""))
      .slice(0, 12);

    // by unidade
    const unidadeMap: Record<string, { unidade: string; tipo: string; valor: number; notas: number; itens: number }> = {};
    rows.forEach((r) => {
      unidadeMap[r.unidade] ||= { unidade: r.unidade, tipo: r.tipo, valor: 0, notas: 0, itens: 0 };
      unidadeMap[r.unidade].valor += r.valor;
      unidadeMap[r.unidade].notas += 1;
      unidadeMap[r.unidade].itens += r.qtd;
    });

    // by status
    const statusMap: Record<string, number> = {};
    rows.forEach((r) => {
      statusMap[r.status] = (statusMap[r.status] || 0) + 1;
    });

    // top produtos — includes linked + unlinked (Novo). Revenue uses unit_price fallback.
    const expToCompany: Record<string, string> = {};
    filteredExpeditions.forEach((e: any) => { 
      expToCompany[e.id] = e.source_branch_id || e.company_id; 
    });
    const prodMap: Record<string, { name: string; sku?: string; unit?: string | null; isKit: boolean; qtd: number; valor: number; custo: number; isNew: boolean; perUnit: Record<string, { qtd: number; valor: number }> }> = {};
    filteredItems.forEach((it: any) => {
      const name = it.product_name || it.products?.name || it.product_description || "—";
      const sku = it.products?.sku || it.sku || it.product_code;
      const unit = it.products?.unit || null;
      const isKit = !!(it.source_kit_instance_id || it.kit_action);
      const key = sku ? `sku:${sku}` : `name:${name}`;
      const qty = Number(it.quantity) || 0;
      const price = Number(it.products?.price) || Number(it.valor_unitario) || Number(it.unit_price) || 0;
      const cost = Number(it.products?.cost) || 0;
      const revenue = Number(it.total_price) || qty * price;
      const costTotal = qty * cost;
      prodMap[key] ||= { name, sku, unit, isKit, qtd: 0, valor: 0, custo: 0, isNew: !!it.isNew, perUnit: {} };
      if (!prodMap[key].unit && unit) prodMap[key].unit = unit;
      if (isKit) prodMap[key].isKit = true;
      prodMap[key].qtd += qty;
      prodMap[key].valor += revenue;
      prodMap[key].custo += costTotal;
      if (it.isNew) prodMap[key].isNew = true;
      const cid = expToCompany[it.expedition_id];
      if (cid) {
        const uname = companyNameMap[cid] || "—";
        prodMap[key].perUnit[uname] ||= { qtd: 0, valor: 0 };
        prodMap[key].perUnit[uname].qtd += qty;
        prodMap[key].perUnit[uname].valor += revenue;
      }
    });

    const allProdutos = Object.values(prodMap)
      .map((p) => {
        const lucro = p.valor - p.custo;
        const margemPct = p.valor > 0 ? (lucro / p.valor) * 100 : 0;
        return { ...p, lucro, margemPct };
      })
      .sort((a, b) => b.valor - a.valor);
    const topProdutos = [...allProdutos].sort((a, b) => b.qtd - a.qtd).slice(0, 8);

    // Curva ABC — por receita
    const totalRevenue = allProdutos.reduce((s, p) => s + p.valor, 0);
    let acc = 0;
    const abcProdutos = allProdutos.map((p) => {
      acc += p.valor;
      const cumPct = totalRevenue > 0 ? (acc / totalRevenue) * 100 : 0;
      const classe = cumPct <= 80 ? "A" : cumPct <= 95 ? "B" : "C";
      return { ...p, cumPct, classe, sharePct: totalRevenue > 0 ? (p.valor / totalRevenue) * 100 : 0 };
    });
    const abcSummary = {
      A: abcProdutos.filter((p) => p.classe === "A"),
      B: abcProdutos.filter((p) => p.classe === "B"),
      C: abcProdutos.filter((p) => p.classe === "C"),
    };

    // Produtos vantajosos — score combinando margem e volume (só com custo cadastrado)
    const maxQty = Math.max(1, ...abcProdutos.map((p) => p.qtd));
    const maxRev = Math.max(1, ...abcProdutos.map((p) => p.valor));
    const vantajosos = abcProdutos
      .filter((p) => p.custo > 0 && p.lucro > 0)
      .map((p) => {
        const margemComp = (p.margemPct / 100) * 0.5;
        const qtdComp = (p.qtd / maxQty) * 0.3;
        const revComp = (p.valor / maxRev) * 0.2;
        return {
          ...p,
          margemComp, qtdComp, revComp,
          maxQty, maxRev,
          score: margemComp + qtdComp + revComp,
        };
      })
      .sort((a, b) => b.score - a.score)
      .slice(0, 20);



    // Top clientes — agrupado por nome do cliente (ativos, não cancelados)
    const clientMap: Record<string, { nome: string; notas: number; itens: number; valor: number; ultima: string | null }> = {};
    rows.filter((r) => r.status !== "cancelado").forEach((r) => {
      const key = (r.cliente || "Consumidor Final").trim();
      clientMap[key] ||= { nome: key, notas: 0, itens: 0, valor: 0, ultima: null };
      clientMap[key].notas += 1;
      clientMap[key].itens += r.qtd;
      clientMap[key].valor += r.valor;
      if (r.createdAt && (!clientMap[key].ultima || r.createdAt > clientMap[key].ultima!)) {
        clientMap[key].ultima = r.createdAt;
      }
    });
    const topClientes = Object.values(clientMap).sort((a, b) => b.valor - a.valor);

    const topNotas = [...rows].sort((a, b) => b.valor - a.valor).slice(0, 10);
    const recentes = [...rows]
      .sort((a, b) => (b.createdAt || "").localeCompare(a.createdAt || ""))
      .slice(0, 8);

    return {
      rows, totals, topNotas, topProdutos, allProdutos, topClientes, recentes, semDocsList,
      byUnidade: Object.values(unidadeMap).sort((a, b) => b.valor - a.valor),
      byStatus: Object.entries(statusMap).map(([k, v]) => ({ name: STATUS_LABEL[k] || k, value: v, key: k })),
      abcProdutos,
      abcSummary,
      vantajosos,
      filteredItems,
    };
  }, [expeditions, items, companyNameMap, isMatriz, companyId, selectedCompany, activeUnitIds, periodStart, periodEnd]);


  const TIPO_COLORS = { Matriz: "#3b82f6", Filial: "#a855f7" } as const;

  const { rows, totals, topNotas, topProdutos, allProdutos, topClientes, recentes, byUnidade, byStatus, semDocsList, abcProdutos, abcSummary, vantajosos, filteredItems } = dashboard;

  type AbcSortKey = "idx" | "name" | "qtd" | "valor" | "sharePct" | "cumPct" | "classe";
  const [abcSort, setAbcSort] = useState<{ key: AbcSortKey; dir: "asc" | "desc" }>({ key: "valor", dir: "desc" });
  const [vantajosoDetail, setVantajosoDetail] = useState<any | null>(null);

  const toggleAbcSort = (key: AbcSortKey) =>
    setAbcSort((s) => (s.key === key ? { key, dir: s.dir === "asc" ? "desc" : "asc" } : { key, dir: key === "name" || key === "classe" ? "asc" : "desc" }));
  const sortedAbc = useMemo(() => {
    const arr = [...abcProdutos];
    const { key, dir } = abcSort;
    const mult = dir === "asc" ? 1 : -1;
    if (key === "idx") return dir === "asc" ? arr : arr.reverse();
    arr.sort((a: any, b: any) => {
      const av = a[key]; const bv = b[key];
      if (typeof av === "string") return av.localeCompare(String(bv)) * mult;
      return ((Number(av) || 0) - (Number(bv) || 0)) * mult;
    });
    return arr;
  }, [abcProdutos, abcSort]);


  const downloadCSV = (filename: string, headers: string[], rows: (string | number)[][]) => {
    const esc = (v: string | number) => {
      const s = String(v ?? "");
      return /[";,\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
    };
    const csv = [headers.map(esc).join(";"), ...rows.map((r) => r.map(esc).join(";"))].join("\n");
    const blob = new Blob(["\ufeff" + csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  };

  const exportClientes = () => downloadCSV(
    `top-clientes-${format(new Date(), "yyyy-MM-dd")}.csv`,
    ["#", "Cliente", "Notas", "Itens", "Valor Total", "Ticket Médio", "Última Compra"],
    topClientes.map((c, i) => [
      i + 1, c.nome, c.notas, c.itens,
      c.valor.toFixed(2),
      (c.valor / (c.notas || 1)).toFixed(2),
      c.ultima ? format(parseISO(c.ultima), "dd/MM/yyyy") : "-",
    ])
  );

  const exportProdutos = () => downloadCSV(
    `produtos-vendidos-${format(new Date(), "yyyy-MM-dd")}.csv`,
    ["#", "Produto", "SKU", "Quantidade", "Receita", "% Receita", "% Acumulado", "Classe ABC", "Novo"],
    abcProdutos.map((p: any, i: number) => [
      i + 1, p.name, p.sku || "-", p.qtd,
      p.valor.toFixed(2), p.sharePct.toFixed(2), p.cumPct.toFixed(2), p.classe, p.isNew ? "Sim" : "Não",
    ])
  );

  const availableUnits = useMemo(() => {
    const ids = new Set<string>();
    if (companyId) ids.add(companyId);
    branches.forEach((b: any) => ids.add(b.id));
    return Array.from(ids).map((id) => ({ id, name: companyNameMap[id] || "—" }));
  }, [companyId, branches, companyNameMap]);
  const comparisonUnits = analysisMode === "multi" ? selectedUnitIds : [];
  const ticketMedio = totals.notas > 0 ? totals.valor / totals.notas : 0;
  const itensPorNota = totals.notas > 0 ? totals.itens / totals.notas : 0;
  const pctNF = totals.notas > 0 ? (totals.comNF / totals.notas) * 100 : 0;
  const pctConcluidas = totals.notas > 0 ? (totals.concluidas / totals.notas) * 100 : 0;

  const [drillDown, setDrillDown] = useState<{ open: boolean; title: string; data: any[]; items: any[] }>({
    open: false,
    title: "",
    data: [],
    items: [],
  });

  const Kpi = ({ icon: Icon, label, value, sub, color, onClick }: any) => (
    <div 
      className={cn(
        "p-4 rounded-lg transition-all", 
        theme.mutedBg,
        onClick && "cursor-pointer hover:ring-1 hover:ring-white/10 active:scale-[0.98]"
      )}
      onClick={onClick}
    >
      <div className="flex items-center gap-2 mb-2">
        <div className={cn("w-8 h-8 rounded-lg flex items-center justify-center", color)}>
          <Icon className="h-4 w-4" />
        </div>
        <p className={cn("text-xs", theme.textSecondary)}>{label}</p>
        {onClick && <ChevronRight className={cn("h-3 w-3 ml-auto opacity-50", theme.textSecondary)} />}
      </div>
      <p className={cn("text-xl font-bold tabular-nums", theme.textPrimary)}>{value}</p>
      {sub && <p className={cn("text-[10px] mt-1", theme.textSecondary)}>{sub}</p>}
    </div>
  );

  const axisColor = isDark ? "#64748b" : "#94a3b8";
  const gridColor = isDark ? "rgba(255,255,255,0.05)" : "rgba(0,0,0,0.05)";
  const tooltipStyle = {
    background: isDark ? "#0a0a0a" : "#fff",
    border: "1px solid rgba(255,255,255,0.1)",
    borderRadius: 8,
    fontSize: 12,
  };

  return (
    <div className="space-y-4">
      {/* Modo de análise */}
      <div className={cn("p-4 rounded-lg", theme.mutedBg)}>
        <div className="flex flex-wrap items-center gap-3">
          <span className={cn("text-xs font-semibold uppercase", theme.textSecondary)}>Modo de análise:</span>
          <div className="flex gap-1 flex-wrap">
            {([
              { key: "all", label: "Todas as unidades" },
              { key: "single", label: "Uma empresa" },
              { key: "multi", label: "Comparar empresas" },
            ] as const).map((m) => (
              <button
                key={m.key}
                onClick={() => { setAnalysisMode(m.key); setSelectedUnitIds([]); }}
                className={cn(
                  "px-3 py-1.5 rounded-md text-xs font-medium transition-all",
                  analysisMode === m.key
                    ? "bg-indigo-500 text-white"
                    : cn("bg-white/5 hover:bg-white/10", theme.textSecondary),
                )}
              >
                {m.label}
              </button>
            ))}
          </div>
          {analysisMode === "single" && (
            <select
              value={selectedUnitIds[0] || ""}
              onChange={(e) => setSelectedUnitIds(e.target.value ? [e.target.value] : [])}
              className={cn("px-3 py-1.5 rounded-md text-xs bg-white/5 border border-white/10", theme.textPrimary)}
            >
              <option value="">Selecione uma empresa…</option>
              {availableUnits.map((u) => (
                <option key={u.id} value={u.id}>{u.name}</option>
              ))}
            </select>
          )}
          {analysisMode === "multi" && (
            <div className="flex flex-wrap gap-1.5">
              {availableUnits.map((u) => {
                const active = selectedUnitIds.includes(u.id);
                return (
                  <button
                    key={u.id}
                    onClick={() => setSelectedUnitIds((prev) => active ? prev.filter((x) => x !== u.id) : [...prev, u.id])}
                    className={cn(
                      "px-2.5 py-1 rounded-md text-[11px] border transition-all",
                      active
                        ? "bg-indigo-500/20 border-indigo-500/50 text-indigo-300"
                        : cn("bg-white/5 border-white/10 hover:bg-white/10", theme.textSecondary),
                    )}
                  >
                    {u.name}
                  </button>
                );
              })}
              {selectedUnitIds.length < 2 && (
                <span className={cn("text-[10px] self-center ml-2", theme.textSecondary)}>Selecione 2 ou mais para comparar</span>
              )}
            </div>
          )}
        </div>

        {/* Período de análise (baseado na emissão da NF) */}
        <div className="mt-3 pt-3 border-t border-white/10 flex flex-wrap items-center gap-3">
          <span className={cn("text-xs font-semibold uppercase", theme.textSecondary)}>Período (emissão NF):</span>
          <div className="flex items-center gap-2">
            <label className={cn("text-[11px]", theme.textSecondary)}>De</label>
            <input
              type="date"
              value={periodStart}
              onChange={(e) => setPeriodStart(e.target.value)}
              className={cn("px-2 py-1 rounded-md text-xs bg-white/5 border border-white/10", theme.textPrimary)}
            />
            <label className={cn("text-[11px]", theme.textSecondary)}>Até</label>
            <input
              type="date"
              value={periodEnd}
              onChange={(e) => setPeriodEnd(e.target.value)}
              className={cn("px-2 py-1 rounded-md text-xs bg-white/5 border border-white/10", theme.textPrimary)}
            />
          </div>
          <div className="flex gap-1 flex-wrap">
            {([
              { key: "1m", label: "Último mês", months: 1 },
              { key: "3m", label: "3 meses", months: 3 },
              { key: "6m", label: "6 meses", months: 6 },
              { key: "12m", label: "12 meses", months: 12 },
              { key: "ytd", label: "Ano atual", months: 0 },
            ] as const).map((p) => (
              <button
                key={p.key}
                onClick={() => {
                  const end = new Date();
                  const start = p.key === "ytd"
                    ? new Date(end.getFullYear(), 0, 1)
                    : new Date(end.getFullYear(), end.getMonth() - p.months, end.getDate());
                  setPeriodStart(start.toISOString().slice(0, 10));
                  setPeriodEnd(end.toISOString().slice(0, 10));
                }}
                className={cn("px-2 py-1 rounded text-[10px] font-medium bg-white/5 hover:bg-white/10", theme.textSecondary)}
              >
                {p.label}
              </button>
            ))}
            {(periodStart || periodEnd) && (
              <button
                onClick={() => { setPeriodStart(""); setPeriodEnd(""); }}
                className="px-2 py-1 rounded text-[10px] font-medium bg-rose-500/10 hover:bg-rose-500/20 text-rose-400"
              >
                Limpar
              </button>
            )}
          </div>
        </div>
      </div>


      {/* KPIs principais */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <Kpi 
          icon={DollarSign} 
          label="Valor Total" 
          value={fmtBRL(totals.valor)} 
          sub={`${totals.notas} notas`} 
          color="bg-emerald-500/20 text-emerald-400"
          onClick={() => setDrillDown({
            open: true,
            title: "Faturamento Total",
            data: rows,
            items: filteredItems
          })}
        />
        <Kpi icon={TrendingUp} label="Ticket Médio" value={fmtBRL(ticketMedio)} sub={`${itensPorNota.toFixed(1)} itens/nota`} color="bg-amber-500/20 text-amber-400" />
        <Kpi 
          icon={Package} 
          label="Itens Expedidos" 
          value={totals.itens} 
          sub={`${topProdutos.length} produtos`} 
          color="bg-indigo-500/20 text-indigo-400"
          onClick={() => setDrillDown({
            open: true,
            title: "Produtos Expedidos (Curva ABC)",
            data: rows,
            items: filteredItems
          })}
        />
        <Kpi 
          icon={FileCheck} 
          label="Concluídas" 
          value={`${pctConcluidas.toFixed(0)}%`} 
          sub={`${totals.concluidas} de ${totals.notas}`} 
          color="bg-blue-500/20 text-blue-400"
          onClick={() => setDrillDown({
            open: true,
            title: "Expedições Concluídas",
            data: rows.filter(r => r.status === 'concluido'),
            items: filteredItems.filter(it => rows.some(r => r.status === 'concluido' && r.id === it.expedition_id))
          })}
        />
        <Kpi 
          icon={TrendingUp} 
          label="Margem Média" 
          value={`${totals.margemMedia.toFixed(1)}%`} 
          sub={`Lucro: ${fmtBRL(totals.lucroTotal)}`} 
          color="bg-purple-500/20 text-purple-400"
          onClick={() => setDrillDown({
            open: true,
            title: "Análise de Margem e Lucratividade",
            data: rows,
            items: filteredItems
          })}
        />
      </div>

      {/* KPIs documentos */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <Kpi 
          icon={FileText} 
          label="Notas Fiscais" 
          value={totals.comNF} 
          sub={`${pctNF.toFixed(0)}% com NF`} 
          color="bg-cyan-500/20 text-cyan-400"
          onClick={() => setDrillDown({
            open: true,
            title: "Expedições com NF",
            data: rows.filter(r => r.hasNF),
            items: filteredItems.filter(it => rows.some(r => r.hasNF && r.id === it.expedition_id))
          })}
        />
        <Kpi 
          icon={FileX} 
          label="Sem NF" 
          value={totals.semNF} 
          sub="pendentes" 
          color="bg-red-500/20 text-red-400"
          onClick={() => setDrillDown({
            open: true,
            title: "Pendências: Sem NF",
            data: rows.filter(r => !r.hasNF && r.status !== 'cancelado'),
            items: filteredItems.filter(it => rows.some(r => !r.hasNF && r.status !== 'cancelado' && r.id === it.expedition_id))
          })}
        />
        <Kpi icon={FileX} label="Sem Termo de Saída" value={totals.semTermo} sub="autorização pendente" color="bg-orange-500/20 text-orange-400" />
        <Kpi icon={Ban} label="Canceladas" value={totals.canceladas} sub="estoque devolvido" color="bg-rose-500/20 text-rose-400" />
      </div>





      {/* Matriz vs Filial split */}
      <div className={cn("p-4 rounded-lg", theme.mutedBg)}>
        <p className={cn("text-sm font-semibold mb-3", theme.textPrimary)}>Matriz × Filiais</p>
        <div className="grid grid-cols-2 gap-3">
          <div className="p-3 rounded-lg border-l-4" style={{ borderColor: TIPO_COLORS.Matriz, background: `${TIPO_COLORS.Matriz}10` }}>
            <p className="text-[10px] uppercase tracking-wide" style={{ color: TIPO_COLORS.Matriz }}>Matriz</p>
            <p className={cn("text-lg font-bold tabular-nums", theme.textPrimary)}>{fmtBRL(totals.matrizValor)}</p>
            <p className={cn("text-[11px]", theme.textSecondary)}>{totals.matrizNotas} notas • {totals.valor > 0 ? ((totals.matrizValor / totals.valor) * 100).toFixed(0) : 0}%</p>
          </div>
          <div className="p-3 rounded-lg border-l-4" style={{ borderColor: TIPO_COLORS.Filial, background: `${TIPO_COLORS.Filial}10` }}>
            <p className="text-[10px] uppercase tracking-wide" style={{ color: TIPO_COLORS.Filial }}>Filiais</p>
            <p className={cn("text-lg font-bold tabular-nums", theme.textPrimary)}>{fmtBRL(totals.filialValor)}</p>
            <p className={cn("text-[11px]", theme.textSecondary)}>{totals.filialNotas} notas • {totals.valor > 0 ? ((totals.filialValor / totals.valor) * 100).toFixed(0) : 0}%</p>
          </div>
        </div>
      </div>





      {/* Top Clientes */}
      <div className={cn("p-4 rounded-lg", theme.mutedBg)}>
        <div className="flex items-center justify-between mb-3">
          <div className="flex items-center gap-2">
            <Users className={cn("h-4 w-4", theme.textSecondary)} />
            <p className={cn("text-sm font-semibold", theme.textPrimary)}>Top Clientes ({topClientes.length})</p>
          </div>
          <button
            onClick={exportClientes}
            disabled={topClientes.length === 0}
            className="flex items-center gap-1 text-[10px] uppercase font-bold text-emerald-500 hover:underline disabled:opacity-40 disabled:no-underline"
          >
            <Download className="h-3 w-3" /> Exportar CSV
          </button>
        </div>
        {topClientes.length === 0 ? (
          <p className={cn("text-xs", theme.textSecondary)}>Sem dados de clientes.</p>
        ) : (
          <div className="overflow-x-auto max-h-96 overflow-y-auto">
            <table className="w-full text-xs">
              <thead className="sticky top-0 bg-inherit">
                <tr className={cn("text-left", theme.textSecondary)}>
                  <th className="py-2 pr-3 font-medium">#</th>
                  <th className="py-2 pr-3 font-medium">Cliente</th>
                  <th className="py-2 pr-3 font-medium text-right">Notas</th>
                  <th className="py-2 pr-3 font-medium text-right">Itens</th>
                  <th className="py-2 pr-3 font-medium text-right">Valor</th>
                  <th className="py-2 pr-3 font-medium text-right">Ticket</th>
                  <th className="py-2 pr-3 font-medium">Última compra</th>
                </tr>
              </thead>
              <tbody>
                {topClientes.slice(0, 50).map((c, i) => (
                  <tr key={c.nome} className="border-t border-white/5">
                    <td className={cn("py-1.5 pr-3", theme.textSecondary)}>{i + 1}</td>
                    <td className={cn("py-1.5 pr-3", theme.textPrimary)}>
                      <span className="break-words inline-block align-middle">{c.nome}</span>
                    </td>
                    <td className={cn("py-1.5 pr-3 text-right tabular-nums", theme.textPrimary)}>{c.notas}</td>
                    <td className={cn("py-1.5 pr-3 text-right tabular-nums", theme.textPrimary)}>{c.itens}</td>
                    <td className={cn("py-1.5 pr-3 text-right tabular-nums font-semibold", theme.textPrimary)}>{fmtBRL(c.valor)}</td>
                    <td className={cn("py-1.5 pr-3 text-right tabular-nums", theme.textSecondary)}>{fmtBRL(c.valor / (c.notas || 1))}</td>
                    <td className={cn("py-1.5 pr-3", theme.textSecondary)}>
                      {c.ultima ? format(parseISO(c.ultima), "dd/MM/yyyy") : "—"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Top Produtos */}
        <div className={cn("p-4 rounded-lg", theme.mutedBg)}>
          <div className="flex items-center justify-between mb-3">
            <div className="flex items-center gap-2">
              <ShoppingBag className={cn("h-4 w-4", theme.textSecondary)} />
              <p className={cn("text-sm font-semibold", theme.textPrimary)}>Top Produtos Expedidos</p>
            </div>
            <div className="flex items-center gap-3">
              <button
                onClick={exportProdutos}
                disabled={abcProdutos.length === 0}
                className="flex items-center gap-1 text-[10px] uppercase font-bold text-emerald-500 hover:underline disabled:opacity-40 disabled:no-underline"
              >
                <Download className="h-3 w-3" /> CSV
              </button>
              <button
                className="text-[10px] uppercase font-bold text-indigo-500 hover:underline"
                onClick={() => setDrillDown({
                  open: true,
                  title: "Análise ABC de Produtos",
                  data: rows,
                  items: filteredItems
                })}
              >
                Curva ABC
              </button>
            </div>
          </div>

          {topProdutos.length === 0 ? (
            <p className={cn("text-xs", theme.textSecondary)}>Sem dados.</p>
          ) : (
            <div className="space-y-2">
              {topProdutos.map((p: any, idx: number) => {
                const max = topProdutos[0].qtd || 1;
                const pct = (p.qtd / max) * 100;
                return (
                  <div key={p.name}>
                    <div className="flex items-center justify-between text-xs mb-1">
                      <span className={cn("truncate flex-1 pr-2 flex items-center gap-1.5", theme.textPrimary)}>
                        <span className={cn("mr-1", theme.textSecondary)}>#{idx + 1}</span>
                        <span className="break-words">{p.name}</span>
                        {p.isNew && (
                          <span className="text-[9px] px-1.5 py-0.5 rounded bg-blue-500/20 text-blue-400 font-semibold shrink-0">NOVO</span>
                        )}
                      </span>
                      <span className={cn("tabular-nums shrink-0", theme.textSecondary)}>{p.qtd} un</span>
                    </div>
                    <div className="h-1.5 rounded-full overflow-hidden bg-white/5">
                      <div className="h-full bg-indigo-500" style={{ width: `${pct}%` }} />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Unidades */}
        <div className={cn("p-4 rounded-lg", theme.mutedBg)}>
          <div className="flex items-center gap-2 mb-3">
            <Building2 className={cn("h-4 w-4", theme.textSecondary)} />
            <p className={cn("text-sm font-semibold", theme.textPrimary)}>Vendas por Origem do Estoque</p>
          </div>
          {byUnidade.length === 0 ? (
            <p className={cn("text-xs", theme.textSecondary)}>Sem dados.</p>
          ) : (
            <div className="space-y-2">
              {byUnidade.map((u: any) => {
                const pct = totals.valor > 0 ? (u.valor / totals.valor) * 100 : 0;
                const color = TIPO_COLORS[u.tipo as "Matriz" | "Filial"] || "#94a3b8";
                return (
                  <div key={u.unidade}>
                    <div className="flex items-center justify-between text-xs mb-1">
                      <span className="flex items-center gap-2">
                        <span
                          className="px-1.5 py-0.5 rounded text-[9px] font-semibold uppercase"
                          style={{ background: `${color}22`, color }}
                        >
                          {u.tipo}
                        </span>
                        <span className={theme.textPrimary}>{u.unidade}</span>
                      </span>
                      <span className={theme.textSecondary}>
                        {u.notas} {u.notas === 1 ? "nota" : "notas"} • {u.itens} itens • {fmtBRL(u.valor)}
                      </span>
                    </div>
                    <div className="h-2 rounded-full overflow-hidden bg-white/5">
                      <div className="h-full" style={{ width: `${pct}%`, background: color }} />
                    </div>
                    <p className={cn("text-[10px] mt-0.5", theme.textSecondary)}>{pct.toFixed(1)}% do total</p>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Curva ABC de Produtos Vendidos */}
      <div className={cn("p-4 rounded-lg", theme.mutedBg)}>
        <div className="flex items-center justify-between mb-3">
          <div className="flex items-center gap-2">
            <TrendingUp className={cn("h-4 w-4", theme.textSecondary)} />
            <p className={cn("text-sm font-semibold", theme.textPrimary)}>Curva ABC — Produtos Vendidos (por receita)</p>
          </div>
          <div className="flex items-center gap-3">
            <div className="flex gap-2 text-[10px]">
              <span className="px-2 py-1 rounded bg-emerald-500/20 text-emerald-400 font-semibold">A: {abcSummary.A.length}</span>
              <span className="px-2 py-1 rounded bg-amber-500/20 text-amber-400 font-semibold">B: {abcSummary.B.length}</span>
              <span className="px-2 py-1 rounded bg-rose-500/20 text-rose-400 font-semibold">C: {abcSummary.C.length}</span>
            </div>
            <button
              onClick={exportProdutos}
              disabled={abcProdutos.length === 0}
              className="flex items-center gap-1 text-[10px] uppercase font-bold text-emerald-500 hover:underline disabled:opacity-40 disabled:no-underline"
            >
              <Download className="h-3 w-3" /> Exportar CSV
            </button>
          </div>

        </div>
        {abcProdutos.length === 0 ? (
          <p className={cn("text-xs", theme.textSecondary)}>Sem dados de vendas.</p>
        ) : (
          <div className="overflow-x-auto max-h-96 overflow-y-auto">
            <table className="w-full text-xs">
              <thead className="sticky top-0 bg-inherit">
                <tr className={cn("text-left select-none", theme.textSecondary)}>
                  {([
                    { k: "idx", label: "#", align: "left" },
                    { k: "name", label: "Produto", align: "left" },
                    { k: "qtd", label: "Qtd", align: "right" },
                    { k: "valor", label: "Receita", align: "right" },
                    { k: "sharePct", label: "% Rec.", align: "right" },
                    { k: "cumPct", label: "Acum.", align: "right" },
                    { k: "classe", label: "Classe", align: "left" },
                  ] as { k: AbcSortKey; label: string; align: "left" | "right" }[]).map((c) => (
                    <th
                      key={c.k}
                      onClick={() => toggleAbcSort(c.k)}
                      className={cn("py-2 pr-3 font-medium cursor-pointer hover:text-emerald-500", c.align === "right" && "text-right")}
                    >
                      {c.label}
                      {abcSort.key === c.k && <span className="ml-1 text-[10px]">{abcSort.dir === "asc" ? "▲" : "▼"}</span>}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {sortedAbc.slice(0, 100).map((p: any, i: number) => {
                  const cls = p.classe === "A" ? "bg-emerald-500/20 text-emerald-400" : p.classe === "B" ? "bg-amber-500/20 text-amber-400" : "bg-rose-500/20 text-rose-400";
                  return (
                    <tr key={p.name} className="border-t border-white/5">
                      <td className={cn("py-1.5 pr-3", theme.textSecondary)}>{i + 1}</td>
                      <td className={cn("py-1.5 pr-3", theme.textPrimary)}>
                        <span className="flex items-center gap-1.5">
                          <span className="break-words">{p.name}</span>
                          {p.isNew && <span className="text-[9px] px-1 py-0.5 rounded bg-blue-500/20 text-blue-400 font-semibold">NOVO</span>}
                        </span>
                      </td>
                      <td className={cn("py-1.5 pr-3 text-right tabular-nums", theme.textPrimary)}>{p.qtd}</td>
                      <td className={cn("py-1.5 pr-3 text-right tabular-nums", theme.textPrimary)}>{fmtBRL(p.valor)}</td>
                      <td className={cn("py-1.5 pr-3 text-right tabular-nums", theme.textSecondary)}>{p.sharePct.toFixed(1)}%</td>
                      <td className={cn("py-1.5 pr-3 text-right tabular-nums", theme.textSecondary)}>{p.cumPct.toFixed(1)}%</td>
                      <td className="py-1.5 pr-3">
                        <span className={cn("px-2 py-0.5 rounded text-[10px] font-bold", cls)}>{p.classe}</span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>

          </div>
        )}
      </div>

      {/* Produtos Vantajosos — alta margem e volume */}
      <div className={cn("p-4 rounded-lg", theme.mutedBg)}>
        <div className="flex items-center justify-between mb-3">
          <div className="flex items-center gap-2">
            <TrendingUp className={cn("h-4 w-4 text-emerald-500")} />
            <p className={cn("text-sm font-semibold", theme.textPrimary)}>Produtos Vantajosos — alta margem × volume</p>
          </div>
          <button
            onClick={() => downloadCSV(
              `produtos-vantajosos-${format(new Date(), "yyyy-MM-dd")}.csv`,
              ["#", "Produto", "SKU", "Unidade", "Tipo", "Qtd", "Receita", "Custo", "Lucro", "Margem %", "Score"],
              vantajosos.map((p: any, i: number) => [
                i + 1, p.name, p.sku || "-", p.unit || "-",
                p.isKit ? "Kit" : p.isNew ? "Novo" : "Unidade",
                p.qtd,
                p.valor.toFixed(2), p.custo.toFixed(2), p.lucro.toFixed(2),
                p.margemPct.toFixed(2), p.score.toFixed(4),
              ])

            )}
            disabled={vantajosos.length === 0}
            className="flex items-center gap-1 text-[10px] uppercase font-bold text-emerald-500 hover:underline disabled:opacity-40 disabled:no-underline"
          >
            <Download className="h-3 w-3" /> Exportar CSV
          </button>
        </div>
        {vantajosos.length === 0 ? (
          <p className={cn("text-xs", theme.textSecondary)}>
            Sem produtos com custo cadastrado. Cadastre o custo dos produtos para ver o ranking de rentabilidade.
          </p>
        ) : (
          <div className="overflow-x-auto max-h-96 overflow-y-auto">
            <table className="w-full text-xs">
              <thead className="sticky top-0 bg-inherit">
                <tr className={cn("text-left", theme.textSecondary)}>
                  <th className="py-2 pr-3 font-medium">#</th>
                  <th className="py-2 pr-3 font-medium">Produto</th>
                  <th className="py-2 pr-3 font-medium">Unid.</th>
                  <th className="py-2 pr-3 font-medium">Tipo</th>
                  <th className="py-2 pr-3 font-medium text-right">Qtd</th>
                  <th className="py-2 pr-3 font-medium text-right">Receita</th>
                  <th className="py-2 pr-3 font-medium text-right">Lucro</th>
                  <th className="py-2 pr-3 font-medium text-right">Margem</th>
                </tr>

              </thead>
              <tbody>
                {vantajosos.map((p: any, i: number) => (
                  <tr
                    key={p.name}
                    onClick={() => setVantajosoDetail({ ...p, rank: i + 1 })}
                    className="border-t border-white/5 cursor-pointer hover:bg-emerald-500/5 transition-colors"
                    title="Clique para ver por que este produto é vantajoso"
                  >
                    <td className={cn("py-1.5 pr-3", theme.textSecondary)}>{i + 1}</td>
                    <td className={cn("py-1.5 pr-3 whitespace-normal break-words min-w-[240px]", theme.textPrimary)}>{p.name}</td>
                    <td className={cn("py-1.5 pr-3 uppercase text-[10px] font-semibold", theme.textSecondary)}>{p.unit || "—"}</td>
                    <td className="py-1.5 pr-3">
                      {p.isKit ? (
                        <span className="text-[9px] px-1.5 py-0.5 rounded bg-purple-500/20 text-purple-400 font-semibold">KIT</span>
                      ) : p.isNew ? (
                        <span className="text-[9px] px-1.5 py-0.5 rounded bg-blue-500/20 text-blue-400 font-semibold">NOVO</span>
                      ) : (
                        <span className={cn("text-[10px]", theme.textSecondary)}>Unid.</span>
                      )}
                    </td>
                    <td className={cn("py-1.5 pr-3 text-right tabular-nums", theme.textPrimary)}>{p.qtd}</td>
                    <td className={cn("py-1.5 pr-3 text-right tabular-nums", theme.textPrimary)}>{fmtBRL(p.valor)}</td>
                    <td className={cn("py-1.5 pr-3 text-right tabular-nums text-emerald-500")}>{fmtBRL(p.lucro)}</td>
                    <td className={cn("py-1.5 pr-3 text-right tabular-nums font-semibold text-emerald-500")}>{p.margemPct.toFixed(1)}%</td>

                  </tr>
                ))}

              </tbody>
            </table>
          </div>
        )}
      </div>



      {/* Comparação entre empresas (modo multi) */}
      {analysisMode === "multi" && comparisonUnits.length >= 2 && (
        <div className={cn("p-4 rounded-lg", theme.mutedBg)}>
          <div className="flex items-center gap-2 mb-3">
            <Building2 className={cn("h-4 w-4", theme.textSecondary)} />
            <p className={cn("text-sm font-semibold", theme.textPrimary)}>Comparação — Top 10 produtos por empresa (receita)</p>
          </div>
          <div className="overflow-x-auto max-h-96 overflow-y-auto">
            <table className="w-full text-xs">
              <thead className="sticky top-0 bg-inherit">
                <tr className={cn("text-left", theme.textSecondary)}>
                  <th className="py-2 pr-3 font-medium">Produto</th>
                  {comparisonUnits.map((cid) => (
                    <th key={cid} className="py-2 pr-3 font-medium text-right">{companyNameMap[cid] || "—"}</th>
                  ))}
                  <th className="py-2 pr-3 font-medium text-right">Total</th>
                </tr>
              </thead>
              <tbody>
                {abcProdutos.slice(0, 10).map((p: any) => (
                  <tr key={p.name} className="border-t border-white/5">
                    <td className={cn("py-1.5 pr-3", theme.textPrimary)}>
                      <span className="flex items-center gap-1.5">
                        <span className="break-words">{p.name}</span>
                        {p.isNew && <span className="text-[9px] px-1 py-0.5 rounded bg-blue-500/20 text-blue-400 font-semibold">NOVO</span>}
                      </span>
                    </td>
                    {comparisonUnits.map((cid) => {
                      const uname = companyNameMap[cid] || "—";
                      const cell = p.perUnit[uname];
                      return (
                        <td key={cid} className={cn("py-1.5 pr-3 text-right tabular-nums", theme.textSecondary)}>
                          {cell ? `${cell.qtd} un · ${fmtBRL(cell.valor)}` : "—"}
                        </td>
                      );
                    })}
                    <td className={cn("py-1.5 pr-3 text-right tabular-nums font-semibold", theme.textPrimary)}>{fmtBRL(p.valor)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}




      <SalesDrillDown
        open={drillDown.open}
        onOpenChange={(open) => setDrillDown(prev => ({ ...prev, open }))}
        title={drillDown.title}
        data={drillDown.data}
        items={drillDown.items}
      />

      <Dialog open={!!vantajosoDetail} onOpenChange={(o) => !o && setVantajosoDetail(null)}>
        <DialogContent className="max-w-2xl">
          {vantajosoDetail && (() => {
            const p = vantajosoDetail;
            const custoUnit = p.qtd > 0 ? p.custo / p.qtd : 0;
            const receitaUnit = p.qtd > 0 ? p.valor / p.qtd : 0;
            const lucroUnit = receitaUnit - custoUnit;
            const scorePct = (p.score * 100);
            const reasons: { label: string; ok: boolean }[] = [
              { label: `Margem alta: ${p.margemPct.toFixed(1)}%`, ok: p.margemPct >= 20 },
              { label: `Volume relevante: ${p.qtd} un vendidas (top ${p.maxQty === p.qtd ? "1" : "N"})`, ok: p.qtd / p.maxQty >= 0.3 },
              { label: `Receita significativa: ${fmtBRL(p.valor)} (${p.sharePct.toFixed(1)}% do total)`, ok: p.sharePct >= 1 },
              { label: `Classe ABC: ${p.classe}`, ok: p.classe === "A" || p.classe === "B" },
              { label: `Lucro positivo por unidade: ${fmtBRL(lucroUnit)}`, ok: lucroUnit > 0 },
            ];
            return (
              <>
                <DialogHeader>
                  <DialogTitle className="flex items-center gap-2 flex-wrap">
                    <TrendingUp className="h-5 w-5 text-emerald-500" />
                    <span>#{p.rank} · {p.name}</span>
                    {p.isKit && <span className="text-[10px] px-1.5 py-0.5 rounded bg-purple-500/20 text-purple-400 font-semibold">KIT</span>}
                    {p.isNew && <span className="text-[10px] px-1.5 py-0.5 rounded bg-blue-500/20 text-blue-400 font-semibold">NOVO</span>}
                  </DialogTitle>
                  <DialogDescription>
                    Por que este produto é vantajoso para venda
                  </DialogDescription>
                </DialogHeader>

                <div className="space-y-4">
                  <div className="flex flex-wrap gap-4 text-xs">
                    <div>
                      <span className={cn("text-[10px] uppercase mr-1", theme.textSecondary)}>SKU:</span>
                      <span className={cn("font-mono", theme.textPrimary)}>{p.sku || "—"}</span>
                    </div>
                    <div>
                      <span className={cn("text-[10px] uppercase mr-1", theme.textSecondary)}>Unidade (NF):</span>
                      <span className={cn("font-semibold uppercase", theme.textPrimary)}>{p.unit || "—"}</span>
                    </div>
                    <div>
                      <span className={cn("text-[10px] uppercase mr-1", theme.textSecondary)}>Tipo:</span>
                      <span className={cn("font-semibold", theme.textPrimary)}>
                        {p.isKit ? "Kit" : p.isNew ? "Produto novo (não cadastrado)" : "Unidade / Produto simples"}
                      </span>
                    </div>
                    <div>
                      <span className={cn("text-[10px] uppercase mr-1", theme.textSecondary)}>Classe ABC:</span>
                      <span className={cn("font-semibold", theme.textPrimary)}>{p.classe}</span>
                    </div>
                  </div>


                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                    <div className={cn("p-3 rounded-lg", theme.mutedBg)}>
                      <p className={cn("text-[10px] uppercase", theme.textSecondary)}>Qtd vendida</p>
                      <p className={cn("text-lg font-bold tabular-nums", theme.textPrimary)}>{p.qtd}</p>
                    </div>
                    <div className={cn("p-3 rounded-lg", theme.mutedBg)}>
                      <p className={cn("text-[10px] uppercase", theme.textSecondary)}>Receita</p>
                      <p className={cn("text-lg font-bold tabular-nums", theme.textPrimary)}>{fmtBRL(p.valor)}</p>
                    </div>
                    <div className={cn("p-3 rounded-lg", theme.mutedBg)}>
                      <p className={cn("text-[10px] uppercase", theme.textSecondary)}>Lucro</p>
                      <p className="text-lg font-bold tabular-nums text-emerald-500">{fmtBRL(p.lucro)}</p>
                    </div>
                    <div className={cn("p-3 rounded-lg", theme.mutedBg)}>
                      <p className={cn("text-[10px] uppercase", theme.textSecondary)}>Margem</p>
                      <p className="text-lg font-bold tabular-nums text-emerald-500">{p.margemPct.toFixed(1)}%</p>
                    </div>
                  </div>

                  <div className={cn("p-3 rounded-lg space-y-2", theme.mutedBg)}>
                    <p className={cn("text-xs font-semibold", theme.textPrimary)}>
                      Score de vantagem: <span className="text-emerald-500">{scorePct.toFixed(1)} / 100</span>
                    </p>
                    <p className={cn("text-[11px]", theme.textSecondary)}>
                      Composto por: 50% margem + 30% volume + 20% receita (comparado ao top do período)
                    </p>
                    <div className="space-y-1.5">
                      {[
                        { label: "Margem (peso 50%)", val: p.margemComp, max: 0.5 },
                        { label: "Volume (peso 30%)", val: p.qtdComp, max: 0.3 },
                        { label: "Receita (peso 20%)", val: p.revComp, max: 0.2 },
                      ].map((c) => (
                        <div key={c.label}>
                          <div className="flex justify-between text-[10px]">
                            <span className={theme.textSecondary}>{c.label}</span>
                            <span className={cn("tabular-nums", theme.textPrimary)}>
                              {(c.val * 100).toFixed(1)} / {(c.max * 100).toFixed(0)}
                            </span>
                          </div>
                          <div className="h-1.5 bg-white/5 rounded overflow-hidden">
                            <div
                              className="h-full bg-emerald-500"
                              style={{ width: `${Math.min(100, (c.val / c.max) * 100)}%` }}
                            />
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>

                  <div className={cn("p-3 rounded-lg", theme.mutedBg)}>
                    <p className={cn("text-xs font-semibold mb-2", theme.textPrimary)}>Critérios atendidos</p>
                    <ul className="space-y-1 text-xs">
                      {reasons.map((r, i) => (
                        <li key={i} className={cn("flex items-center gap-2", r.ok ? "text-emerald-500" : theme.textSecondary)}>
                          <span>{r.ok ? "✓" : "•"}</span>
                          <span>{r.label}</span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  <div className="grid grid-cols-3 gap-3 text-xs">
                    <div>
                      <p className={cn("text-[10px] uppercase", theme.textSecondary)}>Custo unit.</p>
                      <p className={cn("tabular-nums", theme.textPrimary)}>{fmtBRL(custoUnit)}</p>
                    </div>
                    <div>
                      <p className={cn("text-[10px] uppercase", theme.textSecondary)}>Preço médio unit.</p>
                      <p className={cn("tabular-nums", theme.textPrimary)}>{fmtBRL(receitaUnit)}</p>
                    </div>
                    <div>
                      <p className={cn("text-[10px] uppercase", theme.textSecondary)}>Lucro unit.</p>
                      <p className="tabular-nums text-emerald-500">{fmtBRL(lucroUnit)}</p>
                    </div>
                  </div>
                </div>
              </>
            );
          })()}
        </DialogContent>
      </Dialog>
    </div>

  );
};

export default ExpeditionSalesDashboard;
