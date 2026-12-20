import { useMemo, useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Loader2, AlertTriangle, FileText, Info } from "lucide-react";
import { money } from "@/lib/central-rules";
import { monthLabel } from "@/lib/fiscal-movement";
import { simularSimples, type ReceitaMes, type ResultadoSimples } from "@/lib/simulador/calculo";
import { ANEXO_LABEL, REGIME_LABEL, TRIBUTOS_LABEL, type Anexo, type Regime } from "@/lib/simulador/tabelas";
import type { NotaSimulador } from "@/hooks/useSimuladorReceitas";

interface Props {
  companyId: string;
  competenceAnoMes: string;
  regime: Regime;
  isLoading: boolean;
  error: Error | null;
  receitas: ReceitaMes[];
  rbt12: number;
  folha12: number;
  mesAtual?: ReceitaMes;
  notas: NotaSimulador[];
}

export function SimuladorApuracaoTab({ competenceAnoMes, regime, isLoading, error, rbt12, folha12, mesAtual, notas }: Props) {
  const [anexoServ, setAnexoServ] = useState<Anexo>("III");
  const [memoria, setMemoria] = useState<ResultadoSimples | null>(null);

  const resultado = useMemo(
    () => simularSimples({
      competencia: competenceAnoMes,
      receitaComercio: mesAtual?.comercio ?? 0,
      receitaServicos: mesAtual?.servicos ?? 0,
      receitaOutras: mesAtual?.outras ?? 0,
      rbt12,
      folha12,
      anexoServicos: anexoServ,
    }),
    [competenceAnoMes, mesAtual, rbt12, folha12, anexoServ],
  );

  if (isLoading) {
    return <div className="flex justify-center py-10"><Loader2 className="h-6 w-6 animate-spin text-muted-foreground" /></div>;
  }
  if (error) {
    return <Card><CardContent className="py-8 text-center text-sm text-destructive">Não foi possível carregar as notas fiscais: {error.message}</CardContent></Card>;
  }

  const notasMes = notas.filter((n) => (n.data ?? "").slice(0, 7) === competenceAnoMes);

  return (
    <div className="space-y-4">
      {regime !== "simples" && (
        <Card className="border-warning/40 bg-warning/10">
          <CardContent className="flex items-start gap-2 py-3 text-sm">
            <Info className="mt-0.5 h-4 w-4 shrink-0" />
            <span>
              Regime cadastrado: <strong>{REGIME_LABEL[regime]}</strong>. A apuração detalhada desta versão é do
              Simples Nacional; os demais regimes serão habilitados na mesma estrutura.
            </span>
          </CardContent>
        </Card>
      )}

      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-base">Resumo da apuração — {monthLabel(competenceAnoMes)}</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <Item label="Competência" valor={monthLabel(competenceAnoMes)} />
          <Item label="Regime tributário" valor={REGIME_LABEL[regime]} />
          <Item label="Receita do mês" valor={money(resultado.receitaTotal)} />
          <Item label="RBT12 (12 meses anteriores)" valor={money(resultado.rbt12)} />
          <Item label="Anexo comércio" valor={resultado.comercio ? ANEXO_LABEL.I : "—"} />
          <Item label="Anexo serviços" valor={resultado.servicos ? ANEXO_LABEL[resultado.anexoServicos] : "—"} />
          <Item label="Alíquota efetiva" valor={`${resultado.aliquotaEfetivaTotal.toFixed(2)}%`} />
          <Item label="Valor estimado do imposto" valor={money(resultado.impostoTotal)} destaque />
        </CardContent>
      </Card>

      {resultado.alertas.length > 0 && (
        <Card className="border-warning/40">
          <CardContent className="space-y-1 py-3 text-sm">
            {resultado.alertas.map((a) => (
              <p key={a} className="flex items-start gap-2"><AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-warning" />{a}</p>
            ))}
          </CardContent>
        </Card>
      )}

      <div className="grid gap-4 lg:grid-cols-2">
        <SegmentoCard titulo="Comércio (Anexo I)" seg={resultado.comercio} onMemoria={() => setMemoria(resultado)} />
        <SegmentoCard titulo={`Serviços (${ANEXO_LABEL[resultado.anexoServicos]})`} seg={resultado.servicos} onMemoria={() => setMemoria(resultado)} />
      </div>

      <Card>
        <CardHeader className="pb-2"><CardTitle className="text-base">Detalhamento dos tributos (DAS)</CardTitle></CardHeader>
        <CardContent>
          <TributosTabela resultado={resultado} />
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="flex items-center gap-2 text-base"><FileText className="h-4 w-4" />Notas fiscais utilizadas ({notasMes.length})</CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          {notasMes.length === 0 ? (
            <p className="py-6 text-center text-sm text-muted-foreground">Nenhuma nota de saída registrada nesta competência.</p>
          ) : (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader><TableRow><TableHead>Data</TableHead><TableHead>Documento</TableHead><TableHead>Número</TableHead><TableHead>Natureza</TableHead><TableHead className="text-right">Valor</TableHead></TableRow></TableHeader>
                <TableBody>
                  {notasMes.map((n) => (
                    <TableRow key={n.id}>
                      <TableCell>{n.data ?? "—"}</TableCell>
                      <TableCell>{n.documento}</TableCell>
                      <TableCell>{n.numero ?? "—"}</TableCell>
                      <TableCell><Badge variant="outline">{n.natureza === "servicos" ? "Serviços" : "Comércio"}</Badge></TableCell>
                      <TableCell className="text-right tabular-nums">{money(n.valor)}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>

      <MemoriaDialog resultado={memoria} onClose={() => setMemoria(null)} />
    </div>
  );
}

function Item({ label, valor, destaque }: { label: string; valor: string; destaque?: boolean }) {
  return (
    <div className="rounded-md border p-3">
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className={destaque ? "text-lg font-bold text-primary" : "text-sm font-semibold"}>{valor}</p>
    </div>
  );
}

function SegmentoCard({ titulo, seg, onMemoria }: { titulo: string; seg?: ResultadoSimples["comercio"]; onMemoria: () => void }) {
  return (
    <Card>
      <CardHeader className="pb-2"><CardTitle className="text-base">{titulo}</CardTitle></CardHeader>
      <CardContent className="space-y-2 text-sm">
        {!seg ? (
          <p className="text-muted-foreground">Sem receita desta natureza na competência.</p>
        ) : (
          <>
            <Linha label="Faixa" valor={`${seg.faixa.faixa}ª faixa`} />
            <Linha label="Alíquota nominal" valor={`${seg.aliquotaNominal.toFixed(2)}%`} />
            <Linha label="Parcela a deduzir" valor={money(seg.parcelaDeduzir)} />
            <Linha label="Alíquota efetiva" valor={`${seg.aliquotaEfetiva.toFixed(2)}%`} />
            <Linha label="Imposto estimado" valor={money(seg.imposto)} destaque />
            <Button variant="outline" size="sm" onClick={onMemoria}>Ver memória de cálculo</Button>
          </>
        )}
      </CardContent>
    </Card>
  );
}

function Linha({ label, valor, destaque }: { label: string; valor: string; destaque?: boolean }) {
  return (
    <div className="flex items-center justify-between">
      <span className="text-muted-foreground">{label}</span>
      <span className={destaque ? "font-bold text-primary" : "font-medium"}>{valor}</span>
    </div>
  );
}

function TributosTabela({ resultado }: { resultado: ResultadoSimples }) {
  const linhas = [...(resultado.comercio?.tributos ?? []), ...(resultado.servicos?.tributos ?? [])];
  const agrupado = new Map<string, number>();
  for (const t of linhas) agrupado.set(t.codigo, (agrupado.get(t.codigo) ?? 0) + t.valor);
  if (agrupado.size === 0) return <p className="text-sm text-muted-foreground">Sem tributos a apurar.</p>;
  return (
    <Table>
      <TableHeader><TableRow><TableHead>Tributo</TableHead><TableHead className="text-right">Valor</TableHead></TableRow></TableHeader>
      <TableBody>
        {[...agrupado.entries()].map(([codigo, valor]) => (
          <TableRow key={codigo}>
            <TableCell>{TRIBUTOS_LABEL[codigo] ?? codigo}</TableCell>
            <TableCell className="text-right tabular-nums">{money(valor)}</TableCell>
          </TableRow>
        ))}
        <TableRow className="font-semibold">
          <TableCell>Total do DAS</TableCell>
          <TableCell className="text-right tabular-nums">{money(resultado.impostoTotal)}</TableCell>
        </TableRow>
      </TableBody>
    </Table>
  );
}

function MemoriaDialog({ resultado, onClose }: { resultado: ResultadoSimples | null; onClose: () => void }) {
  if (!resultado) return null;
  return (
    <Dialog open={!!resultado} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-2xl">
        <DialogHeader><DialogTitle>Memória de cálculo</DialogTitle></DialogHeader>
        <div className="space-y-3 text-sm">
          <p><strong>Receita utilizada:</strong> {money(resultado.receitaTotal)} (comércio {money(resultado.receitaComercio)} + serviços {money(resultado.receitaServicos)})</p>
          <p><strong>Origem:</strong> notas fiscais de saída registradas no GestorRoutine (Central SEFAZ, notas emitidas e anexadas), sem notas de entrada e sem canceladas.</p>
          <p><strong>RBT12 considerada:</strong> {money(resultado.rbt12)}</p>
          {resultado.comercio && (
            <div className="rounded-md border p-3">
              <p className="font-medium">Comércio — {resultado.comercio.anexoLabel}, {resultado.comercio.faixa.faixa}ª faixa</p>
              <p className="text-muted-foreground">Fórmula: {resultado.comercio.formula}</p>
              <p>Imposto: {money(resultado.comercio.imposto)}</p>
            </div>
          )}
          {resultado.servicos && (
            <div className="rounded-md border p-3">
              <p className="font-medium">Serviços — {resultado.servicos.anexoLabel}, {resultado.servicos.faixa.faixa}ª faixa</p>
              <p className="text-muted-foreground">Fórmula: {resultado.servicos.formula}</p>
              <p>Imposto: {money(resultado.servicos.imposto)}</p>
            </div>
          )}
          <p><strong>Reforma Tributária ({resultado.reforma.ano} — {resultado.reforma.fase}):</strong> {resultado.reforma.observacao} CBS estimada {money(resultado.reforma.cbsValor)} · IBS estimado {money(resultado.reforma.ibsValor)}. Fonte: {resultado.reforma.fonte}.</p>
        </div>
      </DialogContent>
    </Dialog>
  );
}
