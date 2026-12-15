import { useEffect, useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { usePersistentFilter } from "@/hooks/usePersistentFilter";
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from "@/components/ui/table";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { 
  Loader2, FileSpreadsheet, FileDown, Search, Filter, 
  ArrowUpDown, TrendingUp, Package, Boxes, AlertCircle 
} from "lucide-react";
import { format, eachMonthOfInterval, startOfMonth, endOfMonth } from "date-fns";
import * as XLSX from "xlsx";
import { toast } from "sonner";
import { buildTurnoverAnalysis, StockTurnoverRow } from "./turnover-analytics";

interface Props {
  scopedCompanyIds: string[];
  companyNameMap: Record<string, string>;
}

export default function GiroMovimentacaoTab({ scopedCompanyIds, companyNameMap }: Props) {
  const today = format(new Date(), "yyyy-MM-dd");
  const firstDay = format(new Date(new Date().getFullYear(), new Date().getMonth() - 2, 1), "yyyy-MM-dd");

  const [dateFrom, setDateFrom] = useState(firstDay);
  const [dateTo, setDateTo] = useState(today);
  const [companyFilter, setCompanyFilter] = usePersistentFilter<string>("TurnoverReport:company", "all");
  const [search, setSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("all");
  
  const [applied, setApplied] = useState({ dateFrom, dateTo, companyFilter });

  const companyIds = applied.companyFilter === "all" ? scopedCompanyIds : [applied.companyFilter];

  const { data, isFetching } = useQuery({
    queryKey: ["turnover-report-data", applied, companyIds],
    enabled: companyIds.length > 0,
    queryFn: async () => {
      // 1. Buscar Expedições
      const { data: expeditions, error: expErr } = await supabase
        .from("warehouse_expeditions")
        .select("*")
        .in("company_id", companyIds)
        .gte("created_at", `${applied.dateFrom}T00:00:00`)
        .lte("created_at", `${applied.dateTo}T23:59:59`)
        .neq("status", "cancelado");

      if (expErr) throw expErr;
      

      const expIds = expeditions?.map(e => e.id) || [];

      // 3. Buscar Itens de Expedição
      let allItems: any[] = [];
      if (expIds.length > 0) {
        const { data: items, error: itemsErr } = await supabase
          .from("warehouse_expedition_items")
          .select("*")
          .in("expedition_id", expIds);
        
        if (itemsErr) throw itemsErr;

        // Buscar itens não vinculados (unlinked)
        const { data: unlinkedItems, error: unlinkedErr } = await supabase
          .from("warehouse_expedition_unlinked_items")
          .select("*")
          .in("expedition_id", expIds);

        if (unlinkedErr) throw unlinkedErr;

        if (items) allItems.push(...items);
        (unlinkedItems || []).forEach((u: any) => {
          allItems.push({
            id: u.id,
            expedition_id: u.expedition_id,
            product_id: null,
            product_name: u.product_description,
            quantity: u.quantity,
            valor_unitario: u.unit_price,
            sku: u.product_code
          } as any);
        });
      }

      // 4. Buscar Retornos de Mercadoria
      const { data: returnItems, error: retErr } = await supabase
        .from("warehouse_return_items")
        .select("*, warehouse_returns!inner(created_at, expedition_id)")
        .in("warehouse_returns.expedition_id", expIds);
      
      if (retErr) throw retErr;

      // 5. Buscar Produtos

      const productIds = Array.from(new Set(allItems.map(it => it.product_id).filter(Boolean)));
      const products: Record<string, any> = {};
      
      if (productIds.length > 0) {
        const { data: prods } = await supabase
          .from("products")
          .select("id, sku, name, unit, cost, price, stock_quantity, category_id, product_categories(name)")
          .in("id", productIds as string[]);
        
        (prods || []).forEach(p => { products[p.id] = p; });
      }

      return { expeditions, items: allItems, products, returns: returnItems };
    }
  });


  const analysis = useMemo(() => {
    return buildTurnoverAnalysis(data, applied.dateFrom, applied.dateTo);
  }, [data, applied]);

  const months = useMemo(() => {
    try {
      const interval = eachMonthOfInterval({
        start: new Date(applied.dateFrom),
        end: new Date(applied.dateTo)
      });
      return interval.map(d => ({
        key: format(d, "yyyy-MM"),
        label: format(d, "MMM/yy")
      }));
    } catch (e) {
      return [];
    }
  }, [applied.dateFrom, applied.dateTo]);

  const filteredRows = useMemo(() => {
    let rows = analysis.rows || [];
    if (search) {
      const q = search.toLowerCase();
      rows = rows.filter(r => 
        r.produto.toLowerCase().includes(q) || 
        r.sku.toLowerCase().includes(q)
      );
    }
    if (categoryFilter !== "all") {
      rows = rows.filter(r => r.categoria === categoryFilter);
    }
    return rows;
  }, [analysis.rows, search, categoryFilter]);

  const { data: categoriaOptions = [] } = useQuery({
    queryKey: ["turnover-categories", companyIds.join(",")],
    enabled: companyIds.length > 0,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("product_categories")
        .select("id, name")
        .in("company_id", companyIds)
        .order("name");
      if (error) return [];
      return data || [];
    }
  });

  const categories = useMemo(() => {
    return categoriaOptions.map(c => c.name);
  }, [categoriaOptions]);

  // Reset categoria filter when company filter changes
  useEffect(() => {
    setCategoryFilter("all");
  }, [companyFilter]);

  const handleApply = () => {
    setApplied({ dateFrom, dateTo, companyFilter });
  };

  const exportExcel = () => {
    const wsData = filteredRows.map(r => {
      const row: any = {
        "SKU": r.sku,
        "Produto": r.produto,
        "Categoria": r.categoria,
        "Unidade": r.unidade,
      };
      months.forEach(m => {
        row[m.label] = r.periodos[m.key] || 0;
      });
      row["Total Vendido (Líquido)"] = r.totalVendido;
      row["Total Retornado"] = r.totalRetornado;
      row["Estoque Atual"] = r.estoqueAtual;

      row["Rotatividade"] = r.rotatividade;
      return row;
    });

    const ws = XLSX.utils.json_to_sheet(wsData);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Giro de Estoque");
    XLSX.writeFile(wb, `giro-estoque-${applied.dateFrom}-a-${applied.dateTo}.xlsx`);
  };

  const getRotatividadeColor = (val: string) => {
    switch (val) {
      case "Alta": return "bg-emerald-500/10 text-emerald-500 border-emerald-500/20";
      case "Média": return "bg-amber-500/10 text-amber-500 border-amber-500/20";
      case "Baixa": return "bg-orange-500/10 text-orange-500 border-orange-500/20";
      default: return "bg-slate-500/10 text-slate-500 border-slate-500/20";
    }
  };

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 md:grid-cols-4 lg:grid-cols-6 gap-4 p-4 rounded-xl border bg-card">
        <div className="space-y-1.5">
          <Label className="text-xs">Data Inicial</Label>
          <Input type="date" value={dateFrom} onChange={(e) => setDateFrom(e.target.value)} />
        </div>
        <div className="space-y-1.5">
          <Label className="text-xs">Data Final</Label>
          <Input type="date" value={dateTo} onChange={(e) => setDateTo(e.target.value)} />
        </div>
        <div className="space-y-1.5">
          <Label className="text-xs">Unidade</Label>
          <Select value={companyFilter} onValueChange={setCompanyFilter}>
            <SelectTrigger><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Todas</SelectItem>
              {scopedCompanyIds.map(id => (
                <SelectItem key={id} value={id}>{companyNameMap[id] || id}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="flex items-end">
          <Button onClick={handleApply} disabled={isFetching} className="w-full gap-2">
            {isFetching ? <Loader2 className="h-4 w-4 animate-spin" /> : <Filter className="h-4 w-4" />}
            Aplicar Filtros
          </Button>
        </div>
        <div className="lg:col-span-2 flex items-end gap-2">
           <Button variant="outline" onClick={exportExcel} className="w-full gap-2">
             <FileSpreadsheet className="h-4 w-4" /> Excel
           </Button>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <Card className="bg-primary/5 border-primary/20">
          <CardHeader className="py-4">
            <CardTitle className="text-sm font-medium flex items-center gap-2">
              <TrendingUp className="h-4 w-4 text-primary" /> Total Vendido (Qtd)
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-2xl font-bold text-primary">{analysis.totalGeralVendido || 0}</p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="py-4">
            <CardTitle className="text-sm font-medium flex items-center gap-2">
              <Package className="h-4 w-4 text-emerald-500" /> Itens Analisados
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-2xl font-bold">{analysis.rows?.length || 0}</p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="py-4">
            <CardTitle className="text-sm font-medium flex items-center gap-2">
              <Boxes className="h-4 w-4 text-blue-500" /> Qtd Total Estoque
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-2xl font-bold text-blue-500">
              {(analysis.rows || []).reduce((acc: number, r: StockTurnoverRow) => acc + (r.estoqueAtual || 0), 0)}
            </p>
          </CardContent>
        </Card>
      </div>

      <div className="rounded-xl border bg-card overflow-hidden">
        <div className="p-4 border-b bg-muted/30 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-4 flex-1 min-w-[300px]">
            <div className="relative flex-1">
              <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
              <Input 
                placeholder="Buscar SKU ou produto..." 
                className="pl-9" 
                value={search}
                onChange={e => setSearch(e.target.value)}
              />
            </div>
            <Select value={categoryFilter} onValueChange={setCategoryFilter}>
              <SelectTrigger className="w-[200px]"><SelectValue placeholder="Categoria" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Todas Categorias</SelectItem>
                {categories.map(c => <SelectItem key={c} value={c}>{c}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
        </div>

        <div className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow className="bg-muted/50">
                <TableHead className="w-[120px]">SKU</TableHead>
                <TableHead className="min-w-[200px]">Produto</TableHead>
                <TableHead>Categoria</TableHead>
                {months.map(m => (
                  <TableHead key={m.key} className="text-center">{m.label}</TableHead>
                ))}
                <TableHead className="text-center font-bold">Vendas (Líq.)</TableHead>
                <TableHead className="text-center">Retornos</TableHead>

                <TableHead className="text-center">Giro</TableHead>
                <TableHead className="text-center">Estoque</TableHead>
                <TableHead className="text-center">Rotatividade</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filteredRows.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={months.length + 8} className="h-32 text-center text-muted-foreground">
                    {isFetching ? (
                      <div className="flex flex-col items-center gap-2">
                        <Loader2 className="h-6 w-6 animate-spin" />
                        <span>Carregando dados de movimentação...</span>
                      </div>
                    ) : (
                      <div className="flex flex-col items-center gap-2">
                        <AlertCircle className="h-6 w-6 opacity-20" />
                        <span>Nenhuma movimentação encontrada para o período.</span>
                      </div>
                    )}
                  </TableCell>
                </TableRow>
              ) : (
                filteredRows.map((row) => (
                  <TableRow key={row.key} className="hover:bg-muted/30 transition-colors">
                    <TableCell className="font-mono text-xs">{row.sku}</TableCell>
                    <TableCell className="font-medium text-xs">
                      {row.produto}
                    </TableCell>
                    <TableCell className="text-xs text-muted-foreground">{row.categoria}</TableCell>
                    {months.map(m => (
                      <TableCell key={m.key} className="text-center text-xs">
                        {row.periodos[m.key] || "—"}
                      </TableCell>
                    ))}
                    <TableCell className="text-center font-bold text-xs bg-primary/5">
                      {row.totalVendido}
                    </TableCell>
                    <TableCell className="text-center text-xs text-orange-500">
                      {row.totalRetornado || "—"}
                    </TableCell>

                    <TableCell className="text-center text-xs">
                      {row.giro !== null ? row.giro.toFixed(2) : "—"}
                    </TableCell>
                    <TableCell className="text-center text-xs font-semibold">
                      {row.estoqueAtual}
                    </TableCell>
                    <TableCell className="text-center">
                      <Badge variant="outline" className={getRotatividadeColor(row.rotatividade)}>
                        {row.rotatividade}
                      </Badge>
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </div>
      </div>
    </div>
  );
}
