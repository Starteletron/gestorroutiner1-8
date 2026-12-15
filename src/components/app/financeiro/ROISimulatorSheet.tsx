import { useState, useEffect } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import { Target, Users, TrendingUp, DollarSign, Zap, Percent, Calendar, Calculator } from "lucide-react";

export interface ROISimulationData {
  isApplied: boolean;
  investimentoMensal: number;
  faturamentoPotencialMes: number;
  clientesNovos: number;
  leadsGerados: number;
  periodoMeses: number;
  custoInvestimento: number;
  roiPercentual: number;
}

interface ROISimulatorSheetProps {
  onSimulationChange: (data: ROISimulationData | null) => void;
  currentSimulation: ROISimulationData | null;
  companyId: string;
}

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

const STORAGE_KEY_PREFIX = 'roi-simulator-';

export default function ROISimulatorSheet({ 
  onSimulationChange, 
  currentSimulation,
  companyId 
}: ROISimulatorSheetProps) {
  const [open, setOpen] = useState(false);
  const [roiInputs, setRoiInputs] = useState({
    investimento: 1000,
    custoLead: 15,
    taxaConversao: 10,
    ticketMedio: 500
  });
  const [periodoMeses, setPeriodoMeses] = useState(3);
  const [isApplied, setIsApplied] = useState(false);

  // Carregar dados do localStorage
  useEffect(() => {
    if (companyId) {
      const saved = localStorage.getItem(`${STORAGE_KEY_PREFIX}${companyId}`);
      if (saved) {
        try {
          const parsed = JSON.parse(saved);
          setRoiInputs(parsed.inputs || roiInputs);
          setPeriodoMeses(parsed.periodo || 3);
        } catch (e) {
          console.error("Erro ao carregar dados do simulador", e);
        }
      }
    }
  }, [companyId]);

  // Salvar dados no localStorage quando mudar
  useEffect(() => {
    if (companyId) {
      localStorage.setItem(`${STORAGE_KEY_PREFIX}${companyId}`, JSON.stringify({
        inputs: roiInputs,
        periodo: periodoMeses
      }));
    }
  }, [roiInputs, periodoMeses, companyId]);

  // Sincronizar estado com props externas
  useEffect(() => {
    if (currentSimulation) {
      setIsApplied(currentSimulation.isApplied);
    }
  }, [currentSimulation]);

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

  const handleApplyToggle = (checked: boolean) => {
    setIsApplied(checked);
    if (checked) {
      onSimulationChange({
        isApplied: true,
        investimentoMensal: roiInputs.investimento,
        faturamentoPotencialMes,
        clientesNovos: clientesConvertidosMes,
        leadsGerados: leadsGeradosMes,
        periodoMeses,
        custoInvestimento: roiInputs.investimento,
        roiPercentual: percentualROI
      });
    } else {
      onSimulationChange(null);
    }
  };

  const isPositiveROI = percentualROI > 0;

  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger asChild>
        <Button
          variant={currentSimulation?.isApplied ? "default" : "outline"}
          className={`gap-2 ${currentSimulation?.isApplied ? 'bg-emerald-600 hover:bg-emerald-700 animate-pulse' : ''}`}
        >
          <Calculator className="h-4 w-4" />
          Simulador ROI
          {currentSimulation?.isApplied && (
            <Badge variant="secondary" className="ml-1 bg-emerald-500/20 text-white">
              Ativo
            </Badge>
          )}
        </Button>
      </SheetTrigger>
      <SheetContent className="w-[400px] sm:w-[540px] overflow-y-auto">
        <SheetHeader>
          <SheetTitle className="flex items-center gap-2">
            <Zap className="h-5 w-5 text-primary" />
            Simulador de ROI - Tráfego Pago
          </SheetTitle>
          <SheetDescription>
            Simule o retorno sobre investimento em anúncios e aplique ao dashboard para visualizar o impacto potencial.
          </SheetDescription>
        </SheetHeader>

        <div className="space-y-6 mt-6">
          {/* Toggle de Aplicação */}
          <div className="flex items-center justify-between p-4 rounded-lg bg-muted/50 border">
            <div className="space-y-0.5">
              <Label className="text-base font-medium">Aplicar no Dashboard</Label>
              <p className="text-sm text-muted-foreground">
                Visualize os valores projetados nos indicadores
              </p>
            </div>
            <Switch
              checked={isApplied}
              onCheckedChange={handleApplyToggle}
            />
          </div>

          {isApplied && (
            <div className="p-3 rounded-lg bg-emerald-500/10 border border-emerald-500/30 text-emerald-700 dark:text-emerald-400 text-sm">
              <div className="flex items-center gap-2">
                <TrendingUp className="h-4 w-4" />
                <span className="font-medium">Simulação ativa no dashboard</span>
              </div>
              <p className="mt-1 text-xs opacity-80">
                Os indicadores estão mostrando valores com projeção de +{formatCurrency(faturamentoPotencialMes)}/mês
              </p>
            </div>
          )}

          {/* Seletor de Período */}
          <div className="space-y-2">
            <Label className="text-sm font-medium flex items-center gap-1">
              <Calendar className="h-3.5 w-3.5" />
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
                  className="flex-1"
                >
                  {periodo.label}
                </Button>
              ))}
            </div>
          </div>

          {/* Inputs */}
          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label htmlFor="investimento" className="text-sm font-medium flex items-center gap-1">
                <DollarSign className="h-3.5 w-3.5" />
                Investimento/mês
              </Label>
              <div className="relative">
                <span className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground text-sm">R$</span>
                <Input
                  id="investimento"
                  type="number"
                  value={roiInputs.investimento}
                  onChange={(e) => handleInputChange('investimento', e.target.value)}
                  className="pl-9"
                  min={0}
                  step={100}
                />
              </div>
            </div>

            <div className="space-y-2">
              <Label htmlFor="custoLead" className="text-sm font-medium flex items-center gap-1">
                <Target className="h-3.5 w-3.5" />
                Custo por Lead
              </Label>
              <div className="relative">
                <span className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground text-sm">R$</span>
                <Input
                  id="custoLead"
                  type="number"
                  value={roiInputs.custoLead}
                  onChange={(e) => handleInputChange('custoLead', e.target.value)}
                  className="pl-9"
                  min={0.01}
                  step={1}
                />
              </div>
            </div>

            <div className="space-y-2">
              <Label htmlFor="taxaConversao" className="text-sm font-medium flex items-center gap-1">
                <Percent className="h-3.5 w-3.5" />
                Taxa de Conversão
              </Label>
              <div className="relative">
                <Input
                  id="taxaConversao"
                  type="number"
                  value={roiInputs.taxaConversao}
                  onChange={(e) => handleInputChange('taxaConversao', e.target.value)}
                  className="pr-8"
                  min={0}
                  max={100}
                  step={1}
                />
                <span className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground text-sm">%</span>
              </div>
            </div>

            <div className="space-y-2">
              <Label htmlFor="ticketMedio" className="text-sm font-medium flex items-center gap-1">
                <DollarSign className="h-3.5 w-3.5" />
                Ticket Médio
              </Label>
              <div className="relative">
                <span className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground text-sm">R$</span>
                <Input
                  id="ticketMedio"
                  type="number"
                  value={roiInputs.ticketMedio}
                  onChange={(e) => handleInputChange('ticketMedio', e.target.value)}
                  className="pl-9"
                  min={0}
                  step={50}
                />
              </div>
            </div>
          </div>

          {/* Resultados */}
          <div className="pt-4 border-t">
            <div className="flex items-center justify-between mb-3">
              <p className="text-sm font-medium text-muted-foreground uppercase tracking-wide">
                Resultados em {periodoMeses} meses
              </p>
              <Badge variant="secondary" className="text-xs">
                Investimento: {formatCurrency(investimentoTotal)}
              </Badge>
            </div>
            
            <div className="grid grid-cols-2 gap-3">
              <div className="p-3 rounded-lg bg-muted/50 border">
                <div className="flex items-center gap-2 mb-1">
                  <Target className="h-3.5 w-3.5 text-chart-1" />
                  <span className="text-xs font-medium text-muted-foreground">Leads</span>
                </div>
                <p className="text-xl font-bold" style={{ color: 'hsl(var(--chart-1))' }}>
                  {Math.floor(leadsGeradosTotal)}
                </p>
                <p className="text-xs text-muted-foreground">
                  ~{Math.floor(leadsGeradosMes)}/mês
                </p>
              </div>

              <div className="p-3 rounded-lg bg-muted/50 border">
                <div className="flex items-center gap-2 mb-1">
                  <Users className="h-3.5 w-3.5 text-chart-2" />
                  <span className="text-xs font-medium text-muted-foreground">Clientes</span>
                </div>
                <p className="text-xl font-bold" style={{ color: 'hsl(var(--chart-2))' }}>
                  {clientesConvertidosTotal.toFixed(1)}
                </p>
                <p className="text-xs text-muted-foreground">
                  ~{clientesConvertidosMes.toFixed(1)}/mês
                </p>
              </div>

              <div className="p-3 rounded-lg bg-muted/50 border">
                <div className="flex items-center gap-2 mb-1">
                  <DollarSign className="h-3.5 w-3.5 text-primary" />
                  <span className="text-xs font-medium text-muted-foreground">Faturamento</span>
                </div>
                <p className="text-xl font-bold text-primary">
                  {formatCurrency(faturamentoPotencialTotal)}
                </p>
                <p className="text-xs text-muted-foreground">
                  ~{formatCurrency(faturamentoPotencialMes)}/mês
                </p>
              </div>

              <div className={`p-3 rounded-lg border ${isPositiveROI ? 'bg-emerald-500/10 border-emerald-500/30' : 'bg-destructive/10 border-destructive/30'}`}>
                <div className="flex items-center gap-2 mb-1">
                  <TrendingUp className={`h-3.5 w-3.5 ${isPositiveROI ? 'text-emerald-600' : 'text-destructive'}`} />
                  <span className="text-xs font-medium text-muted-foreground">ROI</span>
                </div>
                <p className={`text-xl font-bold ${isPositiveROI ? 'text-emerald-600' : 'text-destructive'}`}>
                  {percentualROI.toFixed(0)}%
                </p>
                <p className={`text-xs ${isPositiveROI ? 'text-emerald-600/80' : 'text-destructive/80'}`}>
                  {isPositiveROI ? '+' : ''}{formatCurrency(lucroROI)}
                </p>
              </div>
            </div>
          </div>

          {/* Botão de ação */}
          <div className="pt-4 border-t">
            <Button 
              className="w-full" 
              variant={isApplied ? "outline" : "default"}
              onClick={() => handleApplyToggle(!isApplied)}
            >
              {isApplied ? (
                <>
                  <TrendingUp className="h-4 w-4 mr-2" />
                  Remover Simulação do Dashboard
                </>
              ) : (
                <>
                  <Zap className="h-4 w-4 mr-2" />
                  Aplicar Simulação ao Dashboard
                </>
              )}
            </Button>
          </div>
        </div>
      </SheetContent>
    </Sheet>
  );
}
