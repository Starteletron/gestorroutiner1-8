import { useState, useEffect } from "react";
import { useMutation, useQueryClient, useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Check, Clock, Copy, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { useFiscalToFinanceiro } from "@/hooks/useFiscalToFinanceiro";

interface NfeNfceSubstageProps {
  companyId: string;
  competenceId: string;
  substageId: string;
  substageCode: string; // BAIXAR_XML_NFE or BAIXAR_XML_NFCE
  substageName: string;
  execution?: {
    id: string;
    status: string;
    valor_entradas?: number | null;
    valor_saidas?: number | null;
    valor_imobilizado?: number | null;
    valor_comercializacao?: number | null;
    descricao_compras?: string | null;
    observacao?: string | null;
  };
  diretorioRaiz?: string | null;
  diretorioEntradas?: string | null;
  diretorioSaidas?: string | null;
  index: number;
}

export function NfeNfceSubstage({
  companyId,
  competenceId,
  substageId,
  substageCode,
  substageName,
  execution,
  diretorioRaiz,
  diretorioEntradas,
  diretorioSaidas,
  index,
}: NfeNfceSubstageProps) {
  const queryClient = useQueryClient();
  const { syncNfeTransactions, syncNfceTransactions, removeTransactions, isLoading: isSyncing } = useFiscalToFinanceiro();
  const isCompleted = execution?.status === "concluido";

  const [valorEntradas, setValorEntradas] = useState<string>("");
  const [valorSaidas, setValorSaidas] = useState<string>("");
  const [valorImobilizado, setValorImobilizado] = useState<string>("");
  const [valorComercializacao, setValorComercializacao] = useState<string>("");
  const [descricaoCompras, setDescricaoCompras] = useState<string>("");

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
    if (execution?.valor_entradas != null) {
      setValorEntradas(
        execution.valor_entradas.toLocaleString("pt-BR", {
          minimumFractionDigits: 2,
          maximumFractionDigits: 2,
        })
      );
    }
    if (execution?.valor_saidas != null) {
      setValorSaidas(
        execution.valor_saidas.toLocaleString("pt-BR", {
          minimumFractionDigits: 2,
          maximumFractionDigits: 2,
        })
      );
    }
    if (execution?.valor_imobilizado != null) {
      setValorImobilizado(
        execution.valor_imobilizado.toLocaleString("pt-BR", {
          minimumFractionDigits: 2,
          maximumFractionDigits: 2,
        })
      );
    }
    if (execution?.valor_comercializacao != null) {
      setValorComercializacao(
        execution.valor_comercializacao.toLocaleString("pt-BR", {
          minimumFractionDigits: 2,
          maximumFractionDigits: 2,
        })
      );
    }
    if (execution?.descricao_compras) {
      setDescricaoCompras(execution.descricao_compras);
    }
  }, [execution]);

  const parseCurrency = (value: string): number | null => {
    if (!value || value.trim() === "") return null;
    const cleaned = value
      .replace(/R\$\s?/g, "")
      .replace(/\s/g, "")
      .replace(/\./g, "")
      .replace(",", ".");
    const parsed = parseFloat(cleaned);
    return isNaN(parsed) ? null : parsed;
  };

  const updateMutation = useMutation({
    mutationFn: async (data: {
      status: string;
      valor_entradas?: number | null;
      valor_saidas?: number | null;
      valor_imobilizado?: number | null;
      valor_comercializacao?: number | null;
      descricao_compras?: string | null;
    }) => {
      let executionId = execution?.id;

      if (executionId) {
        const { error } = await supabase
          .from("fiscal_workflow_executions")
          .update({
            status: data.status,
            valor_entradas: data.valor_entradas,
            valor_saidas: data.valor_saidas,
            valor_imobilizado: data.valor_imobilizado,
            valor_comercializacao: data.valor_comercializacao,
            descricao_compras: data.descricao_compras,
            concluido_em: data.status === "concluido" ? new Date().toISOString() : null,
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
            status: data.status,
            valor_entradas: data.valor_entradas,
            valor_saidas: data.valor_saidas,
            valor_imobilizado: data.valor_imobilizado,
            valor_comercializacao: data.valor_comercializacao,
            descricao_compras: data.descricao_compras,
            concluido_em: data.status === "concluido" ? new Date().toISOString() : null,
          })
          .select("id")
          .single();
        if (error) throw error;
        executionId = inserted.id;
      }

      return { executionId, ...data };
    },
    onSuccess: async (result) => {
      queryClient.invalidateQueries({
        queryKey: ["fiscal-workflow-executions", companyId, competenceId],
      });

      // Sync with financial module
      if (competence?.ano_mes && result.executionId) {
        try {
          if (result.status === "concluido") {
            const isNfe = substageCode === "BAIXAR_XML_NFE";
            if (isNfe) {
              await syncNfeTransactions(
                companyId,
                competence.ano_mes,
                result.executionId,
                result.valor_entradas,
                result.valor_saidas,
                result.valor_imobilizado,
                result.valor_comercializacao,
                result.descricao_compras
              );
            } else {
              await syncNfceTransactions(
                companyId,
                competence.ano_mes,
                result.executionId,
                result.valor_saidas
              );
            }
            toast.success("Valores salvos e sincronizados com o financeiro!");
          } else {
            // Remove financial transactions when undoing
            const referenceTypes = substageCode === "BAIXAR_XML_NFE"
              ? ["fiscal_nfe_imobilizado", "fiscal_nfe_comercializacao", "fiscal_nfe_saidas"]
              : ["fiscal_nfce_saidas"];
            await removeTransactions(companyId, result.executionId, referenceTypes);
            toast.success("Status atualizado e lançamentos financeiros removidos!");
          }
        } catch (error) {
          console.error("Error syncing with financeiro:", error);
          toast.warning("Valores salvos, mas houve erro ao sincronizar com financeiro");
        }
      } else {
        toast.success("Valores salvos com sucesso!");
      }
    },
    onError: (error: any) => {
      toast.error("Erro ao salvar: " + error.message);
    },
  });

  const handleSave = () => {
    updateMutation.mutate({
      status: "concluido",
      valor_entradas: substageCode === "BAIXAR_XML_NFE" ? parseCurrency(valorEntradas) : null,
      valor_saidas: parseCurrency(valorSaidas),
      valor_imobilizado: substageCode === "BAIXAR_XML_NFE" ? parseCurrency(valorImobilizado) : null,
      valor_comercializacao: substageCode === "BAIXAR_XML_NFE" ? parseCurrency(valorComercializacao) : null,
      descricao_compras: substageCode === "BAIXAR_XML_NFE" && descricaoCompras.trim() ? descricaoCompras.trim() : null,
    });
  };

  const handleUndo = () => {
    updateMutation.mutate({
      status: "pendente",
      valor_entradas: substageCode === "BAIXAR_XML_NFE" ? parseCurrency(valorEntradas) : null,
      valor_saidas: parseCurrency(valorSaidas),
      valor_imobilizado: substageCode === "BAIXAR_XML_NFE" ? parseCurrency(valorImobilizado) : null,
      valor_comercializacao: substageCode === "BAIXAR_XML_NFE" ? parseCurrency(valorComercializacao) : null,
      descricao_compras: substageCode === "BAIXAR_XML_NFE" && descricaoCompras.trim() ? descricaoCompras.trim() : null,
    });
  };

  const isAbsolutePath = (p: string): boolean => {
    return /^[A-Za-z]:[\\/]/.test(p) || p.startsWith("\\\\");
  };

  const copyPath = async (path: string | null | undefined, label: string) => {
    if (!path) {
      toast.info("Diretório não configurado");
      return;
    }
    const fullPath = diretorioRaiz && !isAbsolutePath(path) 
      ? `${diretorioRaiz}\\${path}` 
      : path;
    try {
      await navigator.clipboard.writeText(fullPath);
      toast.success("Caminho copiado!", { description: label });
    } catch {
      toast.info("Caminho: " + fullPath);
    }
  };

  const isNfe = substageCode === "BAIXAR_XML_NFE";
  const isPending = updateMutation.isPending || isSyncing;

  return (
    <div
      className={`p-4 transition-colors ${
        isCompleted ? "bg-green-500/5" : "hover:bg-muted/30"
      }`}
    >
      <div className="flex items-start gap-4">
        <div
          className={`flex items-center justify-center w-6 h-6 rounded-full text-xs font-medium shrink-0 mt-1 ${
            isCompleted
              ? "bg-green-600 text-white"
              : "bg-muted text-muted-foreground"
          }`}
        >
          {isCompleted ? <Check className="h-3 w-3" /> : index + 1}
        </div>

        <div className="flex-1 space-y-3">
          <div className="flex items-center justify-between">
            <div className="font-medium text-sm">{substageName}</div>
            <div className="flex items-center gap-2">
              {isNfe && (
                <Button
                  size="sm"
                  variant="outline"
                  className="gap-1"
                  disabled={!diretorioEntradas}
                  onClick={() => copyPath(diretorioEntradas, "Entradas")}
                  title={
                    diretorioEntradas
                      ? "Copiar caminho de Entradas"
                      : "Configure o diretório no cadastro"
                  }
                >
                  <Copy className="h-3 w-3" />
                  Entradas
                </Button>
              )}
              <Button
                size="sm"
                variant="outline"
                className="gap-1"
                disabled={!diretorioSaidas}
                onClick={() => copyPath(diretorioSaidas, "Saídas")}
                title={
                  diretorioSaidas
                    ? "Copiar caminho de Saídas"
                    : "Configure o diretório no cadastro"
                }
              >
                <Copy className="h-3 w-3" />
                Saídas
              </Button>
            </div>
          </div>

          <div className="space-y-3">
            <div className="flex flex-wrap items-end gap-4">
              {isNfe && (
                <div className="space-y-1">
                  <Label className="text-xs text-muted-foreground">
                    Valor Entradas (R$)
                  </Label>
                  <Input
                    placeholder="0,00"
                    value={valorEntradas}
                    onChange={(e) => setValorEntradas(e.target.value)}
                    className="w-32 h-8 text-sm"
                  />
                </div>
              )}
              <div className="space-y-1">
                <Label className="text-xs text-muted-foreground">
                  Valor Saídas (R$)
                </Label>
                <Input
                  placeholder="0,00"
                  value={valorSaidas}
                  onChange={(e) => setValorSaidas(e.target.value)}
                  className="w-32 h-8 text-sm"
                />
              </div>

              <div className="flex items-center gap-2">
                {isCompleted ? (
                  <>
                    <Badge variant="default" className="bg-primary text-primary-foreground text-xs">
                      <Check className="h-3 w-3 mr-1" />
                      Concluído
                    </Badge>
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={handleUndo}
                      disabled={isPending}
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
                      onClick={handleSave}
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

            {/* Detalhamento das Entradas - apenas para NFe */}
            {isNfe && (
              <div className="border-t border-border pt-3 mt-2">
                <div className="text-xs font-medium text-muted-foreground mb-2">
                  Detalhamento das Compras (Entradas)
                </div>
                <div className="flex flex-wrap items-end gap-4">
                  <div className="space-y-1">
                    <Label className="text-xs text-muted-foreground">
                      Imobilizado (R$)
                    </Label>
                    <Input
                      placeholder="0,00"
                      value={valorImobilizado}
                      onChange={(e) => setValorImobilizado(e.target.value)}
                      className="w-32 h-8 text-sm"
                    />
                  </div>
                  <div className="space-y-1">
                    <Label className="text-xs text-muted-foreground">
                      Comercialização (R$)
                    </Label>
                    <Input
                      placeholder="0,00"
                      value={valorComercializacao}
                      onChange={(e) => setValorComercializacao(e.target.value)}
                      className="w-32 h-8 text-sm"
                    />
                  </div>
                  <div className="space-y-1 flex-1 min-w-48">
                    <Label className="text-xs text-muted-foreground">
                      O que foi comprado?
                    </Label>
                    <Textarea
                      placeholder="Ex: Equipamentos, mercadorias para revenda, matéria-prima..."
                      value={descricaoCompras}
                      onChange={(e) => setDescricaoCompras(e.target.value)}
                      className="h-8 min-h-8 text-sm resize-none"
                      rows={1}
                    />
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
