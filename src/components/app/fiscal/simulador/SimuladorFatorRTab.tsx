import { useEffect, useMemo, useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { money } from "@/lib/central-rules";
import { monthLabel } from "@/lib/fiscal-movement";
import { fatorRPercentual } from "@/lib/simulador/calculo";
import { ANEXO_LABEL, FATOR_R_MINIMO } from "@/lib/simulador/tabelas";

interface Props {
  companyId: string;
  competenceAnoMes: string;
  rbt12: number;
  folha12: number;
  onFolhaChange: (v: number) => void;
}

/** Fator R: folha de salários dos últimos 12 meses ÷ RBT12, com memória de cálculo. */
export function SimuladorFatorRTab({ competenceAnoMes, rbt12, folha12, onFolhaChange }: Props) {
  const [folha, setFolha] = useState<string>(folha12 ? String(folha12) : "");

  const folhaNum = useMemo(() => {
    const v = Number(folha.replace(/\./g, "").replace(",", "."));
    return Number.isFinite(v) && v > 0 ? v : 0;
  }, [folha]);

  useEffect(() => {
    onFolhaChange(folhaNum);
  }, [folhaNum, onFolhaChange]);

  const fator = fatorRPercentual(folhaNum, rbt12);
  const anexo = fator >= FATOR_R_MINIMO ? "III" : "V";

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-base">Fator R — competência {monthLabel(competenceAnoMes)}</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-2">
            <Label htmlFor="folha12">Folha de salários dos últimos 12 meses (R$)</Label>
            <Input
              id="folha12"
              inputMode="decimal"
              placeholder="Ex.: 120000,00"
              value={folha}
              onChange={(e) => setFolha(e.target.value)}
            />
            <p className="text-xs text-muted-foreground">
              Inclui salários, pró-labore, encargos e demais valores que compõem a folha de pagamento (LC 123/2006, art. 18, § 24).
            </p>
          </div>
          <div className="space-y-2 rounded-md border p-3">
            <div className="flex items-center justify-between text-sm">
              <span className="text-muted-foreground">RBT12</span>
              <span className="font-medium tabular-nums">{money(rbt12)}</span>
            </div>
            <div className="flex items-center justify-between text-sm">
              <span className="text-muted-foreground">Folha 12 meses</span>
              <span className="font-medium tabular-nums">{money(folhaNum)}</span>
            </div>
            <div className="flex items-center justify-between text-sm">
              <span className="text-muted-foreground">Fator R</span>
              <span className="font-bold text-primary tabular-nums">{fator.toFixed(2)}%</span>
            </div>
            <div className="flex items-center justify-between text-sm">
              <span className="text-muted-foreground">Enquadramento</span>
              <Badge variant={anexo === "III" ? "default" : "secondary"}>{ANEXO_LABEL[anexo]}</Badge>
            </div>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="pb-2"><CardTitle className="text-base">Memória de cálculo</CardTitle></CardHeader>
        <CardContent className="space-y-1 text-sm text-muted-foreground">
          <p>Fator R = folha de salários (12 meses) ÷ receita bruta (12 meses) × 100</p>
          <p className="font-mono text-foreground">
            {money(folhaNum)} ÷ {money(rbt12)} × 100 = {fator.toFixed(2)}%
          </p>
          <p>
            {fator >= FATOR_R_MINIMO
              ? "Fator R igual ou superior a 28%: serviços tributados pelo Anexo III."
              : "Fator R inferior a 28%: serviços tributados pelo Anexo V."}
          </p>
        </CardContent>
      </Card>
    </div>
  );
}
