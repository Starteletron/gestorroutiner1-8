import { usePersistentFilter } from "@/hooks/usePersistentFilter";
import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import CostCenterSelect from "@/components/app/financeiro/CostCenterSelect";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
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
} from "@/components/ui/dialog";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import { ScrollArea } from "@/components/ui/scroll-area";
import { toast } from "sonner";
import { 
  Plus, 
  Pencil, 
  Trash2, 
  Calendar, 
  Building, 
  Zap, 
  Wifi, 
  Calculator, 
  History, 
  TrendingUp, 
  TrendingDown, 
  DollarSign,
  Users,
  Filter,
  ArrowUpRight,
  Clock,
  CheckCircle2,
  XCircle,
  MoreHorizontal,
  Award,
  ChevronDown,
  ChevronUp
} from "lucide-react";
import { format, parse } from "date-fns";
import { ptBR } from "date-fns/locale";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

interface DespesasFixasTabProps {
  companyId: string;
  competencia?: string;
}

interface FixedExpense {
  id: string;
  descricao: string;
  valor: number;
  dia_vencimento: number;
  categoria_id: string | null;
  cost_center_id?: string | null;
  ativo: boolean;
  observacao: string | null;
  created_at: string;
}

interface ExpenseValue {
  id: string;
  fixed_expense_id: string;
  valor: number;
  vigencia_inicio: string;
  vigencia_fim: string | null;
  motivo: string | null;
  created_at: string;
}

interface Category {
  id: string;
  nome: string;
  tipo: string;
  icone: string | null;
  cor: string | null;
}

interface Employee {
  id: string;
  nome: string;
  razao_social: string | null;
  tipo_colaborador: string;
  prestador_tipo: string | null;
  salario_base: number | null;
  valor_contrato: number | null;
  status: string | null;
}

type PersonnelItem = {
  id: string;
  nome: string;
  tipo: "CLT" | "PJ" | "MEI";
  valor: number;
};

interface EmployeeBonus {
  id: string;
  employee_id: string;
  company_id: string;
  competencia: string;
  descricao: string;
  valor: number;
  tipo: string;
  observacao: string | null;
}

const BONUS_TYPES = [
  { value: "bonus", label: "Bonificação" },
  { value: "meta", label: "Meta atingida" },
  { value: "comissao", label: "Comissão" },
  { value: "gratificacao", label: "Gratificação" },
  { value: "outro", label: "Outro" },
];


const formatCurrency = (value: number) => {
  return new Intl.NumberFormat('pt-BR', {
    style: 'currency',
    currency: 'BRL'
  }).format(value);
};

const formatCompetence = (anoMes: string) => {
  try {
    const date = parse(anoMes, "yyyy-MM", new Date());
    return format(date, "MMM/yyyy", { locale: ptBR });
  } catch {
    return anoMes;
  }
};

const getIconComponent = (iconName: string | null, className = "h-4 w-4") => {
  switch (iconName) {
    case 'Building': return <Building className={className} />;
    case 'Zap': return <Zap className={className} />;
    case 'Wifi': return <Wifi className={className} />;
    case 'Calculator': return <Calculator className={className} />;
    default: return <Calendar className={className} />;
  }
};

const generateCompetenceOptions = () => {
  const options: string[] = [];
  const now = new Date();
  for (let i = -12; i <= 12; i++) {
    const date = new Date(now.getFullYear(), now.getMonth() + i, 1);
    options.push(format(date, "yyyy-MM"));
  }
  return options;
};

export default function DespesasFixasTab({ companyId, competencia }: DespesasFixasTabProps) {
  const queryClient = useQueryClient();
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [isHistoryOpen, setIsHistoryOpen] = useState(false);
  const [editingExpense, setEditingExpense] = useState<FixedExpense | null>(null);
  const [selectedExpenseForHistory, setSelectedExpenseForHistory] = useState<FixedExpense | null>(null);
  const [isEditingValue, setIsEditingValue] = useState(false);
  const [filterStatus, setFilterStatus] = usePersistentFilter<string>("DespesasFixasTab:filterStatus", "all");
  const [filterCategory, setFilterCategory] = useState<string>("all");
  const [expandedEmployee, setExpandedEmployee] = useState<string | null>(null);
  const [isBonusDialogOpen, setIsBonusDialogOpen] = useState(false);
  const [selectedEmployeeForBonus, setSelectedEmployeeForBonus] = useState<{ id: string; nome: string } | null>(null);
  const [editingBonus, setEditingBonus] = useState<EmployeeBonus | null>(null);
  const [bonusForm, setBonusForm] = useState({
    descricao: "",
    valor: "",
    tipo: "bonus",
    observacao: "",
  });
  const [formData, setFormData] = useState({
    descricao: "",
    valor: "",
    dia_vencimento: "10",
    categoria_id: "",
    cost_center_id: null as string | null,
    observacao: "",
    ativo: true,
    vigencia_inicio: format(new Date(), "yyyy-MM"),
    motivo_alteracao: "",
  });

  const competenceOptions = generateCompetenceOptions();

  const { data: expenses = [], isLoading } = useQuery({
    queryKey: ["fixed-expenses", companyId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("company_fixed_expenses")
        .select("*")
        .eq("company_id", companyId)
        .order("descricao");

      if (error) throw error;
      return data as FixedExpense[];
    }
  });

  // Buscar valores de despesas fixas independentemente da query de expenses
  const expenseIds = expenses.map(e => e.id);
  const expenseIdsKey = expenseIds.join(",");
  
  const { data: expenseValues = [] } = useQuery({
    queryKey: ["fixed-expense-values", companyId, expenseIdsKey],
    queryFn: async () => {
      if (expenseIds.length === 0) return [];

      const { data, error } = await supabase
        .from("company_fixed_expense_values")
        .select("*")
        .in("fixed_expense_id", expenseIds)
        .order("vigencia_inicio", { ascending: false })
        .order("created_at", { ascending: false });

      if (error) throw error;
      return data as ExpenseValue[];
    },
    enabled: expenseIds.length > 0
  });

  const { data: categories = [] } = useQuery({
    queryKey: ["financial-categories-expense"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("financial_categories")
        .select("*")
        .eq("tipo", "despesa")
        .eq("ativo", true)
        .order("nome");

      if (error) throw error;
      return data as Category[];
    }
  });

  // Pessoal (salários/contratos) como despesa fixa automática
  const { data: employees = [], isLoading: isLoadingEmployees } = useQuery({
    queryKey: ["employees-as-fixed-expenses", companyId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("employees")
        .select("id, nome, razao_social, tipo_colaborador, prestador_tipo, salario_base, valor_contrato, status")
        .eq("company_id", companyId)
        // Inclui registros sem status e status de vínculo que ainda geram custo recorrente.
        .or("status.is.null,status.in.(ativo,afastado,ferias,pendente)");

      if (error) throw error;
      return (data || []) as Employee[];
    },
    enabled: !!companyId,
  });

  const currentCompetenceForBonuses = competencia || format(new Date(), "yyyy-MM");

  const { data: employeeBonuses = [] } = useQuery({
    queryKey: ["employee-bonuses", companyId, currentCompetenceForBonuses],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("employee_bonuses")
        .select("*")
        .eq("company_id", companyId)
        .eq("competencia", currentCompetenceForBonuses)
        .order("created_at", { ascending: false });
      if (error) throw error;
      return data as EmployeeBonus[];
    },
    enabled: !!companyId,
  });

  const createBonusMutation = useMutation({
    mutationFn: async (data: { employee_id: string; descricao: string; valor: number; tipo: string; observacao: string | null }) => {
      const { error } = await supabase.from("employee_bonuses").insert({
        employee_id: data.employee_id,
        company_id: companyId,
        competencia: currentCompetenceForBonuses,
        descricao: data.descricao,
        valor: data.valor,
        tipo: data.tipo,
        observacao: data.observacao,
      });
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["employee-bonuses"] });
      toast.success("Bonificação registrada!");
      setIsBonusDialogOpen(false);
      setBonusForm({ descricao: "", valor: "", tipo: "bonus", observacao: "" });
    },
    onError: (e: any) => toast.error(e.message),
  });

  const updateBonusMutation = useMutation({
    mutationFn: async (data: { id: string; descricao: string; valor: number; tipo: string; observacao: string | null }) => {
      const { error } = await supabase.from("employee_bonuses").update({
        descricao: data.descricao,
        valor: data.valor,
        tipo: data.tipo,
        observacao: data.observacao,
      }).eq("id", data.id);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["employee-bonuses"] });
      toast.success("Bonificação atualizada!");
      setIsBonusDialogOpen(false);
      setEditingBonus(null);
      setBonusForm({ descricao: "", valor: "", tipo: "bonus", observacao: "" });
    },
    onError: (e: any) => toast.error(e.message),
  });

  const deleteBonusMutation = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("employee_bonuses").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["employee-bonuses"] });
      toast.success("Bonificação removida!");
    },
    onError: (e: any) => toast.error(e.message),
  });

  const getEmployeeBonuses = (employeeId: string) => employeeBonuses.filter(b => b.employee_id === employeeId);
  const getEmployeeBonusTotal = (employeeId: string) => getEmployeeBonuses(employeeId).reduce((sum, b) => sum + Number(b.valor), 0);
  const totalBonuses = employeeBonuses.reduce((sum, b) => sum + Number(b.valor), 0);

  const handleOpenBonusDialog = (employee: { id: string; nome: string }, bonus?: EmployeeBonus) => {
    setSelectedEmployeeForBonus(employee);
    if (bonus) {
      setEditingBonus(bonus);
      setBonusForm({ descricao: bonus.descricao, valor: String(bonus.valor), tipo: bonus.tipo, observacao: bonus.observacao || "" });
    } else {
      setEditingBonus(null);
      setBonusForm({ descricao: "", valor: "", tipo: "bonus", observacao: "" });
    }
    setIsBonusDialogOpen(true);
  };

  const handleSaveBonus = () => {
    if (!selectedEmployeeForBonus || !bonusForm.descricao.trim() || !bonusForm.valor) return;
    const payload = {
      employee_id: selectedEmployeeForBonus.id,
      descricao: bonusForm.descricao.trim(),
      valor: parseFloat(bonusForm.valor),
      tipo: bonusForm.tipo,
      observacao: bonusForm.observacao.trim() || null,
    };
    if (editingBonus) {
      updateBonusMutation.mutate({ id: editingBonus.id, ...payload });
    } else {
      createBonusMutation.mutate(payload);
    }
  };

  const personnelItems: PersonnelItem[] = employees
    .map((emp) => {
      const isPrestador = emp.tipo_colaborador === "prestador";
      const tipo: PersonnelItem["tipo"] = isPrestador
        ? emp.prestador_tipo === "mei"
          ? "MEI"
          : "PJ"
        : "CLT";

      const nome = isPrestador ? emp.razao_social || emp.nome : emp.nome;
      const valor = Number((isPrestador ? emp.valor_contrato : emp.salario_base) || 0);
      return { id: emp.id, nome, tipo, valor };
    })
    .filter((i) => i.valor > 0);

  const totalCustoPessoal = personnelItems.reduce((sum, i) => sum + i.valor, 0) + totalBonuses;

  // Buscar faturamento (receitas) e despesas variáveis da competência atual
  const currentCompetence = competencia || format(new Date(), "yyyy-MM");
  
  const { data: transactionsData } = useQuery({
    queryKey: ["transactions-for-analysis", companyId, currentCompetence],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("company_financial_transactions")
        .select("tipo, valor")
        .eq("company_id", companyId)
        .eq("competencia", currentCompetence);

      if (error) throw error;
      
      const receitas = data?.filter(t => t.tipo === "receita").reduce((sum, t) => sum + Number(t.valor), 0) || 0;
      const despesasVariaveis = data?.filter(t => t.tipo === "despesa").reduce((sum, t) => sum + Number(t.valor), 0) || 0;
      
      return { faturamento: receitas, despesasVariaveis };
    }
  });

  const faturamento = transactionsData?.faturamento || 0;
  const despesasVariaveis = transactionsData?.despesasVariaveis || 0;

  const getValueForCompetence = (expenseId: string, targetCompetence?: string): number => {
    const values = expenseValues.filter(v => v.fixed_expense_id === expenseId);
    if (values.length === 0) {
      const expense = expenses.find(e => e.id === expenseId);
      return expense?.valor || 0;
    }

    const target = targetCompetence || format(new Date(), "yyyy-MM");
    
    // Filtrar todos os valores válidos para o mês alvo (início <= target E (sem fim OU fim >= target))
    const valoresVigentes = values.filter(v => {
      const inicioValido = v.vigencia_inicio <= target;
      const fimValido = !v.vigencia_fim || v.vigencia_fim >= target;
      return inicioValido && fimValido;
    });

    // Se há valores vigentes, pegar o mais recente (maior vigencia_inicio)
    if (valoresVigentes.length > 0) {
      const maisRecente = valoresVigentes.sort((a, b) => {
        const byVigencia = b.vigencia_inicio.localeCompare(a.vigencia_inicio);
        if (byVigencia !== 0) return byVigencia;
        // Desempate: pega o último registro criado (resolve duplicidades no mesmo mês)
        return (b.created_at || "").localeCompare(a.created_at || "");
      })[0];
      return maisRecente.valor;
    }

    // Fallback: buscar o valor mais recente antes da competência alvo
    const anteriores = values.filter(v => v.vigencia_inicio <= target).sort((a, b) => 
      b.vigencia_inicio.localeCompare(a.vigencia_inicio)
    );
    if (anteriores.length > 0) return anteriores[0].valor;

    return values[values.length - 1]?.valor || 0;
  };

  const getExpenseHistory = (expenseId: string): ExpenseValue[] => {
    return expenseValues
      .filter(v => v.fixed_expense_id === expenseId)
      .sort((a, b) => {
        const byVigencia = b.vigencia_inicio.localeCompare(a.vigencia_inicio);
        if (byVigencia !== 0) return byVigencia;
        return (b.created_at || "").localeCompare(a.created_at || "");
      });
  };

  const createMutation = useMutation({
    mutationFn: async (data: typeof formData) => {
      const valor = parseFloat(data.valor.replace(/[^\d,]/g, '').replace(',', '.'));
      
      const { data: newExpense, error: expenseError } = await supabase
        .from("company_fixed_expenses")
        .insert({
          company_id: companyId,
          descricao: data.descricao,
          valor: valor,
          dia_vencimento: parseInt(data.dia_vencimento),
          categoria_id: data.categoria_id || null,
          cost_center_id: data.cost_center_id || null,
          observacao: data.observacao || null,
          ativo: data.ativo,
        })
        .select("id")
        .single();

      if (expenseError) throw expenseError;

      const { error: valueError } = await supabase
        .from("company_fixed_expense_values")
        .insert({
          fixed_expense_id: newExpense.id,
          valor: valor,
          vigencia_inicio: data.vigencia_inicio,
          motivo: "Valor inicial",
        });

      if (valueError) throw valueError;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["fixed-expenses", companyId] });
      queryClient.invalidateQueries({ queryKey: ["fixed-expense-values", companyId] });
      toast.success("Despesa criada com sucesso!");
      handleCloseDialog();
    },
    onError: (error: any) => {
      console.error("Erro ao salvar despesa:", error);
      toast.error(error?.message || "Erro ao salvar despesa");
    }
  });

  const updateExpenseMutation = useMutation({
    mutationFn: async (data: typeof formData & { id: string }) => {
      const { error } = await supabase
        .from("company_fixed_expenses")
        .update({
          descricao: data.descricao,
          dia_vencimento: parseInt(data.dia_vencimento),
          categoria_id: data.categoria_id || null,
          cost_center_id: data.cost_center_id || null,
          observacao: data.observacao || null,
          ativo: data.ativo,
        })
        .eq("id", data.id);

      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["fixed-expenses"] });
      queryClient.invalidateQueries({ queryKey: ["fixed-expense-values"] });
      toast.success("Despesa atualizada!");
      handleCloseDialog();
    },
    onError: () => {
      toast.error("Erro ao atualizar despesa");
    }
  });

  const updateValueMutation = useMutation({
    mutationFn: async ({ expenseId, novoValor, vigenciaInicio, motivo }: {
      expenseId: string;
      novoValor: number;
      vigenciaInicio: string;
      motivo: string;
    }) => {
      // Se já existir valor para o mesmo mês, atualizar o mais recente e remover duplicados
      const { data: existentes, error: existentesError } = await supabase
        .from("company_fixed_expense_values")
        .select("id, created_at")
        .eq("fixed_expense_id", expenseId)
        .eq("vigencia_inicio", vigenciaInicio)
        .order("created_at", { ascending: false });

      if (existentesError) throw existentesError;

      if (existentes && existentes.length > 0) {
        const [maisRecente, ...duplicados] = existentes;

        const { error: updateError } = await supabase
          .from("company_fixed_expense_values")
          .update({
            valor: novoValor,
            motivo: motivo || "Alteração de valor",
          })
          .eq("id", maisRecente.id);

        if (updateError) throw updateError;

        if (duplicados.length > 0) {
          const idsDuplicados = duplicados.map(d => d.id);
          const { error: deleteError } = await supabase
            .from("company_fixed_expense_values")
            .delete()
            .in("id", idsDuplicados);
          if (deleteError) throw deleteError;
        }
      } else {
        // Buscar o valor anterior sem vigência_fim definida
        const { data: valorAnterior } = await supabase
          .from("company_fixed_expense_values")
          .select("*")
          .eq("fixed_expense_id", expenseId)
          .is("vigencia_fim", null)
          .order("vigencia_inicio", { ascending: false })
          .limit(1)
          .maybeSingle();

        // Fechar o período do valor anterior se necessário
        if (valorAnterior && valorAnterior.vigencia_inicio < vigenciaInicio) {
          const inicioDate = parse(vigenciaInicio, "yyyy-MM", new Date());
          const fimDate = new Date(inicioDate.getFullYear(), inicioDate.getMonth() - 1, 1);
          const vigenciaFim = format(fimDate, "yyyy-MM");

          await supabase
            .from("company_fixed_expense_values")
            .update({ vigencia_fim: vigenciaFim })
            .eq("id", valorAnterior.id);
        }

        // Inserir novo valor
        const { error } = await supabase
          .from("company_fixed_expense_values")
          .insert({
            fixed_expense_id: expenseId,
            valor: novoValor,
            vigencia_inicio: vigenciaInicio,
            motivo: motivo || "Alteração de valor",
          });

        if (error) throw error;
      }

      // Atualizar o valor atual na tabela principal
      await supabase
        .from("company_fixed_expenses")
        .update({ valor: novoValor })
        .eq("id", expenseId);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["fixed-expenses", companyId] });
      queryClient.invalidateQueries({ queryKey: ["fixed-expense-values", companyId] });
      toast.success("Valor atualizado! Histórico preservado.");
      handleCloseDialog();
    },
    onError: (error) => {
      console.error("Erro ao atualizar valor:", error);
      toast.error("Erro ao atualizar valor");
    }
  });

  const deleteMutation = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase
        .from("company_fixed_expenses")
        .delete()
        .eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["fixed-expenses", companyId] });
      queryClient.invalidateQueries({ queryKey: ["fixed-expense-values", companyId] });
      toast.success("Despesa removida!");
    },
    onError: () => {
      toast.error("Erro ao remover despesa");
    }
  });

  const handleOpenDialog = (expense?: FixedExpense, editValue = false) => {
    if (expense) {
      setEditingExpense(expense);
      setIsEditingValue(editValue);
      const valorAtual = getValueForCompetence(expense.id, competencia);
      setFormData({
        descricao: expense.descricao,
        valor: valorAtual.toString().replace('.', ','),
        dia_vencimento: expense.dia_vencimento.toString(),
        categoria_id: expense.categoria_id || "",
        cost_center_id: (expense as any).cost_center_id || null,
        observacao: expense.observacao || "",
        ativo: expense.ativo,
        vigencia_inicio: competencia || format(new Date(), "yyyy-MM"),
        motivo_alteracao: "",
      });
    } else {
      setEditingExpense(null);
      setIsEditingValue(false);
      setFormData({
        descricao: "",
        valor: "",
        dia_vencimento: "10",
        categoria_id: "",
    cost_center_id: null as string | null,
        observacao: "",
        ativo: true,
        vigencia_inicio: competencia || format(new Date(), "yyyy-MM"),
        motivo_alteracao: "",
      });
    }
    setIsDialogOpen(true);
  };

  const handleCloseDialog = () => {
    setIsDialogOpen(false);
    setEditingExpense(null);
    setIsEditingValue(false);
    setFormData({
      descricao: "",
      valor: "",
      dia_vencimento: "10",
      categoria_id: "",
    cost_center_id: null as string | null,
      observacao: "",
      ativo: true,
      vigencia_inicio: format(new Date(), "yyyy-MM"),
      motivo_alteracao: "",
    });
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.descricao || !formData.valor) {
      toast.error("Preencha os campos obrigatórios");
      return;
    }

    if (editingExpense) {
      if (isEditingValue) {
        const novoValor = parseFloat(formData.valor.replace(/[^\d,]/g, '').replace(',', '.'));
        updateValueMutation.mutate({
          expenseId: editingExpense.id,
          novoValor,
          vigenciaInicio: formData.vigencia_inicio,
          motivo: formData.motivo_alteracao,
        });
      } else {
        updateExpenseMutation.mutate({ ...formData, id: editingExpense.id });
      }
    } else {
      createMutation.mutate(formData);
    }
  };

  const getCategoryName = (categoryId: string | null) => {
    if (!categoryId) return "Sem categoria";
    const category = categories.find(c => c.id === categoryId);
    return category?.nome || "Sem categoria";
  };

  const getCategoryColor = (categoryId: string | null) => {
    if (!categoryId) return "bg-muted";
    const category = categories.find(c => c.id === categoryId);
    return category?.cor ? `bg-[${category.cor}]` : "bg-primary/10";
  };

  const filteredExpenses = expenses.filter(expense => {
    const statusMatch = filterStatus === "all" 
      ? true 
      : filterStatus === "active" 
        ? expense.ativo 
        : !expense.ativo;
    
    const categoryMatch = filterCategory === "all" 
      ? true 
      : expense.categoria_id === filterCategory;
    
    return statusMatch && categoryMatch;
  });

  const totalMensalBase = filteredExpenses.reduce((sum, e) => sum + getValueForCompetence(e.id, competencia), 0);
  const totalMensal = totalMensalBase;
  const totalAtivas = filteredExpenses.filter(e => e.ativo).length;
  const totalInativas = filteredExpenses.filter(e => !e.ativo).length;

  // Calcular porcentagens em relação ao faturamento
  const percentualFixas = faturamento > 0 ? ((totalMensal / faturamento) * 100) : 0;
  const percentualVariaveis = faturamento > 0 ? ((despesasVariaveis / faturamento) * 100) : 0;
  const totalDespesas = totalMensal + despesasVariaveis;
  const percentualTotal = faturamento > 0 ? ((totalDespesas / faturamento) * 100) : 0;

  const isPending = createMutation.isPending || updateExpenseMutation.isPending || updateValueMutation.isPending;

  return (
    <div className="space-y-6">
      {/* Header com Stats */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        <Card className="bg-gradient-to-br from-destructive/5 to-destructive/10 border-destructive/20">
          <CardContent className="pt-5 pb-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs font-medium text-muted-foreground uppercase tracking-wide">Despesas Fixas</p>
                <p className="text-2xl font-bold text-destructive mt-1">{formatCurrency(totalMensal)}</p>
                {faturamento > 0 ? (
                  <p className="text-xs text-muted-foreground mt-1">
                    <span className={percentualFixas > 30 ? "text-destructive font-medium" : "text-accent font-medium"}>
                      {percentualFixas.toFixed(1)}%
                    </span>
                    {" "}do faturamento
                  </p>
                ) : (
                  <p className="text-xs text-muted-foreground/60 mt-1">Sem faturamento</p>
                )}
              </div>
              <div className="h-10 w-10 rounded-none bg-destructive/10 flex items-center justify-center">
                <Calendar className="h-5 w-5 text-destructive" />
              </div>
            </div>
          </CardContent>
        </Card>

        <Card className="bg-gradient-to-br from-orange-500/5 to-orange-500/10 border-orange-500/20">
          <CardContent className="pt-5 pb-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs font-medium text-muted-foreground uppercase tracking-wide">Despesas Variáveis</p>
                <p className="text-2xl font-bold text-orange-600 mt-1">{formatCurrency(despesasVariaveis)}</p>
                {faturamento > 0 ? (
                  <p className="text-xs text-muted-foreground mt-1">
                    <span className={percentualVariaveis > 40 ? "text-orange-600 font-medium" : "text-accent font-medium"}>
                      {percentualVariaveis.toFixed(1)}%
                    </span>
                    {" "}do faturamento
                  </p>
                ) : (
                  <p className="text-xs text-muted-foreground/60 mt-1">Sem faturamento</p>
                )}
              </div>
              <div className="h-10 w-10 rounded-none bg-orange-500/10 flex items-center justify-center">
                <TrendingDown className="h-5 w-5 text-orange-500" />
              </div>
            </div>
          </CardContent>
        </Card>

        <Card className="bg-gradient-to-br from-accent/5 to-accent/10 border-accent/20">
          <CardContent className="pt-5 pb-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs font-medium text-muted-foreground uppercase tracking-wide">Faturamento</p>
                <p className="text-2xl font-bold text-accent mt-1">{formatCurrency(faturamento)}</p>
                <p className="text-xs text-muted-foreground mt-1">
                  Competência atual
                </p>
              </div>
              <div className="h-10 w-10 rounded-none bg-accent/10 flex items-center justify-center">
                <DollarSign className="h-5 w-5 text-accent" />
              </div>
            </div>
          </CardContent>
        </Card>

        <Card className={`bg-gradient-to-br ${percentualTotal > 80 ? 'from-destructive/5 to-destructive/10 border-destructive/20' : 'from-success/5 to-success/10 border-success/20'}`}>
          <CardContent className="pt-5 pb-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs font-medium text-muted-foreground uppercase tracking-wide">Comprometimento</p>
                <p className={`text-2xl font-bold mt-1 ${percentualTotal > 80 ? 'text-destructive' : 'text-success'}`}>
                  {percentualTotal.toFixed(1)}%
                </p>
                <p className="text-xs text-muted-foreground mt-1">
                  {formatCurrency(totalDespesas)} total
                </p>
              </div>
              <div className={`h-10 w-10 rounded-none flex items-center justify-center ${percentualTotal > 80 ? 'bg-destructive/10' : 'bg-success/10'}`}>
                {percentualTotal > 80 ? (
                  <TrendingDown className="h-5 w-5 text-destructive" />
                ) : (
                  <TrendingUp className="h-5 w-5 text-success" />
                )}
              </div>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Análise Detalhada */}
      {faturamento > 0 && (
        <Card className="border-border/50">
          <CardContent className="pt-5">
            <div className="flex items-center gap-2 mb-4">
              <Calculator className="h-4 w-4 text-muted-foreground" />
              <p className="text-sm font-medium text-foreground">Análise de Despesas vs Faturamento</p>
            </div>
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <div className="h-3 w-3 rounded-none bg-destructive" />
                  <span className="text-sm text-muted-foreground">Despesas Fixas</span>
                </div>
                <div className="flex items-center gap-3">
                  <span className="text-sm font-medium">{formatCurrency(totalMensal)}</span>
                  <Badge variant={percentualFixas > 30 ? "destructive" : "secondary"} className="min-w-[60px] justify-center">
                    {percentualFixas.toFixed(1)}%
                  </Badge>
                </div>
              </div>
              <div className="h-2 bg-muted rounded-none overflow-hidden">
                <div 
                  className="h-full bg-destructive rounded-none transition-all duration-500" 
                  style={{ width: `${Math.min(percentualFixas, 100)}%` }}
                />
              </div>

              <div className="flex items-center justify-between pt-2">
                <div className="flex items-center gap-2">
                  <div className="h-3 w-3 rounded-none bg-orange-500" />
                  <span className="text-sm text-muted-foreground">Despesas Variáveis</span>
                </div>
                <div className="flex items-center gap-3">
                  <span className="text-sm font-medium">{formatCurrency(despesasVariaveis)}</span>
                  <Badge variant={percentualVariaveis > 40 ? "destructive" : "secondary"} className="min-w-[60px] justify-center">
                    {percentualVariaveis.toFixed(1)}%
                  </Badge>
                </div>
              </div>
              <div className="h-2 bg-muted rounded-none overflow-hidden">
                <div 
                  className="h-full bg-orange-500 rounded-none transition-all duration-500" 
                  style={{ width: `${Math.min(percentualVariaveis, 100)}%` }}
                />
              </div>

              <Separator className="my-3" />
              
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <div className={`h-3 w-3 rounded-none ${percentualTotal > 80 ? 'bg-destructive' : 'bg-success'}`} />
                  <span className="text-sm font-medium text-foreground">Total Comprometido</span>
                </div>
                <div className="flex items-center gap-3">
                  <span className="text-sm font-bold">{formatCurrency(totalDespesas)}</span>
                  <Badge variant={percentualTotal > 80 ? "destructive" : "default"} className="min-w-[60px] justify-center">
                    {percentualTotal.toFixed(1)}%
                  </Badge>
                </div>
              </div>
              <div className="h-3 bg-muted rounded-none overflow-hidden">
                <div 
                  className={`h-full rounded-none transition-all duration-500 ${percentualTotal > 80 ? 'bg-destructive' : 'bg-success'}`}
                  style={{ width: `${Math.min(percentualTotal, 100)}%` }}
                />
              </div>
              
              <p className="text-xs text-muted-foreground text-center mt-2">
                {percentualTotal <= 60 && "✅ Excelente controle de despesas"}
                {percentualTotal > 60 && percentualTotal <= 80 && "⚠️ Atenção: despesas consumindo parte significativa do faturamento"}
                {percentualTotal > 80 && "🚨 Alerta: despesas muito elevadas em relação ao faturamento"}
              </p>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Toolbar */}
      <div className="flex flex-col sm:flex-row gap-4 items-start sm:items-center justify-between">
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-2 bg-muted/50 rounded-none p-1">
            <Filter className="h-4 w-4 text-muted-foreground ml-2" />
            <Select value={filterStatus} onValueChange={setFilterStatus}>
              <SelectTrigger className="w-[120px] border-0 bg-transparent h-8 focus:ring-0">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Todas</SelectItem>
                <SelectItem value="active">Ativas</SelectItem>
                <SelectItem value="inactive">Inativas</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <Select value={filterCategory} onValueChange={setFilterCategory}>
            <SelectTrigger className="w-[180px] h-9">
              <SelectValue placeholder="Categoria" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Todas categorias</SelectItem>
              {categories.map(cat => (
                <SelectItem key={cat.id} value={cat.id}>
                  {cat.nome}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <Button onClick={() => handleOpenDialog()} className="shrink-0">
          <Plus className="h-4 w-4 mr-2" />
          Nova Despesa
        </Button>
      </div>

      {/* Lista de Despesas */}
      <div>
        {isLoading || isLoadingEmployees ? (
          <Card>
            <CardContent className="py-12">
              <p className="text-center text-muted-foreground">Carregando...</p>
            </CardContent>
          </Card>
        ) : filteredExpenses.length === 0 && personnelItems.length === 0 ? (
          <Card>
            <CardContent className="py-12">
              <div className="text-center space-y-3">
                <div className="h-12 w-12 rounded-none bg-muted flex items-center justify-center mx-auto">
                  <DollarSign className="h-6 w-6 text-muted-foreground" />
                </div>
                <div>
                  <p className="font-medium">Nenhuma despesa encontrada</p>
                  <p className="text-sm text-muted-foreground">
                    {expenses.length === 0 
                      ? "Comece cadastrando sua primeira despesa fixa" 
                      : "Ajuste os filtros para ver mais resultados"}
                  </p>
                </div>
                {expenses.length === 0 && (
                  <Button onClick={() => handleOpenDialog()} variant="outline" className="mt-2">
                    <Plus className="h-4 w-4 mr-2" />
                    Cadastrar Despesa
                  </Button>
                )}
              </div>
            </CardContent>
          </Card>
        ) : filteredExpenses.length === 0 ? (
          <Card>
            <CardContent className="py-8">
              <div className="text-center space-y-2">
                <p className="font-medium">Nenhuma outra despesa fixa cadastrada</p>
                <p className="text-sm text-muted-foreground">Cadastre aluguel, energia, internet, etc.</p>
                <Button onClick={() => handleOpenDialog()} variant="outline" className="mt-2">
                  <Plus className="h-4 w-4 mr-2" />
                  Cadastrar Despesa
                </Button>
              </div>
            </CardContent>
          </Card>
        ) : (
          <Card className="overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-muted/40 border-b">
                  <tr className="text-left text-xs uppercase tracking-wider text-muted-foreground">
                    <th className="px-4 py-3 font-semibold">Dia</th>
                    <th className="px-4 py-3 font-semibold">Descrição</th>
                    <th className="px-4 py-3 font-semibold">Categoria</th>
                    <th className="px-4 py-3 font-semibold text-right">Valor</th>
                    <th className="px-4 py-3 font-semibold text-center">Status</th>
                    <th className="px-4 py-3 font-semibold text-center">Histórico</th>
                    <th className="px-4 py-3 font-semibold text-right">Ações</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {filteredExpenses.map(expense => {
                    const valorAtual = getValueForCompetence(expense.id, competencia);
                    const history = getExpenseHistory(expense.id);
                    const hasHistory = history.length > 1;
                    const categoryName = getCategoryName(expense.categoria_id);

                    return (
                      <tr 
                        key={expense.id} 
                        className={`group transition-colors hover:bg-muted/30 ${!expense.ativo ? "opacity-60" : ""}`}
                      >
                        <td className="px-4 py-3 whitespace-nowrap">
                          <div className="flex items-center gap-2 text-muted-foreground">
                            <Clock className="h-3.5 w-3.5" />
                            <span className="font-medium">Dia {expense.dia_vencimento}</span>
                          </div>
                        </td>
                        <td className="px-4 py-3">
                          <div className="flex items-center gap-3">
                            <div className={`h-9 w-9 rounded-none flex items-center justify-center shrink-0 ${
                              expense.ativo 
                                ? "bg-primary/10 text-primary" 
                                : "bg-muted text-muted-foreground"
                            }`}>
                              {getIconComponent(
                                categories.find(c => c.id === expense.categoria_id)?.icone || null,
                                "h-4 w-4"
                              )}
                            </div>
                            <span className="font-medium text-foreground">{expense.descricao}</span>
                          </div>
                        </td>
                        <td className="px-4 py-3 text-muted-foreground whitespace-nowrap">
                          {categoryName}
                        </td>
                        <td className="px-4 py-3 text-right whitespace-nowrap">
                          <span className="font-bold text-destructive">{formatCurrency(valorAtual)}</span>
                          <span className="text-xs text-muted-foreground ml-1">/mês</span>
                        </td>
                        <td className="px-4 py-3 text-center">
                          {expense.ativo ? (
                            <Badge className="bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 hover:bg-emerald-500/10 border-emerald-500/20">
                              Ativa
                            </Badge>
                          ) : (
                            <Badge variant="secondary">Inativa</Badge>
                          )}
                        </td>
                        <td className="px-4 py-3 text-center">
                          {hasHistory ? (
                            <button
                              type="button"
                              onClick={() => {
                                setSelectedExpenseForHistory(expense);
                                setIsHistoryOpen(true);
                              }}
                              className="inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground transition-colors"
                            >
                              <History className="h-3.5 w-3.5" />
                              {history.length} alterações
                            </button>
                          ) : (
                            <span className="text-xs text-muted-foreground/60">—</span>
                          )}
                        </td>
                        <td className="px-4 py-3 text-right">
                          <div className="flex items-center justify-end gap-1">
                            <Button
                              variant="ghost"
                              size="icon"
                              className="h-8 w-8"
                              title="Alterar valor"
                              onClick={() => handleOpenDialog(expense, true)}
                            >
                              <ArrowUpRight className="h-4 w-4" />
                            </Button>
                            <DropdownMenu>
                              <DropdownMenuTrigger asChild>
                                <Button variant="ghost" size="icon" className="h-8 w-8">
                                  <MoreHorizontal className="h-4 w-4" />
                                </Button>
                              </DropdownMenuTrigger>
                              <DropdownMenuContent align="end" className="w-48">
                                <DropdownMenuItem onClick={() => handleOpenDialog(expense, true)}>
                                  <ArrowUpRight className="h-4 w-4 mr-2" />
                                  Alterar valor
                                </DropdownMenuItem>
                                <DropdownMenuItem onClick={() => handleOpenDialog(expense, false)}>
                                  <Pencil className="h-4 w-4 mr-2" />
                                  Editar dados
                                </DropdownMenuItem>
                                <DropdownMenuItem 
                                  onClick={() => {
                                    setSelectedExpenseForHistory(expense);
                                    setIsHistoryOpen(true);
                                  }}
                                >
                                  <History className="h-4 w-4 mr-2" />
                                  Ver histórico
                                </DropdownMenuItem>
                                <DropdownMenuSeparator />
                                <DropdownMenuItem 
                                  className="text-destructive focus:text-destructive"
                                  onClick={() => {
                                    if (confirm("Remover esta despesa fixa?")) {
                                      deleteMutation.mutate(expense.id);
                                    }
                                  }}
                                >
                                  <Trash2 className="h-4 w-4 mr-2" />
                                  Remover
                                </DropdownMenuItem>
                              </DropdownMenuContent>
                            </DropdownMenu>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
                <tfoot className="bg-muted/20 border-t">
                  <tr>
                    <td colSpan={3} className="px-4 py-3 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                      Total ({filteredExpenses.length} {filteredExpenses.length === 1 ? "despesa" : "despesas"})
                    </td>
                    <td className="px-4 py-3 text-right font-bold text-destructive whitespace-nowrap">
                      {formatCurrency(totalMensalBase)}
                    </td>
                    <td colSpan={3}></td>
                  </tr>
                </tfoot>
              </table>
            </div>
          </Card>
        )}
      </div>


      {/* Dialog de Edição/Criação */}
      <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              {editingExpense ? (
                isEditingValue ? (
                  <>
                    <ArrowUpRight className="h-5 w-5 text-primary" />
                    Alterar Valor
                  </>
                ) : (
                  <>
                    <Pencil className="h-5 w-5 text-primary" />
                    Editar Despesa
                  </>
                )
              ) : (
                <>
                  <Plus className="h-5 w-5 text-primary" />
                  Nova Despesa Fixa
                </>
              )}
            </DialogTitle>
          </DialogHeader>

          <form onSubmit={handleSubmit} className="space-y-5">
            {isEditingValue && editingExpense ? (
              <div className="space-y-4">
                <div className="bg-muted/50 rounded-none p-4 border">
                  <p className="font-medium">{editingExpense.descricao}</p>
                  <p className="text-sm text-muted-foreground mt-1">
                    Valor atual: {formatCurrency(getValueForCompetence(editingExpense.id, competencia))}
                  </p>
                </div>

                <div className="space-y-2">
                  <Label htmlFor="novo_valor">Novo Valor</Label>
                  <div className="relative">
                    <span className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground text-sm">R$</span>
                    <Input
                      id="novo_valor"
                      value={formData.valor}
                      onChange={(e) => setFormData(prev => ({ ...prev, valor: e.target.value }))}
                      placeholder="0,00"
                      className="pl-10"
                    />
                  </div>
                </div>

                <div className="space-y-2">
                  <Label htmlFor="vigencia_inicio">Vigência a partir de</Label>
                  <Select
                    value={formData.vigencia_inicio}
                    onValueChange={(value) => setFormData(prev => ({ ...prev, vigencia_inicio: value }))}
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {competenceOptions.map(comp => (
                        <SelectItem key={comp} value={comp}>
                          {formatCompetence(comp)}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <p className="text-xs text-muted-foreground">
                    O valor será aplicado a partir deste mês. Meses anteriores mantêm o valor antigo.
                  </p>
                </div>

                <div className="space-y-2">
                  <Label htmlFor="motivo">Motivo da alteração</Label>
                  <Input
                    id="motivo"
                    value={formData.motivo_alteracao}
                    onChange={(e) => setFormData(prev => ({ ...prev, motivo_alteracao: e.target.value }))}
                    placeholder="Ex: Reajuste anual, troca de plano..."
                  />
                </div>
              </div>
            ) : (
              <>
                <div className="space-y-2">
                  <Label htmlFor="descricao">Descrição</Label>
                  <Input
                    id="descricao"
                    value={formData.descricao}
                    onChange={(e) => setFormData(prev => ({ ...prev, descricao: e.target.value }))}
                    placeholder="Ex: Aluguel, Internet, Energia"
                  />
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label htmlFor="valor">Valor</Label>
                    <div className="relative">
                      <span className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground text-sm">R$</span>
                      <Input
                        id="valor"
                        value={formData.valor}
                        onChange={(e) => setFormData(prev => ({ ...prev, valor: e.target.value }))}
                        placeholder="0,00"
                        className="pl-10"
                      />
                    </div>
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="dia_vencimento">Dia</Label>
                    <Select
                      value={formData.dia_vencimento}
                      onValueChange={(value) => setFormData(prev => ({ ...prev, dia_vencimento: value }))}
                    >
                      <SelectTrigger>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {Array.from({ length: 31 }, (_, i) => i + 1).map(day => (
                          <SelectItem key={day} value={day.toString()}>
                            Dia {day}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                </div>

                {!editingExpense && (
                  <div className="space-y-2">
                    <Label htmlFor="vigencia">Vigência a partir de</Label>
                    <Select
                      value={formData.vigencia_inicio}
                      onValueChange={(value) => setFormData(prev => ({ ...prev, vigencia_inicio: value }))}
                    >
                      <SelectTrigger>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {competenceOptions.map(comp => (
                          <SelectItem key={comp} value={comp}>
                            {formatCompetence(comp)}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                )}

                <div className="space-y-2">
                  <Label htmlFor="categoria">Categoria</Label>
                  <Select
                    value={formData.categoria_id}
                    onValueChange={(value) => setFormData(prev => ({ ...prev, categoria_id: value }))}
                  >
                    <SelectTrigger>
                      <SelectValue placeholder="Selecione uma categoria" />
                    </SelectTrigger>
                    <SelectContent>
                      {categories.map(cat => (
                        <SelectItem key={cat.id} value={cat.id}>
                          {cat.nome}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-2">
                  <Label>Centro de custo</Label>
                  <CostCenterSelect
                    companyId={companyId}
                    value={formData.cost_center_id}
                    onChange={(v) => setFormData(prev => ({ ...prev, cost_center_id: v }))}
                  />
                </div>

                <div className="space-y-2">
                  <Label htmlFor="observacao">Observação</Label>
                  <Textarea
                    id="observacao"
                    value={formData.observacao}
                    onChange={(e) => setFormData(prev => ({ ...prev, observacao: e.target.value }))}
                    placeholder="Informações adicionais..."
                    rows={2}
                  />
                </div>

                <div className="flex items-center justify-between rounded-none border p-3 bg-muted/30">
                  <div className="space-y-0.5">
                    <Label htmlFor="ativo" className="text-sm font-medium">Despesa ativa</Label>
                    <p className="text-xs text-muted-foreground">Despesas inativas não são contabilizadas</p>
                  </div>
                  <Switch
                    id="ativo"
                    checked={formData.ativo}
                    onCheckedChange={(checked) => setFormData(prev => ({ ...prev, ativo: checked }))}
                  />
                </div>
              </>
            )}

            <Separator />

            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" onClick={handleCloseDialog}>
                Cancelar
              </Button>
              <Button type="submit" disabled={isPending}>
                {isPending ? "Salvando..." : "Salvar"}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      {/* Sheet de Histórico */}
      <Sheet open={isHistoryOpen} onOpenChange={setIsHistoryOpen}>
        <SheetContent className="sm:max-w-md">
          <SheetHeader>
            <SheetTitle className="flex items-center gap-2">
              <History className="h-5 w-5 text-primary" />
              Histórico de Valores
            </SheetTitle>
          </SheetHeader>

          {selectedExpenseForHistory && (
            <div className="mt-6 space-y-6">
              <div className="bg-muted/50 rounded-none p-4 border">
                <p className="font-medium">{selectedExpenseForHistory.descricao}</p>
                <p className="text-sm text-muted-foreground mt-1">
                  Valor atual: {formatCurrency(getValueForCompetence(selectedExpenseForHistory.id, competencia))}
                </p>
              </div>

              <ScrollArea className="h-[calc(100vh-280px)]">
                <div className="space-y-3 pr-4">
                  {getExpenseHistory(selectedExpenseForHistory.id).length === 0 ? (
                    <p className="text-sm text-muted-foreground text-center py-8">
                      Nenhum histórico registrado
                    </p>
                  ) : (
                    getExpenseHistory(selectedExpenseForHistory.id).map((h, index) => (
                      <div 
                        key={h.id} 
                        className={`relative pl-6 pb-4 ${
                          index < getExpenseHistory(selectedExpenseForHistory.id).length - 1 
                            ? "border-l-2 border-border ml-2" 
                            : "ml-2"
                        }`}
                      >
                        <div className="absolute -left-[5px] top-0 h-3 w-3 rounded-none bg-primary border-2 border-background" />
                        <div className="bg-card rounded-none border p-3 shadow-sm">
                          <div className="flex items-center justify-between">
                            <span className="text-lg font-semibold text-destructive">
                              {formatCurrency(h.valor)}
                            </span>
                            {index === 0 && (
                              <Badge variant="outline" className="text-xs">Atual</Badge>
                            )}
                          </div>
                          <p className="text-sm text-muted-foreground mt-1">
                            {formatCompetence(h.vigencia_inicio)}
                            {h.vigencia_fim ? ` até ${formatCompetence(h.vigencia_fim)}` : " em diante"}
                          </p>
                          {h.motivo && (
                            <p className="text-xs text-muted-foreground mt-2 italic">
                              "{h.motivo}"
                            </p>
                          )}
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </ScrollArea>

              <Button 
                className="w-full" 
                onClick={() => {
                  setIsHistoryOpen(false);
                  handleOpenDialog(selectedExpenseForHistory, true);
                }}
              >
                <ArrowUpRight className="h-4 w-4 mr-2" />
                Alterar valor
              </Button>
            </div>
          )}
        </SheetContent>
      </Sheet>

      {/* Dialog de Bonificação / KPI */}
      <Dialog open={isBonusDialogOpen} onOpenChange={(open) => { setIsBonusDialogOpen(open); if (!open) { setEditingBonus(null); setSelectedEmployeeForBonus(null); } }}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Award className="h-5 w-5 text-amber-500" />
              {editingBonus ? "Editar" : "Nova"} Bonificação — {selectedEmployeeForBonus?.nome}
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-4 py-2">
            <div className="space-y-2">
              <Label>Descrição *</Label>
              <Input
                value={bonusForm.descricao}
                onChange={(e) => setBonusForm({ ...bonusForm, descricao: e.target.value })}
                placeholder="Ex: Meta de vendas atingida, Bônus trimestral..."
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-2">
                <Label>Valor (R$) *</Label>
                <Input
                  type="number"
                  step="0.01"
                  min="0"
                  value={bonusForm.valor}
                  onChange={(e) => setBonusForm({ ...bonusForm, valor: e.target.value })}
                  placeholder="0,00"
                />
              </div>
              <div className="space-y-2">
                <Label>Tipo</Label>
                <Select value={bonusForm.tipo} onValueChange={(v) => setBonusForm({ ...bonusForm, tipo: v })}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {BONUS_TYPES.map((t) => (
                      <SelectItem key={t.value} value={t.value}>{t.label}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div className="space-y-2">
              <Label>Observação</Label>
              <Textarea
                value={bonusForm.observacao}
                onChange={(e) => setBonusForm({ ...bonusForm, observacao: e.target.value })}
                placeholder="Observações adicionais..."
                rows={2}
              />
            </div>
            <p className="text-xs text-muted-foreground">Competência: {formatCompetence(currentCompetenceForBonuses)}</p>
          </div>
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setIsBonusDialogOpen(false)}>Cancelar</Button>
            <Button
              onClick={handleSaveBonus}
              disabled={!bonusForm.descricao.trim() || !bonusForm.valor || createBonusMutation.isPending || updateBonusMutation.isPending}
            >
              {(createBonusMutation.isPending || updateBonusMutation.isPending) ? "Salvando..." : "Salvar"}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
