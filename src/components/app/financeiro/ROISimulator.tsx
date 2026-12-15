import { useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Target, Users, TrendingUp, DollarSign, Zap, Percent, Calendar } from "lucide-react";

const formatCurrency = (value: number) => {
  return new Intl.NumberFormat('pt-BR', {
    style: 'currency',
    currency: 'BRL'
  }).format(value);
};

const periodos = [
  { value: 3, label: '3 meses' },
  { value: 6, label: '6 meses' },
  { value: 12, label: '12 meses' },
];

export default function ROISimulator() {
  const [roiInputs, setRoiInputs] = useState({
    investimento: 1000,
    custoLead: 15,
    taxaConversao: 10,
    ticketMedio: 500
  });
  const [periodoMeses, setPeriodoMeses] = useState(3);

  // Cálculos derivados (por mês)
  const leadsGeradosMes = roiInputs.custoLead > 0 
    ? roiInputs.investimento / roiInputs.custoLead 
    : 0;
  const clientesConvertidosMes = leadsGeradosMes * (roiInputs.taxaConversao / 100);
  const faturamentoPotencialMes = clientesConvertidosMes * roiInputs.ticketMedio;

  // Cálculos para o período selecionado
  const investimentoTotal = roiInputs.investimento * periodoMeses;
  const leadsGeradosTotal = leadsGeradosMes * periodoMeses;
  const clientesConvertidosTotal = clientesConvertidosMes * periodoMeses;
  const faturamentoPotencialTotal = faturamentoPotencialMes * periodoMeses;
  const lucroROI = faturamentoPotencialTotal - investimentoTotal;
  const percentualROI = investimentoTotal > 0 
    ? ((faturamentoPotencialTotal - investimentoTotal) / investimentoTotal) * 100 
    : 0;

  const handleInputChange = (field: keyof typeof roiInputs, value: string) => {
    const numValue = parseFloat(value.replace(/[^\d.,]/g, '').replace(',', '.')) || 0;
    setRoiInputs(prev => ({ ...prev, [field]: numValue }));
  };

  const isPositiveROI = percentualROI > 0;

  return (
    <Card className="shadow-sm border-primary/30 bg-gradient-to-br from-primary/10 via-primary/5 to-transparent">
      <CardHeader className="pb-4">
        <div className="flex items-center justify-between flex-wrap gap-2">
          <CardTitle className="text-lg flex items-center gap-2">
            <Zap className="h-5 w-5 text-primary" />
            Simulador de ROI - Tráfego Pago
          </CardTitle>
          <Badge variant="outline" className="text-xs font-normal border-primary/50 text-primary">
            Simulação em tempo real
          </Badge>
        </div>
        <p className="text-sm text-muted-foreground">
          Simule o retorno sobre investimento em anúncios e veja o impacto potencial no faturamento
        </p>
      </CardHeader>
      <CardContent className="space-y-6">
        {/* Seletor de Período */}
        <div className="space-y-2">
          <Label className="text-xs font-medium flex items-center gap-1">
            <Calendar className="h-3 w-3" />
            Período de Investimento
          </Label>
          <div className="flex gap-2">
            {periodos.map((periodo) => (
              <Button
                key={periodo.value}
                type="button"
                variant={periodoMeses === periodo.value ? "default" : "outline"}
                size="sm"
                onClick={() => setPeriodoMeses(periodo.value)}
                className={periodoMeses === periodo.value 
                  ? "flex-1" 
                  : "flex-1 border-primary/20 hover:border-primary/50"
                }
              >
                {periodo.label}
              </Button>
            ))}
          </div>
        </div>

        {/* Inputs */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          <div className="space-y-2">
            <Label htmlFor="investimento" className="text-xs font-medium flex items-center gap-1">
              <DollarSign className="h-3 w-3" />
              Investimento/mês
            </Label>
            <div className="relative">
              <span className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground text-sm">R$</span>
              <Input
                id="investimento"
                type="number"
                value={roiInputs.investimento}
                onChange={(e) => handleInputChange('investimento', e.target.value)}
                className="pl-9 bg-background/50 border-primary/20 focus:border-primary"
                min={0}
                step={100}
              />
            </div>
          </div>

          <div className="space-y-2">
            <Label htmlFor="custoLead" className="text-xs font-medium flex items-center gap-1">
              <Target className="h-3 w-3" />
              Custo por Lead
            </Label>
            <div className="relative">
              <span className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground text-sm">R$</span>
              <Input
                id="custoLead"
                type="number"
                value={roiInputs.custoLead}
                onChange={(e) => handleInputChange('custoLead', e.target.value)}
                className="pl-9 bg-background/50 border-primary/20 focus:border-primary"
                min={0.01}
                step={1}
              />
            </div>
          </div>

          <div className="space-y-2">
            <Label htmlFor="taxaConversao" className="text-xs font-medium flex items-center gap-1">
              <Percent className="h-3 w-3" />
              Taxa de Conversão
            </Label>
            <div className="relative">
              <Input
                id="taxaConversao"
                type="number"
                value={roiInputs.taxaConversao}
                onChange={(e) => handleInputChange('taxaConversao', e.target.value)}
                className="pr-8 bg-background/50 border-primary/20 focus:border-primary"
                min={0}
                max={100}
                step={1}
              />
              <span className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground text-sm">%</span>
            </div>
          </div>

          <div className="space-y-2">
            <Label htmlFor="ticketMedio" className="text-xs font-medium flex items-center gap-1">
              <DollarSign className="h-3 w-3" />
              Ticket Médio
            </Label>
            <div className="relative">
              <span className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground text-sm">R$</span>
              <Input
                id="ticketMedio"
                type="number"
                value={roiInputs.ticketMedio}
                onChange={(e) => handleInputChange('ticketMedio', e.target.value)}
                className="pl-9 bg-background/50 border-primary/20 focus:border-primary"
                min={0}
                step={50}
              />
            </div>
          </div>
        </div>

        {/* Resultados */}
        <div className="pt-4 border-t border-border/50">
          <div className="flex items-center justify-between mb-3">
            <p className="text-xs font-medium text-muted-foreground uppercase tracking-wide">
              Resultados em {periodoMeses} meses
            </p>
            <Badge variant="secondary" className="text-xs">
              Investimento total: {formatCurrency(investimentoTotal)}
            </Badge>
          </div>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            <div className="p-4 rounded-xl bg-background/60 border border-border/50">
              <div className="flex items-center gap-2 mb-2">
                <div className="p-1.5 rounded-full bg-chart-1/20">
                  <Target className="h-3.5 w-3.5 text-chart-1" />
                </div>
                <span className="text-xs font-medium text-muted-foreground">Leads Gerados</span>
              </div>
              <p className="text-2xl font-bold" style={{ color: 'hsl(var(--chart-1))' }}>
                {Math.floor(leadsGeradosTotal)}
              </p>
              <p className="text-xs text-muted-foreground mt-1">
                ~{Math.floor(leadsGeradosMes)}/mês
              </p>
            </div>

            <div className="p-4 rounded-xl bg-background/60 border border-border/50">
              <div className="flex items-center gap-2 mb-2">
                <div className="p-1.5 rounded-full bg-chart-2/20">
                  <Users className="h-3.5 w-3.5 text-chart-2" />
                </div>
                <span className="text-xs font-medium text-muted-foreground">Clientes</span>
              </div>
              <p className="text-2xl font-bold" style={{ color: 'hsl(var(--chart-2))' }}>
                {clientesConvertidosTotal.toFixed(1)}
              </p>
              <p className="text-xs text-muted-foreground mt-1">
                ~{clientesConvertidosMes.toFixed(1)}/mês
              </p>
            </div>

            <div className="p-4 rounded-xl bg-background/60 border border-border/50">
              <div className="flex items-center gap-2 mb-2">
                <div className="p-1.5 rounded-full bg-primary/20">
                  <DollarSign className="h-3.5 w-3.5 text-primary" />
                </div>
                <span className="text-xs font-medium text-muted-foreground">Faturamento</span>
              </div>
              <p className="text-2xl font-bold text-primary">
                {formatCurrency(faturamentoPotencialTotal)}
              </p>
              <p className="text-xs text-muted-foreground mt-1">
                ~{formatCurrency(faturamentoPotencialMes)}/mês
              </p>
            </div>

            <div className={`p-4 rounded-xl border ${isPositiveROI ? 'bg-emerald-500/10 border-emerald-500/30' : 'bg-destructive/10 border-destructive/30'}`}>
              <div className="flex items-center gap-2 mb-2">
                <div className={`p-1.5 rounded-full ${isPositiveROI ? 'bg-emerald-500/20' : 'bg-destructive/20'}`}>
                  <TrendingUp className={`h-3.5 w-3.5 ${isPositiveROI ? 'text-emerald-600' : 'text-destructive'}`} />
                </div>
                <span className="text-xs font-medium text-muted-foreground">ROI</span>
              </div>
              <p className={`text-2xl font-bold ${isPositiveROI ? 'text-emerald-600' : 'text-destructive'}`}>
                {percentualROI.toFixed(0)}%
              </p>
              <p className={`text-xs mt-1 ${isPositiveROI ? 'text-emerald-600/80' : 'text-destructive/80'}`}>
                {isPositiveROI ? '+' : ''}{formatCurrency(lucroROI)}
              </p>
            </div>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
