import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { Badge } from "@/components/ui/badge";
import { SimuladorImpostos } from "./simulador/SimuladorImpostos";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { RoutinesPanel } from "@/components/routines/RoutinesPanel";
import { Loader2, ArrowLeft, CheckCircle, ClipboardList, AlertTriangle, Calculator } from "lucide-react";
import { format } from "date-fns";
import { ptBR } from "date-fns/locale";
import { toast } from "sonner";
import { FiscalWorkflowStage } from "./FiscalWorkflowStage";
import { SolicitacoesAlert } from "@/components/app/SolicitacoesAlert";
import { FiscalObligationsStage } from "./FiscalObligationsStage";
import { FiscalCompanyHeader } from "./FiscalCompanyHeader";
import { FiscalInstallmentsStage } from "./FiscalInstallmentsStage";
import { FiscalTaxesStage } from "./FiscalTaxesStage";
import { MeiAnnualDeclarationStage } from "./MeiAnnualDeclarationStage";
import { FiscalPendenciesStage } from "./FiscalPendenciesStage";
import { StoreOrdersList } from "./StoreOrdersList";
import { UnsolicitedInvoicesTab } from "./UnsolicitedInvoicesTab";
import { FileText, MessageSquareWarning } from "lucide-react";
import { FiscalInvoiceHistory } from "./FiscalInvoiceHistory";
import { FiscalClientNoticesTab, useOpenClientNotices } from "./FiscalClientNoticesTab";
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
  diretorio_raiz?: string | null;
  diretorio_fiscal?: string | null;
  diretorio_impostos?: string | null;
  diretorio_obrigacoes?: string | null;
  diretorio_notas_fiscais?: string | null;
  diretorio_servicos_prestados?: string | null;
  diretorio_entradas?: string | null;
  diretorio_saidas?: string | null;
  diretorio_parcelamentos?: string | null;
  ultima_dief_protocolo?: string | null;
  ultima_dief_competencia?: string | null;
  configuracoes?: any;
}

interface FiscalWorkflowProps {
  company: Company;
  competenceId: string;
  competenceAnoMes: string;
  onBack: () => void;
}

interface WorkflowStage {
  id: string;
  codigo: string;
  nome: string;
  descricao: string | null;
  ordem: number;
  icone: string | null;
}

interface WorkflowSubstage {
  id: string;
  stage_id: string;
  codigo: string;
  nome: string;
  descricao: string | null;
  ordem: number;
  requer_inscricao_estadual: boolean;
  requer_inscricao_municipal: boolean;
  requer_parcelamento_ativo: boolean;
  tipo_atividade_requerido: string[] | null;
  regime_tributario_requerido: string[] | null;
  requires_obligation_code: string | null;
  requires_fiscal_step_code: string | null;
}

interface WorkflowExecution {
  id: string;
  substage_id: string;
  obligation_id?: string | null;
  status: string;
  concluido_em: string | null;
  observacao: string | null;
  arquivo_url: string | null;
  desobrigada?: boolean | null;
  valor_entradas?: number | null;
  valor_saidas?: number | null;
  houve_compra_fora_estado?: boolean | null;
  faturamento_extrato?: number | null;
}

type InstallmentProgressRow = {
  id: string;
  company_id: string;
  total_parcelas: number;
  parcelas_pagas: number | null;
  data_inicio: string;
  status: string;
};

type InstallmentDocProgressRow = {
  installment_id: string;
  competence_id: string;
  arquivo_url: string | null;
  pago: boolean | null;
};

export function FiscalWorkflow({ company, competenceId, competenceAnoMes, onBack }: FiscalWorkflowProps) {
  const queryClient = useQueryClient();
  const [activeTab, setActiveTab] = useState("rotina");
  const { data: openNotices = 0 } = useOpenClientNotices(company.id);

  // Fetch workflow stages
  const { data: stages, isLoading: isLoadingStages } = useQuery({
    queryKey: ["fiscal-workflow-stages"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("fiscal_workflow_stages")
        .select("*")
        .eq("ativo", true)
        .order("ordem");
      if (error) throw error;
      return data as WorkflowStage[];
    },
  });

  // Fetch workflow substages
  const { data: allSubstages, isLoading: isLoadingSubstages } = useQuery({
    queryKey: ["fiscal-workflow-substages"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("fiscal_workflow_substages")
        .select("*")
        .eq("ativo", true)
        .order("ordem");
      if (error) throw error;
      return data as WorkflowSubstage[];
    },
  });

  // Fetch executions for this company and competence
  const { data: executions, isLoading: isLoadingExecutions } = useQuery({
    queryKey: ["fiscal-workflow-executions", company.id, competenceId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("fiscal_workflow_executions")
        .select("*")
        .eq("company_id", company.id)
        .eq("competence_id", competenceId);
      if (error) throw error;
      return data as WorkflowExecution[];
    },
  });

  // Fetch subtask definitions to show their names and check if they are required
  const { data: subtaskCatalog } = useQuery({
    queryKey: ["obligation-subtasks-catalog"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("obligation_subtasks")
        .select("id, nome, obligation_id, required");
      if (error) throw error;
      return data || [];
    },
  });

  // Fetch company obligations (both fiscal and financial for conditional substages)
  const { data: companyObligations, isLoading: isLoadingObligations } = useQuery({
    queryKey: ["company-all-obligations", company.id],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("company_obligations")
        .select(`
          id,
          habilitada,
          obligation:obligation_catalog(
            id,
            codigo,
            departamento
          )
        `)
        .eq("company_id", company.id)
        .eq("habilitada", true);
      
      if (error) throw error;
      return data || [];
    },
  });

  // Fetch subtask executions
  const { data: subtaskExecutions } = useQuery({
    queryKey: ["fiscal-subtask-executions", company.id, competenceId, !!executions],
    queryFn: async () => {
      // Get all available subtasks for all obligations
      const { data: availableSubtasks } = await supabase
        .from("obligation_subtasks")
        .select("id, obligation_id, required, nome")
        .order("ordem", { ascending: true });

      if (!availableSubtasks) return [];

      // Get existing executions for this company and competence
      const { data: existingSubtaskExecs, error } = await supabase
        .from("fiscal_workflow_subtask_executions")
        .select("subtask_id, concluido, workflow_execution_id")
        .in("workflow_execution_id", (executions || []).map(e => e.id));
      
      if (error && executions && executions.length > 0) throw error;

      const results: any[] = [];
      
      // We want to show subtasks for all ENABLED obligations of the company
      const enabledObligationIds = companyObligations?.map(co => (co.obligation as any)?.id).filter(Boolean) || [];
      
      enabledObligationIds.forEach(oblId => {
        const subtasksForThisObl = availableSubtasks.filter(s => s.obligation_id === oblId);
        const execution = (executions || []).find(e => e.obligation_id === oblId);
        
        subtasksForThisObl.forEach(st => {
          const existing = execution ? existingSubtaskExecs?.find(e => e.subtask_id === st.id && e.workflow_execution_id === execution.id) : null;
          results.push({
            subtask_id: st.id,
            workflow_execution_id: execution?.id || null,
            concluido: existing ? existing.concluido : false,
            nome: st.nome || "Subtarefa",
            required: st.required ?? true
          });
        });
      });

      return results;
    },
    enabled: !!companyObligations && !!subtaskCatalog,
  });

  const toggleSubtaskMutation = useMutation({
    mutationFn: async ({ executionId, subtaskId, concluido }: { executionId: string; subtaskId: string; concluido: boolean }) => {
      const { data: { user } } = await supabase.auth.getUser();
      const { error } = await supabase
        .from("fiscal_workflow_subtask_executions")
        .upsert({
          workflow_execution_id: executionId,
          subtask_id: subtaskId,
          concluido,
          concluido_em: concluido ? new Date().toISOString() : null,
          concluido_por: user?.id
        }, {
          onConflict: "workflow_execution_id,subtask_id"
        });
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["fiscal-subtask-executions"] });
      queryClient.invalidateQueries({ queryKey: ["fiscal-workflow-executions"] });
    }
  });

  // Get enabled obligation codes for filtering substages
  const enabledObligationCodes = companyObligations?.map(co => 
    (co.obligation as any)?.codigo
  ).filter(Boolean) || [];

  // Filter only fiscal obligations for the Obrigações stage
  const fiscalObligations = companyObligations?.filter(co => 
    (co.obligation as any)?.departamento === 'fiscal'
  ) || [];

  // Fetch active installments to determine if Parcelamentos stage should be visible
  const { data: activeInstallments, isLoading: isLoadingInstallments } = useQuery({
    queryKey: ["company-active-installments", company.id],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("company_installments")
        .select("id")
        .eq("company_id", company.id)
        .eq("status", "ativo")
        .limit(1);
      
      if (error) throw error;
      return data || [];
    },
  });

  // Fetch all fiscal routine steps (for default-enabled logic)
  const { data: allFiscalSteps, isLoading: isLoadingFiscalSteps } = useQuery({
    queryKey: ["fiscal-routine-steps"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("fiscal_routine_steps")
        .select("id, codigo")
        .eq("ativo", true);
      if (error) throw error;
      return data || [];
    },
  });

  // Fetch company fiscal step configurations (ALL configs, not just enabled)
  // If a step has NO config, it's considered enabled by default
  const { data: companyFiscalConfig, isLoading: isLoadingFiscalConfig } = useQuery({
    queryKey: ["company-fiscal-config", company.id],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("company_fiscal_config")
        .select(`
          id,
          habilitada,
          step_id
        `)
        .eq("company_id", company.id);
      
      if (error) throw error;
      
      // If we have configs, fetch the step codes separately
      if (data && data.length > 0) {
        const stepIds = data.map(d => d.step_id).filter(Boolean);
        const { data: steps } = await supabase
          .from("fiscal_routine_steps")
          .select("id, codigo")
          .in("id", stepIds);
        
        // Merge step codes into config
        return data.map(cfg => ({
          id: cfg.id,
          habilitada: cfg.habilitada,
          step: steps?.find(s => s.id === cfg.step_id) || null
        }));
      }
      
      return [] as { id: string; habilitada: boolean; step: { id: string; codigo: string } | null }[];
    },
  });

  // Get enabled fiscal step codes for filtering substages
  // Logic: A step is ONLY enabled if explicitly configured as habilitada = true
  // If company has NO configs at all, NO fiscal routine steps are enabled (only base substages without requires_fiscal_step_code)
  const enabledFiscalStepCodes = (() => {
    if (!companyFiscalConfig || companyFiscalConfig.length === 0) {
      // No config at all = no fiscal routine steps enabled
      return [];
    }
    
    // Return only explicitly enabled step codes
    return companyFiscalConfig
      .filter(cfg => cfg.habilitada === true)
      .map(cfg => (cfg.step as any)?.codigo)
      .filter(Boolean);
  })();

  // Determine if company has active installments (from DB or from field)
  const hasActiveInstallments = (activeInstallments && activeInstallments.length > 0) || company.possui_parcelamento_ativo;

  // Fetch installments for overall progress (active or overdue)
  const { data: installmentsForProgress, isLoading: isLoadingInstallmentsForProgress } = useQuery({
    queryKey: ["company-installments-progress", company.id],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("company_installments")
        .select("id, company_id, total_parcelas, parcelas_pagas, data_inicio, status")
        .eq("company_id", company.id)
        .in("status", ["ativo", "em_atraso"]);

      if (error) throw error;
      return (data || []) as InstallmentProgressRow[];
    },
    enabled: hasActiveInstallments,
    staleTime: 30000,
  });

  // Fetch installment documents for overall progress (this competence)
  const { data: installmentDocsForProgress, isLoading: isLoadingInstallmentDocsForProgress } = useQuery({
    queryKey: ["installment-documents-progress", company.id, competenceId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("installment_documents")
        .select("installment_id, competence_id, arquivo_url, pago")
        .eq("competence_id", competenceId);

      if (error) throw error;
      return (data || []) as InstallmentDocProgressRow[];
    },
    enabled: hasActiveInstallments && !!competenceId,
    staleTime: 30000,
  });

  // Fetch company taxes for progress calculation
  const { data: companyTaxes } = useQuery({
    queryKey: ["company-taxes-progress", company.id],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("company_taxes")
        .select(`
          id,
          tax_id,
          habilitado,
          tax_catalog(
            id,
            tipo,
            periodicidade,
            is_declaracao
          )
        `)
        .eq("company_id", company.id)
        .eq("habilitado", true);
      
      if (error) throw error;
      // Exclude payroll-related taxes (FGTS, INSS Patronal) — they belong to the DP module
      return (data || []).filter((ct: any) => ct.tax_catalog?.tipo !== "folha");
    },
  });

  // Fetch tax documents for progress calculation
  const { data: taxDocuments, isLoading: isLoadingTaxDocuments } = useQuery({
    queryKey: ["company-tax-documents-progress", company.id, competenceId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("company_tax_documents")
        .select("*")
        .eq("company_id", company.id)
        .eq("competence_id", competenceId);
      
      if (error) throw error;
      return data || [];
    },
  });

  // For annual taxes shown as pending after January, we need January documents too
  const { data: januaryTaxDocuments, isLoading: isLoadingJanuaryTaxDocuments } = useQuery({
    queryKey: ["company-tax-documents-january-progress", company.id, competenceAnoMes],
    queryFn: async () => {
      if (!competenceAnoMes || !companyTaxes) return [];

      const month = parseInt(competenceAnoMes.split("-")[1]);
      if (month <= 1) return [];

      const year = competenceAnoMes.split("-")[0];
      const januaryAnoMes = `${year}-01`;

      const annualTaxIds = (companyTaxes || [])
        .filter((ct: any) => ct.tax_catalog?.periodicidade === "anual")
        .map((ct: any) => ct.tax_id)
        .filter(Boolean);

      if (annualTaxIds.length === 0) return [];

      const { data: januaryCompetence, error: janCompError } = await supabase
        .from("competences")
        .select("id")
        .eq("ano_mes", januaryAnoMes)
        .maybeSingle();

      if (janCompError) throw janCompError;
      if (!januaryCompetence?.id) return [];

      const { data, error } = await supabase
        .from("company_tax_documents")
        .select("*")
        .eq("company_id", company.id)
        .eq("competence_id", januaryCompetence.id)
        .in("tax_id", annualTaxIds);

      if (error) throw error;
      return data || [];
    },
    enabled: !!companyTaxes && !!competenceAnoMes,
    staleTime: 30000,
  });

  // Calculate taxes progress for APURACAO stage
  const getTaxesProgress = () => {
    if (!companyTaxes) return { completed: 0, total: 0 };

    // Get current month to filter annual taxes
    const currentMonth = competenceAnoMes ? parseInt(competenceAnoMes.split("-")[1]) : 0;
    const isJanuary = currentMonth === 1;

    // Filter taxes (same logic as FiscalTaxesStage)
    const monthlyTaxes = companyTaxes.filter((ct: any) => ct.tax_catalog?.periodicidade !== "anual");
    const annualTaxes = companyTaxes.filter((ct: any) => ct.tax_catalog?.periodicidade === "anual");

    // Decide which annual taxes to include when not January (only those pending from January)
    const pendingAnnualTaxes = !isJanuary
      ? annualTaxes.filter((tax: any) => {
          const janDoc = (januaryTaxDocuments || []).find((d: any) => d.tax_id === tax.tax_id);
          // pending when doc missing or not paid and not sem_imposto
          return !janDoc || (!janDoc.pago && !janDoc.sem_imposto);
        })
      : [];

    const taxes = isJanuary ? [...monthlyTaxes, ...annualTaxes] : [...monthlyTaxes, ...pendingAnnualTaxes];

    // Progresso por pontos:
    // - Declaração: 1 ponto (anexo)
    // - Imposto regular: 2 pontos (guia=1, pago/sem_imposto=1)
    let totalPoints = 0;
    let completedPoints = 0;

    taxes.forEach((tax: any) => {
      const isAnnual = tax.tax_catalog?.periodicidade === "anual";
      const docSource = !isJanuary && isAnnual ? (januaryTaxDocuments || []) : (taxDocuments || []);
      const doc = docSource.find((d: any) => d.tax_id === tax.tax_id);
      const isDeclaration = !!tax.tax_catalog?.is_declaracao;

      if (isDeclaration) {
        totalPoints += 1;
        if (doc?.guia_url) completedPoints += 1;
        return;
      }

      // Se não tem imposto, considera 100% (2 pontos) diretamente
      if (doc?.sem_imposto) {
        totalPoints += 2;
        completedPoints += 2;
        return;
      }

      totalPoints += 2;
      if (doc?.guia_url) completedPoints += 1;
      if (doc?.pago) completedPoints += 1;
    });

    return { completed: completedPoints, total: totalPoints };
  };

  const taxesProgress = getTaxesProgress();

  // Calculate installments progress points (50% guide + 50% payment)
  const getInstallmentsProgress = () => {
    if (!hasActiveInstallments || !installmentsForProgress || !competenceAnoMes) {
      return { completed: 0, total: 0 };
    }

    const docsMap = new Map(
      (installmentDocsForProgress || []).map((d) => [d.installment_id, d])
    );

    const [cy, cm] = competenceAnoMes.split("-").map(Number);
    if (!cy || !cm) return { completed: 0, total: 0 };

    const applicable = installmentsForProgress.filter((inst) => {
      if (!inst.data_inicio || !inst.total_parcelas) return false;
      const [sy, sm] = String(inst.data_inicio).split("-").slice(0, 2).map(Number);
      if (!sy || !sm) return false;
      const monthsDiff = (cy - sy) * 12 + ((cm - 1) - (sm - 1));
      const parcelaNum = monthsDiff + 1;
      return parcelaNum >= 1 && parcelaNum <= inst.total_parcelas;
    });

    const totalPoints = applicable.length * 2;
    let completedPoints = 0;

    applicable.forEach((inst) => {
      const doc = docsMap.get(inst.id);
      const hasGuia = !!doc?.arquivo_url;

      // Prefer doc.pago when present; fallback to parcelas_pagas logic
      const [sy, sm] = String(inst.data_inicio).split("-").slice(0, 2).map(Number);
      const monthsDiff = (cy - sy) * 12 + ((cm - 1) - (sm - 1));
      const parcelaNum = monthsDiff + 1;
      const paidByCount = (inst.parcelas_pagas || 0) >= parcelaNum;
      const isPaid = doc?.pago === true || (doc?.pago == null && paidByCount);

      if (hasGuia) completedPoints += 1;
      if (isPaid) completedPoints += 1;
    });

    return { completed: completedPoints, total: totalPoints };
  };

  const installmentsProgress = getInstallmentsProgress();

  // Update execution mutation
  const updateExecutionMutation = useMutation({
    mutationFn: async ({ substageId, status, observacao, arquivoUrl }: { substageId: string; status: string; observacao?: string; arquivoUrl?: string }) => {
      const { data: existing } = await supabase
        .from("fiscal_workflow_executions")
        .select("id")
        .eq("company_id", company.id)
        .eq("competence_id", competenceId)
        .eq("substage_id", substageId)
        .maybeSingle();

      const updateData: Record<string, any> = {
        status,
        concluido_em: status === "concluido" ? new Date().toISOString() : null,
        observacao: observacao || null,
      };
      
      // Only update arquivo_url if explicitly provided
      if (arquivoUrl !== undefined) {
        updateData.arquivo_url = arquivoUrl || null;
      }

      if (existing) {
        const { error } = await supabase
          .from("fiscal_workflow_executions")
          .update(updateData as any)
          .eq("id", existing.id);
        if (error) throw error;
      } else {
        const { error } = await supabase
          .from("fiscal_workflow_executions")
          .insert({
            company_id: company.id,
            competence_id: competenceId,
            substage_id: substageId,
            ...updateData,
          });
        if (error) throw error;
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["fiscal-workflow-executions"] });
      queryClient.invalidateQueries({ queryKey: ["fiscal-companies"] });
      toast.success("Etapa atualizada!");
    },
    onError: () => {
      toast.error("Erro ao atualizar etapa");
    },
  });

  // Filter substages based on company configuration
  const getApplicableSubstages = (stageId: string): WorkflowSubstage[] => {
    if (!allSubstages) return [];
    
    return allSubstages
      .filter(sub => sub.stage_id === stageId)
      .filter(sub => {
        // Check if substage requires a specific obligation to be enabled
        if (sub.requires_obligation_code) {
          if (!enabledObligationCodes.includes(sub.requires_obligation_code)) {
            return false;
          }
        }
        
        // Check if substage requires a specific fiscal routine step to be enabled
        if (sub.requires_fiscal_step_code) {
          if (!enabledFiscalStepCodes.includes(sub.requires_fiscal_step_code)) {
            return false;
          }
        }
        
        // Check inscricao_estadual requirement
        if (sub.requer_inscricao_estadual && !company.inscricao_estadual) {
          return false;
        }
        
        // Check inscricao_municipal requirement
        if (sub.requer_inscricao_municipal && !company.inscricao_municipal) {
          return false;
        }
        
        // Check parcelamento ativo requirement
        if (sub.requer_parcelamento_ativo && !company.possui_parcelamento_ativo) {
          return false;
        }
        
        // Check tipo_atividade requirement
        if (sub.tipo_atividade_requerido && sub.tipo_atividade_requerido.length > 0) {
          const tipoAtividade = company.tipo_atividade?.toLowerCase() || "mista";
          if (!sub.tipo_atividade_requerido.includes(tipoAtividade)) {
            return false;
          }
        }
        
        // Check regime_tributario requirement
        if (sub.regime_tributario_requerido && sub.regime_tributario_requerido.length > 0) {
          const regime = company.regime_tributario?.toLowerCase() || "";
          // Check if regime contains any of the required values
          const matches = sub.regime_tributario_requerido.some(req => 
            regime.includes(req.toLowerCase())
          );
          if (!matches) {
            return false;
          }
        }
        
        return true;
      });
  };

  // Calculate overall progress (including dynamic obligations)
  const getTotalProgress = () => {
    if (!stages || !allSubstages || !executions) return { completed: 0, total: 0, percent: 0 };
    
    let totalApplicable = 0;
    let totalCompleted = 0;
    
    stages.forEach(stage => {
      // Special handling for Obrigações stage
      if (stage.codigo === "OBRIGACOES") {
        const applicableSubstages = getApplicableSubstages(stage.id);
        totalApplicable += fiscalObligations.length + applicableSubstages.length;

        fiscalObligations.forEach(ob => {
          const obligationId = (ob.obligation as any)?.id;
          const exec = executions.find(e => e.obligation_id === obligationId);
          
          if (exec?.status === "concluido" || exec?.desobrigada) {
            // Check if there are subtasks
            const subtasks = subtaskExecutions?.filter(se => se.workflow_execution_id === exec.id);
            if (subtasks && subtasks.length > 0) {
              const allRequiredDone = subtasks.filter(s => s.required).every(s => s.concluido);
              if (allRequiredDone) totalCompleted++;
            } else {
              totalCompleted++;
            }
          }
        });

        applicableSubstages.forEach(sub => {
          const exec = executions.find(e => e.substage_id === sub.id);
          if (exec?.status === "concluido") {
            totalCompleted++;
          }
        });
      } else if (stage.codigo === "APURACAO") {
        // Apuração inclui subetapas + impostos (por pontos)
        const applicableSubstages = getApplicableSubstages(stage.id);
        totalApplicable += applicableSubstages.length + taxesProgress.total;

        applicableSubstages.forEach(sub => {
          const exec = executions.find(e => e.substage_id === sub.id);
          if (exec?.status === "concluido") {
            totalCompleted++;
          }
        });

        totalCompleted += taxesProgress.completed;
      } else if (stage.codigo === "PARCELAMENTOS") {
        // Parcelamentos vale 2 pontos por parcela aplicável (guia+pago)
        if (hasActiveInstallments) {
          totalApplicable += installmentsProgress.total;
          totalCompleted += installmentsProgress.completed;
        }
      } else {
        const applicableSubstages = getApplicableSubstages(stage.id);
        totalApplicable += applicableSubstages.length;
        
        applicableSubstages.forEach(sub => {
          const exec = executions.find(e => e.substage_id === sub.id);
          if (exec?.status === "concluido") {
            totalCompleted++;
          }
        });
      }
    });
    
    return {
      completed: totalCompleted,
      total: totalApplicable,
      percent: totalApplicable > 0 ? Math.round((totalCompleted / totalApplicable) * 100) : 0,
    };
  };

  const formatCompetence = (anoMes: string) => {
    const [ano, mes] = anoMes.split("-");
    const date = new Date(parseInt(ano), parseInt(mes) - 1, 1);
    return format(date, "MMMM 'de' yyyy", { locale: ptBR });
  };

  // Count active pendencies for badge
  const { data: pendenciasCount = 0 } = useQuery({
    queryKey: ["company-pendencias-count", company.id],
    queryFn: async () => {
      const { count, error } = await supabase
        .from("fiscal_pendencies")
        .select("*", { count: "exact", head: true })
        .eq("company_id", company.id)
        .neq("situacao", "pago");
      if (error) throw error;
      return count || 0;
    },
  });

  const isLoading =
    isLoadingStages ||
    isLoadingSubstages ||
    isLoadingExecutions ||
    isLoadingObligations ||
    isLoadingInstallments ||
    isLoadingFiscalConfig ||
    isLoadingFiscalSteps ||
    isLoadingTaxDocuments ||
    isLoadingJanuaryTaxDocuments ||
    (hasActiveInstallments && (isLoadingInstallmentsForProgress || isLoadingInstallmentDocsForProgress));

  const progress = isLoading ? { completed: 0, total: 0, percent: 0 } : getTotalProgress();
  const isComplete = !isLoading && progress.completed === progress.total && progress.total > 0;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div className="flex items-center gap-4">
          <Button variant="ghost" size="icon" onClick={onBack}>
            <ArrowLeft className="h-5 w-5" />
          </Button>
          <div>
            <h1 className="font-display text-2xl font-bold text-foreground">
              {company.razao_social}
            </h1>
            <p className="text-muted-foreground">
              {formatCompetence(competenceAnoMes)}
            </p>
          </div>
        </div>
        {isComplete && (
          <Badge variant="default" className="bg-green-600 text-lg py-2 px-4">
            <CheckCircle className="h-5 w-5 mr-2" />
            Competência Concluída
          </Badge>
        )}
      </div>

      {/* Company Header */}
      <FiscalCompanyHeader company={company} competenceAnoMes={competenceAnoMes} onOpenNotes={() => setActiveTab("notas-fiscais")} />

      {/* MEI Annual Declaration - only for MEI companies in January */}
      {company.regime_tributario?.toLowerCase() === "mei" && (
        <MeiAnnualDeclarationStage
          companyId={company.id}
          competenceAnoMes={competenceAnoMes}
        />
      )}

      {/* Solicitations Alert */}
      <SolicitacoesAlert companyId={company.id} companyName={company.razao_social} />

      <Tabs value={activeTab} onValueChange={setActiveTab} className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <TabsList className="h-auto max-w-full flex-wrap justify-start">
            <TabsTrigger value="rotina" className="gap-2">
              <ClipboardList className="h-4 w-4" />
              Rotina Fiscal
            </TabsTrigger>
            <TabsTrigger value="pendencias" className="gap-2">
              <AlertTriangle className="h-4 w-4" />
              Pendências Fiscais
              {pendenciasCount > 0 && (
                <Badge variant="destructive" className="ml-1 h-5 px-1.5 text-xs">
                  {pendenciasCount}
                </Badge>
              )}
            </TabsTrigger>
            <TabsTrigger value="notas-fiscais" className="gap-2">
              <FileText className="h-4 w-4" />
              Notas Fiscais
            </TabsTrigger>
            <TabsTrigger value="mensagens" className="gap-2">
              <MessageSquareWarning className="h-4 w-4" />
              Mensagens ao Cliente
              {openNotices > 0 && (
                <Badge variant="destructive" className="ml-1 h-5 px-1.5 text-xs">{openNotices}</Badge>
              )}
            </TabsTrigger>
            <TabsTrigger value="simulador" className="gap-2">
              <Calculator className="h-4 w-4" />
              Simulador de Impostos
            </TabsTrigger>
          </TabsList>
          
          <StoreOrdersList 
            companyId={company.id} 
            competenceAnoMes={competenceAnoMes} 
          />
        </div>

        <TabsContent value="rotina" className="space-y-4">
          {/* Overall Progress */}
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-base">Progresso Geral</CardTitle>
              <CardDescription>
                Fluxo fiscal baseado no cadastro da empresa
              </CardDescription>
            </CardHeader>
            <CardContent>
              <div className="space-y-2">
                <div className="flex items-center justify-between text-sm">
                  <span className="text-muted-foreground">
                    {progress.completed} de {progress.total} etapas concluídas
                  </span>
                  <span className="font-medium">{progress.percent}%</span>
                </div>
                <Progress value={progress.percent} className="h-3" />
              </div>
            </CardContent>
          </Card>

          {/* Workflow Stages */}
          {isLoading ? (
            <div className="flex items-center justify-center py-12">
              <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
            </div>
          ) : (
            <div className="space-y-4">
              {stages?.map((stage) => {
                // Special handling for APURACAO stage - include taxes inside
                if (stage.codigo === "APURACAO") {
                  const applicableSubstages = getApplicableSubstages(stage.id);
                  const stageExecutions = executions?.filter(e => 
                    applicableSubstages.some(sub => sub.id === e.substage_id)
                  ) || [];
                  
                  return (
                    <FiscalWorkflowStage
                      key={stage.id}
                      stage={stage}
                      substages={applicableSubstages}
                      executions={stageExecutions}
                      onUpdateExecution={(substageId, status, observacao) =>
                        updateExecutionMutation.mutate({ substageId, status, observacao })
                      }
                      isUpdating={updateExecutionMutation.isPending}
                      companyId={company.id}
                      competenceId={competenceId}
                      diretorioServicosPrestados={company.diretorio_servicos_prestados}
                      diretorioRaiz={company.diretorio_raiz}
                      diretorioEntradas={company.diretorio_entradas}
                      diretorioSaidas={company.diretorio_saidas}
                      additionalCompleted={taxesProgress.completed}
                      additionalTotal={taxesProgress.total}
                      taxesSection={
                        <FiscalTaxesStage
                          companyId={company.id}
                          competenceId={competenceId}
                          diretorioImpostos={company.diretorio_impostos}
                          diretorioObrigacoes={company.diretorio_obrigacoes}
                          isMei={company.regime_tributario?.toLowerCase() === "mei"}
                        />
                      }
                    />
                  );
                }

                // Special handling for Obrigações stage - use dynamic obligations
                if (stage.codigo === "OBRIGACOES") {
                  const applicableSubstages = getApplicableSubstages(stage.id);

                  return (
                    <FiscalObligationsStage
                      key={stage.id}
                      companyId={company.id}
                      competenceId={competenceId}
                      executions={executions || []}
                      routineSubstages={applicableSubstages}
                      onUpdateSubstageExecution={(substageId, status, observacao) =>
                        updateExecutionMutation.mutate({ substageId, status, observacao })
                      }
                      isUpdating={updateExecutionMutation.isPending}
                      diretorioObrigacoes={company.diretorio_obrigacoes}
                      subtaskExecutions={subtaskExecutions || []}
                      onToggleSubtask={(executionId, subtaskId, concluido) => 
                        toggleSubtaskMutation.mutate({ executionId, subtaskId, concluido })
                      }
                    />
                  );
                }

                // Special handling for Parcelamentos stage - use custom component
                if (stage.codigo === "PARCELAMENTOS") {
                  if (!hasActiveInstallments) return null;
                  
                  return (
                    <FiscalInstallmentsStage
                      key={stage.id}
                      companyId={company.id}
                      competenceId={competenceId}
                      competenceAnoMes={competenceAnoMes}
                      diretorioRaiz={company.diretorio_raiz || undefined}
                      diretorioFiscal={company.diretorio_fiscal || undefined}
                      diretorioParcelamentos={company.diretorio_parcelamentos || undefined}
                    />
                  );
                }

                const applicableSubstages = getApplicableSubstages(stage.id);
                const stageExecutions = executions?.filter(e => 
                  applicableSubstages.some(sub => sub.id === e.substage_id)
                ) || [];
                
                // Skip stages with no applicable substages
                if (applicableSubstages.length === 0) {
                  return null;
                }
                
                return (
                  <FiscalWorkflowStage
                    key={stage.id}
                    stage={stage}
                    substages={applicableSubstages}
                    executions={stageExecutions}
                    onUpdateExecution={(substageId, status, observacao, arquivoUrl) => 
                      updateExecutionMutation.mutate({ substageId, status, observacao, arquivoUrl })
                    }
                    isUpdating={updateExecutionMutation.isPending}
                    allowFileAttachment={stage.codigo === "CERTIDOES"}
                    companyId={company.id}
                    competenceId={competenceId}
                    diretorioRaiz={company.diretorio_raiz}
                    diretorioEntradas={company.diretorio_entradas}
                    diretorioSaidas={company.diretorio_saidas}
                    subtaskExecutions={subtaskExecutions || []}
                    onToggleSubtask={(executionId, subtaskId, concluido) => 
                      toggleSubtaskMutation.mutate({ executionId, subtaskId, concluido })
                    }
                  />
                );
              })}
            </div>
          )}

          <div className="pt-4">
            <RoutinesPanel companyId={company.id} area="fiscal" />
          </div>
        </TabsContent>

        <TabsContent value="pendencias">
          <FiscalPendenciesStage
            companyId={company.id}
            companyName={company.razao_social}
            companyCnpj={company.cnpj}
          />
        </TabsContent>

        <TabsContent value="notas-fiscais">
          <UnsolicitedInvoicesTab
            companyId={company.id}
            competenceId={competenceId}
            competenceAnoMes={competenceAnoMes}
            company={company}
          />
          <FiscalInvoiceHistory companyId={company.id} competenceAnoMes={competenceAnoMes} />
        </TabsContent>

        <TabsContent value="mensagens">
          <FiscalClientNoticesTab companyId={company.id} />
        </TabsContent>

        <TabsContent value="simulador">
          <SimuladorImpostos
            companyId={company.id}
            companyName={company.razao_social}
            regimeTributario={company.regime_tributario}
            competenceAnoMes={competenceAnoMes}
          />
        </TabsContent>

      </Tabs>
    </div>
  );
}
