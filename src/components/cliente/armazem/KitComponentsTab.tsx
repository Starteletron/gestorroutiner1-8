import { Fragment, useMemo, useState } from "react";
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
  Boxes, Loader2, FileSpreadsheet, Package, Layers, ChevronRight, ChevronDown, Puzzle,
} from "lucide-react";
import * as XLSX from "xlsx";
import { toast } from "sonner";

const fmtBRL = (v: number) =>
  (v || 0).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const fmtNum = (v: number, d = 0) =>
  (v || 0).toLocaleString("pt-BR", { minimumFractionDigits: d, maximumFractionDigits: d });

interface Props {
  scopedCompanyIds: string[];
  companyNameMap: Record<string, string>;
  enabled?: boolean;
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

async function fetchKitItems(kitIds: string[]) {
  const out: any[] = [];
  const chunk = 200;
  for (let i = 0; i < kitIds.length; i += chunk) {
    const { data, error } = await supabase
      .from("product_kit_items")
      .select("kit_id, product_id, quantity, component_name, component_sku, component_unit")
      .in("kit_id", kitIds.slice(i, i + chunk));
    if (error) throw error;
    out.push(...(data || []));
  }
  return out;
}

interface CompLine {
  key: string;
  nome: string;
  sku: string;
  unit: string;
  qtdPorKit: number;
  qtdTotal: number;
}

interface KitRow {
  kitId: string;
  productId: string | null;
  nome: string;
  sku: string;
  companyId: string;
  qtdKits: number;
  custoUnit: number;
  componentes: CompLine[];
}

interface ConsolidatedRow {
  key: string;
  nome: string;
  sku: string;
  unit: string;
  emKits: number;
  avulso: number;
  total: number;
  custoUnit: number;
  valorTotal: number;
  vinculado: boolean;
  kits: string[];
}

export default function KitComponentsTab({ scopedCompanyIds, companyNameMap, enabled = true }: Props) {
  const [companyFilter, setCompanyFilter] = useState("all");
  const [search, setSearch] = useState("");
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});

  const { data, isLoading } = useQuery({
    queryKey: ["kit-components-report", scopedCompanyIds],
    enabled: enabled && scopedCompanyIds.length > 0,
    staleTime: 60_000,
    queryFn: async () => {
      const [products, kits] = await Promise.all([
        fetchAll(
          "products",
          "id, name, sku, unit, stock_quantity, cost, company_id, is_service",
          scopedCompanyIds,
        ),
        fetchAll("product_kits", "id, name, sku, company_id, active", scopedCompanyIds),
      ]);
      const items = kits.length ? await fetchKitItems(kits.map((k: any) => k.id)) : [];
      return { products, kits, items };
    },
  });

  const analysis = useMemo(() => {
    const products = (data?.products || []).filter((p: any) => !p.is_service);
    const prodById: Record<string, any> = {};
    const prodBySku: Record<string, any> = {};
    products.forEach((p: any) => {
      prodById[p.id] = p;
      if (p.sku) prodBySku[`${p.company_id}|${String(p.sku).trim().toUpperCase()}`] = p;
    });

    const itemsByKit: Record<string, any[]> = {};
    (data?.items || []).forEach((it: any) => {
      (itemsByKit[it.kit_id] ||= []).push(it);
    });

    const kits: KitRow[] = (data?.kits || [])
      .filter((k: any) => companyFilter === "all" || k.company_id === companyFilter)
      .map((k: any) => {
        const prod = k.sku
          ? prodBySku[`${k.company_id}|${String(k.sku).trim().toUpperCase()}`]
          : undefined;
        const qtdKits = Math.max(Number(prod?.stock_quantity) || 0, 0);
        const componentes: CompLine[] = (itemsByKit[k.id] || []).map((it: any, idx: number) => {
          const cp = it.product_id ? prodById[it.product_id] : undefined;
          const qtdPorKit = Number(it.quantity) || 0;
          const nome = cp?.name || it.component_name || "Componente";
          const sku = cp?.sku || it.component_sku || "";
          return {
            key: it.product_id || `avulso|${(sku || nome).toUpperCase()}|${idx}`,
            nome,
            sku: sku || "—",
            unit: cp?.unit || it.component_unit || "un",
            qtdPorKit,
            qtdTotal: qtdPorKit * qtdKits,
          };
        });
        return {
          kitId: k.id,
          productId: prod?.id ?? null,
          nome: prod?.name || k.name || "Kit",
          sku: k.sku || "—",
          companyId: k.company_id,
          qtdKits,
          custoUnit: Number(prod?.cost) || 0,
          componentes,
        };
      })
      .filter((k) => k.componentes.length > 0)
      .sort((a, b) => b.qtdKits - a.qtdKits);

    // consolidação de componentes
    const agg: Record<string, ConsolidatedRow> = {};
    kits.forEach((k) => {
      k.componentes.forEach((c) => {
        const isLinked = !c.key.startsWith("avulso|");
        const aggKey = isLinked ? c.key : `avulso|${(c.sku !== "—" ? c.sku : c.nome).toUpperCase()}`;
        const prod = isLinked ? prodById[c.key] : undefined;
        const row = (agg[aggKey] ||= {
          key: aggKey,
          nome: c.nome,
          sku: c.sku,
          unit: c.unit,
          emKits: 0,
          avulso: isLinked ? Math.max(Number(prod?.stock_quantity) || 0, 0) : 0,
          total: 0,
          custoUnit: isLinked ? Number(prod?.cost) || 0 : 0,
          valorTotal: 0,
          vinculado: isLinked,
          kits: [],
        });
        row.emKits += c.qtdTotal;
        if (!row.kits.includes(k.nome)) row.kits.push(k.nome);
      });
    });
    const consolidated = Object.values(agg)
      .map((r) => {
        r.total = r.emKits + r.avulso;
        r.valorTotal = r.total * r.custoUnit;
        return r;
      })
      .sort((a, b) => b.total - a.total);

    const totalKits = kits.reduce((s, k) => s + k.qtdKits, 0);
    const totalEmKits = consolidated.reduce((s, r) => s + r.emKits, 0);
    const totalAvulso = consolidated.reduce((s, r) => s + r.avulso, 0);
    const valorComponentes = consolidated.reduce((s, r) => s + r.valorTotal, 0);

    return { kits, consolidated, totalKits, totalEmKits, totalAvulso, valorComponentes };
  }, [data, companyFilter]);

  const q = search.trim().toLowerCase();
  const kitsFiltered = useMemo(
    () =>
      analysis.kits.filter(
        (k) =>
          !q ||
          k.nome.toLowerCase().includes(q) ||
          k.sku.toLowerCase().includes(q) ||
          k.componentes.some((c) => c.nome.toLowerCase().includes(q) || c.sku.toLowerCase().includes(q)),
      ),
    [analysis.kits, q],
  );
  const consolidatedFiltered = useMemo(
    () =>
      analysis.consolidated.filter(
        (r) => !q || r.nome.toLowerCase().includes(q) || r.sku.toLowerCase().includes(q),
      ),
    [analysis.consolidated, q],
  );

  const exportXlsx = () => {
    try {
      const wb = XLSX.utils.book_new();
      const wsKits = XLSX.utils.json_to_sheet(
        analysis.kits.flatMap((k) =>
          k.componentes.map((c) => ({
            Kit: k.nome,
            "SKU do kit": k.sku,
            Empresa: companyNameMap[k.companyId] || "",
            "Qtde kits em estoque": k.qtdKits,
            Componente: c.nome,
            "SKU componente": c.sku,
            "Qtd por kit": c.qtdPorKit,
            "Qtd total nos kits": c.qtdTotal,
            Unidade: c.unit,
          })),
        ),
      );
      XLSX.utils.book_append_sheet(wb, wsKits, "Composicao dos kits");
      const wsComp = XLSX.utils.json_to_sheet(
        analysis.consolidated.map((r) => ({
          Componente: r.nome,
          SKU: r.sku,
          Unidade: r.unit,
          "Qtd em kits": r.emKits,
          "Qtd em estoque unitário": r.avulso,
          "Total disponível": r.total,
          "Custo unitário": r.custoUnit,
          "Valor total": r.valorTotal,
          "Kits que usam": r.kits.join(", "),
        })),
      );
      XLSX.utils.book_append_sheet(wb, wsComp, "Componentes consolidado");
      XLSX.writeFile(wb, `estoque-kits-componentes-${new Date().toISOString().slice(0, 10)}.xlsx`);
    } catch {
      toast.error("Falha ao exportar planilha");
    }
  };

  if (isLoading) {
    return (
      <div className="flex items-center justify-center py-16 text-muted-foreground gap-2">
        <Loader2 className="h-5 w-5 animate-spin" /> Carregando composição dos kits...
      </div>
    );
  }

  const kpis = [
    { label: "Kits com composição", value: String(analysis.kits.length), icon: Puzzle, color: "text-indigo-600 dark:text-indigo-400" },
    { label: "Unidades de kits em estoque", value: fmtNum(analysis.totalKits), icon: Boxes, color: "text-cyan-600 dark:text-cyan-400" },
    { label: "Componentes distintos", value: String(analysis.consolidated.length), icon: Layers, color: "text-slate-600 dark:text-slate-300" },
    { label: "Componentes dentro de kits", value: fmtNum(analysis.totalEmKits), icon: Package, color: "text-amber-600 dark:text-amber-400" },
    { label: "Componentes avulsos", value: fmtNum(analysis.totalAvulso), icon: Package, color: "text-emerald-600 dark:text-emerald-400" },
    { label: "Valor total dos componentes", value: fmtBRL(analysis.valorComponentes), icon: Boxes, color: "text-blue-600 dark:text-blue-400" },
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

      <div className="rounded-xl border bg-card p-4 grid grid-cols-1 md:grid-cols-3 gap-3">
        <div>
          <Label className="text-xs">Empresa</Label>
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
        <div className="md:col-span-2">
          <Label className="text-xs">Buscar kit ou componente</Label>
          <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Nome ou SKU" />
        </div>
      </div>

      <div className="rounded-xl border bg-card">
        <div className="p-4 flex items-center justify-between gap-2">
          <div>
            <p className="text-sm font-semibold flex items-center gap-2">
              <Puzzle className="h-4 w-4 text-muted-foreground" />
              Explosão dos kits em estoque ({kitsFiltered.length})
            </p>
            <p className="text-xs text-muted-foreground mt-1">
              Quantidade de cada componente já multiplicada pelo número de kits disponíveis.
            </p>
          </div>
          <Button size="sm" variant="outline" onClick={exportXlsx} className="gap-2">
            <FileSpreadsheet className="h-4 w-4" /> Exportar Excel
          </Button>
        </div>
        <div className="max-h-[480px] overflow-auto">
          <Table>
            <TableHeader className="sticky top-0 bg-card z-10">
              <TableRow>
                <TableHead className="w-8" />
                <TableHead>Kit</TableHead>
                <TableHead>SKU</TableHead>
                <TableHead>Empresa</TableHead>
                <TableHead className="text-right">Qtde kits</TableHead>
                <TableHead>Composição (total em estoque)</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {kitsFiltered.map((k) => {
                const open = !!expanded[k.kitId];
                return (
                  <Fragment key={k.kitId}>
                    <TableRow
                      className="cursor-pointer"
                      onClick={() => setExpanded((p) => ({ ...p, [k.kitId]: !p[k.kitId] }))}
                    >
                      <TableCell className="text-muted-foreground">
                        {open ? <ChevronDown className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}
                      </TableCell>
                      <TableCell className="text-xs font-medium max-w-[260px] truncate" title={k.nome}>{k.nome}</TableCell>
                      <TableCell className="text-xs">{k.sku}</TableCell>
                      <TableCell className="text-xs">{companyNameMap[k.companyId] || "—"}</TableCell>
                      <TableCell className="text-right text-xs font-semibold">{fmtNum(k.qtdKits)}</TableCell>
                      <TableCell>
                        <div className="flex flex-wrap gap-1">
                          {k.componentes.map((c) => (
                            <Badge key={c.key} variant="secondary" className="text-[10px] font-normal">
                              {c.nome}: <span className="font-semibold ml-1">{fmtNum(c.qtdTotal)}</span>
                              <span className="text-muted-foreground ml-1">({c.qtdPorKit}×)</span>
                            </Badge>
                          ))}
                        </div>
                      </TableCell>
                    </TableRow>
                    {open && (
                      <TableRow key={`${k.kitId}-det`} className="bg-muted/40 hover:bg-muted/40">
                        <TableCell />
                        <TableCell colSpan={5} className="py-2">
                          <Table>
                            <TableHeader>
                              <TableRow>
                                <TableHead className="text-xs">Componente</TableHead>
                                <TableHead className="text-xs">SKU</TableHead>
                                <TableHead className="text-xs text-right">Qtd por kit</TableHead>
                                <TableHead className="text-xs text-right">Qtd total ({fmtNum(k.qtdKits)} kits)</TableHead>
                                <TableHead className="text-xs">Unidade</TableHead>
                              </TableRow>
                            </TableHeader>
                            <TableBody>
                              {k.componentes.map((c) => (
                                <TableRow key={c.key}>
                                  <TableCell className="text-xs">{c.nome}</TableCell>
                                  <TableCell className="text-xs">{c.sku}</TableCell>
                                  <TableCell className="text-xs text-right">{fmtNum(c.qtdPorKit)}</TableCell>
                                  <TableCell className="text-xs text-right font-semibold">{fmtNum(c.qtdTotal)}</TableCell>
                                  <TableCell className="text-xs">{c.unit}</TableCell>
                                </TableRow>
                              ))}
                            </TableBody>
                          </Table>
                        </TableCell>
                      </TableRow>
                    )}
                  </Fragment>
                );
              })}
              {kitsFiltered.length === 0 && (
                <TableRow>
                  <TableCell colSpan={6} className="text-center text-xs text-muted-foreground py-8">
                    Nenhum kit com composição cadastrada encontrado.
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </div>
      </div>

      <div className="rounded-xl border bg-card">
        <div className="p-4">
          <p className="text-sm font-semibold flex items-center gap-2">
            <Layers className="h-4 w-4 text-muted-foreground" />
            Disponibilidade consolidada dos componentes ({consolidatedFiltered.length})
          </p>
          <p className="text-xs text-muted-foreground mt-1">
            Soma das unidades que estão dentro de kits com as unidades em estoque avulso.
          </p>
        </div>
        <div className="max-h-[520px] overflow-auto">
          <Table>
            <TableHeader className="sticky top-0 bg-card z-10">
              <TableRow>
                <TableHead className="w-10">#</TableHead>
                <TableHead>Componente</TableHead>
                <TableHead>SKU</TableHead>
                <TableHead className="text-right">Qtd em kits</TableHead>
                <TableHead className="text-right">Qtd estoque unitário</TableHead>
                <TableHead className="text-right">Total disponível</TableHead>
                <TableHead className="text-right">Custo unit.</TableHead>
                <TableHead className="text-right">Valor total</TableHead>
                <TableHead>Kits que utilizam</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {consolidatedFiltered.map((r, i) => (
                <TableRow key={r.key}>
                  <TableCell className="text-xs text-muted-foreground">{i + 1}</TableCell>
                  <TableCell className="text-xs font-medium max-w-[240px] truncate" title={r.nome}>
                    {r.nome}
                    {!r.vinculado && (
                      <Badge variant="outline" className="ml-2 text-[9px] uppercase">avulso</Badge>
                    )}
                  </TableCell>
                  <TableCell className="text-xs">{r.sku}</TableCell>
                  <TableCell className="text-right text-xs">{fmtNum(r.emKits)}</TableCell>
                  <TableCell className="text-right text-xs">{r.vinculado ? fmtNum(r.avulso) : "—"}</TableCell>
                  <TableCell className="text-right text-xs font-semibold">{fmtNum(r.total)} {r.unit}</TableCell>
                  <TableCell className="text-right text-xs">{fmtBRL(r.custoUnit)}</TableCell>
                  <TableCell className="text-right text-xs">{fmtBRL(r.valorTotal)}</TableCell>
                  <TableCell className="text-xs max-w-[240px] truncate" title={r.kits.join(", ")}>
                    {r.kits.join(", ")}
                  </TableCell>
                </TableRow>
              ))}
              {consolidatedFiltered.length === 0 && (
                <TableRow>
                  <TableCell colSpan={9} className="text-center text-xs text-muted-foreground py-8">
                    Nenhum componente encontrado.
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </div>
      </div>
    </div>
  );
}
