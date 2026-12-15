import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible";
import {
  FileSpreadsheet,
  Check,
  Clock,
  ChevronDown,
  ChevronRight,
  Mail,
  FolderOpen,
  BarChart3,
  Loader2,
} from "lucide-react";
import { toast } from "sonner";

interface FinanceiroExtratoWorkflowProps {
  companyId: string;
  companyName: string;
  competencia: string;
  onOpenAnalyzer: () => void;
}

interface Task {
  id: string;
  code: string;
  name: string;
  description: string;
}

interface ExtratoExecution {
  id: string;
  task_code: string;
  status: string;
  concluido_em: string | null;
}

const EXTRATO_TASKS: Task[] = [
  {
    id: "solicitar",
    code: "SOLICITAR_EXTRATO",
    name: "Solicitar extrato bancário",
    description: "Enviar solicitação de extrato para o cliente",
  },
  {
    id: "salvar",
    code: "SALVAR_EXTRATO",
    name: "Salvar extrato na pasta",
    description: "Salvar o extrato recebido na pasta da empresa",
  },
  {
    id: "conferir",
    code: "CONFERIR_EXTRATO",
    name: "Conferir extrato",
    description: "Verificar se o extrato corresponde ao mês correto",
  },
  {
    id: "analisar",
    code: "ANALISAR_EXTRATO",
    name: "Analisar extrato bancário",
    description: "Categorizar transações e lançar no financeiro",
  },
];

export function FinanceiroExtratoWorkflow({
  companyId,
  companyName,
  competencia,
  onOpenAnalyzer,
}: FinanceiroExtratoWorkflowProps) {
  const queryClient = useQueryClient();
  const [isOpen, setIsOpen] = useState(true);

  // Fetch competence ID
  const { data: competenceData } = useQuery({
    queryKey: ["competence-by-anomes", competencia],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("competences")
        .select("id")
        .eq("ano_mes", competencia)
        .maybeSingle();
      if (error) throw error;
      return data;
    },
  });

  // Fetch executions for this company and competence
  const { data: executions = [], isLoading } = useQuery({
    queryKey: ["financeiro-extrato-executions", companyId, competenceData?.id],
    queryFn: async (): Promise<ExtratoExecution[]> => {
      if (!competenceData?.id) return [];
      
      try {
        const result = await supabase
          .from("financeiro_extrato_executions" as any)
          .select("*")
          .eq("company_id", companyId)
          .eq("competence_id", competenceData.id);
        
        if (result.error) {
          console.log("Extrato executions error:", result.error.message);
          return [];
        }
        return (result.data || []) as unknown as ExtratoExecution[];
      } catch (err) {
        console.log("Extrato executions fetch failed:", err);
        return [];
      }
    },
    enabled: !!competenceData?.id,
  });

  // Check if has analyzed transactions
  const { data: hasAnalyzedData } = useQuery({
    queryKey: ["financeiro-has-analyzed", companyId, competencia],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("company_financial_transactions")
        .select("id")
        .eq("company_id", companyId)
        .eq("competencia", competencia)
        .eq("origem", "fiscal_extrato")
        .limit(1);
      
      if (error) throw error;
      return (data?.length || 0) > 0;
    },
  });

  // Update execution mutation
  const updateMutation = useMutation({
    mutationFn: async ({ taskCode, status }: { taskCode: string; status: string }) => {
      if (!competenceData?.id) throw new Error("Competência não encontrada");

      const existing = executions.find((e) => e.task_code === taskCode);

      if (existing) {
        const { error } = await supabase
          .from("financeiro_extrato_executions" as any)
          .update({
            status,
            concluido_em: status === "concluido" ? new Date().toISOString() : null,
          })
          .eq("id", existing.id);
        if (error) throw error;
      } else {
        const { error } = await supabase
          .from("financeiro_extrato_executions" as any)
          .insert({
            company_id: companyId,
            competence_id: competenceData.id,
            task_code: taskCode,
            status,
            concluido_em: status === "concluido" ? new Date().toISOString() : null,
          });
        if (error) throw error;
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["financeiro-extrato-executions"] });
      toast.success("Tarefa atualizada!");
    },
    onError: (error) => {
      console.error("Error updating execution:", error);
      toast.error("Erro ao atualizar tarefa");
    },
  });

  const getTaskStatus = (taskCode: string): string => {
    // Special case for ANALISAR - check if has transactions
    if (taskCode === "ANALISAR_EXTRATO" && hasAnalyzedData) {
      return "concluido";
    }
    const exec = executions.find((e) => e.task_code === taskCode);
    return exec?.status || "pendente";
  };

  const completedCount = EXTRATO_TASKS.filter(
    (task) => getTaskStatus(task.code) === "concluido"
  ).length;

  const progress = Math.round((completedCount / EXTRATO_TASKS.length) * 100);
  const isStageComplete = completedCount === EXTRATO_TASKS.length;

  const handleTaskAction = (task: Task) => {
    if (task.code === "ANALISAR_EXTRATO") {
      onOpenAnalyzer();
    } else {
      const status = getTaskStatus(task.code);
      updateMutation.mutate({
        taskCode: task.code,
        status: status === "concluido" ? "pendente" : "concluido",
      });
    }
  };

  if (isLoading) {
    return (
      <Card>
        <CardContent className="flex items-center justify-center py-8">
          <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
        </CardContent>
      </Card>
    );
  }

  return (
    <Card>
      <Collapsible open={isOpen} onOpenChange={setIsOpen}>
        <CollapsibleTrigger asChild>
          <CardHeader className="cursor-pointer hover:bg-muted/50 transition-colors">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div
                  className={`w-10 h-10 rounded-full flex items-center justify-center ${
                    isStageComplete
                      ? "bg-green-600 text-white"
                      : "bg-primary/10 text-primary"
                  }`}
                >
                  {isStageComplete ? (
                    <Check className="h-5 w-5" />
                  ) : (
                    <FileSpreadsheet className="h-5 w-5" />
                  )}
                </div>
                <div>
                  <CardTitle className="text-lg flex items-center gap-2">
                    Extrato Bancário
                    {isStageComplete && (
                      <Badge variant="default" className="bg-green-600">
                        Concluído
                      </Badge>
                    )}
                  </CardTitle>
                  <p className="text-sm text-muted-foreground">
                    Coleta e análise do extrato bancário
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-4">
                <div className="flex items-center gap-2 text-sm text-muted-foreground">
                  <Progress value={progress} className="w-24 h-2" />
                  <span>
                    {completedCount}/{EXTRATO_TASKS.length}
                  </span>
                </div>
                {isOpen ? (
                  <ChevronDown className="h-5 w-5 text-muted-foreground" />
                ) : (
                  <ChevronRight className="h-5 w-5 text-muted-foreground" />
                )}
              </div>
            </div>
          </CardHeader>
        </CollapsibleTrigger>

        <CollapsibleContent>
          <CardContent className="pt-0">
            <div className="divide-y rounded-lg border">
              {EXTRATO_TASKS.map((task, index) => {
                const status = getTaskStatus(task.code);
                const isCompleted = status === "concluido";

                return (
                  <div
                    key={task.id}
                    className={`flex items-center gap-4 p-4 transition-colors ${
                      isCompleted ? "bg-green-500/5" : "hover:bg-muted/30"
                    }`}
                  >
                    <div
                      className={`flex items-center justify-center w-6 h-6 rounded-full text-xs font-medium ${
                        isCompleted
                          ? "bg-green-600 text-white"
                          : "bg-muted text-muted-foreground"
                      }`}
                    >
                      {isCompleted ? <Check className="h-3 w-3" /> : index + 1}
                    </div>

                    <div className="flex-1 min-w-0">
                      <div className="font-medium text-sm">{task.name}</div>
                      <p className="text-xs text-muted-foreground truncate">
                        {task.description}
                      </p>
                    </div>

                    <div className="flex items-center gap-2">
                      {/* Task-specific icons */}
                      {task.code === "SOLICITAR_EXTRATO" && (
                        <Mail className="h-4 w-4 text-muted-foreground" />
                      )}
                      {task.code === "SALVAR_EXTRATO" && (
                        <FolderOpen className="h-4 w-4 text-muted-foreground" />
                      )}
                      {task.code === "ANALISAR_EXTRATO" && (
                        <BarChart3 className="h-4 w-4 text-muted-foreground" />
                      )}

                      {isCompleted ? (
                        <>
                          <Badge variant="default" className="bg-green-600 text-xs">
                            <Check className="h-3 w-3 mr-1" />
                            Concluído
                          </Badge>
                          {task.code !== "ANALISAR_EXTRATO" && (
                            <Button
                              size="sm"
                              variant="ghost"
                              onClick={() => handleTaskAction(task)}
                              disabled={updateMutation.isPending}
                            >
                              Desfazer
                            </Button>
                          )}
                        </>
                      ) : (
                        <>
                          <Badge variant="outline" className="text-xs">
                            <Clock className="h-3 w-3 mr-1" />
                            Pendente
                          </Badge>
                          <Button
                            size="sm"
                            className="btn-gold"
                            onClick={() => handleTaskAction(task)}
                            disabled={updateMutation.isPending}
                          >
                            {task.code === "ANALISAR_EXTRATO" ? (
                              <>
                                <BarChart3 className="h-3 w-3 mr-1" />
                                Analisar
                              </>
                            ) : (
                              <>
                                <Check className="h-3 w-3 mr-1" />
                                Concluir
                              </>
                            )}
                          </Button>
                        </>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </CardContent>
        </CollapsibleContent>
      </Collapsible>
    </Card>
  );
}

export default FinanceiroExtratoWorkflow;
