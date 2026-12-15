import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogDescription,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { AlertTriangle, Boxes, Recycle, Scissors, CheckCircle2 } from "lucide-react";
import { cn } from "@/lib/utils";

export interface KitDecisionResult {
  action: "desmontar" | "substituir";
  source_kit_instance_id: string;
  source_kit_name: string;
  replacement_serial_id?: string;
  replacement_serial_number?: string;
}

interface Props {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  isDark: boolean;
  serialId: string;
  serialNumber: string;
  productId: string;
  productName: string;
  kitInstanceId: string;
  kitName: string;
  sourceCompanyIds: string[];
  excludeSerialIds?: string[];
  onConfirm: (r: KitDecisionResult) => void;
}

const KitSnDecisionDialog = ({
  open, onOpenChange, isDark, serialId, serialNumber, productId, productName,
  kitInstanceId, kitName, sourceCompanyIds, excludeSerialIds = [], onConfirm,
}: Props) => {
  const [mode, setMode] = useState<"desmontar" | "substituir" | null>(null);
  const [chosenReplacement, setChosenReplacement] = useState<string>("");

  useEffect(() => { if (!open) { setMode(null); setChosenReplacement(""); } }, [open]);

  // Available alternative SNs of the same product (disponivel) to substitute the kit component
  const { data: alternatives = [], isLoading } = useQuery({
    queryKey: ["kit-sn-alternatives", productId, sourceCompanyIds, serialId],
    queryFn: async () => {
      if (!productId || sourceCompanyIds.length === 0) return [];
      const { data, error } = await supabase
        .from("product_serial_numbers")
        .select("id, serial_number")
        .eq("product_id", productId)
        .in("company_id", sourceCompanyIds)
        .eq("status", "disponivel")
        .order("serial_number");
      if (error) throw error;
      return (data || []).filter((s: any) => s.id !== serialId && !excludeSerialIds.includes(s.id));
    },
    enabled: open,
  });

  const canSubstitute = alternatives.length > 0;

  const confirm = () => {
    if (!mode) return;
    if (mode === "substituir" && !chosenReplacement) return;
    const repl = alternatives.find((a: any) => a.id === chosenReplacement);
    onConfirm({
      action: mode,
      source_kit_instance_id: kitInstanceId,
      source_kit_name: kitName,
      replacement_serial_id: mode === "substituir" ? chosenReplacement : undefined,
      replacement_serial_number: mode === "substituir" ? (repl as any)?.serial_number : undefined,
    });
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className={cn("max-w-lg", isDark && "bg-[#161b22] border-white/10 text-white")}>
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Boxes className="h-5 w-5 text-amber-500" />
            SN pertence a um kit
          </DialogTitle>
          <DialogDescription className={cn(isDark && "text-slate-300")}>
            <span className="font-mono font-bold">{serialNumber}</span> de{" "}
            <span className="font-bold">{productName}</span> está no kit{" "}
            <Badge variant="outline" className="ml-1">{kitName}</Badge>
          </DialogDescription>
        </DialogHeader>

        <Alert variant="default" className={cn("border-amber-500/40", isDark ? "bg-amber-500/10" : "bg-amber-50")}>
          <AlertTriangle className="h-4 w-4 text-amber-500" />
          <AlertTitle>Atenção!</AlertTitle>
          <AlertDescription className="text-xs">
            Este produto atualmente compõe um kit. A venda em unidade poderá desmontar esse kit
            ou exigir sua recomposição para manter o estoque consistente.
          </AlertDescription>
        </Alert>

        <div className="grid grid-cols-2 gap-2">
          <Button
            type="button"
            variant={mode === "substituir" ? "default" : "outline"}
            onClick={() => setMode("substituir")}
            disabled={!canSubstitute}
            className="h-auto py-3 flex flex-col gap-1 items-start"
          >
            <span className="flex items-center gap-1.5 text-xs font-bold">
              <Recycle className="h-3.5 w-3.5" /> Substituir componente
            </span>
            <span className="text-[10px] opacity-70 text-left">
              {canSubstitute
                ? `${alternatives.length} unidade(s) disponível(eis) para repor o kit`
                : "Sem outra unidade disponível para repor"}
            </span>
          </Button>
          <Button
            type="button"
            variant={mode === "desmontar" ? "default" : "outline"}
            onClick={() => setMode("desmontar")}
            className="h-auto py-3 flex flex-col gap-1 items-start"
          >
            <span className="flex items-center gap-1.5 text-xs font-bold">
              <Scissors className="h-3.5 w-3.5" /> Desmontar kit
            </span>
            <span className="text-[10px] opacity-70 text-left">
              Libera todos os componentes do kit no estoque
            </span>
          </Button>
        </div>

        {mode === "substituir" && (
          <div className="space-y-1.5">
            <div className="text-[11px] font-bold uppercase opacity-70">
              Escolha o SN que entrará no kit
            </div>
            <ScrollArea className={cn("h-44 rounded border", isDark ? "border-white/10" : "border-slate-200")}>
              <div className="p-1 space-y-0.5">
                {isLoading && <div className="p-3 text-xs opacity-60">Carregando…</div>}
                {!isLoading && alternatives.length === 0 && (
                  <div className="p-3 text-xs opacity-60">Sem alternativas disponíveis.</div>
                )}
                {alternatives.map((a: any) => {
                  const isSel = chosenReplacement === a.id;
                  return (
                    <div
                      key={a.id}
                      onClick={() => setChosenReplacement(a.id)}
                      className={cn(
                        "flex items-center justify-between px-2 py-1.5 rounded text-xs cursor-pointer",
                        isSel
                          ? "bg-blue-500/20 text-blue-500"
                          : isDark ? "hover:bg-white/5" : "hover:bg-accent",
                      )}
                    >
                      <span className="font-mono">{a.serial_number}</span>
                      {isSel && <CheckCircle2 className="h-3.5 w-3.5" />}
                    </div>
                  );
                })}
              </div>
            </ScrollArea>
          </div>
        )}

        <DialogFooter>
          <Button variant="ghost" onClick={() => onOpenChange(false)}>Cancelar</Button>
          <Button
            onClick={confirm}
            disabled={!mode || (mode === "substituir" && !chosenReplacement)}
          >
            Confirmar
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};

export default KitSnDecisionDialog;
