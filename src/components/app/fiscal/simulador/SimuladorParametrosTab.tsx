import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { ANEXO_FONTE, ANEXO_LABEL, REFORMA_POR_ANO, TABELAS_SIMPLES, type Anexo } from "@/lib/simulador/tabelas";
import { money } from "@/lib/central-rules";

interface Props {
  competenceAnoMes: string;
}

const ANEXOS: Anexo[] = ["I", "II", "III", "IV", "V"];

/** Parâmetros tributários vigentes: tabelas do Simples Nacional e cronograma da Reforma Tributária. */
export function SimuladorParametrosTab({ competenceAnoMes }: Props) {
  const ano = Number(competenceAnoMes.slice(0, 4)) || new Date().getFullYear();

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-base">Tabelas do Simples Nacional</CardTitle>
          <p className="text-xs text-muted-foreground">{ANEXO_FONTE}</p>
        </CardHeader>
        <CardContent className="space-y-4">
          {ANEXOS.map((anexo) => (
            <div key={anexo} className="space-y-1">
              <p className="text-sm font-medium">{ANEXO_LABEL[anexo]}</p>
              <div className="overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Faixa</TableHead>
                      <TableHead className="text-right">RBT12 de</TableHead>
                      <TableHead className="text-right">RBT12 até</TableHead>
                      <TableHead className="text-right">Nominal</TableHead>
                      <TableHead className="text-right">Deduzir</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {TABELAS_SIMPLES[anexo].map((f) => (
                      <TableRow key={f.faixa}>
                        <TableCell>{f.faixa}ª</TableCell>
                        <TableCell className="text-right tabular-nums">{money(f.min)}</TableCell>
                        <TableCell className="text-right tabular-nums">{money(f.max)}</TableCell>
                        <TableCell className="text-right tabular-nums">{f.nominal.toFixed(2)}%</TableCell>
                        <TableCell className="text-right tabular-nums">{money(f.deduzir)}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            </div>
          ))}
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-base">Reforma Tributária do Consumo — cronograma</CardTitle>
          <p className="text-xs text-muted-foreground">EC 132/2023 e LC 214/2025</p>
        </CardHeader>
        <CardContent className="p-0">
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Ano</TableHead>
                  <TableHead>Fase</TableHead>
                  <TableHead className="text-right">CBS</TableHead>
                  <TableHead className="text-right">IBS</TableHead>
                  <TableHead>Observação</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {REFORMA_POR_ANO.map((r) => (
                  <TableRow key={r.ano} className={r.ano === ano ? "font-semibold" : undefined}>
                    <TableCell>{r.ano}</TableCell>
                    <TableCell><Badge variant={r.ano === ano ? "default" : "outline"}>{r.fase}</Badge></TableCell>
                    <TableCell className="text-right tabular-nums">{r.cbs.toFixed(1)}%</TableCell>
                    <TableCell className="text-right tabular-nums">{r.ibs.toFixed(1)}%</TableCell>
                    <TableCell className="text-xs text-muted-foreground">{r.observacao}</TableCell>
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
