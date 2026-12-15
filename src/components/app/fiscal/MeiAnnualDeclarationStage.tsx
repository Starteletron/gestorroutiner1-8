import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  FileSpreadsheet,
  ChevronDown,
  ChevronRight,
  Check,
  Clock,
  AlertTriangle,
  Calendar,
} from "lucide-react";
import { toast } from "sonner";

interface MeiAnnualDeclarationStageProps {
  companyId: string;
  competenceAnoMes: string; // Format: YYYY-MM
}

interface MeiDeclaration {
  id: string;
  company_id: string;
  ano_referencia: number;
  status: string;
  concluido_em: string | null;
  observacao: string | null;
  receita_bruta: number | null;
  teve_funcionario: boolean;
}

export function MeiAnnualDeclarationStage({
  companyId,
  competenceAnoMes,
}: MeiAnnualDeclarationStageProps) {
  const [isOpen, setIsOpen] = useState(true);
  const [showCompletionDialog, setShowCompletionDialog] = useState(false);
  const [receitaBruta, setReceitaBruta] = useState<string>("");
  const [teveFuncionario, setTeveFuncionario] = useState(false);
  const [observacao, setObservacao] = useState("");
  const queryClient = useQueryClient();

  // Extract year and month from competence
  const [year, month] = competenceAnoMes.split("-").map(Number);
  
  // Only show for January (month 01)
  if (month !== 1) {
    return null;
  }

  // The declaration is for the PREVIOUS year
  const anoReferencia = year - 1;

  // Fetch declaration status
  const { data: declaration, isLoading } = useQuery({
    queryKey: ["mei-declaration", companyId, anoReferencia],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("mei_annual_declarations")
        .select("*")
        .eq("company_id", companyId)
        .eq("ano_referencia", anoReferencia)
        .maybeSingle();
      
      if (error) throw error;
      return data as MeiDeclaration | null;
    },
  });

  // Mutation to update declaration
  const updateDeclarationMutation = useMutation({
    mutationFn: async (data: Partial<MeiDeclaration>) => {
      if (declaration?.id) {
        const { error } = await supabase
          .from("mei_annual_declarations")
          .update({
            ...data,
            updated_at: new Date().toISOString(),
          })
          .eq("id", declaration.id);
        if (error) throw error;
      } else {
        const { error } = await supabase
          .from("mei_annual_declarations")
          .insert({
            company_id: companyId,
            ano_referencia: anoReferencia,
            ...data,
          });
        if (error) throw error;
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["mei-declaration", companyId, anoReferencia] });
      toast.success("Declaração atualizada!");
      setShowCompletionDialog(false);
    },
    onError: () => {
      toast.error("Erro ao atualizar declaração");
    },
  });

  const handleMarkComplete = () => {
    // Pre-fill with existing data if available
    if (declaration) {
      setReceitaBruta(declaration.receita_bruta?.toString() || "");
      setTeveFuncionario(declaration.teve_funcionario || false);
      setObservacao(declaration.observacao || "");
    }
    setShowCompletionDialog(true);
  };

  const handleConfirmComplete = () => {
    updateDeclarationMutation.mutate({
      status: "concluido",
      concluido_em: new Date().toISOString(),
      receita_bruta: receitaBruta ? parseFloat(receitaBruta.replace(/[^\d.,]/g, "").replace(",", ".")) : null,
      teve_funcionario: teveFuncionario,
      observacao: observacao || null,
    });
  };

  const handleMarkPending = () => {
    updateDeclarationMutation.mutate({
      status: "pendente",
      concluido_em: null,
    });
  };

  const isCompleted = declaration?.status === "concluido";

  if (isLoading) {
    return null;
  }

  return (
    <>
      <Collapsible open={isOpen} onOpenChange={setIsOpen}>
        <div className={`border rounded-lg overflow-hidden transition-colors ${
          isCompleted 
            ? "border-green-500/50 bg-green-500/5" 
            : "border-amber-500/50 bg-amber-500/5"
        }`}>
          <CollapsibleTrigger asChild>
            <Button
              variant="ghost"
              className="w-full justify-between p-4 h-auto hover:bg-muted/50"
            >
              <div className="flex items-center gap-3">
                <div className={`w-10 h-10 rounded-full flex items-center justify-center ${
                  isCompleted 
                    ? "bg-green-600 text-white" 
                    : "bg-amber-500 text-white"
                }`}>
                  {isCompleted ? (
                    <Check className="h-5 w-5" />
                  ) : (
                    <FileSpreadsheet className="h-5 w-5" />
                  )}
                </div>
                <div className="text-left">
                  <div className="flex items-center gap-2">
                    <span className="font-semibold">Declaração Anual MEI (DASN-SIMEI)</span>
                    <Badge variant="outline" className="text-xs bg-amber-500/10 text-amber-700 border-amber-500/30">
                      Anual
                    </Badge>
                    {isCompleted ? (
                      <Badge variant="default" className="bg-green-600">
                        Concluído
                      </Badge>
                    ) : (
                      <Badge variant="outline" className="bg-amber-500/10 text-amber-700 border-amber-500/30">
                        <AlertTriangle className="h-3 w-3 mr-1" />
                        Pendente
                      </Badge>
                    )}
                  </div>
                  <p className="text-sm text-muted-foreground">
                    Declaração anual de faturamento do MEI - Referência: {anoReferencia}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-4">
                <div className="flex items-center gap-2 text-sm text-muted-foreground">
                  <Calendar className="h-4 w-4" />
                  <span>Prazo: 31/05/{year}</span>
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
            <div className="border-t p-4 space-y-4">
              <div className="bg-muted/30 rounded-lg p-4">
                <h4 className="font-medium mb-2">Informações sobre a DASN-SIMEI</h4>
                <ul className="text-sm text-muted-foreground space-y-1">
                  <li>• Declaração obrigatória para todos os MEIs</li>
                  <li>• Informar a receita bruta total do ano de {anoReferencia}</li>
                  <li>• Informar se houve contratação de funcionário</li>
                  <li>• Prazo de entrega: até 31 de maio de {year}</li>
                </ul>
              </div>

              {declaration && declaration.status === "concluido" && (
                <div className="bg-green-500/10 rounded-lg p-4 space-y-2">
                  <h4 className="font-medium text-green-700">Dados da Declaração</h4>
                  {declaration.receita_bruta && (
                    <p className="text-sm">
                      <span className="text-muted-foreground">Receita Bruta:</span>{" "}
                      <span className="font-medium">
                        {new Intl.NumberFormat("pt-BR", {
                          style: "currency",
                          currency: "BRL",
                        }).format(declaration.receita_bruta)}
                      </span>
                    </p>
                  )}
                  <p className="text-sm">
                    <span className="text-muted-foreground">Teve funcionário:</span>{" "}
                    <span className="font-medium">{declaration.teve_funcionario ? "Sim" : "Não"}</span>
                  </p>
                  {declaration.observacao && (
                    <p className="text-sm">
                      <span className="text-muted-foreground">Observação:</span>{" "}
                      <span className="italic">{declaration.observacao}</span>
                    </p>
                  )}
                </div>
              )}

              <div className="flex justify-end gap-2">
                {isCompleted ? (
                  <>
                    <Button
                      variant="outline"
                      onClick={handleMarkComplete}
                    >
                      Editar Dados
                    </Button>
                    <Button
                      variant="ghost"
                      onClick={handleMarkPending}
                      disabled={updateDeclarationMutation.isPending}
                    >
                      Marcar como Pendente
                    </Button>
                  </>
                ) : (
                  <Button
                    className="btn-gold"
                    onClick={handleMarkComplete}
                    disabled={updateDeclarationMutation.isPending}
                  >
                    <Check className="h-4 w-4 mr-2" />
                    Concluir Declaração
                  </Button>
                )}
              </div>
            </div>
          </CollapsibleContent>
        </div>
      </Collapsible>

      <Dialog open={showCompletionDialog} onOpenChange={setShowCompletionDialog}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Concluir Declaração DASN-SIMEI {anoReferencia}</DialogTitle>
            <DialogDescription>
              Registre os dados da declaração anual do MEI
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 py-4">
            <div className="space-y-2">
              <Label htmlFor="receitaBruta">Receita Bruta Anual</Label>
              <Input
                id="receitaBruta"
                type="text"
                placeholder="R$ 0,00"
                value={receitaBruta}
                onChange={(e) => setReceitaBruta(e.target.value)}
              />
            </div>

            <div className="flex items-center space-x-2">
              <Checkbox
                id="teveFuncionario"
                checked={teveFuncionario}
                onCheckedChange={(checked) => setTeveFuncionario(checked as boolean)}
              />
              <Label htmlFor="teveFuncionario">
                Contratou funcionário durante o ano de {anoReferencia}
              </Label>
            </div>

            <div className="space-y-2">
              <Label htmlFor="observacao">Observação (opcional)</Label>
              <Textarea
                id="observacao"
                placeholder="Observações adicionais..."
                value={observacao}
                onChange={(e) => setObservacao(e.target.value)}
              />
            </div>
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => setShowCompletionDialog(false)}>
              Cancelar
            </Button>
            <Button
              className="btn-gold"
              onClick={handleConfirmComplete}
              disabled={updateDeclarationMutation.isPending}
            >
              Confirmar
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
