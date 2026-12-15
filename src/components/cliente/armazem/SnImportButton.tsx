import { useRef } from "react";
import { Button } from "@/components/ui/button";
import { FileSpreadsheet, Download } from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import {
  parseSerialImportFile,
  downloadSerialImportTemplate,
} from "@/lib/serial-import-template";

interface SnImportButtonProps {
  productId: string;
  productName?: string;
  availableSerials: Array<{ id: string; serial_number: string }>;
  selectedSerialIds: string[];
  maxQuantity: number;
  onAdd: (productId: string, serialId: string) => void;
  className?: string;
}

export function SnImportButton({
  productId,
  productName,
  availableSerials,
  selectedSerialIds,
  maxQuantity,
  onAdd,
  className,
}: SnImportButtonProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);

  const handleFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (inputRef.current) inputRef.current.value = "";
    if (!file) return;
    try {
      const sns = await parseSerialImportFile(file);
      if (sns.length === 0) {
        toast.error("Planilha vazia ou sem números de série.");
        return;
      }
      const map = new Map(
        availableSerials.map((s) => [s.serial_number.toLowerCase(), s])
      );
      let added = 0;
      let notFound = 0;
      let already = 0;
      let limit = 0;
      const currentSet = new Set(selectedSerialIds);
      for (const sn of sns) {
        const match = map.get(sn.toLowerCase());
        if (!match) {
          notFound++;
          continue;
        }
        if (currentSet.has(match.id)) {
          already++;
          continue;
        }
        if (currentSet.size >= maxQuantity) {
          limit++;
          continue;
        }
        onAdd(productId, match.id);
        currentSet.add(match.id);
        added++;
      }
      const parts: string[] = [];
      parts.push(`${added} vinculado(s)`);
      if (notFound) parts.push(`${notFound} não encontrado(s)`);
      if (already) parts.push(`${already} já vinculado(s)`);
      if (limit) parts.push(`${limit} acima do limite`);
      if (added > 0) toast.success(parts.join(" • "));
      else toast.warning(parts.join(" • "));
    } catch (err: any) {
      console.error(err);
      toast.error("Falha ao ler planilha");
    }
  };

  return (
    <div className={cn("flex items-center gap-1", className)}>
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
        className="h-7 flex-1 text-[10px] gap-1 px-2 border-dashed bg-emerald-500/10 hover:bg-emerald-500/20 border-emerald-500/40 text-emerald-300"
        onClick={() => downloadSerialImportTemplate(productName)}
        title="Baixar planilha modelo"
      >
        <Download className="h-3 w-3" />
        Planilha Modelo
      </Button>
      <Button
        type="button"
        variant="outline"
        size="sm"
        className="h-7 flex-1 text-[10px] gap-1 px-2 border-dashed bg-blue-500/10 hover:bg-blue-500/20 border-blue-500/40 text-blue-300"
        onClick={() => inputRef.current?.click()}
        title="Importar SNs da planilha"
      >
        <FileSpreadsheet className="h-3 w-3" />
        Importar Planilha
      </Button>
    </div>
  );
}
