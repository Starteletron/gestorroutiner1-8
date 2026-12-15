import { useState, useRef } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible";
import {
  FileText,
  ChevronDown,
  ChevronRight,
  Check,
  Clock,
  Copy,
  FolderOpen,
  Link as LinkIcon,
  ExternalLink,
  X,
  CheckCircle,
  Ban,
} from "lucide-react";
import { toast } from "sonner";
import { useMediaViewer } from "@/components/ui/MediaViewer";
import { FileUploadButton } from "./FileUploadButton";

interface Obligation {
  id: string;
  codigo: string;
  nome: string;
  descricao: string | null;
  periodicidade: string;
  vencimento_padrao: number | null;
}

interface Execution {
  id: string;
  substage_id: string;
  obligation_id?: string | null;
  status: string;
  concluido_em: string | null;
  observacao: string | null;
  arquivo_url?: string | null;
  arquivo_nome?: string | null;
  desobrigada?: boolean | null;
  declaracao_protocolo?: string | null;
  declaracao_chave?: string | null;
}

interface RoutineSubstage {
  id: string;
  codigo: string;
  nome: string;
  descricao: string | null;
  ordem: number;
}

interface Subtask {
  id: string;
  nome: string;
  descricao: string | null;
  required: boolean;
}

interface SubtaskExecution {
  subtask_id: string;
  concluido: boolean;
}

interface FiscalObligationsStageProps {
  companyId: string;
  competenceId: string;
  executions: Execution[];
  routineSubstages?: RoutineSubstage[];
  onUpdateSubstageExecution?: (substageId: string, status: string, observacao?: string) => void;
  isUpdating: boolean;
  diretorioObrigacoes?: string | null;
  subtaskExecutions?: { subtask_id: string; concluido: boolean; workflow_execution_id: string; required?: boolean }[];
  onToggleSubtask?: (executionId: string, subtaskId: string, concluido: boolean) => void;
}

export function FiscalObligationsStage({
  companyId,
  competenceId,
  executions,
  routineSubstages = [],
  onUpdateSubstageExecution,
  isUpdating,
  diretorioObrigacoes,
  subtaskExecutions: subtaskExecutionsProp = [],
  onToggleSubtask,
}: FiscalObligationsStageProps) {
  const { openMedia } = useMediaViewer();
  const queryClient = useQueryClient();
  const [isOpen, setIsOpen] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const DASN_PORTAL_URL = "https://www8.receita.fazenda.gov.br/SimplesNacional/Aplicacoes/ATSPO/dasnsimei.app/Identificacao";

  const [linkDialog, setLinkDialog] = useState<{
    open: boolean;
    obligationId: string | null;
    obligationCode: string;
    obligationName: string;
    currentUrl: string;
    currentNome: string;
    currentProtocolo: string;
    currentChave: string;
  }>({
    open: false,
    obligationId: null,
    obligationCode: "",
    obligationName: "",
    currentUrl: "",
    currentNome: "",
    currentProtocolo: "",
    currentChave: "",
  });

  const copyDirectory = async (path: string, label: string = "Diretório") => {
    if (!path) {
      toast.info(`${label} não configurado`);
      return;
    }
    try {
      await navigator.clipboard.writeText(path);
      toast.success("Caminho copiado! Cole na barra de endereço do Explorador", {
        duration: 4000,
      });
    } catch {
      toast.info(path);
    }
  };

  const openExplorer = () => {
    fileInputRef.current?.click();
  };

  // Fetch company obligations
  const { data: companyObligations } = useQuery({
    queryKey: ["company-fiscal-obligations", companyId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("company_obligations")
        .select(`
          id,
          habilitada,
          observacao,
          obligation:obligation_catalog(
            id,
            codigo,
            nome,
            descricao,
            periodicidade,
            vencimento_padrao,
            departamento
          )
        `)
        .eq("company_id", companyId)
        .eq("habilitada", true);
      
      if (error) throw error;
      
      // Filter only fiscal obligations
      return data?.filter(co => 
        (co.obligation as any)?.departamento === 'fiscal'
      ) || [];
    },
  });

  // Fetch previous month's DIEF data for reference
  const { data: previousDiefData } = useQuery({
    queryKey: ["previous-dief-data", companyId, competenceId],
    queryFn: async () => {
      // First get the DIEF obligation id
      const { data: diefObligation } = await supabase
        .from("obligation_catalog")
        .select("id")
        .eq("codigo", "DIEF")
        .single();

      if (!diefObligation) return null;

      // Get previous competences for this company with DIEF data
      const { data: previousExecs, error } = await supabase
        .from("fiscal_workflow_executions")
        .select(`
          id,
          competence_id,
          declaracao_protocolo,
          declaracao_chave,
          competence:competences(ano_mes)
        `)
        .eq("company_id", companyId)
        .eq("obligation_id", diefObligation.id)
        .neq("competence_id", competenceId)
        .not("declaracao_protocolo", "is", null)
        .order("created_at", { ascending: false })
        .limit(1);

      if (error) throw error;
      return previousExecs?.[0] || null;
    },
  });

  const obligations = companyObligations || [];
  const routineItems = routineSubstages || [];

  // Fetch subtasks for all obligations
  const { data: subtasks } = useQuery({
    queryKey: ["obligation-subtasks"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("obligation_subtasks")
        .select("*")
        .order("ordem", { ascending: true });
      if (error) throw error;
      return data as Subtask[];
    },
  });

  // Fetch subtask executions locally if not provided by prop
  const { data: subtaskExecutionsQuery } = useQuery({
    queryKey: ["fiscal-subtask-executions", competenceId, companyId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("fiscal_workflow_subtask_executions")
        .select("subtask_id, concluido, workflow_execution_id")
        .in("workflow_execution_id", executions.map(e => e.id));
      if (error) throw error;
      return data as (SubtaskExecution & { workflow_execution_id: string })[];
    },
    enabled: executions.length > 0 && subtaskExecutionsProp.length === 0,
  });

  const subtaskExecutions = subtaskExecutionsProp.length > 0 ? subtaskExecutionsProp : (subtaskExecutionsQuery || []);

  const toggleSubtaskMutation = useMutation({
    mutationFn: async ({ 
      executionId, 
      obligationId,
      subtaskId, 
      concluido 
    }: { 
      executionId?: string; 
      obligationId?: string;
      subtaskId: string; 
      concluido: boolean;
    }) => {
      if (onToggleSubtask && executionId) {
        onToggleSubtask(executionId, subtaskId, concluido);
        return;
      }

      let targetExecutionId = executionId;

      // If no execution exists, create one first
      if (!targetExecutionId && obligationId) {
        const { data: newExec, error: execError } = await supabase
          .from("fiscal_workflow_executions")
          .insert({
            company_id: companyId,
            competence_id: competenceId,
            obligation_id: obligationId,
            status: "pendente"
          })
          .select("id")
          .single();
        
        if (execError) throw execError;
        targetExecutionId = newExec.id;
      }

      if (!targetExecutionId) throw new Error("Execution ID or Obligation ID required");

      const { error } = await supabase
        .from("fiscal_workflow_subtask_executions")
        .upsert({
          workflow_execution_id: targetExecutionId,
          subtask_id: subtaskId,
          concluido,
          concluido_em: concluido ? new Date().toISOString() : null,
          concluido_por: (await supabase.auth.getUser()).data.user?.id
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

  const getSubtasksForObligation = (obligationId: string) => {
    return subtasks?.filter((s: any) => s.obligation_id === obligationId) || [];
  };

  const isSubtaskCompleted = (executionId: string, subtaskId: string) => {
    return subtaskExecutions.some(se => se.workflow_execution_id === executionId && se.subtask_id === subtaskId && se.concluido);
  };

  const isSubtaskRequired = (subtaskId: string) => {
    return subtasks?.find(s => s.id === subtaskId)?.required !== false;
  };

  const getObligationExecution = (obligationId: string): Execution | undefined => {
    // Find execution by obligation_id
    return executions.find(e => e.obligation_id === obligationId);
  };

  const getSubstageExecution = (substageId: string): Execution | undefined => {
    return executions.find(e => e.substage_id === substageId);
  };

  // Mutation to update execution with file info
  const updateExecutionFileMutation = useMutation({
    mutationFn: async ({ 
      obligationId, 
      arquivoUrl, 
      arquivoNome,
      protocolo,
      chave,
    }: { 
      obligationId: string; 
      arquivoUrl: string; 
      arquivoNome: string;
      protocolo?: string;
      chave?: string;
    }) => {
      const existingExec = executions.find(e => (e as any).obligation_id === obligationId);

      if (existingExec) {
        const { error } = await supabase
          .from("fiscal_workflow_executions")
          .update({
            arquivo_url: arquivoUrl || null,
            arquivo_nome: arquivoNome || null,
            declaracao_protocolo: protocolo || null,
            declaracao_chave: chave || null,
            status: arquivoUrl ? "concluido" : existingExec.status,
            concluido_em: arquivoUrl ? new Date().toISOString() : existingExec.concluido_em,
          })
          .eq("id", existingExec.id);

        if (error) throw error;
      } else {
        const { error } = await supabase
          .from("fiscal_workflow_executions")
          .insert({
            company_id: companyId,
            competence_id: competenceId,
            obligation_id: obligationId,
            arquivo_url: arquivoUrl || null,
            arquivo_nome: arquivoNome || null,
            declaracao_protocolo: protocolo || null,
            declaracao_chave: chave || null,
            status: arquivoUrl ? "concluido" : "pendente",
            concluido_em: arquivoUrl ? new Date().toISOString() : null,
          });

        if (error) throw error;
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["fiscal-workflow-executions"] });
      toast.success("Arquivo anexado com sucesso!");
      setLinkDialog({ 
        open: false, 
        obligationId: null, 
        obligationCode: "",
        obligationName: "", 
        currentUrl: "", 
        currentNome: "",
        currentProtocolo: "",
        currentChave: "",
      });
    },
    onError: (error) => {
      console.error("Error saving file:", error);
      toast.error("Erro ao salvar arquivo");
    },
  });

  // Mutation to remove file
  const removeFileMutation = useMutation({
    mutationFn: async (obligationId: string) => {
      const existingExec = executions.find(e => (e as any).obligation_id === obligationId);

      if (existingExec) {
        const { error } = await supabase
          .from("fiscal_workflow_executions")
          .update({
            arquivo_url: null,
            arquivo_nome: null,
            status: "pendente",
            concluido_em: null,
          })
          .eq("id", existingExec.id);

        if (error) throw error;
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["fiscal-workflow-executions"] });
      toast.success("Arquivo removido!");
    },
    onError: () => {
      toast.error("Erro ao remover arquivo");
    },
  });

  // Mutation to mark as desobrigada (not applicable this month)
  const markAsDesobrigadaMutation = useMutation({
    mutationFn: async ({ 
      obligationId, 
      desobrigada 
    }: { 
      obligationId: string; 
      desobrigada: boolean;
    }) => {
      const existingExec = executions.find(e => (e as any).obligation_id === obligationId);

      if (existingExec) {
        const { error } = await supabase
          .from("fiscal_workflow_executions")
          .update({
            desobrigada,
            status: desobrigada ? "concluido" : "pendente",
            concluido_em: desobrigada ? new Date().toISOString() : null,
            arquivo_url: desobrigada ? null : existingExec.arquivo_url,
            arquivo_nome: desobrigada ? null : existingExec.arquivo_nome,
          })
          .eq("id", existingExec.id);

        if (error) throw error;
      } else {
        const { error } = await supabase
          .from("fiscal_workflow_executions")
          .insert({
            company_id: companyId,
            competence_id: competenceId,
            obligation_id: obligationId,
            desobrigada,
            status: desobrigada ? "concluido" : "pendente",
            concluido_em: desobrigada ? new Date().toISOString() : null,
          });

        if (error) throw error;
      }
    },
    onSuccess: (_, variables) => {
      queryClient.invalidateQueries({ queryKey: ["fiscal-workflow-executions"] });
      toast.success(variables.desobrigada ? "Marcado como desobrigada neste mês!" : "Status removido!");
    },
    onError: () => {
      toast.error("Erro ao atualizar status");
    },
  });

  const handleOpenLinkDialog = (obligation: Obligation, execution?: Execution) => {
    setLinkDialog({
      open: true,
      obligationId: obligation.id,
      obligationCode: obligation.codigo,
      obligationName: obligation.nome,
      currentUrl: execution?.arquivo_url || "",
      currentNome: execution?.arquivo_nome || "",
      currentProtocolo: execution?.declaracao_protocolo || "",
      currentChave: execution?.declaracao_chave || "",
    });
  };

  const handleSaveLink = () => {
    if (!linkDialog.obligationId) return;

    updateExecutionFileMutation.mutate({
      obligationId: linkDialog.obligationId,
      arquivoUrl: linkDialog.currentUrl,
      arquivoNome: linkDialog.currentNome,
      protocolo: linkDialog.currentProtocolo,
      chave: linkDialog.currentChave,
    });
  };

  const completedObligationsCount = obligations.filter(ob => {
    const obligationId = (ob.obligation as any)?.id;
    const exec = getObligationExecution(obligationId);
    
    // An obligation is only complete if it's marked as concluido/desobrigada
    // AND all its subtasks (if any) are completed
    const baseComplete = exec?.status === "concluido" || exec?.desobrigada;
    if (!baseComplete) return false;
    
    if (exec?.id) {
      const subtasks = getSubtasksForObligation(obligationId);
      if (subtasks.length > 0) {
        return subtasks.filter(st => st.required).every(st => isSubtaskCompleted(exec.id, st.id));
      }
    }
    
    return true;
  }).length;

  const completedRoutineCount = routineItems.filter(sub => {
    const exec = getSubstageExecution(sub.id);
    return exec?.status === "concluido";
  }).length;

  const completedCount = completedObligationsCount + completedRoutineCount;

  const desobrigadaCount = obligations.filter(ob => {
    const exec = getObligationExecution((ob.obligation as any)?.id);
    return exec?.desobrigada;
  }).length;

  const totalItems = obligations.length + routineItems.length;

  const progress = totalItems > 0
    ? Math.round((completedCount / totalItems) * 100)
    : 0;

  const isStageComplete = completedCount === totalItems && totalItems > 0;

  // Check if DASN-MEI obligation exists
  const hasDasnMei = obligations.some(ob => (ob.obligation as any)?.codigo === "DASN-MEI");

  if (totalItems === 0) {
    return null;
  }

  return (
    <>
      {/* Hidden file input for explorer trigger */}
      <input
        ref={fileInputRef}
        type="file"
        className="hidden"
        onChange={() => {}}
      />

      <Collapsible open={isOpen} onOpenChange={setIsOpen}>
        <div className={`border rounded-lg overflow-hidden transition-colors ${
          isStageComplete 
            ? "border-green-500/50 bg-green-500/5" 
            : "border-border"
        }`}>
          <CollapsibleTrigger asChild>
            <Button
              variant="ghost"
              className="w-full justify-between p-4 h-auto hover:bg-muted/50"
            >
              <div className="flex items-center gap-3">
                <div className={`w-10 h-10 rounded-full flex items-center justify-center ${
                  isStageComplete 
                    ? "bg-green-600 text-white" 
                    : "bg-primary/10 text-primary"
                }`}>
                  {isStageComplete ? (
                    <Check className="h-5 w-5" />
                  ) : (
                    <FileText className="h-5 w-5" />
                  )}
                </div>
                <div className="text-left">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-semibold">Obrigações</span>
                    <Badge variant="outline" className="text-xs bg-blue-500/10 text-blue-700 border-blue-500/30">
                      {obligations.length} obrigação(ões)
                    </Badge>
                    {routineItems.length > 0 && (
                      <Badge variant="outline" className="text-xs">
                        {routineItems.length} etapa(s) da rotina
                      </Badge>
                    )}
                    {hasDasnMei && (
                      <Button
                        variant="outline"
                        size="sm"
                        className="h-6 text-xs"
                        onClick={(e) => {
                          e.stopPropagation();
                          window.open(DASN_PORTAL_URL, "_blank");
                        }}
                      >
                        <ExternalLink className="h-3 w-3 mr-1" />
                        Portal DASN
                      </Button>
                    )}
                    {isStageComplete && (
                      <Badge variant="default" className="bg-green-600">
                        Concluído
                      </Badge>
                    )}
                  </div>
                  <p className="text-sm text-muted-foreground">
                    Obrigações fiscais e etapas da rotina configuradas para a empresa
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-4">
                <div className="flex items-center gap-2 text-sm text-muted-foreground">
                  <Progress value={progress} className="w-24 h-2" />
                  <span>{completedCount}/{totalItems}</span>
                </div>
                {isOpen ? (
                  <ChevronDown className="h-5 w-5 text-muted-foreground" />
                ) : (
                  <ChevronRight className="h-5 w-5 text-muted-foreground" />
                )}
              </div>
            </Button>
          </CollapsibleTrigger>

          <CollapsibleContent>
            <div className="border-t divide-y">
              {routineItems.map((substage) => {
                const execution = getSubstageExecution(substage.id);
                const isCompleted = execution?.status === "concluido";

                return (
                  <div
                    key={substage.id}
                    className={`flex flex-col sm:flex-row sm:items-center gap-3 p-4 transition-colors ${
                      isCompleted ? "bg-green-500/5" : "hover:bg-muted/30"
                    }`}
                  >
                    <div className="flex items-center gap-3 flex-1 min-w-0">
                      <div className={`flex items-center justify-center w-6 h-6 rounded-full text-xs font-medium ${
                        isCompleted ? "bg-green-600 text-white" : "bg-muted text-muted-foreground"
                      }`}>
                        {isCompleted ? <CheckCircle className="h-3 w-3" /> : <Clock className="h-3 w-3" />}
                      </div>

                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-medium text-sm">{substage.nome}</span>
                          <Badge variant="outline" className="text-xs">
                            {substage.codigo}
                          </Badge>
                          <Badge variant="secondary" className="text-xs">
                            Rotina Fiscal
                          </Badge>
                        </div>
                        {substage.descricao && (
                          <p className="text-xs text-muted-foreground truncate">{substage.descricao}</p>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-2 justify-end">
                      {isCompleted ? (
                        <>
                          <Badge variant="default" className="bg-green-600 text-xs">
                            <CheckCircle className="h-3 w-3 mr-1" />
                            Concluída
                          </Badge>
                          <Button
                            size="sm"
                            variant="outline"
                            disabled={isUpdating || !onUpdateSubstageExecution}
                            onClick={() => onUpdateSubstageExecution?.(substage.id, "pendente")}
                          >
                            Desfazer
                          </Button>
                        </>
                      ) : (
                        <Button
                          size="sm"
                          variant="outline"
                          disabled={isUpdating || !onUpdateSubstageExecution}
                          onClick={() => onUpdateSubstageExecution?.(substage.id, "concluido")}
                        >
                          Marcar concluída
                        </Button>
                      )}
                    </div>
                  </div>
                );
              })}

              {obligations.map((ob, index) => {
                const listIndex = index + routineItems.length;
                const obligation = ob.obligation as unknown as Obligation;
                const execution = getObligationExecution(obligation?.id);
                const isCompleted = execution?.status === "concluido";
                const hasFile = !!execution?.arquivo_url;
                const isDesobrigada = execution?.desobrigada === true;

                return (
                  <div
                    key={ob.id}
                    className={`flex flex-col sm:flex-row sm:items-center gap-3 p-4 transition-colors ${
                      isDesobrigada
                        ? "bg-muted/50"
                        : isCompleted
                          ? "bg-green-500/5"
                          : hasFile
                            ? "bg-blue-500/5"
                            : "hover:bg-muted/30"
                    }`}
                  >
                    <div className="flex items-center gap-3 flex-1 min-w-0">
                      <div className={`flex items-center justify-center w-6 h-6 rounded-full text-xs font-medium ${
                        isDesobrigada
                          ? "bg-muted-foreground text-background"
                          : isCompleted
                            ? "bg-green-600 text-white"
                            : hasFile
                              ? "bg-blue-600 text-white"
                              : "bg-muted text-muted-foreground"
                      }`}>
                        {isDesobrigada ? (
                          <Ban className="h-3 w-3" />
                        ) : isCompleted ? (
                          <CheckCircle className="h-3 w-3" />
                        ) : hasFile ? (
                          <LinkIcon className="h-3 w-3" />
                        ) : (
                          listIndex + 1
                        )}
                      </div>

                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className={`font-medium text-sm ${isDesobrigada ? "text-muted-foreground line-through" : ""}`}>
                            {obligation?.nome}
                          </span>
                          <Badge variant="outline" className="text-xs">
                            {obligation?.codigo}
                          </Badge>
                          {obligation?.periodicidade && (
                            <Badge variant="outline" className="text-xs bg-amber-500/10 text-amber-700 border-amber-500/30">
                              {obligation.periodicidade === "anual" ? "Anual" : "Mensal"}
                            </Badge>
                          )}
                          {isDesobrigada && (
                            <Badge variant="secondary" className="text-xs">
                              <Ban className="h-3 w-3 mr-1" />
                              Desobrigada
                            </Badge>
                          )}
                          {execution && getSubtasksForObligation(obligation.id).length > 0 && (
                            <Badge variant="outline" className={`text-xs ${
                              getSubtasksForObligation(obligation.id).filter(st => st.required).every(st => isSubtaskCompleted(execution.id, st.id))
                                ? "bg-green-500/10 text-green-700 border-green-500/30"
                                : "bg-amber-500/10 text-amber-700 border-amber-500/30"
                            }`}>
                              {getSubtasksForObligation(obligation.id).filter(st => isSubtaskCompleted(execution.id, st.id)).length}/{getSubtasksForObligation(obligation.id).length} tarefas
                            </Badge>
                          )}
                        </div>
                        {obligation?.descricao && (
                          <p className="text-xs text-muted-foreground truncate">
                            {obligation.descricao}
                          </p>
                        )}
                        {ob.observacao && (
                          <p className="text-xs text-muted-foreground mt-1 italic">
                            Obs: {ob.observacao}
                          </p>
                        )}
                        {hasFile && execution?.arquivo_nome && (
                          <p className="text-xs text-muted-foreground mt-1">
                            Arquivo: {execution.arquivo_nome}
                          </p>
                        )}

                        {/* Subtasks for this obligation */}
                        <div className="mt-2 space-y-1">
                          {getSubtasksForObligation(obligation.id).map(st => (
                            <div key={st.id} className="flex items-center gap-2">
                              <Checkbox 
                                id={`st-${st.id}`}
                                checked={execution ? isSubtaskCompleted(execution.id, st.id) : false}
                                onCheckedChange={(checked) => {
                                  toggleSubtaskMutation.mutate({
                                    executionId: execution?.id,
                                    obligationId: obligation.id,
                                    subtaskId: st.id,
                                    concluido: !!checked
                                  });
                                }}
                                className="h-3.5 w-3.5"
                              />
                              <label 
                                htmlFor={`st-${st.id}`}
                                className={`text-xs cursor-pointer ${execution && isSubtaskCompleted(execution.id, st.id) ? 'text-muted-foreground line-through' : ''}`}
                              >
                                {st.nome}
                                {st.required && <span className="text-red-500 ml-1" title="Obrigatória">*</span>}
                              </label>
                            </div>
                          ))}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-1 flex-wrap justify-end">
                      {obligation?.vencimento_padrao && (
                        <Badge variant="outline" className="text-xs">
                          Dia {obligation.vencimento_padrao}
                        </Badge>
                      )}

                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => copyDirectory(diretorioObrigacoes || "", "Diretório de Obrigações")}
                        title="Copiar diretório de obrigações"
                      >
                        <Copy className="h-3 w-3" />
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={openExplorer}
                        title="Abrir Explorador"
                      >
                        <FolderOpen className="h-3 w-3" />
                      </Button>

                      {isDesobrigada ? (
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => markAsDesobrigadaMutation.mutate({ obligationId: obligation?.id, desobrigada: false })}
                          disabled={markAsDesobrigadaMutation.isPending}
                          title="Remover status de desobrigada"
                        >
                          <X className="h-3 w-3 mr-1" />
                          Desfazer
                        </Button>
                      ) : hasFile ? (
                        <>
                          <Badge variant="default" className="bg-green-600 text-xs">
                            <CheckCircle className="h-3 w-3 mr-1" />
                            Concluída
                          </Badge>
                          <Button
                            size="sm"
                            variant="outline"
                            className="text-blue-600 border-blue-600"
                            onClick={() => openMedia(execution?.arquivo_url!)}
                          >
                            <ExternalLink className="h-3 w-3 mr-1" />
                            Ver
                          </Button>
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() => handleOpenLinkDialog(obligation, execution)}
                          >
                            <LinkIcon className="h-3 w-3" />
                          </Button>
                          <Button
                            size="sm"
                            variant="ghost"
                            className="text-destructive"
                            onClick={() => removeFileMutation.mutate(obligation?.id)}
                            disabled={removeFileMutation.isPending}
                          >
                            <X className="h-3 w-3" />
                          </Button>
                        </>
                      ) : (
                        <>
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => handleOpenLinkDialog(obligation, execution)}
                          >
                            <LinkIcon className="h-3 w-3 mr-1" />
                            Anexar Link
                          </Button>
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() => markAsDesobrigadaMutation.mutate({ obligationId: obligation?.id, desobrigada: true })}
                            disabled={markAsDesobrigadaMutation.isPending}
                            title="Marcar como desobrigada neste mês"
                          >
                            <Ban className="h-3 w-3" />
                          </Button>
                        </>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </CollapsibleContent>
        </div>
      </Collapsible>

      {/* Link Dialog */}
      <Dialog open={linkDialog.open} onOpenChange={(open) => !open && setLinkDialog({ ...linkDialog, open: false })}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Anexar Link - {linkDialog.obligationName}</DialogTitle>
          </DialogHeader>
          <div className="space-y-4 py-4">
            {/* Input escondido para abrir explorador */}
            <input
              type="file"
              ref={fileInputRef}
              className="hidden"
              onChange={() => {}}
            />
            
            {/* Botões para diretório de obrigações */}
            <div className="flex gap-2">
              {diretorioObrigacoes && (
                <Button
                  variant="outline"
                  className="flex-1"
                  onClick={() => copyDirectory(diretorioObrigacoes, "Diretório de Obrigações")}
                >
                  <Copy className="h-4 w-4 mr-2" />
                  Copiar Diretório
                </Button>
              )}
              <Button
                variant="outline"
                className={diretorioObrigacoes ? "" : "w-full"}
                onClick={openExplorer}
              >
                <FolderOpen className="h-4 w-4 mr-2" />
                Abrir Explorador
              </Button>
            </div>

            <div className="space-y-2">
              <Label htmlFor="arquivo-url">Link do arquivo (Google Drive, OneDrive, etc.)</Label>
              <div className="flex gap-2">
                <Input
                  id="arquivo-url"
                  placeholder="https://..."
                  value={linkDialog.currentUrl}
                  onChange={(e) => setLinkDialog({ ...linkDialog, currentUrl: e.target.value })}
                  className="flex-1"
                />
                <FileUploadButton
                  companyId={companyId}
                  subfolder={`fiscal/obrigacoes/${linkDialog.obligationCode || "geral"}`}
                  label="Upload"
                  onUploaded={(url, name) =>
                    setLinkDialog((prev) => ({
                      ...prev,
                      currentUrl: url,
                      currentNome: prev.currentNome || name,
                    }))
                  }
                />
              </div>
              <p className="text-xs text-muted-foreground">
                Cole o link do documento ou faça upload do arquivo
              </p>
            </div>
            <div className="space-y-2">
              <Label htmlFor="arquivo-nome">Nome do arquivo (opcional)</Label>
              <Input
                id="arquivo-nome"
                placeholder="Ex: DASN-SIMEI 2025"
                value={linkDialog.currentNome}
                onChange={(e) => setLinkDialog({ ...linkDialog, currentNome: e.target.value })}
              />
            </div>

            {/* Campos específicos para DIEF */}
            {linkDialog.obligationCode === "DIEF" && (
              <>
                {/* Mostrar dados do mês anterior como referência */}
                {previousDiefData && (
                  <div className="p-3 bg-muted rounded-lg space-y-2">
                    <p className="text-sm font-medium text-muted-foreground">
                      Referência do mês anterior ({(previousDiefData.competence as any)?.ano_mes}):
                    </p>
                    <div className="space-y-1.5">
                      <div className="text-sm">
                        <span className="text-muted-foreground">Protocolo: </span>
                        <button
                          type="button"
                          className="inline-flex items-center gap-1 bg-background hover:bg-accent px-2 py-0.5 rounded text-xs font-mono cursor-pointer transition-colors"
                          onClick={() => {
                            if (previousDiefData.declaracao_protocolo) {
                              navigator.clipboard.writeText(previousDiefData.declaracao_protocolo);
                              toast.success("Protocolo copiado!");
                            }
                          }}
                          title="Clique para copiar"
                        >
                          {previousDiefData.declaracao_protocolo}
                          <Copy className="h-3 w-3 text-muted-foreground" />
                        </button>
                      </div>
                      {previousDiefData.declaracao_chave && (
                        <div className="text-sm">
                          <span className="text-muted-foreground">Chave: </span>
                          <button
                            type="button"
                            className="inline-flex items-center gap-1 bg-background hover:bg-accent px-2 py-0.5 rounded text-xs font-mono cursor-pointer transition-colors max-w-full"
                            onClick={() => {
                              if (previousDiefData.declaracao_chave) {
                                navigator.clipboard.writeText(previousDiefData.declaracao_chave);
                                toast.success("Chave copiada!");
                              }
                            }}
                            title="Clique para copiar"
                          >
                            <span className="truncate max-w-[200px]">{previousDiefData.declaracao_chave}</span>
                            <Copy className="h-3 w-3 text-muted-foreground shrink-0" />
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                )}

                <div className="space-y-2">
                  <Label htmlFor="protocolo">Protocolo da DIEF</Label>
                  <Input
                    id="protocolo"
                    placeholder="Ex: 2025.12345"
                    value={linkDialog.currentProtocolo}
                    onChange={(e) => setLinkDialog({ ...linkDialog, currentProtocolo: e.target.value })}
                  />
                  <p className="text-xs text-muted-foreground">
                    Informe o protocolo para usar como referência no próximo mês
                  </p>
                </div>
                <div className="space-y-2">
                  <Label htmlFor="chave">Chave da DIEF</Label>
                  <Input
                    id="chave"
                    placeholder="Ex: ABC123..."
                    value={linkDialog.currentChave}
                    onChange={(e) => setLinkDialog({ ...linkDialog, currentChave: e.target.value })}
                  />
                  <p className="text-xs text-muted-foreground">
                    Informe a chave de acesso da declaração
                  </p>
                </div>
              </>
            )}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setLinkDialog({ ...linkDialog, open: false })}>
              Cancelar
            </Button>
            <Button 
              onClick={handleSaveLink}
              disabled={updateExecutionFileMutation.isPending || !linkDialog.currentUrl}
            >
              {updateExecutionFileMutation.isPending ? "Salvando..." : "Salvar"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
