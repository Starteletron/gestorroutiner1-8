import { useEffect, useMemo, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { usePersistentFilter } from "@/hooks/usePersistentFilter";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import { Badge } from "@/components/ui/badge";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command";

import {
  BarChart, Bar, Line, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid,
  PieChart, Pie, Cell, Legend, ComposedChart, AreaChart, Area,
  ScatterChart, Scatter, ZAxis, LabelList, ReferenceArea, ReferenceLine,
} from "recharts";
import {
  Loader2, FileDown, Printer, FileSpreadsheet, FileText, Package, DollarSign,
  Users, Receipt, TrendingUp, Lightbulb, ChevronLeft, ChevronRight, ArrowUpDown,
  SlidersHorizontal, ChevronDown, ChevronUp, MapPin, Boxes, LineChart,
} from "lucide-react";
import { format } from "date-fns";
import { toast } from "sonner";
import * as XLSX from "xlsx";
import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";
import { chartToPng } from "@/lib/chart-to-image";
import { buildGeoAnalysis, buildTaxAnalysis, ufOf, munOf } from "./abc-analytics";
import { UF_LIST } from "@/lib/br-geo";

import AbcGeoTab from "./AbcGeoTab";
import AbcTaxTab from "./AbcTaxTab";
import AbcStockTab from "./AbcStockTab";



interface Props {
  open?: boolean;
  onOpenChange?: (o: boolean) => void;
  scopedCompanyIds: string[];
  companyNameMap: Record<string, string>;
  /** Renderiza o relatório direto na página (módulo próprio), sem modal. */
  embedded?: boolean;
}


type Criterio = "valor" | "quantidade" | "lucro" | "margem" | "notas";

const CRITERIOS: { value: Criterio; label: string }[] = [
  { value: "valor", label: "Valor faturado" },
  { value: "quantidade", label: "Quantidade vendida" },
  { value: "lucro", label: "Lucro bruto (receita - custo)" },
  { value: "margem", label: "Margem de contribuição" },
  { value: "notas", label: "Número de vendas (notas)" },
];

const CLASS_COLORS: Record<string, string> = { A: "#10b981", B: "#f59e0b", C: "#ef4444" };

/* ---- Estilos de gráfico compatíveis com dark mode (tokens do tema) ---- */
const AXIS_TICK = { fill: "hsl(var(--muted-foreground))" } as const;
const AXIS_LINE = "hsl(var(--border))";
const GRID_STROKE = "hsl(var(--border))";
const TOOLTIP_PROPS = {
  contentStyle: {
    background: "hsl(var(--popover))",
    border: "1px solid hsl(var(--border))",
    borderRadius: 8,
    color: "hsl(var(--popover-foreground))",
    fontSize: 12,
  },
  labelStyle: { color: "hsl(var(--popover-foreground))" },
  itemStyle: { color: "hsl(var(--popover-foreground))" },
  cursor: { fill: "hsl(var(--muted) / 0.4)" },
} as const;
const LEGEND_STYLE = { color: "hsl(var(--muted-foreground))", fontSize: 12 } as const;

const fmtBRL = (v: number) =>
  (v || 0).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const fmtNum = (v: number, d = 2) =>
  (v || 0).toLocaleString("pt-BR", { minimumFractionDigits: d, maximumFractionDigits: d });
const fmtPct = (v: number) => `${(v || 0).toFixed(1)}%`;

const extractClient = (exp: any): string =>
  exp?.nfe_details?.destinatario?.nome ||
  exp?.cliente_nome ||
  (exp?.observacao?.match(/Ref:\s*Separação\s+(.+)/i)?.[1] || "").trim() ||
  "Consumidor Final";

const parseFlexibleDate = (raw: any): Date | null => {
  if (!raw) return null;
  if (raw instanceof Date) return isNaN(raw.getTime()) ? null : raw;
  const s = String(raw).trim();
  if (!s) return null;
  // dd/MM/yyyy [HH:mm[:ss]]
  const br = s.match(/^(\d{2})\/(\d{2})\/(\d{4})(?:[ T](\d{2}):(\d{2})(?::(\d{2}))?)?/);
  if (br) {
    const d = new Date(
      Number(br[3]), Number(br[2]) - 1, Number(br[1]),
      Number(br[4] || 0), Number(br[5] || 0), Number(br[6] || 0)
    );
    return isNaN(d.getTime()) ? null : d;
  }
  // yyyy-MM-dd (sem hora) → interpretar como data local, não UTC
  const iso = s.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (iso) return new Date(Number(iso[1]), Number(iso[2]) - 1, Number(iso[3]));
  const d = new Date(s);
  return isNaN(d.getTime()) ? null : d;
};

const expDate = (exp: any): Date => {
  return (
    parseFlexibleDate(exp?.nfe_details?.data_emissao) ||
    parseFlexibleDate(exp?.data_venda) ||
    parseFlexibleDate(exp?.created_at) ||
    new Date(0)
  );
};

const safeFormat = (value: any, pattern: string, fallback = "—") => {
  if (!value) return fallback;
  const d = parseFlexibleDate(value);
  return !d || isNaN(d.getTime()) || d.getTime() === 0 ? fallback : format(d, pattern);
};

interface AbcRow {
  key: string;
  codigo: string;
  sku: string;
  interno: string;
  descricao: string;
  ncm: string;
  categoria: string;
  unidade: string;
  qtd: number;
  notas: number;
  clientes: number;
  precoMedio: number;
  valorTotal: number;
  custoMedio: number;
  custoTotal: number;
  lucro: number;
  margem: number;
  unidade_nome?: string;
  metric: number;
  part: number;
  acc: number;
  classe: "A" | "B" | "C";
}

const PAGE_SIZE = 25;

export default function ExpeditionAbcReportDialog({
  open = false, onOpenChange, scopedCompanyIds, companyNameMap, embedded = false,
}: Props) {
  const isOpen = embedded || open;
  const today = format(new Date(), "yyyy-MM-dd");
  const firstDay = format(new Date(new Date().getFullYear(), new Date().getMonth(), 1), "yyyy-MM-dd");

  const [dateFrom, setDateFrom] = useState(firstDay);
  const [dateTo, setDateTo] = useState(today);
  const [companyFilter, setCompanyFilter] = usePersistentFilter<string>("AbcReport:company", "all");
  const [criterio, setCriterio] = usePersistentFilter<Criterio>("AbcReport:criterio", "valor");
  const [clienteFilter, setClienteFilter] = useState("");
  const [clienteOpen, setClienteOpen] = useState(false);
  const [ufFilter, setUfFilter] = useState("all");
  const [municipioFilter, setMunicipioFilter] = useState("");

  const [categoriaFilter, setCategoriaFilter] = useState("all");

  const [cfopFilter, setCfopFilter] = useState("");
  const [skuFilter, setSkuFilter] = useState("");
  const [municipioOpen, setMunicipioOpen] = useState(false);
  const [cfopOpen, setCfopOpen] = useState(false);
  const [skuOpen, setSkuOpen] = useState(false);
  const [apenasBaixa, setApenasBaixa] = useState(false);
  const [apenasFaturado, setApenasFaturado] = useState(false);
  const [considerarCancelamentos, setConsiderarCancelamentos] = useState(false);
  const [considerarDevolucoes, setConsiderarDevolucoes] = useState(false);
  const [limA, setLimA] = useState(80);
  const [limB, setLimB] = useState(95);

  const [sortKey, setSortKey] = useState<keyof AbcRow>("metric");
  const [sortDir, setSortDir] = useState<"asc" | "desc">("desc");
  const [page, setPage] = useState(0);
  const [drill, setDrill] = useState<AbcRow | null>(null);
  const [showFilters, setShowFilters] = useState(true);
  const [pdfLoading, setPdfLoading] = useState(false);
  const [reportExportOpen, setReportExportOpen] = useState(false);
  const [reportConfig, setReportConfig] = useState({
    charts: true,
    kpis: true,
    summary: true,
    table: true,
    marginAnalysis: false,
    drilldown: false
  });
  const [tab, setTab] = useState("vendas");

  const paretoRef = useRef<HTMLDivElement>(null);
  const pieRef = useRef<HTMLDivElement>(null);
  const topRef = useRef<HTMLDivElement>(null);
  const geoMapRef = useRef<HTMLDivElement>(null);
  const geoBarRef = useRef<HTMLDivElement>(null);
  const taxBarRef = useRef<HTMLDivElement>(null);




  const [compareOn, setCompareOn] = useState(false);
  const [cmpFrom, setCmpFrom] = useState(firstDay);
  const [cmpTo, setCmpTo] = useState(today);

  // Snapshot dos filtros efetivamente aplicados (a busca só roda ao clicar em "Aplicar filtros")
  const buildDraft = () => ({
    dateFrom, dateTo, companyFilter, clienteFilter, ufFilter, municipioFilter,
    apenasBaixa, apenasFaturado, considerarCancelamentos, considerarDevolucoes,
  });
  const [applied, setApplied] = useState(buildDraft);
  const draft = buildDraft();
  const isDirty = JSON.stringify(draft) !== JSON.stringify(applied);

  useEffect(() => {
    if (isOpen) setApplied(buildDraft());

    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen]);

  const companyIds = applied.companyFilter === "all" ? scopedCompanyIds : [applied.companyFilter];
  // Categorias seguem a empresa selecionada no momento (sem esperar "Aplicar filtros")
  const categoryCompanyIds = companyFilter === "all" ? scopedCompanyIds : [companyFilter];
  const appliedCompanyFilter = applied.companyFilter;

  const fetchPeriod = async (from: string, to: string) => {
    if (companyIds.length === 0) return { expeditions: [], items: [], products: {} as Record<string, any> };
    // Busca paginada (Supabase limita 1000 linhas por requisição)
    const expsRaw: any[] = [];
    const PAGE = 1000;
    for (let offset = 0; ; offset += PAGE) {
      let query = supabase
        .from("warehouse_expeditions")
        .select("*")
        .in("company_id", companyIds);
      
      // Se tivermos um filtro de empresa específico aplicado, garantimos que a query o respeite
      // (caso o scopedCompanyIds inclua mais do que o desejado por algum motivo)
      if (appliedCompanyFilter !== "all") {
        query = query.eq("company_id", appliedCompanyFilter);
      }

      const { data, error } = await query
        .order("created_at", { ascending: false })
        .range(offset, offset + PAGE - 1);
      if (error) throw error;
      expsRaw.push(...(data || []));
      if (!data || data.length < PAGE) break;
    }

    const start = parseFlexibleDate(from) ?? new Date(0);
    start.setHours(0, 0, 0, 0);
    const end = parseFlexibleDate(to) ?? new Date();
    end.setHours(23, 59, 59, 999);

    const inRange = (exp: any) => {
      const d = expDate(exp);
      if (d.getTime() === 0) return false;
      return d >= start && d <= end;
    };


    const expeditions = (expsRaw || []).filter((e: any) => {
      if (!inRange(e)) return false;
      if (!applied.considerarCancelamentos && e.status === "cancelado") return false;
      if (applied.apenasBaixa && !e.baixa_estoque) return false;
      if (applied.apenasFaturado && !(Number(e.valor_nota) > 0 || Number(e.valor_venda) > 0)) return false;
      if (applied.clienteFilter && !extractClient(e).toLowerCase().includes(applied.clienteFilter.toLowerCase())) return false;
      if (!applied.considerarDevolucoes && /devolu/i.test(e.observacao || "")) return false;
      if (applied.ufFilter !== "all" && ufOf(e) !== applied.ufFilter) return false;
      if (applied.municipioFilter && !munOf(e).toLowerCase().includes(applied.municipioFilter.toLowerCase())) return false;
      return true;
    });

    const expIds = expeditions.map((e: any) => e.id);
    if (expIds.length === 0) return { expeditions, items: [], products: {} };

    const items: any[] = [];
    for (let i = 0; i < expIds.length; i += 100) {
      const chunk = expIds.slice(i, i + 100);
      for (let off = 0; ; off += PAGE) {
        const { data, error: itErr } = await supabase
          .from("warehouse_expedition_items")
          .select("*")
          .in("expedition_id", chunk)
          .order("id", { ascending: true })
          .range(off, off + PAGE - 1);
        if (itErr) throw itErr;
        items.push(...(data || []));
        if (!data || data.length < PAGE) break;
      }
      // Itens da NF que não foram vinculados a um produto do cadastro
      for (let off = 0; ; off += PAGE) {
        const { data, error: unErr } = await supabase
          .from("warehouse_expedition_unlinked_items")
          .select("*")
          .in("expedition_id", chunk)
          .order("id", { ascending: true })
          .range(off, off + PAGE - 1);
        if (unErr) throw unErr;
        (data || []).forEach((u: any) => {
          const qty = Number(u.quantity) || 0;
          const unit = Number(u.unit_price) || (qty ? Number(u.total_price) / qty : 0);
          items.push({
            id: u.id,
            expedition_id: u.expedition_id,
            product_id: null,
            product_name: u.product_description,
            quantity: qty,
            valor_unitario: unit,
            sku: u.product_code,
            ncm: u.ncm,
            cfop: u.cfop,
            _unlinked: true,
          });
        });
        if (!data || data.length < PAGE) break;
      }
    }


    const productIds = Array.from(new Set(items.map((i) => i.product_id).filter(Boolean)));
    const products: Record<string, any> = {};
    for (let i = 0; i < productIds.length; i += 300) {
      const { data } = await supabase
        .from("products")
        .select("id, sku, barcode, codigo_fiscal, name, nome_fiscal, ncm, cfop, unit, cost, category_id, company_id, product_categories(name)")
        .in("id", productIds.slice(i, i + 300) as string[])
        .in("company_id", scopedCompanyIds); // Garante que só pegamos produtos das empresas permitidas
      (data || []).forEach((p: any) => { products[p.id] = p; });
    }
    return { expeditions, items, products };
  };

  const filterSig = JSON.stringify(applied);

  const { data, isFetching } = useQuery({
    queryKey: ["abc-report", filterSig],
    queryFn: () => fetchPeriod(applied.dateFrom, applied.dateTo),
    enabled: isOpen && scopedCompanyIds.length > 0,
  });

  const { data: cmpData } = useQuery({
    queryKey: ["abc-report-cmp", cmpFrom, cmpTo, filterSig],
    queryFn: () => fetchPeriod(cmpFrom, cmpTo),
    enabled: isOpen && compareOn && scopedCompanyIds.length > 0,
  });

  /* ---- Listas de clientes e municípios (para seleção em vez de digitação) ---- */
  const { data: destinoOptions } = useQuery({
    queryKey: ["abc-report-destinos", companyIds.join(",")],
    enabled: isOpen && companyIds.length > 0,
    queryFn: async () => {
      const names = new Set<string>();
      const cities = new Map<string, string>(); // key: "MUNICIPIO|UF"
      const PAGE = 1000;
      for (let off = 0; ; off += PAGE) {
        const { data, error } = await supabase
          .from("warehouse_expeditions")
          .select("cliente_nome, cliente_municipio, cliente_uf, observacao, nfe_details")
          .in("company_id", companyIds)
          .range(off, off + PAGE - 1);
        if (error) throw error;
        (data || []).forEach((e: any) => {
          const n = extractClient(e);
          if (n && n !== "Consumidor Final") names.add(n.trim());
          const m = munOf(e);
          if (m && m !== "Consumidor Final") cities.set(`${m}|${ufOf(e)}`, m);
        });
        if (!data || data.length < PAGE) break;
      }
      return {
        clientes: Array.from(names).sort((a, b) => a.localeCompare(b, "pt-BR")),
        municipios: Array.from(cities.entries())
          .map(([k, nome]) => ({ nome, uf: k.split("|")[1] }))
          .sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR")),
      };
    },
  });
  const clienteOptions = destinoOptions?.clientes ?? [];
  const municipioOptions = useMemo(() => {
    const list = destinoOptions?.municipios ?? [];
    return ufFilter === "all" ? list : list.filter((m) => m.uf === ufFilter);
  }, [destinoOptions, ufFilter]);

  /* ---- CFOPs e SKUs presentes no período carregado ---- */
  const cfopOptions = useMemo(() => {
    const set = new Set<string>();
    (data?.items || []).forEach((it: any) => {
      const prod = it.product_id ? data?.products?.[it.product_id] : null;
      const c = String(it.cfop || prod?.cfop || "").trim();
      if (c) set.add(c);
    });
    return Array.from(set).sort();
  }, [data]);

  const skuOptions = useMemo(() => {
    const set = new Set<string>();
    (data?.items || []).forEach((it: any) => {
      const prod = it.product_id ? data?.products?.[it.product_id] : null;
      const s = String(prod?.sku || it.sku || "").trim();
      if (s) set.add(s);
    });
    return Array.from(set).sort((a, b) => a.localeCompare(b, "pt-BR"));
  }, [data]);


  /* ---- Categorias por empresa (matriz e filiais têm categorias próprias) ---- */
  const { data: categoriaOptions = [] } = useQuery({
    queryKey: ["abc-report-categorias", categoryCompanyIds.join(",")],
    enabled: isOpen && categoryCompanyIds.length > 0,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("product_categories")
        .select("id, name, company_id")
        .in("company_id", categoryCompanyIds)
        .order("name");
      if (error) throw error;
      return (data || []) as { id: string; name: string; company_id: string }[];
    },
  });

  // Se a empresa mudar, limpa a categoria selecionada (categorias são por empresa)
  useEffect(() => {
    setCategoriaFilter("all");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [companyFilter]);

  const buildRows = (payload: any): { rows: AbcRow[]; totals: any } => {
    if (!payload) return { rows: [], totals: {} };
    const { expeditions, items, products } = payload;
    const expMap: Record<string, any> = {};
    expeditions.forEach((e: any) => { expMap[e.id] = e; });

    const agg: Record<string, any> = {};
    const clientesGerais = new Set<string>();

    items.forEach((it: any) => {
      const exp = expMap[it.expedition_id];
      if (!exp) return;
      const prod = it.product_id ? products[it.product_id] : null;
      const catName = (prod?.product_categories?.name || "").trim();
      const cat = catName || "Sem categoria";
      if (categoriaFilter === "none") {
        if (prod?.category_id) return;
      } else if (categoriaFilter !== "all") {
        // Filtro pelo nome da categoria do produto vinculado à nota
        // (aceita também o id antigo, caso ainda esteja selecionado).
        const wanted = categoriaFilter.startsWith("name:")
          ? categoriaFilter.slice(5)
          : null;
        if (wanted !== null) {
          if (!prod || catName.toLowerCase() !== wanted) return;
        } else if (prod?.category_id !== categoriaFilter) return;
      }
      const cfop = it.cfop || prod?.cfop || "";
      if (cfopFilter && String(cfop) !== cfopFilter) return;
      const skuAtual = String(prod?.sku || it.sku || "");
      if (skuFilter && skuAtual !== skuFilter) return;


      const key = it.product_id || (it.sku ? `c:${it.sku}` : `n:${it.product_name}`);
      const qty = Number(it.quantity) || 0;
      const preco = Number(it.valor_unitario) || 0;
      const custo = Number(prod?.cost) || 0;
      const cliente = extractClient(exp);
      const effectiveCompanyId = exp.source_branch_id || exp.company_id;
      clientesGerais.add(cliente);

      const a = (agg[key] ||= {
        key,
        codigo: prod?.codigo_fiscal || prod?.sku || it.sku || "",
        sku: prod?.sku || it.sku || "",
        interno: prod?.barcode || "",
        descricao: prod?.name || it.product_name || "",
        ncm: prod?.ncm || it.ncm || "",
        categoria: cat,
        unidade: prod?.unit || "UN",
        unidade_nome: companyNameMap[effectiveCompanyId] || "Unidade",
        qtd: 0, valorTotal: 0, custoTotal: 0,
        notasSet: new Set<string>(), clientesSet: new Set<string>(),
      });
      a.qtd += qty;
      a.valorTotal += qty * preco;
      a.custoTotal += qty * custo;
      a.notasSet.add(exp.id);
      a.clientesSet.add(cliente);
    });

    let rows: AbcRow[] = Object.values(agg).map((a: any) => {
      const lucro = a.valorTotal - a.custoTotal;
      return {
        ...a,
        notas: a.notasSet.size,
        clientes: a.clientesSet.size,
        precoMedio: a.qtd ? a.valorTotal / a.qtd : 0,
        custoMedio: a.qtd ? a.custoTotal / a.qtd : 0,
        lucro,
        margem: a.valorTotal ? (lucro / a.valorTotal) * 100 : 0,
        metric: 0, part: 0, acc: 0, classe: "C" as const,
      };
    });

    const metricOf = (r: AbcRow) =>
      criterio === "valor" ? r.valorTotal
        : criterio === "quantidade" ? r.qtd
        : criterio === "lucro" ? r.lucro
        : criterio === "margem" ? r.lucro
        : r.notas;

    rows = rows.map((r) => ({ ...r, metric: Math.max(metricOf(r), 0) }));
    rows.sort((a, b) => b.metric - a.metric);
    const totalMetric = rows.reduce((s, r) => s + r.metric, 0) || 1;
    let acc = 0;
    rows = rows.map((r) => {
      const part = (r.metric / totalMetric) * 100;
      acc += part;
      const classe: "A" | "B" | "C" = acc <= limA ? "A" : acc <= limB ? "B" : "C";
      return { ...r, part, acc, classe };
    });

    const totals = {
      produtos: rows.length,
      qtd: rows.reduce((s, r) => s + r.qtd, 0),
      valor: rows.reduce((s, r) => s + r.valorTotal, 0),
      lucro: rows.reduce((s, r) => s + r.lucro, 0),
      notas: expeditions.length,
      clientes: clientesGerais.size,
    };
    return { rows, totals };
  };

  const { rows, totals } = useMemo(
    () => buildRows(data),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [data, criterio, limA, limB, categoriaFilter, cfopFilter, skuFilter]
  );

  const cmpRows = useMemo(
    () => (compareOn ? buildRows(cmpData).rows : []),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [cmpData, compareOn, criterio, limA, limB, categoriaFilter, cfopFilter, skuFilter]
  );

  
  // Reset categoria filter when company filter changes
  useEffect(() => {
    setCategoriaFilter("all");
    setPage(0);
  }, [companyFilter]);

  // Categorias agrupadas por nome: matriz e filiais têm ids diferentes para a
  // mesma categoria, então o filtro trabalha pelo nome da categoria do produto
  // vinculado à nota.
  const categorias = useMemo(() => {
    const seen = new Map<string, string>();
    categoriaOptions.forEach((c) => {
      // Se companyFilter não for "all", filtrar apenas categorias dessa empresa
      if (companyFilter !== "all" && (c as any).company_id !== companyFilter) return;

      const name = (c.name || "").trim();
      if (!name) return;
      const key = name.toLowerCase();
      if (!seen.has(key)) seen.set(key, name);
    });
    return Array.from(seen.entries())
      .map(([key, label]) => ({ id: `name:${key}`, label }))
      .sort((a, b) => a.label.localeCompare(b.label, "pt-BR"));
  }, [categoriaOptions, companyFilter]);



  const sorted = useMemo(() => {
    const arr = [...rows];
    arr.sort((a, b) => {
      const va = a[sortKey] as any, vb = b[sortKey] as any;
      if (typeof va === "string") return sortDir === "asc" ? va.localeCompare(vb) : vb.localeCompare(va);
      return sortDir === "asc" ? va - vb : vb - va;
    });
    return arr;
  }, [rows, sortKey, sortDir]);

  const pageRows = sorted.slice(page * PAGE_SIZE, page * PAGE_SIZE + PAGE_SIZE);
  const totalPages = Math.max(1, Math.ceil(sorted.length / PAGE_SIZE));

  const toggleSort = (k: keyof AbcRow) => {
    if (sortKey === k) setSortDir((d) => (d === "asc" ? "desc" : "asc"));
    else { setSortKey(k); setSortDir("desc"); }
    setPage(0);
  };

  const classSummary = useMemo(() => {
    const g = { A: { n: 0, v: 0 }, B: { n: 0, v: 0 }, C: { n: 0, v: 0 } } as Record<string, { n: number; v: number }>;
    rows.forEach((r) => { g[r.classe].n++; g[r.classe].v += r.valorTotal; });
    return g;
  }, [rows]);

  const topProduto = rows[0];
  const maisVendido = useMemo(() => [...rows].sort((a, b) => b.qtd - a.qtd)[0], [rows]);
  const maiorFat = useMemo(() => [...rows].sort((a, b) => b.valorTotal - a.valorTotal)[0], [rows]);
  const maiorMargem = useMemo(
    () => [...rows].filter((r) => r.valorTotal > 0).sort((a, b) => b.margem - a.margem)[0],
    [rows]
  );
  const ticketMedio = totals.notas ? (totals.valor || 0) / totals.notas : 0;

  const curvaData = useMemo(
    () => sorted.slice(0, 50).map((r, i) => ({
      name: r.descricao.slice(0, 18) || `#${i + 1}`,
      valor: r.metric,
      acumulado: Number(r.acc.toFixed(1)),
      classe: r.classe,
    })),
    [sorted]
  );

  /** Faixas (espaços) A/B/C para pintar o fundo do gráfico de Pareto. */
  const curvaZonas = useMemo(() => {
    const zonas: { classe: "A" | "B" | "C"; x1: string; x2: string; n: number }[] = [];
    curvaData.forEach((d) => {
      const last = zonas[zonas.length - 1];
      if (last && last.classe === d.classe) { last.x2 = d.name; last.n++; }
      else zonas.push({ classe: d.classe as "A" | "B" | "C", x1: d.name, x2: d.name, n: 1 });
    });
    return zonas;
  }, [curvaData]);

  const pieData = ["A", "B", "C"].map((c) => ({
    name: `Classe ${c}`, value: classSummary[c].v, count: classSummary[c].n, color: CLASS_COLORS[c],
  }));
  const top20 = rows.slice(0, 20).map((r) => ({ name: r.descricao.slice(0, 20), valor: r.valorTotal }));

  const insights = useMemo(() => {
    if (rows.length === 0) return [];
    const total = totals.valor || 1;
    const out: string[] = [];
    const pa = (classSummary.A.n / rows.length) * 100;
    const pc = (classSummary.C.n / rows.length) * 100;
    out.push(`Os produtos Classe A representam ${fmtPct(pa)} do mix, porém respondem por ${fmtPct((classSummary.A.v / total) * 100)} do faturamento analisado.`);
    out.push(`Os produtos Classe C representam ${fmtPct(pc)} do catálogo analisado, gerando apenas ${fmtPct((classSummary.C.v / total) * 100)} do faturamento.`);
    if (topProduto) out.push(`O produto "${topProduto.descricao}" é responsável sozinho por ${fmtPct(topProduto.part)} do indicador selecionado.`);
    if (classSummary.A.n <= Math.max(1, rows.length * 0.2))
      out.push("Existe elevada concentração de faturamento em poucos produtos — atenção ao risco de dependência comercial.");
    out.push("O estoque dos produtos Classe A merece maior prioridade de reposição, negociação e controle de ruptura.");
    const negativos = rows.filter((r) => r.lucro < 0).length;
    if (negativos > 0) out.push(`${negativos} produto(s) apresentaram lucro bruto negativo no período — revise preço de venda ou custo cadastrado.`);
    return out;
  }, [rows, totals, classSummary, topProduto]);

  /* ---------- Análise geográfica (estados / municípios / regiões) ---------- */
  const geo = useMemo(() => buildGeoAnalysis(data, limA, limB), [data, limA, limB]);
  const tax = useMemo(() => buildTaxAnalysis(data), [data]);

  const geoScatter = useMemo(
    () =>
      geo.ufs
        .filter((u) => u.lat != null && u.lng != null && u.valor > 0)
        .map((u) => ({ x: u.lng as number, y: u.lat as number, z: u.valor, uf: u.uf, classe: u.classe })),
    [geo]
  );
  const geoBar = useMemo(
    () => geo.ufs.slice(0, 15).map((u) => ({ name: u.uf === "ND" ? "S/UF" : u.uf, valor: u.valor })),
    [geo]
  );
  const taxBar = useMemo(
    () => [
      { name: "ICMS", valor: tax.totals.icms },
      { name: "ST", valor: tax.totals.st },
      { name: "IPI", valor: tax.totals.ipi },
      { name: "PIS", valor: tax.totals.pis },
      { name: "COFINS", valor: tax.totals.cofins },
    ],
    [tax]
  );

  const geoInsights = useMemo(() => {
    const out: string[] = [];
    const ufs = geo.ufs.filter((u) => u.uf !== "ND");
    if (ufs.length === 0) return out;
    const classeA = ufs.filter((u) => u.classe === "A");
    out.push(`${classeA.length} estado(s) concentram até ${limA}% do faturamento (Classe A): ${classeA.map((u) => u.uf).join(", ") || "—"}.`);
    if (ufs[0]) out.push(`${ufs[0].nome} (${ufs[0].uf}) lidera com ${fmtPct(ufs[0].part)} do faturamento e ticket médio de ${fmtBRL(ufs[0].ticket)}.`);
    const munA = geo.municipios.filter((m) => m.classe === "A").length;
    out.push(`${munA} município(s) formam a Classe A da análise municipal, entre ${geo.municipios.length} atendidos.`);
    if (tax.totals.valorNF > 0)
      out.push(`Carga tributária média das notas analisadas: ${tax.totals.cargaPct.toFixed(2)}% sobre ${fmtBRL(tax.totals.valorNF)} faturados.`);
    return out;
  }, [geo, tax, limA]);



  const comparativo = useMemo(() => {
    if (!compareOn) return [];
    const prev: Record<string, AbcRow> = {};
    cmpRows.forEach((r) => { prev[r.key] = r; });
    return rows
      .filter((r) => prev[r.key] && prev[r.key].classe !== r.classe)
      .map((r) => ({ descricao: r.descricao, antes: prev[r.key].classe, agora: r.classe }));
  }, [compareOn, cmpRows, rows]);

  const exportRows = () =>
    sorted.map((r) => ({
      "Código": r.codigo, SKU: r.sku, "Código Interno": r.interno, "Descrição": r.descricao,
      NCM: r.ncm, Categoria: r.categoria, Unidade: r.unidade,
      "Qtd Vendida": r.qtd, "Nº Notas": r.notas, "Clientes": r.clientes,
      "Preço Médio": r.precoMedio, "Valor Total": r.valorTotal,
      "Custo Médio": r.custoMedio, "Custo Total": r.custoTotal,
      "Lucro Bruto": r.lucro, "Margem %": Number(r.margem.toFixed(2)),
      "Participação %": Number(r.part.toFixed(2)),
      "Acumulado %": Number(r.acc.toFixed(2)), "Classe": r.classe,
    }));

  const exportXlsx = () => {
    const ws = XLSX.utils.json_to_sheet(exportRows());
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Curva ABC");
    XLSX.writeFile(wb, `curva-abc_${applied.dateFrom}_a_${applied.dateTo}.xlsx`);
  };

  const exportCsv = () => {
    const data = exportRows();
    if (data.length === 0) return toast.error("Sem dados para exportar");
    const headers = Object.keys(data[0]);
    const esc = (v: any) => {
      const s = String(v ?? "").replace(/"/g, '""');
      return /[",;\n]/.test(s) ? `"${s}"` : s;
    };
    const csv = "\uFEFF" + [headers.join(";"), ...data.map((r: any) => headers.map((h) => esc(r[h])).join(";"))].join("\n");
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8;" }));
    const a = document.createElement("a");
    a.href = url; a.download = `curva-abc_${applied.dateFrom}_a_${applied.dateTo}.csv`; a.click();
    URL.revokeObjectURL(url);
  };

  const exportPdf = async () => {
    if (sorted.length === 0) { toast.error("Sem dados para exportar"); return; }
    setPdfLoading(true);
    try {
      const doc = new jsPDF({ orientation: "landscape", unit: "pt", format: "a4" });
      const pageW = doc.internal.pageSize.getWidth();
      const pageH = doc.internal.pageSize.getHeight();
      const M = 36;

      const header = (subtitle: string) => {
        doc.setFillColor(16, 185, 129);
        doc.rect(0, 0, pageW, 52, "F");
        doc.setTextColor(255, 255, 255);
        doc.setFontSize(14);
        doc.text("Relatório Gerencial — Curva ABC", M, 24);
        doc.setFontSize(9);
        doc.text(subtitle, M, 40);
        doc.setTextColor(60, 60, 60);
      };

      const empresa = applied.companyFilter === "all" ? "Todas as empresas" : (companyNameMap[applied.companyFilter] || "—");
      const periodo = `${safeFormat(applied.dateFrom, "dd/MM/yyyy")} a ${safeFormat(applied.dateTo, "dd/MM/yyyy")}`;
      header(`${empresa}  •  Período: ${periodo}  •  Critério: ${CRITERIOS.find((c) => c.value === criterio)?.label}`);

      // KPIs
      let y = 74;
      if (reportConfig.kpis) {
        const cardW = (pageW - M * 2 - 5 * 8) / 6;
        kpis.forEach((k, i) => {
          const x = M + i * (cardW + 8);
          doc.setDrawColor(226, 232, 240);
          doc.setFillColor(248, 250, 252);
          doc.roundedRect(x, y, cardW, 44, 5, 5, "FD");
          doc.setFontSize(7);
          doc.setTextColor(120, 130, 140);
          doc.text(k.label.toUpperCase(), x + 8, y + 15);
          doc.setFontSize(11);
          doc.setTextColor(30, 41, 59);
          doc.text(String(k.value), x + 8, y + 32);
        });
        y += 60;
      }

      // Resumo por classe
      if (reportConfig.summary) {
        doc.setFontSize(9);
        doc.setTextColor(60, 60, 60);
        const resumo = (["A", "B", "C"] as const).map((c) => {
          const rows = sorted.filter((r) => r.classe === c);
          const val = rows.reduce((s, r) => s + r.valorTotal, 0);
          const pct = totals.valor ? (val / totals.valor) * 100 : 0;
          return `Classe ${c}: ${rows.length} produtos • ${fmtBRL(val)} (${pct.toFixed(1)}%)`;
        });
        doc.text(resumo.join("     |     "), M, y);
        y += 16;
      }

      const drawChart = (
        img: { dataUrl: string; width: number; height: number } | null,
        title: string, x: number, yy: number, w: number, h: number
      ) => {
        if (!img) return;
        doc.setFontSize(9);
        doc.setTextColor(30, 41, 59);
        doc.text(title, x, yy - 6);
        doc.setDrawColor(226, 232, 240);
        doc.roundedRect(x, yy, w, h, 5, 5, "S");
        const ratio = Math.min((w - 12) / img.width, (h - 12) / img.height);
        const dw = img.width * ratio;
        const dh = img.height * ratio;
        doc.addImage(img.dataUrl, "PNG", x + (w - dw) / 2, yy + (h - dh) / 2, dw, dh);
      };

      // Gráficos
      if (reportConfig.charts) {
        const charts = await Promise.all([
          chartToPng(paretoRef.current),
          chartToPng(pieRef.current),
          chartToPng(topRef.current),
        ]);
        const [pareto, pie, top] = charts;

        const chartsY = y + 14;
        const availH = pageH - chartsY - M;
        const leftW = (pageW - M * 2) * 0.62;
        const rightW = (pageW - M * 2) - leftW - 12;
        drawChart(pareto, "Curva ABC (Pareto)", M, chartsY, leftW, availH);
        drawChart(pie, "Participação por classe", M + leftW + 12, chartsY, rightW, availH);

        if (top) {
          doc.addPage();
          header(`Top 20 produtos por faturamento  •  ${periodo}`);
          drawChart(top, "", M, 76, pageW - M * 2, pageH - 76 - M);
        }
      }

      // Tabela
      if (reportConfig.table) {
        doc.addPage();
        header(`Detalhamento por produto  •  ${periodo}`);
        autoTable(doc, {
          startY: 70,
          head: [["#", "Código", "Produto", "Categoria", "Qtd", "Notas", "Preço médio", "Valor total", "Lucro", "Margem", "Part.%", "Acum.%", "Classe"]],
          body: sorted.map((r, i) => [
            i + 1, r.codigo || r.sku || "—", String(r.descricao).slice(0, 45), r.categoria || "—",
            fmtNum(r.qtd, 0), r.notas, fmtBRL(r.precoMedio), fmtBRL(r.valorTotal),
          fmtBRL(r.lucro), fmtPct(r.margem), fmtPct(r.part), fmtPct(r.acc), r.classe,
        ]),
        styles: { fontSize: 7, cellPadding: 3, textColor: [55, 65, 81] },
        headStyles: { fillColor: [16, 185, 129], textColor: 255, fontSize: 7 },
        alternateRowStyles: { fillColor: [248, 250, 252] },
        margin: { left: M, right: M, top: 70 },
        didParseCell: (d: any) => {
          if (d.section === "body" && d.column.index === 12) {
            const cor = CLASS_COLORS[d.cell.raw as string];
            if (cor) { d.cell.styles.textColor = 255; d.cell.styles.fillColor = cor === "#10b981" ? [16, 185, 129] : cor === "#f59e0b" ? [245, 158, 11] : [239, 68, 68]; }
          }
        },
      });
      }

      // Análise de Margem
      if (reportConfig.marginAnalysis) {
        doc.addPage();
        header(`Análise de Margem Real (Aproximada)  •  ${periodo}`);
        
        doc.setFontSize(10);
        doc.setTextColor(30, 41, 59);
        doc.text("Resumo de Margens Realizadas", M, 80);

        const margemKpis = [
          { label: "Faturamento Bruto", value: fmtBRL(totals.valor) },
          { label: "Custo de Aquisição (Médio)", value: fmtBRL(sorted.reduce((acc, r) => acc + (r.custoMedio * r.qtd), 0)) },
          { label: "Impostos de Saída (Est.)", value: fmtBRL(sorted.reduce((acc, r) => acc + (r.valorTotal * 0.18), 0)) },
          { label: "Margem Líquida Est.", value: fmtBRL(sorted.reduce((acc, r) => acc + (r.valorTotal * 0.72 - r.custoMedio * r.qtd), 0)) },
        ];

        let mx = M;
        const mw = (pageW - M * 2 - 24) / 4;
        margemKpis.forEach(k => {
          doc.setDrawColor(226, 232, 240);
          doc.setFillColor(248, 250, 252);
          doc.roundedRect(mx, 95, mw, 40, 4, 4, "FD");
          doc.setFontSize(7);
          doc.setTextColor(100, 110, 120);
          doc.text(k.label.toUpperCase(), mx + 8, 108);
          doc.setFontSize(10);
          doc.setTextColor(30, 41, 59);
          doc.text(k.value, mx + 8, 124);
          mx += mw + 8;
        });

        autoTable(doc, {
          startY: 150,
          head: [["Produto", "Preço Venda", "Custo Compra", "Crédito Ent. (Est.)", "Débito Saída (Est.)", "Lucro Un.", "Margem %"]],
          body: sorted.slice(0, 50).map((r) => {
            const precoVenda = r.precoMedio;
            const custoCompra = r.custoMedio;
            const impSaida = precoVenda * 0.18;
            const credEntrada = custoCompra * 0.0925;
            const lucroUn = precoVenda - impSaida - (custoCompra - credEntrada);
            const margemLiq = precoVenda > 0 ? (lucroUn / precoVenda) * 100 : 0;
            return [
              String(r.descricao).slice(0, 50),
              fmtBRL(precoVenda),
              fmtBRL(custoCompra),
              `+${fmtBRL(credEntrada)}`,
              `-${fmtBRL(impSaida)}`,
              fmtBRL(lucroUn),
              fmtPct(margemLiq)
            ];
          }),
          styles: { fontSize: 7, cellPadding: 3, textColor: [55, 65, 81] },
          headStyles: { fillColor: [59, 130, 246], textColor: 255, fontSize: 7 },
          alternateRowStyles: { fillColor: [248, 250, 252] },
          margin: { left: M, right: M, top: 70 },
          didParseCell: (d: any) => {
             if (d.section === "body" && d.column.index === 6) {
                const val = parseFloat(d.cell.raw.replace('%', ''));
                if (val < 10) d.cell.styles.textColor = [220, 38, 38];
                else if (val > 20) d.cell.styles.textColor = [16, 185, 129];
             }
          }
        });
      }


      // Insights
      if (insights.length > 0) {
        const finalY = (doc as any).lastAutoTable?.finalY || 70;
        let iy = finalY + 24;
        if (iy > pageH - 100) { doc.addPage(); header(`Análise inteligente  •  ${periodo}`); iy = 80; }
        doc.setFontSize(10);
        doc.setTextColor(30, 41, 59);
        doc.text("Análise inteligente", M, iy);
        doc.setFontSize(8);
        doc.setTextColor(80, 90, 100);
        iy += 14;
        insights.forEach((t) => {
          const lines = doc.splitTextToSize(`• ${t}`, pageW - M * 2);
          if (iy + lines.length * 11 > pageH - M) { doc.addPage(); iy = 60; }
          doc.text(lines, M, iy);
          iy += lines.length * 11 + 4;
        });
      }

      // ---------- Análise de locais ----------
      const [geoImg, geoBarImg, taxImg] = await Promise.all([
        chartToPng(geoMapRef.current),
        chartToPng(geoBarRef.current),
        chartToPng(taxBarRef.current),
      ]);

      doc.addPage();
      header(`Análise de locais — mapa de vendas por estado  •  ${periodo}`);
      drawChart(geoImg, "Distribuição geográfica (tamanho = faturamento, cor = classe ABC)", M, 90, (pageW - M * 2) * 0.6, pageH - 90 - M);
      drawChart(geoBarImg, "Top estados por faturamento", M + (pageW - M * 2) * 0.6 + 12, 90, (pageW - M * 2) * 0.4 - 12, pageH - 90 - M);

      doc.addPage();
      header(`Curva ABC por estado  •  ${periodo}`);
      autoTable(doc, {
        startY: 70,
        head: [["UF", "Estado", "Região", "Faturamento", "Qtd", "Notas", "Clientes", "Ticket médio", "Part.%", "Acum.%", "Classe"]],
        body: geo.ufs.map((u) => [
          u.uf, u.nome, u.regiao, fmtBRL(u.valor), fmtNum(u.qtd, 0), u.notas, u.clientes,
          fmtBRL(u.ticket), fmtPct(u.part), fmtPct(u.acc), u.classe,
        ]),
        styles: { fontSize: 7, cellPadding: 3, textColor: [55, 65, 81] },
        headStyles: { fillColor: [16, 185, 129], textColor: 255, fontSize: 7 },
        alternateRowStyles: { fillColor: [248, 250, 252] },
        margin: { left: M, right: M, top: 70 },
      });

      doc.addPage();
      header(`Curva ABC por município  •  ${periodo}`);
      autoTable(doc, {
        startY: 70,
        head: [["Município", "UF", "Faturamento", "Qtd", "Notas", "Clientes", "Ticket médio", "Part.%", "Acum.%", "Classe"]],
        body: geo.municipios.map((m) => [
          m.nome, m.uf, fmtBRL(m.valor), fmtNum(m.qtd, 0), m.notas, m.clientes,
          fmtBRL(m.ticket), fmtPct(m.part), fmtPct(m.acc), m.classe,
        ]),
        styles: { fontSize: 7, cellPadding: 3, textColor: [55, 65, 81] },
        headStyles: { fillColor: [59, 130, 246], textColor: 255, fontSize: 7 },
        alternateRowStyles: { fillColor: [248, 250, 252] },
        margin: { left: M, right: M, top: 70 },
      });

      // ---------- Impostos ----------
      doc.addPage();
      header(`Informações de impostos  •  ${periodo}`);
      doc.setFontSize(9);
      doc.setTextColor(60, 60, 60);
      doc.text(
        `Valor total das notas: ${fmtBRL(tax.totals.valorNF)}   |   Total de impostos: ${fmtBRL(tax.totals.totalImpostos)}   |   Carga tributária média: ${tax.totals.cargaPct.toFixed(2)}%`,
        M, 72
      );
      drawChart(taxImg, "Composição dos tributos", M, 92, pageW - M * 2, (pageH - 92 - M) * 0.5);
      autoTable(doc, {
        startY: 92 + (pageH - 92 - M) * 0.5 + 20,
        head: [["UF", "Estado", "Notas", "Valor NF", "Base ICMS", "ICMS", "ST", "IPI", "PIS", "COFINS", "Total impostos", "Carga %"]],
        body: tax.byUf.map((r) => [
          r.uf, r.nome, r.notas, fmtBRL(r.valorNF), fmtBRL(r.baseIcms), fmtBRL(r.icms), fmtBRL(r.st),
          fmtBRL(r.ipi), fmtBRL(r.pis), fmtBRL(r.cofins), fmtBRL(r.totalImpostos), `${r.cargaPct.toFixed(2)}%`,
        ]),
        styles: { fontSize: 7, cellPadding: 3, textColor: [55, 65, 81] },
        headStyles: { fillColor: [99, 102, 241], textColor: 255, fontSize: 7 },
        alternateRowStyles: { fillColor: [248, 250, 252] },
        margin: { left: M, right: M, top: 70 },
      });

      if (geoInsights.length > 0) {
        let gy = ((doc as any).lastAutoTable?.finalY || 70) + 24;
        if (gy > pageH - 100) { doc.addPage(); header(`Análise de localidades  •  ${periodo}`); gy = 80; }
        doc.setFontSize(10);
        doc.setTextColor(30, 41, 59);
        doc.text("Análise de localidades e tributos", M, gy);
        doc.setFontSize(8);
        doc.setTextColor(80, 90, 100);
        gy += 14;
        geoInsights.forEach((t) => {
          const lines = doc.splitTextToSize(`• ${t}`, pageW - M * 2);
          if (gy + lines.length * 11 > pageH - M) { doc.addPage(); gy = 60; }
          doc.text(lines, M, gy);
          gy += lines.length * 11 + 4;
        });
      }

      // Marca d'água + rodapé

      const total = doc.getNumberOfPages();
      for (let p = 1; p <= total; p++) {
        doc.setPage(p);

        // Marca d'água diagonal "GESTOR ROUTINER"
        const gs = (doc as any).GState ? new (doc as any).GState({ opacity: 0.08 }) : null;
        if (gs) (doc as any).setGState(gs);
        doc.setTextColor(16, 185, 129);
        doc.setFontSize(60);
        doc.text("GESTOR ROUTINER", pageW / 2, pageH / 2, {
          align: "center",
          baseline: "middle",
          angle: 30,
        } as any);
        doc.setFontSize(14);
        doc.text("gestorroutiner.com", pageW / 2, pageH / 2 + 46, {
          align: "center",
          baseline: "middle",
          angle: 30,
        } as any);
        if ((doc as any).GState) (doc as any).setGState(new (doc as any).GState({ opacity: 1 }));

        doc.setFontSize(7);
        doc.setTextColor(150, 150, 150);
        doc.text(`Gerado em ${format(new Date(), "dd/MM/yyyy HH:mm")} • Gestor Routiner`, M, pageH - 14);
        doc.text(`Página ${p} de ${total}`, pageW - M - 60, pageH - 14);
      }


      doc.save(`curva-abc_${applied.dateFrom}_a_${applied.dateTo}.pdf`);
      toast.success("PDF gerado com gráficos");
    } catch (e: any) {
      toast.error(e?.message || "Erro ao gerar PDF");
    } finally {
      setPdfLoading(false);
    }
  };

  const kpis = [
    { label: "Produtos vendidos", value: fmtNum(totals.produtos || 0, 0), icon: Package, color: "text-emerald-500" },
    { label: "Quantidade total", value: fmtNum(totals.qtd || 0, 0), icon: TrendingUp, color: "text-cyan-500" },
    { label: "Valor faturado", value: fmtBRL(totals.valor || 0), icon: DollarSign, color: "text-blue-500" },
    { label: "Ticket médio", value: fmtBRL(ticketMedio), icon: Receipt, color: "text-violet-500" },
    { label: "Nº de notas", value: fmtNum(totals.notas || 0, 0), icon: FileText, color: "text-amber-500" },
    { label: "Nº de clientes", value: fmtNum(totals.clientes || 0, 0), icon: Users, color: "text-pink-500" },
  ];

  const HeadTag: any = embedded ? "div" : DialogHeader;
  const TitleTag: any = embedded ? "h2" : DialogTitle;
  const DescTag: any = embedded ? "p" : DialogDescription;

  const body = (
    <>
          <div className="shrink-0 z-20 bg-background/95 backdrop-blur border-b px-4 md:px-6 pt-5 pb-3 space-y-3 relative">
            <HeadTag className="space-y-1">
              <TitleTag className="flex items-center gap-2 text-lg font-semibold">
                <TrendingUp className="h-5 w-5 text-emerald-500" />
                Relatório Gerencial — Curva ABC
              </TitleTag>
              <DescTag className="text-sm text-muted-foreground">
                Análise das notas fiscais de venda expedidas: concentração de faturamento, rentabilidade e mix de produtos.
              </DescTag>
            </HeadTag>


            <div className="flex flex-wrap items-center gap-2">
              <Button size="sm" variant="outline" onClick={() => setShowFilters((v) => !v)} className="gap-2">
                <SlidersHorizontal className="h-4 w-4" /> Filtros
                {showFilters ? <ChevronUp className="h-3 w-3" /> : <ChevronDown className="h-3 w-3" />}
              </Button>
              <div className="h-5 w-px bg-border mx-1" />
              <Button size="sm" onClick={exportPdf} disabled={pdfLoading} className="gap-2 bg-emerald-600 hover:bg-emerald-700 text-white">
                {pdfLoading ? <Loader2 className="h-4 w-4 animate-spin" /> : <FileText className="h-4 w-4" />} PDF com gráficos
              </Button>
              <Button size="sm" variant="outline" onClick={() => setReportExportOpen(true)} className="gap-2">
                <FileText className="h-4 w-4" /> Configurar e Exportar
              </Button>
              <Button size="sm" variant="outline" onClick={exportXlsx} className="gap-2"><FileSpreadsheet className="h-4 w-4" /> Excel</Button>
              <Button size="sm" variant="outline" onClick={exportCsv} className="gap-2"><FileDown className="h-4 w-4" /> CSV</Button>
              <Button size="sm" variant="outline" onClick={() => window.print()} className="gap-2"><Printer className="h-4 w-4" /> Imprimir</Button>
              <div className="ml-auto flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                <Badge variant="outline" className="font-normal">
                  {safeFormat(applied.dateFrom, "dd/MM/yyyy")} — {safeFormat(applied.dateTo, "dd/MM/yyyy")}
                </Badge>
                <Badge variant="outline" className="font-normal">
                  {applied.companyFilter === "all" ? "Todas as empresas" : (companyNameMap[applied.companyFilter] || "—")}
                </Badge>
                <Badge variant="outline" className="font-normal">
                  {CRITERIOS.find((c) => c.value === criterio)?.label}
                </Badge>
                {isFetching && <span className="flex items-center gap-1"><Loader2 className="h-3 w-3 animate-spin" /> Calculando…</span>}
              </div>
            </div>
          </div>

          <div className="flex-1 min-h-0 overflow-y-auto px-4 md:px-6 pb-6 pt-4 space-y-4 bg-background">
          {/* Filtros */}
          <div className={`rounded-xl border bg-card p-4 space-y-3 ${showFilters ? "" : "hidden"}`}>
            <div className="grid grid-cols-2 md:grid-cols-4 gap-3">

              <div>
                <Label className="text-xs">Empresa</Label>
                <Select value={companyFilter} onValueChange={(v) => { setCompanyFilter(v); setPage(0); }}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">Todas</SelectItem>
                    {scopedCompanyIds.map((id) => (
                      <SelectItem key={id} value={id}>{companyNameMap[id] || "—"}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div>
                <Label className="text-xs">Período inicial</Label>
                <Input type="date" value={dateFrom} onChange={(e) => setDateFrom(e.target.value)} />
              </div>
              <div>
                <Label className="text-xs">Período final</Label>
                <Input type="date" value={dateTo} onChange={(e) => setDateTo(e.target.value)} />
              </div>
              <div>
                <Label className="text-xs">Classificar por</Label>
                <Select value={criterio} onValueChange={(v) => setCriterio(v as Criterio)}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {CRITERIOS.map((c) => <SelectItem key={c.value} value={c.value}>{c.label}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
              <div>
                <Label className="text-xs">Cliente</Label>
                <Popover open={clienteOpen} onOpenChange={setClienteOpen}>
                  <PopoverTrigger asChild>
                    <Button variant="outline" role="combobox" className="w-full justify-between font-normal">
                      <span className="truncate">{clienteFilter || "Todos os clientes"}</span>
                      <ChevronDown className="h-4 w-4 opacity-50 shrink-0" />
                    </Button>
                  </PopoverTrigger>
                  <PopoverContent className="p-0 w-[320px]" align="start">
                    <Command>
                      <CommandInput placeholder="Buscar cliente..." />
                      <CommandList>
                        <CommandEmpty>Nenhum cliente encontrado.</CommandEmpty>
                        <CommandGroup>
                          <CommandItem
                            value="__todos__"
                            onSelect={() => { setClienteFilter(""); setClienteOpen(false); setPage(0); }}
                          >
                            Todos os clientes
                          </CommandItem>
                          {clienteOptions.map((c) => (
                            <CommandItem
                              key={c}
                              value={c}
                              onSelect={() => { setClienteFilter(c); setClienteOpen(false); setPage(0); }}
                            >
                              {c}
                            </CommandItem>
                          ))}
                        </CommandGroup>
                      </CommandList>
                    </Command>
                  </PopoverContent>
                </Popover>
              </div>
              <div>
                <Label className="text-xs">Estado (UF)</Label>
                <Select value={ufFilter} onValueChange={(v) => { setUfFilter(v); setPage(0); }}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">Todos</SelectItem>
                    {UF_LIST.map((u) => (
                      <SelectItem key={u.sigla} value={u.sigla}>{u.sigla} — {u.nome}</SelectItem>
                    ))}
                    <SelectItem value="ND">Sem UF informada</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div>
                <Label className="text-xs">Cidade (opcional)</Label>
                <Popover open={municipioOpen} onOpenChange={setMunicipioOpen}>
                  <PopoverTrigger asChild>
                    <Button variant="outline" role="combobox" className="w-full justify-between font-normal">
                      <span className="truncate">{municipioFilter || "Todas as cidades"}</span>
                      <ChevronDown className="h-4 w-4 opacity-50 shrink-0" />
                    </Button>
                  </PopoverTrigger>
                  <PopoverContent className="p-0 w-[320px]" align="start">
                    <Command>
                      <CommandInput placeholder="Buscar cidade..." />
                      <CommandList>
                        <CommandEmpty>Nenhuma cidade encontrada.</CommandEmpty>
                        <CommandGroup>
                          <CommandItem value="__todas__" onSelect={() => { setMunicipioFilter(""); setMunicipioOpen(false); setPage(0); }}>
                            Todas as cidades
                          </CommandItem>
                          {municipioOptions.map((m) => (
                            <CommandItem
                              key={`${m.nome}-${m.uf}`}
                              value={`${m.nome} ${m.uf}`}
                              onSelect={() => { setMunicipioFilter(m.nome); setMunicipioOpen(false); setPage(0); }}
                            >
                              {m.nome}{m.uf && m.uf !== "ND" ? ` — ${m.uf}` : ""}
                            </CommandItem>
                          ))}
                        </CommandGroup>
                      </CommandList>
                    </Command>
                  </PopoverContent>
                </Popover>
              </div>
              <div>
                <Label className="text-xs">Categoria / Grupo</Label>
                <Select value={categoriaFilter} onValueChange={(v) => { setCategoriaFilter(v); setPage(0); }}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">Todas</SelectItem>
                    <SelectItem value="none">Sem categoria</SelectItem>
                    {categorias.map((c) => <SelectItem key={c.id} value={c.id}>{c.label}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>

              <div>
                <Label className="text-xs">CFOP</Label>
                <Popover open={cfopOpen} onOpenChange={setCfopOpen}>
                  <PopoverTrigger asChild>
                    <Button variant="outline" role="combobox" className="w-full justify-between font-normal">
                      <span className="truncate">{cfopFilter || "Todos os CFOPs"}</span>
                      <ChevronDown className="h-4 w-4 opacity-50 shrink-0" />
                    </Button>
                  </PopoverTrigger>
                  <PopoverContent className="p-0 w-[260px]" align="start">
                    <Command>
                      <CommandInput placeholder="Buscar CFOP..." />
                      <CommandList>
                        <CommandEmpty>Nenhum CFOP encontrado.</CommandEmpty>
                        <CommandGroup>
                          <CommandItem value="__todos__" onSelect={() => { setCfopFilter(""); setCfopOpen(false); setPage(0); }}>
                            Todos os CFOPs
                          </CommandItem>
                          {cfopOptions.map((c) => (
                            <CommandItem key={c} value={c} onSelect={() => { setCfopFilter(c); setCfopOpen(false); setPage(0); }}>
                              {c}
                            </CommandItem>
                          ))}
                        </CommandGroup>
                      </CommandList>
                    </Command>
                  </PopoverContent>
                </Popover>
              </div>
              <div>
                <Label className="text-xs">SKU</Label>
                <Popover open={skuOpen} onOpenChange={setSkuOpen}>
                  <PopoverTrigger asChild>
                    <Button variant="outline" role="combobox" className="w-full justify-between font-normal">
                      <span className="truncate">{skuFilter || "Todos os SKUs"}</span>
                      <ChevronDown className="h-4 w-4 opacity-50 shrink-0" />
                    </Button>
                  </PopoverTrigger>
                  <PopoverContent className="p-0 w-[320px]" align="start">
                    <Command>
                      <CommandInput placeholder="Buscar SKU..." />
                      <CommandList>
                        <CommandEmpty>Nenhum SKU encontrado.</CommandEmpty>
                        <CommandGroup>
                          <CommandItem value="__todos__" onSelect={() => { setSkuFilter(""); setSkuOpen(false); setPage(0); }}>
                            Todos os SKUs
                          </CommandItem>
                          {skuOptions.map((s) => (
                            <CommandItem key={s} value={s} onSelect={() => { setSkuFilter(s); setSkuOpen(false); setPage(0); }}>
                              {s}
                            </CommandItem>
                          ))}
                        </CommandGroup>
                      </CommandList>
                    </Command>
                  </PopoverContent>
                </Popover>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <Label className="text-xs">Limite A (%)</Label>
                  <Input type="number" value={limA} onChange={(e) => setLimA(Number(e.target.value))} />
                </div>
                <div>
                  <Label className="text-xs">Limite B (%)</Label>
                  <Input type="number" value={limB} onChange={(e) => setLimB(Number(e.target.value))} />
                </div>
              </div>
            </div>

            <div className="flex flex-wrap gap-4 pt-1">
              {[
                ["Apenas com baixa realizada", apenasBaixa, setApenasBaixa],
                ["Apenas faturados", apenasFaturado, setApenasFaturado],
                ["Considerar devoluções", considerarDevolucoes, setConsiderarDevolucoes],
                ["Considerar cancelamentos", considerarCancelamentos, setConsiderarCancelamentos],
                ["Comparar períodos", compareOn, setCompareOn],
              ].map(([label, val, set]: any) => (
                <label key={label} className="flex items-center gap-2 text-xs cursor-pointer">
                  <Checkbox checked={val} onCheckedChange={(v) => set(!!v)} />
                  {label}
                </label>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-2 pt-2 border-t">
              <Button
                size="sm"
                onClick={() => { setApplied(buildDraft()); setPage(0); }}
                disabled={!isDirty && !isFetching}
                className="gap-2"
              >
                {isFetching ? <Loader2 className="h-4 w-4 animate-spin" /> : <SlidersHorizontal className="h-4 w-4" />}
                Aplicar filtros
              </Button>
              <Button
                size="sm"
                variant="outline"
                onClick={() => {
                  setDateFrom(applied.dateFrom); setDateTo(applied.dateTo);
                  setCompanyFilter(applied.companyFilter); setClienteFilter(applied.clienteFilter);
                  setUfFilter(applied.ufFilter); setMunicipioFilter(applied.municipioFilter);
                  setApenasBaixa(applied.apenasBaixa); setApenasFaturado(applied.apenasFaturado);
                  setConsiderarCancelamentos(applied.considerarCancelamentos);
                  setConsiderarDevolucoes(applied.considerarDevolucoes);
                }}
                disabled={!isDirty}
              >
                Descartar alterações
              </Button>
              {isDirty && (
                <span className="text-xs text-amber-600 dark:text-amber-400">
                  Filtros alterados — clique em “Aplicar filtros” para atualizar o relatório.
                </span>
              )}
            </div>

            {compareOn && (
              <div className="grid grid-cols-2 gap-3 pt-2 border-t">
                <div>
                  <Label className="text-xs">Período comparativo — início</Label>
                  <Input type="date" value={cmpFrom} onChange={(e) => setCmpFrom(e.target.value)} />
                </div>
                <div>
                  <Label className="text-xs">Período comparativo — fim</Label>
                  <Input type="date" value={cmpTo} onChange={(e) => setCmpTo(e.target.value)} />
                </div>
              </div>
            )}
          </div>

          <Tabs value={tab} onValueChange={setTab} className="space-y-4">
            <TabsList>
              <TabsTrigger value="vendas" className="gap-2"><Package className="h-4 w-4" /> Vendas por Origem</TabsTrigger>
              <TabsTrigger value="locais" className="gap-2"><MapPin className="h-4 w-4" /> Análise de locais</TabsTrigger>
              <TabsTrigger value="impostos" className="gap-2"><Receipt className="h-4 w-4" /> Impostos</TabsTrigger>
              <TabsTrigger value="margem" className="gap-2"><LineChart className="h-4 w-4" /> Análise de Margem</TabsTrigger>
              <TabsTrigger value="estoque" className="gap-2"><Boxes className="h-4 w-4" /> Estoque (ABC)</TabsTrigger>
            </TabsList>

            <TabsContent value="vendas" className="space-y-4 mt-0">

          {/* KPIs */}

          <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-6 gap-3">
            <div className="xl:col-span-6 text-[10px] uppercase font-bold text-muted-foreground/60 mb-[-8px]">
              Vendas consolidadas por origem do estoque
            </div>
            {kpis.map((k) => (
              <div key={k.label} className="rounded-xl border bg-card p-4">
                <div className="flex items-center justify-between">
                  <p className="text-[11px] uppercase tracking-wide text-muted-foreground">{k.label}</p>
                  <k.icon className={`h-4 w-4 ${k.color}`} />
                </div>
                <p className="text-xl font-bold mt-1">{k.value}</p>
              </div>
            ))}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            {([
              ["Produto mais vendido", maisVendido ? `${maisVendido.descricao} — ${fmtNum(maisVendido.qtd, 0)} un` : "—", maisVendido],
              ["Maior faturamento", maiorFat ? `${maiorFat.descricao} — ${fmtBRL(maiorFat.valorTotal)}` : "—", maiorFat],
              ["Maior margem", maiorMargem ? `${maiorMargem.descricao} — ${fmtPct(maiorMargem.margem)}` : "—", maiorMargem],
            ] as [string, string, AbcRow | undefined][]).map(([t, v, row]) => (
              <button
                key={t}
                type="button"
                disabled={!row}
                onClick={() => row && setDrill(row)}
                className="rounded-xl border bg-card p-4 text-left transition-colors hover:bg-muted/50 disabled:cursor-default disabled:hover:bg-card"
              >
                <p className="text-[11px] uppercase tracking-wide text-muted-foreground">{t}</p>
                <p className="text-sm font-semibold mt-1 break-words leading-snug">{v}</p>
                {row && (
                  <p className="text-[11px] text-emerald-600 dark:text-emerald-400 mt-1">
                    Clique para ver as notas fiscais e preços
                  </p>
                )}
              </button>
            ))}
          </div>


          {/* Resumo por classe */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            {(["A", "B", "C"] as const).map((c) => {
              const rows = sorted.filter((r) => r.classe === c);
              const val = rows.reduce((s, r) => s + r.valorTotal, 0);
              const pct = totals.valor ? (val / totals.valor) * 100 : 0;
              return (
                <div key={c} className="rounded-xl border bg-card p-4 overflow-hidden relative">
                  <span className="absolute left-0 top-0 h-full w-1" style={{ background: CLASS_COLORS[c] }} />
                  <div className="flex items-center justify-between">
                    <p className="text-xs font-semibold">Classe {c}</p>
                    <Badge style={{ background: CLASS_COLORS[c] }} className="text-white">{fmtPct(pct)}</Badge>
                  </div>
                  <p className="text-lg font-bold mt-1">{fmtBRL(val)}</p>
                  <p className="text-[11px] text-muted-foreground">
                    {rows.length} produto(s) • {sorted.length ? ((rows.length / sorted.length) * 100).toFixed(1) : "0"}% do mix
                  </p>
                  <div className="mt-2 h-1.5 rounded-full bg-muted overflow-hidden">
                    <div className="h-full rounded-full" style={{ width: `${Math.min(100, pct)}%`, background: CLASS_COLORS[c] }} />
                  </div>
                </div>
              );
            })}
          </div>

          {/* Gráficos */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-3">
            <div className="lg:col-span-2 rounded-xl border bg-card p-4">
              <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                <p className="text-sm font-semibold">Curva ABC (Pareto) — espaços A/B/C</p>
                <div className="flex gap-3 text-[11px] text-muted-foreground">
                  {(["A", "B", "C"] as const).map((c) => (
                    <span key={c} className="flex items-center gap-1">
                      <span className="inline-block w-3 h-2.5 rounded-sm" style={{ background: CLASS_COLORS[c], opacity: 0.45 }} />
                      Classe {c} ({curvaZonas.filter((z) => z.classe === c).reduce((s, z) => s + z.n, 0)})
                    </span>
                  ))}
                </div>
              </div>
              <div ref={paretoRef}>
                <ResponsiveContainer width="100%" height={280}>
                  <ComposedChart data={curvaData}>
                    <CartesianGrid strokeDasharray="3 3" stroke={GRID_STROKE} opacity={0.4} />
                    <XAxis dataKey="name" hide />
                    <YAxis yAxisId="l" tickFormatter={(v) => fmtNum(v, 0)} fontSize={11} tick={AXIS_TICK} stroke={AXIS_LINE} />
                    <YAxis yAxisId="r" orientation="right" domain={[0, 100]} unit="%" fontSize={11} tick={AXIS_TICK} stroke={AXIS_LINE} />
                    {curvaZonas.map((z, i) => (
                      <ReferenceArea
                        key={`${z.classe}-${i}`}
                        yAxisId="r"
                        x1={z.x1}
                        x2={z.x2}
                        y1={0}
                        y2={100}
                        fill={CLASS_COLORS[z.classe]}
                        fillOpacity={0.12}
                        stroke="none"
                        label={{ value: z.n > 2 ? `Zona ${z.classe}` : "", position: "insideTop", fontSize: 11, fill: CLASS_COLORS[z.classe] }}
                      />
                    ))}
                    <ReferenceLine yAxisId="r" y={limA} stroke={CLASS_COLORS.A} strokeDasharray="4 4"
                      label={{ value: `${limA}%`, position: "right", fontSize: 10, fill: CLASS_COLORS.A }} />
                    <ReferenceLine yAxisId="r" y={limB} stroke={CLASS_COLORS.B} strokeDasharray="4 4"
                      label={{ value: `${limB}%`, position: "right", fontSize: 10, fill: CLASS_COLORS.B }} />
                    <Tooltip {...TOOLTIP_PROPS} formatter={(v: any, n: any) => (n === "acumulado" ? `${v}%` : fmtNum(Number(v), 2))} />
                    <Legend wrapperStyle={LEGEND_STYLE} />
                    <Bar yAxisId="l" dataKey="valor" name="Indicador" radius={[4, 4, 0, 0]}>
                      {curvaData.map((d, i) => (
                        <Cell key={i} fill={CLASS_COLORS[d.classe as "A" | "B" | "C"]} />
                      ))}
                    </Bar>
                    <Line yAxisId="r" type="monotone" dataKey="acumulado" name="Acumulado" stroke="#f59e0b" strokeWidth={2} dot={false} />
                  </ComposedChart>
                </ResponsiveContainer>
              </div>

            </div>
            <div className="rounded-xl border bg-card p-4">
              <p className="text-sm font-semibold mb-3">Participação por classe</p>
              <div ref={pieRef}>
                <ResponsiveContainer width="100%" height={280}>
                  <PieChart>
                    <Pie data={pieData} dataKey="value" nameKey="name" innerRadius={55} outerRadius={90} paddingAngle={3}>
                      {pieData.map((d) => <Cell key={d.name} fill={d.color} />)}
                    </Pie>
                    <Tooltip {...TOOLTIP_PROPS} formatter={(v: any) => fmtBRL(Number(v))} />
                    <Legend wrapperStyle={LEGEND_STYLE} />
                  </PieChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>

          <div className="rounded-xl border bg-card p-4">
            <p className="text-sm font-semibold mb-3">Top 20 produtos por faturamento</p>
            <div ref={topRef}>
              <ResponsiveContainer width="100%" height={340}>
                <BarChart data={top20} layout="vertical" margin={{ left: 100 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke={GRID_STROKE} opacity={0.4} />
                  <XAxis type="number" tickFormatter={(v) => fmtNum(v, 0)} fontSize={11} tick={AXIS_TICK} stroke={AXIS_LINE} />
                  <YAxis type="category" dataKey="name" width={140} fontSize={11} tick={AXIS_TICK} stroke={AXIS_LINE} />
                  <Tooltip {...TOOLTIP_PROPS} formatter={(v: any) => fmtBRL(Number(v))} />
                  <Bar dataKey="valor" name="Faturamento" fill="#3b82f6" radius={[0, 4, 4, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>


          {/* Comparativo */}
          {compareOn && (
            <div className="rounded-xl border bg-card p-4">
              <p className="text-sm font-semibold mb-3">Comparativo entre períodos — mudanças de classe</p>
              {comparativo.length === 0 ? (
                <p className="text-xs text-muted-foreground">Nenhuma mudança de classe entre os períodos selecionados.</p>
              ) : (
                <div className="max-h-64 overflow-y-auto">
                  <Table>
                    <TableHeader>
                      <TableRow><TableHead>Produto</TableHead><TableHead>Antes</TableHead><TableHead>Agora</TableHead></TableRow>
                    </TableHeader>
                    <TableBody>
                      {comparativo.map((c) => (
                        <TableRow key={c.descricao}>
                          <TableCell className="text-xs">{c.descricao}</TableCell>
                          <TableCell><Badge style={{ background: CLASS_COLORS[c.antes] }} className="text-white">{c.antes}</Badge></TableCell>
                          <TableCell><Badge style={{ background: CLASS_COLORS[c.agora] }} className="text-white">{c.agora}</Badge></TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              )}
            </div>
          )}

          {/* Tabela */}
          <div className="rounded-xl border bg-card">
            <div className="p-4 flex items-center justify-between">
              <p className="text-sm font-semibold">Produtos ({sorted.length})</p>
              <div className="flex items-center gap-2 text-xs">
                <Button size="icon" variant="ghost" disabled={page === 0} onClick={() => setPage((p) => p - 1)}><ChevronLeft className="h-4 w-4" /></Button>
                <span>{page + 1} / {totalPages}</span>
                <Button size="icon" variant="ghost" disabled={page + 1 >= totalPages} onClick={() => setPage((p) => p + 1)}><ChevronRight className="h-4 w-4" /></Button>
              </div>
            </div>
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    {([
                      ["codigo", "Código"], ["sku", "SKU"], ["interno", "Cód. Interno"], ["unidade_nome", "Origem"], ["descricao", "Descrição"],
                      ["ncm", "NCM"], ["categoria", "Categoria"], ["unidade", "Un."],
                      ["qtd", "Qtd"], ["notas", "Notas"], ["clientes", "Clientes"],
                      ["precoMedio", "Preço médio"], ["valorTotal", "Valor total"],
                      ["custoMedio", "Custo médio"], ["custoTotal", "Custo total"],
                      ["lucro", "Lucro bruto"], ["margem", "Margem"],
                      ["part", "Part.%"], ["acc", "Acum.%"], ["classe", "ABC"],
                    ] as [keyof AbcRow, string][]).map(([k, label]) => (
                      <TableHead key={k} className="whitespace-nowrap cursor-pointer text-xs" onClick={() => toggleSort(k)}>
                        <span className="inline-flex items-center gap-1">{label}<ArrowUpDown className="h-3 w-3 opacity-40" /></span>
                      </TableHead>
                    ))}
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {pageRows.map((r) => (
                    <TableRow key={r.key} className="cursor-pointer hover:bg-muted/50" onClick={() => setDrill(r)}>
                      <TableCell className="text-xs">{r.codigo}</TableCell>
                      <TableCell className="text-xs">{r.sku}</TableCell>
                      <TableCell className="text-xs">{r.interno}</TableCell>
                      <TableCell className="text-xs whitespace-nowrap">{r.unidade_nome}</TableCell>
                      <TableCell className="text-xs min-w-[260px] max-w-[420px] whitespace-normal break-words leading-snug" title={r.descricao}>{r.descricao}</TableCell>
                      <TableCell className="text-xs">{r.ncm}</TableCell>
                      <TableCell className="text-xs">{r.categoria}</TableCell>
                      <TableCell className="text-xs">{r.unidade}</TableCell>
                      <TableCell className="text-xs">{fmtNum(r.qtd, 0)}</TableCell>
                      <TableCell className="text-xs">{r.notas}</TableCell>
                      <TableCell className="text-xs">{r.clientes}</TableCell>
                      <TableCell className="text-xs">{fmtBRL(r.precoMedio)}</TableCell>
                      <TableCell className="text-xs font-medium">{fmtBRL(r.valorTotal)}</TableCell>
                      <TableCell className="text-xs">{fmtBRL(r.custoMedio)}</TableCell>
                      <TableCell className="text-xs">{fmtBRL(r.custoTotal)}</TableCell>
                      <TableCell className={`text-xs ${r.lucro < 0 ? "text-red-500" : "text-emerald-600"}`}>{fmtBRL(r.lucro)}</TableCell>
                      <TableCell className="text-xs">{fmtPct(r.margem)}</TableCell>
                      <TableCell className="text-xs">{fmtPct(r.part)}</TableCell>
                      <TableCell className="text-xs">{fmtPct(r.acc)}</TableCell>
                      <TableCell>
                        <Badge style={{ background: CLASS_COLORS[r.classe] }} className="text-white">{r.classe}</Badge>
                      </TableCell>
                    </TableRow>
                  ))}
                  {pageRows.length === 0 && (
                    <TableRow><TableCell colSpan={19} className="text-center text-xs text-muted-foreground py-8">
                      Nenhum produto encontrado no período/filtros selecionados.
                    </TableCell></TableRow>
                  )}
                </TableBody>
              </Table>
            </div>
          </div>

          {/* Análise inteligente */}
          {insights.length > 0 && (
            <div className="rounded-xl border bg-card p-4">
              <p className="text-sm font-semibold flex items-center gap-2 mb-3">
                <Lightbulb className="h-4 w-4 text-amber-500" /> Análise inteligente
              </p>
              <ul className="space-y-2">
                {insights.map((i) => (
                  <li key={i} className="text-xs text-muted-foreground flex gap-2">
                    <span className="text-emerald-500">•</span>{i}
                  </li>
                ))}
              </ul>
            </div>
          )}
          </TabsContent>

          <TabsContent value="locais" className="space-y-4 mt-0">
            <AbcGeoTab ufs={geo.ufs} municipios={geo.municipios} regioes={geo.regioes} total={geo.total} />
            {geoInsights.length > 0 && (
              <div className="rounded-xl border bg-card p-4">
                <p className="text-sm font-semibold flex items-center gap-2 mb-3">
                  <Lightbulb className="h-4 w-4 text-amber-500" /> Análise de localidades
                </p>
                <ul className="space-y-2">
                  {geoInsights.map((i) => (
                    <li key={i} className="text-xs text-muted-foreground flex gap-2">
                      <span className="text-emerald-500">•</span>{i}
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </TabsContent>

          <TabsContent value="impostos" className="space-y-4 mt-0">
            <AbcTaxTab totals={tax.totals} byUf={tax.byUf} byMes={tax.byMes} />
          </TabsContent>

          <TabsContent value="estoque" className="space-y-4 mt-0">
            <AbcStockTab
              scopedCompanyIds={scopedCompanyIds}
              companyNameMap={companyNameMap}
              enabled={isOpen && tab === "estoque"}
            />
          </TabsContent>

          <TabsContent value="margem" className="space-y-4 mt-0">
            <div className="rounded-xl border bg-card p-6">
              <div className="flex items-center justify-between mb-6">
                <div>
                  <h3 className="text-lg font-bold">Análise de Margem Real (Aproximada)</h3>
                  <p className="text-sm text-muted-foreground">
                    Cálculo considerando impostos de saída sobre a venda e créditos de impostos da entrada.
                  </p>
                </div>
                <Badge variant="outline" className="gap-1">
                  <Lightbulb className="h-3 w-3 text-amber-500" />
                  Dica: Verifique os NCMs e as notas de compra para maior precisão.
                </Badge>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-4 gap-4 mb-6">
                {[
                  { label: "Faturamento Bruto", value: fmtBRL(totals.valor), icon: DollarSign, color: "text-blue-500" },
                  { label: "Custo de Aquisição (Médio)", value: fmtBRL(sorted.reduce((acc, r) => acc + (r.custoMedio * r.qtd), 0)), icon: Package, color: "text-amber-500" },
                  { label: "Impostos de Saída (Est.)", value: fmtBRL(sorted.reduce((acc, r) => acc + (r.valorTotal * 0.18), 0)), icon: Receipt, color: "text-red-500" },
                  { label: "Margem Líquida Est.", value: fmtBRL(sorted.reduce((acc, r) => acc + (r.valorTotal * 0.72 - r.custoMedio * r.qtd), 0)), icon: TrendingUp, color: "text-emerald-500" },
                ].map((k) => (
                  <div key={k.label} className="rounded-lg border p-4 bg-muted/30">
                    <div className="flex items-center justify-between mb-2">
                      <span className="text-[11px] uppercase font-semibold text-muted-foreground">{k.label}</span>
                      <k.icon className={`h-4 w-4 ${k.color}`} />
                    </div>
                    <p className="text-lg font-bold">{k.value}</p>
                  </div>
                ))}
              </div>

              <div className="rounded-lg border overflow-hidden">
                <Table>
                  <TableHeader className="bg-muted/50">
                    <TableRow>
                      <TableHead className="text-xs">Produto</TableHead>
                      <TableHead className="text-xs text-right">Preço Venda</TableHead>
                      <TableHead className="text-xs text-right">Custo Compra</TableHead>
                      <TableHead className="text-xs text-right">Crédito Ent. (Est.)</TableHead>
                      <TableHead className="text-xs text-right">Débito Saída (Est.)</TableHead>
                      <TableHead className="text-xs text-right">Lucro Un.</TableHead>
                      <TableHead className="text-xs text-right">Margem %</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {sorted.slice(0, 50).map((r) => {
                      const precoVenda = r.precoMedio;
                      const custoCompra = r.custoMedio;
                      const impSaida = precoVenda * 0.18; // Est. 18%
                      const credEntrada = custoCompra * 0.0925; // Est. PIS/COFINS 9.25%
                      const lucroUn = precoVenda - impSaida - (custoCompra - credEntrada);
                      const margemLiq = precoVenda > 0 ? (lucroUn / precoVenda) * 100 : 0;

                      return (
                        <TableRow key={r.key}>
                          <TableCell className="text-xs font-medium max-w-[200px] truncate">
                            {r.descricao}
                          </TableCell>
                          <TableCell className="text-xs text-right font-mono">{fmtBRL(precoVenda)}</TableCell>
                          <TableCell className="text-xs text-right font-mono">{fmtBRL(custoCompra)}</TableCell>
                          <TableCell className="text-xs text-right font-mono text-emerald-600">+{fmtBRL(credEntrada)}</TableCell>
                          <TableCell className="text-xs text-right font-mono text-red-600">-{fmtBRL(impSaida)}</TableCell>
                          <TableCell className="text-xs text-right font-mono font-bold">{fmtBRL(lucroUn)}</TableCell>
                          <TableCell className="text-xs text-right">
                            <Badge variant={margemLiq > 20 ? "default" : margemLiq > 10 ? "secondary" : "destructive"} className="text-[10px]">
                              {fmtPct(margemLiq)}
                            </Badge>
                          </TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              </div>
            </div>
          </TabsContent>
        </Tabs>

        {/* Gráficos renderizados fora da tela apenas para exportação em PDF */}
        <div aria-hidden className="absolute -left-[10000px] top-0 pointer-events-none" style={{ width: 900 }}>
          <div ref={geoMapRef} style={{ width: 900, height: 480 }}>
            <ResponsiveContainer width="100%" height="100%">
              <ScatterChart margin={{ top: 20, right: 20, bottom: 20, left: 20 }}>
                <CartesianGrid strokeDasharray="3 3" stroke={GRID_STROKE} opacity={0.4} />
                <XAxis type="number" dataKey="x" domain={[-75, -33]} name="Longitude" tick={AXIS_TICK} stroke={AXIS_LINE} fontSize={10} />
                <YAxis type="number" dataKey="y" domain={[-34, 6]} name="Latitude" tick={AXIS_TICK} stroke={AXIS_LINE} fontSize={10} />
                <ZAxis type="number" dataKey="z" range={[80, 1600]} />
                <Scatter data={geoScatter} name="Estados">
                  {geoScatter.map((d, i) => (
                    <Cell key={i} fill={CLASS_COLORS[d.classe]} fillOpacity={0.75} />
                  ))}
                  <LabelList dataKey="uf" position="top" fontSize={10} fill="hsl(var(--foreground))" />
                </Scatter>
              </ScatterChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>
    </>
  );

  return (
    <>
      <Dialog open={reportExportOpen} onOpenChange={setReportExportOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Configurar Exportação de Relatório</DialogTitle>
            <DialogDescription>
              Selecione quais seções e colunas devem aparecer no relatório final.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-4">
            <div className="space-y-2">
              <h4 className="text-sm font-medium">Seções do Relatório</h4>
              <div className="grid grid-cols-2 gap-2">
                {[
                  { id: 'kpis', label: 'Indicadores (KPIs)' },
                  { id: 'charts', label: 'Gráficos' },
                  { id: 'summary', label: 'Resumo por Classe' },
                  { id: 'table', label: 'Tabela Detalhada' },
                  { id: 'marginAnalysis', label: 'Análise de Margem' }
                ].map((s) => (
                  <label key={s.id} className="flex items-center gap-2 text-xs cursor-pointer p-2 rounded hover:bg-muted">
                    <Checkbox 
                      checked={(reportConfig as any)[s.id]} 
                      onCheckedChange={(v) => setReportConfig(prev => ({ ...prev, [s.id]: !!v }))} 
                    />
                    {s.label}
                  </label>
                ))}
              </div>
            </div>
            
            <div className="flex gap-2 pt-4">
              <Button className="flex-1 gap-2" onClick={() => { exportPdf(); setReportExportOpen(false); }}>
                <FileText className="h-4 w-4" /> Exportar PDF
              </Button>
              <Button variant="outline" className="flex-1 gap-2" onClick={() => { exportXlsx(); setReportExportOpen(false); }}>
                <FileSpreadsheet className="h-4 w-4" /> Exportar Excel
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {embedded ? (
        <div className="flex flex-col h-full w-full bg-background text-foreground overflow-hidden">
          {body}
        </div>
      ) : (
        <Dialog open={open} onOpenChange={onOpenChange}>
          <DialogContent className="w-[98vw] max-w-[1800px] h-[95vh] max-h-[95vh] p-0 gap-0 bg-background flex flex-col overflow-hidden">
            {body}
          </DialogContent>
        </Dialog>
      )}

      <AbcDrillDown
        row={drill}
        onClose={() => setDrill(null)}
        payload={data}
      />
    </>
  );
}


function AbcDrillDown({ row, onClose, payload }: { row: AbcRow | null; onClose: () => void; payload: any }) {
  const detail = useMemo(() => {
    if (!row || !payload) return null;
    const expMap: Record<string, any> = {};
    payload.expeditions.forEach((e: any) => { expMap[e.id] = e; });
    const itemKey = (it: any) =>
      it.product_id || (it.sku ? `c:${it.sku}` : `n:${it.product_name}`);
    const items = payload.items.filter((it: any) => itemKey(it) === row.key);
    const notas = items.map((it: any) => {
      const exp = expMap[it.expedition_id];
      const qty = Number(it.quantity) || 0;
      const preco = Number(it.valor_unitario) || 0;
      return {
        id: it.id,
        nota: exp?.numero_nota || "—",
        chave: exp?.chave_acesso || exp?.nfe_details?.chave_acesso || "",
        empresa: exp?.company_id || "",
        cliente: extractClient(exp),
        cfop: it.cfop || "",
        data: exp ? expDate(exp) : new Date(),
        qtd: qty,
        preco,
        valor: qty * preco,
      };
    }).sort((a: any, b: any) => b.data.getTime() - a.data.getTime());


    const mensal: Record<string, { mes: string; valor: number; qtd: number }> = {};
    notas.forEach((n: any) => {
      const k = safeFormat(n.data, "yyyy-MM", "sem-data");
      (mensal[k] ||= { mes: k, valor: 0, qtd: 0 });
      mensal[k].valor += n.valor;
      mensal[k].qtd += n.qtd;
    });
    return {
      notas,
      mensal: Object.values(mensal).sort((a, b) => a.mes.localeCompare(b.mes)),
      primeira: notas.length ? notas[notas.length - 1].data : null,
      ultima: notas.length ? notas[0].data : null,
    };
  }, [row, payload]);

  return (
    <Dialog open={!!row} onOpenChange={(v) => !v && onClose()}>
      <DialogContent className="w-[96vw] max-w-5xl max-h-[92vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{row?.descricao}</DialogTitle>
          <DialogDescription>
            Classe {row?.classe} • {fmtNum(row?.qtd || 0, 0)} un • {fmtBRL(row?.valorTotal || 0)} • preço médio {fmtBRL(row?.precoMedio || 0)}
          </DialogDescription>
        </DialogHeader>

        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
          {[
            ["Notas", String(row?.notas ?? 0)],
            ["Clientes", String(row?.clientes ?? 0)],
            ["Primeira venda", safeFormat(detail?.primeira, "dd/MM/yyyy")],
            ["Última venda", safeFormat(detail?.ultima, "dd/MM/yyyy")],
          ].map(([t, v]) => (
            <div key={t} className="rounded-lg border bg-card p-3">
              <p className="text-[11px] uppercase text-muted-foreground">{t}</p>
              <p className="text-sm font-semibold">{v}</p>
            </div>
          ))}
        </div>

        <div className="rounded-xl border bg-card p-4">
          <p className="text-sm font-semibold mb-3">Evolução mensal</p>
          <ResponsiveContainer width="100%" height={220}>
            <AreaChart data={detail?.mensal || []}>
              <CartesianGrid strokeDasharray="3 3" stroke={GRID_STROKE} opacity={0.4} />
              <XAxis dataKey="mes" fontSize={11} tick={AXIS_TICK} stroke={AXIS_LINE} />
              <YAxis tickFormatter={(v) => fmtNum(v, 0)} fontSize={11} tick={AXIS_TICK} stroke={AXIS_LINE} />
              <Tooltip {...TOOLTIP_PROPS} formatter={(v: any) => fmtBRL(Number(v))} />
              <Area type="monotone" dataKey="valor" stroke="#10b981" fill="#10b98133" />
            </AreaChart>
          </ResponsiveContainer>
        </div>

        <div className="rounded-xl border bg-card overflow-x-auto">
          <div className="p-3 border-b">
            <p className="text-sm font-semibold">Notas fiscais em que este produto foi vendido ({detail?.notas.length || 0})</p>
            <p className="text-[11px] text-muted-foreground">Preço unitário praticado em cada nota.</p>
          </div>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Nota</TableHead><TableHead>Chave / CFOP</TableHead><TableHead>Cliente</TableHead>
                <TableHead>Data</TableHead><TableHead>Qtd</TableHead>
                <TableHead>Preço unitário</TableHead><TableHead>Total</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {(detail?.notas || []).map((n: any) => (
                <TableRow key={n.id}>
                  <TableCell className="text-xs font-medium">{n.nota}</TableCell>
                  <TableCell className="text-[10px] text-muted-foreground max-w-[180px] truncate" title={n.chave}>
                    {n.chave || "—"}{n.cfop ? ` • CFOP ${n.cfop}` : ""}
                  </TableCell>
                  <TableCell className="text-xs">{n.cliente}</TableCell>
                  <TableCell className="text-xs">{safeFormat(n.data, "dd/MM/yyyy HH:mm")}</TableCell>
                  <TableCell className="text-xs">{fmtNum(n.qtd, 0)}</TableCell>
                  <TableCell className="text-xs font-medium">{fmtBRL(n.preco)}</TableCell>
                  <TableCell className="text-xs">{fmtBRL(n.valor)}</TableCell>
                </TableRow>
              ))}
              {(detail?.notas || []).length === 0 && (
                <TableRow>
                  <TableCell colSpan={7} className="text-center text-xs text-muted-foreground py-6">
                    Nenhuma nota encontrada para este produto no período.
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </div>

      </DialogContent>
    </Dialog>
  );
}
