import { useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { FileSpreadsheet, Download, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import {
  downloadSerialImportTemplate,
  parseSerialImportFile,
} from "@/lib/serial-import-template";

interface BulkSnImportButtonProps {
  onScan: (term: string) => Promise<boolean | void> | boolean | void;
  disabled?: boolean;
  className?: string;
}

export function BulkSnImportButton({
  onScan,
  disabled,
  className,
}: BulkSnImportButtonProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [loading, setLoading] = useState(false);

  const handleFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (inputRef.current) inputRef.current.value = "";
    if (!file) return;
    setLoading(true);
    try {
      const sns = await parseSerialImportFile(file);
      if (sns.length === 0) {
        toast.error("Planilha vazia ou sem números de série.");
        return;
      }
      let ok = 0;
      let fail = 0;
      for (const sn of sns) {
        const r = await onScan(sn);
        if (r === false) fail++;
        else ok++;
      }
      const msg = `${ok} SN importado(s)${fail ? ` • ${fail} não encontrado(s)` : ""}`;
      if (ok > 0) toast.success(msg);
      else toast.warning(msg);
    } catch (err) {
      console.error(err);
      toast.error("Falha ao ler planilha");
    } finally {
      setLoading(false);
    }
  };

  return (
    <>
      <input
        ref={inputRef}
        type="file"
        accept=".xlsx,.xls,.csv"
        className="hidden"
        onChange={handleFile}
      />
      <Button
        type="button"
        variant="outline"
        size="sm"
        disabled={disabled || loading}
        className={cn(
          "h-9 w-full text-xs gap-1.5 font-medium bg-emerald-500/10 border-emerald-500/30 text-emerald-400 hover:bg-emerald-500/20",
          className
        )}
        onClick={() => downloadSerialImportTemplate()}
        title="Baixar planilha modelo (coluna numero_serie)"
      >
        <Download className="h-3.5 w-3.5" />
        Modelo
      </Button>
      <Button
        type="button"
        variant="outline"
        size="sm"
        disabled={disabled || loading}
        className={cn(
          "h-9 w-full text-xs gap-1.5 font-medium bg-blue-500/10 border-blue-500/30 text-blue-400 hover:bg-blue-500/20",
          className
        )}
        onClick={() => inputRef.current?.click()}
        title="Importar SNs por planilha"
      >
        {loading ? (
          <Loader2 className="h-3.5 w-3.5 animate-spin" />
        ) : (
          <FileSpreadsheet className="h-3.5 w-3.5" />
        )}
        Importar SNs
      </Button>
    </>
  );
}
