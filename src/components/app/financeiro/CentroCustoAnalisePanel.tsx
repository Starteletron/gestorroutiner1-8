import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  CartesianGrid,
  Legend,
} from "recharts";
import { Building2, Download, Loader2, PieChart, TrendingUp } from "lucide-react";
import * as XLSX from "xlsx";
import CentroCustoDetalheSheet from "./CentroCustoDetalheSheet";

const brl = (v: number) => v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

const firstDayOfYear = () => `${new Date().getFullYear()}-01-01`;
const today = () => new Date().toISOString().slice(0, 10);

interface SummaryRow {
  cc_id: string | null;
  cost_center_nome: string;
  mes: string;
  origem: string;
  total: number;
}

interface Props {
  companyIds: string[];
  unidades?: { id: string; label: string }[];
}

export default function CentroCustoAnalisePanel({ companyIds, unidades }: Props) {
  const [dateFrom, setDateFrom] = useState(firstDayOfYear());
  const [dateTo, setDateTo] = useState(today());
  const [selectedUnits, setSelectedUnits] = useState<string[]>([]);
  const [detail, setDetail] = useState<{ id: string | null; nome: string } | null>(null);

  const effectiveIds = selectedUnits.length ? selectedUnits : companyIds;

  const summaryQuery = useQuery({
    queryKey: ["cost-center-summary", effectiveIds, dateFrom, dateTo],
    queryFn: async () => {
      const { data, error } = await supabase.rpc("get_cost_center_summary", {
        _company_ids: effectiveIds,
        _date_from: dateFrom,
        _date_to: dateTo,
      });
      if (error) throw error;
      return (data ?? []).map((r: any) => ({
        cc_id: r.cc_id,
        cost_center_nome: r.cost_center_nome,
        mes: r.mes,
        origem: r.origem,
        total: Number(r.total || 0),
      })) as SummaryRow[];
    },
    enabled: effectiveIds.length > 0,
  });

  const rows = useMemo(() => summaryQuery.data ?? [], [summaryQuery.data]);

  const porCentro = useMemo(() => {
    const map = new Map<string, { id: string | null; nome: string; compras: number; lancamentos: number }>();
    rows.forEach((r) => {
      const key = r.cc_id ?? "sem";
      const entry = map.get(key) ?? { id: r.cc_id, nome: r.cost_center_nome, compras: 0, lancamentos: 0 };
      if (r.origem === "compras") entry.compras += r.total;
      else entry.lancamentos += r.total;
      map.set(key, entry);
    });
    return Array.from(map.values())
      .map((e) => ({ ...e, total: e.compras + e.lancamentos }))
      .sort((a, b) => b.total - a.total);
  }, [rows]);

  const porMes = useMemo(() => {
    const map = new Map<string, { mes: string; compras: number; lancamentos: number }>();
    rows.forEach((r) => {
      const entry = map.get(r.mes) ?? { mes: r.mes, compras: 0, lancamentos: 0 };
      if (r.origem === "compras") entry.compras += r.total;
      else entry.lancamentos += r.total;
      map.set(r.mes, entry);
    });
    return Array.from(map.values())
      .sort((a, b) => a.mes.localeCompare(b.mes))
      .map((e) => ({
        ...e,
        label: `${e.mes.slice(5, 7)}/${e.mes.slice(2, 4)}`,
        total: e.compras + e.lancamentos,
      }));
  }, [rows]);

  const totalGeral = porCentro.reduce((s, c) => s + c.total, 0);
  const semCentro = porCentro.find((c) => !c.id)?.total ?? 0;
  const maior = porCentro.find((c) => c.id);

  const exportar = () => {
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(
      wb,
      XLSX.utils.json_to_sheet(
        porCentro.map((c) => ({
          "Centro de custo": c.nome,
          Compras: c.compras,
          Lançamentos: c.lancamentos,
          Total: c.total,
          "% do total": totalGeral ? +((c.total / totalGeral) * 100).toFixed(2) : 0,
        })),
      ),
      "Por centro",
    );
    XLSX.utils.book_append_sheet(
      wb,
      XLSX.utils.json_to_sheet(
        rows.map((r) => ({
          "Centro de custo": r.cost_center_nome,
          Mês: r.mes,
          Origem: r.origem === "compras" ? "Compras" : "Lançamentos",
          Total: r.total,
        })),
      ),
      "Detalhado",
    );
    XLSX.writeFile(wb, `centros-de-custo-${dateFrom}-a-${dateTo}.xlsx`);
  };

  const toggleUnit = (id: string) =>
    setSelectedUnits((prev) => (prev.includes(id) ? prev.filter((u) => u !== id) : [...prev, id]));

  return (
    <div className="space-y-4">
      <Card>
        <CardContent className="flex flex-wrap items-end gap-3 p-4">
          <div className="space-y-1">
            <label className="text-[11px] uppercase tracking-wide text-muted-foreground">De</label>
            <Input type="date" value={dateFrom} onChange={(e) => setDateFrom(e.target.value)} className="w-40" />
          </div>
          <div className="space-y-1">
            <label className="text-[11px] uppercase tracking-wide text-muted-foreground">Até</label>
            <Input type="date" value={dateTo} onChange={(e) => setDateTo(e.target.value)} className="w-40" />
          </div>
          {!!unidades?.length && (
            <div className="space-y-1">
              <label className="text-[11px] uppercase tracking-wide text-muted-foreground">Unidades</label>
              <div className="flex flex-wrap gap-1">
                {unidades.map((u) => (
                  <Badge
                    key={u.id}
                    variant={selectedUnits.includes(u.id) ? "default" : "outline"}
                    className="cursor-pointer"
                    onClick={() => toggleUnit(u.id)}
                  >
                    {u.label}
                  </Badge>
                ))}
              </div>
            </div>
          )}
          <div className="ml-auto">
            <Button variant="outline" onClick={exportar} disabled={!rows.length} className="gap-2">
              <Download className="h-4 w-4" />
              Exportar Excel
            </Button>
          </div>
        </CardContent>
      </Card>

      <div className="grid gap-3 sm:grid-cols-3">
        <Card>
          <CardContent className="flex items-center gap-3 p-4">
            <TrendingUp className="h-5 w-5 text-muted-foreground" />
            <div>
              <p className="text-[11px] uppercase tracking-wide text-muted-foreground">Total no período</p>
              <p className="text-xl font-bold">{brl(totalGeral)}</p>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="flex items-center gap-3 p-4">
            <Building2 className="h-5 w-5 text-muted-foreground" />
            <div>
              <p className="text-[11px] uppercase tracking-wide text-muted-foreground">Maior centro</p>
              <p className="text-sm font-semibold">{maior?.nome ?? "—"}</p>
              <p className="text-xs text-muted-foreground">{maior ? brl(maior.total) : ""}</p>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="flex items-center gap-3 p-4">
            <PieChart className="h-5 w-5 text-muted-foreground" />
            <div>
              <p className="text-[11px] uppercase tracking-wide text-muted-foreground">Sem centro de custo</p>
              <p className="text-xl font-bold">{brl(semCentro)}</p>
            </div>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-base">Evolução mensal</CardTitle>
        </CardHeader>
        <CardContent className="h-72">
          {summaryQuery.isLoading ? (
            <div className="flex h-full items-center justify-center">
              <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
            </div>
          ) : (
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={porMes}>
                <CartesianGrid strokeDasharray="3 3" className="opacity-30" />
                <XAxis dataKey="label" fontSize={12} />
                <YAxis fontSize={12} tickFormatter={(v) => `${(Number(v) / 1000).toFixed(0)}k`} />
                <Tooltip formatter={(v) => brl(Number(v))} />
                <Legend />
                <Bar dataKey="compras" name="Compras" fill="hsl(var(--primary))" radius={[4, 4, 0, 0]} />
                <Bar dataKey="lancamentos" name="Lançamentos" fill="hsl(var(--muted-foreground))" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-base">Gastos por centro de custo</CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Centro de custo</TableHead>
                  <TableHead className="w-36 text-right">Compras</TableHead>
                  <TableHead className="w-36 text-right">Lançamentos</TableHead>
                  <TableHead className="w-36 text-right">Total</TableHead>
                  <TableHead className="w-20 text-right">%</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {porCentro.map((c) => (
                  <TableRow
                    key={c.id ?? "sem"}
                    className="cursor-pointer"
                    onClick={() => setDetail({ id: c.id, nome: c.nome })}
                  >
                    <TableCell className="font-medium">{c.nome}</TableCell>
                    <TableCell className="text-right">{brl(c.compras)}</TableCell>
                    <TableCell className="text-right">{brl(c.lancamentos)}</TableCell>
                    <TableCell className="text-right font-semibold">{brl(c.total)}</TableCell>
                    <TableCell className="text-right text-muted-foreground">
                      {totalGeral ? ((c.total / totalGeral) * 100).toFixed(1) : "0"}%
                    </TableCell>
                  </TableRow>
                ))}
                {!porCentro.length && !summaryQuery.isLoading && (
                  <TableRow>
                    <TableCell colSpan={5} className="text-center text-muted-foreground py-8">
                      Nenhum gasto encontrado no período selecionado.
                    </TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>

      <CentroCustoDetalheSheet
        open={!!detail}
        onOpenChange={(o) => !o && setDetail(null)}
        costCenterId={detail?.id ?? null}
        costCenterNome={detail?.nome ?? ""}
        companyIds={effectiveIds}
        dateFrom={dateFrom}
        dateTo={dateTo}
      />
    </div>
  );
}
