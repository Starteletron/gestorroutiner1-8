import { Copy, FolderOpen } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { toast } from "sonner";

interface DirectoryInputWithActionsProps {
  label: string;
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  rootPath?: string;
  description?: string;
}

export function DirectoryInputWithActions({
  label,
  value,
  onChange,
  placeholder = "Ex: FISCAL",
  rootPath,
  description,
}: DirectoryInputWithActionsProps) {
  // Monta o caminho completo combinando raiz + subpasta
  const getFullPath = () => {
    if (!value) return "";
    
    // Se o valor já começa com letra de drive (ex: G:\), é um caminho absoluto
    if (/^[a-zA-Z]:\\/.test(value)) {
      return value;
    }
    
    // Se tiver raiz definida, combina
    if (rootPath) {
      return `${rootPath}\\${value}`;
    }
    
    return value;
  };

  const handleCopy = () => {
    const fullPath = getFullPath();
    if (!fullPath) {
      toast.error("Nenhum diretório configurado");
      return;
    }
    
    navigator.clipboard.writeText(fullPath);
    toast.success(`Caminho copiado: ${fullPath}`);
  };

  const handleOpenExplorer = () => {
    const fullPath = getFullPath();
    if (!fullPath) {
      toast.error("Nenhum diretório configurado");
      return;
    }
    
    // Copia o caminho e instrui o usuário
    navigator.clipboard.writeText(fullPath);
    toast.info("Caminho copiado! Cole no Explorador de Arquivos (Win + E)", {
      duration: 4000,
    });
  };

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between">
        <Label>{label}</Label>
        <div className="flex items-center gap-1">
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="h-7 w-7"
            onClick={handleCopy}
            title="Copiar caminho completo"
          >
            <Copy className="h-3.5 w-3.5" />
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="h-7 w-7"
            onClick={handleOpenExplorer}
            title="Abrir no Explorador"
          >
            <FolderOpen className="h-3.5 w-3.5" />
          </Button>
        </div>
      </div>
      <Input
        placeholder={placeholder}
        value={value}
        onChange={(e) => onChange(e.target.value)}
      />
      {description && (
        <p className="text-xs text-muted-foreground">{description}</p>
      )}
    </div>
  );
}
