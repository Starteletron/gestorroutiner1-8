import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Badge } from "@/components/ui/badge";
import { Clock } from "lucide-react";

interface Props {
  quoteId: string | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

const ACTION_LABELS: Record<string, string> = {
  criada: "Cotação criada",
  editada: "Cotação editada",
  preco: "Alteração de preço",
  quantidade: "Alteração de quantidade",
  item_add: "Produto incluído",
  item_remove: "Produto removido",
  desconto: "Alteração de desconto",
  status: "Mudança de status",
  pdf: "PDF gerado",
  envio: "Cotação enviada",
  conversao: "Convertida em venda",
  cancelamento: "Cotação cancelada",
};

const QuoteHistoryDialog = ({ quoteId, open, onOpenChange }: Props) => {
  const { data: history = [], isLoading } = useQuery({
    queryKey: ["quote-history", quoteId],
    enabled: !!quoteId && open,
    queryFn: async () => {
      const { data, error } = await (supabase as any)
        .from("quote_history")
        .select("*")
        .eq("quote_id", quoteId)
        .order("created_at", { ascending: false });
      if (error) throw error;
      return data || [];
    },
  });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl max-h-[80vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Clock className="h-4 w-4" />
            Histórico da cotação
          </DialogTitle>
        </DialogHeader>

        {isLoading && <p className="text-sm text-muted-foreground">Carregando…</p>}
        {!isLoading && history.length === 0 && (
          <p className="text-sm text-muted-foreground">Nenhum registro de histórico.</p>
        )}

        <ol className="relative border-l border-border pl-5 space-y-4">
          {history.map((h: any) => (
            <li key={h.id} className="relative">
              <span className="absolute -left-[26px] top-1.5 h-2.5 w-2.5 rounded-full bg-primary" />
              <div className="flex flex-wrap items-center gap-2">
                <Badge variant="outline">{ACTION_LABELS[h.action] || h.action}</Badge>
                <span className="text-xs text-muted-foreground">
                  {new Date(h.created_at).toLocaleString("pt-BR")}
                </span>
                <span className="text-xs text-muted-foreground">· {h.user_name || "Sistema"}</span>
              </div>
              {(h.field || h.old_value || h.new_value) && (
                <p className="mt-1 text-sm text-foreground">
                  {h.field ? <span className="font-medium">{h.field}: </span> : null}
                  {h.old_value ? <span className="line-through text-muted-foreground">{h.old_value}</span> : null}
                  {h.old_value && h.new_value ? " → " : ""}
                  {h.new_value ? <span className="font-semibold">{h.new_value}</span> : null}
                </p>
              )}
              {h.reason && <p className="text-xs text-muted-foreground italic">Motivo: {h.reason}</p>}
            </li>
          ))}
        </ol>
      </DialogContent>
    </Dialog>
  );
};

export default QuoteHistoryDialog;
