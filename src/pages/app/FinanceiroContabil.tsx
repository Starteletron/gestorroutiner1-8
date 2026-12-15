import { useState, useEffect } from "react";
import { ReorderableTabsList } from "@/components/ui/reorderable-tabs-list";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { useTenant } from "@/contexts/TenantContext";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Textarea } from "@/components/ui/textarea";
import {
  Wallet,
  Plus,
  TrendingUp,
  TrendingDown,
  AlertTriangle,
  CheckCircle,
  Users,
  DollarSign,
  ArrowUpCircle,
  ArrowDownCircle,
  LayoutDashboard,
  Calendar,
  EyeOff,
  Eye,
  Moon,
  Sun,
  Target,
} from "lucide-react";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { toast } from "sonner";
import { format, startOfMonth, endOfMonth, isAfter, isBefore, parse } from "date-fns";
import { ptBR } from "date-fns/locale";
import FinanceiroContabilDashboard from "@/components/admin/financeiro/FinanceiroContabilDashboard";
import ClientesGestaoTab from "@/components/admin/financeiro/ClientesGestaoTab";
import PlanejamentoContabilTab from "@/components/admin/financeiro/PlanejamentoContabilTab";
import {
  ACCOUNTING_INCOME_CATEGORIES,
  getIncomeCategoryLabel,
} from "@/lib/accounting-categories";

const categoriasDespesa = [
  { value: "aluguel", label: "Aluguel" },
  { value: "salarios", label: "Salários" },
  { value: "software", label: "Software/Sistemas" },
  { value: "impostos", label: "Impostos" },
  { value: "marketing", label: "Marketing" },
  { value: "equipamentos", label: "Equipamentos" },
  { value: "outros", label: "Outros" },
];

// Separate component for editable client row (must be outside parent to avoid hooks issues)
const ClienteRow = ({ company, onUpdate }: { company: any; onUpdate: () => void }) => {
  const [editingDia, setEditingDia] = useState(false);
  const [diaVencimento, setDiaVencimento] = useState<string>(
    company.dia_vencimento_honorario?.toString() || ""
  );

  const updateDiaVencimento = useMutation({
    mutationFn: async (dia: number | null) => {
      const { error } = await supabase
        .from("companies")
        .update({ dia_vencimento_honorario: dia })
        .eq("id", company.id);
      if (error) throw error;
    },
    onSuccess: () => {
      onUpdate();
      setEditingDia(false);
      toast.success("Dia de vencimento atualizado!");
    },
    onError: () => toast.error("Erro ao atualizar"),
  });

  const handleSaveDia = () => {
    const dia = diaVencimento ? parseInt(diaVencimento) : null;
    if (dia !== null && (dia < 1 || dia > 31)) {
      toast.error("Dia deve ser entre 1 e 31");
      return;
    }
    updateDiaVencimento.mutate(dia);
  };

  return (
    <TableRow>
      <TableCell className="font-medium">{company.razao_social}</TableCell>
      <TableCell className="text-right">
        {company.valor_plano?.toLocaleString("pt-BR", { style: "currency", currency: "BRL" }) || "-"}
      </TableCell>
      <TableCell className="text-center">
        {editingDia ? (
          <div className="flex items-center justify-center gap-2">
            <Input
              type="number"
              min={1}
              max={31}
              value={diaVencimento}
              onChange={(e) => setDiaVencimento(e.target.value)}
              className="w-16 h-8 text-center"
              placeholder="Dia"
            />
            <Button size="sm" variant="ghost" onClick={handleSaveDia}>
              <CheckCircle className="h-4 w-4 text-green-500" />
            </Button>
            <Button size="sm" variant="ghost" onClick={() => setEditingDia(false)}>
              ✕
            </Button>
          </div>
        ) : (
          <Button
            variant="ghost"
            size="sm"
            onClick={() => setEditingDia(true)}
            className="text-muted-foreground hover:text-foreground"
          >
            {company.dia_vencimento_honorario ? `Dia ${company.dia_vencimento_honorario}` : "Definir"}
          </Button>
        )}
      </TableCell>
      <TableCell>
        <Badge className="bg-green-500">Em dia</Badge>
      </TableCell>
    </TableRow>
  );
};

// Helper to format competence for display
const formatCompetence = (anoMes: string) => {
  const date = parse(anoMes, "yyyy-MM", new Date());
  return format(date, "MMMM/yyyy", { locale: ptBR });
};

const FinanceiroContabil = () => {
  const { isAdmin } = useAuth();
  const { tenant } = useTenant();
  const queryClient = useQueryClient();
  const [activeTab, setActiveTab] = useState("dashboard");
  const [incomeDialogOpen, setIncomeDialogOpen] = useState(false);
  const [headerHidden, setHeaderHidden] = useState(false);
  const [darkMode, setDarkMode] = useState(false);
  const [expenseDialogOpen, setExpenseDialogOpen] = useState(false);
  const [selectedCompetenceId, setSelectedCompetenceId] = useState<string>("");

  // Fetch competences
  const { data: competences = [] } = useQuery({
    queryKey: ["competences"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("competences")
        .select("id, ano_mes, status")
        .order("ano_mes", { ascending: false });
      if (error) throw error;
      return data;
    },
    enabled: isAdmin,
  });

  // Auto-select current competence on load
  const currentAnoMes = format(new Date(), "yyyy-MM");
  const selectedCompetence = competences.find((c: any) => c.id === selectedCompetenceId);
  const selectedMonth = selectedCompetence?.ano_mes || currentAnoMes;

  // Auto-select first matching competence
  useEffect(() => {
    if (competences.length > 0 && !selectedCompetenceId) {
      const current = competences.find((c: any) => c.ano_mes === currentAnoMes);
      if (current) {
        setSelectedCompetenceId(current.id);
      } else {
        setSelectedCompetenceId(competences[0].id);
      }
    }
  }, [competences, selectedCompetenceId, currentAnoMes]);

  // Form states
  const [incomeForm, setIncomeForm] = useState({
    company_id: "",
    descricao: "",
    categoria: "honorarios",
    valor: "",
    data_vencimento: "",
    referencia: "",
    forma_pagamento: "",
    observacao: "",
  });

  const [expenseForm, setExpenseForm] = useState({
    descricao: "",
    categoria: "outros",
    valor: "",
    data_vencimento: "",
    fornecedor: "",
    recorrente: false,
    forma_pagamento: "",
    observacao: "",
  });

  // Queries
  const { data: companies = [], refetch: refetchCompanies } = useQuery({
    queryKey: ["companies-list"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("companies")
        .select("id, razao_social, nome_fantasia, status, valor_plano, dia_vencimento_honorario")
        .eq("status", "ativo")
        .order("razao_social");
      if (error) throw error;
      return data;
    },
    enabled: isAdmin,
  });

  const { data: income = [], isLoading: loadingIncome } = useQuery({
    queryKey: ["accounting-income", selectedMonth],
    queryFn: async () => {
      const start = startOfMonth(new Date(selectedMonth + "-01"));
      const end = endOfMonth(new Date(selectedMonth + "-01"));
      const { data, error } = await supabase
        .from("accounting_income")
        .select("*, companies(razao_social, nome_fantasia)")
        .gte("data_vencimento", format(start, "yyyy-MM-dd"))
        .lte("data_vencimento", format(end, "yyyy-MM-dd"))
        .order("data_vencimento");
      if (error) throw error;
      return data;
    },
    enabled: isAdmin,
  });

  const { data: expenses = [], isLoading: loadingExpenses } = useQuery({
    queryKey: ["accounting-expenses", selectedMonth],
    queryFn: async () => {
      const start = startOfMonth(new Date(selectedMonth + "-01"));
      const end = endOfMonth(new Date(selectedMonth + "-01"));
      const { data, error } = await supabase
        .from("accounting_expenses")
        .select("*")
        .gte("data_vencimento", format(start, "yyyy-MM-dd"))
        .lte("data_vencimento", format(end, "yyyy-MM-dd"))
        .order("data_vencimento");
      if (error) throw error;
      return data;
    },
    enabled: isAdmin,
  });

  const { data: receivables = [] } = useQuery({
    queryKey: ["accounting-receivables"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("accounting_receivables")
        .select("*, companies(razao_social, nome_fantasia, valor_plano)")
        .order("status");
      if (error) throw error;
      return data;
    },
    enabled: isAdmin,
  });

  // Mutations
  const addIncomeMutation = useMutation({
    mutationFn: async (data: typeof incomeForm) => {
      const { error } = await supabase.from("accounting_income").insert({
        company_id: data.company_id || null,
        descricao: data.descricao,
        categoria: data.categoria,
        valor: parseFloat(data.valor),
        data_vencimento: data.data_vencimento,
        referencia: data.referencia || null,
        forma_pagamento: data.forma_pagamento || null,
        observacao: data.observacao || null,
        tenant_id: tenant?.id || null,
      } as any);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["accounting-income"] });
      setIncomeDialogOpen(false);
      setIncomeForm({
        company_id: "",
        descricao: "",
        categoria: "honorarios",
        valor: "",
        data_vencimento: "",
        referencia: "",
        forma_pagamento: "",
        observacao: "",
      });
      toast.success("Receita registrada!");
    },
    onError: () => toast.error("Erro ao registrar receita"),
  });

  const addExpenseMutation = useMutation({
    mutationFn: async (data: typeof expenseForm) => {
      const { error } = await supabase.from("accounting_expenses").insert({
        descricao: data.descricao,
        categoria: data.categoria,
        valor: parseFloat(data.valor),
        data_vencimento: data.data_vencimento,
        fornecedor: data.fornecedor || null,
        recorrente: data.recorrente,
        forma_pagamento: data.forma_pagamento || null,
        observacao: data.observacao || null,
        tenant_id: tenant?.id || null,
      } as any);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["accounting-expenses"] });
      setExpenseDialogOpen(false);
      setExpenseForm({
        descricao: "",
        categoria: "outros",
        valor: "",
        data_vencimento: "",
        fornecedor: "",
        recorrente: false,
        forma_pagamento: "",
        observacao: "",
      });
      toast.success("Despesa registrada!");
    },
    onError: () => toast.error("Erro ao registrar despesa"),
  });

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
      // Para honorários: marcar o grupo inteiro (cliente + referência + categoria)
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
      queryClient.invalidateQueries({ queryKey: ["accounting-income"] });
      toast.success("Status atualizado!");
    },
  });

  const updateExpenseStatus = useMutation({
    mutationFn: async ({ id, status, data_pagamento }: { id: string; status: string; data_pagamento?: string }) => {
      const { error } = await supabase
        .from("accounting_expenses")
        .update({ status, data_pagamento: data_pagamento || null })
        .eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["accounting-expenses"] });
      toast.success("Status atualizado!");
    },
  });

  // Stats
  const totalReceitas = income.reduce((acc: number, i: any) => acc + (i.valor || 0), 0);
  const receitasRecebidas = income.filter((i: any) => i.status === "recebido").reduce((acc: number, i: any) => acc + (i.valor || 0), 0);
  const receitasPendentes = income.filter((i: any) => i.status === "pendente").reduce((acc: number, i: any) => acc + (i.valor || 0), 0);
  
  const totalDespesas = expenses.reduce((acc: number, e: any) => acc + (e.valor || 0), 0);
  const despesasPagas = expenses.filter((e: any) => e.status === "pago").reduce((acc: number, e: any) => acc + (e.valor || 0), 0);
  const despesasPendentes = expenses.filter((e: any) => e.status === "pendente").reduce((acc: number, e: any) => acc + (e.valor || 0), 0);

  const saldoMes = totalReceitas - totalDespesas;
  const saldoRealizado = receitasRecebidas - despesasPagas;

  const clientesAtivos = companies.filter((c: any) => c.status === "ativo").length;
  const clientesDevedores = receivables.filter((r: any) => r.status === "atrasado" || r.status === "inadimplente").length;

  const getStatusBadge = (status: string) => {
    switch (status) {
      case "recebido":
      case "pago":
        return <Badge className="bg-emerald-500/10 text-emerald-600 border-emerald-500/20 border"><CheckCircle className="h-3 w-3 mr-1" />Pago</Badge>;
      case "pendente":
        return <Badge className="bg-amber-500/10 text-amber-600 border-amber-500/20 border">Pendente</Badge>;
      case "atrasado":
        return <Badge className="bg-red-500/10 text-red-600 border-red-500/20 border"><AlertTriangle className="h-3 w-3 mr-1" />Atrasado</Badge>;
      case "cancelado":
        return <Badge className="bg-gray-500/10 text-gray-600 border-gray-500/20 border">Cancelado</Badge>;
      default:
        return <Badge variant="outline">{status}</Badge>;
    }
  };

  if (!isAdmin) {
    return (
      <div className="flex items-center justify-center min-h-[400px]">
        <p className="text-muted-foreground">Acesso restrito a administradores.</p>
      </div>
    );
  }

  return (
    <TooltipProvider>
      <div className={`min-h-screen transition-colors duration-300 ${darkMode ? 'bg-[#0f0f0f] text-zinc-100' : 'bg-gray-50/50'}`}>
        {/* Clean Header */}
        {!headerHidden && (
          <div className={`mb-6 pb-6 border-b ${darkMode ? 'border-zinc-800' : 'border-gray-200'}`}>
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
              <div className="flex items-center gap-4">
                <div className={`p-3 rounded-xl ${darkMode ? 'bg-zinc-800' : 'bg-white shadow-sm border border-gray-100'}`}>
                  <Wallet className={`h-6 w-6 ${darkMode ? 'text-emerald-400' : 'text-gray-700'}`} />
                </div>
                <div>
                  <h1 className={`text-xl font-semibold ${darkMode ? 'text-white' : 'text-gray-900'}`}>
                    Gestão Financeira
                  </h1>
                  <p className={`text-sm ${darkMode ? 'text-zinc-400' : 'text-gray-500'}`}>
                    Receitas, despesas e controle de clientes
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-3">
                {/* Botões de controle */}
                <div className={`flex items-center gap-1 p-1 rounded-lg ${darkMode ? 'bg-zinc-800' : 'bg-white border border-gray-200'}`}>
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <Button
                        variant="ghost"
                        size="icon"
                        className={`h-8 w-8 ${darkMode ? 'hover:bg-zinc-700' : 'hover:bg-gray-100'}`}
                        onClick={() => setHeaderHidden(true)}
                      >
                        <EyeOff className="h-4 w-4" />
                      </Button>
                    </TooltipTrigger>
                    <TooltipContent>Esconder cabeçalho</TooltipContent>
                  </Tooltip>

                  <Tooltip>
                    <TooltipTrigger asChild>
                      <Button
                        variant="ghost"
                        size="icon"
                        className={`h-8 w-8 ${darkMode ? 'hover:bg-zinc-700' : 'hover:bg-gray-100'}`}
                        onClick={() => setDarkMode(!darkMode)}
                      >
                        {darkMode ? <Sun className="h-4 w-4 text-amber-400" /> : <Moon className="h-4 w-4" />}
                      </Button>
                    </TooltipTrigger>
                    <TooltipContent>{darkMode ? 'Modo claro' : 'Modo escuro'}</TooltipContent>
                  </Tooltip>
                </div>

                {/* Seletor de competência */}
                <Select value={selectedCompetenceId} onValueChange={setSelectedCompetenceId}>
                  <SelectTrigger className={`w-[180px] h-10 ${darkMode ? 'bg-zinc-800 border-zinc-700 text-white' : 'bg-white border-gray-200'}`}>
                    <Calendar className={`h-4 w-4 mr-2 ${darkMode ? 'text-zinc-400' : 'text-gray-400'}`} />
                    <SelectValue placeholder="Competência" />
                  </SelectTrigger>
                  <SelectContent className={darkMode ? 'bg-zinc-800 border-zinc-700' : ''}>
                    {competences.map((comp: any) => (
                      <SelectItem key={comp.id} value={comp.id} className={darkMode ? 'text-white focus:bg-zinc-700' : ''}>
                        <span className="capitalize">{formatCompetence(comp.ano_mes)}</span>
                        {comp.status === "fechada" && (
                          <Badge variant="secondary" className="ml-2 text-xs">Fechada</Badge>
                        )}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
          </div>
        )}

        {/* Botão flutuante para restaurar quando escondido */}
        {headerHidden && (
          <div className={`fixed top-4 right-4 z-50 flex items-center gap-1 rounded-lg p-1 ${darkMode ? 'bg-zinc-800 border border-zinc-700' : 'bg-white border border-gray-200 shadow-sm'}`}>
            <Tooltip>
              <TooltipTrigger asChild>
                <Button
                  variant="ghost"
                  size="icon"
                  className={`h-8 w-8 ${darkMode ? 'hover:bg-zinc-700' : 'hover:bg-gray-100'}`}
                  onClick={() => setDarkMode(!darkMode)}
                >
                  {darkMode ? <Sun className="h-4 w-4 text-amber-400" /> : <Moon className="h-4 w-4" />}
                </Button>
              </TooltipTrigger>
              <TooltipContent>{darkMode ? 'Modo claro' : 'Modo escuro'}</TooltipContent>
            </Tooltip>

            <Tooltip>
              <TooltipTrigger asChild>
                <Button
                  variant="ghost"
                  size="icon"
                  className={`h-8 w-8 ${darkMode ? 'hover:bg-zinc-700' : 'hover:bg-gray-100'}`}
                  onClick={() => setHeaderHidden(false)}
                >
                  <Eye className="h-4 w-4" />
                </Button>
              </TooltipTrigger>
              <TooltipContent>Mostrar cabeçalho</TooltipContent>
            </Tooltip>
          </div>
        )}

        {/* Tabs */}
        <Tabs value={activeTab} onValueChange={setActiveTab}>
          {!headerHidden && (
            <ReorderableTabsList groupKey="FinanceiroContabil" className={`flex-wrap h-auto gap-1 p-1 mb-6 ${darkMode ? 'bg-zinc-800/50' : 'bg-white border border-gray-200'}`}>
              <TabsTrigger 
                value="dashboard" 
                className={`gap-2 ${darkMode ? 'data-[state=active]:bg-zinc-700 data-[state=active]:text-white' : 'data-[state=active]:bg-gray-100 data-[state=active]:text-gray-900'}`}
              >
                <LayoutDashboard className="h-4 w-4" />
                Dashboard
              </TabsTrigger>
              <TabsTrigger 
                value="receitas"
                className={darkMode ? 'data-[state=active]:bg-zinc-700 data-[state=active]:text-white' : 'data-[state=active]:bg-gray-100 data-[state=active]:text-gray-900'}
              >
                Receitas
              </TabsTrigger>
              <TabsTrigger 
                value="despesas"
                className={darkMode ? 'data-[state=active]:bg-zinc-700 data-[state=active]:text-white' : 'data-[state=active]:bg-gray-100 data-[state=active]:text-gray-900'}
              >
                Despesas
              </TabsTrigger>
              <TabsTrigger 
                value="clientes" 
                className={`gap-2 ${darkMode ? 'data-[state=active]:bg-zinc-700 data-[state=active]:text-white' : 'data-[state=active]:bg-gray-100 data-[state=active]:text-gray-900'}`}
              >
                <Users className="h-4 w-4" />
                Clientes
              </TabsTrigger>
              <TabsTrigger 
                value="planejamento" 
                className={`gap-2 ${darkMode ? 'data-[state=active]:bg-zinc-700 data-[state=active]:text-white' : 'data-[state=active]:bg-gray-100 data-[state=active]:text-gray-900'}`}
              >
                <Target className="h-4 w-4" />
                Planejamento
              </TabsTrigger>
            </ReorderableTabsList>
          )}

        {/* Dashboard Tab */}
        <TabsContent value="dashboard" className="space-y-4">
          <FinanceiroContabilDashboard selectedMonth={selectedMonth} />
        </TabsContent>

        {/* Receitas Tab */}
        <TabsContent value="receitas" className="space-y-4">
          <Dialog open={incomeDialogOpen} onOpenChange={setIncomeDialogOpen}>
            <DialogTrigger asChild>
              <Button className={darkMode ? 'bg-emerald-600 hover:bg-emerald-700 text-white' : ''}>
                <Plus className="h-4 w-4 mr-2" /> Nova Receita
              </Button>
            </DialogTrigger>
            <DialogContent className={darkMode ? 'bg-zinc-900 border-zinc-800 text-white' : ''}>
              <DialogHeader>
                <DialogTitle className={darkMode ? 'text-white' : ''}>Registrar Receita</DialogTitle>
              </DialogHeader>
              <div className="grid gap-4 py-4">
                <div className="grid gap-2">
                  <Label className={darkMode ? 'text-zinc-300' : ''}>Cliente (opcional)</Label>
                  <Select value={incomeForm.company_id} onValueChange={(v) => setIncomeForm({ ...incomeForm, company_id: v })}>
                    <SelectTrigger className={darkMode ? 'bg-zinc-800 border-zinc-700' : ''}><SelectValue placeholder="Selecione um cliente" /></SelectTrigger>
                    <SelectContent className={darkMode ? 'bg-zinc-800 border-zinc-700' : ''}>
                      {companies.map((c: any) => (
                        <SelectItem key={c.id} value={c.id} className={darkMode ? 'focus:bg-zinc-700' : ''}>{c.razao_social}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="grid gap-2">
                  <Label className={darkMode ? 'text-zinc-300' : ''}>Descrição</Label>
                  <Input className={darkMode ? 'bg-zinc-800 border-zinc-700' : ''} value={incomeForm.descricao} onChange={(e) => setIncomeForm({ ...incomeForm, descricao: e.target.value })} placeholder="Ex: Honorários Janeiro/2026" />
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div className="grid gap-2">
                    <Label className={darkMode ? 'text-zinc-300' : ''}>Categoria</Label>
                    <Select value={incomeForm.categoria} onValueChange={(v) => setIncomeForm({ ...incomeForm, categoria: v })}>
                      <SelectTrigger className={darkMode ? 'bg-zinc-800 border-zinc-700' : ''}><SelectValue /></SelectTrigger>
                      <SelectContent className={`max-h-80 ${darkMode ? 'bg-zinc-800 border-zinc-700' : ''}`}>
                        {["Recorrentes", "Serviços Contábeis", "Legalizações", "Certificados", "Outros Serviços"].map((groupName) => (
                          <SelectGroup key={groupName}>
                            <SelectLabel className={`font-semibold ${darkMode ? 'text-emerald-400' : 'text-primary'}`}>{groupName}</SelectLabel>
                            {ACCOUNTING_INCOME_CATEGORIES
                              .filter((c) => c.group === groupName)
                              .map((c) => (
                                <SelectItem key={c.value} value={c.value} className={darkMode ? 'focus:bg-zinc-700' : ''}>{c.label}</SelectItem>
                              ))}
                          </SelectGroup>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="grid gap-2">
                    <Label className={darkMode ? 'text-zinc-300' : ''}>Valor (R$)</Label>
                    <Input className={darkMode ? 'bg-zinc-800 border-zinc-700' : ''} type="number" value={incomeForm.valor} onChange={(e) => setIncomeForm({ ...incomeForm, valor: e.target.value })} />
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div className="grid gap-2">
                    <Label className={darkMode ? 'text-zinc-300' : ''}>Vencimento</Label>
                    <Input className={darkMode ? 'bg-zinc-800 border-zinc-700' : ''} type="date" value={incomeForm.data_vencimento} onChange={(e) => setIncomeForm({ ...incomeForm, data_vencimento: e.target.value })} />
                  </div>
                  <div className="grid gap-2">
                    <Label className={darkMode ? 'text-zinc-300' : ''}>Referência</Label>
                    <Input className={darkMode ? 'bg-zinc-800 border-zinc-700' : ''} value={incomeForm.referencia} onChange={(e) => setIncomeForm({ ...incomeForm, referencia: e.target.value })} placeholder="Ex: 01/2026" />
                  </div>
                </div>
                <Button 
                  className={darkMode ? 'bg-emerald-600 hover:bg-emerald-700' : ''}
                  onClick={() => addIncomeMutation.mutate(incomeForm)} 
                  disabled={!incomeForm.descricao || !incomeForm.valor || !incomeForm.data_vencimento}
                >
                  Salvar
                </Button>
              </div>
            </DialogContent>
          </Dialog>

          {/* Tabela de receitas */}
          <Card className={darkMode ? 'bg-zinc-900 border-zinc-800' : 'bg-white border-gray-200'}>
            <Table>
              <TableHeader>
                <TableRow className={darkMode ? 'border-zinc-800' : 'border-gray-100'}>
                  <TableHead className={darkMode ? 'text-zinc-400' : 'text-gray-600'}>Descrição</TableHead>
                  <TableHead className={darkMode ? 'text-zinc-400' : 'text-gray-600'}>Cliente</TableHead>
                  <TableHead className={darkMode ? 'text-zinc-400' : 'text-gray-600'}>Categoria</TableHead>
                  <TableHead className={darkMode ? 'text-zinc-400' : 'text-gray-600'}>Venc./Receb.</TableHead>
                  <TableHead className={`text-right ${darkMode ? 'text-zinc-400' : 'text-gray-600'}`}>Valor</TableHead>
                  <TableHead className={darkMode ? 'text-zinc-400' : 'text-gray-600'}>Status</TableHead>
                  <TableHead className={darkMode ? 'text-zinc-400' : 'text-gray-600'}>Ações</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {(() => {
                  const grouped = new Map<string, any>();

                  for (const item of income) {
                    const shouldGroupHonorarios =
                      item.categoria === "honorarios" && !!item.company_id && !!item.referencia;

                    const key = shouldGroupHonorarios
                      ? `honorarios|${item.company_id}|${item.referencia}`
                      : `single|${item.id}`;

                    const existing = grouped.get(key);

                    if (!existing) {
                      grouped.set(key, {
                        ...item,
                        __sumValor: Number(item.valor || 0),
                      });
                      continue;
                    }

                    existing.__sumValor += Number(item.valor || 0);

                    if (existing.status !== "pendente" && item.status === "pendente") {
                      existing.status = "pendente";
                    }

                    if (
                      item.data_vencimento &&
                      existing.data_vencimento &&
                      new Date(item.data_vencimento) < new Date(existing.data_vencimento)
                    ) {
                      existing.data_vencimento = item.data_vencimento;
                    }

                    if (
                      item.data_recebimento &&
                      (!existing.data_recebimento ||
                        new Date(item.data_recebimento) > new Date(existing.data_recebimento))
                    ) {
                      existing.data_recebimento = item.data_recebimento;
                    }
                  }

                  const items = Array.from(grouped.values());
                  
                  if (items.length === 0) {
                    return (
                      <TableRow>
                        <TableCell colSpan={7} className={`text-center py-8 ${darkMode ? 'text-zinc-500' : 'text-muted-foreground'}`}>
                          Nenhuma receita no período
                        </TableCell>
                      </TableRow>
                    );
                  }
                  
                  return items.map((item: any) => (
                    <TableRow key={item.id} className={darkMode ? 'border-zinc-800 hover:bg-zinc-800/50' : 'border-gray-50 hover:bg-gray-50'}>
                      <TableCell className={`font-medium ${darkMode ? 'text-white' : ''}`}>{item.descricao}</TableCell>
                      <TableCell className={darkMode ? 'text-zinc-300' : ''}>{item.companies?.razao_social || "-"}</TableCell>
                      <TableCell className={darkMode ? 'text-zinc-300' : ''}>{getIncomeCategoryLabel(item.categoria)}</TableCell>
                      <TableCell className={darkMode ? 'text-zinc-300' : ''}>
                        {item.data_recebimento 
                          ? format(new Date(item.data_recebimento), "dd/MM/yyyy")
                          : format(new Date(item.data_vencimento), "dd/MM/yyyy")}
                      </TableCell>
                      <TableCell className={`text-right font-medium ${darkMode ? 'text-emerald-400' : 'text-emerald-600'}`}>
                        {(item.__sumValor ?? item.valor)?.toLocaleString("pt-BR", { style: "currency", currency: "BRL" })}
                      </TableCell>
                      <TableCell>{getStatusBadge(item.status)}</TableCell>
                      <TableCell>
                        {item.status === "pendente" && (
                          <Button
                            size="sm"
                            variant="outline"
                            className={darkMode ? 'border-zinc-700 hover:bg-zinc-800' : ''}
                            onClick={() =>
                              updateIncomeStatus.mutate({
                                id: item.id,
                                status: "recebido",
                                data_recebimento: format(new Date(), "yyyy-MM-dd"),
                              })
                            }
                          >
                            Receber
                          </Button>
                        )}
                      </TableCell>
                    </TableRow>
                  ));
                })()}
              </TableBody>
            </Table>
          </Card>
        </TabsContent>

        {/* Despesas Tab */}
        <TabsContent value="despesas" className="space-y-4">
          <Dialog open={expenseDialogOpen} onOpenChange={setExpenseDialogOpen}>
            <DialogTrigger asChild>
              <Button variant="outline" className={darkMode ? 'border-zinc-700 hover:bg-zinc-800' : ''}>
                <Plus className="h-4 w-4 mr-2" /> Nova Despesa
              </Button>
            </DialogTrigger>
            <DialogContent className={darkMode ? 'bg-zinc-900 border-zinc-800 text-white' : ''}>
              <DialogHeader>
                <DialogTitle className={darkMode ? 'text-white' : ''}>Registrar Despesa</DialogTitle>
              </DialogHeader>
              <div className="grid gap-4 py-4">
                <div className="grid gap-2">
                  <Label className={darkMode ? 'text-zinc-300' : ''}>Descrição</Label>
                  <Input className={darkMode ? 'bg-zinc-800 border-zinc-700' : ''} value={expenseForm.descricao} onChange={(e) => setExpenseForm({ ...expenseForm, descricao: e.target.value })} />
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div className="grid gap-2">
                    <Label className={darkMode ? 'text-zinc-300' : ''}>Categoria</Label>
                    <Select value={expenseForm.categoria} onValueChange={(v) => setExpenseForm({ ...expenseForm, categoria: v })}>
                      <SelectTrigger className={darkMode ? 'bg-zinc-800 border-zinc-700' : ''}><SelectValue /></SelectTrigger>
                      <SelectContent className={darkMode ? 'bg-zinc-800 border-zinc-700' : ''}>
                        {categoriasDespesa.map((c) => (
                          <SelectItem key={c.value} value={c.value} className={darkMode ? 'focus:bg-zinc-700' : ''}>{c.label}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="grid gap-2">
                    <Label className={darkMode ? 'text-zinc-300' : ''}>Valor (R$)</Label>
                    <Input className={darkMode ? 'bg-zinc-800 border-zinc-700' : ''} type="number" value={expenseForm.valor} onChange={(e) => setExpenseForm({ ...expenseForm, valor: e.target.value })} />
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div className="grid gap-2">
                    <Label className={darkMode ? 'text-zinc-300' : ''}>Vencimento</Label>
                    <Input className={darkMode ? 'bg-zinc-800 border-zinc-700' : ''} type="date" value={expenseForm.data_vencimento} onChange={(e) => setExpenseForm({ ...expenseForm, data_vencimento: e.target.value })} />
                  </div>
                  <div className="grid gap-2">
                    <Label className={darkMode ? 'text-zinc-300' : ''}>Fornecedor</Label>
                    <Input className={darkMode ? 'bg-zinc-800 border-zinc-700' : ''} value={expenseForm.fornecedor} onChange={(e) => setExpenseForm({ ...expenseForm, fornecedor: e.target.value })} />
                  </div>
                </div>
                <Button 
                  className={darkMode ? 'bg-zinc-700 hover:bg-zinc-600' : ''}
                  onClick={() => addExpenseMutation.mutate(expenseForm)} 
                  disabled={!expenseForm.descricao || !expenseForm.valor || !expenseForm.data_vencimento}
                >
                  Salvar
                </Button>
              </div>
            </DialogContent>
          </Dialog>

          <Card className={darkMode ? 'bg-zinc-900 border-zinc-800' : 'bg-white border-gray-200'}>
            <Table>
              <TableHeader>
                <TableRow className={darkMode ? 'border-zinc-800' : 'border-gray-100'}>
                  <TableHead className={darkMode ? 'text-zinc-400' : 'text-gray-600'}>Descrição</TableHead>
                  <TableHead className={darkMode ? 'text-zinc-400' : 'text-gray-600'}>Categoria</TableHead>
                  <TableHead className={darkMode ? 'text-zinc-400' : 'text-gray-600'}>Fornecedor</TableHead>
                  <TableHead className={darkMode ? 'text-zinc-400' : 'text-gray-600'}>Vencimento</TableHead>
                  <TableHead className={`text-right ${darkMode ? 'text-zinc-400' : 'text-gray-600'}`}>Valor</TableHead>
                  <TableHead className={darkMode ? 'text-zinc-400' : 'text-gray-600'}>Status</TableHead>
                  <TableHead className={darkMode ? 'text-zinc-400' : 'text-gray-600'}>Ações</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {expenses.map((item: any) => (
                  <TableRow key={item.id} className={darkMode ? 'border-zinc-800 hover:bg-zinc-800/50' : 'border-gray-50 hover:bg-gray-50'}>
                    <TableCell className={`font-medium ${darkMode ? 'text-white' : ''}`}>{item.descricao}</TableCell>
                    <TableCell className={darkMode ? 'text-zinc-300' : ''}>{categoriasDespesa.find(c => c.value === item.categoria)?.label}</TableCell>
                    <TableCell className={darkMode ? 'text-zinc-300' : ''}>{item.fornecedor || "-"}</TableCell>
                    <TableCell className={darkMode ? 'text-zinc-300' : ''}>{format(new Date(item.data_vencimento), "dd/MM/yyyy")}</TableCell>
                    <TableCell className={`text-right font-medium ${darkMode ? 'text-red-400' : 'text-red-600'}`}>
                      {item.valor?.toLocaleString("pt-BR", { style: "currency", currency: "BRL" })}
                    </TableCell>
                    <TableCell>{getStatusBadge(item.status)}</TableCell>
                    <TableCell>
                      {item.status === "pendente" && (
                        <Button 
                          size="sm" 
                          variant="outline" 
                          className={darkMode ? 'border-zinc-700 hover:bg-zinc-800' : ''}
                          onClick={() => updateExpenseStatus.mutate({ id: item.id, status: "pago", data_pagamento: format(new Date(), "yyyy-MM-dd") })}
                        >
                          Pagar
                        </Button>
                      )}
                    </TableCell>
                  </TableRow>
                ))}
                {expenses.length === 0 && (
                  <TableRow>
                    <TableCell colSpan={7} className={`text-center py-8 ${darkMode ? 'text-zinc-500' : 'text-muted-foreground'}`}>
                      Nenhuma despesa no período
                    </TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
          </Card>
        </TabsContent>

        {/* Clientes Tab */}
        <TabsContent value="clientes" className="space-y-4">
          <ClientesGestaoTab selectedMonth={selectedMonth} />
        </TabsContent>

        {/* Planejamento Tab */}
        <TabsContent value="planejamento" className="space-y-4">
          <PlanejamentoContabilTab selectedMonth={selectedMonth} />
        </TabsContent>
        </Tabs>
      </div>
    </TooltipProvider>
  );
};

export default FinanceiroContabil;
