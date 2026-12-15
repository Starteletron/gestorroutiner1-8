import { useState, useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { format, startOfMonth, endOfMonth, subMonths, parseISO, isBefore, addMonths } from "date-fns";
import { useTenant } from "@/contexts/TenantContext";
import { ptBR } from "date-fns/locale";
import { Button } from "@/components/ui/button";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  TrendingUp,
  TrendingDown,
  Users,
  CheckCircle2,
  Clock,
  AlertTriangle,
  PiggyBank,
  Calendar,
  Receipt,
  Wallet,
  Sun,
  Moon,
  ArrowUpRight,
  ArrowDownRight,
  RefreshCw,
} from "lucide-react";
import {
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  BarChart,
  Bar,
  PieChart,
  Pie,
  Cell,
  Legend,
  AreaChart,
  Area,
  ComposedChart,
  Line,
} from "recharts";

interface FinanceiroContabilDashboardProps {
  selectedMonth: string;
}

interface Income {
  id: string;
  descricao: string;
  categoria: string;
  valor: number;
  data_vencimento: string;
  data_recebimento: string | null;
  status: string;
  company_id: string | null;
  companies: { razao_social: string; nome_fantasia: string | null } | null;
}

interface Expense {
  id: string;
  descricao: string;
  categoria: string;
  valor: number;
  data_vencimento: string;
  data_pagamento: string | null;
  status: string;
  fornecedor: string | null;
}

const formatCurrency = (value: number) => {
  return new Intl.NumberFormat("pt-BR", {
    style: "currency",
    currency: "BRL",
  }).format(value);
};

const formatCurrencyShort = (value: number) => {
  if (value >= 1000000) {
    return `R$ ${(value / 1000000).toFixed(1)}M`;
  }
  if (value >= 1000) {
    return `R$ ${(value / 1000).toFixed(1)}K`;
  }
  return formatCurrency(value);
};

const categoriasReceita = [
  { value: "honorarios", label: "Honorários" },
  { value: "certificado", label: "Certificado Digital" },
  { value: "consultoria", label: "Consultoria" },
  { value: "abertura", label: "Abertura de Empresa" },
  { value: "outros", label: "Outros" },
];

const categoriasDespesa = [
  { value: "aluguel", label: "Aluguel" },
  { value: "salarios", label: "Salários" },
  { value: "software", label: "Software/Sistemas" },
  { value: "impostos", label: "Impostos" },
  { value: "marketing", label: "Marketing" },
  { value: "equipamentos", label: "Equipamentos" },
  { value: "outros", label: "Outros" },
];

// Cores para os gráficos
const CHART_COLORS = {
  gold: "hsl(43 96% 50%)",
  green: "hsl(142 76% 45%)",
  blue: "hsl(206 100% 50%)",
  red: "hsl(0 84% 60%)",
  purple: "hsl(280 65% 60%)",
  orange: "hsl(38 92% 50%)",
  cyan: "hsl(180 70% 50%)",
};

const PIE_COLORS = [
  CHART_COLORS.gold,
  CHART_COLORS.green,
  CHART_COLORS.blue,
  CHART_COLORS.purple,
  CHART_COLORS.orange,
  CHART_COLORS.cyan,
];

export default function FinanceiroContabilDashboard({
  selectedMonth,
}: FinanceiroContabilDashboardProps) {
  const { tenant } = useTenant();
  const [isDarkMode, setIsDarkMode] = useState(true);
  const queryClient = useQueryClient();
  const competenciaDate = parseISO(`${selectedMonth}-01`);
  const startDate = format(startOfMonth(competenciaDate), "yyyy-MM-dd");
  const endDate = format(endOfMonth(competenciaDate), "yyyy-MM-dd");

  // Últimos 6 meses para gráficos
  const last6Months = Array.from({ length: 6 }, (_, i) => {
    const date = subMonths(competenciaDate, 5 - i);
    return format(date, "yyyy-MM");
  });

  // Queries
  const { data: income = [] } = useQuery({
    queryKey: ["accounting-income", selectedMonth],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("accounting_income")
        .select("*, companies(razao_social, nome_fantasia)")
        .gte("data_vencimento", startDate)
        .lte("data_vencimento", endDate)
        .order("data_vencimento");
      if (error) throw error;
      return data as Income[];
    },
  });

  const { data: expenses = [] } = useQuery({
    queryKey: ["accounting-expenses", selectedMonth],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("accounting_expenses")
        .select("*")
        .gte("data_vencimento", startDate)
        .lte("data_vencimento", endDate)
        .order("data_vencimento");
      if (error) throw error;
      return data as Expense[];
    },
  });

  const { data: companies = [] } = useQuery({
    queryKey: ["companies-list"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("companies")
        .select("id, razao_social, nome_fantasia, status, valor_plano")
        .eq("status", "ativo")
        .order("razao_social");
      if (error) throw error;
      return data;
    },
  });

  // Histórico de receitas/despesas
  const { data: historicalIncome = [] } = useQuery({
    queryKey: ["historical-income", last6Months],
    queryFn: async () => {
      const promises = last6Months.map(async (month) => {
        const start = format(startOfMonth(parseISO(`${month}-01`)), "yyyy-MM-dd");
        const end = format(endOfMonth(parseISO(`${month}-01`)), "yyyy-MM-dd");
        const { data } = await supabase
          .from("accounting_income")
          .select("valor, status")
          .gte("data_vencimento", start)
          .lte("data_vencimento", end);
        return { month, data: data || [] };
      });
      return Promise.all(promises);
    },
  });

  const { data: historicalExpenses = [] } = useQuery({
    queryKey: ["historical-expenses", last6Months],
    queryFn: async () => {
      const promises = last6Months.map(async (month) => {
        const start = format(startOfMonth(parseISO(`${month}-01`)), "yyyy-MM-dd");
        const end = format(endOfMonth(parseISO(`${month}-01`)), "yyyy-MM-dd");
        const { data } = await supabase
          .from("accounting_expenses")
          .select("valor, status")
          .gte("data_vencimento", start)
          .lte("data_vencimento", end);
        return { month, data: data || [] };
      });
      return Promise.all(promises);
    },
  });

  // Mutations para marcar como pago
  const updateIncomeStatus = useMutation({
    mutationFn: async ({
      id,
      status,
      data_recebimento,
    }: {
      id: string;
      status: string;
      data_recebimento?: string;
    }) => {
      const { data: current, error: fetchError } = await supabase
        .from("accounting_income")
        .select("company_id, referencia, categoria")
        .eq("id", id)
        .maybeSingle();
      if (fetchError) throw fetchError;

      const updatePayload = { status, data_recebimento: data_recebimento || null };

      if (current?.categoria === "honorarios" && current.company_id && current.referencia) {
        const { error } = await supabase
          .from("accounting_income")
          .update(updatePayload)
          .eq("company_id", current.company_id)
          .eq("referencia", current.referencia)
          .eq("categoria", "honorarios");
        if (error) throw error;
      } else {
        const { error } = await supabase
          .from("accounting_income")
          .update(updatePayload)
          .eq("id", id);
        if (error) throw error;
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["accounting-income", selectedMonth] });
      queryClient.invalidateQueries({ queryKey: ["accounting-income"] });
      queryClient.invalidateQueries({ queryKey: ["historical-income"] });
      toast.success("Receita marcada como recebida!");
    },
    onError: (error: any) => {
      toast.error(error?.message || "Não foi possível marcar a receita como recebida");
    },
  });

  const updateExpenseStatus = useMutation({
    mutationFn: async ({
      id,
      status,
      data_pagamento,
    }: {
      id: string;
      status: string;
      data_pagamento?: string;
    }) => {
      const { error } = await supabase
        .from("accounting_expenses")
        .update({ status, data_pagamento: data_pagamento || null })
        .eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["accounting-expenses", selectedMonth] });
      queryClient.invalidateQueries({ queryKey: ["accounting-expenses"] });
      queryClient.invalidateQueries({ queryKey: ["historical-expenses"] });
      toast.success("Despesa marcada como paga!");
    },
    onError: (error: any) => {
      toast.error(error?.message || "Não foi possível marcar a despesa como paga");
    },
  });

  // Mutation para renovar cobrança (criar nova para o próximo mês)
  const renewIncome = useMutation({
    mutationFn: async (incomeItem: Income) => {
      // Calcular próximo mês baseado na referência ou data_vencimento
      const currentDate = incomeItem.data_vencimento 
        ? parseISO(incomeItem.data_vencimento) 
        : new Date();
      const nextMonth = addMonths(currentDate, 1);
      const nextMonthRef = format(nextMonth, "yyyy-MM");
      
      // Verificar se já existe cobrança para o próximo mês
      const existingQuery = supabase
        .from("accounting_income")
        .select("id")
        .eq("categoria", incomeItem.categoria)
        .eq("descricao", incomeItem.descricao);
      
      if (incomeItem.company_id) {
        existingQuery.eq("company_id", incomeItem.company_id);
      }
      
      // Verificar por referência ou por data
      const { data: existing } = await existingQuery
        .gte("data_vencimento", format(startOfMonth(nextMonth), "yyyy-MM-dd"))
        .lte("data_vencimento", format(endOfMonth(nextMonth), "yyyy-MM-dd"));
      
      if (existing && existing.length > 0) {
        throw new Error(`Já existe cobrança para ${format(nextMonth, "MMMM/yyyy", { locale: ptBR })}`);
      }
      
      // Calcular nova data de vencimento (mesmo dia do mês)
      const originalDay = new Date(incomeItem.data_vencimento).getDate();
      const newDueDate = new Date(nextMonth.getFullYear(), nextMonth.getMonth(), originalDay);
      
      // Criar nova cobrança
      const { error } = await supabase.from("accounting_income").insert({
        descricao: incomeItem.descricao,
        categoria: incomeItem.categoria,
        valor: incomeItem.valor,
        data_vencimento: format(newDueDate, "yyyy-MM-dd"),
        status: "pendente", // Sempre pendente pois é uma cobrança futura
        company_id: incomeItem.company_id,
        referencia: nextMonthRef,
        tenant_id: tenant?.id || null,
      } as any);
      
      if (error) throw error;
      return nextMonthRef;
    },
    onSuccess: (nextMonthRef) => {
      queryClient.invalidateQueries({ queryKey: ["accounting-income"] });
      queryClient.invalidateQueries({ queryKey: ["historical-income"] });
      toast.success(`Cobrança renovada para ${nextMonthRef}!`);
    },
    onError: (error: any) => {
      toast.error(error?.message || "Não foi possível renovar a cobrança");
    },
  });

  // Cálculos
  const totalReceitas = income.reduce((acc, i) => acc + (i.valor || 0), 0);
  const receitasRecebidas = income
    .filter((i) => i.status === "recebido")
    .reduce((acc, i) => acc + (i.valor || 0), 0);
  const receitasPendentes = income
    .filter((i) => i.status === "pendente")
    .reduce((acc, i) => acc + (i.valor || 0), 0);

  const totalDespesas = expenses.reduce((acc, e) => acc + (e.valor || 0), 0);
  const despesasPagas = expenses
    .filter((e) => e.status === "pago")
    .reduce((acc, e) => acc + (e.valor || 0), 0);
  const despesasPendentes = expenses
    .filter((e) => e.status === "pendente")
    .reduce((acc, e) => acc + (e.valor || 0), 0);

  const saldoPrevisto = totalReceitas - totalDespesas;
  const saldoRealizado = receitasRecebidas - despesasPagas;

  const clientesAtivos = companies.filter((c: any) => c.status === "ativo").length;
  const receitaEsperadaClientes = companies.reduce(
    (acc: number, c: any) => acc + (c.valor_plano || 0),
    0
  );

  // Transações atrasadas
  const today = new Date();
  const receitasAtrasadas = income.filter(
    (i) => i.status === "pendente" && isBefore(new Date(i.data_vencimento), today)
  );
  const despesasAtrasadas = expenses.filter(
    (e) => e.status === "pendente" && isBefore(new Date(e.data_vencimento), today)
  );

  // Percentual de recebimento
  const percentualRecebido =
    totalReceitas > 0 ? (receitasRecebidas / totalReceitas) * 100 : 0;
  const percentualPago =
    totalDespesas > 0 ? (despesasPagas / totalDespesas) * 100 : 0;

  // Dados para gráfico de evolução
  const chartData = last6Months.map((month) => {
    const incomeData = historicalIncome.find((h) => h.month === month)?.data || [];
    const expenseData = historicalExpenses.find((h) => h.month === month)?.data || [];

    const receitas = incomeData.reduce((acc: number, i: any) => acc + (i.valor || 0), 0);
    const despesas = expenseData.reduce((acc: number, e: any) => acc + (e.valor || 0), 0);
    const lucro = receitas - despesas;
    const clientesCount = companies.length || 1;
    const ticketMedio = receitas / clientesCount;

    const date = parseISO(`${month}-01`);
    return {
      name: format(date, "MMM/yy", { locale: ptBR }),
      receitas,
      despesas,
      lucro,
      ticketMedio,
    };
  });

  // Dados para gráfico de categorias de despesas
  const despesasPorCategoria = categoriasDespesa.map((cat) => ({
    name: cat.label,
    value: expenses
      .filter((e) => e.categoria === cat.value)
      .reduce((acc, e) => acc + (e.valor || 0), 0),
  })).filter((d) => d.value > 0);

  // Dados para gráfico de receitas por categoria
  const receitasPorCategoria = categoriasReceita.map((cat) => ({
    name: cat.label,
    value: income
      .filter((i) => i.categoria === cat.value)
      .reduce((acc, i) => acc + (i.valor || 0), 0),
  })).filter((r) => r.value > 0);

  // Faturamento por cliente (ranking)
  const faturamentoPorCliente = useMemo(() => {
    const clienteMap = new Map<string, { nome: string; valor: number }>();
    
    income.forEach((i) => {
      if (i.company_id && i.companies) {
        const nome = i.companies.nome_fantasia || i.companies.razao_social;
        const existing = clienteMap.get(i.company_id) || { nome, valor: 0 };
        clienteMap.set(i.company_id, {
          nome,
          valor: existing.valor + (i.valor || 0),
        });
      }
    });

    const sorted = Array.from(clienteMap.values())
      .sort((a, b) => b.valor - a.valor)
      .slice(0, 10);

    const maxValor = sorted[0]?.valor || 1;
    return sorted.map((c) => ({
      ...c,
      percentual: (c.valor / maxValor) * 100,
    }));
  }, [income]);

  // Próximos vencimentos (5 primeiros)
  const proximosVencimentosReceitas = income
    .filter((i) => i.status === "pendente")
    .sort(
      (a, b) =>
        new Date(a.data_vencimento).getTime() - new Date(b.data_vencimento).getTime()
    )
    .slice(0, 5);

  const proximosVencimentosDespesas = expenses
    .filter((e) => e.status === "pendente")
    .sort(
      (a, b) =>
        new Date(a.data_vencimento).getTime() - new Date(b.data_vencimento).getTime()
    )
    .slice(0, 5);

  // Estilos baseados no tema
  const theme = isDarkMode ? {
    bg: "bg-gradient-to-br from-primary via-primary/95 to-primary/90",
    cardBg: "bg-white/5",
    cardBorder: "border-white/10",
    text: "text-white",
    textMuted: "text-white/60",
    textSubtle: "text-white/40",
    accent: "text-accent",
    accentBg: "bg-accent",
    gridStroke: "rgba(255,255,255,0.1)",
    axisColor: "rgba(255,255,255,0.5)",
    tooltipBg: "hsl(222 47% 15%)",
    tooltipBorder: "rgba(255,255,255,0.1)",
  } : {
    bg: "bg-gradient-to-br from-slate-50 via-white to-slate-100",
    cardBg: "bg-white",
    cardBorder: "border-slate-200",
    text: "text-slate-900",
    textMuted: "text-slate-600",
    textSubtle: "text-slate-400",
    accent: "text-primary",
    accentBg: "bg-primary",
    gridStroke: "rgba(0,0,0,0.1)",
    axisColor: "rgba(0,0,0,0.5)",
    tooltipBg: "#ffffff",
    tooltipBorder: "rgba(0,0,0,0.1)",
  };

  return (
    <div className={`space-y-6 p-6 rounded-2xl ${theme.bg}`}>
      {/* Header com Toggle de Tema */}
      <div className="flex items-center justify-between pb-4 border-b border-white/10">
        <div className="flex items-center gap-3">
          <div className={`h-12 w-12 rounded-xl ${isDarkMode ? 'bg-accent/20' : 'bg-primary/10'} flex items-center justify-center`}>
            <Wallet className={`h-6 w-6 ${isDarkMode ? 'text-accent' : 'text-primary'}`} />
          </div>
          <div>
            <h2 className={`text-xl font-bold ${theme.text} tracking-wide`}>DASHBOARD FINANCEIRO</h2>
            <p className={`text-sm ${theme.textMuted} uppercase tracking-widest`}>
              {format(competenciaDate, "MMMM 'de' yyyy", { locale: ptBR })}
            </p>
          </div>
        </div>
        <Button
          variant="ghost"
          size="icon"
          onClick={() => setIsDarkMode(!isDarkMode)}
          className={`rounded-full ${isDarkMode ? 'bg-white/10 hover:bg-white/20 text-white' : 'bg-slate-100 hover:bg-slate-200 text-slate-900'}`}
        >
          {isDarkMode ? <Sun className="h-5 w-5" /> : <Moon className="h-5 w-5" />}
        </Button>
      </div>

      {/* Indicadores Principais - Grid 4 colunas */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Faturamento */}
        <div className={`relative overflow-hidden rounded-2xl ${theme.cardBg} border ${theme.cardBorder} p-5 shadow-lg`}>
          <div className="absolute top-0 left-0 w-full h-1.5 bg-gradient-to-r from-accent via-accent/80 to-accent/50" />
          <div className="flex items-center justify-between mb-3">
            <span className={`text-xs font-semibold uppercase tracking-wider ${isDarkMode ? 'text-accent' : 'text-primary'}`}>
              Faturamento
            </span>
            <TrendingUp className={`h-4 w-4 ${isDarkMode ? 'text-accent' : 'text-primary'}`} />
          </div>
          <p className={`text-3xl font-bold ${theme.text}`}>{formatCurrency(totalReceitas)}</p>
          <div className="mt-4 space-y-2">
            <div className="flex items-center justify-between text-sm">
              <span className={theme.textMuted}>Recebido</span>
              <span className="text-emerald-500 font-medium">{formatCurrency(receitasRecebidas)}</span>
            </div>
            <div className="h-2 bg-black/10 dark:bg-white/10 rounded-full overflow-hidden">
              <div 
                className="h-full bg-gradient-to-r from-accent to-accent/70 rounded-full transition-all duration-500"
                style={{ width: `${percentualRecebido}%` }}
              />
            </div>
            <p className={`text-xs ${theme.textSubtle}`}>{percentualRecebido.toFixed(1)}% do total</p>
          </div>
        </div>

        {/* A Receber */}
        <div className={`relative overflow-hidden rounded-2xl ${theme.cardBg} border ${theme.cardBorder} p-5 shadow-lg`}>
          <div className="absolute top-0 left-0 w-full h-1.5 bg-gradient-to-r from-emerald-400 via-emerald-500/80 to-emerald-500/50" />
          <div className="flex items-center justify-between mb-3">
            <span className="text-xs font-semibold uppercase tracking-wider text-emerald-500">
              A Receber
            </span>
            <Clock className="h-4 w-4 text-emerald-500" />
          </div>
          <p className={`text-3xl font-bold ${theme.text}`}>{formatCurrency(receitasPendentes)}</p>
          <div className="mt-4 flex items-center gap-3">
            <div className="flex-1">
              <div className="flex items-center gap-2">
                <div className="h-8 w-8 rounded-lg bg-emerald-500/20 flex items-center justify-center">
                  <ArrowUpRight className="h-4 w-4 text-emerald-500" />
                </div>
                <div>
                  <p className={`text-sm font-medium ${theme.text}`}>{income.filter((i) => i.status === "pendente").length}</p>
                  <p className={`text-xs ${theme.textMuted}`}>Pendentes</p>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Despesas */}
        <div className={`relative overflow-hidden rounded-2xl ${theme.cardBg} border ${theme.cardBorder} p-5 shadow-lg`}>
          <div className="absolute top-0 left-0 w-full h-1.5 bg-gradient-to-r from-red-400 via-red-500/80 to-red-500/50" />
          <div className="flex items-center justify-between mb-3">
            <span className="text-xs font-semibold uppercase tracking-wider text-red-500">
              Despesas
            </span>
            <ArrowDownRight className="h-4 w-4 text-red-500" />
          </div>
          <p className={`text-3xl font-bold ${theme.text}`}>{formatCurrency(totalDespesas)}</p>
          <div className="mt-4 space-y-2">
            <div className="flex items-center justify-between text-sm">
              <span className={theme.textMuted}>Pago</span>
              <span className="text-red-500 font-medium">{formatCurrency(despesasPagas)}</span>
            </div>
            <div className="h-2 bg-black/10 dark:bg-white/10 rounded-full overflow-hidden">
              <div 
                className="h-full bg-gradient-to-r from-red-400 to-red-500/70 rounded-full transition-all duration-500"
                style={{ width: `${percentualPago}%` }}
              />
            </div>
            <p className={`text-xs ${theme.textSubtle}`}>{percentualPago.toFixed(1)}% do total</p>
          </div>
        </div>

        {/* Saldo / Lucro */}
        <div className={`relative overflow-hidden rounded-2xl ${theme.cardBg} border ${theme.cardBorder} p-5 shadow-lg`}>
          <div className={`absolute top-0 left-0 w-full h-1.5 bg-gradient-to-r ${saldoPrevisto >= 0 ? 'from-accent via-accent/80 to-emerald-400' : 'from-orange-400 via-red-400/80 to-red-500'}`} />
          <div className="flex items-center justify-between mb-3">
            <span className={`text-xs font-semibold uppercase tracking-wider ${saldoPrevisto >= 0 ? (isDarkMode ? 'text-accent' : 'text-primary') : 'text-orange-500'}`}>
              Saldo Previsto
            </span>
            {saldoPrevisto >= 0 ? (
              <TrendingUp className={`h-4 w-4 ${isDarkMode ? 'text-accent' : 'text-primary'}`} />
            ) : (
              <TrendingDown className="h-4 w-4 text-orange-500" />
            )}
          </div>
          <p className={`text-3xl font-bold ${theme.text}`}>{formatCurrency(saldoPrevisto)}</p>
          <div className="mt-4">
            <div className="flex items-center gap-2">
              <div className={`h-8 w-8 rounded-lg ${saldoPrevisto >= 0 ? 'bg-emerald-500/20' : 'bg-orange-500/20'} flex items-center justify-center`}>
                <Wallet className={`h-4 w-4 ${saldoPrevisto >= 0 ? 'text-emerald-500' : 'text-orange-500'}`} />
              </div>
              <div>
                <p className={`text-sm font-medium ${theme.text}`}>{formatCurrency(saldoRealizado)}</p>
                <p className={`text-xs ${theme.textMuted}`}>Realizado</p>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Cards secundários */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className={`rounded-xl ${theme.cardBg} border ${theme.cardBorder} p-4`}>
          <div className="flex items-center justify-between">
            <div>
              <p className={`text-xs ${theme.textMuted} uppercase tracking-wider`}>Clientes Ativos</p>
              <p className={`text-2xl font-bold mt-1 ${isDarkMode ? 'text-accent' : 'text-primary'}`}>{clientesAtivos}</p>
            </div>
            <div className={`h-10 w-10 rounded-full ${isDarkMode ? 'bg-accent/20' : 'bg-primary/10'} flex items-center justify-center`}>
              <Users className={`h-5 w-5 ${isDarkMode ? 'text-accent' : 'text-primary'}`} />
            </div>
          </div>
          <p className={`text-xs ${theme.textSubtle} mt-2`}>
            Potencial: {formatCurrency(receitaEsperadaClientes)}/mês
          </p>
        </div>

        <div className={`rounded-xl ${theme.cardBg} border ${theme.cardBorder} p-4`}>
          <div className="flex items-center justify-between">
            <div>
              <p className={`text-xs ${theme.textMuted} uppercase tracking-wider`}>Recebidos</p>
              <p className="text-2xl font-bold text-emerald-500 mt-1">{income.filter((i) => i.status === "recebido").length}</p>
            </div>
            <div className="h-10 w-10 rounded-full bg-emerald-500/20 flex items-center justify-center">
              <CheckCircle2 className="h-5 w-5 text-emerald-500" />
            </div>
          </div>
          <p className={`text-xs ${theme.textSubtle} mt-2`}>{formatCurrency(receitasRecebidas)}</p>
        </div>

        <div className={`rounded-xl ${theme.cardBg} border ${theme.cardBorder} p-4`}>
          <div className="flex items-center justify-between">
            <div>
              <p className={`text-xs ${theme.textMuted} uppercase tracking-wider`}>Pendentes</p>
              <p className="text-2xl font-bold text-yellow-500 mt-1">{income.filter((i) => i.status === "pendente").length}</p>
            </div>
            <div className="h-10 w-10 rounded-full bg-yellow-500/20 flex items-center justify-center">
              <Clock className="h-5 w-5 text-yellow-500" />
            </div>
          </div>
          <p className={`text-xs ${theme.textSubtle} mt-2`}>{formatCurrency(receitasPendentes)}</p>
        </div>

        <div className={`rounded-xl ${theme.cardBg} border ${theme.cardBorder} p-4`}>
          <div className="flex items-center justify-between">
            <div>
              <p className={`text-xs ${theme.textMuted} uppercase tracking-wider`}>Em Atraso</p>
              <p className="text-2xl font-bold text-red-500 mt-1">{receitasAtrasadas.length}</p>
            </div>
            <div className="h-10 w-10 rounded-full bg-red-500/20 flex items-center justify-center">
              <AlertTriangle className="h-5 w-5 text-red-500" />
            </div>
          </div>
          <p className={`text-xs ${theme.textSubtle} mt-2`}>
            {formatCurrency(receitasAtrasadas.reduce((acc, i) => acc + i.valor, 0))}
          </p>
        </div>
      </div>

      {/* Alertas de Atraso */}
      {(receitasAtrasadas.length > 0 || despesasAtrasadas.length > 0) && (
        <div className={`rounded-2xl ${isDarkMode ? 'bg-gradient-to-r from-red-500/10 to-orange-500/10 border-red-500/30' : 'bg-gradient-to-r from-red-50 to-orange-50 border-red-200'} border p-5`}>
          <div className="flex items-center gap-2 mb-4">
            <AlertTriangle className="h-5 w-5 text-red-500" />
            <h3 className={`text-sm font-semibold ${theme.text} uppercase tracking-wider`}>Pendências em Atraso</h3>
          </div>
          <div className="grid md:grid-cols-2 gap-4">
            {receitasAtrasadas.length > 0 && (
              <div className="space-y-2">
                <p className="text-xs text-red-500 font-medium">
                  {receitasAtrasadas.length} receita(s) atrasada(s)
                </p>
                {receitasAtrasadas.slice(0, 3).map((item) => (
                  <div
                    key={item.id}
                    className={`flex items-center justify-between ${theme.cardBg} p-3 rounded-xl border ${theme.cardBorder}`}
                  >
                    <div>
                      <p className={`text-sm font-medium ${theme.text}`}>{item.descricao}</p>
                      <p className={`text-xs ${theme.textMuted}`}>
                        Venc: {format(new Date(item.data_vencimento), "dd/MM")}
                      </p>
                    </div>
                    <div className="text-right flex items-center gap-2">
                      <p className={`text-sm font-bold ${isDarkMode ? 'text-accent' : 'text-primary'}`}>
                        {formatCurrency(item.valor)}
                      </p>
                      <Button
                        size="sm"
                        className={`h-7 ${isDarkMode ? 'bg-accent hover:bg-accent/80 text-primary' : 'bg-primary hover:bg-primary/90 text-white'}`}
                        onClick={() => renewIncome.mutate(item)}
                        disabled={renewIncome.isPending}
                        title="Renovar para próximo mês"
                      >
                        <RefreshCw className={`h-4 w-4 mr-1 ${renewIncome.isPending ? 'animate-spin' : ''}`} />
                        Renovar
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            )}
            {despesasAtrasadas.length > 0 && (
              <div className="space-y-2">
                <p className="text-xs text-orange-500 font-medium">
                  {despesasAtrasadas.length} despesa(s) atrasada(s)
                </p>
                {despesasAtrasadas.slice(0, 3).map((item) => (
                  <div
                    key={item.id}
                    className={`flex items-center justify-between ${theme.cardBg} p-3 rounded-xl border ${theme.cardBorder}`}
                  >
                    <div>
                      <p className={`text-sm font-medium ${theme.text}`}>{item.descricao}</p>
                      <p className={`text-xs ${theme.textMuted}`}>
                        Venc: {format(new Date(item.data_vencimento), "dd/MM")}
                      </p>
                    </div>
                    <div className="text-right flex items-center gap-2">
                      <p className="text-sm font-bold text-red-500">
                        {formatCurrency(item.valor)}
                      </p>
                      <Button
                        size="sm"
                        variant="outline"
                        className={`h-7 ${isDarkMode ? 'border-white/20 text-white hover:bg-white/10' : 'border-slate-300 text-slate-700 hover:bg-slate-100'}`}
                        onClick={() =>
                          updateExpenseStatus.mutate({
                            id: item.id,
                            status: "pago",
                            data_pagamento: format(new Date(), "yyyy-MM-dd"),
                          })
                        }
                      >
                        Pagar
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Gráficos */}
      <div className="grid lg:grid-cols-2 gap-6">
        {/* Evolução Financeira - Area Chart */}
        <div className={`rounded-2xl ${theme.cardBg} border ${theme.cardBorder} p-5 shadow-lg`}>
          <div className="flex items-center gap-2 mb-4">
            <TrendingUp className={`h-5 w-5 ${isDarkMode ? 'text-accent' : 'text-primary'}`} />
            <h3 className={`text-sm font-semibold ${theme.text} uppercase tracking-wider`}>Evolução Financeira</h3>
          </div>
          <div className="h-[300px]">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={chartData}>
                <defs>
                  <linearGradient id="colorReceitas" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor={CHART_COLORS.gold} stopOpacity={0.3}/>
                    <stop offset="95%" stopColor={CHART_COLORS.gold} stopOpacity={0}/>
                  </linearGradient>
                  <linearGradient id="colorDespesas" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor={CHART_COLORS.red} stopOpacity={0.3}/>
                    <stop offset="95%" stopColor={CHART_COLORS.red} stopOpacity={0}/>
                  </linearGradient>
                  <linearGradient id="colorLucro" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor={CHART_COLORS.green} stopOpacity={0.3}/>
                    <stop offset="95%" stopColor={CHART_COLORS.green} stopOpacity={0}/>
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke={theme.gridStroke} />
                <XAxis 
                  dataKey="name" 
                  tick={{ fontSize: 11, fill: theme.axisColor }} 
                  stroke={theme.gridStroke}
                />
                <YAxis
                  tick={{ fontSize: 11, fill: theme.axisColor }}
                  stroke={theme.gridStroke}
                  tickFormatter={(value) => formatCurrencyShort(value)}
                />
                <Tooltip 
                  contentStyle={{ 
                    backgroundColor: theme.tooltipBg, 
                    border: `1px solid ${theme.tooltipBorder}`,
                    borderRadius: '12px',
                    color: isDarkMode ? 'white' : '#1e293b'
                  }}
                  formatter={(value: number) => formatCurrency(value)}
                />
                <Legend 
                  formatter={(value) => <span style={{ color: theme.axisColor }}>{value}</span>}
                />
                <Area
                  type="monotone"
                  dataKey="receitas"
                  name="Receitas"
                  stroke={CHART_COLORS.gold}
                  strokeWidth={2}
                  fillOpacity={1}
                  fill="url(#colorReceitas)"
                />
                <Area
                  type="monotone"
                  dataKey="despesas"
                  name="Despesas"
                  stroke={CHART_COLORS.red}
                  strokeWidth={2}
                  fillOpacity={1}
                  fill="url(#colorDespesas)"
                />
                <Area
                  type="monotone"
                  dataKey="lucro"
                  name="Lucro"
                  stroke={CHART_COLORS.green}
                  strokeWidth={2}
                  fillOpacity={1}
                  fill="url(#colorLucro)"
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Distribuição de Despesas - Pie Chart */}
        <div className={`rounded-2xl ${theme.cardBg} border ${theme.cardBorder} p-5 shadow-lg`}>
          <div className="flex items-center gap-2 mb-4">
            <PiggyBank className={`h-5 w-5 ${isDarkMode ? 'text-accent' : 'text-primary'}`} />
            <h3 className={`text-sm font-semibold ${theme.text} uppercase tracking-wider`}>Distribuição de Despesas</h3>
          </div>
          {despesasPorCategoria.length > 0 ? (
            <div className="h-[300px]">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={despesasPorCategoria}
                    cx="50%"
                    cy="50%"
                    innerRadius={70}
                    outerRadius={110}
                    paddingAngle={3}
                    dataKey="value"
                    label={({ name, percent }) =>
                      `${name} (${(percent * 100).toFixed(0)}%)`
                    }
                    labelLine={{ stroke: theme.axisColor }}
                  >
                    {despesasPorCategoria.map((entry, index) => (
                      <Cell
                        key={`cell-${index}`}
                        fill={PIE_COLORS[index % PIE_COLORS.length]}
                      />
                    ))}
                  </Pie>
                  <Tooltip
                    formatter={(value: number) => formatCurrency(value)}
                    contentStyle={{ 
                      backgroundColor: theme.tooltipBg, 
                      border: `1px solid ${theme.tooltipBorder}`,
                      borderRadius: '12px',
                      color: isDarkMode ? 'white' : '#1e293b'
                    }}
                  />
                </PieChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <div className={`h-[300px] flex items-center justify-center ${theme.textMuted}`}>
              Sem despesas no período
            </div>
          )}
        </div>
      </div>

      {/* Faturamento x Ticket Médio */}
      <div className={`rounded-2xl ${theme.cardBg} border ${theme.cardBorder} p-5 shadow-lg`}>
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-2">
            <TrendingUp className={`h-5 w-5 ${isDarkMode ? 'text-accent' : 'text-primary'}`} />
            <h3 className={`text-sm font-semibold ${theme.text} uppercase tracking-wider`}>Faturamento x Ticket Médio</h3>
          </div>
          <div className="flex items-center gap-4 text-xs">
            <div className="flex items-center gap-1.5">
              <div className="w-3 h-3 rounded" style={{ backgroundColor: CHART_COLORS.gold }} />
              <span className={theme.textMuted}>Faturamento</span>
            </div>
            <div className="flex items-center gap-1.5">
              <div className="w-3 h-3 rounded-full" style={{ backgroundColor: CHART_COLORS.green }} />
              <span className={theme.textMuted}>Ticket Médio</span>
            </div>
          </div>
        </div>
        <div className="h-[280px]">
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart data={chartData}>
              <defs>
                <linearGradient id="barGradient" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor={CHART_COLORS.gold} stopOpacity={1} />
                  <stop offset="100%" stopColor={CHART_COLORS.orange} stopOpacity={0.8} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke={theme.gridStroke} vertical={false} />
              <XAxis
                dataKey="name"
                tick={{ fontSize: 11, fill: theme.axisColor }}
                stroke={theme.gridStroke}
                axisLine={false}
              />
              <YAxis
                yAxisId="left"
                tick={{ fontSize: 11, fill: theme.axisColor }}
                stroke={theme.gridStroke}
                tickFormatter={(v) => formatCurrencyShort(v)}
                axisLine={false}
              />
              <YAxis
                yAxisId="right"
                orientation="right"
                tick={{ fontSize: 11, fill: theme.axisColor }}
                stroke={theme.gridStroke}
                tickFormatter={(v) => formatCurrencyShort(v)}
                axisLine={false}
              />
              <Tooltip
                formatter={(value: number, name: string) => [
                  formatCurrency(value),
                  name === "receitas" ? "Faturamento" : "Ticket Médio",
                ]}
                contentStyle={{
                  backgroundColor: theme.tooltipBg,
                  border: `1px solid ${theme.tooltipBorder}`,
                  borderRadius: "12px",
                  color: isDarkMode ? "white" : "#1e293b",
                }}
              />
              <Bar
                yAxisId="left"
                dataKey="receitas"
                fill="url(#barGradient)"
                radius={[6, 6, 0, 0]}
                name="receitas"
              />
              <Line
                yAxisId="right"
                type="monotone"
                dataKey="ticketMedio"
                stroke={CHART_COLORS.green}
                strokeWidth={3}
                dot={{ fill: CHART_COLORS.green, strokeWidth: 2, r: 5 }}
                name="ticketMedio"
              />
            </ComposedChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Faturamento por Cliente */}
      <div className={`rounded-2xl ${theme.cardBg} border ${theme.cardBorder} p-5 shadow-lg`}>
        <div className="flex items-center gap-2 mb-4">
          <Users className={`h-5 w-5 ${isDarkMode ? 'text-accent' : 'text-primary'}`} />
          <h3 className={`text-sm font-semibold ${theme.text} uppercase tracking-wider`}>Faturamento por Cliente</h3>
        </div>
        {faturamentoPorCliente.length > 0 ? (
          <div className="space-y-3 max-h-[400px] overflow-y-auto">
            {faturamentoPorCliente.map((cliente, index) => (
              <div key={index} className="group">
                <div className="flex items-center justify-between mb-1.5">
                  <span className={`text-sm font-medium ${theme.text} truncate flex-1 mr-4`}>
                    {cliente.nome}
                  </span>
                  <span className={`text-sm font-bold ${isDarkMode ? 'text-accent' : 'text-primary'} whitespace-nowrap`}>
                    {formatCurrency(cliente.valor)}
                  </span>
                </div>
                <div className="relative h-6 rounded-lg overflow-hidden bg-white/5">
                  <div
                    className="absolute inset-y-0 left-0 rounded-lg bg-gradient-to-r from-emerald-500 to-emerald-400 transition-all duration-500 group-hover:brightness-110"
                    style={{ width: `${cliente.percentual}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div className={`py-8 text-center ${theme.textMuted}`}>
            Nenhum faturamento por cliente no período
          </div>
        )}
      </div>

    </div>
  );
}
