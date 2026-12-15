import { usePersistentFilter } from "@/hooks/usePersistentFilter";
import { isClienteAtivoNaCompetencia } from "@/lib/cliente-desde";
import { useState, useEffect } from "react";
import { useQuery } from "@tanstack/react-query";
import { useSearchParams } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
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
import { 
  Calculator, 
  Search, 
  Building2, 
  ChevronRight,
  Loader2,
  AlertTriangle,
} from "lucide-react";
import { format } from "date-fns";
import { ptBR } from "date-fns/locale";
import { SolicitacoesBadge } from "@/components/app/SolicitacoesAlert";
import { FiscalWorkflow } from "@/components/app/fiscal/FiscalWorkflow";
import FiscalPendencias from "@/pages/app/FiscalPendencias";
import { ReorderableTabsList } from "@/components/ui/reorderable-tabs-list";

interface Company {
  id: string;
  razao_social: string;
  nome_fantasia: string | null;
  cnpj: string;
  tipo_atividade: string | null;
  regime_tributario: string | null;
  inscricao_estadual: string | null;
  inscricao_municipal: string | null;
  possui_parcelamento_ativo: boolean;
  diretorio_raiz: string | null;
  diretorio_impostos: string | null;
  diretorio_obrigacoes: string | null;
  diretorio_notas_fiscais: string | null;
  diretorio_servicos_prestados: string | null;
  diretorio_entradas: string | null;
  diretorio_saidas: string | null;
  ultima_dief_protocolo: string | null;
  ultima_dief_competencia: string | null;
  configuracoes?: any;
}

interface ObligationStatus {
  codigo: string;
  nome: string;
  completed: boolean;
}

interface CompanyWithProgress extends Company {
  total: number;
  completed: number;
  progress: number;
  isAwaitingClientPayment: boolean;
  pendingPaymentCount: number;
  obligations: ObligationStatus[];
}

const Fiscal = () => {
  const { user, isAdmin } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const [searchTerm, setSearchTerm] = usePersistentFilter("Fiscal:searchTerm", "");
  const [selectedCompetence, setSelectedCompetence] = useState<string>("");
  const [selectedCompany, setSelectedCompany] = useState<Company | null>(null);
  const [pendingEmpresaId, setPendingEmpresaId] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState("empresas");
  const [regimeFilter, setRegimeFilter] = usePersistentFilter<string>("Fiscal:regimeFilter", "todos");

  // Count pendencias for badge
  const { data: pendenciasCount = 0 } = useQuery({
    queryKey: ["fiscal-pendencias-count"],
    queryFn: async () => {
      const { count, error } = await supabase
        .from("fiscal_pendencies")
        .select("*", { count: "exact", head: true })
        .neq("situacao", "pago");
      if (error) throw error;
      return count || 0;
    },
  });

  // Get empresa param from URL on mount
  useEffect(() => {
    const empresaParam = searchParams.get("empresa");
    if (empresaParam) {
      setPendingEmpresaId(empresaParam);
      // Clear URL param after capturing it
      setSearchParams({}, { replace: true });
    }
  }, []);

  // Fetch competences
  const { data: competences } = useQuery({
    queryKey: ["competences"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("competences")
        .select("*")
        .order("ano_mes", { ascending: false });
      if (error) throw error;
      return data;
    },
  });

  // Selecionar competência do mês atual automaticamente (não o mais recente)
  useEffect(() => {
    if (competences && competences.length > 0 && !selectedCompetence) {
      const currentMonth = format(new Date(), "yyyy-MM");
      const currentCompetence = competences.find(c => c.ano_mes === currentMonth);
      // Se existir competência do mês atual, usa ela; senão usa a mais recente
      setSelectedCompetence(currentCompetence?.id || competences[0].id);
    }
  }, [competences, selectedCompetence]);

  // Fetch workflow substages for progress calculation
  const { data: allSubstages } = useQuery({
    queryKey: ["fiscal-workflow-substages-list"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("fiscal_workflow_substages")
        .select("*")
        .eq("ativo", true);
      if (error) throw error;
      return data;
    },
  });

  // Fetch fiscal routine steps for filtering
  const { data: fiscalRoutineSteps } = useQuery({
    queryKey: ["fiscal-routine-steps"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("fiscal_routine_steps")
        .select("*")
        .eq("ativo", true);
      if (error) throw error;
      return data;
    },
  });

  // Fetch all company fiscal configs for the companies we need
  const { data: allFiscalConfigs } = useQuery({
    queryKey: ["all-company-fiscal-configs"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("company_fiscal_config")
        .select(`
          company_id,
          habilitada,
          step:fiscal_routine_steps(codigo)
        `);
      if (error) throw error;
      return data || [];
    },
  });

  // Fetch all company fiscal obligations for progress calculation
  const { data: allCompanyObligations } = useQuery({
    queryKey: ["all-company-fiscal-obligations"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("company_obligations")
        .select(`
          id,
          company_id,
          habilitada,
          obligation:obligation_catalog(
            id,
            codigo,
            nome,
            departamento
          )
        `)
        .eq("habilitada", true);
      
      if (error) throw error;
      // Filter only fiscal obligations
      return (data || []).filter(co => 
        (co.obligation as any)?.departamento === 'fiscal'
      );
    },
  });

  // Fetch all company taxes for progress calculation
  const { data: allCompanyTaxes } = useQuery({
    queryKey: ["all-company-taxes-progress"],
    queryFn: async () => {
      // Fetch taxes with habilitado = true (column is 'tax_id' not 'tax_catalog_id', and 'habilitado' not 'habilitada')
      const { data: taxesData, error: taxesError } = await supabase
        .from("company_taxes")
        .select("id, company_id, tax_id")
        .eq("habilitado", true);
      
      if (taxesError) throw taxesError;
      const taxes = (taxesData || []) as Array<{ id: string; company_id: string; tax_id: string }>;
      
      // Fetch tax catalog separately to avoid deep type inference
      const taxCatalogIds: string[] = [...new Set(taxes.map(t => t.tax_id).filter(Boolean))];
      if (taxCatalogIds.length === 0) return taxes.map(t => ({ ...t, tax_catalog: null as { id: string; codigo: string; tipo: string; is_declaracao: boolean } | null }));
      
      const { data: catalogData, error: catalogError } = await supabase
        .from("tax_catalog")
        .select("id, codigo, tipo, is_declaracao")
        .in("id", taxCatalogIds);
      
      if (catalogError) throw catalogError;
      const catalog = (catalogData || []) as Array<{ id: string; codigo: string; tipo: string; is_declaracao: boolean }>;
      
      const catalogMap = new Map(catalog.map(c => [c.id, c]));
      
      // Exclude payroll-related taxes (FGTS, INSS Patronal) — they belong to the DP module
      return taxes
        .map(t => ({
          ...t,
          tax_catalog: catalogMap.get(t.tax_id) || null
        }))
        .filter(t => t.tax_catalog?.tipo !== "folha");
    },
  });

  // Fetch tax documents for the selected competence
  const { data: taxDocumentsForCompetence, isLoading: isLoadingTaxDocs } = useQuery({
    queryKey: ["tax-documents-progress", selectedCompetence],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("company_tax_documents")
        .select("company_id, tax_id, guia_url, pago, sem_imposto")
        .eq("competence_id", selectedCompetence);

      if (error) throw error;
      return data || [];
    },
    enabled: !!selectedCompetence,
    staleTime: 30000,
  });

  // Fetch all company installments for progress calculation (active or overdue)
  const { data: allCompanyInstallments, isLoading: isLoadingInstallments } = useQuery({
    queryKey: ["all-company-installments-progress"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("company_installments")
        .select("id, company_id, status, parcelas_pagas, total_parcelas, data_inicio")
        .in("status", ["ativo", "em_atraso"]); // Include both active and overdue
      
      if (error) throw error;
      return data || [];
    },
    staleTime: 30000, // Cache for 30 seconds to avoid refetches
  });

  // Fetch installment documents for the selected competence.
  // A parcela/parcelamento só conta como "feito" no progresso quando existe guia/anexo.
  const { data: installmentDocumentsForCompetence, isLoading: isLoadingInstallmentDocs } = useQuery({
    queryKey: ["installment-documents-progress", selectedCompetence],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("installment_documents")
        .select("installment_id, arquivo_url, pago")
        .eq("competence_id", selectedCompetence);

      if (error) throw error;
      return data || [];
    },
    enabled: !!selectedCompetence,
    staleTime: 30000,
  });

  // Fetch companies where user is responsible for fiscal (or all if admin)
  const { data: companiesData, isLoading: isLoadingCompanies } = useQuery({
    queryKey: ["fiscal-companies", selectedCompetence, user?.id, isAdmin],
    queryFn: async () => {
      let companyIds: string[] = [];

      // If not admin, get only companies where user is responsible for fiscal
      if (!isAdmin && user?.id) {
        const { data: responsibles, error: respError } = await supabase
          .from("company_responsibles")
          .select("company_id")
          .eq("user_id", user.id)
          .eq("departamento", "fiscal");
        
        if (respError) throw respError;
        if (!responsibles?.length) return [];
        
        companyIds = responsibles.map(r => r.company_id);
      }

      // Fetch companies with necessary fields for workflow filtering
      // Excluir pessoas físicas e garantir que tenha CNPJ válido (não vazio)
      let companiesQuery = supabase
        .from("companies")
        .select("id, razao_social, nome_fantasia, cnpj, tipo_atividade, regime_tributario, inscricao_estadual, inscricao_municipal, possui_parcelamento_ativo, diretorio_raiz, diretorio_impostos, diretorio_obrigacoes, diretorio_notas_fiscais, diretorio_servicos_prestados, diretorio_entradas, diretorio_saidas, ultima_dief_protocolo, ultima_dief_competencia, configuracoes, cliente_desde")
        .eq("status", "ativo")
        .neq("tipo_pessoa", "fisica") // Excluir pessoas físicas
        .neq("cnpj", "") // Excluir registros sem CNPJ
        .not("cnpj", "is", null) // Excluir registros com CNPJ nulo
        .order("razao_social");
      
      if (!isAdmin && companyIds.length > 0) {
        companiesQuery = companiesQuery.in("id", companyIds);
      }

      const { data: companies, error: compError } = await companiesQuery;
      if (compError) throw compError;
      if (!companies?.length) return [];

      // Filter companies by fiscal module enabled
      const competenceAnoMes = competences?.find((c: any) => c.id === selectedCompetence)?.ano_mes;
      const filteredCompanies = companies.filter((company) => {
        const config = company.configuracoes as Record<string, boolean> | null;
        if (!isClienteAtivoNaCompetencia((company as any).cliente_desde, competenceAnoMes)) return false;
        // Default to true for backwards compatibility
        return config?.fiscal_habilitado !== false;
      });

      // Fetch executions for progress calculation (include obligation_id for obligations)
      const { data: executions, error: execError } = await supabase
        .from("fiscal_workflow_executions")
        .select("id, company_id, substage_id, obligation_id, status")
        .eq("competence_id", selectedCompetence);
      if (execError) throw execError;

      return filteredCompanies.map((company): CompanyWithProgress => {
        // Get fiscal step configs for this company
        const companyStepConfigs = allFiscalConfigs?.filter(cfg => cfg.company_id === company.id) || [];
        
        // Build a map of step code -> habilitada status
        // Steps are ONLY enabled if explicitly configured as habilitada = true
        // If company has NO configs at all, NO fiscal routine steps are enabled
        const enabledFiscalStepCodes: string[] = [];
        
        if (companyStepConfigs.length > 0) {
          companyStepConfigs.forEach(cfg => {
            const codigo = (cfg.step as any)?.codigo;
            if (codigo && cfg.habilitada === true) {
              enabledFiscalStepCodes.push(codigo);
            }
          });
        }
        
        // Calculate applicable substages for this company
        const applicableSubstages = allSubstages?.filter(sub => {
          // Check fiscal step requirement
          if (sub.requires_fiscal_step_code) {
            if (!enabledFiscalStepCodes.includes(sub.requires_fiscal_step_code)) {
              return false;
            }
          }
          
          if (sub.requer_inscricao_estadual && !company.inscricao_estadual) return false;
          if (sub.requer_inscricao_municipal && !company.inscricao_municipal) return false;
          if (sub.requer_parcelamento_ativo && !company.possui_parcelamento_ativo) return false;
          
          if (sub.tipo_atividade_requerido?.length > 0) {
            const tipo = company.tipo_atividade?.toLowerCase() || "mista";
            if (!sub.tipo_atividade_requerido.includes(tipo)) return false;
          }
          
          if (sub.regime_tributario_requerido?.length > 0) {
            const regime = company.regime_tributario?.toLowerCase() || "";
            if (!sub.regime_tributario_requerido.some((req: string) => regime.includes(req.toLowerCase()))) return false;
          }
          
          return true;
        }) || [];
        
        // Get fiscal obligations for this company
        const companyFiscalObligations = allCompanyObligations?.filter(
          co => co.company_id === company.id
        ) || [];
        
        // Get taxes for this company
        const companyTaxes = (allCompanyTaxes || []).filter(
          t => t.company_id === company.id
        );
        
        const companyExecs = executions?.filter(e => e.company_id === company.id) || [];
        
        // Count completed substages
        const completedSubstagesCount = companyExecs.filter(e => 
          e.status === "concluido" && 
          applicableSubstages.some(sub => sub.id === e.substage_id)
        ).length;
        
        // Build obligation status list with completion info
        const obligations: ObligationStatus[] = companyFiscalObligations.map(ob => {
          const obligationId = (ob.obligation as any)?.id;
          const exec = companyExecs.find(e => (e as any).obligation_id === obligationId);
          return {
            codigo: (ob.obligation as any)?.codigo || "",
            nome: (ob.obligation as any)?.nome || (ob.obligation as any)?.codigo || "",
            completed: exec?.status === "concluido",
          };
        });
        
        const completedObligationsCount = obligations.filter(o => o.completed).length;
        
        // Calculate tax points (2-point system: 1 for guide, 1 for payment; declarations = 1 point)
        const companyTaxDocs = (taxDocumentsForCompetence || []).filter(
          (d: any) => d.company_id === company.id
        );
        
        let taxPoints = 0;
        let taxMaxPoints = 0;
        let taxGuiaPoints = 0; // Pontos de guia anexada (trabalho fiscal feito)
        let taxPaymentPending = 0; // Quantos itens de imposto têm guia mas falta pagamento
        companyTaxes.forEach(tax => {
          const isDeclaracao = tax.tax_catalog?.is_declaracao === true;
          const doc = companyTaxDocs.find((d: any) => d.tax_id === tax.tax_id);
          
          if (isDeclaracao) {
            // Declarações valem 1 ponto (só anexar)
            taxMaxPoints += 1;
            if (doc?.guia_url) {
              taxPoints += 1;
              taxGuiaPoints += 1;
            }
          } else {
            // Impostos normais valem 2 pontos
            taxMaxPoints += 2;
            
            // Se não tem imposto, considera 100% (2 pontos)
            if (doc?.sem_imposto) {
              taxPoints += 2;
              taxGuiaPoints += 1; // Trabalho fiscal feito
            } else if (doc?.pago) {
              // Se está pago, considera completo (2 pontos) independente da guia
              taxPoints += 2;
              taxGuiaPoints += 1; // Trabalho fiscal feito (pagamento confirma conclusão)
            } else if (doc?.guia_url) {
              // Guia anexada mas não pago = 1 ponto + aguardando pagamento
              taxPoints += 1;
              taxGuiaPoints += 1;
              taxPaymentPending += 1; // Guia anexada, falta pagamento
            }
            // Se não tem doc ou doc sem guia e sem pagamento = 0 pontos
          }
        });
        
        // Count installments for this company
        const companyActiveInstallments = (allCompanyInstallments || []).filter(
          (inst: any) => inst.company_id === company.id
        );

        // Only count installments that are applicable to the selected competence
        // (same rule as the Parcelamentos stage: data_inicio defines parcela 1).
        const selectedAnoMes = competences?.find(c => c.id === selectedCompetence)?.ano_mes;
        const isInstallmentApplicableToCompetence = (inst: any) => {
          if (!selectedAnoMes || !inst?.data_inicio || !inst?.total_parcelas) return false;
          const [cy, cm] = selectedAnoMes.split("-").map(Number);
          const [sy, sm] = String(inst.data_inicio).split("-").slice(0, 2).map(Number);
          if (!cy || !cm || !sy || !sm) return false;
          const monthsDiff = (cy - sy) * 12 + ((cm - 1) - (sm - 1));
          const parcelaNum = monthsDiff + 1;
          return parcelaNum >= 1 && parcelaNum <= inst.total_parcelas;
        };

        const companyApplicableInstallments = companyActiveInstallments.filter(isInstallmentApplicableToCompetence);

        // Parcelamentos valem 2 pontos cada: 1 ponto (50%) por anexar guia, 1 ponto (50%) por pagar.
        // Agora verifica o documento do parcelamento para a competência
        const getInstallmentDoc = (instId: string) => {
          return (installmentDocumentsForCompetence || []).find((d: any) => d.installment_id === instId);
        };
        
        // Calcular pontos: cada parcelamento = 2 pontos máximos
        let installmentPoints = 0;
        let installmentGuiaPoints = 0; // Pontos de guia anexada (trabalho fiscal feito)
        let installmentPaymentPending = 0; // Quantos parcelamentos têm guia mas falta pagamento
        companyApplicableInstallments.forEach((inst: any) => {
          const doc = getInstallmentDoc(inst.id);
          if (doc?.arquivo_url) {
            installmentPoints += 1;
            installmentGuiaPoints += 1;
            if (!doc?.pago) installmentPaymentPending += 1; // Guia anexada, falta pagamento
          }
          if (doc?.pago) installmentPoints += 1;
        });
        
        // Total: substages + obligations + (taxes points) + (installments * 2 pontos cada)
        const installmentMaxPoints = companyApplicableInstallments.length * 2;
        const total = applicableSubstages.length + companyFiscalObligations.length + taxMaxPoints + installmentMaxPoints;
        const completed = completedSubstagesCount + completedObligationsCount + taxPoints + installmentPoints;
        
        // Determinar se está aguardando apenas pagamento do cliente:
        // - Todas substages concluídas
        // - Todas obrigações concluídas
        // - Todos impostos que precisam de guia têm guia anexada (taxGuiaPoints == número de impostos aplicáveis)
        // - Todos parcelamentos que precisam de guia têm guia anexada
        // - MAS existe pelo menos um pagamento pendente
        const allSubstagesCompleted = completedSubstagesCount === applicableSubstages.length;
        const allObligationsCompleted = completedObligationsCount === companyFiscalObligations.length;
        
        // Para impostos: todos os trabalhos fiscais estão feitos se todos os pontos de "guia/anexo" foram obtidos
        const allTaxWorkDone = companyTaxes.length === 0 || taxGuiaPoints === companyTaxes.length;
        
        // Para parcelamentos: todos os trabalhos fiscais estão feitos se todos anexos foram feitos
        const allInstallmentWorkDone = companyApplicableInstallments.length === 0 || installmentGuiaPoints === companyApplicableInstallments.length;
        
        // Se todo o trabalho fiscal está feito, mas ainda falta pagamento de algum item
        const pendingPaymentCount = taxPaymentPending + installmentPaymentPending;
        // Show "awaiting payment" whenever there's at least one item with guia attached but not yet paid
        const isAwaitingClientPayment = pendingPaymentCount > 0;
        const progress = total > 0 ? Math.round((completed / total) * 100) : 0;

        return {
          ...company,
          total,
          completed,
          progress,
          isAwaitingClientPayment,
          pendingPaymentCount,
          obligations,
        };
      });
    },
    enabled: !!selectedCompetence && !!user?.id && !!allSubstages && !!allFiscalConfigs && !!fiscalRoutineSteps && !!allCompanyObligations && !!allCompanyTaxes && !isLoadingInstallments && !isLoadingInstallmentDocs && !isLoadingTaxDocs,
  });

  const formatCompetence = (anoMes: string) => {
    const [ano, mes] = anoMes.split("-");
    const date = new Date(parseInt(ano), parseInt(mes) - 1, 1);
    return format(date, "MMMM 'de' yyyy", { locale: ptBR });
  };

  const getRegimeLabel = (regime: string | null) => {
    if (!regime) return "Não definido";
    const lower = regime.toLowerCase();
    if (lower.includes("simples")) return "Simples";
    if (lower.includes("presumido")) return "Presumido";
    if (lower.includes("real")) return "Real";
    if (lower.includes("mei")) return "MEI";
    return regime;
  };

  const filteredCompanies = companiesData?.filter(company => {
    // Search filter
    if (searchTerm) {
      const search = searchTerm.toLowerCase();
      const matchesSearch = 
        company.razao_social?.toLowerCase().includes(search) ||
        company.nome_fantasia?.toLowerCase().includes(search) ||
        company.cnpj?.includes(search);
      if (!matchesSearch) return false;
    }
    
    // Regime filter
    if (regimeFilter !== "todos") {
      const regime = company.regime_tributario?.toLowerCase() || "";
      if (regimeFilter === "simples" && !regime.includes("simples")) return false;
      if (regimeFilter === "presumido" && !regime.includes("presumido")) return false;
      if (regimeFilter === "real" && !regime.includes("real")) return false;
      if (regimeFilter === "mei" && !regime.includes("mei")) return false;
    }
    
    return true;
  }).sort((a, b) => b.progress - a.progress);

  const selectedCompetenceData = competences?.find(c => c.id === selectedCompetence);

  // Auto-select company from URL param once companies are loaded
  useEffect(() => {
    if (pendingEmpresaId && companiesData && companiesData.length > 0) {
      const companyToSelect = companiesData.find(c => c.id === pendingEmpresaId);
      if (companyToSelect) {
        setSelectedCompany(companyToSelect);
      }
      setPendingEmpresaId(null);
    }
  }, [pendingEmpresaId, companiesData]);

  // Company workflow view
  if (selectedCompany && selectedCompetenceData) {
    return (
      <FiscalWorkflow
        company={selectedCompany}
        competenceId={selectedCompetence}
        competenceAnoMes={selectedCompetenceData.ano_mes}
        onBack={() => setSelectedCompany(null)}
      />
    );
  }

  // Companies list view
  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div className="flex items-center gap-3">
          <Calculator className="h-8 w-8 text-accent" />
          <div>
            <h1 className="font-display text-2xl font-bold text-foreground">Fiscal</h1>
            <p className="text-muted-foreground">Fluxo fiscal guiado por etapas</p>
          </div>
        </div>
        {activeTab === "empresas" && (
          <Select value={selectedCompetence} onValueChange={setSelectedCompetence}>
            <SelectTrigger className="w-[200px]">
              <SelectValue placeholder="Selecione a competência" />
            </SelectTrigger>
            <SelectContent>
              {competences?.map((c) => (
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
        <ReorderableTabsList groupKey="Fiscal">
          <TabsTrigger value="empresas" className="gap-2">
            <Building2 className="h-4 w-4" />
            Empresas
          </TabsTrigger>
          <TabsTrigger value="pendencias" className="gap-2">
            <AlertTriangle className="h-4 w-4" />
            Pendências
            {pendenciasCount > 0 && (
              <Badge variant="destructive" className="ml-1 h-5 min-w-5 px-1.5 text-xs">
                {pendenciasCount > 99 ? "99+" : pendenciasCount}
              </Badge>
            )}
          </TabsTrigger>
          <TabsTrigger value="rotinas" className="gap-2">Rotinas</TabsTrigger>

        </ReorderableTabsList>

        <TabsContent value="empresas" className="mt-6 space-y-6">
          {/* Search and Filters */}
          <Card>
            <CardContent className="py-4">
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
            </CardContent>
          </Card>

          {/* Companies Grid */}
          {isLoadingCompanies ? (
            <div className="flex items-center justify-center py-12">
              <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
            </div>
          ) : (
            <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
              {filteredCompanies?.map((company) => {
                const hasDirectoryConfigured = company.diretorio_raiz || company.diretorio_impostos || company.diretorio_obrigacoes;
                
                return (
                <Card 
                  key={company.id} 
                  className={`cursor-pointer hover:border-primary/50 transition-colors ${
                    !hasDirectoryConfigured ? "border-warning bg-warning/5" : ""
                  }`}
                  onClick={() => setSelectedCompany(company)}
                >
                  <CardContent className="p-4 space-y-3">
                    {/* Header: Name + CNPJ */}
                    <div className="flex items-start justify-between">
                      <div className="flex items-center gap-3">
                        <div className={`w-10 h-10 rounded-full flex items-center justify-center shrink-0 ${
                          company.progress === 100 
                            ? "bg-green-600 text-white" 
                            : "bg-primary/10"
                        }`}>
                          <Building2 className={`h-5 w-5 ${
                            company.progress === 100 ? "text-white" : "text-primary"
                          }`} />
                        </div>
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <h3 className="font-medium line-clamp-1">
                              {company.razao_social}
                            </h3>
                            <SolicitacoesBadge companyId={company.id} />
                          </div>
                          <p className="text-xs text-muted-foreground">{company.cnpj}</p>
                        </div>
                      </div>
                      <ChevronRight className="h-5 w-5 text-muted-foreground shrink-0" />
                    </div>
                    
                    {/* Progress section */}
                    <div>
                      <div className="flex items-center justify-between text-sm mb-1">
                        <span className="text-muted-foreground">Progresso</span>
                        <span className="font-medium">{company.progress}%</span>
                      </div>
                      <Progress 
                        value={company.progress} 
                        className={`h-2 ${company.progress === 100 ? "[&>div]:bg-green-600" : ""}`} 
                      />
                      <div className="flex items-center justify-between text-xs text-muted-foreground mt-1">
                        <span>{company.completed} de {company.total} etapas</span>
                        {company.progress === 100 ? (
                          <Badge variant="default" className="bg-green-600 text-xs">
                            Concluído
                          </Badge>
                        ) : (
                          <div className="flex items-center gap-1 flex-wrap justify-end">
                            {company.isAwaitingClientPayment && (
                              <Badge variant="outline" className="text-xs bg-amber-500/10 border-amber-500/30 text-amber-700 dark:text-amber-400">
                                {company.pendingPaymentCount} aguardando pgto
                              </Badge>
                            )}
                            {company.total - company.completed > 0 && !company.isAwaitingClientPayment && (
                              <Badge variant="secondary" className="text-xs">
                                {company.total - company.completed} pendentes
                              </Badge>
                            )}
                            {company.total - company.completed > 0 && company.isAwaitingClientPayment && (
                              <Badge variant="secondary" className="text-xs">
                                +{company.total - company.completed - company.pendingPaymentCount} pendentes
                              </Badge>
                            )}
                          </div>
                        )}
                      </div>
                    </div>

                    {/* Tags: regime + atividade + inscrições */}
                    <div className="flex flex-wrap gap-1">
                      <Badge 
                        variant="outline" 
                        className={`text-[10px] py-0 font-medium ${
                          company.regime_tributario?.toLowerCase().includes("simples") 
                            ? "bg-emerald-500/10 border-emerald-500/30 text-emerald-700 dark:text-emerald-400" 
                            : company.regime_tributario?.toLowerCase().includes("presumido")
                            ? "bg-amber-500/10 border-amber-500/30 text-amber-700 dark:text-amber-400"
                            : company.regime_tributario?.toLowerCase().includes("real")
                            ? "bg-red-500/10 border-red-500/30 text-red-700 dark:text-red-400"
                            : company.regime_tributario?.toLowerCase().includes("mei")
                            ? "bg-sky-500/10 border-sky-500/30 text-sky-700 dark:text-sky-400"
                            : ""
                        }`}
                      >
                        {getRegimeLabel(company.regime_tributario)}
                      </Badge>
                      <Badge variant="outline" className="text-[10px] py-0">
                        {company.tipo_atividade || "Mista"}
                      </Badge>
                      {company.inscricao_estadual && (
                        <Badge variant="outline" className="text-[10px] py-0 bg-blue-500/10 border-blue-500/30">
                          IE
                        </Badge>
                      )}
                      {company.inscricao_municipal && (
                        <Badge variant="outline" className="text-[10px] py-0 bg-purple-500/10 border-purple-500/30">
                          IM
                        </Badge>
                      )}
                    </div>

                    {/* Completed obligations */}
                    {company.obligations.filter(ob => ob.completed).length > 0 && (
                      <div className="border-t border-border pt-2">
                        <p className="text-[10px] text-muted-foreground uppercase tracking-wide mb-1">Obrigações concluídas</p>
                        <div className="flex flex-wrap gap-1">
                          {company.obligations.filter(ob => ob.completed).map((ob) => (
                            <Badge
                              key={ob.codigo}
                              variant="outline"
                              className="text-[10px] py-0 font-medium bg-green-500/10 border-green-500/30 text-green-700 dark:text-green-400"
                            >
                              ✓ {ob.nome}
                            </Badge>
                          ))}
                        </div>
                      </div>
                    )}
                  </CardContent>
                </Card>
                );
              })}
              
              {filteredCompanies?.length === 0 && (
                <div className="col-span-full text-center py-12 text-muted-foreground">
                  Nenhuma empresa encontrada.
                </div>
              )}
            </div>
          )}
        </TabsContent>

        <TabsContent value="pendencias" className="mt-6">
          <FiscalPendencias embedded />
        </TabsContent>

        <TabsContent value="rotinas" className="mt-6">
          <AreaRoutinesOverview area="fiscal" />
        </TabsContent>
      </Tabs>
    </div>
  );
};

export default Fiscal;
