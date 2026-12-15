import { useState, useRef } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import {
  Check,
  Clock,
  Link as LinkIcon,
  ExternalLink,
  X,
  Copy,
  FolderOpen,
  FileText,
} from "lucide-react";
import { toast } from "sonner";
import { useMediaViewer } from "@/components/ui/MediaViewer";
import { FileUploadButton } from "./FileUploadButton";

interface NotaFixaSubstageProps {
  companyId: string;
  competenceId: string;
  substageId: string;
  execution?: {
    id: string;
    status: string;
    concluido_em?: string | null;
    arquivo_url?: string | null;
    arquivo_nome?: string | null;
    valor_nota_fixa?: number | null;
    observacao?: string | null;
  };
  diretorioServicosPrestados?: string | null;
  diretorioRaiz?: string | null;
  index: number;
  onComplete: () => void;
}

export function NotaFixaSubstage({
  companyId,
  competenceId,
  substageId,
  execution,
  diretorioServicosPrestados,
  diretorioRaiz,
  index,
  onComplete,
}: NotaFixaSubstageProps) {
  const { openMedia } = useMediaViewer();
  const queryClient = useQueryClient();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [dialogOpen, setDialogOpen] = useState(false);
  const [arquivoUrl, setArquivoUrl] = useState(execution?.arquivo_url || "");
  const [arquivoNome, setArquivoNome] = useState(execution?.arquivo_nome || "");
  const [valorNota, setValorNota] = useState(
    execution?.valor_nota_fixa?.toString() || ""
  );

  const isCompleted = execution?.status === "concluido";
  const hasFile = !!execution?.arquivo_url;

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

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      toast.success(`Arquivo selecionado: ${file.name}`, {
        description: "Agora cole o link do arquivo no campo abaixo"
      });
    }
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  };

  const getFullPath = () => {
    if (!diretorioServicosPrestados) return "";
    return diretorioRaiz 
      ? `${diretorioRaiz}\\${diretorioServicosPrestados}` 
      : diretorioServicosPrestados;
  };

  const saveMutation = useMutation({
    mutationFn: async () => {
      const valorNumerico = valorNota
        ? Number(valorNota.replace(/\./g, "").replace(",", "."))
        : null;

      const hasValor = valorNumerico != null && !Number.isNaN(valorNumerico);
      const hasArquivoUrl = !!arquivoUrl && arquivoUrl.trim().length > 0;
      const shouldBeConcluido = hasValor || hasArquivoUrl;
      const nextStatus = shouldBeConcluido ? "concluido" : "pendente";
      const nextConcluidoEm = shouldBeConcluido
        ? (execution?.concluido_em ?? new Date().toISOString())
        : null;

      if (execution?.id) {
        const { error } = await supabase
          .from("fiscal_workflow_executions")
          .update({
            arquivo_url: arquivoUrl || null,
            arquivo_nome: arquivoNome || null,
            valor_nota_fixa: hasValor ? valorNumerico : null,
            status: nextStatus,
            concluido_em: nextConcluidoEm,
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
            arquivo_url: arquivoUrl || null,
            arquivo_nome: arquivoNome || null,
            valor_nota_fixa: hasValor ? valorNumerico : null,
            status: nextStatus,
            concluido_em: nextConcluidoEm,
          });

        if (error) throw error;
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["fiscal-workflow-executions"] });
      toast.success("Nota fiscal salva com sucesso!");
      setDialogOpen(false);
      onComplete();
    },
    onError: (error) => {
      console.error("Error saving nota fixa:", error);
      toast.error("Erro ao salvar nota fiscal");
    },
  });

  const removeMutation = useMutation({
    mutationFn: async () => {
      if (execution?.id) {
        const { error } = await supabase
          .from("fiscal_workflow_executions")
          .update({
            arquivo_url: null,
            arquivo_nome: null,
            valor_nota_fixa: null,
            status: "pendente",
            concluido_em: null,
          })
          .eq("id", execution.id);

        if (error) throw error;
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["fiscal-workflow-executions"] });
      toast.success("Dados removidos!");
      setArquivoUrl("");
      setArquivoNome("");
      setValorNota("");
      onComplete();
    },
    onError: () => {
      toast.error("Erro ao remover dados");
    },
  });

  const handleOpenDialog = () => {
    setArquivoUrl(execution?.arquivo_url || "");
    setArquivoNome(execution?.arquivo_nome || "");
    setValorNota(execution?.valor_nota_fixa?.toString() || "");
    setDialogOpen(true);
  };

  const formatCurrency = (value: number | null | undefined) => {
    if (value == null) return "-";
    return new Intl.NumberFormat("pt-BR", {
      style: "currency",
      currency: "BRL",
    }).format(value);
  };

  return (
    <>
      <input
        ref={fileInputRef}
        type="file"
        className="hidden"
        onChange={handleFileSelect}
        accept="*/*"
      />

      <div
        className={`flex flex-col sm:flex-row sm:items-center gap-3 p-4 transition-colors ${
          isCompleted 
            ? "bg-green-500/5" 
            : hasFile
              ? "bg-blue-500/5"
              : "hover:bg-muted/30"
        }`}
      >
        <div className="flex items-center gap-3 flex-1 min-w-0">
          <div className={`flex items-center justify-center w-6 h-6 rounded-full text-xs font-medium ${
            isCompleted 
              ? "bg-green-600 text-white" 
              : hasFile
                ? "bg-blue-600 text-white"
                : "bg-muted text-muted-foreground"
          }`}>
            {isCompleted ? (
              <Check className="h-3 w-3" />
            ) : hasFile ? (
              <LinkIcon className="h-3 w-3" />
            ) : (
              index + 1
            )}
          </div>

          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="font-medium text-sm">Emitir Nota Fiscal Fixa</span>
              {execution?.valor_nota_fixa != null && (
                <Badge variant="outline" className="text-xs bg-emerald-500/10 text-emerald-700 border-emerald-500/30">
                  {formatCurrency(execution.valor_nota_fixa)}
                </Badge>
              )}
            </div>
            <p className="text-xs text-muted-foreground">
              Nota fiscal de serviço fixa (honorários)
            </p>
            {execution?.arquivo_nome && (
              <p className="text-xs text-muted-foreground mt-1">
                Arquivo: {execution.arquivo_nome}
              </p>
            )}
          </div>
        </div>

        <div className="flex items-center gap-1 flex-wrap justify-end">
          {/* Directory buttons */}
          <Button
            size="sm"
            variant="ghost"
            onClick={() => copyDirectory(getFullPath(), "Diretório de Notas Fiscais")}
            title="Copiar diretório de notas fiscais"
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

          {isCompleted && hasFile ? (
            <>
              <Badge variant="default" className="bg-green-600 text-xs">
                <Check className="h-3 w-3 mr-1" />
                Concluído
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
                onClick={handleOpenDialog}
              >
                <LinkIcon className="h-3 w-3" />
              </Button>
              <Button
                size="sm"
                variant="ghost"
                className="text-destructive"
                onClick={() => removeMutation.mutate()}
                disabled={removeMutation.isPending}
              >
                <X className="h-3 w-3" />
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
                variant="outline"
                onClick={handleOpenDialog}
              >
                <LinkIcon className="h-3 w-3 mr-1" />
                Anexar
              </Button>
            </>
          )}
        </div>
      </div>

      {/* Dialog for Nota Fixa data */}
      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Emitir Nota Fiscal Fixa</DialogTitle>
          </DialogHeader>
          <div className="space-y-4 py-4">
            {/* Directory section */}
            {diretorioServicosPrestados && (
              <div className="rounded-lg border bg-muted/30 overflow-hidden">
                <div className="px-3 py-2 border-b bg-muted/50">
                  <span className="text-xs font-medium text-muted-foreground">Diretório de Notas Fiscais</span>
                </div>
                <div className="p-3 space-y-3">
                  <p className="text-sm font-mono break-all bg-background rounded px-2 py-1.5 border">
                    {getFullPath()}
                  </p>
                  <div className="flex gap-2">
                    <Button
                      size="sm"
                      variant="outline"
                      className="flex-1 gap-2"
                      onClick={() => copyDirectory(getFullPath(), "Diretório")}
                    >
                      <Copy className="h-4 w-4" />
                      Copiar Caminho
                    </Button>
                    <Button
                      size="sm"
                      variant="secondary"
                      className="flex-1 gap-2"
                      onClick={openExplorer}
                    >
                      <FolderOpen className="h-4 w-4" />
                      Buscar Arquivo
                    </Button>
                  </div>
                </div>
              </div>
            )}

            <div className="space-y-2">
              <Label htmlFor="valor-nota">Valor da Nota Fiscal *</Label>
              <Input
                id="valor-nota"
                type="text"
                placeholder="0,00"
                value={valorNota}
                onChange={(e) => setValorNota(e.target.value)}
              />
              <p className="text-xs text-muted-foreground">
                Informe o valor da nota fiscal emitida
              </p>
            </div>

            <div className="space-y-2">
              <Label htmlFor="arquivo-url">Link do Arquivo *</Label>
              <div className="flex gap-2">
                <Input
                  id="arquivo-url"
                  placeholder="https://..."
                  value={arquivoUrl}
                  onChange={(e) => setArquivoUrl(e.target.value)}
                  className="flex-1"
                />
                <FileUploadButton
                  companyId={companyId}
                  subfolder="fiscal/nota-fixa"
                  label="Upload"
                  onUploaded={(url, name) => {
                    setArquivoUrl(url);
                    if (!arquivoNome) setArquivoNome(name);
                  }}
                />
              </div>
              <p className="text-xs text-muted-foreground">
                Cole o link (Google Drive, etc.) ou faça upload do arquivo
              </p>
            </div>

            <div className="space-y-2">
              <Label htmlFor="arquivo-nome">Nome do Arquivo (opcional)</Label>
              <Input
                id="arquivo-nome"
                placeholder="Ex: NFS-e Honorários Janeiro/2025"
                value={arquivoNome}
                onChange={(e) => setArquivoNome(e.target.value)}
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDialogOpen(false)}>
              Cancelar
            </Button>
            <Button 
              onClick={() => saveMutation.mutate()}
              disabled={saveMutation.isPending || (!arquivoUrl && !valorNota)}
            >
              {saveMutation.isPending ? "Salvando..." : "Salvar"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
