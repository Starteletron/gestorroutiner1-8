import { useEffect, useState, useMemo } from "react";
import { ReorderableTabsList } from "@/components/ui/reorderable-tabs-list";
import { useSearchParams, useNavigate } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useClient } from "@/contexts/ClientContext";
import { useClientThemeClasses } from "@/hooks/useClientThemeClasses";
import FinanceiroDashboardComplete from "@/components/app/financeiro/FinanceiroDashboardComplete";
import FinanceiroResumoEnxuto from "@/components/app/financeiro/FinanceiroResumoEnxuto";
import ROISimulatorSheet, { ROISimulationData } from "@/components/app/financeiro/ROISimulatorSheet";
import { Eye, EyeOff } from "lucide-react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { differenceInDays, format, subMonths, startOfMonth, endOfMonth } from "date-fns";
import { ptBR } from "date-fns/locale";
import { useAuth } from "@/contexts/AuthContext";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { MultiMonthYearPicker } from "@/components/cliente/MultiMonthYearPicker";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";
import { useLanguage } from "@/contexts/LanguageContext";
import {
  TrendingUp, 
  TrendingDown, 
  DollarSign, 
  Percent,
  Receipt,
  ShoppingCart,
  Users,
  Tag,
  FileText,
  FileOutput,
  Factory,
  Landmark,
  HandCoins,
  Settings,
  Building2,
} from "lucide-react";
import EmployeeAdvancesPanel from "@/components/cliente/EmployeeAdvancesPanel";
import { ClientPendenciesReport } from "@/components/cliente/ClientPendenciesReport";
import PedidosSiteTab from "@/components/app/financeiro/PedidosSiteTab";
import NotasFiscaisTab from "@/components/app/financeiro/NotasFiscaisTab";
import TransacoesTab from "@/components/app/financeiro/TransacoesTab";
import ContasAPagarTab from "@/components/app/financeiro/ContasAPagarTab";
import ContasAReceberTab from "@/components/app/financeiro/ContasAReceberTab";
import DespesasFixasTab from "@/components/app/financeiro/DespesasFixasTab";
import EmitirNotaTab from "@/components/app/financeiro/EmitirNotaTab";
import InvestmentControlTab from "@/components/cliente/InvestmentControlTab";
import ConfiguracoesFinanceiroTabs from "@/components/cliente/financeiro/ConfiguracoesFinanceiroTabs";
import ClienteExtratoTab from "@/components/cliente/financeiro/ClienteExtratoTab";
import CentrosCustoAnaliseCliente from "@/components/cliente/financeiro/CentrosCustoAnaliseCliente";

import {
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
} from "@/components/ui/chart";
import {
  PieChart,
  Pie,
  Cell,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  ResponsiveContainer,
  Legend,
  Sector,
  Tooltip as RechartsTooltip,
} from "recharts";

const ClienteFinanceiro = () => {
  const navigate = useNavigate();
  const { isDark, theme } = useClientThemeClasses();
  const { t } = useLanguage();
  const { selectedCompany, moduleConfig, memberModules } = useClient();
  const isPdvEnabled = moduleConfig?.pdvEnabled ?? false;

  // Submodule access
  const canAccessFinSub = (key: string): boolean => {
    if (memberModules === null) return true;
    const hasGranularFinancePermissions = memberModules.some((module) => module.startsWith("financeiro_"));
    if (hasGranularFinancePermissions) return memberModules.includes(key);
    // Compatibilidade com usuários antigos que possuíam apenas o módulo pai.
    return memberModules.includes("financeiro");
  };


  const finTabs = {
    resumo: canAccessFinSub("financeiro_resumo"),
    producao: canAccessFinSub("financeiro_producao"),
    pendencias: canAccessFinSub("financeiro_pendencias"),
    contasAPagar: canAccessFinSub("financeiro_contas_a_pagar"),
    despesasFixas: canAccessFinSub("financeiro_despesas_fixas"),
    pedidosSite: canAccessFinSub("financeiro_pedidos_site"),
    emissaoNfe: canAccessFinSub("financeiro_emissao_nfe"),
    investimentos: canAccessFinSub("financeiro_investimentos"),
    notasFiscais: canAccessFinSub("financeiro_notas_fiscais"),
    contasAReceber: canAccessFinSub("financeiro_contas_a_receber"),
    configuracoes: canAccessFinSub("financeiro_configuracoes"),
  };

  const defaultFinTab = finTabs.resumo ? "resumo"
    : finTabs.pendencias ? "pendencias"
    : finTabs.pedidosSite && isPdvEnabled ? "pedidos-site"
    : finTabs.emissaoNfe ? "emissao-nfe"
    : finTabs.investimentos ? "investimentos"
    : finTabs.notasFiscais ? "notas-fiscais"
    : finTabs.contasAReceber ? "contas-receber"
    : finTabs.configuracoes ? "config-contas"
    : "resumo";

  const [selectedMonths, setSelectedMonths] = useState<string[]>(() => [format(new Date(), "yyyy-MM")]);
  const [showExpenseCategories, setShowExpenseCategories] = useState(true);
  const [monthPickerOpen, setMonthPickerOpen] = useState(false);
  const [activeFinTab, setActiveFinTab] = useState(defaultFinTab);
  const [activePieIndex, setActivePieIndex] = useState(-1);
  const [lockedPieIndex, setLockedPieIndex] = useState(-1);
  const [roiSimulation, setRoiSimulation] = useState<ROISimulationData | null>(null);
  const [headerHidden, setHeaderHidden] = useState(false);
  const { user } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();

  // Sync active tab with ?tab= query param (e.g. sidebar link to Notas Fiscais)
  useEffect(() => {
    const t = searchParams.get("tab");
    if (t && t !== activeFinTab) setActiveFinTab(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchParams]);

  useEffect(() => {
    const isCurrentTabAllowed =
      (activeFinTab === "resumo" && finTabs.resumo) ||
      (activeFinTab === "producao" && finTabs.producao) ||
      (activeFinTab === "extrato" && finTabs.producao) ||
      (activeFinTab === "pendencias" && finTabs.pendencias) ||
      (activeFinTab === "contas-pagar" && finTabs.contasAPagar) ||
      (activeFinTab === "despesas-fixas" && finTabs.despesasFixas) ||
      (activeFinTab === "pedidos-site" && isPdvEnabled && finTabs.pedidosSite) ||
      (activeFinTab === "notas-fiscais" && finTabs.notasFiscais) ||
      (activeFinTab === "emissao-nfe" && finTabs.emissaoNfe) ||
      (activeFinTab === "investimentos" && finTabs.investimentos) ||
      (activeFinTab === "contas-receber" && finTabs.contasAReceber) ||
      (activeFinTab === "config-contas" && finTabs.configuracoes) ||
      (activeFinTab === "centros-custo" && finTabs.configuracoes);

    if (!isCurrentTabAllowed) {
      setActiveFinTab(defaultFinTab);
    }
  }, [activeFinTab, defaultFinTab, finTabs, isPdvEnabled]);

  // Cross-tab: when a rejected NF asks to "corrigir no pedido", jump to Pedidos.
  useEffect(() => {
    const handler = () => {
      if (isPdvEnabled && finTabs.pedidosSite) setActiveFinTab("pedidos-site");
    };
    window.addEventListener("financeiro:open-pdv-sale", handler as EventListener);
    return () => window.removeEventListener("financeiro:open-pdv-sale", handler as EventListener);
  }, [isPdvEnabled, finTabs.pedidosSite]);

  const getDateRanges = () => {
    return selectedMonths.map(sm => {
      const [year, month] = sm.split("-").map(Number);
      const date = new Date(year, month - 1, 1);
      return { start: startOfMonth(date), end: endOfMonth(date) };
    });
  };

  const ranges = getDateRanges();
  const minStart = ranges.reduce((min, r) => r.start < min ? r.start : min, ranges[0].start);
  const maxEnd = ranges.reduce((max, r) => r.end > max ? r.end : max, ranges[0].end);
  const selectedMonth = selectedMonths[selectedMonths.length - 1]; // Fallback anchor


  // Queries (Simplified for summary fallback)
  const { data: sales = [] } = useQuery({
    queryKey: ["client-financial-sales", selectedCompany?.id, selectedMonths],
    queryFn: async () => {
      if (!selectedCompany?.id) return [];
      const { data, error } = await supabase
        .from("sales")
        .select("id, total, status, revenue_generating, sale_items(quantity, product_id, products(cost))")
        .eq("company_id", selectedCompany.id)
        .neq("status", "cancelada")
        .gte("created_at", minStart.toISOString())
        .lte("created_at", maxEnd.toISOString());
      if (error) throw error;
      return data;

    },
    enabled: !!selectedCompany?.id,
  });

  const { data: purchases = [] } = useQuery({
    queryKey: ["client-financial-purchases", selectedCompany?.id, selectedMonths],
    queryFn: async () => {
      if (!selectedCompany?.id) return [];
      const startStr = format(minStart, "yyyy-MM-dd");
      const endStr = format(maxEnd, "yyyy-MM-dd");
      const { data, error } = await supabase
        .from("purchases")
        .select("id, total, data_pedido")
        .eq("company_id", selectedCompany.id)
        .gte("data_pedido", startStr)
        .lte("data_pedido", endStr);
      if (error) throw error;
      return data;

    },
    enabled: !!selectedCompany?.id,
  });

  const { data: financialTransactions = [] } = useQuery({
    queryKey: ["client-financial-transactions-resumo", selectedCompany?.id, selectedMonths],
    queryFn: async () => {
      if (!selectedCompany?.id) return [];
      const { data, error } = await supabase
        .from("company_financial_transactions")
        .select("tipo, valor, origem, status, nota_status, categoria_id, financial_categories(nome)")
        .eq("company_id", selectedCompany.id)
        .neq("status", "cancelado")
        .in("competencia", selectedMonths);
      if (error) throw error;
      return data || [];

    },
    enabled: !!selectedCompany?.id,
  });

  const isNotaInvalida = (t: any) =>
    t?.nota_status && ['cancelada', 'inutilizada'].includes(String(t.nota_status).toLowerCase());

  const totalReceitas = useMemo(() => {
    const pdvSales = sales.reduce((acc, s) => acc + (s.revenue_generating === false ? 0 : Number(s.total)), 0) || 0;
    const transactionReceitas = financialTransactions
      .filter(t => t.tipo === 'receita' && !isNotaInvalida(t))
      .reduce((sum, t) => sum + Number(t.valor), 0) || 0;
    return pdvSales + transactionReceitas;
  }, [sales, financialTransactions]);

  const totalDespesas = useMemo(() => {
    const pdvPurchases = purchases.reduce((acc, p) => acc + Number(p.total), 0) || 0;
    const transactionDespesas = financialTransactions
      .filter(t => t.tipo === 'despesa' && !isNotaInvalida(t))
      .reduce((sum, t) => sum + Number(t.valor), 0) || 0;
    return pdvPurchases + transactionDespesas;
  }, [purchases, financialTransactions]);

  const lucro = totalReceitas - totalDespesas;
  const margem = totalReceitas > 0 ? ((lucro / totalReceitas) * 100) : 0;

  const chartConfig = {
    receitas: { label: t.revenue, color: "#22c55e" },
    despesas: { label: t.expenses, color: "hsl(var(--destructive))" },
  };

  const formatCurrency = (value: number) => {
    return new Intl.NumberFormat("pt-BR", {
      style: "currency",
      currency: "BRL",
    }).format(value);
  };

  const changeFinTab = (tab: string) => {
    setActiveFinTab(tab);
    setSearchParams(prev => { const next = new URLSearchParams(prev); next.set("tab", tab); return next; });
  };
  const isNotasTab = activeFinTab === "notas-fiscais";

  return (
    <div className="space-y-3">
      <Tabs value={activeFinTab} onValueChange={changeFinTab} className="w-full">
        <div className={cn("lg:hidden space-y-4", isNotasTab && "hidden")}>
          <div className="flex rounded-full border border-border bg-muted/60 p-1">
            {finTabs.resumo && <button onClick={() => { setActiveFinTab("resumo"); setSearchParams(prev => { prev.set("tab", "resumo"); return prev; }); }} className={cn("flex-1 rounded-full py-2.5 text-xs font-medium", activeFinTab === "resumo" && "bg-primary text-primary-foreground shadow-sm")}>Resumo</button>}
            {finTabs.producao && <button onClick={() => { setActiveFinTab("producao"); setSearchParams(prev => { prev.set("tab", "producao"); return prev; }); }} className={cn("flex-1 rounded-full py-2.5 text-xs font-medium", activeFinTab === "producao" && "bg-primary text-primary-foreground shadow-sm")}>Movimentações</button>}
            <button onClick={() => navigate("/cliente/despesas")} className="flex-1 rounded-full py-2.5 text-xs font-medium">Despesas</button>
          </div>
        </div>
        <div className={cn("flex-col gap-2 lg:flex-row lg:items-center lg:justify-between", isNotasTab ? "hidden lg:flex" : "flex")}>
          <div className="-mx-1 overflow-x-auto scrollbar-thin">
            <TooltipProvider delayDuration={300}>
              <ReorderableTabsList groupKey="ClienteFinanceiro" className="inline-flex w-max gap-1 bg-transparent h-auto p-0 px-1">
                {finTabs.resumo && (
                  <FinTabTrigger value="resumo" icon={DollarSign} label={t.summary} isDark={isDark} activeTab={activeFinTab} />
                )}
                {finTabs.producao && (
                  <FinTabTrigger value="producao" icon={Factory} label="Produção" isDark={isDark} activeTab={activeFinTab} />
                )}
                {finTabs.producao && (
                  <FinTabTrigger value="extrato" icon={Landmark} label="Extrato Bancário" isDark={isDark} activeTab={activeFinTab} />
                )}
                {finTabs.pendencias && (
                  <FinTabTrigger value="pendencias" icon={Receipt} label={t.pendencies} isDark={isDark} activeTab={activeFinTab} />
                )}
                {isPdvEnabled && finTabs.pedidosSite && (
                  <FinTabTrigger value="pedidos-site" icon={ShoppingCart} label="Pedidos" isDark={isDark} activeTab={activeFinTab} />
                )}
                {finTabs.notasFiscais && (
                  <FinTabTrigger value="notas-fiscais" icon={FileText} label="Notas Fiscais" isDark={isDark} activeTab={activeFinTab} />
                )}
                {finTabs.emissaoNfe && (
                  <FinTabTrigger value="emissao-nfe" icon={FileOutput} label="Emitir NF-e" isDark={isDark} activeTab={activeFinTab} />
                )}
                {finTabs.investimentos && (
                  <FinTabTrigger value="investimentos" icon={TrendingUp} label="Investimentos" isDark={isDark} activeTab={activeFinTab} />
                )}
                {finTabs.contasAReceber && (
                  <FinTabTrigger value="contas-receber" icon={HandCoins} label="Contas a Receber" isDark={isDark} activeTab={activeFinTab} />
                )}
                {finTabs.contasAPagar && (
                  <FinTabTrigger value="contas-pagar" icon={Receipt} label="Contas a Pagar" isDark={isDark} activeTab={activeFinTab} />
                )}
                {finTabs.despesasFixas && (
                  <FinTabTrigger value="despesas-fixas" icon={TrendingDown} label="Despesas Fixas" isDark={isDark} activeTab={activeFinTab} />
                )}
                {finTabs.configuracoes && (
                  <FinTabTrigger value="centros-custo" icon={Building2} label="Centros de Custo" isDark={isDark} activeTab={activeFinTab} />
                )}
                {finTabs.configuracoes && (
                  <FinTabTrigger value="config-contas" icon={Settings} label="Configurações" isDark={isDark} activeTab={activeFinTab} />
                )}
              </ReorderableTabsList>
            </TooltipProvider>
          </div>
          {activeFinTab !== "notas-fiscais" && activeFinTab !== "config-contas" && (
            <div className="flex items-center gap-1 self-end lg:self-auto">
              <MultiMonthYearPicker
                selectedMonths={selectedMonths}
                onSelect={(v) => { setSelectedMonths(v); setMonthPickerOpen(false); }}
                open={monthPickerOpen}
                onOpenChange={setMonthPickerOpen}
                isDark={isDark}
              />
              <Button
                variant="ghost"
                size="icon"
                className="h-7 w-7 text-muted-foreground"
                onClick={() => setHeaderHidden((v) => !v)}
                title={headerHidden ? "Mostrar valores" : "Ocultar valores"}
              >
                {headerHidden ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5" />}
              </Button>
            </div>
          )}
        </div>

        <TabsContent value="resumo" className="mt-4 space-y-5 sm:space-y-6">
          <div className="flex flex-col gap-4">
            {!headerHidden && (
              <div className="hidden lg:flex items-center gap-4 flex-wrap">
                <ROISimulatorSheet
                  onSimulationChange={setRoiSimulation}
                  currentSimulation={roiSimulation}
                  companyId={selectedCompany?.id || ""}
                />
              </div>
            )}

            {selectedCompany?.id && (
              <FinanceiroResumoEnxuto
                mobileMode="finance"
                companyId={selectedCompany.id}
                competencia={selectedMonth}
              />

            )}
          </div>
        </TabsContent>

        <TabsContent value="producao" className="mt-4">
          {selectedCompany?.id && (
            <TransacoesTab
              companyId={selectedCompany.id}
              competencia={selectedMonth}
              competencias={selectedMonths}
            />

          )}
        </TabsContent>

        <TabsContent value="extrato" className="mt-4">
          {selectedCompany?.id && (
            <ClienteExtratoTab
              companyId={selectedCompany.id}
              companyName={(selectedCompany as any).nome_fantasia || (selectedCompany as any).razao_social || (selectedCompany as any).name || ""}
              competencia={selectedMonth}
            />
          )}
        </TabsContent>

        <TabsContent value="pendencias" className="mt-4">
          {selectedCompany?.id && (
            <ClientPendenciesReport
              companyId={selectedCompany.id}
              companyName={selectedCompany.razao_social}
              companyCnpj={selectedCompany.cnpj}
            />
          )}
        </TabsContent>

        {isPdvEnabled && selectedCompany?.id && (
          <TabsContent value="pedidos-site" className="mt-4">
            <PedidosSiteTab
              companyId={selectedCompany.id}
              competencia={selectedMonth}
              competencias={selectedMonths}
            />

          </TabsContent>
        )}


        <TabsContent value="notas-fiscais" className="mt-0 lg:mt-4">
          {selectedCompany?.id && (
            <NotasFiscaisTab
              mobileMode
              companyId={selectedCompany.id}
              competencia={selectedMonth}
              onBack={() => changeFinTab(defaultFinTab)}
              onEmit={finTabs.emissaoNfe ? () => changeFinTab("emissao-nfe") : undefined}
            />
          )}
        </TabsContent>

        <TabsContent value="emissao-nfe" className="mt-4">
          {selectedCompany?.id && (
            <EmitirNotaTab companyId={selectedCompany.id} competencia={selectedMonth} />
          )}
        </TabsContent>

        <TabsContent value="investimentos" className="mt-4">
          <InvestmentControlTab />
        </TabsContent>

        <TabsContent value="contas-receber" className="mt-4">
          {selectedCompany?.id && <ContasAReceberTab companyId={selectedCompany.id} />}
        </TabsContent>

        <TabsContent value="contas-pagar" className="mt-4">
          {selectedCompany?.id && (
            <ContasAPagarTab 
              companyId={selectedCompany.id}
              competencia={selectedMonth}
            />
          )}
        </TabsContent>

        <TabsContent value="despesas-fixas" className="mt-4">
          {selectedCompany?.id && (
            <DespesasFixasTab 
              companyId={selectedCompany.id}
              competencia={selectedMonth}
            />
          )}
        </TabsContent>

        <TabsContent value="centros-custo" className="mt-4">
          {selectedCompany?.id && <CentrosCustoAnaliseCliente companyId={selectedCompany.id} />}
        </TabsContent>

        <TabsContent value="config-contas" className="mt-4">
          {selectedCompany?.id && <ConfiguracoesFinanceiroTabs companyId={selectedCompany.id} />}
        </TabsContent>
      </Tabs>
    </div>
  );
};

/* ---- Reusable icon tab trigger (PDV style) ---- */
interface FinTabTriggerProps {
  value: string;
  icon: React.ElementType;
  label: string;
  isDark: boolean;
  activeTab: string;
}

const FinTabTrigger = ({ value, icon: Icon, label, isDark, activeTab }: FinTabTriggerProps) => {
  const isActive = activeTab === value;
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <TabsTrigger
          value={value}
          className={cn(
            "relative flex items-center justify-center gap-2 rounded-full lg:rounded-none px-3 py-2.5 transition-all duration-200 text-muted-foreground data-[state=active]:text-primary",
            "data-[state=active]:shadow-none data-[state=active]:bg-transparent",

          )}
        >
          <Icon className="h-4 w-4 shrink-0" />
          <span className="text-xs font-medium whitespace-nowrap">{label}</span>
          {isActive && (
            <span className={cn(
              "absolute bottom-0 left-1/2 -translate-x-1/2 h-0.5 w-3/4 rounded-full",
              "bg-primary"
            )} />
          )}
        </TabsTrigger>
      </TooltipTrigger>
      <TooltipContent side="bottom" className="lg:hidden">
        <p>{label}</p>
      </TooltipContent>
    </Tooltip>
  );
};

export default ClienteFinanceiro;
