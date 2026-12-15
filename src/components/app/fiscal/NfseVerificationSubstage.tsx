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

interface NfseVerificationSubstageProps {
  companyId: string;
  competenceId: string;
  substageId: string;
  execution?: {
    id: string;
    status: string;
    arquivo_url?: string | null;
    arquivo_nome?: string | null;
    valor_notas_emitidas?: number | null;
    observacao?: string | null;
  };
  diretorioServicosPrestados?: string | null;
  onComplete: () => void;
}

export function NfseVerificationSubstage({
  companyId,
  competenceId,
  substageId,
  execution,
  diretorioServicosPrestados,
  onComplete,
}: NfseVerificationSubstageProps) {
  const { openMedia } = useMediaViewer();
  const queryClient = useQueryClient();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [dialogOpen, setDialogOpen] = useState(false);
  const [arquivoUrl, setArquivoUrl] = useState(execution?.arquivo_url || "");
  const [arquivoNome, setArquivoNome] = useState(execution?.arquivo_nome || "");
  const [valorNotas, setValorNotas] = useState(
    execution?.valor_notas_emitidas?.toString() || ""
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

  const saveMutation = useMutation({
    mutationFn: async () => {
      const valorNumerico = valorNotas ? parseFloat(valorNotas.replace(",", ".")) : null;

      if (execution?.id) {
        const { error } = await supabase
          .from("fiscal_workflow_executions")
          .update({
            arquivo_url: arquivoUrl || null,
            arquivo_nome: arquivoNome || null,
            valor_notas_emitidas: valorNumerico,
            status: arquivoUrl ? "concluido" : execution.status,
            concluido_em: arquivoUrl ? new Date().toISOString() : null,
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
            valor_notas_emitidas: valorNumerico,
            status: arquivoUrl ? "concluido" : "pendente",
            concluido_em: arquivoUrl ? new Date().toISOString() : null,
          });

        if (error) throw error;
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["fiscal-workflow-executions"] });
      toast.success("Dados salvos com sucesso!");
      setDialogOpen(false);
      onComplete();
    },
    onError: (error) => {
      console.error("Error saving NFS-e data:", error);
      toast.error("Erro ao salvar dados");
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
            valor_notas_emitidas: null,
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
      setValorNotas("");
      onComplete();
    },
    onError: () => {
      toast.error("Erro ao remover dados");
    },
  });

  const handleOpenDialog = () => {
    setArquivoUrl(execution?.arquivo_url || "");
    setArquivoNome(execution?.arquivo_nome || "");
    setValorNotas(execution?.valor_notas_emitidas?.toString() || "");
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
        onChange={() => {}}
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
              <FileText className="h-3 w-3" />
            )}
          </div>

          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="font-medium text-sm">Verificar NFS-e Prestadas</span>
              {execution?.valor_notas_emitidas != null && (
                <Badge variant="outline" className="text-xs bg-emerald-500/10 text-emerald-700 border-emerald-500/30">
                  {formatCurrency(execution.valor_notas_emitidas)}
                </Badge>
              )}
            </div>
            <p className="text-xs text-muted-foreground">
              Verificar notas fiscais de serviço emitidas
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
            onClick={() => copyDirectory(diretorioServicosPrestados || "", "Diretório de Serviços Prestados")}
            title="Copiar diretório de serviços prestados"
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

      {/* Dialog for NFS-e data */}
      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Verificar NFS-e Prestadas</DialogTitle>
          </DialogHeader>
          <div className="space-y-4 py-4">
            {/* Directory buttons */}
            <div className="flex gap-2">
              {diretorioServicosPrestados && (
                <Button
                  variant="outline"
                  className="flex-1"
                  onClick={() => copyDirectory(diretorioServicosPrestados, "Diretório de Serviços Prestados")}
                >
                  <Copy className="h-4 w-4 mr-2" />
                  Copiar Diretório
                </Button>
              )}
              <Button
                variant="outline"
                className={diretorioServicosPrestados ? "" : "w-full"}
                onClick={openExplorer}
              >
                <FolderOpen className="h-4 w-4 mr-2" />
                Abrir Explorador
              </Button>
            </div>

            <div className="space-y-2">
              <Label htmlFor="valor-notas">Valor Total das Notas Emitidas</Label>
              <Input
                id="valor-notas"
                type="text"
                placeholder="0,00"
                value={valorNotas}
                onChange={(e) => setValorNotas(e.target.value)}
              />
              <p className="text-xs text-muted-foreground">
                Informe o valor total das NFS-e emitidas no período
              </p>
            </div>

            <div className="space-y-2">
              <Label htmlFor="arquivo-url">Link do Relatório (Google Drive, etc.)</Label>
              <Input
                id="arquivo-url"
                placeholder="https://..."
                value={arquivoUrl}
                onChange={(e) => setArquivoUrl(e.target.value)}
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="arquivo-nome">Nome do Arquivo (opcional)</Label>
              <Input
                id="arquivo-nome"
                placeholder="Ex: Relatório NFS-e Janeiro/2025"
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
              disabled={saveMutation.isPending}
            >
              {saveMutation.isPending ? "Salvando..." : "Salvar"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
