import { useState, useRef } from "react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { Input } from "@/components/ui/input";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import {
  Calculator,
  CreditCard,
  FileCheck,
  Send,
  CheckCircle,
  ChevronDown,
  ChevronRight,
  Check,
  Clock,
  AlertTriangle,
  FileText,
  Link as LinkIcon,
  ExternalLink,
  Copy,
  FolderOpen,
} from "lucide-react";
import { NfseVerificationSubstage } from "./NfseVerificationSubstage";
import { NfeNfceSubstage } from "./NfeNfceSubstage";
import { VerificarComprasSubstage } from "./VerificarComprasSubstage";
import { ConferirExtratoSubstage } from "./ConferirExtratoSubstage";
import { NotaFixaSubstage } from "./NotaFixaSubstage";
import { toast } from "sonner";
import { useMediaViewer } from "@/components/ui/MediaViewer";

interface Substage {
  id: string;
  codigo: string;
  nome: string;
  descricao: string | null;
  ordem: number;
}

interface Execution {
  id: string;
  substage_id: string;
  status: string;
  concluido_em: string | null;
  observacao: string | null;
  arquivo_url: string | null;
  arquivo_nome?: string | null;
  valor_notas_emitidas?: number | null;
  valor_nota_fixa?: number | null;
  valor_entradas?: number | null;
  valor_saidas?: number | null;
  houve_compra_fora_estado?: boolean | null;
  faturamento_extrato?: number | null;
}

interface FiscalWorkflowStageProps {
  stage: {
    id: string;
    codigo: string;
    nome: string;
    descricao: string | null;
    ordem: number;
    icone: string | null;
  };
  substages: Substage[];
  executions: Execution[];
  onUpdateExecution: (substageId: string, status: string, observacao?: string, arquivoUrl?: string) => void;
  isUpdating: boolean;
  taxesSection?: React.ReactNode;
  allowFileAttachment?: boolean;
  companyId?: string;
  competenceId?: string;
  diretorioServicosPrestados?: string | null;
  diretorioRaiz?: string | null;
  diretorioEntradas?: string | null;
  diretorioSaidas?: string | null;
  additionalCompleted?: number;
  additionalTotal?: number;
  subtaskExecutions?: { subtask_id: string; concluido: boolean; workflow_execution_id: string }[];
  onToggleSubtask?: (executionId: string, subtaskId: string, concluido: boolean) => void;
}

const iconMap: Record<string, React.ElementType> = {
  Calculator,
  CreditCard,
  FileCheck,
  Send,
  CheckCircle,
  FileText,
};

export function FiscalWorkflowStage({
  stage,
  substages,
  executions,
  onUpdateExecution,
  isUpdating,
  taxesSection,
  allowFileAttachment = false,
  companyId,
  competenceId,
  diretorioServicosPrestados,
  diretorioRaiz,
  diretorioEntradas,
  diretorioSaidas,
  additionalCompleted = 0,
  additionalTotal = 0,
  subtaskExecutions = [],
  onToggleSubtask,
}: FiscalWorkflowStageProps) {
  const { openMedia } = useMediaViewer();
  const [isOpen, setIsOpen] = useState(false);
  const [fileDialogOpen, setFileDialogOpen] = useState(false);
  const [selectedSubstage, setSelectedSubstage] = useState<Substage | null>(null);
  const [fileUrl, setFileUrl] = useState("");
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      // Create a fake path reference for the user
      toast.success(`Arquivo selecionado: ${file.name}`, {
        description: "Agora cole o link do arquivo no campo abaixo"
      });
    }
    // Reset input so the same file can be selected again
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  };

  const Icon = iconMap[stage.icone || "Calculator"] || Calculator;

  const completedCount = substages.filter(sub => {
    const exec = executions.find(e => e.substage_id === sub.id);
    const baseComplete = exec?.status === "concluido";
    if (!baseComplete) return false;

    // Se houver subtarefas, elas devem estar concluídas
    if (exec?.id) {
      const subtasks = subtaskExecutions.filter(se => se.workflow_execution_id === exec.id);
      if (subtasks.length > 0) {
        return subtasks.filter(s => (s as any).required).every(s => s.concluido);
      }
    }
    return true;
  }).length;

  // Combine substages with additional items (e.g., taxes)
  const totalItems = substages.length + additionalTotal;
  const totalCompleted = completedCount + additionalCompleted;

  const progress = totalItems > 0 
    ? Math.round((totalCompleted / totalItems) * 100) 
    : 0;

  const isStageComplete = totalCompleted === totalItems && totalItems > 0;

  const getSubstageExecution = (substageId: string) => {
    return executions.find(e => e.substage_id === substageId);
  };

  const handleOpenFileDialog = (substage: Substage) => {
    const execution = getSubstageExecution(substage.id);
    setSelectedSubstage(substage);
    setFileUrl(execution?.arquivo_url || "");
    setFileDialogOpen(true);
  };

  const handleSaveFile = () => {
    if (selectedSubstage) {
      const execution = getSubstageExecution(selectedSubstage.id);
      onUpdateExecution(
        selectedSubstage.id, 
        execution?.status || "pendente", 
        execution?.observacao || undefined,
        fileUrl || undefined
      );
      setFileDialogOpen(false);
      setSelectedSubstage(null);
      setFileUrl("");
    }
  };

  return (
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
                  <Icon className="h-5 w-5" />
                )}
              </div>
              <div className="text-left">
                <div className="flex items-center gap-2">
                  <span className="font-semibold">{stage.nome}</span>
                  {isStageComplete && (
                    <Badge variant="default" className="bg-green-600">
                      Concluído
                    </Badge>
                  )}
                </div>
                {stage.descricao && (
                  <p className="text-sm text-muted-foreground">{stage.descricao}</p>
                )}
              </div>
            </div>
            <div className="flex items-center gap-4">
              <div className="flex items-center gap-2 text-sm text-muted-foreground">
                <Progress value={progress} className="w-24 h-2" />
                <span>{totalCompleted}/{totalItems}</span>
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
          <div className="border-t">
            {substages.length === 0 && !taxesSection ? (
              <div className="p-4 text-center text-muted-foreground text-sm">
                Nenhuma subetapa aplicável para esta empresa.
              </div>
            ) : (
              <div className="divide-y">
                {substages.map((substage, index) => {
                  const execution = getSubstageExecution(substage.id);
                  const isCompleted = execution?.status === "concluido";
                  const isPending = !execution || execution.status === "pendente";

                  // Special handling for VERIFICAR_NFSE
                  if (substage.codigo === "VERIFICAR_NFSE" && companyId && competenceId) {
                    return (
                      <NfseVerificationSubstage
                        key={substage.id}
                        companyId={companyId}
                        competenceId={competenceId}
                        substageId={substage.id}
                        execution={execution ? {
                          id: execution.id,
                          status: execution.status,
                          arquivo_url: execution.arquivo_url,
                          arquivo_nome: execution.arquivo_nome,
                          valor_notas_emitidas: execution.valor_notas_emitidas,
                          observacao: execution.observacao,
                        } : undefined}
                        diretorioServicosPrestados={diretorioServicosPrestados}
                        onComplete={() => {}}
                      />
                    );
                  }

                  // Special handling for NFe/NFCe substages
                  if ((substage.codigo === "BAIXAR_XML_NFE" || substage.codigo === "BAIXAR_XML_NFCE") && companyId && competenceId) {
                    return (
                      <NfeNfceSubstage
                        key={substage.id}
                        companyId={companyId}
                        competenceId={competenceId}
                        substageId={substage.id}
                        substageCode={substage.codigo}
                        substageName={substage.nome}
                        execution={execution ? {
                          id: execution.id,
                          status: execution.status,
                          valor_entradas: execution.valor_entradas,
                          valor_saidas: execution.valor_saidas,
                          observacao: execution.observacao,
                        } : undefined}
                        diretorioRaiz={diretorioRaiz}
                        diretorioEntradas={diretorioEntradas}
                        diretorioSaidas={diretorioSaidas}
                        index={index}
                      />
                    );
                  }

                  // Special handling for VERIFICAR_COMPRAS_ESTADO
                  if (substage.codigo === "VERIFICAR_COMPRAS_ESTADO" && companyId && competenceId) {
                    return (
                      <VerificarComprasSubstage
                        key={substage.id}
                        companyId={companyId}
                        competenceId={competenceId}
                        substageId={substage.id}
                        substageName={substage.nome}
                        execution={execution ? {
                          id: execution.id,
                          status: execution.status,
                          houve_compra_fora_estado: execution.houve_compra_fora_estado,
                          observacao: execution.observacao,
                        } : undefined}
                        index={index}
                      />
                    );
                  }

                  // Special handling for CONFERIR_EXTRATO
                  if (substage.codigo === "CONFERIR_EXTRATO" && companyId && competenceId) {
                    return (
                      <ConferirExtratoSubstage
                        key={substage.id}
                        companyId={companyId}
                        competenceId={competenceId}
                        substageId={substage.id}
                        substageName={substage.nome}
                        execution={execution ? {
                          id: execution.id,
                          status: execution.status,
                          faturamento_extrato: execution.faturamento_extrato,
                          observacao: execution.observacao,
                        } : undefined}
                        index={index}
                      />
                    );
                  }

                  // Special handling for EMITIR_NOTA_FIXA
                  if (substage.codigo === "EMITIR_NOTA_FIXA" && companyId && competenceId) {
                    return (
                      <NotaFixaSubstage
                        key={substage.id}
                        companyId={companyId}
                        competenceId={competenceId}
                        substageId={substage.id}
                        execution={execution ? {
                          id: execution.id,
                          status: execution.status,
                           concluido_em: execution.concluido_em,
                          arquivo_url: execution.arquivo_url,
                          arquivo_nome: execution.arquivo_nome,
                          valor_nota_fixa: execution.valor_nota_fixa,
                          observacao: execution.observacao,
                        } : undefined}
                        diretorioServicosPrestados={diretorioServicosPrestados}
                        diretorioRaiz={diretorioRaiz}
                        index={index}
                        onComplete={() => {}}
                      />
                    );
                  }

                  // Subetapas que permitem anexo individual
                  const substageAllowsAttachment = allowFileAttachment;

                  return (
                    <div
                      key={substage.id}
                      className={`flex items-center gap-4 p-4 transition-colors ${
                        isCompleted 
                          ? "bg-green-500/5" 
                          : "hover:bg-muted/30"
                      }`}
                    >
                      <div className={`flex items-center justify-center w-6 h-6 rounded-full text-xs font-medium ${
                        isCompleted 
                          ? "bg-green-600 text-white" 
                          : "bg-muted text-muted-foreground"
                      }`}>
                        {isCompleted ? (
                          <Check className="h-3 w-3" />
                        ) : (
                          index + 1
                        )}
                      </div>

                      <div className="flex-1 min-w-0">
                        <div className="font-medium text-sm">{substage.nome}</div>
                        {substage.descricao && (
                          <p className="text-xs text-muted-foreground truncate">
                            {substage.descricao}
                          </p>
                        )}
                        {execution?.observacao && (
                          <p className="text-xs text-muted-foreground mt-1 italic">
                            Obs: {execution.observacao}
                          </p>
                        )}
                        
                        {/* Subtasks rendering */}
                        {subtaskExecutions.length > 0 && (
                          <div className="mt-3 space-y-2 border-l-2 border-muted pl-3">
                            {subtaskExecutions
                              .filter(se => execution ? se.workflow_execution_id === execution.id : false)
                              .map((se: any) => (
                                <div key={se.subtask_id} className="flex items-center space-x-2 group">
                                  <input
                                    type="checkbox"
                                    checked={se.concluido}
                                    onChange={(e) => onToggleSubtask?.(execution?.id || "", se.subtask_id, e.target.checked)}
                                    className="h-3.5 w-3.5 rounded border-gray-300 text-blue-600 focus:ring-blue-600 cursor-pointer"
                                  />
                                  <span className={`text-xs ${se.concluido ? 'text-muted-foreground line-through' : 'text-foreground'}`}>
                                    {se.nome || `Subtarefa ${se.subtask_id.substring(0, 4)}`}
                                    {se.required && <span className="text-red-500 ml-1" title="Obrigatória">*</span>}
                                  </span>
                                </div>
                              ))}
                          </div>
                        )}
                      </div>

                      <div className="flex items-center gap-2">
                        {/* Directory copy buttons for NFCe - only SAÍDAS */}
                        {substage.codigo === "BAIXAR_XML_NFCE" && (
                          <Button
                            size="sm"
                            variant="outline"
                            className="gap-1"
                            disabled={!diretorioSaidas}
                            onClick={async () => {
                              if (!diretorioSaidas) return;
                              const fullPath = diretorioRaiz
                                ? `${diretorioRaiz}\\${diretorioSaidas}`
                                : diretorioSaidas;
                              try {
                                await navigator.clipboard.writeText(fullPath);
                                toast.success("Caminho copiado!", { description: "Saídas" });
                              } catch {
                                toast.info("Caminho: " + fullPath);
                              }
                            }}
                            title={
                              diretorioSaidas
                                ? "Copiar caminho de Saídas"
                                : "Configure o diretório de Saídas no cadastro da empresa"
                            }
                          >
                            <Copy className="h-3 w-3" />
                            Saídas
                          </Button>
                        )}

                        {/* Directory copy buttons for NFe - both ENTRADAS and SAÍDAS */}
                        {substage.codigo === "BAIXAR_XML_NFE" && (
                          <>
                            <Button
                              size="sm"
                              variant="outline"
                              className="gap-1"
                              disabled={!diretorioEntradas}
                              onClick={async () => {
                                if (!diretorioEntradas) return;
                                const fullPath = diretorioRaiz
                                  ? `${diretorioRaiz}\\${diretorioEntradas}`
                                  : diretorioEntradas;
                                try {
                                  await navigator.clipboard.writeText(fullPath);
                                  toast.success("Caminho copiado!", { description: "Entradas" });
                                } catch {
                                  toast.info("Caminho: " + fullPath);
                                }
                              }}
                              title={
                                diretorioEntradas
                                  ? "Copiar caminho de Entradas"
                                  : "Configure o diretório de Entradas no cadastro da empresa"
                              }
                            >
                              <Copy className="h-3 w-3" />
                              Entradas
                            </Button>

                            <Button
                              size="sm"
                              variant="outline"
                              className="gap-1"
                              disabled={!diretorioSaidas}
                              onClick={async () => {
                                if (!diretorioSaidas) return;
                                const fullPath = diretorioRaiz
                                  ? `${diretorioRaiz}\\${diretorioSaidas}`
                                  : diretorioSaidas;
                                try {
                                  await navigator.clipboard.writeText(fullPath);
                                  toast.success("Caminho copiado!", { description: "Saídas" });
                                } catch {
                                  toast.info("Caminho: " + fullPath);
                                }
                              }}
                              title={
                                diretorioSaidas
                                  ? "Copiar caminho de Saídas"
                                  : "Configure o diretório de Saídas no cadastro da empresa"
                              }
                            >
                              <Copy className="h-3 w-3" />
                              Saídas
                            </Button>
                          </>
                        )}

                        {/* File attachment button */}
                        {substageAllowsAttachment && (
                          <>
                            {execution?.arquivo_url ? (
                              <Button
                                size="sm"
                                variant="outline"
                                className="gap-1"
                                onClick={() => openMedia(execution.arquivo_url!)}
                              >
                                <ExternalLink className="h-3 w-3" />
                                Ver Anexo
                              </Button>
                            ) : null}
                            <Button
                              size="sm"
                              variant="outline"
                              className="gap-1"
                              onClick={() => handleOpenFileDialog(substage)}
                            >
                              <LinkIcon className="h-3 w-3" />
                              Anexar
                            </Button>
                          </>
                        )}
                        
                        {isCompleted ? (
                          <>
                            <Badge variant="default" className="bg-green-600 text-xs">
                              <Check className="h-3 w-3 mr-1" />
                              Concluído
                            </Badge>
                            <Button
                              size="sm"
                              variant="ghost"
                              onClick={() => onUpdateExecution(substage.id, "pendente")}
                              disabled={isUpdating}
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
                              onClick={() => onUpdateExecution(substage.id, "concluido")}
                              disabled={isUpdating}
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
            )}

            {/* Taxes Section - rendered after substages */}
            {taxesSection && (
              <div className="p-4 border-t bg-muted/20">
                {taxesSection}
              </div>
            )}
          </div>
        </CollapsibleContent>
      </div>

      {/* File URL Dialog */}
      <Dialog open={fileDialogOpen} onOpenChange={setFileDialogOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="text-lg">Anexar Link do Arquivo</DialogTitle>
            <p className="text-sm text-muted-foreground">{selectedSubstage?.nome}</p>
          </DialogHeader>
          
          <div className="space-y-4">
            {/* Directory section */}
            {selectedSubstage?.codigo === "EMITIR_NOTA_FIXA" && diretorioServicosPrestados && (
              <div className="rounded-lg border bg-muted/30 overflow-hidden">
                <div className="px-3 py-2 border-b bg-muted/50">
                  <span className="text-xs font-medium text-muted-foreground">Diretório de Notas Fiscais</span>
                </div>
                <div className="p-3 space-y-3">
                  <p className="text-sm font-mono break-all bg-background rounded px-2 py-1.5 border">
                    {diretorioRaiz ? `${diretorioRaiz}\\${diretorioServicosPrestados}` : diretorioServicosPrestados}
                  </p>
                  <div className="flex gap-2">
                    <Button
                      size="sm"
                      variant="outline"
                      className="flex-1 gap-2"
                      onClick={async () => {
                        const fullPath = diretorioRaiz
                          ? `${diretorioRaiz}\\${diretorioServicosPrestados}`
                          : diretorioServicosPrestados;
                        try {
                          await navigator.clipboard.writeText(fullPath);
                          toast.success("Caminho copiado!");
                        } catch {
                          toast.info("Caminho: " + fullPath);
                        }
                      }}
                    >
                      <Copy className="h-4 w-4" />
                      Copiar Caminho
                    </Button>
                    <Button
                      size="sm"
                      variant="secondary"
                      className="flex-1 gap-2"
                      onClick={() => fileInputRef.current?.click()}
                    >
                      <FolderOpen className="h-4 w-4" />
                      Buscar Arquivo
                    </Button>
                    <input
                      ref={fileInputRef}
                      type="file"
                      className="hidden"
                      onChange={handleFileSelect}
                      accept="*/*"
                    />
                  </div>
                </div>
              </div>
            )}

            {/* File URL input */}
            <div className="space-y-2">
              <label className="text-sm font-medium">Link do arquivo</label>
              <Input
                placeholder="Cole o link do arquivo (Google Drive, etc.)"
                value={fileUrl}
                onChange={(e) => setFileUrl(e.target.value)}
              />
            </div>
          </div>

          <DialogFooter className="gap-2 sm:gap-0">
            <Button variant="outline" onClick={() => setFileDialogOpen(false)}>
              Cancelar
            </Button>
            <Button onClick={handleSaveFile} disabled={isUpdating} className="btn-gold">
              Salvar
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Collapsible>
  );
}
