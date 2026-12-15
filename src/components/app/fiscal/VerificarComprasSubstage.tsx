import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Check, Clock } from "lucide-react";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import { supabase } from "@/integrations/supabase/client";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

interface VerificarComprasSubstageProps {
  companyId: string;
  competenceId: string;
  substageId: string;
  substageName: string;
  execution?: {
    id: string;
    status: string;
    houve_compra_fora_estado?: boolean | null;
    observacao?: string | null;
  };
  index: number;
}

export function VerificarComprasSubstage({
  companyId,
  competenceId,
  substageId,
  substageName,
  execution,
  index,
}: VerificarComprasSubstageProps) {
  const queryClient = useQueryClient();
  const [houveCompraFora, setHouveCompraFora] = useState<boolean>(
    execution?.houve_compra_fora_estado ?? false
  );

  const isCompleted = execution?.status === "concluido";

  const updateMutation = useMutation({
    mutationFn: async ({
      status,
      houveCompraForaEstado,
    }: {
      status: string;
      houveCompraForaEstado: boolean | null;
    }) => {
      if (execution?.id) {
        const { error } = await supabase
          .from("fiscal_workflow_executions")
          .update({
            status,
            houve_compra_fora_estado: houveCompraForaEstado,
            concluido_em: status === "concluido" ? new Date().toISOString() : null,
          })
          .eq("id", execution.id);

        if (error) throw error;
      } else {
        const { error } = await supabase
          .from("fiscal_workflow_executions")
          .insert({
            company_id: companyId,
            competence_id: competenceId,
            substage_id: substageId,
            status,
            houve_compra_fora_estado: houveCompraForaEstado,
            concluido_em: status === "concluido" ? new Date().toISOString() : null,
          });

        if (error) throw error;
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["fiscal-workflow-executions", companyId, competenceId] });
      toast.success("Atualizado com sucesso!");
    },
    onError: (error) => {
      console.error("Error updating execution:", error);
      toast.error("Erro ao atualizar");
    },
  });

  const handleComplete = () => {
    updateMutation.mutate({
      status: "concluido",
      houveCompraForaEstado: houveCompraFora,
    });
  };

  const handleUndo = () => {
    updateMutation.mutate({
      status: "pendente",
      houveCompraForaEstado: null,
    });
    setHouveCompraFora(false);
  };

  return (
    <div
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
        <div className="font-medium text-sm">{substageName}</div>
        <p className="text-xs text-muted-foreground">
          Verificar se houve compra dentro do estado
        </p>
      </div>

      <div className="flex items-center gap-4">
        {/* Toggle for out-of-state purchase */}
        <div className="flex items-center gap-2">
          <Switch
            id="compra-fora-estado"
            checked={houveCompraFora}
            onCheckedChange={setHouveCompraFora}
            disabled={isCompleted || updateMutation.isPending}
          />
          <Label
            htmlFor="compra-fora-estado"
            className={`text-xs whitespace-nowrap ${
              houveCompraFora ? "text-amber-600 font-medium" : "text-muted-foreground"
            }`}
          >
            {houveCompraFora ? "Houve compra fora do estado" : "Compra fora do estado?"}
          </Label>
        </div>

        {isCompleted ? (
          <>
            <Badge variant="default" className="bg-green-600 text-xs">
              <Check className="h-3 w-3 mr-1" />
              Concluído
            </Badge>
            {execution?.houve_compra_fora_estado && (
              <Badge variant="outline" className="text-amber-600 border-amber-600 text-xs">
                Compra fora
              </Badge>
            )}
            <Button
              size="sm"
              variant="ghost"
              onClick={handleUndo}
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
              onClick={handleComplete}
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
}
