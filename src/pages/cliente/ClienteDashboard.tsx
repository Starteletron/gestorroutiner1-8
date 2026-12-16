import { ClientMobileMonth, ClientMobileMetric } from "@/components/cliente/ClientMobileOverview";
import { ClientNotifications } from "@/components/cliente/ClientNotifications";
import FinanceiroResumoEnxuto from "@/components/app/financeiro/FinanceiroResumoEnxuto";
import { useState, useMemo, useRef, useCallback } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useClient } from "@/contexts/ClientContext";
import { useAuth } from "@/contexts/AuthContext";
import { useLanguage } from "@/contexts/LanguageContext";
import { useQuery } from "@tanstack/react-query";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { format } from "date-fns";
import { getDateLocale } from "@/lib/date-locale";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { cn } from "@/lib/utils";
import {
  Eye,
  Menu,
  BarChart3,
  Coins,
  Folder,
  ClipboardCheck,
  EyeOff,
  Plus,
  MoreVertical,
  TrendingDown,
  ArrowUpRight,
  ArrowDownLeft,
  Wallet,
  Trash2,
  ChevronLeft,
  ChevronRight,
  Receipt,
  Loader2,
  Image as ImageIcon,
  FileText,
  Landmark,
  Clock,
  ArrowRight,
} from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useMediaViewer } from "@/components/ui/MediaViewer";
import { paymentMethodLabel } from "@/lib/payment-methods";

type Lancamento = {
  key: string;
  kind: "expense" | "transaction";
  tipo: "receita" | "despesa";
  descricao: string;
  valor: number;
  data: string;
  formaPagamento?: string | null;
  categoriaNome?: string | null;
  status?: string | null;
  fotoUrl?: string | null;
  comprovanteUrl?: string | null;
  launched?: boolean;
  editable: boolean;
  id: string;
};

const ClienteDashboard = () => {
  const { selectedCompany, memberModules } = useClient();
  const { user } = useAuth();
  const { t, language } = useLanguage();
  const navigate = useNavigate();
  const { openMedia } = useMediaViewer();
  const queryClient = useQueryClient();
  const [selectedMonth, setSelectedMonth] = useState(() => format(new Date(), "yyyy-MM"));
  const [showBalance, setShowBalance] = useState(true);
  const chipsRef = useRef<HTMLDivElement>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const firstName = user?.user_metadata?.nome?.split(" ")[0] || user?.email?.split("@")[0] || "Usuário";
  const companyName = selectedCompany?.nome_fantasia || selectedCompany?.razao_social || "";

  const { data: currentMember } = useQuery({
    queryKey: ["current-member", selectedCompany?.id, user?.id],
    queryFn: async () => {
      if (!selectedCompany?.id || !user?.id) return null;
      const { data } = await supabase
        .from("company_members")
        .select("id, role_cliente, modulos_cliente")
        .eq("company_id", selectedCompany.id)
        .eq("user_id", user.id)
        .eq("status", "ativo")
        .maybeSingle();
      return data;
    },
    enabled: !!selectedCompany?.id && !!user?.id,
  });

  const monthRange = useMemo(() => {
    const [year, month] = selectedMonth.split("-").map(Number);
    const validYear = year || new Date().getFullYear();
    const validMonth = month || (new Date().getMonth() + 1);
    const lastDay = new Date(validYear, validMonth, 0).getDate();
    return {
      startDate: `${selectedMonth}-01`,
      endDate: `${selectedMonth}-${String(lastDay).padStart(2, "0")}`,
    };
  }, [selectedMonth]);

  const { data: expenses } = useQuery({
    queryKey: ["employee-expenses", currentMember?.id, selectedMonth],
    queryFn: async () => {
      if (!currentMember?.id) return [];
      const { data, error } = await supabase
        .from("employee_expenses")
        .select("*, financial_categories:categoria_id(nome, icone, cor)")
        .eq("member_id", currentMember.id)
        .gte("data_despesa", monthRange.startDate)
        .lte("data_despesa", monthRange.endDate)
        .order("data_despesa", { ascending: false });
      if (error) throw error;
      return data || [];
    },
    enabled: !!currentMember?.id,
    refetchOnMount: "always",
  });

  const expenseIds = (expenses || []).map((e: any) => e.id);
  const { data: launchedExpenseIds = [] } = useQuery({
    queryKey: ["employee-expense-financial-links", selectedCompany?.id, selectedMonth, expenseIds.join(",")],
    queryFn: async () => {
      if (!selectedCompany?.id || expenseIds.length === 0) return [];
      const { data, error } = await supabase
        .from("company_financial_transactions")
        .select("reference_id")
        .eq("company_id", selectedCompany.id)
        .eq("reference_type", "employee_expense")
        .in("reference_id", expenseIds);
      if (error) throw error;
      return (data || []).flatMap((row) => (row.reference_id ? [row.reference_id] : []));
    },
    enabled: !!selectedCompany?.id && expenseIds.length > 0,
  });
  const launchedExpenseIdSet = new Set(launchedExpenseIds as string[]);

  const { data: advances } = useQuery({
    queryKey: ["employee-advances-from-transactions", currentMember?.id, selectedMonth],
    queryFn: async () => {
      if (!currentMember?.id || !selectedCompany?.id) return [];
      const { data, error } = await supabase
        .from("company_financial_transactions")
        .select("id, valor")
        .eq("company_id", selectedCompany.id)
        .eq("member_id", currentMember.id)
        .eq("competencia", selectedMonth)
        .ilike("descricao", "%adiantamento%");
      if (error) throw error;
      return data || [];
    },
    enabled: !!currentMember?.id && !!selectedCompany?.id,
    refetchOnMount: "always",
  });

  const isPartnerView =
    currentMember?.role_cliente === "cliente_admin" ||
    (Array.isArray(currentMember?.modulos_cliente) && currentMember!.modulos_cliente.includes("financeiro"));

  const { data: companyFinancials } = useQuery({
    queryKey: ["company-monthly-summary", selectedCompany?.id, selectedMonth],
    queryFn: async () => {
      if (!selectedCompany?.id) return { receitas: 0, despesas: 0 };
      const { data: invs } = await supabase
        .from("fiscal_invoices")
        .select("amount, issued_on, status")
        .eq("company_id", selectedCompany.id)
        .in("status", ["authorized", "approved"])
        .gte("issued_on", `${monthRange.startDate}T00:00:00`)
        .lte("issued_on", `${monthRange.endDate}T23:59:59`);
      const receitasNF = (invs || []).reduce((s, i: any) => s + Number(i.amount || 0), 0);

      const { data: rxs } = await supabase
        .from("company_financial_transactions")
        .select("valor, tipo")
        .eq("company_id", selectedCompany.id)
        .eq("competencia", selectedMonth)
        .eq("tipo", "receita");
      const receitasTx = (rxs || []).reduce((s, x: any) => s + Number(x.valor || 0), 0);
      const receitas = receitasNF + receitasTx;

      const { data: txs } = await supabase
        .from("company_financial_transactions")
        .select("valor, tipo")
        .eq("company_id", selectedCompany.id)
        .eq("competencia", selectedMonth)
        .eq("tipo", "despesa");
      const despesas = (txs || []).reduce((s, x: any) => s + Number(x.valor || 0), 0);

      return { receitas, despesas };
    },
    enabled: !!selectedCompany?.id && isPartnerView,
    refetchOnMount: "always",
  });

  const totalAdiantamento = advances?.reduce((sum: number, a: any) => sum + Number(a.valor), 0) || 0;
  const totalDespesas = expenses?.reduce((sum: number, e: any) => sum + Number(e.valor), 0) || 0;
  const showCompanySummary = isPartnerView && totalAdiantamento === 0;

  const displayReceived = showCompanySummary ? (companyFinancials?.receitas || 0) : totalAdiantamento;
  const displaySpent = showCompanySummary ? (companyFinancials?.despesas || 0) : totalDespesas;
  const displaySaldo = displayReceived - displaySpent;

  const labelReceived = showCompanySummary ? "Receitas" : (t.received || "Recebido");
  const labelSpent = showCompanySummary ? "Despesas" : (t.spent || "Gasto");

  const lancamentos: Lancamento[] = useMemo(() => {
    const items: Lancamento[] = [];
    (expenses || []).forEach((expense: any) => {
      items.push({
        key: `exp-${expense.id}`,
        id: expense.id,
        kind: "expense",
        tipo: "despesa",
        descricao: expense.descricao || "Despesa",
        valor: Number(expense.valor || 0),
        data: expense.data_despesa,
        formaPagamento: expense.forma_pagamento,
        categoriaNome: expense.financial_categories?.nome || null,
        status: expense.status,
        fotoUrl: expense.foto_url || null,
        comprovanteUrl: expense.comprovante_url || null,
        launched: launchedExpenseIdSet.has(expense.id),
        editable: true,
      });
    });
    return items.sort((a, b) => (a.data < b.data ? 1 : -1));
  }, [expenses, launchedExpenseIdSet]);

  const deleteExpense = useCallback(
    async (id: string) => {
      setDeletingId(id);
      const { error } = await supabase.from("employee_expenses").delete().eq("id", id);
      setDeletingId(null);
      if (error) throw error;
      queryClient.invalidateQueries({ queryKey: ["employee-expenses", currentMember?.id] });
      queryClient.invalidateQueries({ queryKey: ["employee-expense-financial-links", selectedCompany?.id] });
      queryClient.invalidateQueries({ queryKey: ["company-monthly-summary", selectedCompany?.id] });
      toast.success("Despesa removida!");
    },
    [queryClient, currentMember?.id, selectedCompany?.id]
  );

  const monthOptions = useMemo(() => {
    const options: { value: string; label: string }[] = [];
    for (let i = 0; i < 12; i++) {
      const d = new Date();
      d.setMonth(d.getMonth() - i);
      options.push({
        value: format(d, "yyyy-MM"),
        label: format(d, "MMMM yyyy", { locale: getDateLocale(language) }).toLowerCase(),
      });
    }
    return options;
  }, [language]);

  const scrollChips = (dir: -1 | 1) => {
    const el = chipsRef.current;
    if (!el) return;
    el.scrollBy({ left: dir * 200, behavior: "smooth" });
  };

  const formatCurrency = (v: number) =>
    v.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

  const openExpenseForm = () => navigate("/cliente/despesas?nova=1");

  return (
    <>
    <div className="lg:hidden space-y-3">
      <div className="client-mobile-banner">
        <div className="mb-5 flex items-center justify-between gap-3">
          <button aria-label="Menu da área do cliente" onClick={() => window.dispatchEvent(new Event("open-client-mobile-menu"))} className="flex h-10 w-10 items-center justify-center rounded-full bg-primary-foreground/10"><Menu className="h-5 w-5" /></button>
          <div className="text-center"><p className="text-base font-extrabold tracking-wide">{companyName || "Área do cliente"}</p><p className="text-[9px] uppercase tracking-[0.2em] opacity-75">Gestão do seu negócio</p></div>
          <ClientNotifications />
        </div>
        <h1 className="text-[22px] font-bold">Olá, {firstName}</h1>
        <p className="mt-1 text-xs opacity-90">Acompanhe o resultado do seu negócio.</p>
      </div>
      <div className="relative !-mt-7"><ClientMobileMonth value={selectedMonth} onChange={setSelectedMonth} /></div>
      <div className="space-y-2 pt-1">
        <ClientMobileMetric label={labelReceived} value={displayReceived} icon={Coins} tone="income" hidden={!showBalance} onClick={() => navigate("/cliente/financeiro")} />
        <ClientMobileMetric label={labelSpent} value={displaySpent} icon={Wallet} tone="expense" hidden={!showBalance} onClick={() => navigate("/cliente/despesas")} />
        <ClientMobileMetric label="Saldo do Período" value={displaySaldo} icon={BarChart3} tone="balance" hidden={!showBalance} onClick={() => navigate("/cliente/financeiro")} />
      </div>
      {selectedCompany?.id && <FinanceiroResumoEnxuto companyId={selectedCompany.id} competencia={selectedMonth} mobileMode="chart" />}
      <div className="client-mobile-panel !p-3">
        <h2 className="mb-2 text-sm font-bold">Acessos Rápidos</h2>
        <div className="grid grid-cols-3 gap-2">
          {[{ label: "Guias de Impostos", icon: Receipt, module: "impostos", path: "/cliente/impostos" }, { label: "Documentos e Certidões", icon: Folder, module: "documentos", path: "/cliente/documentos" }, { label: "Minhas Solicitações", icon: ClipboardCheck, module: "solicitacoes", path: "/cliente/solicitacoes" }].filter(item => memberModules === null || memberModules.includes(item.module)).map(item => <button key={item.path} onClick={() => navigate(item.path)} className="flex min-h-20 flex-col items-center justify-center gap-2 rounded-xl border border-border bg-background px-1 py-2"><item.icon className="h-6 w-6 text-primary" /><span className="text-center text-[10px] leading-tight">{item.label}</span></button>)}
        </div>
      </div>
      <button onClick={() => setShowBalance(!showBalance)} className="flex items-center gap-2 py-2 text-xs text-muted-foreground">{showBalance ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}{showBalance ? "Ocultar valores" : "Mostrar valores"}</button>
    </div>
    <div className="hidden lg:block space-y-8">
      {/* Top Header matching AppDashboard */}
      <div className="flex items-start justify-between gap-3 flex-wrap">
        <div>
          <h1 className="text-2xl font-bold text-foreground">
            Olá, {firstName}
          </h1>
          <p className="text-sm text-muted-foreground mt-0.5">
            Empresa: <span className="font-medium text-foreground">{companyName || "Painel da Empresa"}</span> • Competência: <span className="capitalize font-medium text-foreground">{format(new Date(selectedMonth + "-01T12:00:00"), "MMMM 'de' yyyy", { locale: getDateLocale(language) })}</span>
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button
            onClick={openExpenseForm}
            className="shadow-sm transition-all font-medium"
          >
            <Plus className="mr-1.5 h-4 w-4" /> Nova Despesa
          </Button>
          <Button
            variant="outline"
            size="icon"
            onClick={() => setShowBalance(!showBalance)}
            className="h-9 w-9"
          >
            {showBalance ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
          </Button>
        </div>
      </div>

      {/* Month Selector Chips */}
      <div className="flex items-center gap-2">
        <Button
          variant="outline"
          size="icon"
          className="h-8 w-8 shrink-0 rounded-lg"
          onClick={() => scrollChips(-1)}
        >
          <ChevronLeft className="h-4 w-4" />
        </Button>
        <div
          ref={chipsRef}
          className="flex flex-1 items-center gap-1.5 overflow-x-auto no-scrollbar py-1"
        >
          {monthOptions.map((opt) => (
            <button
              key={opt.value}
              onClick={() => setSelectedMonth(opt.value)}
              className={cn(
                "whitespace-nowrap rounded-lg px-3 py-1.5 text-xs font-medium capitalize transition-all shrink-0",
                selectedMonth === opt.value
                  ? "bg-primary text-primary-foreground shadow-sm"
                  : "bg-muted/50 text-muted-foreground hover:bg-muted hover:text-foreground"
              )}
            >
              {opt.label}
            </button>
          ))}
        </div>
        <Button
          variant="outline"
          size="icon"
          className="h-8 w-8 shrink-0 rounded-lg"
          onClick={() => scrollChips(1)}
        >
          <ChevronRight className="h-4 w-4" />
        </Button>
      </div>

      {/* Top KPIs matching internal sector */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <Card className="border-primary/10 bg-card/90 shadow-sm shadow-slate-900/5">
          <CardContent className="p-4 flex flex-col justify-center">
            <div className="flex items-center gap-2 mb-2 text-primary">
              <Clock className="h-4 w-4" />
              <span className="text-xs font-medium uppercase tracking-wide">Competência</span>
            </div>
            <p className="text-xl font-bold text-foreground capitalize truncate">
              {format(new Date(selectedMonth + "-01T12:00:00"), "MMMM/yy", { locale: getDateLocale(language) })}
            </p>
          </CardContent>
        </Card>

        <Card className="border-emerald-600/20 bg-gradient-to-br from-emerald-500/10 to-primary/5 shadow-sm shadow-emerald-900/5">
          <CardContent className="p-4 flex flex-col justify-center">
            <div className="flex items-center gap-2 mb-2 text-emerald-600">
              <ArrowDownLeft className="h-4 w-4" />
              <span className="text-xs font-medium text-emerald-700 dark:text-emerald-400 uppercase tracking-wide">{labelReceived}</span>
            </div>
            <p className={cn("text-xl font-bold text-emerald-600 truncate", !showBalance && "select-none blur-md")}>
              R$ {formatCurrency(displayReceived)}
            </p>
          </CardContent>
        </Card>

        <Card className="border-rose-600/20 bg-gradient-to-br from-rose-500/10 to-destructive/5 shadow-sm shadow-rose-900/5">
          <CardContent className="p-4 flex flex-col justify-center">
            <div className="flex items-center gap-2 mb-2 text-rose-600">
              <ArrowUpRight className="h-4 w-4" />
              <span className="text-xs font-medium text-rose-700 dark:text-rose-400 uppercase tracking-wide">{labelSpent}</span>
            </div>
            <p className={cn("text-xl font-bold text-rose-700 dark:text-rose-400 truncate", !showBalance && "select-none blur-md")}>
              R$ {formatCurrency(displaySpent)}
            </p>
          </CardContent>
        </Card>

        <Card className="border-primary/10 bg-card/90 shadow-sm shadow-slate-900/5">
          <CardContent className="p-4 flex flex-col justify-center">
            <div className="flex items-center gap-2 mb-2 text-primary">
              <Wallet className="h-4 w-4" />
              <span className="text-xs font-medium uppercase tracking-wide">Saldo</span>
            </div>
            <p className={cn("text-xl font-bold text-foreground truncate", !showBalance && "select-none blur-md")}>
              R$ {formatCurrency(displaySaldo)}
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Main Content + Right Sidebar matching AppDashboard layout */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
        {/* Lançamentos Table (2 cols) */}
        <Card className="xl:col-span-2 border-primary/10 bg-card/95 shadow-sm shadow-slate-900/5">
          <CardHeader className="flex flex-row items-center justify-between pb-3 border-b border-primary/10">
            <div>
              <CardTitle className="text-base font-semibold text-foreground">Despesas do Período</CardTitle>
              <CardDescription className="text-xs text-muted-foreground">{lancamentos.length} registros cadastrados</CardDescription>
            </div>
            <Button size="sm" variant="outline" onClick={() => navigate("/cliente/financeiro")}>
              Ver financeiro completo <ArrowRight className="ml-1 h-3.5 w-3.5" />
            </Button>
          </CardHeader>

          <CardContent className="pt-0">
            {lancamentos.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-12 text-center text-muted-foreground">
                <Receipt className="h-12 w-12 stroke-[1.2] mb-3 text-muted-foreground/50" />
                <p className="text-sm font-medium">Nenhuma despesa neste mês</p>
                <p className="text-xs text-muted-foreground mt-1">Clique em "Nova Despesa" para lançar um comprovante.</p>
              </div>
            ) : (
              <div className="divide-y divide-border/60">
                {lancamentos.map((item) => (
                  <div key={item.key} className="flex items-center justify-between py-3.5 gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-rose-500/10 text-rose-600 dark:text-rose-400">
                        <TrendingDown className="h-5 w-5" />
                      </div>
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-foreground truncate">{item.descricao}</p>
                        <div className="flex items-center gap-2 text-xs text-muted-foreground mt-0.5">
                          <span>{format(new Date(item.data + "T12:00:00"), "dd/MM/yyyy")}</span>
                          {item.categoriaNome && (
                            <>
                              <span>•</span>
                              <span>{item.categoriaNome}</span>
                            </>
                          )}
                          {item.formaPagamento && (
                            <>
                              <span>•</span>
                              <span>{paymentMethodLabel(item.formaPagamento)}</span>
                            </>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-3 shrink-0">
                      <div className="text-right">
                        <p className={cn("text-sm font-bold text-foreground", !showBalance && "select-none blur-md")}>
                          R$ {formatCurrency(item.valor)}
                        </p>
                        <div className="mt-0.5">
                          {item.launched ? (
                            <Badge variant="outline" className="bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20 text-[10px]">
                              Conciliado
                            </Badge>
                          ) : (
                            <Badge variant="outline" className="text-[10px]">
                              Pendente
                            </Badge>
                          )}
                        </div>
                      </div>

                      <div className="flex items-center gap-1">
                        {item.comprovanteUrl && (
                          <Button
                            size="icon"
                            variant="ghost"
                            className="h-8 w-8"
                            onClick={() => openMedia(item.comprovanteUrl!, item.descricao)}
                          >
                            <FileText className="h-4 w-4 text-muted-foreground" />
                          </Button>
                        )}
                        {item.fotoUrl && (
                          <Button
                            size="icon"
                            variant="ghost"
                            className="h-8 w-8"
                            onClick={() => openMedia(item.fotoUrl!, item.descricao)}
                          >
                            <ImageIcon className="h-4 w-4 text-muted-foreground" />
                          </Button>
                        )}
                        <DropdownMenu>
                          <DropdownMenuTrigger asChild>
                            <Button size="icon" variant="ghost" className="h-8 w-8">
                              {deletingId === item.id ? (
                                <Loader2 className="h-4 w-4 animate-spin" />
                              ) : (
                                <MoreVertical className="h-4 w-4 text-muted-foreground" />
                              )}
                            </Button>
                          </DropdownMenuTrigger>
                          <DropdownMenuContent align="end">
                            <DropdownMenuItem
                              onClick={() => deleteExpense(item.id)}
                              className="text-destructive focus:text-destructive"
                            >
                              <Trash2 className="mr-2 h-4 w-4" /> Excluir
                            </DropdownMenuItem>
                          </DropdownMenuContent>
                        </DropdownMenu>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        {/* Right Sidebar - Shortcuts & Activity (1 col) */}
        <div className="space-y-6">
          {/* Quick Access Card */}
          <Card className="border-border/60 shadow-sm">
            <CardHeader className="pb-3">
              <CardTitle className="text-sm font-semibold text-foreground">Acessos Rápidos</CardTitle>
            </CardHeader>
            <CardContent className="space-y-2 pt-0">
              <button
                onClick={() => navigate("/cliente/impostos")}
                className="w-full flex items-center justify-between p-3 rounded-xl border border-border/60 bg-muted/30 hover:bg-muted/70 transition-colors text-left text-sm font-medium"
              >
                <div className="flex items-center gap-2.5">
                  <Receipt className="h-4 w-4 text-primary" />
                  <span>Guias de Impostos</span>
                </div>
                <ArrowRight className="h-4 w-4 text-muted-foreground" />
              </button>
              <button
                onClick={() => navigate("/cliente/documentos")}
                className="w-full flex items-center justify-between p-3 rounded-xl border border-border/60 bg-muted/30 hover:bg-muted/70 transition-colors text-left text-sm font-medium"
              >
                <div className="flex items-center gap-2.5">
                  <FileText className="h-4 w-4 text-primary" />
                  <span>Documentos e Certidões</span>
                </div>
                <ArrowRight className="h-4 w-4 text-muted-foreground" />
              </button>
              <button
                onClick={() => navigate("/cliente/solicitacoes")}
                className="w-full flex items-center justify-between p-3 rounded-xl border border-border/60 bg-muted/30 hover:bg-muted/70 transition-colors text-left text-sm font-medium"
              >
                <div className="flex items-center gap-2.5">
                  <Clock className="h-4 w-4 text-primary" />
                  <span>Minhas Solicitações</span>
                </div>
                <ArrowRight className="h-4 w-4 text-muted-foreground" />
              </button>
            </CardContent>
          </Card>

          {/* Company Details */}
          <Card className="border-border/60 shadow-sm">
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-semibold text-foreground">Dados Cadastrais</CardTitle>
            </CardHeader>
            <CardContent className="space-y-2 text-xs text-muted-foreground pt-0">
              <div>
                <span className="block text-[11px] uppercase tracking-wider text-muted-foreground/80">Razão Social</span>
                <span className="font-medium text-foreground">{selectedCompany?.razao_social || "Não informado"}</span>
              </div>
              <div>
                <span className="block text-[11px] uppercase tracking-wider text-muted-foreground/80">CNPJ</span>
                <span className="font-medium text-foreground">{selectedCompany?.cnpj || "Não informado"}</span>
              </div>
              <div>
                <span className="block text-[11px] uppercase tracking-wider text-muted-foreground/80">Regime Tributário</span>
                <span className="font-medium text-foreground capitalize">{selectedCompany?.regime_tributario || "Simples Nacional"}</span>
              </div>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
    </>
  );
};

export default ClienteDashboard;
