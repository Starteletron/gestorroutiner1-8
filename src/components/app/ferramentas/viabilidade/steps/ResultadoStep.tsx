import React, { useState } from "react";
import { Button } from "@/components/ui/button";
import { ChevronLeft, FileDown, Presentation, CheckCircle2, AlertTriangle, XCircle, Info, Calculator, TrendingUp, Landmark } from "lucide-react";
import { ViabilityAnalysis } from "@/hooks/use-viabilidade";
import { calculateViability, getViabilityStatus } from "@/lib/viabilidade-engine";
import { cn } from "@/lib/utils";
import { MemoriaCalculoDialog } from "../dialogs/MemoriaCalculoDialog";
import { toast } from "sonner";
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  Cell,
} from 'recharts';
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

interface ResultadoStepProps {
  data: ViabilityAnalysis;
  onBack: () => void;
}

const ResultadoStep = ({ data, onBack }: ResultadoStepProps) => {
  const [activeTab, setActiveTab] = useState("financeiro");
  const [showMemoria, setShowMemoria] = useState(false);
  
  const results = calculateViability(data, 'provavel');
  const resultsConservador = calculateViability(data, 'conservador');
  const resultsOtimista = calculateViability(data, 'otimista');
  const status = getViabilityStatus(results);

  const handleExportPDF = () => {
    toast.success("Gerando relatório PDF personalizado...", {
      description: "Isso pode levar alguns segundos."
    });
    // Aqui entrará a lógica de geração de PDF no futuro
  };

  const handleOpenPresentation = () => {
    toast.info("Abrindo modo apresentação...", {
      description: "O dashboard será expandido para tela cheia."
    });
    if (document.documentElement.requestFullscreen) {
      document.documentElement.requestFullscreen();
    }
  };

  const generateParecer = () => {
    if (results.netProfit <= 0) return "A análise indica inviabilidade nas condições atuais, com prejuízo mensal estimado. Recomenda-se revisar a estrutura de custos ou o volume de vendas projetado.";
    if (results.marginPercent < 10) return "O negócio é viável, mas apresenta uma margem de lucro baixa. Atenção redobrada ao controle de custos variáveis.";
    if (results.paybackMonths > 24) return "Viabilidade confirmada, porém com tempo de retorno superior a 2 anos. Avalie se o capital investido tem custo de oportunidade compatível.";
    return "O projeto apresenta excelentes indicadores de viabilidade, com margem saudável e tempo de retorno atrativo.";
  };

  const parecer = generateParecer();

  const comparisonData = [
    { name: 'Conservador', lucro: resultsConservador.netProfit, receita: resultsConservador.monthlyRevenue, payback: resultsConservador.paybackMonths === Infinity ? 0 : resultsConservador.paybackMonths },
    { name: 'Provável', lucro: results.netProfit, receita: results.monthlyRevenue, payback: results.paybackMonths === Infinity ? 0 : results.paybackMonths },
    { name: 'Otimista', lucro: resultsOtimista.netProfit, receita: resultsOtimista.monthlyRevenue, payback: resultsOtimista.paybackMonths === Infinity ? 0 : resultsOtimista.paybackMonths },
  ];

  const chartData = [
    { name: 'Receita', value: results.monthlyRevenue, fill: 'hsl(var(--primary))' },
    { name: 'Custos Variáveis', value: results.monthlyVariableCosts, fill: '#f43f5e' },
    { name: 'Custos Fixos', value: results.monthlyFixedCosts, fill: '#f59e0b' },
    { name: 'Lucro Líquido', value: results.netProfit, fill: '#10b981' },
  ];

  const COLORS = ['#3b82f6', '#f43f5e', '#f59e0b'];

  const getStatusIcon = (iconName: string) => {
    switch (iconName) {
      case 'XCircle': return <XCircle className="h-5 w-5" />;
      case 'AlertTriangle': return <AlertTriangle className="h-5 w-5" />;
      case 'Info': return <Info className="h-5 w-5" />;
      default: return <CheckCircle2 className="h-5 w-5" />;
    }
  };

  const getStatusColors = (color: string) => {
    switch (color) {
      case 'destructive': return 'bg-destructive/10 text-destructive border-destructive/20';
      case 'amber-500': return 'bg-amber-500/10 text-amber-500 border-amber-500/20';
      case 'primary': return 'bg-primary/10 text-primary border-primary/20';
      default: return 'bg-emerald-500/10 text-emerald-600 border-emerald-500/20';
    }
  };

  return (
    <div className="space-y-8 animate-in fade-in duration-1000">
      <div className="flex items-center justify-between p-6 bg-card border border-border/40 rounded-2xl">
        <div className="space-y-1">
          <h2 className="text-2xl font-bold tracking-tight">Análise de Viabilidade</h2>
          <p className="text-xs text-muted-foreground uppercase tracking-widest font-medium">Projeto: {data.project_name}</p>
        </div>
        <div className={`flex items-center gap-2 px-4 py-2 rounded-full border ${getStatusColors(status.color)}`}>
          {getStatusIcon(status.icon)}
          <span className="font-bold text-sm">{status.label}</span>
        </div>
      </div>

      <Tabs defaultValue="financeiro" className="w-full" onValueChange={setActiveTab}>
        <TabsList className="grid w-full grid-cols-2 max-w-md mx-auto mb-8">
          <TabsTrigger value="financeiro" className="gap-2">
            <TrendingUp className="h-4 w-4" />
            Dashboard Financeiro
          </TabsTrigger>
          <TabsTrigger value="fiscal" className="gap-2">
            <Landmark className="h-4 w-4" />
            Dashboard Fiscal
          </TabsTrigger>
        </TabsList>

        <TabsContent value="financeiro" className="space-y-8 mt-0 border-none p-0 focus-visible:ring-0">
          <div className="grid grid-cols-1 md:grid-cols-4 gap-6">
            <div className="p-6 bg-card border border-border/40 rounded-2xl space-y-2">
              <p className="text-[10px] uppercase font-bold text-muted-foreground">Investimento Necessário</p>
              <p className="text-xl font-bold">R$ {results.totalInvestment.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}</p>
            </div>
            <div className="p-6 bg-card border border-border/40 rounded-2xl space-y-2">
              <p className="text-[10px] uppercase font-bold text-muted-foreground">Faturamento Mensal</p>
              <p className="text-xl font-bold">R$ {results.monthlyRevenue.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}</p>
            </div>
            <div className="p-6 bg-card border border-border/40 rounded-2xl space-y-2">
              <p className="text-[10px] uppercase font-bold text-muted-foreground">Lucro Líquido Mensal</p>
              <p className={`text-xl font-bold ${results.netProfit < 0 ? 'text-destructive' : 'text-emerald-600'}`}>
                R$ {results.netProfit.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
              </p>
            </div>
            <div className="p-6 bg-card border border-border/40 rounded-2xl space-y-2">
              <p className="text-[10px] uppercase font-bold text-muted-foreground">Prazo de Retorno</p>
              <p className="text-xl font-bold">
                {results.paybackMonths === Infinity ? "Não calculável" : `${Math.ceil(results.paybackMonths)} meses`}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            <div className="p-5 bg-primary/5 border border-primary/10 rounded-xl">
              <p className="text-[10px] uppercase font-bold text-primary">Ponto de Equilíbrio</p>
              <p className="text-lg font-bold">R$ {results.breakEvenPoint.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}</p>
              <p className="text-[9px] text-muted-foreground mt-1 italic">Venda mínima mensal para cobrir gastos</p>
            </div>
            <div className="p-5 bg-primary/5 border border-primary/10 rounded-xl">
              <p className="text-[10px] uppercase font-bold text-primary">Margem Líquida</p>
              <p className="text-lg font-bold">{results.marginPercent.toFixed(1)}%</p>
              <p className="text-[9px] text-muted-foreground mt-1 italic">Percentual de lucro sobre a receita</p>
            </div>
            <div className="p-5 bg-primary/5 border border-primary/10 rounded-xl">
              <p className="text-[10px] uppercase font-bold text-primary">Diferença de Capital</p>
              <p className={`text-lg font-bold ${results.capitalNeeded > 0 ? 'text-destructive' : 'text-emerald-600'}`}>
                R$ {Math.abs(results.capitalNeeded).toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
              </p>
              <p className="text-[9px] text-muted-foreground mt-1 italic">
                {results.capitalNeeded > 0 ? "Valor adicional necessário" : "Excedente de capital"}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
            <div className="p-8 bg-card border border-border/40 rounded-2xl space-y-6">
              <h3 className="text-sm font-semibold uppercase tracking-wider text-muted-foreground">Demonstrativo Financeiro</h3>
              <div className="h-[300px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={chartData}>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="hsl(var(--border))" />
                    <XAxis dataKey="name" fontSize={10} tickLine={false} axisLine={false} />
                    <YAxis fontSize={10} tickLine={false} axisLine={false} tickFormatter={(v) => `R$ ${v / 1000}k`} />
                    <Tooltip 
                      cursor={{ fill: 'transparent' }}
                      content={({ active, payload }) => {
                        if (active && payload && payload.length) {
                          return (
                            <div className="bg-background border border-border p-3 rounded-lg shadow-xl text-xs">
                              <p className="font-bold">{payload[0].payload.name}</p>
                              <p className="text-primary font-mono">R$ {payload[0].value?.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}</p>
                            </div>
                          );
                        }
                        return null;
                      }}
                    />
                    <Bar dataKey="value" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="p-8 bg-card border border-border/40 rounded-2xl space-y-6">
              <h3 className="text-sm font-semibold uppercase tracking-wider text-muted-foreground">Comparativo de Cenários (Lucro)</h3>
              <div className="h-[300px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={comparisonData}>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="hsl(var(--border))" />
                    <XAxis dataKey="name" fontSize={10} tickLine={false} axisLine={false} />
                    <YAxis fontSize={10} tickLine={false} axisLine={false} tickFormatter={(v) => `R$ ${v / 1000}k`} />
                    <Tooltip 
                      cursor={{ fill: 'transparent' }}
                      content={({ active, payload }) => {
                        if (active && payload && payload.length) {
                          return (
                            <div className="bg-background border border-border p-3 rounded-lg shadow-xl text-xs">
                              <p className="font-bold">{payload[0].payload.name}</p>
                              <p className="text-emerald-600 font-mono">Lucro: R$ {payload[0].value?.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}</p>
                              <p className="text-primary font-mono text-[10px]">Receita: R$ {payload[0].payload.receita.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}</p>
                            </div>
                          );
                        }
                        return null;
                      }}
                    />
                    <Bar dataKey="lucro" radius={[4, 4, 0, 0]}>
                      {comparisonData.map((entry, index) => (
                        <Cell key={`cell-${index}`} fill={entry.lucro < 0 ? '#f43f5e' : (index === 1 ? 'hsl(var(--primary))' : '#10b981')} />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
            <div className="p-8 bg-card border border-border/40 rounded-2xl space-y-4">
              <h3 className="text-sm font-semibold uppercase tracking-wider text-muted-foreground">Parecer da Consultoria</h3>
              <div className="p-4 bg-primary/5 rounded-xl border border-primary/10">
                <p className="text-sm leading-relaxed">{parecer}</p>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-4">
                 <div className="p-3 border border-border/40 rounded-lg">
                    <p className="text-[10px] uppercase font-bold text-muted-foreground mb-1">Ponto de Equilíbrio (Provável)</p>
                    <p className="text-sm font-bold font-mono">R$ {results.breakEvenPoint.toLocaleString('pt-BR', { maximumFractionDigits: 0 })}</p>
                 </div>
                 <div className="p-3 border border-border/40 rounded-lg">
                    <p className="text-[10px] uppercase font-bold text-muted-foreground mb-1">Prazo Payback (Provável)</p>
                    <p className="text-sm font-bold font-mono">{results.paybackMonths === Infinity ? "N/A" : `${Math.ceil(results.paybackMonths)} meses`}</p>
                 </div>
              </div>
            </div>

            <div className="p-8 bg-card border border-border/40 rounded-2xl space-y-4">
              <h3 className="text-sm font-semibold uppercase tracking-wider text-muted-foreground">Resumo dos Cenários</h3>
              <div className="space-y-3">
                {comparisonData.map((item, idx) => (
                  <div key={idx} className="flex items-center justify-between p-3 rounded-lg bg-muted/30 border border-border/40">
                    <div>
                      <p className="text-xs font-bold">{item.name}</p>
                      <p className="text-[10px] text-muted-foreground">Receita: {item.receita.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}</p>
                    </div>
                    <div className="text-right">
                      <p className={cn("text-xs font-bold", item.lucro < 0 ? "text-destructive" : "text-emerald-600")}>
                        {item.lucro.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}
                      </p>
                      <p className="text-[10px] text-muted-foreground">Payback: {item.payback === 0 ? 'N/A' : `${Math.ceil(item.payback)} meses`}</p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </TabsContent>

        <TabsContent value="fiscal" className="space-y-8 mt-0 border-none p-0 focus-visible:ring-0">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            <div className="p-6 bg-card border border-border/40 rounded-2xl space-y-2">
              <p className="text-[10px] uppercase font-bold text-muted-foreground">Regime Tributário</p>
              <p className="text-xl font-bold uppercase">{(data.tax_regime || 'simples_nacional').replace('_', ' ')}</p>
            </div>
            <div className="p-6 bg-card border border-border/40 rounded-2xl space-y-2">
              <p className="text-[10px] uppercase font-bold text-muted-foreground">Carga Tributária Efetiva</p>
              <p className="text-xl font-bold text-amber-600">
                {results.monthlyRevenue > 0 ? ((results.taxes / results.monthlyRevenue) * 100).toFixed(2) : "0.00"}%
              </p>
            </div>
            <div className="p-6 bg-card border border-border/40 rounded-2xl space-y-2">
              <p className="text-[10px] uppercase font-bold text-muted-foreground">Total Impostos Mensal</p>
              <p className="text-xl font-bold text-destructive">
                R$ {results.taxes.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
              </p>
            </div>
          </div>

          <div className="p-8 bg-card border border-border/40 rounded-2xl space-y-6">
            <h3 className="text-sm font-semibold uppercase tracking-wider text-muted-foreground">Detalhamento de Impostos (Simulação)</h3>
            <div className="space-y-4">
              <div className="flex justify-between items-center p-4 border-b border-border/40">
                <span className="text-sm font-medium">Impostos sobre Vendas (DAS/ICMS/ISS)</span>
                <span className="font-mono font-bold">R$ {(results.taxes * 0.7).toLocaleString('pt-BR', { minimumFractionDigits: 2 })}</span>
              </div>
              <div className="flex justify-between items-center p-4 border-b border-border/40">
                <span className="text-sm font-medium">Encargos sobre Folha (FGTS/INSS/IRRF)</span>
                <span className="font-mono font-bold">R$ {(results.taxes * 0.2).toLocaleString('pt-BR', { minimumFractionDigits: 2 })}</span>
              </div>
              <div className="flex justify-between items-center p-4 border-b border-border/40">
                <span className="text-sm font-medium">Outras Taxas e Contribuições</span>
                <span className="font-mono font-bold">R$ {(results.taxes * 0.1).toLocaleString('pt-BR', { minimumFractionDigits: 2 })}</span>
              </div>
              <div className="flex justify-between items-center p-4 bg-muted/30 rounded-lg">
                <span className="text-sm font-bold">Custo Fiscal Total Estimado</span>
                <span className="font-mono font-bold text-destructive">R$ {results.taxes.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}</span>
              </div>
            </div>
            
            <div className="mt-8 p-6 bg-amber-500/5 border border-amber-500/20 rounded-xl space-y-3">
              <div className="flex items-center gap-2 text-amber-600">
                <AlertTriangle className="h-5 w-5" />
                <h4 className="font-bold text-sm">Observação Importante</h4>
              </div>
              <p className="text-xs leading-relaxed text-muted-foreground">
                Os valores fiscais apresentados são estimativas baseadas no regime {(data.tax_regime || 'simples_nacional').replace('_', ' ')} informado. 
                Para uma análise tributária definitiva, consulte o departamento fiscal da Contabilidade para verificar 
                possíveis benefícios fiscais, isenções ou substituições tributárias específicas para o seu CNAE.
              </p>
            </div>
          </div>
        </TabsContent>
      </Tabs>

      <div className="flex justify-between pt-6 border-t border-border/40">
        <Button variant="outline" onClick={onBack} className="gap-2">
          <ChevronLeft className="h-4 w-4" />
          Voltar para Cenários
        </Button>
        <div className="flex gap-3">
          <Button variant="outline" className="gap-2" onClick={() => setShowMemoria(true)}>
            <Calculator className="h-4 w-4" />
            Memória de Cálculo
          </Button>
          <Button variant="outline" className="gap-2" onClick={handleOpenPresentation}>
            <Presentation className="h-4 w-4" />
            Apresentação
          </Button>
          <Button className="gap-2" onClick={handleExportPDF}>
            <FileDown className="h-4 w-4" />
            Exportar PDF
          </Button>
        </div>
      </div>

      <MemoriaCalculoDialog 
        open={showMemoria} 
        onOpenChange={setShowMemoria} 
        data={data}
        results={results}
      />
    </div>
  );
};

export default ResultadoStep;