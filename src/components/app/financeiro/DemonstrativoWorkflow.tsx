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
  FileCheck,
  Check,
  Clock,
  ChevronDown,
  ChevronRight,
  Calculator,
  FileText,
  Send,
  Loader2,
} from "lucide-react";
import { toast } from "sonner";

interface DemonstrativoWorkflowProps {
  companyId: string;
  companyName: string;
  competencia: string;
}

interface Task {
  id: string;
  code: string;
  name: string;
  description: string;
}

const DEMONSTRATIVO_TASKS: Task[] = [
  {
    id: "levantar",
    code: "DEMO_LEVANTAR_DADOS",
    name: "Levantar dados financeiros",
    description: "Reunir receitas, despesas e movimentações do período",
  },
  {
    id: "elaborar",
    code: "DEMO_ELABORAR",
    name: "Elaborar demonstrativo",
    description: "Montar o demonstrativo de resultados (DRE simplificado)",
  },
  {
    id: "revisar",
    code: "DEMO_REVISAR",
    name: "Revisar demonstrativo",
    description: "Conferir valores e consistência dos dados apresentados",
  },
  {
    id: "enviar",
    code: "DEMO_ENVIAR",
    name: "Enviar ao cliente",
    description: "Disponibilizar o demonstrativo financeiro para o cliente",
  },
];

export function DemonstrativoWorkflow({
  companyId,
  companyName,
  competencia,
}: DemonstrativoWorkflowProps) {
  const queryClient = useQueryClient();
  const [isOpen, setIsOpen] = useState(true);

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

  const { data: executions = [], isLoading } = useQuery({
    queryKey: ["financeiro-demonstrativo-executions", companyId, competenceData?.id],
    queryFn: async () => {
      if (!competenceData?.id) return [];
      try {
        const result = await supabase
          .from("financeiro_extrato_executions" as any)
          .select("*")
          .eq("company_id", companyId)
          .eq("competence_id", competenceData.id)
          .like("task_code", "DEMO_%");
        if (result.error) return [];
        return (result.data || []) as any[];
      } catch {
        return [];
      }
    },
    enabled: !!competenceData?.id,
  });

  const updateMutation = useMutation({
    mutationFn: async ({ taskCode, status }: { taskCode: string; status: string }) => {
      if (!competenceData?.id) throw new Error("Competência não encontrada");
      const existing = executions.find((e: any) => e.task_code === taskCode);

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
      queryClient.invalidateQueries({ queryKey: ["financeiro-demonstrativo-executions"] });
      toast.success("Tarefa atualizada!");
    },
    onError: () => {
      toast.error("Erro ao atualizar tarefa");
    },
  });

  const getTaskStatus = (taskCode: string): string => {
    const exec = executions.find((e: any) => e.task_code === taskCode);
    return exec?.status || "pendente";
  };

  const completedCount = DEMONSTRATIVO_TASKS.filter(
    (task) => getTaskStatus(task.code) === "concluido"
  ).length;

  const progress = Math.round((completedCount / DEMONSTRATIVO_TASKS.length) * 100);
  const isStageComplete = completedCount === DEMONSTRATIVO_TASKS.length;

  const getTaskIcon = (code: string) => {
    switch (code) {
      case "DEMO_LEVANTAR_DADOS": return <Calculator className="h-4 w-4 text-muted-foreground" />;
      case "DEMO_ELABORAR": return <FileText className="h-4 w-4 text-muted-foreground" />;
      case "DEMO_REVISAR": return <FileCheck className="h-4 w-4 text-muted-foreground" />;
      case "DEMO_ENVIAR": return <Send className="h-4 w-4 text-muted-foreground" />;
      default: return null;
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
                    <FileCheck className="h-5 w-5" />
                  )}
                </div>
                <div>
                  <CardTitle className="text-lg flex items-center gap-2">
                    Gerar Demonstrativo Financeiro
                    {isStageComplete && (
                      <Badge variant="default" className="bg-green-600">
                        Concluído
                      </Badge>
                    )}
                  </CardTitle>
                  <p className="text-sm text-muted-foreground">
                    Elaboração e envio do demonstrativo de resultados
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-4">
                <div className="flex items-center gap-2 text-sm text-muted-foreground">
                  <Progress value={progress} className="w-24 h-2" />
                  <span>
                    {completedCount}/{DEMONSTRATIVO_TASKS.length}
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
              {DEMONSTRATIVO_TASKS.map((task, index) => {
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
                      {getTaskIcon(task.code)}

                      {isCompleted ? (
                        <>
                          <Badge variant="default" className="bg-green-600 text-xs">
                            <Check className="h-3 w-3 mr-1" />
                            Concluído
                          </Badge>
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() =>
                              updateMutation.mutate({ taskCode: task.code, status: "pendente" })
                            }
                            disabled={updateMutation.isPending}
                          >
                            Desfazer
                          </Button>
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
                            onClick={() =>
                              updateMutation.mutate({ taskCode: task.code, status: "concluido" })
                            }
                            disabled={updateMutation.isPending}
                          >
                            <Check className="h-3 w-3 mr-1" />
                            Concluir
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

export default DemonstrativoWorkflow;
