import { useEffect, useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Loader2, Save } from "lucide-react";
import { toast } from "sonner";
import { money } from "@/lib/central-rules";
import { monthLabel } from "@/lib/fiscal-movement";
import { round2, type ReceitaMes } from "@/lib/simulador/calculo";

interface Props {
  companyId: string;
  competenceAnoMes: string;
  receitas: ReceitaMes[];
  rbt12: number;
  isLoading: boolean;
}

interface LinhaManual { month: string; comercio: number; servicos: number; outras: number }

/** Configuração RBT12: faturamento dos 12 meses anteriores, com ajuste manual autorizado. */
export function SimuladorRbt12Tab({ companyId, competenceAnoMes, receitas, rbt12, isLoading }: Props) {
  const qc = useQueryClient();
  const [manuais, setManuais] = useState<Record<string, LinhaManual>>({});

  const { data: salvas = [] } = useQuery({
    queryKey: ["simulador-rbt12-manual", companyId],
    enabled: !!companyId,
    queryFn: async () => {
      const db = supabase as any;
      const { data, error } = await db.from("fiscal_simples_monthly_revenues")
        .select("month, domestic, foreign_revenue").eq("company_id", companyId);
      if (error) throw error;
      return (data ?? []) as Array<{ month: string; domestic: number | null; foreign_revenue: number | null }>;
    },
  });

  useEffect(() => {
    const map: Record<string, LinhaManual> = {};
    for (const r of salvas) map[r.month] = { month: r.month, comercio: Number(r.domestic ?? 0), servicos: Number(r.foreign_revenue ?? 0), outras: 0 };
    setManuais(map);
  }, [salvas]);

  const salvar = useMutation({
    mutationFn: async (linha: LinhaManual) => {
      const db = supabase as any;
      const { error } = await db.from("fiscal_simples_monthly_revenues").upsert({
        company_id: companyId, month: linha.month, domestic: linha.comercio, foreign_revenue: linha.servicos,
      }, { onConflict: "company_id,month" });
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Receita do mês atualizada.");
      qc.invalidateQueries({ queryKey: ["simulador-rbt12-manual", companyId] });
    },
    onError: (e: Error) => toast.error(e.message || "Não foi possível salvar."),
  });

  const linhas = receitas.map((r) => {
    const m = manuais[r.month];
    const manual = !!m && (m.comercio !== r.comercio || m.servicos !== r.servicos);
    return {
      month: r.month,
      comercio: manual ? m.comercio : r.comercio,
      servicos: manual ? m.servicos : r.servicos,
      outras: r.outras,
      origem: manual ? "manual" : "notas",
    };
  });
  const total = round2(linhas.reduce((a, l) => a + l.comercio + l.servicos + l.outras, 0));

  const editar = (month: string, campo: "comercio" | "servicos", texto: string) => {
    const base = linhas.find((l) => l.month === month);
    const valor = Number(texto.replace(/\./g, "").replace(",", "."));
    const num = Number.isFinite(valor) && valor >= 0 ? valor : 0;
    setManuais((prev) => ({
      ...prev,
      [month]: {
        month,
        comercio: campo === "comercio" ? num : base?.comercio ?? 0,
        servicos: campo === "servicos" ? num : base?.servicos ?? 0,
        outras: 0,
      },
    }));
  };

  if (isLoading) return <div className="flex justify-center py-10"><Loader2 className="h-6 w-6 animate-spin text-muted-foreground" /></div>;

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-base">RBT12 para a competência {monthLabel(competenceAnoMes)}</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-3 sm:grid-cols-3">
          <div className="rounded-md border p-3">
            <p className="text-xs text-muted-foreground">RBT12 (12 meses anteriores)</p>
            <p className="text-lg font-bold text-primary">{money(total)}</p>
          </div>
          <div className="rounded-md border p-3">
            <p className="text-xs text-muted-foreground">Receita do mês da apuração</p>
            <p className="text-sm font-semibold">{money((receitas.find((r) => r.month === competenceAnoMes)?.comercio ?? 0) + (receitas.find((r) => r.month === competenceAnoMes)?.servicos ?? 0))}</p>
          </div>
          <div className="rounded-md border p-3">
            <p className="text-xs text-muted-foreground">RBT12 calculada das notas</p>
            <p className="text-sm font-semibold">{money(rbt12)}</p>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardContent className="p-0">
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Competência</TableHead>
                  <TableHead className="text-right">Comércio</TableHead>
                  <TableHead className="text-right">Serviços</TableHead>
                  <TableHead className="text-right">Outras receitas</TableHead>
                  <TableHead className="text-right">Total</TableHead>
                  <TableHead>Origem</TableHead>
                  <TableHead />
                </TableRow>
              </TableHeader>
              <TableBody>
                {linhas.map((l) => (
                  <TableRow key={l.month}>
                    <TableCell>{monthLabel(l.month)}</TableCell>
                    <TableCell className="text-right">
                      <Input
                        className="h-8 w-28 text-right tabular-nums"
                        inputMode="decimal"
                        aria-label={`Comércio ${l.month}`}
                        value={String(l.comercio)}
                        onChange={(e) => editar(l.month, "comercio", e.target.value)}
                      />
                    </TableCell>
                    <TableCell className="text-right">
                      <Input
                        className="h-8 w-28 text-right tabular-nums"
                        inputMode="decimal"
                        aria-label={`Serviços ${l.month}`}
                        value={String(l.servicos)}
                        onChange={(e) => editar(l.month, "servicos", e.target.value)}
                      />
                    </TableCell>
                    <TableCell className="text-right tabular-nums">{money(l.outras)}</TableCell>
                    <TableCell className="text-right font-medium tabular-nums">{money(l.comercio + l.servicos + l.outras)}</TableCell>
                    <TableCell><Badge variant={l.origem === "manual" ? "secondary" : "outline"}>{l.origem === "manual" ? "Manual" : "Notas fiscais"}</Badge></TableCell>
                    <TableCell className="text-right">
                      <Button size="sm" variant="ghost" onClick={() => salvar.mutate({ month: l.month, comercio: l.comercio, servicos: l.servicos, outras: 0 })} disabled={salvar.isPending}>
                        <Save className="h-4 w-4" />
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
