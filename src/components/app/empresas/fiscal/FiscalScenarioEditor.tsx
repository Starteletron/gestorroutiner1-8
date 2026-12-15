import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { ArrowLeft, Save, Settings2 } from "lucide-react";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { ACTIVITY_TYPES, TAX_TYPES, TaxType, NATUREZAS_OPERACAO, FINALIDADES_NFE } from "@/lib/fiscal/catalogs";
import { useFiscalScenario, useFiscalScenarioMutations } from "@/hooks/useFiscalScenarios";
import { useFiscalRules } from "@/hooks/useFiscalRules";
import { TaxNcmDrawer } from "./TaxNcmDrawer";

interface Props {
  companyId: string;
  empresa: any;
  scenarioId: string;
  onBack: () => void;
}

export function FiscalScenarioEditor({ companyId, empresa, scenarioId, onBack }: Props) {
  const { data: scenario, isLoading } = useFiscalScenario(scenarioId);
  const { update } = useFiscalScenarioMutations(companyId);
  const { data: rules = [] } = useFiscalRules(scenarioId);
  const [nome, setNome] = useState("");
  const [descricao, setDescricao] = useState("");
  const [infoComplementar, setInfoComplementar] = useState("");
  const [tipos, setTipos] = useState<string[]>([]);
  const [natureza, setNatureza] = useState("");
  const [finalidade, setFinalidade] = useState("normal");
  const [taxAberto, setTaxAberto] = useState<TaxType | null>(null);

  useEffect(() => {
    if (!scenario) return;
    setNome(scenario.nome);
    setDescricao(scenario.descricao ?? "");
    setInfoComplementar((scenario as any).info_complementar ?? "");
    setTipos(scenario.tipos_atividade ?? []);
    setNatureza(scenario.natureza_operacao ?? "");
    setFinalidade(scenario.finalidade ?? "normal");
  }, [scenario]);

  const toggleTipo = (value: string) =>
    setTipos((t) => (t.includes(value) ? t.filter((x) => x !== value) : [...t, value]));

  const salvar = () =>
    update.mutate({
      id: scenarioId,
      nome,
      descricao,
      info_complementar: infoComplementar.trim() || null,
      tipos_atividade: tipos,
      natureza_operacao: natureza.trim() || null,
      finalidade,
    });

  const contagem = (tax: TaxType) => rules.filter((r) => r.tax_type === tax).length;

  if (isLoading || !scenario) {
    return <div className="py-10 text-center text-sm text-muted-foreground">Carregando cenário...</div>;
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Button variant="ghost" size="sm" onClick={onBack}>
          <ArrowLeft className="h-4 w-4 mr-2" /> Voltar aos cenários
        </Button>
        <Button size="sm" onClick={salvar} disabled={update.isPending}>
          <Save className="h-4 w-4 mr-2" /> Salvar cenário
        </Button>
      </div>

      <Card>
        <CardContent className="pt-6 grid gap-5 lg:grid-cols-2">
          <div className="space-y-4">
            <div className="space-y-1.5">
              <Label className="text-xs text-muted-foreground">Nome do cenário</Label>
              <Input value={nome} onChange={(e) => setNome(e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs text-muted-foreground">Descrição</Label>
              <Textarea rows={2} value={descricao} onChange={(e) => setDescricao(e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs text-muted-foreground">Informações complementares (NF-e)</Label>
              <Textarea
                rows={3}
                value={infoComplementar}
                onChange={(e) => setInfoComplementar(e.target.value)}
                placeholder="Texto que será levado para as observações da nota fiscal"
              />
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label className="text-xs text-muted-foreground">Natureza da operação</Label>
                <Input
                  list="naturezas-operacao"
                  value={natureza}
                  onChange={(e) => setNatureza(e.target.value)}
                  placeholder="Ex.: Bonificação, Remessa em consignação"
                />
                <datalist id="naturezas-operacao">
                  {NATUREZAS_OPERACAO.map((n) => (
                    <option key={n.value} value={n.value} />
                  ))}
                </datalist>
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs text-muted-foreground">Finalidade da NF-e</Label>
                <Select value={finalidade} onValueChange={setFinalidade}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {FINALIDADES_NFE.map((f) => (
                      <SelectItem key={f.value} value={f.value}>{f.label}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div className="space-y-2">
              <Label className="text-xs text-muted-foreground">Tipos de atividade</Label>
              <div className="grid gap-2 sm:grid-cols-2">
                {ACTIVITY_TYPES.map((a) => (
                  <label key={a.value} className="flex items-center gap-2 text-sm cursor-pointer">
                    <Checkbox checked={tipos.includes(a.value)} onCheckedChange={() => toggleTipo(a.value)} />
                    {a.label}
                  </label>
                ))}
              </div>
            </div>
          </div>

          <div className="rounded-none border border-border bg-muted/40 p-4">
            <div className="text-xs font-semibold uppercase tracking-wide text-muted-foreground mb-3">
              Sua Empresa
            </div>
            <dl className="space-y-2 text-sm">
              <div className="flex justify-between gap-4">
                <dt className="text-muted-foreground">Razão social</dt>
                <dd className="text-right font-medium">{empresa?.razao_social ?? "—"}</dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-muted-foreground">CNPJ</dt>
                <dd className="text-right font-mono">{empresa?.cnpj ?? "—"}</dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-muted-foreground">Regime tributário</dt>
                <dd className="text-right">{empresa?.regime_tributario ?? "—"}</dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-muted-foreground">Município / UF</dt>
                <dd className="text-right">
                  {[empresa?.endereco_cidade, empresa?.endereco_uf].filter(Boolean).join(" / ") || "—"}
                </dd>
              </div>
            </dl>
          </div>
        </CardContent>
      </Card>

      <div>
        <div className="text-sm font-semibold mb-3">Impostos</div>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {TAX_TYPES.map((t) => {
            const qtd = contagem(t.value);
            return (
              <button
                key={t.value}
                onClick={() => setTaxAberto(t.value)}
                className="text-left rounded-none border border-warning/60 bg-warning/5 hover:bg-warning/10 hover:border-warning transition-colors p-4"
              >
                <div className="flex items-center justify-between mb-1">
                  <span className="font-semibold text-warning-foreground">{t.label}</span>
                  <Settings2 className="h-4 w-4 text-warning" />
                </div>
                <p className="text-xs text-muted-foreground mb-3 line-clamp-2">{t.descricao}</p>
                <Badge variant={qtd ? "default" : "outline"} className="text-[10px]">
                  {qtd ? `${qtd} configuração(ões)` : "Não configurado"}
                </Badge>
              </button>
            );
          })}
        </div>
      </div>

      <TaxNcmDrawer
        open={!!taxAberto}
        onClose={() => setTaxAberto(null)}
        scenarioId={scenarioId}
        companyId={companyId}
        taxType={taxAberto}
      />
    </div>
  );
}
