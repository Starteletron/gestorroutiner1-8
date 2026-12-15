import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from "@/components/ui/table";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import {
  ComposedChart, Bar, Line, XAxis, YAxis, Tooltip, CartesianGrid,
  ResponsiveContainer, ReferenceArea, ReferenceLine, PieChart, Pie, Cell, Legend,
} from "recharts";
import { Boxes, Loader2, FileSpreadsheet, AlertTriangle, DollarSign, Package, Layers } from "lucide-react";
import { AXIS_TICK, AXIS_LINE, GRID_STROKE, TOOLTIP_PROPS, LEGEND_STYLE } from "@/lib/chart-theme";
import * as XLSX from "xlsx";
import { toast } from "sonner";

const fmtBRL = (v: number) =>
  (v || 0).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const fmtNum = (v: number, d = 2) =>
  (v || 0).toLocaleString("pt-BR", { minimumFractionDigits: d, maximumFractionDigits: d });
const fmtPct = (v: number) => `${(v || 0).toFixed(2)}%`;

const CLASS_COLORS: Record<string, string> = { A: "#10b981", B: "#f59e0b", C: "#ef4444" };

interface Props {
  scopedCompanyIds: string[];
  companyNameMap: Record<string, string>;
  enabled?: boolean;
}

interface StockRow {
  id: string;
  name: string;
  sku: string;
  unit: string;
  companyId: string;
  categoria: string;
  qtd: number;
  minStock: number;
  custoUnit: number;
  preco: number;
  custoTotal: number;
  valorVenda: number;
  part: number;
  acc: number;
  classe: "A" | "B" | "C";
}

async function fetchAll(table: string, columns: string, companyIds: string[]) {
  const out: any[] = [];
  const size = 1000;
  for (let from = 0; ; from += size) {
    const { data, error } = await supabase
      .from(table as any)
      .select(columns)
      .in("company_id", companyIds)
      .range(from, from + size - 1);
    if (error) throw error;
    const rows = (data ?? []) as any[];
    out.push(...rows);
    if (rows.length < size) break;
  }
  return out;
}

export default function AbcStockTab({ scopedCompanyIds, companyNameMap, enabled = true }: Props) {
  const [companyFilter, setCompanyFilter] = useState("all");
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [search, setSearch] = useState("");
  const [classFilter, setClassFilter] = useState("all");
  const [limA, setLimA] = useState(80);
  const [limB, setLimB] = useState(95);

  const { data, isLoading } = useQuery({
    queryKey: ["abc-stock", scopedCompanyIds],
    enabled: enabled && scopedCompanyIds.length > 0,
    staleTime: 60_000,
    queryFn: async () => {
      const [products, categories] = await Promise.all([
        fetchAll(
          "products",
          "id, name, sku, unit, stock_quantity, min_stock, cost, price, category_id, company_id, active, is_service",
          scopedCompanyIds,
        ),
        fetchAll("product_categories", "id, name, company_id", scopedCompanyIds),
      ]);
      return { products, categories };
    },
  });

  const catMap = useMemo(() => {
    const m: Record<string, string> = {};
    (data?.categories || []).forEach((c: any) => { m[c.id] = c.name; });
    return m;
  }, [data]);

  const analysis = useMemo(() => {
    const prods = (data?.products || []).filter((p: any) => {
      if (p.is_service) return false;
      if (companyFilter !== "all" && p.company_id !== companyFilter) return false;
      const cat = p.category_id ? catMap[p.category_id] || "Sem categoria" : "Sem categoria";
      if (categoryFilter !== "all" && cat !== categoryFilter) return false;
      return true;
    });

    const base = prods.map((p: any) => {
      const qtd = Number(p.stock_quantity) || 0;
      const custoUnit = Number(p.cost) || 0;
      const preco = Number(p.price) || 0;
      return {
        id: p.id,
        name: p.name || "Sem nome",
        sku: p.sku || "—",
        unit: p.unit || "un",
        companyId: p.company_id,
        categoria: p.category_id ? catMap[p.category_id] || "Sem categoria" : "Sem categoria",
        qtd,
        minStock: Number(p.min_stock) || 0,
        custoUnit,
        preco,
        custoTotal: qtd * custoUnit,
        valorVenda: qtd * preco,
        active: p.active !== false,
      };
    });

    const positivos = base.filter((r) => r.custoTotal > 0).sort((a, b) => b.custoTotal - a.custoTotal);
    const total = positivos.reduce((s, r) => s + r.custoTotal, 0) || 1;
    let acc = 0;
    const rows: StockRow[] = positivos.map((r) => {
      const part = (r.custoTotal / total) * 100;
      acc += part;
      const classe: "A" | "B" | "C" = acc <= limA ? "A" : acc <= limB ? "B" : "C";
      return { ...r, part, acc, classe };
    });

    const semCusto = base.filter((r) => r.qtd > 0 && r.custoUnit <= 0);
    const zerados = base.filter((r) => r.qtd === 0);
    const negativos = base.filter((r) => r.qtd < 0);
    const abaixoMin = base.filter((r) => r.minStock > 0 && r.qtd <= r.minStock);
    const valorTotal = base.reduce((s, r) => s + r.custoTotal, 0);
    const valorVenda = base.reduce((s, r) => s + Math.max(r.valorVenda, 0), 0);
    const totalUnidades = base.reduce((s, r) => s + r.qtd, 0);

    const byClass = (["A", "B", "C"] as const).map((c) => {
      const list = rows.filter((r) => r.classe === c);
      return {
        classe: c,
        itens: list.length,
        valor: list.reduce((s, r) => s + r.custoTotal, 0),
        qtd: list.reduce((s, r) => s + r.qtd, 0),
      };
    });

    const catAgg: Record<string, { categoria: string; valor: number; itens: number; qtd: number }> = {};
    base.forEach((r) => {
      const a = (catAgg[r.categoria] ||= { categoria: r.categoria, valor: 0, itens: 0, qtd: 0 });
      a.valor += r.custoTotal; a.itens += 1; a.qtd += r.qtd;
    });
    const byCategory = Object.values(catAgg).sort((a, b) => b.valor - a.valor);

    const compAgg: Record<string, { nome: string; valor: number; itens: number; qtd: number }> = {};
    base.forEach((r) => {
      const a = (compAgg[r.companyId] ||= {
        nome: companyNameMap[r.companyId] || "Empresa", valor: 0, itens: 0, qtd: 0,
      });
      a.valor += r.custoTotal; a.itens += 1; a.qtd += r.qtd;
    });
    const byCompany = Object.values(compAgg).sort((a, b) => b.valor - a.valor);

    return {
      rows, base, total: valorTotal, valorVenda, totalUnidades,
      semCusto, zerados, negativos, abaixoMin, byClass, byCategory, byCompany,
    };
  }, [data, catMap, companyFilter, categoryFilter, limA, limB, companyNameMap]);

  const categorias = useMemo(() => {
    const s = new Set<string>();
    (data?.products || []).forEach((p: any) => {
      if (p.is_service) return;
      s.add(p.category_id ? catMap[p.category_id] || "Sem categoria" : "Sem categoria");
    });
    return Array.from(s).sort();
  }, [data, catMap]);

  const filteredRows = useMemo(() => {
    const q = search.trim().toLowerCase();
    return analysis.rows.filter((r) => {
      if (classFilter !== "all" && r.classe !== classFilter) return false;
      if (!q) return true;
      return r.name.toLowerCase().includes(q) || r.sku.toLowerCase().includes(q);
    });
  }, [analysis.rows, search, classFilter]);

  const chartData = useMemo(
    () => analysis.rows.slice(0, 30).map((r) => ({
      name: r.sku !== "—" ? r.sku : r.name.slice(0, 14),
      valor: r.custoTotal,
      acc: Number(r.acc.toFixed(2)),
      classe: r.classe,
    })),
    [analysis.rows],
  );

  const exportXlsx = () => {
    try {
      const ws = XLSX.utils.json_to_sheet(
        analysis.rows.map((r) => ({
          Item: r.name,
          SKU: r.sku,
          Categoria: r.categoria,
          Origem: companyNameMap[r.companyId] || "",
          Unidade: r.unit,
          "Qtd em estoque": r.qtd,
          "Custo unitário": r.custoUnit,
          "Custo total": r.custoTotal,
          "% individual": Number(r.part.toFixed(4)),
          "% acumulado": Number(r.acc.toFixed(4)),
          Classe: r.classe,
        })),
      );
      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, ws, "Curva ABC Estoque");
      XLSX.writeFile(wb, `curva-abc-estoque-${new Date().toISOString().slice(0, 10)}.xlsx`);
    } catch {
      toast.error("Falha ao exportar planilha");
    }
  };

  if (isLoading) {
    return (
      <div className="flex items-center justify-center py-16 text-muted-foreground gap-2">
        <Loader2 className="h-5 w-5 animate-spin" /> Carregando estoque...
      </div>
    );
  }

  const kpis = [
    { label: "Valor total em estoque", value: fmtBRL(analysis.total), icon: DollarSign, color: "text-emerald-600 dark:text-emerald-400" },
    { label: "Valor potencial de venda", value: fmtBRL(analysis.valorVenda), icon: DollarSign, color: "text-blue-600 dark:text-blue-400" },
    { label: "Margem potencial", value: fmtBRL(analysis.valorVenda - analysis.total), icon: DollarSign, color: "text-indigo-600 dark:text-indigo-400" },
    { label: "Itens cadastrados", value: String(analysis.base.length), icon: Package, color: "text-slate-600 dark:text-slate-300" },
    { label: "Unidades em estoque", value: fmtNum(analysis.totalUnidades, 0), icon: Boxes, color: "text-cyan-600 dark:text-cyan-400" },
    { label: "Itens sem custo cadastrado", value: String(analysis.semCusto.length), icon: AlertTriangle, color: "text-amber-600 dark:text-amber-400" },
  ];

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-6 gap-3">
        {kpis.map((k) => (
          <div key={k.label} className="rounded-xl border bg-card p-4">
            <div className="flex items-center justify-between">
              <p className="text-[11px] uppercase tracking-wide text-muted-foreground">{k.label}</p>
              <k.icon className={`h-4 w-4 ${k.color}`} />
            </div>
            <p className="text-lg font-bold mt-1">{k.value}</p>
          </div>
        ))}
      </div>

      <div className="rounded-xl border bg-card p-4 grid grid-cols-1 md:grid-cols-3 xl:grid-cols-6 gap-3">
        <div>
          <Label className="text-xs">Origem (Estoque)</Label>
          <Select value={companyFilter} onValueChange={setCompanyFilter}>
            <SelectTrigger><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Todas</SelectItem>
              {scopedCompanyIds.map((id) => (
                <SelectItem key={id} value={id}>{companyNameMap[id] || id}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div>
          <Label className="text-xs">Categoria</Label>
          <Select value={categoryFilter} onValueChange={setCategoryFilter}>
            <SelectTrigger><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Todas</SelectItem>
              {categorias.map((c) => <SelectItem key={c} value={c}>{c}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>
        <div>
          <Label className="text-xs">Classe</Label>
          <Select value={classFilter} onValueChange={setClassFilter}>
            <SelectTrigger><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Todas</SelectItem>
              <SelectItem value="A">Classe A</SelectItem>
              <SelectItem value="B">Classe B</SelectItem>
              <SelectItem value="C">Classe C</SelectItem>
            </SelectContent>
          </Select>
        </div>
        <div>
          <Label className="text-xs">Limite classe A (%)</Label>
          <Input type="number" value={limA} onChange={(e) => setLimA(Number(e.target.value) || 80)} />
        </div>
        <div>
          <Label className="text-xs">Limite classe B (%)</Label>
          <Input type="number" value={limB} onChange={(e) => setLimB(Number(e.target.value) || 95)} />
        </div>
        <div>
          <Label className="text-xs">Buscar item / SKU</Label>
          <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Nome ou SKU" />
        </div>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-3 gap-4">
        <div className="rounded-xl border bg-card p-4 xl:col-span-2">
          <p className="text-sm font-semibold mb-3">Curva ABC do estoque — top 30 itens por custo total</p>
          <div style={{ height: 340 }}>
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={chartData} margin={{ top: 10, right: 20, bottom: 40, left: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke={GRID_STROKE} opacity={0.4} />
                <XAxis dataKey="name" fontSize={10} angle={-35} textAnchor="end" interval={0} height={60} tick={AXIS_TICK} stroke={AXIS_LINE} />
                <YAxis yAxisId="l" tickFormatter={(v) => fmtNum(v, 0)} fontSize={10} tick={AXIS_TICK} stroke={AXIS_LINE} />
                <YAxis yAxisId="r" orientation="right" domain={[0, 100]} tickFormatter={(v) => `${v}%`} fontSize={10} tick={AXIS_TICK} stroke={AXIS_LINE} />
                <Tooltip {...TOOLTIP_PROPS} formatter={(v: any, n: any) => (n === "acc" ? `${fmtNum(Number(v))}%` : fmtBRL(Number(v)))} />
                <ReferenceArea yAxisId="r" y1={0} y2={limA} fill="#10b981" fillOpacity={0.06} />
                <ReferenceArea yAxisId="r" y1={limA} y2={limB} fill="#f59e0b" fillOpacity={0.06} />
                <ReferenceArea yAxisId="r" y1={limB} y2={100} fill="#ef4444" fillOpacity={0.06} />
                <ReferenceLine yAxisId="r" y={limA} stroke="#10b981" strokeDasharray="4 4" />
                <ReferenceLine yAxisId="r" y={limB} stroke="#f59e0b" strokeDasharray="4 4" />
                <Bar yAxisId="l" dataKey="valor" name="Custo total" radius={[4, 4, 0, 0]}>
                  {chartData.map((d, i) => <Cell key={i} fill={CLASS_COLORS[d.classe]} />)}
                </Bar>
                <Line yAxisId="r" type="monotone" dataKey="acc" name="acc" stroke="#6366f1" dot={false} strokeWidth={2} />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="rounded-xl border bg-card p-4">
          <p className="text-sm font-semibold mb-3">Distribuição do valor por classe</p>
          <div style={{ height: 220 }}>
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie data={analysis.byClass} dataKey="valor" nameKey="classe" outerRadius={80} label={(e: any) => `${e.classe}`} labelLine={false} stroke="hsl(var(--card))">
                  {analysis.byClass.map((c) => <Cell key={c.classe} fill={CLASS_COLORS[c.classe]} />)}
                </Pie>
                <Legend wrapperStyle={LEGEND_STYLE} />
                <Tooltip {...TOOLTIP_PROPS} formatter={(v: any) => fmtBRL(Number(v))} />
              </PieChart>
            </ResponsiveContainer>
          </div>
          <div className="space-y-1 mt-2">
            {analysis.byClass.map((c) => (
              <div key={c.classe} className="flex items-center justify-between text-xs">
                <span className="flex items-center gap-2">
                  <span className="h-2 w-2 rounded-full" style={{ background: CLASS_COLORS[c.classe] }} />
                  Classe {c.classe} — {c.itens} itens
                </span>
                <span className="font-medium">{fmtBRL(c.valor)} ({fmtPct(analysis.total ? (c.valor / analysis.total) * 100 : 0)})</span>
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        {[
          ["Itens com estoque zerado", String(analysis.zerados.length)],
          ["Itens com estoque negativo", String(analysis.negativos.length)],
          ["Itens no/abaixo do mínimo", String(analysis.abaixoMin.length)],
          ["Custo médio por unidade", fmtBRL(analysis.totalUnidades ? analysis.total / analysis.totalUnidades : 0)],
        ].map(([t, v]) => (
          <div key={t} className="rounded-xl border bg-card p-4">
            <p className="text-[11px] uppercase tracking-wide text-muted-foreground">{t}</p>
            <p className="text-sm font-semibold mt-1">{v}</p>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
        <div className="rounded-xl border bg-card">
          <div className="p-4 flex items-center gap-2">
            <Layers className="h-4 w-4 text-muted-foreground" />
            <p className="text-sm font-semibold">Valor do estoque por categoria</p>
          </div>
          <div className="max-h-[300px] overflow-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Categoria</TableHead>
                  <TableHead className="text-right">Itens</TableHead>
                  <TableHead className="text-right">Unidades</TableHead>
                  <TableHead className="text-right">Valor</TableHead>
                  <TableHead className="text-right">%</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {analysis.byCategory.map((c) => (
                  <TableRow key={c.categoria}>
                    <TableCell className="text-xs">{c.categoria}</TableCell>
                    <TableCell className="text-right text-xs">{c.itens}</TableCell>
                    <TableCell className="text-right text-xs">{fmtNum(c.qtd, 0)}</TableCell>
                    <TableCell className="text-right text-xs">{fmtBRL(c.valor)}</TableCell>
                    <TableCell className="text-right text-xs">{fmtPct(analysis.total ? (c.valor / analysis.total) * 100 : 0)}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </div>

        <div className="rounded-xl border bg-card">
          <div className="p-4 flex items-center gap-2">
            <Boxes className="h-4 w-4 text-muted-foreground" />
            <p className="text-sm font-semibold">Valor do estoque por origem</p>
          </div>
          <div className="max-h-[300px] overflow-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Origem</TableHead>
                  <TableHead className="text-right">Itens</TableHead>
                  <TableHead className="text-right">Unidades</TableHead>
                  <TableHead className="text-right">Valor</TableHead>
                  <TableHead className="text-right">%</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {analysis.byCompany.map((c) => (
                  <TableRow key={c.nome}>
                    <TableCell className="text-xs">{c.nome}</TableCell>
                    <TableCell className="text-right text-xs">{c.itens}</TableCell>
                    <TableCell className="text-right text-xs">{fmtNum(c.qtd, 0)}</TableCell>
                    <TableCell className="text-right text-xs">{fmtBRL(c.valor)}</TableCell>
                    <TableCell className="text-right text-xs">{fmtPct(analysis.total ? (c.valor / analysis.total) * 100 : 0)}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </div>
      </div>

      <div className="rounded-xl border bg-card">
        <div className="p-4 flex items-center justify-between gap-2">
          <p className="text-sm font-semibold">
            Classificação ABC do estoque ({filteredRows.length} itens)
          </p>
          <Button size="sm" variant="outline" onClick={exportXlsx} className="gap-2">
            <FileSpreadsheet className="h-4 w-4" /> Exportar Excel
          </Button>
        </div>
        <div className="max-h-[520px] overflow-auto">
          <Table>
            <TableHeader className="sticky top-0 bg-card z-10">
              <TableRow>
                <TableHead className="w-10">#</TableHead>
                <TableHead>Item</TableHead>
                <TableHead>SKU</TableHead>
                <TableHead>Categoria</TableHead>
                <TableHead className="text-right">Estoque</TableHead>
                <TableHead className="text-right">Custo unit.</TableHead>
                <TableHead className="text-right">Custo total</TableHead>
                <TableHead className="text-right">% ind.</TableHead>
                <TableHead className="text-right">% acum.</TableHead>
                <TableHead className="text-center">Classe</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filteredRows.map((r, i) => (
                <TableRow key={r.id}>
                  <TableCell className="text-xs text-muted-foreground">{i + 1}</TableCell>
                  <TableCell className="text-xs font-medium max-w-[280px] truncate" title={r.name}>{r.name}</TableCell>
                  <TableCell className="text-xs">{r.sku}</TableCell>
                  <TableCell className="text-xs">{r.categoria}</TableCell>
                  <TableCell className="text-right text-xs">{fmtNum(r.qtd, 0)} {r.unit}</TableCell>
                  <TableCell className="text-right text-xs">{fmtBRL(r.custoUnit)}</TableCell>
                  <TableCell className="text-right text-xs font-semibold">{fmtBRL(r.custoTotal)}</TableCell>
                  <TableCell className="text-right text-xs">{fmtPct(r.part)}</TableCell>
                  <TableCell className="text-right text-xs">{fmtPct(r.acc)}</TableCell>
                  <TableCell className="text-center">
                    <Badge
                      variant="outline"
                      style={{ borderColor: CLASS_COLORS[r.classe], color: CLASS_COLORS[r.classe] }}
                    >
                      {r.classe}
                    </Badge>
                  </TableCell>
                </TableRow>
              ))}
              {filteredRows.length === 0 && (
                <TableRow>
                  <TableCell colSpan={10} className="text-center text-xs text-muted-foreground py-8">
                    Nenhum item com valor de estoque encontrado.
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </div>
      </div>

      {analysis.semCusto.length > 0 && (
        <div className="rounded-xl border bg-card p-4">
          <p className="text-sm font-semibold flex items-center gap-2 mb-2">
            <AlertTriangle className="h-4 w-4 text-amber-500" />
            Itens com estoque mas sem custo cadastrado ({analysis.semCusto.length})
          </p>
          <p className="text-xs text-muted-foreground mb-2">
            Estes itens não entram na curva ABC porque o custo unitário está zerado — cadastre o custo para uma valorização correta do estoque.
          </p>
          <div className="flex flex-wrap gap-1">
            {analysis.semCusto.slice(0, 60).map((r) => (
              <Badge key={r.id} variant="secondary" className="text-[10px]">
                {r.sku !== "—" ? `${r.sku} · ` : ""}{r.name}
              </Badge>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
