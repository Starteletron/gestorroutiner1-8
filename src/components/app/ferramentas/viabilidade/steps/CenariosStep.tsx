import React, { useState, useMemo } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ChevronRight, ChevronLeft, TrendingUp, TrendingDown, Minus, Info, RotateCcw } from "lucide-react";
import { ViabilityAnalysis } from "@/hooks/use-viabilidade";
import { calculateViability } from "@/lib/viabilidade-engine";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";

const formatCurrency = (val: number) => {
  return new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(val);
};

const formatPercent = (val: number) => {
  return new Intl.NumberFormat('pt-BR', { style: 'decimal', minimumFractionDigits: 1, maximumFractionDigits: 1 }).format(val) + '%';
};

const DEFAULT_SCENARIOS = {
  conservador: { sales_var: -20, price_var: -5, cost_var: 10, loss_var: 5 },
  provavel: { sales_var: 0, price_var: 0, cost_var: 0, loss_var: 0 },
  otimista: { sales_var: 20, price_var: 5, cost_var: -5, loss_var: -2 }
};

interface CenariosStepProps {
  data: ViabilityAnalysis;
  onNext: (data: any) => void;
  onBack: () => void;
}

const CenariosStep = ({ data, onNext, onBack }: CenariosStepProps) => {
  const [scenarios, setScenarios] = useState<any>(data.scenarios || DEFAULT_SCENARIOS);
  const [errors, setErrors] = useState<Record<string, string>>({});

  const updateScenario = (key: string, field: string, value: string) => {
    const numValue = Number(value);
    
    // Validations
    let error = "";
    if (isNaN(numValue)) error = "Valor inválido";
    else if (numValue < -100) error = "Mínimo de -100%";
    else if (numValue > 300) error = "Máximo de 300%";
    else if (field === "sales_var" && numValue === -100) error = "Vendas zeradas!";

    setErrors(prev => ({ ...prev, [`${key}_${field}`]: error }));

    setScenarios({
      ...scenarios,
      [key]: {
        ...scenarios[key],
        [field]: value === "" ? "" : numValue
      }
    });
  };

  const restoreDefault = (key: string) => {
    setScenarios({
      ...scenarios,
      [key]: { ...DEFAULT_SCENARIOS[key as keyof typeof DEFAULT_SCENARIOS] }
    });
    // Clear errors for this scenario
    setErrors(prev => {
      const next = { ...prev };
      Object.keys(next).forEach(k => {
        if (k.startsWith(key)) delete next[k];
      });
      return next;
    });
  };

  const scenarioPreviews = useMemo(() => {
    const results: Record<string, any> = {};
    Object.keys(scenarios).forEach(key => {
      const analysisWithScenario = { ...data, scenarios: { ...scenarios } };
      results[key] = calculateViability(analysisWithScenario, key as any);
    });
    return results;
  }, [scenarios, data]);

  const getVarDescription = (field: string, value: number) => {
    if (value === 0) return "Mantém a previsão atual";
    const abs = Math.abs(value);
    if (field === "sales_var") return `${abs}% ${value < 0 ? 'menos' : 'mais'} vendas que o esperado`;
    if (field === "price_var") return `Preços ${abs}% ${value < 0 ? 'menores' : 'maiores'}`;
    if (field === "cost_var") return `Custos ${abs}% ${value < 0 ? 'menores' : 'maiores'}`;
    return "";
  };

  const renderScenarioCard = (title: string, subtitle: string, description: string, summary: string, key: string, icon: any, color: string) => {
    const sc = scenarios[key];
    const preview = scenarioPreviews[key];

    return (
      <div className="p-6 bg-card border border-border/40 rounded-xl flex flex-col h-full space-y-6">
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className={cn("p-2 rounded-lg", `bg-${color}/10 text-${color}`)}>
                {React.createElement(icon, { className: "h-5 w-5" })}
              </div>
              <div>
                <h4 className="font-bold">{title}</h4>
                <p className="text-[10px] font-medium uppercase text-muted-foreground">{subtitle}</p>
              </div>
            </div>
            <Button 
              variant="ghost" 
              size="icon" 
              onClick={() => restoreDefault(key)}
              className="h-8 w-8 text-muted-foreground hover:text-foreground"
              title="Restaurar padrão"
            >
              <RotateCcw className="h-4 w-4" />
            </Button>
          </div>
          <p className="text-xs text-muted-foreground leading-relaxed italic">“{description}”</p>
        </div>

        <div className="space-y-5 flex-1">
          <div className="space-y-1.5">
            <div className="flex justify-between items-end">
              <label className="text-[11px] font-bold text-foreground">Quantidade de vendas</label>
              <span className={cn("text-[10px] font-medium", sc.sales_var === 0 ? "text-muted-foreground" : "text-primary")}>
                {getVarDescription("sales_var", sc.sales_var)}
              </span>
            </div>
            <Input 
              type="number" 
              value={sc.sales_var} 
              onChange={(e) => updateScenario(key, "sales_var", e.target.value)}
              className={cn("h-9 text-sm", errors[`${key}_sales_var`] && "border-destructive focus-visible:ring-destructive")}
            />
            {errors[`${key}_sales_var`] && <p className="text-[10px] text-destructive font-medium">{errors[`${key}_sales_var`]}</p>}
            <p className="text-[10px] text-muted-foreground">Informe quanto a quantidade vendida poderá aumentar ou diminuir.</p>
          </div>

          <div className="space-y-1.5">
            <div className="flex justify-between items-end">
              <label className="text-[11px] font-bold text-foreground">Preço médio de venda</label>
              <span className={cn("text-[10px] font-medium", sc.price_var === 0 ? "text-muted-foreground" : "text-primary")}>
                {getVarDescription("price_var", sc.price_var)}
              </span>
            </div>
            <Input 
              type="number" 
              value={sc.price_var} 
              onChange={(e) => updateScenario(key, "price_var", e.target.value)}
              className={cn("h-9 text-sm", errors[`${key}_price_var`] && "border-destructive focus-visible:ring-destructive")}
            />
            {errors[`${key}_price_var`] && <p className="text-[10px] text-destructive font-medium">{errors[`${key}_price_var`]}</p>}
            <p className="text-[10px] text-muted-foreground">Informe quanto os preços praticados poderão aumentar ou diminuir.</p>
          </div>

          <div className="space-y-1.5">
            <div className="flex justify-between items-end">
              <label className="text-[11px] font-bold text-foreground">Custos do negócio</label>
              <span className={cn("text-[10px] font-medium", sc.cost_var === 0 ? "text-muted-foreground" : "text-primary")}>
                {getVarDescription("cost_var", sc.cost_var)}
              </span>
            </div>
            <Input 
              type="number" 
              value={sc.cost_var} 
              onChange={(e) => updateScenario(key, "cost_var", e.target.value)}
              className={cn("h-9 text-sm", errors[`${key}_cost_var`] && "border-destructive focus-visible:ring-destructive")}
            />
            {errors[`${key}_cost_var`] && <p className="text-[10px] text-destructive font-medium">{errors[`${key}_cost_var`]}</p>}
            <p className="text-[10px] text-muted-foreground">Informe quanto os custos poderão aumentar ou diminuir.</p>
          </div>
        </div>

        <div className="pt-4 border-t border-border/40 space-y-3">
          <p className="text-[11px] font-bold text-primary flex items-center gap-1.5">
            <Info className="h-3 w-3" />
            {summary}
          </p>
          <div className="grid grid-cols-1 gap-1.5 p-3 bg-muted/30 rounded-lg">
            <div className="flex justify-between text-[10px]">
              <span className="text-muted-foreground">Faturamento:</span>
              <span className="font-bold">{formatCurrency(preview.monthlyRevenue)}</span>
            </div>
            <div className="flex justify-between text-[10px]">
              <span className="text-muted-foreground">Lucro estimado:</span>
              <span className={cn("font-bold", preview.netProfit < 0 ? "text-destructive" : "text-emerald-600")}>
                {formatCurrency(preview.netProfit)}
              </span>
            </div>
            <div className="flex justify-between text-[10px]">
              <span className="text-muted-foreground">Margem líquida:</span>
              <span className="font-bold">{formatPercent(preview.marginPercent)}</span>
            </div>
          </div>
        </div>
      </div>
    );
  };

  const hasErrors = Object.values(errors).some(err => err !== "");

  return (
    <div className="space-y-8">
      <div className="space-y-2">
        <div className="flex items-center gap-2">
          <h3 className="text-sm font-semibold uppercase tracking-wider text-muted-foreground">Simulação de Cenários</h3>
          <TooltipProvider>
            <Tooltip>
              <TooltipTrigger asChild>
                <Button variant="ghost" size="icon" className="h-5 w-5 text-muted-foreground">
                  <Info className="h-4 w-4" />
                </Button>
              </TooltipTrigger>
              <TooltipContent className="max-w-xs space-y-2 p-4">
                <p className="font-bold text-xs uppercase">Como usar os cenários</p>
                <p className="text-xs">Use os percentuais para testar situações diferentes. Valores negativos representam redução. Valores positivos representam aumento. O cenário provável mantém os dados originais.</p>
                <ul className="text-[10px] space-y-1 list-disc pl-4 text-muted-foreground">
                  <li>-20% em vendas = vender 20% menos</li>
                  <li>+5% em preços = vender 5% mais caro</li>
                  <li>+10% em custos = gastar 10% a mais</li>
                </ul>
              </TooltipContent>
            </Tooltip>
          </TooltipProvider>
        </div>
        <p className="text-xs text-muted-foreground">Essa parte serve para testar como o negócio se comporta em três situações diferentes.</p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        {renderScenarioCard(
          "Conservador", 
          "Situação mais difícil", 
          "Simula vendas menores, preços reduzidos ou custos maiores.",
          "Menos vendas, preços menores e custos maiores.",
          "conservador", 
          TrendingDown, 
          "destructive"
        )}
        {renderScenarioCard(
          "Provável", 
          "Situação esperada", 
          "Utiliza os valores informados nas etapas anteriores, sem alterações.",
          "Mantém exatamente a previsão informada.",
          "provavel", 
          Minus, 
          "primary"
        )}
        {renderScenarioCard(
          "Otimista", 
          "Situação mais favorável", 
          "Simula vendas maiores, melhores preços ou redução de custos.",
          "Mais vendas, preços maiores e custos menores.",
          "otimista", 
          TrendingUp, 
          "emerald-600"
        )}
      </div>

      <div className="flex flex-col items-center gap-4 pt-6 border-t border-border/40">
        <div className="flex justify-between w-full">
          <Button variant="outline" onClick={onBack} className="gap-2">
            <ChevronLeft className="h-4 w-4" />
            Voltar
          </Button>
          <Button 
            onClick={() => onNext({ scenarios })} 
            disabled={hasErrors}
            className="gap-2 px-12"
          >
            Comparar os cenários
            <ChevronRight className="h-4 w-4" />
          </Button>
        </div>
        <p className="text-[10px] text-muted-foreground">Veja como cada situação afeta o faturamento, o lucro e o retorno do investimento.</p>
      </div>
    </div>
  );
};

export default CenariosStep;