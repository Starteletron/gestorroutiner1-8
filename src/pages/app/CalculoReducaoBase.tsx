import React, { useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  AlertTriangle,
  ArrowLeft,
  Calculator,
  Check,
  Download,
  FileText,
  GitCompareArrows,
  Info,
} from "lucide-react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Separator } from "@/components/ui/separator";
import {
  calculateIcmsReduction,
  getOrigin,
  IMPORT_COMPONENTS,
  MERCHANDISE_ORIGINS,
  type BaseCompositionMode,
  type CalculationMethod,
  type IcmsReductionResult,
  type ImportComponentKey,
  type ImportComposition,
  type MerchandiseOrigin,
  type ReductionMode,
} from "@/lib/fiscal/icmsBaseReduction";

type StringValues = Record<ImportComponentKey, string>;

const EMPTY_VALUES: StringValues = {
  products: "",
  freight: "",
  insurance: "",
  importDuty: "",
  ipi: "",
  pis: "",
  cofins: "",
  customsExpenses: "",
  otherValues: "",
};

const DEFAULT_INCLUDED: Record<ImportComponentKey, boolean> = {
  products: true,
  freight: false,
  insurance: false,
  importDuty: false,
  ipi: false,
  pis: false,
  cofins: false,
  customsExpenses: false,
  otherValues: false,
};

const parsePtBrNumber = (value: string) => {
  const normalized = value.trim().replace(/\s/g, "").replace(/\./g, "").replace(",", ".");
  return normalized ? Number(normalized) : 0;
};

const money = (value: number) =>
  new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(value);

const percentage = (value: number) =>
  `${value.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 6 })}%`;

const CalculoReducaoBase = () => {
  const navigate = useNavigate();
  const [origin, setOrigin] = useState<MerchandiseOrigin>("0");
  const [pendingOrigin, setPendingOrigin] = useState<MerchandiseOrigin | null>(null);
  const [operationValue, setOperationValue] = useState("");
  const [nominalRate, setNominalRate] = useState("");
  const [reductionMode, setReductionMode] = useState<ReductionMode>("effective_burden");
  const [taxablePercentage, setTaxablePercentage] = useState("");
  const [effectiveBurden, setEffectiveBurden] = useState("");
  const [compositionMode, setCompositionMode] = useState<BaseCompositionMode>("operation_value");
  const [calculationMethod, setCalculationMethod] = useState<CalculationMethod>("standard");
  const [componentValues, setComponentValues] = useState<StringValues>(EMPTY_VALUES);
  const [componentIncluded, setComponentIncluded] = useState(DEFAULT_INCLUDED);
  const [result, setResult] = useState<IcmsReductionResult | null>(null);
  const [scenarioA, setScenarioA] = useState<IcmsReductionResult | null>(null);
  const [scenarioB, setScenarioB] = useState<IcmsReductionResult | null>(null);
  const [error, setError] = useState<string | null>(null);

  const selectedOrigin = useMemo(() => getOrigin(origin), [origin]);
  const isDetailedImport = origin === "6" && compositionMode === "import_details";

  const requestOriginChange = (next: MerchandiseOrigin) => {
    if ((origin === "6" && next === "7") || (origin === "7" && next === "6")) {
      setPendingOrigin(next);
      return;
    }
    setOrigin(next);
    if (next !== "6") setCompositionMode("operation_value");
    setResult(null);
  };

  const confirmOriginChange = () => {
    if (!pendingOrigin) return;
    setOrigin(pendingOrigin);
    if (pendingOrigin !== "6") setCompositionMode("operation_value");
    setPendingOrigin(null);
    setResult(null);
  };

  const buildComposition = (): ImportComposition =>
    IMPORT_COMPONENTS.reduce((composition, component) => {
      composition[component.key] = {
        value: parsePtBrNumber(componentValues[component.key]),
        included: componentIncluded[component.key],
      };
      return composition;
    }, {} as ImportComposition);

  const calculate = () => {
    setError(null);
    try {
      const nextResult = calculateIcmsReduction({
        origin,
        operationValue: parsePtBrNumber(operationValue),
        nominalRate: parsePtBrNumber(nominalRate),
        reductionMode,
        taxablePercentage: parsePtBrNumber(taxablePercentage),
        effectiveBurden: parsePtBrNumber(effectiveBurden),
        compositionMode,
        calculationMethod,
        importComposition: buildComposition(),
      });
      setResult(nextResult);
    } catch (calculationError) {
      setResult(null);
      setError(calculationError instanceof Error ? calculationError.message : "Não foi possível calcular este cenário.");
    }
  };

  const loadExample = () => {
    setOrigin("0");
    setOperationValue("481.514,46");
    setNominalRate("23");
    setReductionMode("effective_burden");
    setEffectiveBurden("6,160265");
    setCompositionMode("operation_value");
    setResult(null);
    setError(null);
  };

  const saveScenario = (slot: "A" | "B") => {
    if (!result) return;
    if (slot === "A") setScenarioA(result);
    else setScenarioB(result);
  };

  const exportPdf = async () => {
    if (!result) return;
    const [{ default: jsPDF }, { default: autoTable }] = await Promise.all([
      import("jspdf"),
      import("jspdf-autotable"),
    ]);
    const doc = new jsPDF({ unit: "mm", format: "a4" });
    doc.setFontSize(17);
    doc.text("Cálculo de Redução de Base do ICMS", 14, 18);
    doc.setFontSize(10);
    doc.text(`Origem ${result.origin} — ${result.originDescription}`, 14, 26, { maxWidth: 180 });
    doc.text(`Metodologia: ${result.methodology}`, 14, 36, { maxWidth: 180 });
    autoTable(doc, {
      startY: 45,
      head: [["Informação", "Resultado"]],
      body: [
        ["Base integral", money(result.integralBase)],
        ["Percentual tributável", percentage(result.taxablePercentage)],
        ["Percentual de redução", percentage(result.reductionPercentage)],
        ["Valor da redução", money(result.reductionValue)],
        ["Base reduzida", money(result.reducedBase)],
        ["Alíquota nominal", percentage(result.nominalRate)],
        ["Valor do ICMS", money(result.icmsValue)],
        ["Carga tributária efetiva", percentage(result.effectiveBurden)],
      ],
      styles: { fontSize: 9 },
      headStyles: { fillColor: [35, 91, 78] },
    });
    const finalY = (doc as typeof doc & { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? 100;
    autoTable(doc, {
      startY: finalY + 8,
      head: [["Memória de cálculo", "Fórmula", "Resultado"]],
      body: result.memory.map((line) => [
        line.label,
        line.formula,
        line.format === "currency" ? money(line.result) : percentage(line.result),
      ]),
      styles: { fontSize: 8, cellWidth: "wrap" },
      headStyles: { fillColor: [35, 91, 78] },
    });
    doc.save(`reducao-base-icms-origem-${result.origin}.pdf`);
  };

  return (
    <main className="container mx-auto max-w-7xl px-4 py-6 md:py-8 animate-in fade-in duration-500">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <Button variant="ghost" onClick={() => navigate("/app/ferramentas")}>
          <ArrowLeft className="mr-2 h-4 w-4" /> Voltar para Ferramentas
        </Button>
        <Button variant="outline" onClick={loadExample}>
          <FileText className="mr-2 h-4 w-4" /> Carregar exemplo de validação
        </Button>
      </div>

      <header className="mb-7">
        <div className="flex items-center gap-3">
          <div className="rounded-md bg-primary/10 p-2 text-primary"><Calculator className="h-6 w-6" /></div>
          <div>
            <h1 className="text-2xl font-semibold md:text-3xl">Redução de Base do ICMS</h1>
            <p className="mt-1 text-sm text-muted-foreground">Simule diferentes origens e metodologias com memória completa do cálculo.</p>
          </div>
        </div>
      </header>

      <div className="grid gap-8 xl:grid-cols-[minmax(0,1.05fr)_minmax(380px,0.95fr)]">
        <section className="space-y-7" aria-label="Dados do cálculo">
          <div className="space-y-4 border-b border-border pb-7">
            <div>
              <h2 className="text-lg font-semibold">Mercadoria e base</h2>
              <p className="text-sm text-muted-foreground">A origem identifica a situação fiscal real e não é alterada pelo sistema.</p>
            </div>
            <div className="space-y-2">
              <Label htmlFor="origin">Origem da mercadoria</Label>
              <Select value={origin} onValueChange={(value) => requestOriginChange(value as MerchandiseOrigin)}>
                <SelectTrigger id="origin" className="h-auto min-h-10 text-left [&>span]:whitespace-normal">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent className="max-w-[calc(100vw-2rem)] md:max-w-2xl">
                  {MERCHANDISE_ORIGINS.map((item) => (
                    <SelectItem key={item.code} value={item.code} className="items-start py-2">
                      <span className="whitespace-normal"><strong>{item.code}</strong> — {item.description}</span>
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            {origin !== "6" && (
              <Alert>
                <Info className="h-4 w-4" />
                <AlertTitle>Metodologia padrão</AlertTitle>
                <AlertDescription>
                  Não existe metodologia específica cadastrada para esta origem. O sistema utilizará o valor da operação.
                </AlertDescription>
              </Alert>
            )}

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="operationValue">Valor da operação (R$)</Label>
                <Input id="operationValue" inputMode="decimal" placeholder="0,00" value={operationValue} onChange={(event) => setOperationValue(event.target.value)} />
              </div>
              <div className="space-y-2">
                <Label htmlFor="nominalRate">Alíquota nominal do ICMS (%)</Label>
                <Input id="nominalRate" inputMode="decimal" placeholder="18,00" value={nominalRate} onChange={(event) => setNominalRate(event.target.value)} />
              </div>
            </div>
          </div>

          {origin === "6" && (
            <div className="space-y-5 border-b border-border pb-7">
              <div>
                <h2 className="text-lg font-semibold">Composição da importação direta</h2>
                <p className="text-sm text-muted-foreground">Escolha a metodologia e marque somente os valores que integram a base na regra analisada.</p>
              </div>
              <RadioGroup value={compositionMode} onValueChange={(value) => setCompositionMode(value as BaseCompositionMode)} className="grid gap-3 sm:grid-cols-2">
                <Label className="flex cursor-pointer items-start gap-3 rounded-md border border-border p-4">
                  <RadioGroupItem value="operation_value" className="mt-0.5" />
                  <span><span className="block font-medium">Valor da operação</span><span className="text-sm font-normal text-muted-foreground">Usa diretamente o valor comercial informado.</span></span>
                </Label>
                <Label className="flex cursor-pointer items-start gap-3 rounded-md border border-border p-4">
                  <RadioGroupItem value="import_details" className="mt-0.5" />
                  <span><span className="block font-medium">Composição detalhada</span><span className="text-sm font-normal text-muted-foreground">Soma apenas os componentes selecionados.</span></span>
                </Label>
              </RadioGroup>

              {isDetailedImport && (
                <div className="space-y-5">
                  <Alert>
                    <AlertTriangle className="h-4 w-4" />
                    <AlertTitle>Composição configurável</AlertTitle>
                    <AlertDescription>Frete, seguro e outros valores podem já estar incluídos no valor aduaneiro. Confirme a regra aplicável para evitar duplicidade.</AlertDescription>
                  </Alert>
                  <div className="grid gap-3 sm:grid-cols-2">
                    {IMPORT_COMPONENTS.map((component) => (
                      <div key={component.key} className="rounded-md border border-border p-3">
                        <div className="mb-2 flex items-start gap-2">
                          <Checkbox
                            id={`include-${component.key}`}
                            checked={componentIncluded[component.key]}
                            onCheckedChange={(checked) => setComponentIncluded((current) => ({ ...current, [component.key]: checked === true }))}
                          />
                          <Label htmlFor={`include-${component.key}`} className="cursor-pointer leading-4">Integrar {component.label.toLowerCase()}</Label>
                        </div>
                        <Input
                          aria-label={`${component.label} em reais`}
                          inputMode="decimal"
                          placeholder="0,00"
                          value={componentValues[component.key]}
                          onChange={(event) => setComponentValues((current) => ({ ...current, [component.key]: event.target.value }))}
                        />
                      </div>
                    ))}
                  </div>
                  <div className="space-y-2">
                    <Label>Método de formação da base</Label>
                    <RadioGroup value={calculationMethod} onValueChange={(value) => setCalculationMethod(value as CalculationMethod)} className="grid gap-3 sm:grid-cols-2">
                      <Label className="flex cursor-pointer items-start gap-3 rounded-md border border-border p-4">
                        <RadioGroupItem value="standard" className="mt-0.5" />
                        <span><span className="block font-medium">Soma direta</span><span className="text-sm font-normal text-muted-foreground">A base é a soma dos componentes marcados.</span></span>
                      </Label>
                      <Label className="flex cursor-pointer items-start gap-3 rounded-md border border-border p-4">
                        <RadioGroupItem value="gross_up" className="mt-0.5" />
                        <span><span className="block font-medium">Cálculo por dentro</span><span className="text-sm font-normal text-muted-foreground">Inclui o ICMS na própria formação da base.</span></span>
                      </Label>
                    </RadioGroup>
                  </div>
                </div>
              )}
            </div>
          )}

          <div className="space-y-5">
            <div>
              <h2 className="text-lg font-semibold">Forma da redução</h2>
              <p className="text-sm text-muted-foreground">Informe o percentual tributável ou obtenha-o pela carga efetiva.</p>
            </div>
            <RadioGroup value={reductionMode} onValueChange={(value) => setReductionMode(value as ReductionMode)} className="grid gap-3 sm:grid-cols-2">
              <Label className="flex cursor-pointer items-start gap-3 rounded-md border border-border p-4">
                <RadioGroupItem value="taxable_percentage" className="mt-0.5" />
                <span><span className="block font-medium">Informar % da base</span><span className="text-sm font-normal text-muted-foreground">Percentual da base que permanece tributável.</span></span>
              </Label>
              <Label className="flex cursor-pointer items-start gap-3 rounded-md border border-border p-4">
                <RadioGroupItem value="effective_burden" className="mt-0.5" />
                <span><span className="block font-medium">Calcular pela carga efetiva</span><span className="text-sm font-normal text-muted-foreground">Carga efetiva ÷ alíquota nominal × 100.</span></span>
              </Label>
            </RadioGroup>
            <div className="max-w-sm space-y-2">
              {reductionMode === "taxable_percentage" ? (
                <>
                  <Label htmlFor="taxablePercentage">Base ICMS tributável (%)</Label>
                  <Input id="taxablePercentage" inputMode="decimal" placeholder="26,783761" value={taxablePercentage} onChange={(event) => setTaxablePercentage(event.target.value)} />
                </>
              ) : (
                <>
                  <Label htmlFor="effectiveBurden">Carga tributária efetiva (%)</Label>
                  <Input id="effectiveBurden" inputMode="decimal" placeholder="6,160265" value={effectiveBurden} onChange={(event) => setEffectiveBurden(event.target.value)} />
                </>
              )}
            </div>
            {error && <Alert variant="destructive"><AlertTriangle className="h-4 w-4" /><AlertTitle>Revise os dados</AlertTitle><AlertDescription>{error}</AlertDescription></Alert>}
            <Button className="w-full sm:w-auto" onClick={calculate}><Calculator className="mr-2 h-4 w-4" /> Calcular redução</Button>
          </div>
        </section>

        <section className="xl:sticky xl:top-6 xl:self-start" aria-label="Resultado do cálculo">
          <div className="rounded-md border border-border bg-card p-5 md:p-6">
            <div className="mb-5">
              <h2 className="text-xl font-semibold">Resultado do cálculo</h2>
              <p className="text-sm text-muted-foreground">Origem {origin} — {selectedOrigin.description}</p>
            </div>
            {result ? (
              <div className="space-y-6">
                <div className="grid grid-cols-2 gap-x-4 gap-y-5">
                  <ResultValue label="Base integral" value={money(result.integralBase)} />
                  <ResultValue label="Base tributável" value={percentage(result.taxablePercentage)} />
                  <ResultValue label="Redução" value={percentage(result.reductionPercentage)} detail={money(result.reductionValue)} />
                  <ResultValue label="Base reduzida" value={money(result.reducedBase)} emphasized />
                  <ResultValue label="Alíquota" value={percentage(result.nominalRate)} />
                  <ResultValue label="ICMS" value={money(result.icmsValue)} emphasized />
                  <ResultValue label="Carga efetiva" value={percentage(result.effectiveBurden)} />
                </div>
                <Separator />
                <div>
                  <h3 className="mb-1 font-semibold">Composição da base</h3>
                  <p className="mb-3 text-sm text-muted-foreground">{result.methodology}</p>
                  <div className="space-y-2 text-sm">
                    {result.includedComponents.map((component) => (
                      <div key={component.label} className="flex justify-between gap-4"><span>{component.label}</span><strong>{money(component.value)}</strong></div>
                    ))}
                  </div>
                </div>
                <Separator />
                <div>
                  <h3 className="mb-3 font-semibold">Memória de cálculo</h3>
                  <ol className="space-y-4">
                    {result.memory.map((line, index) => (
                      <li key={`${line.label}-${index}`} className="border-l-2 border-primary/40 pl-3">
                        <p className="text-sm font-medium">{line.label}</p>
                        <p className="break-words font-mono text-xs text-muted-foreground">{line.formula}</p>
                        <p className="mt-1 font-semibold">= {line.format === "currency" ? money(line.result) : percentage(line.result)}</p>
                      </li>
                    ))}
                  </ol>
                </div>
                <div className="grid gap-2 sm:grid-cols-3">
                  <Button variant="outline" onClick={() => saveScenario("A")}><Check className="mr-2 h-4 w-4" /> Cenário A</Button>
                  <Button variant="outline" onClick={() => saveScenario("B")}><Check className="mr-2 h-4 w-4" /> Cenário B</Button>
                  <Button onClick={exportPdf}><Download className="mr-2 h-4 w-4" /> PDF</Button>
                </div>
              </div>
            ) : (
              <div className="flex min-h-80 flex-col items-center justify-center px-4 text-center text-muted-foreground">
                <Calculator className="mb-4 h-12 w-12 opacity-20" />
                <p>Preencha os dados e calcule para visualizar o resultado e sua memória.</p>
              </div>
            )}
          </div>
        </section>
      </div>

      {(scenarioA || scenarioB) && (
        <section className="mt-10 border-t border-border pt-8" aria-label="Comparação de cenários">
          <div className="mb-5 flex items-center gap-2"><GitCompareArrows className="h-5 w-5 text-primary" /><h2 className="text-xl font-semibold">Comparar cenários</h2></div>
          <div className="overflow-x-auto rounded-md border border-border">
            <table className="w-full min-w-[620px] text-sm">
              <thead className="bg-muted/50 text-left"><tr><th className="p-3 font-medium">Informação</th><th className="p-3 font-medium">Cenário A</th><th className="p-3 font-medium">Cenário B</th></tr></thead>
              <tbody className="divide-y divide-border">
                <ComparisonRow label="Origem" a={scenarioA ? `${scenarioA.origin} — ${scenarioA.originDescription}` : "—"} b={scenarioB ? `${scenarioB.origin} — ${scenarioB.originDescription}` : "—"} />
                <ComparisonRow label="Base integral" a={scenarioA ? money(scenarioA.integralBase) : "—"} b={scenarioB ? money(scenarioB.integralBase) : "—"} />
                <ComparisonRow label="% da base" a={scenarioA ? percentage(scenarioA.taxablePercentage) : "—"} b={scenarioB ? percentage(scenarioB.taxablePercentage) : "—"} />
                <ComparisonRow label="Redução" a={scenarioA ? money(scenarioA.reductionValue) : "—"} b={scenarioB ? money(scenarioB.reductionValue) : "—"} />
                <ComparisonRow label="Base reduzida" a={scenarioA ? money(scenarioA.reducedBase) : "—"} b={scenarioB ? money(scenarioB.reducedBase) : "—"} />
                <ComparisonRow label="Alíquota" a={scenarioA ? percentage(scenarioA.nominalRate) : "—"} b={scenarioB ? percentage(scenarioB.nominalRate) : "—"} />
                <ComparisonRow label="ICMS" a={scenarioA ? money(scenarioA.icmsValue) : "—"} b={scenarioB ? money(scenarioB.icmsValue) : "—"} />
                <ComparisonRow label="Carga efetiva" a={scenarioA ? percentage(scenarioA.effectiveBurden) : "—"} b={scenarioB ? percentage(scenarioB.effectiveBurden) : "—"} />
              </tbody>
            </table>
          </div>
        </section>
      )}

      <AlertDialog open={pendingOrigin !== null} onOpenChange={(open) => !open && setPendingOrigin(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Confirmar alteração da origem</AlertDialogTitle>
            <AlertDialogDescription>
              Você alterou a origem da mercadoria. Essa alteração pode modificar a metodologia e a composição do cálculo tributário. Confirme que a origem informada corresponde à situação fiscal real da mercadoria.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter><AlertDialogCancel>Manter origem atual</AlertDialogCancel><AlertDialogAction onClick={confirmOriginChange}>Confirmar origem</AlertDialogAction></AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </main>
  );
};

const ResultValue = ({ label, value, detail, emphasized = false }: { label: string; value: string; detail?: string; emphasized?: boolean }) => (
  <div className={emphasized ? "rounded-md bg-primary/10 p-3" : "p-3"}>
    <p className="text-xs font-medium uppercase text-muted-foreground">{label}</p>
    <p className={emphasized ? "mt-1 text-lg font-semibold text-primary" : "mt-1 text-lg font-semibold"}>{value}</p>
    {detail && <p className="text-xs text-muted-foreground">{detail}</p>}
  </div>
);

const ComparisonRow = ({ label, a, b }: { label: string; a: string; b: string }) => (
  <tr><th scope="row" className="p-3 text-left font-medium">{label}</th><td className="p-3">{a}</td><td className="p-3">{b}</td></tr>
);

export default CalculoReducaoBase;