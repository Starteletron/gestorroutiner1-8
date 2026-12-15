import { usePersistentFilter } from "@/hooks/usePersistentFilter";
import { useState, useEffect, useMemo } from "react";
import { useSearchParams } from "react-router-dom";
import { cn } from "@/lib/utils";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { format } from "date-fns";
import { ptBR } from "date-fns/locale";
import { 
  DollarSign, 
  Tag, 
  FileSpreadsheet, 
  ShoppingCart, 
  Package, 
  Receipt, 
  EyeOff, 
  Eye, 
  Target, 
  Users,
  Building2,
  ChevronRight,
  Search,
  Loader2,
  BarChart3,
  TrendingUp,
  TrendingDown,
  AlertTriangle,
  Mail,
  Check,
  Clock,
  FileCheck,
  HandCoins,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { AreaRoutinesOverview } from "@/components/routines/AreaRoutinesOverview";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import FinanceiroDashboardComplete from "@/components/app/financeiro/FinanceiroDashboardComplete";
import DespesasFixasTab from "@/components/app/financeiro/DespesasFixasTab";
import TransacoesTab from "@/components/app/financeiro/TransacoesTab";
import ContasAPagarTab from "@/components/app/financeiro/ContasAPagarTab";
import ContasAReceberTab from "@/components/app/financeiro/ContasAReceberTab";
import FinanceiroExtratoWorkflow from "@/components/app/financeiro/FinanceiroExtratoWorkflow";
import { useExtratoWorkspace } from "@/contexts/ExtratoWorkspaceContext";
import CategoriasTab from "@/components/app/financeiro/CategoriasTab";
// ExtratoAnaliseDialog removed — replaced by ExtratoWorkspace
import PDVVendasTab from "@/components/app/financeiro/PDVVendasTab";
import PDVEstoqueTab from "@/components/app/financeiro/PDVEstoqueTab";
import NotasEmitidasTab from "@/components/app/financeiro/NotasEmitidasTab";
import ROISimulatorSheet, { ROISimulationData } from "@/components/app/financeiro/ROISimulatorSheet";
import ClientesTab from "@/components/app/financeiro/ClientesTab";
import PedidosSiteTab from "@/components/app/financeiro/PedidosSiteTab";
import ComprasTab from "@/components/app/financeiro/ComprasTab";
import DemonstrativoWorkflow from "@/components/app/financeiro/DemonstrativoWorkflow";
import { PendenciesDashboard } from "@/components/app/fiscal/PendenciesDashboard";
import EmitirNotaTab from "@/components/app/financeiro/EmitirNotaTab";
import { toast } from "sonner";
import { ReorderableTabsList } from "@/components/ui/reorderable-tabs-list";
import { useClientTheme } from "@/contexts/ClientThemeContext";

interface Company {
  id: string;
  razao_social: string;
  nome_fantasia: string | null;
  cnpj: string;
  regime_tributario: string | null;
  configuracoes: Record<string, boolean> | null;
}

interface ExtratoStatus {
  solicitado: boolean;
  recebido: boolean;
  analisado: boolean;
}

interface CompanyWithMetrics extends Company {
  totalReceitas: number;
  totalDespesas: number;
  saldo: number;
  pendenciasCount: number;
  extratoStatus: ExtratoStatus;
}

interface Competence {
  id: string;
  ano_mes: string;
  status: string;
}

const formatCompetence = (anoMes: string) => {
  const [year, month] = anoMes.split("-");
  const date = new Date(parseInt(year), parseInt(month) - 1);
  return format(date, "MMMM/yyyy", { locale: ptBR });
};

const formatCurrency = (value: number) => {
  return new Intl.NumberFormat("pt-BR", {
    style: "currency",
    currency: "BRL",
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(value);
};

const getRegimeLabel = (regime: string | null) => {
  if (!regime) return null;
  const lower = regime.toLowerCase();
  if (lower.includes("simples")) return "SN";
  if (lower.includes("presumido")) return "LP";
  if (lower.includes("real")) return "LR";
  if (lower.includes("mei")) return "MEI";
  return regime.substring(0, 2).toUpperCase();
};

const Financeiro = () => {
  const { user, isAdmin } = useAuth();
  const { openWorkspace } = useExtratoWorkspace();
  const [searchParams, setSearchParams] = useSearchParams();
  const [selectedCompany, setSelectedCompany] = useState<CompanyWithMetrics | null>(null);
  const [searchTerm, setSearchTerm] = usePersistentFilter("Financeiro:searchTerm", "");
  const [selectedCompetenceId, setSelectedCompetenceId] = useState<string>("");
  const [activeTab, setActiveTab] = useState("empresas");
  const [regimeFilter, setRegimeFilter] = usePersistentFilter<string>("Financeiro:regimeFilter", "todos");
  
  // Dashboard-specific state
  const [dateRange, setDateRange] = useState<{ from: Date; to: Date } | undefined>();
  
  const [innerTab, setInnerTab] = useState("rotina");
  const [headerHidden, setHeaderHidden] = useState(false);
  const { isDark: darkMode } = useClientTheme();
  const [roiSimulation, setRoiSimulation] = useState<ROISimulationData | null>(null);

  // Buscar competências
  const { data: competences = [] } = useQuery({
    queryKey: ["competences-financeiro"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("competences")
        .select("id, ano_mes, status")
        .order("ano_mes", { ascending: false });

      if (error) throw error;
      return data as Competence[];
    }
  });

  // Selecionar competência do mês atual automaticamente (não o mais recente)
  useEffect(() => {
    if (competences.length > 0 && !selectedCompetenceId) {
      const currentMonth = format(new Date(), "yyyy-MM");
      const currentCompetence = competences.find(c => c.ano_mes === currentMonth);
      // Se existir competência do mês atual, usa ela; senão usa a mais recente
      setSelectedCompetenceId(currentCompetence?.id || competences[0].id);
    }
  }, [competences, selectedCompetenceId]);

  const selectedCompetence = competences.find(c => c.id === selectedCompetenceId);
  const competencia = selectedCompetence?.ano_mes || format(new Date(), "yyyy-MM");

  const handleOpenExtratoWorkspace = () => {
    if (!selectedCompany) return;
    openWorkspace({
      companyId: selectedCompany.id,
      companyName: selectedCompany.nome_fantasia || selectedCompany.razao_social || "",
      competencia,
      competences,
      selectedCompetenceId,
    });
  };



  // Buscar empresas ativas com módulo financeiro habilitado e métricas
  const { data: companiesData = [], isLoading: loadingCompanies } = useQuery({
    queryKey: ["companies-financeiro-list", selectedCompetenceId, user?.id, isAdmin],
    queryFn: async () => {
      // Buscar empresas
      let companyIds: string[] = [];

      // Se não for admin, buscar apenas empresas onde o usuário é responsável pelo financeiro
      if (!isAdmin && user?.id) {
        const { data: responsibles, error: respError } = await supabase
          .from("company_responsibles")
          .select("company_id")
          .eq("user_id", user.id)
          .eq("departamento", "financeiro");
        
        if (respError) throw respError;
        if (!responsibles?.length) {
          // Se não for responsável por nenhuma empresa no financeiro, retorna vazio
          // A menos que seja admin
        } else {
          companyIds = responsibles.map(r => r.company_id);
        }
      }

      let companiesQuery = supabase
        .from("companies")
        .select("id, razao_social, nome_fantasia, cnpj, regime_tributario, configuracoes")
        .eq("status", "ativo")
        .order("razao_social");

      if (!isAdmin && companyIds.length > 0) {
        companiesQuery = companiesQuery.in("id", companyIds);
      } else if (!isAdmin && companyIds.length === 0) {
        return [];
      }

      const { data: companies, error } = await companiesQuery;
      if (error) throw error;

      // Filtrar apenas empresas com módulo financeiro habilitado
      const filteredCompanies = (companies as Company[]).filter(company => {
        const config = company.configuracoes;
        return (config as any)?.financeiro_habilitado !== false;
      });

      if (filteredCompanies.length === 0) return [];

      // Buscar métricas financeiras para cada empresa
      const companyIdsFiltered = filteredCompanies.map(c => c.id);

      // Buscar transações para o período
      const { data: transactions } = await supabase
        .from("company_financial_transactions")
        .select("company_id, tipo, valor, status, origem")
        .in("company_id", companyIdsFiltered)
        .eq("competencia", competencia);

      // Buscar pendências fiscais
      const { data: pendencies } = await supabase
        .from("fiscal_pendencies")
        .select("company_id")
        .in("company_id", companyIdsFiltered)
        .neq("situacao", "pago");

      // Buscar solicitações de extrato bancário para o período
      const { data: extratoRequests } = await supabase
        .from("client_requests")
        .select("company_id, status, category")
        .in("company_id", companyIdsFiltered)
        .eq("category", "extrato_bancario")
        .ilike("subject", `%${competencia}%`);

      // Calcular métricas por empresa
      const companiesWithMetrics: CompanyWithMetrics[] = filteredCompanies.map(company => {
        const companyTransactions = transactions?.filter(t => t.company_id === company.id) || [];
        
        const totalReceitas = companyTransactions
          .filter(t => t.tipo === "receita")
          .reduce((sum, t) => sum + (t.valor || 0), 0);
        
        const totalDespesas = companyTransactions
          .filter(t => t.tipo === "despesa")
          .reduce((sum, t) => sum + (t.valor || 0), 0);

        const saldo = totalReceitas - totalDespesas;

        const pendenciasCount = pendencies?.filter(p => p.company_id === company.id).length || 0;

        // Verificar status do extrato bancário
        const extratoRequest = extratoRequests?.find(r => r.company_id === company.id);
        const hasExtratoTransaction = companyTransactions.some(t => t.origem === "fiscal_extrato");
        
        const extratoStatus: ExtratoStatus = {
          solicitado: !!extratoRequest,
          recebido: extratoRequest?.status === "concluido" || extratoRequest?.status === "respondido",
          analisado: hasExtratoTransaction,
        };

        return {
          ...company,
          totalReceitas,
          totalDespesas,
          saldo,
          pendenciasCount,
          extratoStatus,
        };
      });

      return companiesWithMetrics;
    },
    enabled: !!selectedCompetenceId && !!user?.id,
  });

  // Auto-select company from URL params (e.g., from Conversas redirect)
  useEffect(() => {
    const empresaParam = searchParams.get("empresa");
    const tabParam = searchParams.get("tab");
    const highlightParam = searchParams.get("highlight");
    if (empresaParam && companiesData.length > 0 && !selectedCompany) {
      const found = companiesData.find(c => c.id === empresaParam);
      if (found) {
        setSelectedCompany(found);
        if (tabParam) {
          const mapped = tabParam === "lancamentos" ? "transacoes" : tabParam;
          setInnerTab(mapped);
        }
        // Clean up URL params (keep 'highlight' so TransacoesTab can consume it)
        searchParams.delete("empresa");
        searchParams.delete("tab");
        setSearchParams(searchParams, { replace: true });
      }
    }
  }, [companiesData, searchParams, selectedCompany]);

  // Filtrar empresas
  const filteredCompanies = companiesData.filter(company => {
    // Filtro de busca
    if (searchTerm) {
      const search = searchTerm.toLowerCase();
      const matchesSearch =
        company.razao_social?.toLowerCase().includes(search) ||
        company.nome_fantasia?.toLowerCase().includes(search) ||
        company.cnpj?.includes(search);
      if (!matchesSearch) return false;
    }

    // Filtro de regime
    if (regimeFilter !== "todos") {
      const regime = company.regime_tributario?.toLowerCase() || "";
      if (regimeFilter === "simples" && !regime.includes("simples")) return false;
      if (regimeFilter === "presumido" && !regime.includes("presumido")) return false;
      if (regimeFilter === "real" && !regime.includes("real")) return false;
      if (regimeFilter === "mei" && !regime.includes("mei")) return false;
    }

    return true;
  });

  // Verificar módulos habilitados para a empresa selecionada
  const config = selectedCompany?.configuracoes;
  const isPdvEnabled = (config as any)?.pdv_habilitado ?? false;
  const isNotasEnabled = (config as any)?.solicitacao_notas_habilitado ?? false;
  // Abas financeiras configuráveis (default true para compatibilidade)
  const isFinDashboardEnabled = (config as any)?.fin_dashboard !== false;
  const isFinTransacoesEnabled = (config as any)?.fin_transacoes !== false;
  const isFinContasEnabled = (config as any)?.fin_contas !== false;
  const isFinDespesasFixasEnabled = (config as any)?.fin_despesas_fixas !== false;
  const isFinPdvVendasEnabled = isPdvEnabled && (config as any)?.fin_pdv_vendas !== false;
  const isFinPdvEstoqueEnabled = isPdvEnabled && (config as any)?.fin_pdv_estoque !== false;
  const isFinCategoriasEnabled = (config as any)?.fin_categorias !== false;
  const isFinClientesEnabled = (config as any)?.fin_clientes !== false;

  // Vista do Dashboard da empresa selecionada
  if (selectedCompany && selectedCompetence) {
    return (
      <TooltipProvider>
        <div className="space-y-6 text-foreground">
          {/* Header */}
          {!headerHidden && (
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                <Button variant="ghost" size="sm" onClick={() => setSelectedCompany(null)}>
                  ← Voltar
                </Button>
                <div>
                  <h1 className="text-2xl font-bold">
                    {selectedCompany.nome_fantasia || selectedCompany.razao_social}
                  </h1>
                  <p className="text-muted-foreground">Análise Financeira</p>
                </div>
              </div>

              <div className="flex items-center gap-4 flex-wrap">
                {/* Botões de controle */}
                <div className="flex items-center gap-1">
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <Button
                        variant="ghost"
                        size="icon"
                        onClick={() => setHeaderHidden(true)}
                      >
                        <EyeOff className="h-4 w-4" />
                      </Button>
                    </TooltipTrigger>
                    <TooltipContent>Esconder cabeçalho</TooltipContent>
                  </Tooltip>

                </div>

                {/* Botão de análise de extrato e simulador ROI */}
                <ROISimulatorSheet
                  onSimulationChange={setRoiSimulation}
                  currentSimulation={roiSimulation}
                  companyId={selectedCompany.id}
                />

                {/* Seletor de competência */}
                <Select value={selectedCompetenceId} onValueChange={setSelectedCompetenceId}>
                  <SelectTrigger className="w-[200px]">
                    <SelectValue placeholder="Selecione a competência" />
                  </SelectTrigger>
                  <SelectContent>
                    {competences.map((c) => (
                      <SelectItem key={c.id} value={c.id}>
                        <div className="flex items-center gap-2">
                          <span className="capitalize">{formatCompetence(c.ano_mes)}</span>
                          {c.status === 'fechada' && (
                            <span className="text-xs text-muted-foreground">(fechada)</span>
                          )}
                        </div>
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
          )}

          {/* Botão flutuante para restaurar quando escondido */}
          {headerHidden && (
            <div className="fixed top-4 right-4 z-50 flex items-center gap-1 bg-background/80 backdrop-blur-sm rounded-lg border shadow-sm p-1">

              <Tooltip>
                <TooltipTrigger asChild>
                  <Button
                    variant="ghost"
                    size="icon"
                    onClick={() => setHeaderHidden(false)}
                  >
                    <Eye className="h-4 w-4" />
                  </Button>
                </TooltipTrigger>
                <TooltipContent>Mostrar cabeçalho</TooltipContent>
              </Tooltip>
            </div>
          )}

          {/* Tabs internas do dashboard */}
          <Tabs value={innerTab} onValueChange={setInnerTab} className="space-y-4">
            {!headerHidden && (
              <div className="overflow-x-auto">
                <ReorderableTabsList groupKey="Financeiro" className="inline-flex w-max lg:w-auto gap-1 bg-transparent h-auto p-0">
                  <FinTabTrigger value="rotina" icon={FileSpreadsheet} label="Rotina" activeTab={innerTab} darkMode={darkMode} />
                  {isFinDashboardEnabled && (
                    <FinTabTrigger value="dashboard" icon={BarChart3} label="Fluxo de Caixa" activeTab={innerTab} darkMode={darkMode} />
                  )}
                  {isFinTransacoesEnabled && (
                    <FinTabTrigger value="transacoes" icon={DollarSign} label="Lançamentos" activeTab={innerTab} darkMode={darkMode} />
                  )}
                  {isFinContasEnabled && (
                    <FinTabTrigger value="contas" icon={Receipt} label="Contas a Pagar" activeTab={innerTab} darkMode={darkMode} />
                  )}
                  <FinTabTrigger value="contas-receber" icon={HandCoins} label="Contas a Receber" activeTab={innerTab} darkMode={darkMode} />
                  <FinTabTrigger value="extrato" icon={FileSpreadsheet} label="Analisador de Extrato" activeTab={innerTab} darkMode={darkMode} />
                  {isFinDespesasFixasEnabled && (
                    <FinTabTrigger value="despesas-fixas" icon={TrendingDown} label="Despesas Fixas" activeTab={innerTab} darkMode={darkMode} />
                  )}
                  {isFinPdvVendasEnabled && (
                    <FinTabTrigger value="pdv-vendas" icon={ShoppingCart} label="PDV - Vendas" activeTab={innerTab} darkMode={darkMode} />
                  )}
                  {isFinPdvEstoqueEnabled && (
                    <FinTabTrigger value="pdv-estoque" icon={Package} label="PDV - Estoque" activeTab={innerTab} darkMode={darkMode} />
                  )}
                  <FinTabTrigger value="emitir-nota" icon={Receipt} label="Emitir Nota Fiscal" activeTab={innerTab} darkMode={darkMode} />
                  {isNotasEnabled && (
                    <FinTabTrigger value="notas-emitidas" icon={Receipt} label="Notas Emitidas" activeTab={innerTab} darkMode={darkMode} />
                  )}
                  {isFinCategoriasEnabled && (
                    <FinTabTrigger value="categorias" icon={Tag} label="Categorias" activeTab={innerTab} darkMode={darkMode} />
                  )}
                  {isFinClientesEnabled && (
                    <FinTabTrigger value="clientes" icon={Users} label="Clientes" activeTab={innerTab} darkMode={darkMode} />
                  )}
                  {isPdvEnabled && (
                    <FinTabTrigger value="pedidos-site" icon={ShoppingCart} label="Pedidos Site" activeTab={innerTab} darkMode={darkMode} />
                  )}
                  {isPdvEnabled && (
                    <FinTabTrigger value="compras" icon={Package} label="Compras" activeTab={innerTab} darkMode={darkMode} />
                  )}
                </ReorderableTabsList>
              </div>
            )}

            <TabsContent value="rotina">
                <div className="space-y-4">
                  <DemonstrativoWorkflow
                    companyId={selectedCompany.id}
                    companyName={selectedCompany.nome_fantasia || selectedCompany.razao_social || ""}
                    competencia={competencia}
                  />
                </div>
            </TabsContent>

            {isFinDashboardEnabled && (
              <TabsContent value="dashboard">
                <FinanceiroDashboardComplete
                  companyId={selectedCompany.id}
                  companyName={selectedCompany.nome_fantasia || selectedCompany.razao_social || ""}
                  competencia={competencia}
                  roiSimulation={roiSimulation}
                />
              </TabsContent>
            )}

            {isFinTransacoesEnabled && (
              <TabsContent value="transacoes">
                <TransacoesTab
                  companyId={selectedCompany.id}
                  competencia={competencia}
                />
              </TabsContent>
            )}

            {isFinContasEnabled && (
              <TabsContent value="contas">
                <ContasAPagarTab
                  companyId={selectedCompany.id}
                  competencia={competencia}
                />
              </TabsContent>
            )}

            <TabsContent value="contas-receber">
              <ContasAReceberTab companyId={selectedCompany.id} />
            </TabsContent>

            <TabsContent value="extrato">
              <div className="space-y-4">
                <div className="flex justify-end">
                  <Button variant="outline" onClick={handleOpenExtratoWorkspace} className="gap-2">
                    <FileSpreadsheet className="h-4 w-4" />
                    Analisar Extrato
                  </Button>
                </div>
                <FinanceiroExtratoWorkflow
                  companyId={selectedCompany.id}
                  companyName={selectedCompany.nome_fantasia || selectedCompany.razao_social || ""}
                  competencia={competencia}
                  onOpenAnalyzer={handleOpenExtratoWorkspace}
                />
              </div>
            </TabsContent>



            {isFinDespesasFixasEnabled && (
              <TabsContent value="despesas-fixas">
                <DespesasFixasTab companyId={selectedCompany.id} competencia={competencia} />
              </TabsContent>
            )}

            {isFinPdvVendasEnabled && (
              <TabsContent value="pdv-vendas">
                <PDVVendasTab
                  companyId={selectedCompany.id}
                  competencia={competencia}
                />
              </TabsContent>
            )}

            {isFinPdvEstoqueEnabled && (
              <TabsContent value="pdv-estoque">
                <PDVEstoqueTab companyId={selectedCompany.id} />
              </TabsContent>
            )}

            <TabsContent value="emitir-nota">
              <EmitirNotaTab companyId={selectedCompany.id} competencia={competencia} />
            </TabsContent>

            {isNotasEnabled && (
              <TabsContent value="notas-emitidas">
                <NotasEmitidasTab
                  companyId={selectedCompany.id}
                  competencia={competencia}
                />
              </TabsContent>
            )}

            {isFinCategoriasEnabled && (
              <TabsContent value="categorias">
                <CategoriasTab />
              </TabsContent>
            )}


            {isFinClientesEnabled && (
              <TabsContent value="clientes">
                <ClientesTab companyId={selectedCompany.id} />
              </TabsContent>
            )}

            {isPdvEnabled && (
              <TabsContent value="pedidos-site">
                <PedidosSiteTab companyId={selectedCompany.id} competencia={competencia} />
              </TabsContent>
            )}

            {isPdvEnabled && (
              <TabsContent value="compras">
                <ComprasTab companyId={selectedCompany.id} competencia={competencia} />
              </TabsContent>
            )}

          </Tabs>

        </div>
      </TooltipProvider>
    );
  }

  // Vista principal - Lista de empresas
  return (
    <div className="space-y-6">
      {/* Header - just competence selector */}
      <div className="flex items-center justify-end">
        {activeTab === "empresas" && (
          <Select value={selectedCompetenceId} onValueChange={setSelectedCompetenceId}>
            <SelectTrigger className="w-[200px]">
              <SelectValue placeholder="Selecione a competência" />
            </SelectTrigger>
            <SelectContent>
              {competences.map((c) => (
                <SelectItem key={c.id} value={c.id}>
                  {formatCompetence(c.ano_mes)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        )}
      </div>

      {/* Tabs */}
      <Tabs value={activeTab} onValueChange={setActiveTab}>
        <ReorderableTabsList groupKey="Financeiro_2">
          <TabsTrigger value="empresas" className="gap-2">
            <Building2 className="h-4 w-4" />
            Empresas
          </TabsTrigger>
          <TabsTrigger value="dashboard" className="gap-2">
            <BarChart3 className="h-4 w-4" />
            Dashboard
          </TabsTrigger>
          <TabsTrigger value="financeiro-dashboard" className="gap-2">
            <DollarSign className="h-4 w-4" />
            Consolidado Detalhado
          </TabsTrigger>
          <TabsTrigger value="rotinas" className="gap-2">Rotinas</TabsTrigger>
        </ReorderableTabsList>


        <TabsContent value="empresas" className="mt-6 space-y-6">
          {/* Search and Filters */}
          <div className="flex flex-col sm:flex-row gap-3">
            <div className="relative flex-1 max-w-md">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <Input
                placeholder="Buscar empresa..."
                className="pl-9"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
              />
            </div>
            <Select value={regimeFilter} onValueChange={setRegimeFilter}>
              <SelectTrigger className="w-[180px]">
                <SelectValue placeholder="Regime tributário" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="todos">Todos os regimes</SelectItem>
                <SelectItem value="simples">Simples Nacional</SelectItem>
                <SelectItem value="presumido">Lucro Presumido</SelectItem>
                <SelectItem value="real">Lucro Real</SelectItem>
                <SelectItem value="mei">MEI</SelectItem>
              </SelectContent>
            </Select>
          </div>

          {/* Companies Grid */}
          {loadingCompanies ? (
            <div className="flex items-center justify-center py-12">
              <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
            </div>
          ) : filteredCompanies.length === 0 ? (
            <div className="py-12 text-center text-muted-foreground">
              {searchTerm
                ? "Nenhuma empresa encontrada com esse termo"
                : "Nenhuma empresa com módulo financeiro habilitado encontrada"
              }
            </div>
          ) : (
            <div className="grid gap-px md:grid-cols-2 lg:grid-cols-3">
              {filteredCompanies.map((company) => {
                const regimeLabel = getRegimeLabel(company.regime_tributario);
                const hasPendencias = company.pendenciasCount > 0;

                return (
                  <div
                    key={company.id}
                    className={cn(
                      "cursor-pointer p-4 transition-colors hover:bg-muted/40 border-b border-r border-border/40",
                      hasPendencias && "border-l-2 border-l-amber-500"
                    )}
                    onClick={() => setSelectedCompany(company)}
                  >
                    <div className="flex items-start justify-between mb-3">
                      <div className="flex items-center gap-3 min-w-0">
                        <Building2 className="h-5 w-5 text-muted-foreground flex-shrink-0" />
                        <div className="min-w-0">
                          <h3 className="font-medium truncate text-sm">
                            {company.nome_fantasia || company.razao_social}
                          </h3>
                          <p className="text-xs text-muted-foreground truncate">
                            {company.cnpj}
                          </p>
                        </div>
                      </div>
                      <ChevronRight className="h-4 w-4 text-muted-foreground flex-shrink-0 mt-0.5" />
                    </div>

                    <div className="flex items-center gap-2 mb-3">
                      {regimeLabel && (
                        <Badge variant="secondary" className="text-[10px] h-5">
                          {regimeLabel}
                        </Badge>
                      )}

                      {/* Status do Extrato Bancário */}
                      {company.extratoStatus?.analisado ? (
                        <Badge variant="default" className="bg-emerald-600 text-[10px] h-5">
                          <Check className="h-3 w-3 mr-0.5" />
                          Analisado
                        </Badge>
                      ) : company.extratoStatus?.recebido ? (
                        <Badge variant="default" className="bg-blue-600 text-[10px] h-5">
                          <FileCheck className="h-3 w-3 mr-0.5" />
                          Recebido
                        </Badge>
                      ) : company.extratoStatus?.solicitado ? (
                        <Badge variant="outline" className="text-[10px] h-5">
                          <Clock className="h-3 w-3 mr-0.5" />
                          Solicitado
                        </Badge>
                      ) : (
                        <Badge variant="secondary" className="text-[10px] h-5">
                          Não solicitado
                        </Badge>
                      )}
                    </div>

                    {/* Métricas financeiras */}
                    <div className="space-y-1.5 pt-3 border-t border-border/30">
                      <div className="flex items-center justify-between text-xs">
                        <span className="flex items-center gap-1 text-emerald-500">
                          <TrendingUp className="h-3 w-3" />
                          Receitas
                        </span>
                        <span className="font-medium text-emerald-500">
                          {formatCurrency(company.totalReceitas)}
                        </span>
                      </div>
                      <div className="flex items-center justify-between text-xs">
                        <span className="flex items-center gap-1 text-rose-500">
                          <TrendingDown className="h-3 w-3" />
                          Despesas
                        </span>
                        <span className="font-medium text-rose-500">
                          {formatCurrency(company.totalDespesas)}
                        </span>
                      </div>
                      <div className="flex items-center justify-between text-xs pt-1.5 border-t border-border/30">
                        <span className="font-medium">Saldo</span>
                        <span
                          className={cn(
                            "font-bold",
                            company.saldo >= 0 ? "text-emerald-500" : "text-rose-500"
                          )}
                        >
                          {formatCurrency(company.saldo)}
                        </span>
                      </div>

                      {hasPendencias && (
                        <div className="flex items-center gap-1 text-amber-500 text-xs pt-1">
                          <AlertTriangle className="h-3 w-3" />
                          <span>{company.pendenciasCount} pendência{company.pendenciasCount !== 1 ? "s" : ""}</span>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </TabsContent>

        <TabsContent value="dashboard" className="mt-6">
          <div className="flex flex-col items-center justify-center py-12 text-center">
            <BarChart3 className="h-16 w-16 text-muted-foreground/30 mb-4" />
            <h2 className="text-xl font-semibold mb-2">Dashboard Consolidado</h2>
            <p className="text-muted-foreground max-w-md mb-6">
              Selecione uma empresa na aba "Empresas" para visualizar sua análise financeira detalhada,
              ou visualize um resumo consolidado abaixo.
            </p>
            
            {/* Resumo geral das empresas */}
            {filteredCompanies.length > 0 && (
              <div className="w-full max-w-4xl">
                <div className="grid gap-px sm:grid-cols-3 mb-8">
                  <div className="p-5 text-center">
                    <p className="text-xs font-medium text-muted-foreground uppercase tracking-wider">Total Receitas</p>
                    <p className="text-3xl font-bold mt-2 text-emerald-500">
                      {formatCurrency(filteredCompanies.reduce((sum, c) => sum + c.totalReceitas, 0))}
                    </p>
                    <p className="text-muted-foreground text-xs mt-1">{filteredCompanies.length} empresas</p>
                  </div>
                  <div className="p-5 text-center border-x border-border/30">
                    <p className="text-xs font-medium text-muted-foreground uppercase tracking-wider">Total Despesas</p>
                    <p className="text-3xl font-bold mt-2 text-rose-500">
                      {formatCurrency(filteredCompanies.reduce((sum, c) => sum + c.totalDespesas, 0))}
                    </p>
                    <p className="text-muted-foreground text-xs mt-1">{filteredCompanies.length} empresas</p>
                  </div>
                  <div className="p-5 text-center">
                    <p className="text-xs font-medium text-muted-foreground uppercase tracking-wider">Saldo Geral</p>
                    <p className="text-3xl font-bold mt-2 text-primary">
                      {formatCurrency(filteredCompanies.reduce((sum, c) => sum + c.saldo, 0))}
                    </p>
                    <p className="text-muted-foreground text-xs mt-1">{filteredCompanies.length} empresas</p>
                  </div>
                </div>

                {/* Top empresas por receita */}
                <div>
                  <h3 className="font-semibold mb-4 text-left">Top Empresas por Receita</h3>
                  <div className="space-y-3">
                    {[...filteredCompanies]
                      .sort((a, b) => b.totalReceitas - a.totalReceitas)
                      .slice(0, 5)
                      .map((company, index) => {
                        const maxReceita = Math.max(...filteredCompanies.map(c => c.totalReceitas));
                        const percentage = maxReceita > 0 ? (company.totalReceitas / maxReceita) * 100 : 0;
                        
                        return (
                          <div
                            key={company.id}
                            className="flex items-center gap-3 cursor-pointer hover:bg-muted/40 p-2 transition-colors"
                            onClick={() => setSelectedCompany(company)}
                          >
                            <span className="text-sm font-medium text-muted-foreground w-6">{index + 1}º</span>
                            <div className="flex-1 min-w-0">
                              <p className="font-medium truncate text-sm">
                                {company.nome_fantasia || company.razao_social}
                              </p>
                              <Progress value={percentage} className="h-1.5 mt-1" />
                            </div>
                            <span className="text-sm font-medium text-emerald-500">
                              {formatCurrency(company.totalReceitas)}
                            </span>
                          </div>
                        );
                      })}
                  </div>
                </div>
              </div>
            )}
          </div>
        </TabsContent>

        <TabsContent value="financeiro-dashboard" className="mt-6">
          <Card className="p-6">
            {filteredCompanies.length > 0 ? (
              <FinanceiroDashboardComplete
                companyId={filteredCompanies[0].id} // Apenas para passar um ID válido, mas os dados serão consolidados se o componente suportar múltiplos IDs ou se o usuário quiser ver de uma empresa específica.
                companyName="Consolidado de Empresas"
                competencia={competencia}
                roiSimulation={null}
              />
            ) : (
              <div className="text-center py-12">Nenhuma empresa encontrada para o dashboard.</div>
            )}
          </Card>
        </TabsContent>

        <TabsContent value="rotinas" className="mt-6">
          <AreaRoutinesOverview area="financeiro" />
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
  activeTab: string;
  darkMode: boolean;
  badge?: number;
}

const FinTabTrigger = ({ value, icon: Icon, label, activeTab, darkMode, badge }: FinTabTriggerProps) => {
  const isActive = activeTab === value;

  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <TabsTrigger
          value={value}
          className={cn(
            "relative flex items-center justify-center gap-2 rounded-none px-3 py-2.5 transition-all duration-200",
            "data-[state=active]:shadow-none data-[state=active]:bg-transparent",
            darkMode
              ? cn(
                  "text-slate-400 hover:text-white",
                  "data-[state=active]:text-white"
                )
              : cn(
                  "text-muted-foreground hover:text-foreground",
                  "data-[state=active]:text-foreground"
                )
          )}
        >
          <Icon className="h-4 w-4 shrink-0" />
          <span className="hidden lg:inline text-xs font-medium">{label}</span>
          {badge && (
            <span className="ml-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-destructive px-1 text-[10px] font-bold text-destructive-foreground">
              {badge}
            </span>
          )}
          {isActive && (
            <span className={cn(
              "absolute bottom-0 left-1/2 -translate-x-1/2 h-0.5 w-3/4 rounded-full",
              darkMode ? "bg-blue-400" : "bg-primary"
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

export default Financeiro;
