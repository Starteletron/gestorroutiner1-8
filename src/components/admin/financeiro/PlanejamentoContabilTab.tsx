import { useState, useEffect } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Textarea } from "@/components/ui/textarea";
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
  Building2,
  Calendar,
  Receipt,
  PiggyBank,
  Briefcase
} from "lucide-react";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { format, parseISO } from "date-fns";
import { ptBR } from "date-fns/locale";

interface PlanejamentoContabilTabProps {
  selectedMonth: string;
}

interface GoalConfig {
  type: string;
  label: string;
  description: string;
  icon: React.ReactNode;
  suffix: string;
  category: "receita" | "cliente" | "operacional" | "crescimento";
  placeholder: string;
}

const GOAL_CONFIGS: GoalConfig[] = [
  // Metas de Receita
  {
    type: "meta_faturamento_mensal",
    label: "Meta Faturamento Mensal",
    description: "Valor alvo de receitas mensais do escritório",
    icon: <DollarSign className="h-4 w-4" />,
    suffix: "R$",
    category: "receita",
    placeholder: "50000"
  },
  {
    type: "meta_receita_recorrente",
    label: "Receita Recorrente",
    description: "Meta de honorários mensais recorrentes",
    icon: <Wallet className="h-4 w-4" />,
    suffix: "R$",
    category: "receita",
    placeholder: "40000"
  },
  {
    type: "meta_receita_avulsa",
    label: "Receita de Serviços Avulsos",
    description: "Meta de receita com legalizações, certificados, etc.",
    icon: <Receipt className="h-4 w-4" />,
    suffix: "R$",
    category: "receita",
    placeholder: "10000"
  },
  // Metas de Clientes
  {
    type: "meta_clientes_ativos",
    label: "Clientes Ativos",
    description: "Número alvo de clientes ativos",
    icon: <Building2 className="h-4 w-4" />,
    suffix: "qtd",
    category: "cliente",
    placeholder: "100"
  },
  {
    type: "meta_novos_clientes",
    label: "Novos Clientes/Mês",
    description: "Meta de aquisição de novos clientes mensais",
    icon: <Users className="h-4 w-4" />,
    suffix: "qtd",
    category: "cliente",
    placeholder: "5"
  },
  {
    type: "ticket_medio_cliente",
    label: "Ticket Médio por Cliente",
    description: "Valor médio de honorário por cliente",
    icon: <PiggyBank className="h-4 w-4" />,
    suffix: "R$",
    category: "cliente",
    placeholder: "500"
  },
  // Metas Operacionais
  {
    type: "limite_despesas",
    label: "Limite de Despesas",
    description: "Teto máximo de despesas mensais",
    icon: <AlertTriangle className="h-4 w-4" />,
    suffix: "R$",
    category: "operacional",
    placeholder: "30000"
  },
  {
    type: "margem_lucro_alvo",
    label: "Margem de Lucro Alvo",
    description: "Percentual mínimo de lucro sobre receita",
    icon: <Percent className="h-4 w-4" />,
    suffix: "%",
    category: "operacional",
    placeholder: "25"
  },
  {
    type: "taxa_inadimplencia_max",
    label: "Inadimplência Máxima",
    description: "Percentual máximo tolerável de inadimplência",
    icon: <AlertTriangle className="h-4 w-4" />,
    suffix: "%",
    category: "operacional",
    placeholder: "5"
  },
  // Crescimento
  {
    type: "crescimento_anual",
    label: "Crescimento Anual",
    description: "Meta de crescimento percentual ao ano",
    icon: <TrendingUp className="h-4 w-4" />,
    suffix: "%",
    category: "crescimento",
    placeholder: "20"
  },
  {
    type: "meta_funcionarios",
    label: "Equipe Ideal",
    description: "Número ideal de colaboradores",
    icon: <Briefcase className="h-4 w-4" />,
    suffix: "qtd",
    category: "crescimento",
    placeholder: "10"
  }
];

const CATEGORY_LABELS = {
  receita: { label: "Metas de Receita", icon: <DollarSign className="h-5 w-5" />, color: "text-green-500" },
  cliente: { label: "Metas de Clientes", icon: <Users className="h-5 w-5" />, color: "text-blue-500" },
  operacional: { label: "Limites Operacionais", icon: <AlertTriangle className="h-5 w-5" />, color: "text-amber-500" },
  crescimento: { label: "Metas de Crescimento", icon: <TrendingUp className="h-5 w-5" />, color: "text-purple-500" }
};

const formatCurrency = (value: number) => {
  return new Intl.NumberFormat('pt-BR', {
    style: 'currency',
    currency: 'BRL'
  }).format(value);
};

export default function PlanejamentoContabilTab({ selectedMonth }: PlanejamentoContabilTabProps) {
  const queryClient = useQueryClient();
  const [localGoals, setLocalGoals] = useState<Record<string, { value: string; notes: string }>>({});
  const [hasChanges, setHasChanges] = useState(false);
  const [strategicNote, setStrategicNote] = useState("");
  const [hasNoteChanges, setHasNoteChanges] = useState(false);

  const competenciaDate = parseISO(`${selectedMonth}-01`);

  // Buscar metas existentes do localStorage (simplificado)
  const { data: goals = [], isLoading } = useQuery({
    queryKey: ["accounting-office-goals"],
    queryFn: async () => {
      // Usar localStorage para armazenar metas do escritório
      const saved = localStorage.getItem("accounting-office-goals");
      if (saved) {
        try {
          return JSON.parse(saved);
        } catch {
          return [];
        }
      }
      return [];
    }
  });

  // Inicializar valores locais
  useEffect(() => {
    // Carregar do localStorage como fallback
    const saved = localStorage.getItem("accounting-office-goals");
    if (saved) {
      try {
        setLocalGoals(JSON.parse(saved));
      } catch {
        const initial: Record<string, { value: string; notes: string }> = {};
        GOAL_CONFIGS.forEach(config => {
          initial[config.type] = { value: "", notes: "" };
        });
        setLocalGoals(initial);
      }
    } else {
      const initial: Record<string, { value: string; notes: string }> = {};
      GOAL_CONFIGS.forEach(config => {
        initial[config.type] = { value: "", notes: "" };
      });
      setLocalGoals(initial);
    }
  }, []);

  // Salvar metas no localStorage
  const saveGoals = () => {
    localStorage.setItem("accounting-office-goals", JSON.stringify(localGoals));
    toast.success("Metas salvas com sucesso!");
    setHasChanges(false);
  };

  const handleValueChange = (goalType: string, value: string) => {
    setLocalGoals(prev => ({
      ...prev,
      [goalType]: { ...prev[goalType], value }
    }));
    setHasChanges(true);
  };

  const renderGoalCard = (config: GoalConfig) => {
    const goal = localGoals[config.type] || { value: "", notes: "" };
    const isPercentage = config.suffix === "%";
    const isQuantity = config.suffix === "qtd";

    return (
      <div key={config.type} className="space-y-3 p-4 rounded-lg border bg-card hover:bg-muted/50 transition-colors">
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
        </div>
        
        <div className="flex gap-2">
          <div className="relative flex-1">
            {!isPercentage && !isQuantity && (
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
              className={`${!isPercentage && !isQuantity ? 'pl-10' : ''} ${isPercentage || isQuantity ? 'pr-10' : ''}`}
            />
            {isPercentage && (
              <span className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground text-sm">
                %
              </span>
            )}
            {isQuantity && (
              <span className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground text-sm">
                un
              </span>
            )}
          </div>
        </div>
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
              <h2 className="text-xl font-bold">Planejamento do Escritório</h2>
              <p className="text-muted-foreground text-sm">
                Defina as metas e objetivos para o crescimento do escritório
              </p>
            </div>
          </div>

          <Button 
            onClick={saveGoals} 
            disabled={!hasChanges}
            className="gap-2"
          >
            <Save className="h-4 w-4" />
            Salvar Metas
          </Button>
        </div>

        {/* Resumo rápido */}
        {definedGoals.length > 0 && (
          <Card className="border-primary/20 bg-primary/5">
            <CardContent className="py-4">
              <div className="flex items-center gap-4">
                <CheckCircle2 className="h-6 w-6 text-primary" />
                <div>
                  <p className="font-medium">{definedGoals.length} metas definidas</p>
                  <p className="text-sm text-muted-foreground">
                    Competência: {format(competenciaDate, "MMMM 'de' yyyy", { locale: ptBR })}
                  </p>
                </div>
              </div>
            </CardContent>
          </Card>
        )}

        {/* Grid de Metas por Categoria */}
        <div className="space-y-6">
          {(Object.keys(CATEGORY_LABELS) as Array<keyof typeof CATEGORY_LABELS>).map((category) => (
            <Card key={category}>
              <CardHeader className="pb-4">
                <div className="flex items-center gap-3">
                  <div className={`p-2 rounded-lg bg-muted ${CATEGORY_LABELS[category].color}`}>
                    {CATEGORY_LABELS[category].icon}
                  </div>
                  <CardTitle className="text-lg">{CATEGORY_LABELS[category].label}</CardTitle>
                </div>
              </CardHeader>
              <CardContent>
                <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-4">
                  {groupedGoals[category]?.map(renderGoalCard)}
                </div>
              </CardContent>
            </Card>
          ))}
        </div>

        {/* Nota Estratégica */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Info className="h-5 w-5 text-muted-foreground" />
              Observações Estratégicas
            </CardTitle>
            <CardDescription>
              Registre insights, decisões importantes ou direcionamentos para o período
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Textarea
              placeholder="Ex: Focar na captação de clientes do segmento de serviços, reduzir inadimplência com cobranças automatizadas..."
              value={strategicNote}
              onChange={(e) => {
                setStrategicNote(e.target.value);
                setHasNoteChanges(true);
              }}
              className="min-h-[120px]"
            />
          </CardContent>
        </Card>
      </div>
    </TooltipProvider>
  );
}
