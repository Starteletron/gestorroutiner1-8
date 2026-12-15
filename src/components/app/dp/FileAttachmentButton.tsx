import { useState } from "react";
import { Upload, Pencil, Link2, FolderOpen, Eye, X, CheckCircle2, ExternalLink, ClipboardPaste, Download, Ban } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { toast } from "sonner";
import { useMediaViewer } from "@/components/ui/MediaViewer";

export interface FileInfo {
  fileName: string;
  fileUrl: string;
  isExternalLink?: boolean;
  storagePath?: string; // For private storage files that need signed URLs
}

interface FileAttachmentButtonProps {
  onDownloadFile?: (fileInfo: FileInfo) => void;
  taskId: string;
  taskLabel: string;
  fileInfo: FileInfo | null;
  onFileSelect: (file: File) => void;
  onLinkSave: (url: string, fileName: string) => void;
  onRemove: () => void;
  onViewStorageFile?: (storagePath: string) => void;
  isUploading?: boolean;
  isRemoving?: boolean;
  onOpenDrive?: () => void;
  /** Subpasta a ser aberta no Drive (ex: "PESSOAL/FOLHA/2025/01") */
  driveSubfolder?: string;
  /** Quando definido, exibe o botão "Sem imposto" (tarefas de imposto) */
  onNoTax?: (value: boolean) => void;
  isNoTax?: boolean;
  isSettingNoTax?: boolean;
  /** Quando definido, o lápis abre o formulário de dados da guia (valor, vencimento, competência) */
  onEditInfo?: () => void;
}

export function FileAttachmentButton({
  taskId,
  taskLabel,
  fileInfo,
  onFileSelect,
  onLinkSave,
  onRemove,
  onViewStorageFile,
  onDownloadFile,
  isUploading = false,
  isRemoving = false,
  onOpenDrive,
  driveSubfolder,
  onNoTax,
  isNoTax = false,
  isSettingNoTax = false,
  onEditInfo,
}: FileAttachmentButtonProps) {
  const { openMedia } = useMediaViewer();
  const [linkUrl, setLinkUrl] = useState("");
  const [linkName, setLinkName] = useState("");
  const [isPopoverOpen, setIsPopoverOpen] = useState(false);
  const [isPasting, setIsPasting] = useState(false);

  const inputId = `file-input-${taskId}`;
  const hasFile = !!fileInfo;

  const handleLinkSubmit = () => {
    if (linkUrl.trim()) {
      const finalName = linkName.trim() || extractFileNameFromUrl(linkUrl) || taskLabel;
      onLinkSave(linkUrl.trim(), finalName);
      setLinkUrl("");
      setLinkName("");
      setIsPopoverOpen(false);
    }
  };

  // Extrai nome do arquivo de URLs do Google Drive ou genéricas
  const extractFileNameFromUrl = (url: string): string => {
    try {
      // Google Drive folder/file patterns
      if (url.includes("drive.google.com")) {
        // Try to get file name from URL if it's a direct file link
        const fileNameMatch = url.match(/\/([^/]+\.[a-zA-Z0-9]+)(?:\?|$)/);
        if (fileNameMatch) {
          return decodeURIComponent(fileNameMatch[1]);
        }
        return taskLabel; // Use task label as default for Drive links
      }

      // Generic URL - try to extract filename
      const urlObj = new URL(url);
      const pathParts = urlObj.pathname.split("/").filter(Boolean);
      const lastPart = pathParts[pathParts.length - 1];
      
      if (lastPart && lastPart.includes(".")) {
        return decodeURIComponent(lastPart);
      }
      
      return taskLabel;
    } catch {
      return taskLabel;
    }
  };

  // Detecta se é um link válido (URL)
  const isValidUrl = (text: string): boolean => {
    try {
      new URL(text);
      return true;
    } catch {
      return false;
    }
  };

  // Cola link diretamente da área de transferência
  const handlePasteFromClipboard = async () => {
    try {
      setIsPasting(true);
      const clipboardText = await navigator.clipboard.readText();
      
      if (!clipboardText.trim()) {
        toast.error("Área de transferência vazia");
        return;
      }

      if (!isValidUrl(clipboardText.trim())) {
        toast.error("O conteúdo copiado não é um link válido");
        return;
      }

      const url = clipboardText.trim();
      const fileName = extractFileNameFromUrl(url) || taskLabel;
      
      onLinkSave(url, fileName);
      toast.success("Link anexado com sucesso!");
    } catch (error) {
      console.error("Error pasting from clipboard:", error);
      toast.error("Não foi possível acessar a área de transferência");
    } finally {
      setIsPasting(false);
    }
  };

  // Abre o Drive na subpasta específica e depois mostra o popover para colar
  const handleOpenDriveAndPaste = () => {
    if (onOpenDrive) {
      onOpenDrive();
      // Abre o popover automaticamente após abrir o Drive
      setTimeout(() => setIsPopoverOpen(true), 500);
    }
  };

  // Abre o Drive na subpasta específica para o botão "Colar Link"
  const openDriveSubfolder = () => {
    if (onOpenDrive) {
      onOpenDrive();
    }
  };

  const handleViewFile = () => {
    if (!fileInfo) return;
    
    // If it's a storage file (not external), use the callback to get signed URL
    if (fileInfo.storagePath && onViewStorageFile) {
      onViewStorageFile(fileInfo.storagePath);
    } else {
      // External link or legacy file - open directly
      openMedia(fileInfo.fileUrl);
    }
  };

  if (hasFile) {
    return (
      <div className="flex items-center gap-1 flex-shrink-0">
        {fileInfo.isExternalLink && (
          <ExternalLink className="h-3.5 w-3.5 text-muted-foreground mr-1" />
        )}
        <Button
          variant="ghost"
          size="icon"
          className="h-8 w-8"
          onClick={handleViewFile}
          title="Visualizar arquivo"
        >
          <Eye className="h-4 w-4 text-blue-600" />
        </Button>
        {onDownloadFile && (
          <Button
            variant="ghost"
            size="icon"
            className="h-8 w-8"
            onClick={() => onDownloadFile(fileInfo)}
            title="Baixar arquivo"
          >
            <Download className="h-4 w-4 text-emerald-600" />
          </Button>
        )}
        <input
          type="file"
          id={`${inputId}-replace`}
          className="hidden"
          accept=".pdf,.doc,.docx,.xls,.xlsx,.jpg,.jpeg,.png"
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) {
              onFileSelect(file);
              e.target.value = "";
            }
          }}
        />
        {onEditInfo && (
          <Button
            variant="ghost"
            size="icon"
            className="h-8 w-8"
            onClick={onEditInfo}
            title="Editar dados da guia (valor, vencimento, competência)"
          >
            <Pencil className="h-4 w-4 text-amber-600" />
          </Button>
        )}
        <Button
          variant="ghost"
          size="icon"
          className="h-8 w-8"
          onClick={() => document.getElementById(`${inputId}-replace`)?.click()}
          disabled={isUploading}
          title="Substituir arquivo"
        >
          {onEditInfo ? <Upload className="h-4 w-4 text-amber-600" /> : <Pencil className="h-4 w-4 text-amber-600" />}
        </Button>
        <Button
          variant="ghost"
          size="icon"
          className="h-8 w-8"
          onClick={handlePasteFromClipboard}
          disabled={isPasting}
          title="Substituir por link copiado"
        >
          <Link2 className="h-4 w-4" />
        </Button>
        <Button
          variant="ghost"
          size="icon"
          className="h-8 w-8"
          onClick={onRemove}
          disabled={isRemoving}
          title="Remover arquivo"
        >
          <X className="h-4 w-4 text-red-500" />
        </Button>
        <CheckCircle2 className="h-4 w-4 text-green-600" />
      </div>
    );
  }

  if (isNoTax) {
    return (
      <div className="flex items-center gap-2 flex-shrink-0">
        <span className="text-xs font-medium text-muted-foreground">Sem imposto</span>
        <Button
          variant="ghost"
          size="sm"
          className="h-8"
          onClick={() => onNoTax?.(false)}
          disabled={isSettingNoTax}
          title="Desfazer marcação de sem imposto"
        >
          <X className="h-3.5 w-3.5 mr-1.5 text-red-500" />
          Desfazer
        </Button>
        <CheckCircle2 className="h-4 w-4 text-green-600" />
      </div>
    );
  }

  return (
    <div className="flex items-center gap-1 flex-shrink-0">
      <input
        type="file"
        id={inputId}
        className="hidden"
        accept=".pdf,.doc,.docx,.xls,.xlsx,.jpg,.jpeg,.png"
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) {
            onFileSelect(file);
            e.target.value = "";
          }
        }}
      />

      <Button
        variant="default"
        size="sm"
        className="h-8"
        onClick={() => document.getElementById(inputId)?.click()}
        disabled={isUploading}
        title="Upload do arquivo"
      >
        <Upload className="h-3.5 w-3.5 mr-1.5" />
        {isUploading ? "Enviando..." : "Anexar"}
      </Button>

      {onNoTax && (
        <Button
          variant="outline"
          size="sm"
          className="h-8"
          onClick={() => onNoTax(true)}
          disabled={isSettingNoTax}
          title="Marcar competência como sem imposto a recolher"
        >
          <Ban className="h-3.5 w-3.5 mr-1.5" />
          Sem imposto
        </Button>
      )}
    </div>
  );
}
