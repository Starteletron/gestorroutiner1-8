import { useState, useEffect } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { toast } from "sonner";
import {
  Target,
  TrendingUp,
  DollarSign,
  Users,
  Percent,
  Wallet,
  Save,
  CheckCircle2,
  AlertTriangle,
  Info,
  Receipt,
  FileText
} from "lucide-react";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { Textarea } from "@/components/ui/textarea";
import PendencyPaymentPlanner from "./PendencyPaymentPlanner";
import ActionPlan5W2H from "./ActionPlan5W2H";

interface PlanejamentoEstrategicoTabProps {
  companyId: string;
}

interface FinancialGoal {
  id: string;
  company_id: string;
  goal_type: string;
  target_value: number;
  period: string;
  ano_mes: string | null;
  notes: string | null;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

interface GoalConfig {
  type: string;
  label: string;
  description: string;
  icon: React.ReactNode;
  suffix: string;
  category: "receita" | "margem" | "cliente" | "limite";
  placeholder: string;
}

const GOAL_CONFIGS: GoalConfig[] = [
  {
    type: "capital_de_giro",
    label: "Capital de Giro",
    description: "Valor disponível para operações (caixa + recursos imediatos)",
    icon: <Wallet className="h-4 w-4" />,
    suffix: "R$",
    category: "receita",
    placeholder: "50000"
  },
  {
    type: "faturamento_diario",
    label: "Faturamento Diário",
    description: "Meta de receita bruta diária (mensal e anual são calculados automaticamente)",
    icon: <DollarSign className="h-4 w-4" />,
    suffix: "R$",
    category: "receita",
    placeholder: "1000"
  },
  {
    type: "margem_bruta",
    label: "Margem Bruta",
    description: "Percentual de margem sobre receita",
    icon: <Percent className="h-4 w-4" />,
    suffix: "%",
    category: "margem",
    placeholder: "20"
  },
  {
    type: "margem_liquida",
    label: "Margem Líquida",
    description: "Percentual de lucro líquido",
    icon: <Percent className="h-4 w-4" />,
    suffix: "%",
    category: "margem",
    placeholder: "15"
  },
  {
    type: "custo_aquisicao_cliente",
    label: "Custo de Aquisição (CAC)",
    description: "Custo médio para adquirir um cliente",
    icon: <Users className="h-4 w-4" />,
    suffix: "R$",
    category: "cliente",
    placeholder: "150"
  },
  {
    type: "ticket_medio",
    label: "Ticket Médio",
    description: "Valor médio por venda/cliente",
    icon: <Wallet className="h-4 w-4" />,
    suffix: "R$",
    category: "cliente",
    placeholder: "500"
  },
  {
    type: "lifetime_value",
    label: "Lifetime Value (LTV)",
    description: "Valor total do cliente ao longo do tempo",
    icon: <TrendingUp className="h-4 w-4" />,
    suffix: "R$",
    category: "cliente",
    placeholder: "2500"
  },
  {
    type: "limite_despesas_fixas",
    label: "Limite Despesas Fixas",
    description: "Teto máximo para despesas fixas mensais",
    icon: <AlertTriangle className="h-4 w-4" />,
    suffix: "R$",
    category: "limite",
    placeholder: "10000"
  },
  {
    type: "limite_custo_pessoal",
    label: "Limite Custo com Pessoal",
    description: "Percentual máximo da receita para pessoal",
    icon: <Users className="h-4 w-4" />,
    suffix: "%",
    category: "limite",
    placeholder: "30"
  }
];

const CATEGORY_LABELS = {
  receita: { label: "Metas de Receita", icon: <DollarSign className="h-5 w-5" /> },
  margem: { label: "Metas de Margem", icon: <Percent className="h-5 w-5" /> },
  cliente: { label: "Métricas de Cliente", icon: <Users className="h-5 w-5" /> },
  limite: { label: "Limites Operacionais", icon: <AlertTriangle className="h-5 w-5" /> }
};

const formatCurrency = (value: number) => {
  return new Intl.NumberFormat('pt-BR', {
    style: 'currency',
    currency: 'BRL'
  }).format(value);
};

export default function PlanejamentoEstrategicoTab({ companyId }: PlanejamentoEstrategicoTabProps) {
  const queryClient = useQueryClient();
  const [localGoals, setLocalGoals] = useState<Record<string, { value: string; notes: string; isActive: boolean }>>({});
  const [hasChanges, setHasChanges] = useState(false);
  const [strategicNote, setStrategicNote] = useState("");
  const [hasNoteChanges, setHasNoteChanges] = useState(false);

  // Buscar dados da empresa
  const { data: company } = useQuery({
    queryKey: ["company-info", companyId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("companies")
        .select("razao_social, nome_fantasia")
        .eq("id", companyId)
        .single();

      if (error) throw error;
      return data;
    }
  });

  const companyName = company?.nome_fantasia || company?.razao_social || "Empresa";

  // Buscar metas existentes
  const { data: goals = [], isLoading } = useQuery({
    queryKey: ["company-financial-goals", companyId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("company_financial_goals")
        .select("*")
        .eq("company_id", companyId)
        .eq("is_active", true);

      if (error) throw error;
      return data as FinancialGoal[];
    }
  });

  // Buscar nota estratégica existente
  const { data: existingNote } = useQuery({
    queryKey: ["company-strategic-note", companyId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("company_strategic_notes")
        .select("*")
        .eq("company_id", companyId)
        .maybeSingle();

      if (error) throw error;
      return data;
    }
  });

  // Inicializar nota quando carregar
  useEffect(() => {
    if (existingNote) {
      setStrategicNote(existingNote.conteudo || "");
    }
  }, [existingNote]);

  // Mutation para salvar nota estratégica
  const saveNoteMutation = useMutation({
    mutationFn: async () => {
      if (existingNote) {
        const { error } = await supabase
          .from("company_strategic_notes")
          .update({ conteudo: strategicNote })
          .eq("id", existingNote.id);
        if (error) throw error;
      } else {
        const { error } = await supabase
          .from("company_strategic_notes")
          .insert({
            company_id: companyId,
            conteudo: strategicNote
          });
        if (error) throw error;
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["company-strategic-note", companyId] });
      toast.success("Plano estratégico salvo!");
      setHasNoteChanges(false);
    },
    onError: (error) => {
      console.error("Erro ao salvar nota:", error);
      toast.error("Erro ao salvar. Tente novamente.");
    }
  });

  // Inicializar valores locais apenas quando goals mudar e não estiver vazio
  useEffect(() => {
    // Apenas inicializar se goals mudou de verdade (comparar IDs)
    const goalsIds = goals.map(g => g.id).join(',');
    
    const initial: Record<string, { value: string; notes: string; isActive: boolean }> = {};
    GOAL_CONFIGS.forEach(config => {
      const existing = goals.find(g => g.goal_type === config.type);
      initial[config.type] = {
        value: existing ? String(existing.target_value) : "",
        notes: existing?.notes || "",
        isActive: existing?.is_active ?? true
      };
    });
    setLocalGoals(initial);
    setHasChanges(false);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [goals.map(g => g.id).join(',')]);

  // Mutation para salvar metas
  const saveMutation = useMutation({
    mutationFn: async () => {
      const errors: string[] = [];
      
      const promises = Object.entries(localGoals).map(async ([goalType, data]) => {
        if (!data.value || data.value === "0") {
          // Se não há valor, deletar a meta se existir
          const existing = goals.find(g => g.goal_type === goalType);
          if (existing) {
            const { error } = await supabase
              .from("company_financial_goals")
              .delete()
              .eq("id", existing.id);
            if (error) {
              errors.push(`Erro ao deletar ${goalType}: ${error.message}`);
            }
          }
          return;
        }

        const existing = goals.find(g => g.goal_type === goalType);
        const targetValue = parseFloat(data.value.replace(/[^\d,.]/g, "").replace(",", "."));

        if (existing) {
          // Atualizar meta existente
          const { error } = await supabase
            .from("company_financial_goals")
            .update({
              target_value: targetValue,
              notes: data.notes || null,
              is_active: data.isActive
            })
            .eq("id", existing.id);
          if (error) {
            errors.push(`Erro ao atualizar ${goalType}: ${error.message}`);
          }
        } else {
          // Criar nova meta
          const { error } = await supabase
            .from("company_financial_goals")
            .insert({
              company_id: companyId,
              goal_type: goalType,
              target_value: targetValue,
              notes: data.notes || null,
              is_active: true,
              period: goalType.includes("anual") ? "anual" : goalType.includes("diario") ? "diario" : "mensal"
            });
          if (error) {
            errors.push(`Erro ao criar ${goalType}: ${error.message}`);
          }
        }
      });

      await Promise.all(promises);
      
      if (errors.length > 0) {
        throw new Error(errors.join("; "));
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["company-financial-goals"] });
      toast.success("Metas salvas com sucesso!");
      setHasChanges(false);
    },
    onError: (error) => {
      console.error("Erro ao salvar metas:", error);
      toast.error("Erro ao salvar metas. Tente novamente.");
    }
  });

  const handleValueChange = (goalType: string, value: string) => {
    setLocalGoals(prev => ({
      ...prev,
      [goalType]: { ...prev[goalType], value }
    }));
    setHasChanges(true);
  };

  const handleNotesChange = (goalType: string, notes: string) => {
    setLocalGoals(prev => ({
      ...prev,
      [goalType]: { ...prev[goalType], notes }
    }));
    setHasChanges(true);
  };

  const renderGoalCard = (config: GoalConfig) => {
    const goal = localGoals[config.type] || { value: "", notes: "", isActive: true };
    const isPercentage = config.suffix === "%";
    const isFaturamentoDiario = config.type === "faturamento_diario";
    
    // Calcular valores derivados para faturamento
    const valorDiario = isFaturamentoDiario 
      ? parseFloat(goal.value.replace(/[^\d,.]/g, "").replace(",", ".")) || 0
      : 0;
    const valorMensal = valorDiario * 30;
    const valorAnual = valorMensal * 12;

    return (
      <div key={config.type} className="space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="p-1.5 rounded-md bg-primary/10 text-primary">
              {config.icon}
            </div>
            <div>
              <Label className="text-sm font-medium">{config.label}</Label>
              <p className="text-xs text-muted-foreground">{config.description}</p>
            </div>
          </div>
          <Tooltip>
            <TooltipTrigger asChild>
              <Info className="h-4 w-4 text-muted-foreground cursor-help" />
            </TooltipTrigger>
            <TooltipContent>
              <p className="max-w-xs">{config.description}</p>
            </TooltipContent>
          </Tooltip>
        </div>
        
        <div className="flex gap-2">
          <div className="relative flex-1">
            {!isPercentage && (
              <span className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground text-sm">
                R$
              </span>
            )}
            <Input
              type="text"
              inputMode="decimal"
              placeholder={config.placeholder}
              value={goal.value}
              onChange={(e) => handleValueChange(config.type, e.target.value)}
              className={`${!isPercentage ? 'pl-10' : ''} ${isPercentage ? 'pr-8' : ''}`}
            />
            {isPercentage && (
              <span className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground text-sm">
                %
              </span>
            )}
          </div>
        </div>
        
        {/* Valores calculados para faturamento diário */}
        {isFaturamentoDiario && valorDiario > 0 && (
          <div className="grid grid-cols-2 gap-2 pt-2 border-t border-border/50">
            <div className="flex items-center justify-between p-2 bg-muted/50 rounded-md">
              <span className="text-xs text-muted-foreground">Mensal (×30)</span>
              <Badge variant="secondary" className="font-mono text-xs">
                {formatCurrency(valorMensal)}
              </Badge>
            </div>
            <div className="flex items-center justify-between p-2 bg-muted/50 rounded-md">
              <span className="text-xs text-muted-foreground">Anual (×12)</span>
              <Badge variant="secondary" className="font-mono text-xs">
                {formatCurrency(valorAnual)}
              </Badge>
            </div>
          </div>
        )}
      </div>
    );
  };

  const groupedGoals = GOAL_CONFIGS.reduce((acc, config) => {
    if (!acc[config.category]) {
      acc[config.category] = [];
    }
    acc[config.category].push(config);
    return acc;
  }, {} as Record<string, GoalConfig[]>);

  // Calcular resumo das metas definidas
  const definedGoals = Object.entries(localGoals).filter(([_, data]) => data.value && data.value !== "0");

  if (isLoading) {
    return (
      <div className="flex items-center justify-center py-12">
        <p className="text-muted-foreground">Carregando metas...</p>
      </div>
    );
  }

  return (
    <TooltipProvider>
      <div className="space-y-6">
        {/* Header */}
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="p-2 bg-primary/10 rounded-lg">
              <Target className="h-6 w-6 text-primary" />
            </div>
            <div>
              <h2 className="text-xl font-bold">Planejamento Financeiro Estratégico</h2>
              <p className="text-muted-foreground text-sm">
                Defina as metas para orientar as decisões do negócio
              </p>
            </div>
          </div>
        </div>

        {/* Tabs for different planning sections */}
        <Tabs defaultValue="metas" className="space-y-4">
          <TabsList>
            <TabsTrigger value="metas" className="gap-2">
              <Target className="h-4 w-4" />
              Metas Financeiras
            </TabsTrigger>
            <TabsTrigger value="plano" className="gap-2">
              <FileText className="h-4 w-4" />
              Plano de Ação
            </TabsTrigger>
            <TabsTrigger value="pendencias" className="gap-2">
              <Receipt className="h-4 w-4" />
              Quitação de Pendências
            </TabsTrigger>
          </TabsList>

          {/* Metas Tab */}
          <TabsContent value="metas" className="space-y-6">
            <div className="flex justify-end">
              <Button 
                onClick={() => saveMutation.mutate()} 
                disabled={!hasChanges || saveMutation.isPending}
                className="gap-2"
              >
                <Save className="h-4 w-4" />
                {saveMutation.isPending ? "Salvando..." : "Salvar Metas"}
              </Button>
            </div>

            {/* Cards de metas por categoria */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              {(Object.keys(groupedGoals) as Array<keyof typeof CATEGORY_LABELS>).map(category => (
                <Card key={category} className="shadow-sm">
                  <CardHeader className="pb-4">
                    <CardTitle className="text-lg flex items-center gap-2">
                      <div className="p-1.5 rounded-md bg-primary/10 text-primary">
                        {CATEGORY_LABELS[category].icon}
                      </div>
                      {CATEGORY_LABELS[category].label}
                    </CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-6">
                    {groupedGoals[category].map(config => renderGoalCard(config))}
                  </CardContent>
                </Card>
              ))}
            </div>

            {/* Resumo das metas definidas */}
            {definedGoals.length > 0 && (
              <Card className="shadow-sm border-primary/20">
                <CardHeader className="pb-4">
                  <CardTitle className="text-lg flex items-center gap-2">
                    <CheckCircle2 className="h-5 w-5 text-primary" />
                    Resumo das Metas Ativas
                  </CardTitle>
                  <CardDescription>
                    {definedGoals.length} meta{definedGoals.length > 1 ? "s" : ""} definida{definedGoals.length > 1 ? "s" : ""}
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                    {definedGoals.map(([goalType, data]) => {
                      const config = GOAL_CONFIGS.find(c => c.type === goalType);
                      if (!config) return null;
                      
                      const isPercentage = config.suffix === "%";
                      const value = parseFloat(data.value.replace(/[^\d,.]/g, "").replace(",", ".")) || 0;
                      
                      return (
                        <div 
                          key={goalType}
                          className="flex items-center justify-between p-3 bg-muted/50 rounded-lg"
                        >
                          <div className="flex items-center gap-2">
                            <div className="p-1.5 rounded-md bg-primary/10 text-primary">
                              {config.icon}
                            </div>
                            <span className="text-sm font-medium">{config.label}</span>
                          </div>
                          <Badge variant="secondary" className="font-mono">
                            {isPercentage ? `${value}%` : formatCurrency(value)}
                          </Badge>
                        </div>
                      );
                    })}
                  </div>
                </CardContent>
              </Card>
            )}
          </TabsContent>

          {/* Plano de Ação Tab - 5W2H */}
          <TabsContent value="plano" className="space-y-4">
            <ActionPlan5W2H companyId={companyId} companyName={companyName} />
          </TabsContent>

          {/* Pendencias Tab */}
          <TabsContent value="pendencias">
            <PendencyPaymentPlanner companyId={companyId} />
          </TabsContent>
        </Tabs>

        {/* Indicador de alterações não salvas */}
        {(hasChanges || hasNoteChanges) && (
          <div className="fixed bottom-4 right-4 bg-primary text-primary-foreground px-4 py-2 rounded-lg shadow-lg flex items-center gap-2 animate-in slide-in-from-bottom-5">
            <AlertTriangle className="h-4 w-4" />
            <span className="text-sm font-medium">Alterações não salvas</span>
          </div>
        )}
      </div>
    </TooltipProvider>
  );
}
