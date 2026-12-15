import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { useToast } from "@/hooks/use-toast";
import { useClientThemeClasses } from "@/hooks/useClientThemeClasses";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import { Package, Clock, User, ChevronRight, CheckCircle2 } from "lucide-react";
import { format } from "date-fns";
import { ptBR } from "date-fns/locale";
import { cn } from "@/lib/utils";
import { useMediaViewer } from "@/components/ui/MediaViewer";

const IMPORT_STATUSES = [
  { value: "pedido_feito", label: "Pedido feito", color: "bg-slate-500" },
  { value: "despachado", label: "Despachado pelo fornecedor", color: "bg-blue-500" },
  { value: "logistica_internacional", label: "Em logística internacional", color: "bg-indigo-500" },
  { value: "desembaraco_aduaneiro", label: "Em desembaraço aduaneiro", color: "bg-purple-500" },
  { value: "desembaracado", label: "Desembaraçado", color: "bg-amber-500" },
  { value: "logistica_domestica", label: "Em logística doméstica", color: "bg-orange-500" },
  { value: "recebido", label: "Recebido no estoque", color: "bg-emerald-500" },
];

const NATIONAL_STATUSES = [
  { value: "pedido_feito", label: "Pedido feito", color: "bg-slate-500" },
  { value: "recebido", label: "Recebido no estoque", color: "bg-emerald-500" },
];

interface PurchaseDetailSheetProps {
  purchase: any;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  canWrite: boolean;
}

const PurchaseDetailSheet = ({ purchase, open, onOpenChange, canWrite }: PurchaseDetailSheetProps) => {
  const { user } = useAuth();
  const { toast } = useToast();
  const { isDark, theme } = useClientThemeClasses();
  const queryClient = useQueryClient();
  const { openMedia } = useMediaViewer();
  const [newStatus, setNewStatus] = useState("");
  const [observacao, setObservacao] = useState("");

  const isImport = purchase?.tipo === "importacao";
  const statuses = isImport ? IMPORT_STATUSES : NATIONAL_STATUSES;

  const { data: items } = useQuery({
    queryKey: ["purchase-items", purchase?.id],
    queryFn: async () => {
      const { data, error } = await supabase.from("purchase_items").select("*").eq("purchase_id", purchase.id).order("created_at");
      if (error) throw error;
      return data;
    },
    enabled: !!purchase?.id && open,
  });

  const { data: statusHistory } = useQuery({
    queryKey: ["purchase-status-history", purchase?.id],
    queryFn: async () => {
      const { data, error } = await supabase.from("purchase_status_history").select("*").eq("purchase_id", purchase.id).order("created_at", { ascending: true });
      if (error) throw error;
      return data;
    },
    enabled: !!purchase?.id && open,
  });

  const updateStatusMutation = useMutation({
    mutationFn: async () => {
      if (!newStatus || !purchase?.id) throw new Error("Selecione um status");
      
      // Update purchase status
      const { error: updateError } = await supabase.from("purchases").update({ status: newStatus }).eq("id", purchase.id);
      if (updateError) throw updateError;

      // Insert history
      const { error: histError } = await supabase.from("purchase_status_history").insert({
        purchase_id: purchase.id,
        status: newStatus,
        observacao: observacao || null,
        changed_by: user?.id,
      });
      if (histError) throw histError;
    },
    onSuccess: () => {
      toast({ title: "Status atualizado com sucesso!" });
      setNewStatus(""); setObservacao("");
      queryClient.invalidateQueries({ queryKey: ["purchases"] });
      queryClient.invalidateQueries({ queryKey: ["purchase-status-history", purchase?.id] });
      queryClient.invalidateQueries({ queryKey: ["stock-movements"] });
      queryClient.invalidateQueries({ queryKey: ["pdv-products"] });
      queryClient.invalidateQueries({ queryKey: ["pdv-products-stock"] });
    },
    onError: (error) => { toast({ title: error.message, variant: "destructive" }); },
  });

  const currentStatusIndex = statuses.findIndex(s => s.value === purchase?.status);
  const availableNextStatuses = statuses.filter((_, i) => i > currentStatusIndex);

  const getStatusLabel = (value: string) => statuses.find(s => s.value === value)?.label || value;
  const getStatusColor = (value: string) => statuses.find(s => s.value === value)?.color || "bg-slate-500";

  if (!purchase) return null;

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent className={cn("w-full sm:max-w-lg overflow-y-auto", isDark && "bg-[#161b22] border-white/10")}>
        <SheetHeader>
          <SheetTitle className={theme.textPrimary}>
            {isImport ? "Pedido de Importação" : "Pedido de Compra"}
          </SheetTitle>
        </SheetHeader>

        <div className="space-y-6 mt-4">
          {/* Info */}
          <div className="space-y-2">
            <div className="flex justify-between">
              <span className={cn("text-sm", theme.textSecondary)}>Fornecedor:</span>
              <span className={cn("text-sm font-medium", theme.textPrimary)}>{purchase.supplier_name || "-"}</span>
            </div>
            {isImport && purchase.fornecedor_pais && (
              <div className="flex justify-between">
                <span className={cn("text-sm", theme.textSecondary)}>País:</span>
                <span className={cn("text-sm font-medium", theme.textPrimary)}>{purchase.fornecedor_pais}</span>
              </div>
            )}
            <div className="flex justify-between">
              <span className={cn("text-sm", theme.textSecondary)}>Nº Nota:</span>
              <span className={cn("text-sm font-medium", theme.textPrimary)}>
                {purchase.invoice_number ? (
                  (purchase as any).nota_url ? (
                    <button
                      type="button"
                      onClick={() => openMedia((purchase as any).nota_url)}
                      className="text-primary hover:underline"
                    >
                      {purchase.invoice_number}
                    </button>
                  ) : purchase.invoice_number
                ) : "-"}
              </span>
            </div>
            <div className="flex justify-between">
              <span className={cn("text-sm", theme.textSecondary)}>Data do Pedido:</span>
              <span className={cn("text-sm font-medium", theme.textPrimary)}>
                {purchase.data_pedido ? format(new Date(purchase.data_pedido), "dd/MM/yyyy") : "-"}
              </span>
            </div>
            {isImport && purchase.previsao_chegada && (
              <div className="flex justify-between">
                <span className={cn("text-sm", theme.textSecondary)}>Previsão de Chegada:</span>
                <span className={cn("text-sm font-medium", theme.textPrimary)}>
                  {format(new Date(purchase.previsao_chegada), "dd/MM/yyyy")}
                </span>
              </div>
            )}
            <div className="flex justify-between">
              <span className={cn("text-sm", theme.textSecondary)}>Total:</span>
              <span className={cn("text-sm font-bold", theme.accent)}>R$ {Number(purchase.total).toFixed(2)}</span>
            </div>
            {(purchase as any).informacoes_complementares && (
              <div>
                <span className={cn("text-sm", theme.textSecondary)}>Info. Complementares:</span>
                <p className={cn("text-sm font-medium mt-0.5", theme.textPrimary)}>{(purchase as any).informacoes_complementares}</p>
              </div>
            )}
            <div className="flex justify-between items-center">
              <span className={cn("text-sm", theme.textSecondary)}>Status:</span>
              <Badge className={cn(getStatusColor(purchase.status), "text-white")}>{getStatusLabel(purchase.status)}</Badge>
            </div>
          </div>

          <Separator className={cn(isDark && "bg-white/10")} />

          {/* Items */}
          <div>
            <h4 className={cn("text-sm font-medium mb-2", theme.textPrimary)}>
              <Package className="h-4 w-4 inline mr-1" /> Itens do Pedido
            </h4>
            <Table>
              <TableHeader>
                <TableRow className={cn(isDark && "border-white/10")}>
                  <TableHead className={cn("text-xs", theme.textSecondary)}>Produto</TableHead>
                  <TableHead className={cn("text-xs text-right", theme.textSecondary)}>Qtd</TableHead>
                  <TableHead className={cn("text-xs text-right", theme.textSecondary)}>Custo</TableHead>
                  <TableHead className={cn("text-xs text-right", theme.textSecondary)}>Total</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {items?.map((item) => (
                  <TableRow key={item.id} className={cn(isDark && "border-white/10")}>
                    <TableCell className={cn("text-sm", theme.textPrimary)}>{item.product_name}</TableCell>
                    <TableCell className={cn("text-sm text-right", theme.textPrimary)}>{Number(item.quantity)} {item.unit || "un"}</TableCell>
                    <TableCell className={cn("text-sm text-right", theme.textPrimary)}>R$ {Number(item.unit_cost).toFixed(2)}</TableCell>
                    <TableCell className={cn("text-sm text-right", theme.accent)}>R$ {Number(item.total).toFixed(2)}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>

          <Separator className={cn(isDark && "bg-white/10")} />

          {/* Status Timeline */}
          {isImport && (
            <div>
              <h4 className={cn("text-sm font-medium mb-3", theme.textPrimary)}>
                <Clock className="h-4 w-4 inline mr-1" /> Histórico Logístico
              </h4>
              <div className="space-y-0">
                {statuses.map((s, i) => {
                  const historyEntry = statusHistory?.find(h => h.status === s.value);
                  const isCompleted = i <= currentStatusIndex;
                  const isCurrent = s.value === purchase.status;

                  return (
                    <div key={s.value} className="flex gap-3">
                      {/* Timeline line */}
                      <div className="flex flex-col items-center">
                        <div className={cn(
                          "w-3 h-3 rounded-full border-2 shrink-0",
                          isCompleted ? cn(s.color, "border-transparent") : cn("border-slate-400", isDark ? "bg-transparent" : "bg-white")
                        )} />
                        {i < statuses.length - 1 && (
                          <div className={cn("w-0.5 h-8", isCompleted ? "bg-emerald-500/50" : isDark ? "bg-white/10" : "bg-slate-200")} />
                        )}
                      </div>
                      {/* Content */}
                      <div className="pb-3 -mt-0.5">
                        <p className={cn("text-sm font-medium", isCompleted ? theme.textPrimary : theme.textSecondary)}>
                          {s.label}
                        </p>
                        {historyEntry && (
                          <div className="mt-0.5">
                            <p className={cn("text-xs", theme.textSecondary)}>
                              {format(new Date(historyEntry.created_at), "dd/MM/yy HH:mm", { locale: ptBR })}
                            </p>
                            {historyEntry.observacao && (
                              <p className={cn("text-xs mt-0.5 italic", theme.textSecondary)}>{historyEntry.observacao}</p>
                            )}
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Status updates are managed in Logistics module */}

          {purchase.status === "recebido" && (
            <div className={cn("flex items-center gap-2 p-3 rounded-lg", isDark ? "bg-emerald-500/10" : "bg-emerald-50")}>
              <CheckCircle2 className="h-5 w-5 text-emerald-500" />
              <span className={cn("text-sm font-medium", isDark ? "text-emerald-400" : "text-emerald-700")}>
                Pedido recebido — estoque atualizado automaticamente
              </span>
            </div>
          )}

          {purchase.notes && (
            <>
              <Separator className={cn(isDark && "bg-white/10")} />
              <div>
                <h4 className={cn("text-sm font-medium mb-1", theme.textPrimary)}>Observações</h4>
                <p className={cn("text-sm", theme.textSecondary)}>{purchase.notes}</p>
              </div>
            </>
          )}
        </div>
      </SheetContent>
    </Sheet>
  );
};

export default PurchaseDetailSheet;
