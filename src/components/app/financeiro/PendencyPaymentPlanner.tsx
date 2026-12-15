import { useState, useMemo } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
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
import { Progress } from "@/components/ui/progress";
import { toast } from "sonner";
import {
  Target,
  Calendar,
  DollarSign,
  TrendingUp,
  AlertTriangle,
  CheckCircle2,
  Clock,
  Trash2,
  Edit,
  Plus,
  Building2,
  Receipt,
  CreditCard,
  ArrowRight,
  PlayCircle,
  PauseCircle,
  Calculator,
  Sparkles,
  PiggyBank,
  ArrowDown,
} from "lucide-react";
import { format, differenceInMonths, addMonths } from "date-fns";
import { ptBR } from "date-fns/locale";

interface PendencyPaymentPlannerProps {
  companyId: string;
}

interface FiscalPendency {
  id: string;
  company_id: string;
  tipo_pendencia: string;
  orgao: string;
  tributo: string | null;
  valor: number;
  situacao: string;
  competencia: string | null;
  observacoes: string | null;
  pode_parcelar: boolean;
}

interface PaymentPlan {
  id: string;
  company_id: string;
  pendency_id: string;
  strategy: string;
  target_date: string;
  monthly_amount: number | null;
  total_installments: number | null;
  priority: number;
  notes: string | null;
  status: string;
  created_at: string;
  updated_at: string;
}

interface DistributedPlan {
  pendency: FiscalPendency;
  monthlyAmount: number;
  totalMonths: number;
  startMonth: number;
  endMonth: number;
  priority: number;
}

const STRATEGY_OPTIONS = [
  { value: "integral", label: "Pagamento Integral", icon: <DollarSign className="h-4 w-4" />, description: "Quitar valor total de uma vez" },
  { value: "parcelamento", label: "Parcelamento", icon: <Calendar className="h-4 w-4" />, description: "Dividir em parcelas mensais" },
  { value: "negociacao", label: "Negociação/Refis", icon: <TrendingUp className="h-4 w-4" />, description: "Aguardar programa de negociação" },
];

const PRIORITY_OPTIONS = [
  { value: 1, label: "Alta", color: "bg-red-500" },
  { value: 2, label: "Média", color: "bg-yellow-500" },
  { value: 3, label: "Baixa", color: "bg-green-500" },
];

const STATUS_OPTIONS = [
  { value: "planejado", label: "Planejado", icon: <Target className="h-4 w-4" />, color: "bg-blue-500" },
  { value: "em_andamento", label: "Em Andamento", icon: <PlayCircle className="h-4 w-4" />, color: "bg-yellow-500" },
  { value: "concluido", label: "Concluído", icon: <CheckCircle2 className="h-4 w-4" />, color: "bg-green-500" },
  { value: "cancelado", label: "Cancelado", icon: <PauseCircle className="h-4 w-4" />, color: "bg-gray-500" },
];

const ORGAO_LABELS: Record<string, string> = {
  receita_federal: "Receita Federal",
  pgfn: "PGFN",
  estado: "Estado",
  prefeitura: "Prefeitura",
  inss: "INSS",
  fgts: "FGTS",
  banco: "Banco",
  cartao_credito: "Cartão de Crédito",
  fornecedor: "Fornecedor",
  financiamento: "Financiamento",
  outros: "Outros",
};

const formatCurrency = (value: number) => {
  return new Intl.NumberFormat("pt-BR", {
    style: "currency",
    currency: "BRL",
  }).format(value);
};

export default function PendencyPaymentPlanner({ companyId }: PendencyPaymentPlannerProps) {
  const queryClient = useQueryClient();
  const [dialogOpen, setDialogOpen] = useState(false);
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [selectedPendency, setSelectedPendency] = useState<FiscalPendency | null>(null);
  const [editingPlan, setEditingPlan] = useState<PaymentPlan | null>(null);
  const [planToDelete, setPlanToDelete] = useState<string | null>(null);

  // Auto distribution state
  const [showDistributor, setShowDistributor] = useState(false);
  const [monthlyBudget, setMonthlyBudget] = useState("");
  const [distributionPreview, setDistributionPreview] = useState<DistributedPlan[]>([]);

  // Form state
  const [formData, setFormData] = useState({
    strategy: "integral",
    target_date: "",
    monthly_amount: "",
    total_installments: "",
    priority: 1,
    notes: "",
  });

  // Fetch pendencies without payment plan
  const { data: pendencies = [], isLoading: loadingPendencies } = useQuery({
    queryKey: ["fiscal-pendencies-for-planning", companyId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("fiscal_pendencies")
        .select("*")
        .eq("company_id", companyId)
        .neq("situacao", "quitado");

      if (error) throw error;
      return data as FiscalPendency[];
    },
  });

  // Fetch existing payment plans
  const { data: paymentPlans = [], isLoading: loadingPlans } = useQuery({
    queryKey: ["pendency-payment-plans", companyId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("pendency_payment_plans")
        .select("*")
        .eq("company_id", companyId)
        .order("priority", { ascending: true });

      if (error) throw error;
      return data as PaymentPlan[];
    },
  });

  // Get pendencies without plans
  const pendenciesWithoutPlan = pendencies.filter(
    (p) => !paymentPlans.some((plan) => plan.pendency_id === p.id)
  );

  // Get pendencies with their plans
  const pendenciesWithPlans = paymentPlans.map((plan) => ({
    plan,
    pendency: pendencies.find((p) => p.id === plan.pendency_id),
  })).filter((item) => item.pendency);

  // Save mutation
  const saveMutation = useMutation({
    mutationFn: async () => {
      if (!selectedPendency && !editingPlan) return;

      const payload = {
        company_id: companyId,
        pendency_id: editingPlan?.pendency_id || selectedPendency?.id,
        strategy: formData.strategy,
        target_date: formData.target_date,
        monthly_amount: formData.monthly_amount ? parseFloat(formData.monthly_amount) : null,
        total_installments: formData.total_installments ? parseInt(formData.total_installments) : null,
        priority: formData.priority,
        notes: formData.notes || null,
        status: editingPlan?.status || "planejado",
      };

      if (editingPlan) {
        const { error } = await supabase
          .from("pendency_payment_plans")
          .update(payload)
          .eq("id", editingPlan.id);
        if (error) throw error;
      } else {
        const { error } = await supabase
          .from("pendency_payment_plans")
          .insert(payload);
        if (error) throw error;
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["pendency-payment-plans"] });
      toast.success(editingPlan ? "Plano atualizado!" : "Plano criado!");
      closeDialog();
    },
    onError: (error) => {
      console.error("Erro ao salvar plano:", error);
      toast.error("Erro ao salvar plano");
    },
  });

  // Delete mutation
  const deleteMutation = useMutation({
    mutationFn: async (planId: string) => {
      const { error } = await supabase
        .from("pendency_payment_plans")
        .delete()
        .eq("id", planId);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["pendency-payment-plans"] });
      toast.success("Plano removido!");
      setDeleteDialogOpen(false);
      setPlanToDelete(null);
    },
    onError: (error) => {
      console.error("Erro ao remover plano:", error);
      toast.error("Erro ao remover plano");
    },
  });

  // Update status mutation
  const updateStatusMutation = useMutation({
    mutationFn: async ({ planId, status }: { planId: string; status: string }) => {
      const { error } = await supabase
        .from("pendency_payment_plans")
        .update({ status })
        .eq("id", planId);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["pendency-payment-plans"] });
      toast.success("Status atualizado!");
    },
    onError: (error) => {
      console.error("Erro ao atualizar status:", error);
      toast.error("Erro ao atualizar status");
    },
  });

  const openCreateDialog = (pendency: FiscalPendency) => {
    setSelectedPendency(pendency);
    setEditingPlan(null);
    setFormData({
      strategy: pendency.pode_parcelar ? "parcelamento" : "integral",
      target_date: format(addMonths(new Date(), 3), "yyyy-MM-dd"),
      monthly_amount: "",
      total_installments: "",
      priority: 1,
      notes: "",
    });
    setDialogOpen(true);
  };

  const openEditDialog = (plan: PaymentPlan, pendency: FiscalPendency) => {
    setSelectedPendency(pendency);
    setEditingPlan(plan);
    setFormData({
      strategy: plan.strategy,
      target_date: plan.target_date,
      monthly_amount: plan.monthly_amount?.toString() || "",
      total_installments: plan.total_installments?.toString() || "",
      priority: plan.priority,
      notes: plan.notes || "",
    });
    setDialogOpen(true);
  };

  const closeDialog = () => {
    setDialogOpen(false);
    setSelectedPendency(null);
    setEditingPlan(null);
  };

  // Calculate distribution based on monthly budget
  const calculateDistribution = useMemo(() => {
    const budgetStr = monthlyBudget.replace(/[^\d.,]/g, "").replace(",", ".");
    const budget = parseFloat(budgetStr) || 0;
    
    if (budget <= 0 || !pendenciesWithoutPlan || pendenciesWithoutPlan.length === 0) {
      return { plans: [], totalMonths: 0, totalValue: 0, budget: 0 };
    }

    // Sort pendencies by value (smallest first - "bola de neve" method)
    const sorted = [...pendenciesWithoutPlan].sort((a, b) => (a.valor || 0) - (b.valor || 0));
    
    const plans: DistributedPlan[] = [];
    let currentMonth = 1;
    let totalValue = 0;

    // First pass: calculate how many months for each pendency
    for (let i = 0; i < sorted.length; i++) {
      const pendency = sorted[i];
      const pendencyValue = pendency.valor || 0;
      if (pendencyValue <= 0) continue;
      
      const monthsNeeded = Math.ceil(pendencyValue / budget);
      
      plans.push({
        pendency,
        monthlyAmount: budget,
        totalMonths: monthsNeeded,
        startMonth: currentMonth,
        endMonth: currentMonth + monthsNeeded - 1,
        priority: i + 1,
      });
      
      currentMonth += monthsNeeded;
      totalValue += pendencyValue;
    }

    // Optimize: try to fill gaps with parallel payments
    const totalMonths = plans.length > 0 ? Math.max(...plans.map(p => p.endMonth)) : 0;

    return { plans, totalMonths, totalValue, budget };
  }, [monthlyBudget, pendenciesWithoutPlan]);

  const handleApplyDistribution = async () => {
    if (calculateDistribution.plans.length === 0 || calculateDistribution.budget <= 0) {
      toast.error("Defina um valor mensal válido");
      return;
    }

    const budget = calculateDistribution.budget;
    
    try {
      // Create plans for each pendency
      for (const plan of calculateDistribution.plans) {
        const targetDate = addMonths(new Date(), plan.endMonth);
        
        await supabase.from("pendency_payment_plans").insert({
          company_id: companyId,
          pendency_id: plan.pendency.id,
          strategy: "parcelamento",
          target_date: format(targetDate, "yyyy-MM-dd"),
          monthly_amount: budget,
          total_installments: plan.totalMonths,
          priority: plan.priority,
          notes: `Plano automático: Mês ${plan.startMonth} ao ${plan.endMonth}`,
          status: "planejado",
        });
      }

      queryClient.invalidateQueries({ queryKey: ["pendency-payment-plans"] });
      toast.success(`${calculateDistribution.plans.length} planos criados com sucesso!`);
      setShowDistributor(false);
      setMonthlyBudget("");
    } catch (error) {
      console.error("Erro ao criar planos:", error);
      toast.error("Erro ao criar planos");
    }
  };

  const handleStrategyChange = (strategy: string) => {
    setFormData((prev) => ({ ...prev, strategy }));
    
    // Auto-calculate installments if parcelamento
    if (strategy === "parcelamento" && selectedPendency && formData.target_date) {
      const months = differenceInMonths(new Date(formData.target_date), new Date());
      if (months > 0) {
        const monthlyAmount = selectedPendency.valor / months;
        setFormData((prev) => ({
          ...prev,
          total_installments: months.toString(),
          monthly_amount: monthlyAmount.toFixed(2),
        }));
      }
    }
  };

  // Calculate summary
  const totalPendenciesValue = pendencies.reduce((acc, p) => acc + p.valor, 0);
  const plannedValue = pendenciesWithPlans.reduce((acc, item) => acc + (item.pendency?.valor || 0), 0);
  const unplannedValue = totalPendenciesValue - plannedValue;

  const isLoading = loadingPendencies || loadingPlans;

  if (isLoading) {
    return (
      <div className="flex items-center justify-center py-12">
        <p className="text-muted-foreground">Carregando pendências...</p>
      </div>
    );
  }

  if (pendencies.length === 0) {
    return (
      <Card className="border-dashed">
        <CardContent className="flex flex-col items-center justify-center py-12">
          <CheckCircle2 className="h-12 w-12 text-green-500 mb-4" />
          <h3 className="text-lg font-semibold">Sem Pendências</h3>
          <p className="text-muted-foreground text-center">
            Esta empresa não possui pendências fiscais ou financeiras em aberto.
          </p>
        </CardContent>
      </Card>
    );
  }


  return (
    <div className="space-y-6">
      {/* Hero Header */}
      <div className="relative overflow-hidden rounded-xl bg-gradient-to-br from-primary/10 via-primary/5 to-background border p-6">
        <div className="absolute top-0 right-0 w-64 h-64 bg-primary/5 rounded-full blur-3xl -translate-y-1/2 translate-x-1/2" />
        <div className="relative flex items-center justify-between">
          <div className="flex items-center gap-4">
            <div className="p-3 bg-primary/20 rounded-xl shadow-lg shadow-primary/10">
              <Target className="h-7 w-7 text-primary" />
            </div>
            <div>
              <h3 className="text-xl font-bold tracking-tight">Planejamento de Quitação</h3>
              <p className="text-sm text-muted-foreground">
                Estratégias inteligentes para quitar pendências fiscais e financeiras
              </p>
            </div>
          </div>
          <div className="hidden md:flex items-center gap-2">
            <div className="text-right">
              <p className="text-xs text-muted-foreground uppercase tracking-wide">Progresso</p>
              <p className="text-2xl font-bold text-primary">
                {totalPendenciesValue > 0 ? Math.round((plannedValue / totalPendenciesValue) * 100) : 0}%
              </p>
            </div>
            <div className="w-16 h-16">
              <svg className="w-full h-full -rotate-90" viewBox="0 0 36 36">
                <path
                  className="text-muted/20"
                  strokeWidth="3"
                  stroke="currentColor"
                  fill="none"
                  d="M18 2.0845 a 15.9155 15.9155 0 0 1 0 31.831 a 15.9155 15.9155 0 0 1 0 -31.831"
                />
                <path
                  className="text-primary transition-all duration-700 ease-out"
                  strokeWidth="3"
                  strokeDasharray={`${totalPendenciesValue > 0 ? (plannedValue / totalPendenciesValue) * 100 : 0}, 100`}
                  strokeLinecap="round"
                  stroke="currentColor"
                  fill="none"
                  d="M18 2.0845 a 15.9155 15.9155 0 0 1 0 31.831 a 15.9155 15.9155 0 0 1 0 -31.831"
                />
              </svg>
            </div>
          </div>
        </div>
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <Card className="group relative hover:shadow-lg hover:shadow-destructive/5 transition-all duration-300 border-destructive/20 overflow-hidden">
          <div className="absolute inset-0 bg-gradient-to-br from-destructive/5 to-transparent pointer-events-none" />
          <CardContent className="pt-5 relative z-10">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="p-2.5 bg-destructive/10 rounded-xl group-hover:scale-110 transition-transform duration-300">
                  <AlertTriangle className="h-5 w-5 text-destructive" />
                </div>
                <div>
                  <p className="text-xs font-medium text-muted-foreground uppercase tracking-wide">Total Pendente</p>
                  <p className="text-2xl font-bold tracking-tight">{formatCurrency(totalPendenciesValue)}</p>
                </div>
              </div>
            </div>
          </CardContent>
        </Card>

        <Card className="group relative hover:shadow-lg hover:shadow-primary/5 transition-all duration-300 border-primary/20 overflow-hidden">
          <div className="absolute inset-0 bg-gradient-to-br from-primary/5 to-transparent pointer-events-none" />
          <CardContent className="pt-5 relative z-10">
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center gap-3">
                <div className="p-2.5 bg-primary/10 rounded-xl group-hover:scale-110 transition-transform duration-300">
                  <Target className="h-5 w-5 text-primary" />
                </div>
                <div>
                  <p className="text-xs font-medium text-muted-foreground uppercase tracking-wide">Com Plano</p>
                  <p className="text-2xl font-bold tracking-tight">{formatCurrency(plannedValue)}</p>
                </div>
              </div>
            </div>
            <div className="space-y-1">
              <Progress 
                value={totalPendenciesValue > 0 ? (plannedValue / totalPendenciesValue) * 100 : 0} 
                className="h-1.5"
              />
              <p className="text-xs text-muted-foreground text-right">
                {pendenciesWithPlans.length} de {pendencies.length} pendências
              </p>
            </div>
          </CardContent>
        </Card>

        <Card className="group relative hover:shadow-lg hover:shadow-amber-500/5 transition-all duration-300 border-amber-500/20 overflow-hidden">
          <div className="absolute inset-0 bg-gradient-to-br from-amber-500/5 to-transparent pointer-events-none" />
          <CardContent className="pt-5 relative z-10">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="p-2.5 bg-amber-500/10 rounded-xl group-hover:scale-110 transition-transform duration-300">
                  <Clock className="h-5 w-5 text-amber-500" />
                </div>
                <div>
                  <p className="text-xs font-medium text-muted-foreground uppercase tracking-wide">Sem Plano</p>
                  <p className="text-2xl font-bold tracking-tight">{formatCurrency(unplannedValue)}</p>
                </div>
              </div>
              {pendenciesWithoutPlan.length > 0 && (
                <Badge variant="secondary" className="bg-amber-500/10 text-amber-600 hover:bg-amber-500/20">
                  {pendenciesWithoutPlan.length}
                </Badge>
              )}
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Auto Distributor */}
      {pendenciesWithoutPlan.length > 0 && (
        <Card className="relative overflow-hidden border-2 border-dashed border-primary/30 bg-gradient-to-br from-primary/5 via-background to-primary/5">
          <div className="absolute top-0 right-0 w-48 h-48 bg-primary/10 rounded-full blur-3xl -translate-y-1/2 translate-x-1/2" />
          <div className="absolute bottom-0 left-0 w-32 h-32 bg-primary/5 rounded-full blur-2xl translate-y-1/2 -translate-x-1/2" />
          <CardHeader className="pb-3 relative">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-4">
                <div className="relative">
                  <div className="p-3 bg-gradient-to-br from-primary to-primary/80 rounded-xl shadow-lg shadow-primary/20">
                    <Calculator className="h-5 w-5 text-primary-foreground" />
                  </div>
                  <Sparkles className="absolute -top-1 -right-1 h-4 w-4 text-primary animate-pulse" />
                </div>
                <div>
                  <CardTitle className="text-lg flex items-center gap-2">
                    Distribuição Automática
                  </CardTitle>
                  <CardDescription className="text-sm">
                    Defina quanto pode guardar por mês e crie planos automaticamente
                  </CardDescription>
                </div>
              </div>
              <Button
                variant={showDistributor ? "outline" : "default"}
                size="sm"
                onClick={() => setShowDistributor(!showDistributor)}
                className="gap-2"
              >
                {showDistributor ? (
                  <>Fechar</>
                ) : (
                  <>
                    <Calculator className="h-4 w-4" />
                    Simular
                  </>
                )}
              </Button>
            </div>
          </CardHeader>

          {showDistributor && (
            <CardContent className="space-y-5 pt-0 relative">
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                {/* Input */}
                <Card className="bg-background/60 backdrop-blur-sm">
                  <CardContent className="pt-4">
                    <Label className="flex items-center gap-2 text-sm font-medium mb-3">
                      <PiggyBank className="h-4 w-4 text-primary" />
                      Valor mensal para reserva
                    </Label>
                    <div className="relative">
                      <span className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground font-medium">R$</span>
                      <Input
                        type="number"
                        step="100"
                        placeholder="1.000"
                        value={monthlyBudget}
                        onChange={(e) => setMonthlyBudget(e.target.value)}
                        className="pl-10 text-lg font-semibold h-12"
                      />
                    </div>
                  </CardContent>
                </Card>

                {/* Time Result */}
                <Card className="bg-background/60 backdrop-blur-sm">
                  <CardContent className="pt-4">
                    <Label className="flex items-center gap-2 text-sm font-medium mb-3">
                      <Clock className="h-4 w-4 text-amber-500" />
                      Tempo para quitar
                    </Label>
                    <div className="flex items-baseline gap-2">
                      <span className="text-3xl font-bold text-primary">
                        {calculateDistribution.totalMonths > 0 
                          ? calculateDistribution.totalMonths
                          : "—"}
                      </span>
                      {calculateDistribution.totalMonths > 0 && (
                        <span className="text-muted-foreground font-medium">meses</span>
                      )}
                    </div>
                  </CardContent>
                </Card>

                {/* Date Result */}
                <Card className="bg-background/60 backdrop-blur-sm">
                  <CardContent className="pt-4">
                    <Label className="flex items-center gap-2 text-sm font-medium mb-3">
                      <Calendar className="h-4 w-4 text-emerald-500" />
                      Previsão de conclusão
                    </Label>
                    <div className="flex items-center gap-2">
                      {calculateDistribution.totalMonths > 0 ? (
                        <>
                          <CheckCircle2 className="h-5 w-5 text-emerald-500" />
                          <span className="text-lg font-semibold capitalize">
                            {format(addMonths(new Date(), calculateDistribution.totalMonths), "MMMM 'de' yyyy", { locale: ptBR })}
                          </span>
                        </>
                      ) : (
                        <span className="text-muted-foreground">—</span>
                      )}
                    </div>
                  </CardContent>
                </Card>
              </div>

              {/* Preview List */}
              {calculateDistribution.plans.length > 0 && (
                <div className="space-y-4">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <div className="w-1 h-6 bg-primary rounded-full" />
                      <Label className="text-sm font-semibold">
                        Ordem de quitação
                      </Label>
                      <Badge variant="secondary" className="text-xs">
                        Método Bola de Neve
                      </Badge>
                    </div>
                    <Badge className="gap-1.5 bg-primary/10 text-primary hover:bg-primary/20">
                      <ArrowDown className="h-3 w-3" />
                      {calculateDistribution.plans.length} pendências
                    </Badge>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 max-h-96 overflow-y-auto pr-2 scrollbar-thin">
                    {calculateDistribution.plans.map((plan, index) => (
                      <Card 
                        key={plan.pendency.id}
                        className="group relative overflow-hidden hover:shadow-lg transition-all duration-300 border-primary/10 hover:border-primary/30"
                        style={{ animationDelay: `${index * 50}ms` }}
                      >
                        <div className="absolute top-0 left-0 w-full h-1 bg-gradient-to-r from-primary to-primary/50" />
                        <CardContent className="pt-5 pb-4">
                          <div className="flex items-start justify-between mb-3">
                            <div className="flex items-center justify-center w-10 h-10 rounded-xl bg-gradient-to-br from-primary to-primary/70 text-primary-foreground text-lg font-bold shadow-md">
                              {index + 1}º
                            </div>
                            <Badge variant="outline" className="text-xs font-mono">
                              {plan.startMonth === plan.endMonth 
                                ? `Mês ${plan.startMonth}` 
                                : `Mês ${plan.startMonth}-${plan.endMonth}`}
                            </Badge>
                          </div>
                          
                          <div className="flex items-center gap-2 mb-2">
                            <div className={`p-2 rounded-lg ${plan.pendency.tipo_pendencia === "fiscal" ? "bg-orange-100" : "bg-blue-100"}`}>
                              {plan.pendency.tipo_pendencia === "fiscal" ? (
                                <Receipt className="h-4 w-4 text-orange-600" />
                              ) : (
                                <CreditCard className="h-4 w-4 text-blue-600" />
                              )}
                            </div>
                            <div className="flex-1 min-w-0">
                              <p className="font-semibold text-sm truncate">
                                {ORGAO_LABELS[plan.pendency.orgao] || plan.pendency.orgao}
                              </p>
                              <p className="text-xs text-muted-foreground truncate">
                                {plan.pendency.tributo || "Sem tributo especificado"}
                              </p>
                            </div>
                          </div>
                          
                          <div className="pt-3 mt-3 border-t space-y-2">
                            <div className="flex items-center justify-between">
                              <span className="text-xs text-muted-foreground">Valor total</span>
                              <span className="font-bold">{formatCurrency(plan.pendency.valor || 0)}</span>
                            </div>
                            <div className="flex items-center justify-between">
                              <span className="text-xs text-muted-foreground">Parcelas</span>
                              <span className="font-medium text-primary">{plan.totalMonths}x de {formatCurrency(calculateDistribution.budget)}</span>
                            </div>
                          </div>
                        </CardContent>
                      </Card>
                    ))}
                  </div>

                  <div className="flex items-center justify-between p-4 bg-muted/50 rounded-xl">
                    <div>
                      <p className="text-xs text-muted-foreground uppercase tracking-wide">Total a quitar</p>
                      <p className="text-xl font-bold">{formatCurrency(unplannedValue)}</p>
                    </div>
                    <Button onClick={handleApplyDistribution} size="lg" className="gap-2 shadow-lg shadow-primary/20">
                      <Sparkles className="h-4 w-4" />
                      Aplicar Distribuição
                    </Button>
                  </div>
                </div>
              )}
            </CardContent>
          )}
        </Card>
      )}

      {/* Pendencies With Plan */}
      {pendenciesWithPlans.length > 0 && (
        <Card>
          <CardHeader className="pb-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="p-2 bg-primary/10 rounded-xl">
                  <Target className="h-5 w-5 text-primary" />
                </div>
                <div>
                  <CardTitle className="text-base">Planos de Quitação</CardTitle>
                  <CardDescription>
                    Gerencie suas estratégias de pagamento
                  </CardDescription>
                </div>
              </div>
              <Badge className="bg-primary/10 text-primary hover:bg-primary/20">
                {pendenciesWithPlans.length} plano{pendenciesWithPlans.length > 1 ? "s" : ""} ativo{pendenciesWithPlans.length > 1 ? "s" : ""}
              </Badge>
            </div>
          </CardHeader>
          <CardContent className="space-y-3">
            {pendenciesWithPlans.map(({ plan, pendency }) => {
              if (!pendency) return null;
              const strategyConfig = STRATEGY_OPTIONS.find((s) => s.value === plan.strategy);
              const priorityConfig = PRIORITY_OPTIONS.find((p) => p.value === plan.priority);
              const statusConfig = STATUS_OPTIONS.find((s) => s.value === plan.status);

              return (
                <div
                  key={plan.id}
                  className="group relative p-4 border rounded-xl hover:shadow-md transition-all duration-200 bg-gradient-to-r from-background to-muted/10"
                >
                  {/* Priority Indicator */}
                  <div className={`absolute left-0 top-4 bottom-4 w-1 rounded-full ${priorityConfig?.color || "bg-muted"}`} />
                  
                  <div className="pl-4 space-y-4">
                    {/* Header */}
                    <div className="flex items-start justify-between">
                      <div className="flex items-center gap-3">
                        <div className={`p-2.5 rounded-xl ${
                          pendency.tipo_pendencia === "fiscal" 
                            ? "bg-orange-100" 
                            : "bg-blue-100"
                        }`}>
                          {pendency.tipo_pendencia === "fiscal" ? (
                            <Receipt className="h-4 w-4 text-orange-600" />
                          ) : (
                            <CreditCard className="h-4 w-4 text-blue-600" />
                          )}
                        </div>
                        <div>
                          <p className="font-semibold">
                            {ORGAO_LABELS[pendency.orgao] || pendency.orgao}
                          </p>
                          <p className="text-sm text-muted-foreground">
                            {pendency.tributo || "Sem tributo especificado"}
                          </p>
                        </div>
                      </div>
                      <div className="text-right">
                        <p className="text-xl font-bold">{formatCurrency(pendency.valor)}</p>
                        <Badge 
                          className={`${statusConfig?.color} text-white text-xs mt-1`}
                        >
                          {statusConfig?.icon}
                          <span className="ml-1">{statusConfig?.label || plan.status}</span>
                        </Badge>
                      </div>
                    </div>

                    {/* Details Grid */}
                    <div className="grid grid-cols-2 md:grid-cols-4 gap-4 p-3 bg-muted/30 rounded-lg">
                      <div>
                        <p className="text-[10px] text-muted-foreground uppercase tracking-wide mb-1">Estratégia</p>
                        <div className="flex items-center gap-1.5">
                          <div className="p-1 bg-background rounded">
                            {strategyConfig?.icon}
                          </div>
                          <span className="text-sm font-medium">{strategyConfig?.label}</span>
                        </div>
                      </div>
                      <div>
                        <p className="text-[10px] text-muted-foreground uppercase tracking-wide mb-1">Meta</p>
                        <div className="flex items-center gap-1.5">
                          <Calendar className="h-3.5 w-3.5 text-muted-foreground" />
                          <span className="text-sm font-medium capitalize">
                            {format(new Date(plan.target_date), "MMM yyyy", { locale: ptBR })}
                          </span>
                        </div>
                      </div>
                      {plan.strategy === "parcelamento" && (
                        <>
                          <div>
                            <p className="text-[10px] text-muted-foreground uppercase tracking-wide mb-1">Parcela</p>
                            <p className="text-sm font-medium">
                              {plan.monthly_amount ? formatCurrency(plan.monthly_amount) : "—"}
                            </p>
                          </div>
                          <div>
                            <p className="text-[10px] text-muted-foreground uppercase tracking-wide mb-1">Quantidade</p>
                            <p className="text-sm font-medium">{plan.total_installments || "—"}x</p>
                          </div>
                        </>
                      )}
                    </div>

                    {/* Notes */}
                    {plan.notes && (
                      <div className="p-3 bg-muted/30 rounded-lg border-l-2 border-primary/30">
                        <p className="text-sm text-muted-foreground italic">
                          {plan.notes}
                        </p>
                      </div>
                    )}

                    {/* Actions */}
                    <div className="flex items-center gap-2 pt-3 border-t">
                      <Select
                        value={plan.status}
                        onValueChange={(status) => updateStatusMutation.mutate({ planId: plan.id, status })}
                      >
                        <SelectTrigger className="w-44 h-9">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          {STATUS_OPTIONS.map((opt) => (
                            <SelectItem key={opt.value} value={opt.value}>
                              <div className="flex items-center gap-2">
                                {opt.icon}
                                {opt.label}
                              </div>
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                      <div className="flex-1" />
                      <Button
                        size="sm"
                        variant="outline"
                        className="gap-1.5"
                        onClick={() => openEditDialog(plan, pendency)}
                      >
                        <Edit className="h-3.5 w-3.5" />
                        Editar
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        className="text-destructive hover:text-destructive hover:bg-destructive/10"
                        onClick={() => {
                          setPlanToDelete(plan.id);
                          setDeleteDialogOpen(true);
                        }}
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </div>
                  </div>
                </div>
              );
            })}
          </CardContent>
        </Card>
      )}

      {/* Create/Edit Dialog */}
      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>
              {editingPlan ? "Editar Plano" : "Criar Plano de Quitação"}
            </DialogTitle>
          </DialogHeader>

          {selectedPendency && (
            <div className="space-y-4">
              {/* Pendency Info */}
              <div className="p-3 bg-muted rounded-lg">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    {selectedPendency.tipo_pendencia === "fiscal" ? (
                      <Receipt className="h-4 w-4 text-orange-500" />
                    ) : (
                      <CreditCard className="h-4 w-4 text-blue-500" />
                    )}
                    <span className="font-medium">
                      {ORGAO_LABELS[selectedPendency.orgao] || selectedPendency.orgao}
                    </span>
                  </div>
                  <span className="font-bold">{formatCurrency(selectedPendency.valor)}</span>
                </div>
              </div>

              {/* Strategy */}
              <div className="space-y-2">
                <Label>Estratégia de Quitação</Label>
                <div className="grid grid-cols-1 gap-2">
                  {STRATEGY_OPTIONS.map((opt) => (
                    <div
                      key={opt.value}
                      className={`p-3 border rounded-lg cursor-pointer transition-colors ${
                        formData.strategy === opt.value
                          ? "border-primary bg-primary/5"
                          : "hover:bg-muted/50"
                      }`}
                      onClick={() => handleStrategyChange(opt.value)}
                    >
                      <div className="flex items-center gap-2">
                        {opt.icon}
                        <span className="font-medium">{opt.label}</span>
                      </div>
                      <p className="text-xs text-muted-foreground mt-1">{opt.description}</p>
                    </div>
                  ))}
                </div>
              </div>

              {/* Target Date */}
              <div className="space-y-2">
                <Label>Data Meta para Quitação</Label>
                <Input
                  type="date"
                  value={formData.target_date}
                  onChange={(e) => setFormData((prev) => ({ ...prev, target_date: e.target.value }))}
                />
              </div>

              {/* Installment fields */}
              {formData.strategy === "parcelamento" && (
                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label>Valor da Parcela</Label>
                    <Input
                      type="number"
                      step="0.01"
                      placeholder="0,00"
                      value={formData.monthly_amount}
                      onChange={(e) =>
                        setFormData((prev) => ({ ...prev, monthly_amount: e.target.value }))
                      }
                    />
                  </div>
                  <div className="space-y-2">
                    <Label>Nº de Parcelas</Label>
                    <Input
                      type="number"
                      placeholder="12"
                      value={formData.total_installments}
                      onChange={(e) =>
                        setFormData((prev) => ({ ...prev, total_installments: e.target.value }))
                      }
                    />
                  </div>
                </div>
              )}

              {/* Priority */}
              <div className="space-y-2">
                <Label>Prioridade</Label>
                <Select
                  value={formData.priority.toString()}
                  onValueChange={(v) => setFormData((prev) => ({ ...prev, priority: parseInt(v) }))}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {PRIORITY_OPTIONS.map((opt) => (
                      <SelectItem key={opt.value} value={opt.value.toString()}>
                        <div className="flex items-center gap-2">
                          <div className={`w-2 h-2 rounded-full ${opt.color}`} />
                          {opt.label}
                        </div>
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              {/* Notes */}
              <div className="space-y-2">
                <Label>Observações / Estratégia</Label>
                <Textarea
                  placeholder="Descreva a estratégia ou observações importantes..."
                  value={formData.notes}
                  onChange={(e) => setFormData((prev) => ({ ...prev, notes: e.target.value }))}
                  rows={3}
                />
              </div>
            </div>
          )}

          <DialogFooter>
            <Button variant="outline" onClick={closeDialog}>
              Cancelar
            </Button>
            <Button
              onClick={() => saveMutation.mutate()}
              disabled={!formData.target_date || saveMutation.isPending}
            >
              {saveMutation.isPending ? "Salvando..." : editingPlan ? "Atualizar" : "Criar Plano"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Delete Confirmation */}
      <AlertDialog open={deleteDialogOpen} onOpenChange={setDeleteDialogOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Remover Plano</AlertDialogTitle>
            <AlertDialogDescription>
              Tem certeza que deseja remover este plano de quitação? A pendência voltará a aparecer
              na lista de pendências sem planejamento.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => planToDelete && deleteMutation.mutate(planToDelete)}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              Remover
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
