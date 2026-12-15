import { useState, useEffect } from "react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Check, Clock, Loader2 } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useMutation, useQueryClient, useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import { useFiscalToFinanceiro } from "@/hooks/useFiscalToFinanceiro";

interface ConferirExtratoSubstageProps {
  companyId: string;
  competenceId: string;
  substageId: string;
  substageName: string;
  execution?: {
    id: string;
    status: string;
    faturamento_extrato?: number | null;
    observacao?: string | null;
  };
  index: number;
}

const formatCurrency = (value: number): string => {
  return new Intl.NumberFormat("pt-BR", {
    style: "currency",
    currency: "BRL",
  }).format(value);
};

const parseCurrency = (value: string): number => {
  const cleaned = value.replace(/[^\d,.-]/g, "").replace(",", ".");
  return parseFloat(cleaned) || 0;
};

export function ConferirExtratoSubstage({
  companyId,
  competenceId,
  substageId,
  substageName,
  execution,
  index,
}: ConferirExtratoSubstageProps) {
  const queryClient = useQueryClient();
  const { syncExtratoTransaction, removeTransactions, isLoading: isSyncing } = useFiscalToFinanceiro();
  const [faturamentoRaw, setFaturamentoRaw] = useState<string>("");
  const [isFocused, setIsFocused] = useState(false);

  const isCompleted = execution?.status === "concluido";

  // Fetch competence to get ano_mes
  const { data: competence } = useQuery({
    queryKey: ["competence", competenceId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("competences")
        .select("ano_mes")
        .eq("id", competenceId)
        .single();
      if (error) throw error;
      return data;
    },
    enabled: !!competenceId,
  });

  useEffect(() => {
    if (execution?.faturamento_extrato && !isFocused) {
      setFaturamentoRaw(execution.faturamento_extrato.toString().replace(".", ","));
    }
  }, [execution?.faturamento_extrato, isFocused]);

  const handleFaturamentoChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    // Allow only digits and comma
    const value = e.target.value.replace(/[^\d,]/g, "");
    setFaturamentoRaw(value);
  };

  const handleFaturamentoBlur = () => {
    setIsFocused(false);
    if (faturamentoRaw) {
      const numericValue = parseCurrency(faturamentoRaw);
      if (numericValue > 0) {
        setFaturamentoRaw(numericValue.toString().replace(".", ","));
      }
    }
  };

  const getDisplayValue = (): string => {
    if (isFocused) return faturamentoRaw;
    if (!faturamentoRaw) return "";
    const numericValue = parseCurrency(faturamentoRaw);
    return numericValue > 0 ? formatCurrency(numericValue) : "";
  };

  const updateMutation = useMutation({
    mutationFn: async ({
      status,
      faturamentoExtrato,
    }: {
      status: string;
      faturamentoExtrato: number | null;
    }) => {
      let executionId = execution?.id;

      if (executionId) {
        const { error } = await supabase
          .from("fiscal_workflow_executions")
          .update({
            status,
            faturamento_extrato: faturamentoExtrato,
            concluido_em: status === "concluido" ? new Date().toISOString() : null,
          })
          .eq("id", executionId);

        if (error) throw error;
      } else {
        const { data: inserted, error } = await supabase
          .from("fiscal_workflow_executions")
          .insert({
            company_id: companyId,
            competence_id: competenceId,
            substage_id: substageId,
            status,
            faturamento_extrato: faturamentoExtrato,
            concluido_em: status === "concluido" ? new Date().toISOString() : null,
          })
          .select("id")
          .single();

        if (error) throw error;
        executionId = inserted.id;
      }

      return { executionId, status, faturamentoExtrato };
    },
    onSuccess: async (result) => {
      queryClient.invalidateQueries({ queryKey: ["fiscal-workflow-executions", companyId, competenceId] });

      // Sync with financial module
      if (competence?.ano_mes && result.executionId) {
        try {
          if (result.status === "concluido" && result.faturamentoExtrato) {
            await syncExtratoTransaction(
              companyId,
              competence.ano_mes,
              result.executionId,
              result.faturamentoExtrato
            );
            toast.success("Atualizado e sincronizado com o financeiro!");
          } else if (result.status === "pendente") {
            await removeTransactions(companyId, result.executionId, ["fiscal_extrato_faturamento"]);
            toast.success("Status atualizado e lançamento financeiro removido!");
          } else {
            toast.success("Atualizado com sucesso!");
          }
        } catch (error) {
          console.error("Error syncing with financeiro:", error);
          toast.warning("Atualizado, mas houve erro ao sincronizar com financeiro");
        }
      } else {
        toast.success("Atualizado com sucesso!");
      }
    },
    onError: (error) => {
      console.error("Error updating execution:", error);
      toast.error("Erro ao atualizar");
    },
  });

  const handleComplete = () => {
    const numericValue = parseCurrency(faturamentoRaw);
    updateMutation.mutate({
      status: "concluido",
      faturamentoExtrato: numericValue > 0 ? numericValue : null,
    });
  };

  const handleUndo = () => {
    updateMutation.mutate({
      status: "pendente",
      faturamentoExtrato: null,
    });
    setFaturamentoRaw("");
  };

  const isPending = updateMutation.isPending || isSyncing;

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
          Faturamento mensal - PGDAS
        </p>
      </div>

      <div className="flex items-center gap-4">
        {/* Billing amount input */}
        <div className="flex items-center gap-2">
          <Input
            placeholder="Ex: 15000,00"
            value={getDisplayValue()}
            onChange={handleFaturamentoChange}
            onFocus={() => setIsFocused(true)}
            onBlur={handleFaturamentoBlur}
            className="w-40 h-8 text-sm"
            disabled={isCompleted || isPending}
          />
        </div>

        {isCompleted ? (
          <>
            <Badge variant="default" className="bg-green-600 text-xs">
              <Check className="h-3 w-3 mr-1" />
              Concluído
            </Badge>
            {execution?.faturamento_extrato && execution.faturamento_extrato > 0 && (
              <Badge variant="outline" className="text-xs">
                {formatCurrency(execution.faturamento_extrato)}
              </Badge>
            )}
            <Button
              size="sm"
              variant="ghost"
              onClick={handleUndo}
              disabled={isPending}
            >
              {isPending && <Loader2 className="h-3 w-3 mr-1 animate-spin" />}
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
              disabled={isPending}
            >
              {isPending ? (
                <Loader2 className="h-3 w-3 mr-1 animate-spin" />
              ) : (
                <Check className="h-3 w-3 mr-1" />
              )}
              Concluir
            </Button>
          </>
        )}
      </div>
    </div>
  );
}
