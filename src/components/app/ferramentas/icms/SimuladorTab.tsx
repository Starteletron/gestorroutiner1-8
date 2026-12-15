import { useMemo, useState } from "react";
import { Calculator } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import UfCombobox from "./UfCombobox";
import {
  MERCADORIAS,
  Mercadoria,
  findRule,
  formatBRL,
  useIcmsStore,
} from "@/lib/icms-interstate";

export default function SimuladorTab() {
  const { base } = useIcmsStore();
  const [valor, setValor] = useState("1000");
  const [origem, setOrigem] = useState("SP");
  const [destino, setDestino] = useState("MA");
  const [mercadoria, setMercadoria] = useState<Mercadoria>("Nacional");
  const [aliquotaInterna, setAliquotaInterna] = useState("20");
  const [fcp, setFcp] = useState("2");
  const [reducao, setReducao] = useState("0");
  const [calcular, setCalcular] = useState(0);

  const resultado = useMemo(() => {
    const regra = findRule(base.regras, origem, destino, mercadoria);
    if (!regra) return null;
    const v = Number(valor.replace(",", ".")) || 0;
    const red = Number(reducao.replace(",", ".")) || 0;
    const interna = Number(aliquotaInterna.replace(",", ".")) || 0;
    const pFcp = Number(fcp.replace(",", ".")) || 0;

    const base_ = v * (1 - red / 100);
    const icmsInter = base_ * (regra.aliquota / 100);
    const icmsInterno = base_ * (interna / 100);
    const difal = Math.max(0, icmsInterno - icmsInter);
    const valorFcp = base_ * (pFcp / 100);
    const cargaTotal = icmsInter + difal + valorFcp;

    return {
      regra,
      valorOperacao: v,
      reducao: red,
      base: base_,
      icmsInter,
      icmsInterno,
      difal,
      valorFcp,
      cargaTotal,
      cargaPercentual: v ? (cargaTotal / v) * 100 : 0,
      interna,
      pFcp,
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [calcular]);

  return (
    <div className="grid gap-6 lg:grid-cols-3">
      <Card className="lg:col-span-1">
        <CardHeader className="pb-3">
          <CardTitle className="text-base">Dados da operação</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="space-y-2">
            <Label>Valor da operação (R$)</Label>
            <Input value={valor} onChange={(e) => setValor(e.target.value)} inputMode="decimal" />
          </div>
          <div className="space-y-2">
            <Label>Origem</Label>
            <UfCombobox value={origem} onChange={setOrigem} />
          </div>
          <div className="space-y-2">
            <Label>Destino</Label>
            <UfCombobox value={destino} onChange={setDestino} />
          </div>
          <div className="space-y-2">
            <Label>Mercadoria</Label>
            <Select value={mercadoria} onValueChange={(v) => setMercadoria(v as Mercadoria)}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {MERCADORIAS.map((m) => (
                  <SelectItem key={m} value={m}>
                    {m}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="grid grid-cols-3 gap-3">
            <div className="space-y-2">
              <Label className="text-xs">Alíq. interna %</Label>
              <Input value={aliquotaInterna} onChange={(e) => setAliquotaInterna(e.target.value)} />
            </div>
            <div className="space-y-2">
              <Label className="text-xs">FCP %</Label>
              <Input value={fcp} onChange={(e) => setFcp(e.target.value)} />
            </div>
            <div className="space-y-2">
              <Label className="text-xs">Red. base %</Label>
              <Input value={reducao} onChange={(e) => setReducao(e.target.value)} />
            </div>
          </div>
          <Button className="w-full" onClick={() => setCalcular((c) => c + 1)}>
            <Calculator className="mr-2 h-4 w-4" /> Simular
          </Button>
        </CardContent>
      </Card>

      <div className="lg:col-span-2 space-y-6">
        {!resultado ? (
          <Card>
            <CardContent className="flex min-h-[240px] items-center justify-center text-sm text-muted-foreground">
              Preencha os dados e clique em Simular.
            </CardContent>
          </Card>
        ) : (
          <>
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
              {[
                ["Base de cálculo", formatBRL(resultado.base)],
                ["ICMS interestadual", formatBRL(resultado.icmsInter)],
                ["DIFAL", formatBRL(resultado.difal)],
                ["FCP", formatBRL(resultado.valorFcp)],
              ].map(([k, v]) => (
                <Card key={k}>
                  <CardContent className="p-4">
                    <p className="text-xs text-muted-foreground">{k}</p>
                    <p className="mt-1 text-xl font-bold">{v}</p>
                  </CardContent>
                </Card>
              ))}
            </div>

            <Card>
              <CardHeader className="pb-3">
                <CardTitle className="text-base">Memória de cálculo</CardTitle>
              </CardHeader>
              <CardContent className="p-0">
                <table className="w-full text-sm">
                  <tbody>
                    {[
                      ["Operação", `${origem} → ${destino} · ${mercadoria}`],
                      ["Alíquota interestadual", `${resultado.regra.aliquota}% (${resultado.regra.fundamento})`],
                      ["Valor da operação", formatBRL(resultado.valorOperacao)],
                      [
                        "Base de cálculo",
                        `${formatBRL(resultado.valorOperacao)} × (1 − ${resultado.reducao}%) = ${formatBRL(resultado.base)}`,
                      ],
                      [
                        "ICMS interestadual",
                        `${formatBRL(resultado.base)} × ${resultado.regra.aliquota}% = ${formatBRL(resultado.icmsInter)}`,
                      ],
                      [
                        "ICMS interno (destino)",
                        `${formatBRL(resultado.base)} × ${resultado.interna}% = ${formatBRL(resultado.icmsInterno)}`,
                      ],
                      [
                        "DIFAL",
                        `${formatBRL(resultado.icmsInterno)} − ${formatBRL(resultado.icmsInter)} = ${formatBRL(resultado.difal)}`,
                      ],
                      [
                        "FCP",
                        `${formatBRL(resultado.base)} × ${resultado.pFcp}% = ${formatBRL(resultado.valorFcp)}`,
                      ],
                      [
                        "Carga tributária total",
                        `${formatBRL(resultado.cargaTotal)} (${resultado.cargaPercentual.toFixed(2)}% do valor da operação)`,
                      ],
                    ].map(([k, v], i) => (
                      <tr key={k} className={i % 2 ? "bg-muted/40" : ""}>
                        <td className="w-64 px-6 py-2.5 text-muted-foreground">{k}</td>
                        <td className="px-6 py-2.5 font-medium">{v}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </CardContent>
            </Card>
          </>
        )}
      </div>
    </div>
  );
}
