import { useMemo, useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { money } from "@/lib/central-rules";
import { monthLabel } from "@/lib/fiscal-movement";
import { round2, simularSimples } from "@/lib/simulador/calculo";
import type { Anexo } from "@/lib/simulador/tabelas";

interface Props {
  competenceAnoMes: string;
  receitaComercio: number;
  receitaServicos: number;
  rbt12: number;
  folha12: number;
}

const VARIACOES = [-10, 0, 10, 20];

/** Comparação de cenários de faturamento — não altera notas nem dados fiscais. */
export function SimuladorCenariosTab({ competenceAnoMes, receitaComercio, receitaServicos, rbt12, folha12 }: Props) {
  const [anexoServ, setAnexoServ] = useState<Anexo>("III");
  const [folha, setFolha] = useState<string>(folha12 ? String(folha12) : "");

  const folhaNum = useMemo(() => {
    const v = Number(folha.replace(/\./g, "").replace(",", "."));
    return Number.isFinite(v) && v > 0 ? v : 0;
  }, [folha]);

  const cenarios = useMemo(
    () => VARIACOES.map((variacao) => {
      const fator = 1 + variacao / 100;
      const comercio = round2(receitaComercio * fator);
      const servicos = round2(receitaServicos * fator);
      const rbt12Cenario = round2(rbt12 * fator);
      const r = simularSimples({
        competencia: competenceAnoMes,
        receitaComercio: comercio,
        receitaServicos: servicos,
        rbt12: rbt12Cenario,
        folha12: folhaNum,
        anexoServicos: anexoServ,
      });
      return { variacao, comercio, servicos, rbt12: rbt12Cenario, aliquota: r.aliquotaEfetivaTotal, imposto: r.impostoTotal };
    }),
    [competenceAnoMes, receitaComercio, receitaServicos, rbt12, folhaNum, anexoServ],
  );

  const base = cenarios.find((c) => c.variacao === 0);

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-base">Comparação de cenários — {monthLabel(competenceAnoMes)}</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-3 sm:grid-cols-2">
          <div className="space-y-2">
            <Label htmlFor="cenario-folha">Folha de salários 12 meses (R$)</Label>
            <Input id="cenario-folha" inputMode="decimal" placeholder="Ex.: 120000,00" value={folha} onChange={(e) => setFolha(e.target.value)} />
          </div>
          <div className="space-y-2">
            <Label htmlFor="cenario-anexo">Anexo pretendido para serviços</Label>
            <select
              id="cenario-anexo"
              className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm"
              value={anexoServ}
              onChange={(e) => setAnexoServ(e.target.value as Anexo)}
            >
              <option value="III">Anexo III (Fator R ≥ 28%)</option>
              <option value="V">Anexo V (Fator R &lt; 28%)</option>
              <option value="IV">Anexo IV</option>
            </select>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardContent className="p-0">
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Cenário</TableHead>
                  <TableHead className="text-right">Comércio</TableHead>
                  <TableHead className="text-right">Serviços</TableHead>
                  <TableHead className="text-right">RBT12</TableHead>
                  <TableHead className="text-right">Alíquota efetiva</TableHead>
                  <TableHead className="text-right">Imposto estimado</TableHead>
                  <TableHead className="text-right">Variação</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {cenarios.map((c) => {
                  const delta = base && base.imposto > 0 ? ((c.imposto - base.imposto) / base.imposto) * 100 : 0;
                  return (
                    <TableRow key={c.variacao} className={c.variacao === 0 ? "font-semibold" : undefined}>
                      <TableCell>{c.variacao === 0 ? "Faturamento atual" : `${c.variacao > 0 ? "+" : ""}${c.variacao}%`}</TableCell>
                      <TableCell className="text-right tabular-nums">{money(c.comercio)}</TableCell>
                      <TableCell className="text-right tabular-nums">{money(c.servicos)}</TableCell>
                      <TableCell className="text-right tabular-nums">{money(c.rbt12)}</TableCell>
                      <TableCell className="text-right tabular-nums">{c.aliquota.toFixed(2)}%</TableCell>
                      <TableCell className="text-right tabular-nums">{money(c.imposto)}</TableCell>
                      <TableCell className="text-right tabular-nums">{c.variacao === 0 ? "—" : `${delta >= 0 ? "+" : ""}${delta.toFixed(1)}%`}</TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>
      <p className="text-xs text-muted-foreground">
        Simulação independente: não altera notas fiscais nem dados da empresa.
      </p>
    </div>
  );
}
