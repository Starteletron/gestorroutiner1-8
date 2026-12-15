import { usePersistentFilter } from "@/hooks/usePersistentFilter";
import { isClienteAtivoNaCompetencia } from "@/lib/cliente-desde";
import { useState, useEffect } from "react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { useNavigate } from "react-router-dom";
import {
  BookOpen,
  FileSpreadsheet,
  ClipboardList,
  Search,
  Building2,
  Loader2,
  FileSignature,
  Calculator,
  Bell,
  AlertTriangle,
  ChevronRight,
  MessageSquare,
} from "lucide-react";
import ServiceProposalGenerator from "@/components/app/propostas/ServiceProposalGenerator";

import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { AreaRoutinesOverview } from "@/components/routines/AreaRoutinesOverview";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { format } from "date-fns";
import { ptBR } from "date-fns/locale";
import DepartmentTasks from "./DepartmentTasks";
import FinanceiroExtratoWorkflow from "@/components/app/financeiro/FinanceiroExtratoWorkflow";
import CategoriasTab from "@/components/app/financeiro/CategoriasTab";
import ClienteRescisao from "@/pages/cliente/ClienteRescisao";
import PlanoContasTab from "@/components/app/contabil/PlanoContasTab";

import { useExtratoWorkspace } from "@/contexts/ExtratoWorkspaceContext";
import { ReorderableTabsList } from "@/components/ui/reorderable-tabs-list";
import { useCompetenceSelector } from "@/hooks/useCompetenceSelector";
import { CompetenceNavigator } from "@/components/app/CompetenceNavigator";


interface Company {
  id: string;
  razao_social: string;
  nome_fantasia: string | null;
  cnpj: string;
  regime_tributario: string | null;
  configuracoes: Record<string, boolean> | null;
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

const getRegimeLabel = (regime: string | null) => {
  if (!regime) return null;
  const lower = regime.toLowerCase();
  if (lower.includes("simples")) return "SN";
  if (lower.includes("presumido")) return "LP";
  if (lower.includes("real")) return "LR";
  if (lower.includes("mei")) return "MEI";
  return regime.substring(0, 2).toUpperCase();
};

const getRegimeColor = (regime: string | null) => {
  if (!regime) return "bg-muted text-muted-foreground";
  const lower = regime.toLowerCase();
  if (lower.includes("simples")) return "bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-400";
  if (lower.includes("presumido")) return "bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-400";
  if (lower.includes("real")) return "bg-purple-100 text-purple-700 dark:bg-purple-900/30 dark:text-purple-400";
  if (lower.includes("mei")) return "bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-400";
  return "bg-muted text-muted-foreground";
};

// Available contábil routines
const CONTABIL_ROUTINES = [
  {
    key: "extrato",
    label: "Análise de Extrato",
    description: "Importar e categorizar extratos bancários",
    icon: FileSpreadsheet,
  },
  {
    key: "categorias",
    label: "Categorias",
    description: "Gerenciar categorias e regras de categorização",
    icon: ClipboardList,
  },
  {
    key: "rescisao",
    label: "Cálculo de Rescisão",
    description: "Cálculo de rescisão trabalhista CLT 2024",
    icon: Calculator,
  },
  {
    key: "plano_contas",
    label: "Plano de Contas",
    description: "Configurar contas contábeis, vínculos e imobilizado",
    icon: BookOpen,
  },
] as const;

type RoutineKey = (typeof CONTABIL_ROUTINES)[number]["key"];

const Contabil = () => {
  const { user, isAdmin } = useAuth();
  const navigate = useNavigate();
  const { openWorkspace } = useExtratoWorkspace();
  const [mainTab, setMainTab] = useState("empresas");
  const [selectedCompany, setSelectedCompany] = useState<Company | null>(null);
  const [selectedRoutine, setSelectedRoutine] = useState<RoutineKey | null>(null);
  const [searchTerm, setSearchTerm] = usePersistentFilter("Contabil:searchTerm", "");
  const {
    competences,
    selectedId: selectedCompetenceId,
    setSelectedId: setSelectedCompetenceId,
    selectedCompetence,
    goPrev: goPrevCompetence,
    goNext: goNextCompetence,
    isChanging: isChangingCompetence,
  } = useCompetenceSelector("Contabil:competence");

  // Pending solicitations alert for accounting sector
  const { data: pendingSolicitacoesCount = 0 } = useQuery({
    queryKey: ["contabil-pending-solicitacoes-count"],
    queryFn: async () => {
      const { count, error } = await supabase
        .from("client_requests")
        .select("*", { count: "exact", head: true })
        .in("status", ["aberta", "aberto", "em_andamento"]);

      if (error) throw error;
      return count || 0;
    },
  });

  const competencia = selectedCompetence?.ano_mes || format(new Date(), "yyyy-MM");

  // Fetch companies (filtered by responsibility if not admin)
  const { data: companies = [], isLoading: loadingCompanies } = useQuery({
    queryKey: ["companies-contabil", user?.id, isAdmin],
    queryFn: async () => {
      let companyIds: string[] = [];

      if (!isAdmin && user?.id) {
        const { data: responsibles, error: respError } = await supabase
          .from("company_responsibles")
          .select("company_id")
          .eq("user_id", user.id);
        if (respError) throw respError;
        if (!responsibles?.length) return [];
        companyIds = [...new Set(responsibles.map((r) => r.company_id))];
      }

      let query = supabase
        .from("companies")
        .select("id, razao_social, nome_fantasia, cnpj, regime_tributario, configuracoes, cliente_desde")
        .eq("status", "ativo")
        .order("razao_social");

      if (!isAdmin && companyIds.length > 0) {
        query = query.in("id", companyIds);
      } else if (!isAdmin && companyIds.length === 0) {
        return [];
      }

      const { data, error } = await query;
      if (error) throw error;

      // Filtrar apenas empresas com módulo contábil habilitado
      return (data as Company[]).filter(company => {
        const config = company.configuracoes;
        return (config as any)?.contabil_habilitado !== false;
      });
    },
    enabled: !!user?.id,
  });

  const filteredCompanies = companies.filter((c) => {
    if (!isClienteAtivoNaCompetencia((c as any).cliente_desde, competencia)) return false;
    if (!searchTerm) return true;
    const s = searchTerm.toLowerCase();
    return (
      c.razao_social?.toLowerCase().includes(s) ||
      c.nome_fantasia?.toLowerCase().includes(s) ||
      c.cnpj?.includes(s)
    );
  });

  const handleOpenExtratoWorkspace = () => {
    if (selectedCompany) {
      openWorkspace({
        companyId: selectedCompany.id,
        companyName: selectedCompany.nome_fantasia || selectedCompany.razao_social || "",
        competencia,
        competences,
        selectedCompetenceId,
      });
    }
  };

  // Handle back navigation
  const handleBack = () => {
    if (selectedRoutine) {
      setSelectedRoutine(null);
    } else {
      setSelectedCompany(null);
    }
  };

  // Plano de contas (não depende de competência)
  if (selectedCompany && selectedRoutine === "plano_contas") {
    return (
      <div className="space-y-4">
        <div className="flex items-center gap-3">
          <Button variant="ghost" size="sm" onClick={handleBack}>
            ← Voltar
          </Button>
          <div>
            <h1 className="text-xl font-bold">
              {selectedCompany.nome_fantasia || selectedCompany.razao_social}
            </h1>
            <p className="text-sm text-muted-foreground">Plano de Contas</p>
          </div>
        </div>
        <PlanoContasTab
          companyId={selectedCompany.id}
          companyName={selectedCompany.nome_fantasia || selectedCompany.razao_social || ""}
        />
      </div>
    );
  }

  // Render routine content for selected company
  if (selectedCompany && selectedRoutine && selectedCompetence) {
    return (
      <div className="space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <Button variant="ghost" size="sm" onClick={handleBack}>
              ← Voltar
            </Button>
            <div>
              <h1 className="text-xl font-bold">
                {selectedCompany.nome_fantasia || selectedCompany.razao_social}
              </h1>
              <p className="text-sm text-muted-foreground">
                {CONTABIL_ROUTINES.find((r) => r.key === selectedRoutine)?.label}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            {selectedRoutine === "extrato" && (
              <Button
                variant="outline"
                onClick={handleOpenExtratoWorkspace}
                className="gap-2"
              >
                <FileSpreadsheet className="h-4 w-4" />
                Analisar Extrato
              </Button>
            )}
            <CompetenceNavigator
              competences={competences}
              selectedId={selectedCompetenceId}
              onSelect={setSelectedCompetenceId}
              onPrev={goPrevCompetence}
              onNext={goNextCompetence}
              isChanging={isChangingCompetence}
            />
          </div>
        </div>

        {selectedRoutine === "extrato" && (
          <div className="space-y-4">
            <FinanceiroExtratoWorkflow
              companyId={selectedCompany.id}
              companyName={selectedCompany.nome_fantasia || selectedCompany.razao_social || ""}
              competencia={competencia}
              onOpenAnalyzer={handleOpenExtratoWorkspace}
            />
          </div>
        )}

        {selectedRoutine === "categorias" && (
          <CategoriasTab />
        )}

        {selectedRoutine === "rescisao" && (
          <div className="bg-card p-6 rounded-lg border border-border shadow-sm">
            <ClienteRescisao />
          </div>
        )}
      </div>
    );
  }

  // Render routine selection for selected company
  if (selectedCompany) {
    return (
      <div className="space-y-6">
        <div className="flex items-center gap-3">
          <Button variant="ghost" size="sm" onClick={() => setSelectedCompany(null)}>
            ← Voltar
          </Button>
          <div>
            <h1 className="text-xl font-bold">
              {selectedCompany.nome_fantasia || selectedCompany.razao_social}
            </h1>
            <p className="text-sm text-muted-foreground">
              {selectedCompany.cnpj}
              {getRegimeLabel(selectedCompany.regime_tributario) && (
                <> · {selectedCompany.regime_tributario}</>
              )}
            </p>
          </div>
        </div>

        <div>
          <h2 className="text-lg font-semibold mb-4">Rotinas Contábeis</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {CONTABIL_ROUTINES.map((routine) => {
              const Icon = routine.icon;
              return (
                <Card
                  key={routine.key}
                  className="cursor-pointer hover:border-primary/50 hover:shadow-md transition-all"
                  onClick={() => setSelectedRoutine(routine.key)}
                >
                  <CardContent className="p-5 flex items-start gap-4">
                    <div className="p-2.5 rounded-lg bg-primary/10">
                      <Icon className="h-5 w-5 text-primary" />
                    </div>
                    <div>
                      <h3 className="font-medium">{routine.label}</h3>
                      <p className="text-sm text-muted-foreground mt-0.5">
                        {routine.description}
                      </p>
                    </div>
                  </CardContent>
                </Card>
              );
            })}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center gap-3">
        <BookOpen className="h-8 w-8 text-accent" />
        <div>
          <h1 className="text-2xl font-bold">Contábil</h1>
          <p className="text-sm text-muted-foreground">Gestão contábil e rotinas por empresa</p>
        </div>
      </div>

      {/* Prominent pending solicitations alert for accounting sector */}
      {pendingSolicitacoesCount > 0 && (
        <div className="relative overflow-hidden rounded-xl border-2 border-destructive bg-destructive/10 p-4 shadow-lg animate-in fade-in slide-in-from-top-2">
          <div className="absolute -right-6 -top-6 h-24 w-24 rounded-full bg-destructive/20 animate-pulse" />
          <div className="relative flex flex-col sm:flex-row sm:items-center gap-3">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-destructive text-destructive-foreground animate-bounce">
              <Bell className="h-6 w-6" />
            </div>
            <div className="flex-1">
              <h2 className="text-lg font-bold text-destructive flex items-center gap-2">
                <AlertTriangle className="h-5 w-5" />
                {pendingSolicitacoesCount} solicitação{pendingSolicitacoesCount > 1 ? "ões" : ""} pendente{pendingSolicitacoesCount > 1 ? "s" : ""} no setor
              </h2>
              <p className="text-sm text-destructive/80 mt-0.5">
                Há solicitações de clientes aguardando atenção da contabilidade. Acesse as conversas para responder.
              </p>
            </div>
            <Button
              variant="destructive"
              size="sm"
              onClick={() => navigate("/app/conversas")}
              className="shrink-0 gap-1"
            >
              <MessageSquare className="h-4 w-4" />
              Ver solicitações
              <ChevronRight className="h-4 w-4" />
            </Button>
          </div>
        </div>
      )}

      {/* Main tabs */}
      <Tabs value={mainTab} onValueChange={setMainTab}>
        <ReorderableTabsList groupKey="Contabil">
          <TabsTrigger value="empresas" className="gap-1.5">
            <Building2 className="h-4 w-4" />
            Empresas
          </TabsTrigger>
          <TabsTrigger value="tarefas" className="gap-1.5">
            <ClipboardList className="h-4 w-4" />
            Tarefas
          </TabsTrigger>
          <TabsTrigger value="rotinas" className="gap-1.5">Rotinas</TabsTrigger>
          <TabsTrigger value="propostas" className="gap-1.5">
            <FileSignature className="h-4 w-4" />
            Propostas
          </TabsTrigger>
        </ReorderableTabsList>


        <TabsContent value="empresas">
          <div className="space-y-4">
            <div className="flex items-center gap-3">
              <div className="relative flex-1 max-w-sm">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                <Input
                  placeholder="Buscar empresa..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  className="pl-9"
                />
              </div>
              <CompetenceNavigator
              competences={competences}
              selectedId={selectedCompetenceId}
              onSelect={setSelectedCompetenceId}
              onPrev={goPrevCompetence}
              onNext={goNextCompetence}
              isChanging={isChangingCompetence}
            />
            </div>

            {loadingCompanies ? (
              <div className="flex items-center justify-center py-12">
                <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
              </div>
            ) : filteredCompanies.length === 0 ? (
              <div className="text-center py-12 text-muted-foreground">
                Nenhuma empresa encontrada
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                {filteredCompanies.map((company) => (
                  <Card
                    key={company.id}
                    className="cursor-pointer hover:border-primary/50 hover:shadow-md transition-all"
                    onClick={() => { setSelectedCompany(company); setSelectedRoutine(null); }}
                  >
                    <CardContent className="p-5">
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex items-start gap-3 min-w-0">
                          <div className="p-2 rounded-lg bg-accent/10 shrink-0">
                            <Building2 className="h-5 w-5 text-accent" />
                          </div>
                          <div className="min-w-0">
                            <p className="font-semibold truncate">
                              {company.nome_fantasia || company.razao_social}
                            </p>
                            <p className="text-xs text-muted-foreground mt-0.5">
                              {company.cnpj}
                            </p>
                          </div>
                        </div>
                        {getRegimeLabel(company.regime_tributario) && (
                          <Badge
                            variant="secondary"
                            className={`text-xs shrink-0 ${getRegimeColor(company.regime_tributario)}`}
                          >
                            {getRegimeLabel(company.regime_tributario)}
                          </Badge>
                        )}
                      </div>
                    </CardContent>
                  </Card>
                ))}
              </div>
            )}
          </div>
        </TabsContent>

        <TabsContent value="tarefas">
          <DepartmentTasks
            department="contabil"
            title="Contábil"
            icon={<BookOpen className="h-8 w-8 text-accent" />}
          />
        </TabsContent>

        <TabsContent value="rotinas">
          <AreaRoutinesOverview area="contabil" />
        </TabsContent>

        <TabsContent value="propostas">
          <ServiceProposalGenerator />
        </TabsContent>

      </Tabs>
    </div>
  );
};

export default Contabil;
