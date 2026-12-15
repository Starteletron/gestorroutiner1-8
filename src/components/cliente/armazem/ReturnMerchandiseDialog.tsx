import { useState, useEffect } from "react";
import { useQueryClient, useMutation, useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogDescription,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Checkbox } from "@/components/ui/checkbox";
import { toast } from "sonner";
import { Loader2, RotateCcw } from "lucide-react";
import { useClientThemeClasses } from "@/hooks/useClientThemeClasses";
import { cn } from "@/lib/utils";

interface ReturnItem {
  id: string; // warehouse_expedition_items.id
  product_id: string;
  product_name: string;
  expedited_qty: number;
  returned_qty: number;
  available_qty: number;
  return_qty: number;
  serial_number_ids: string[];
  selected: boolean;
}

interface ReturnMerchandiseDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  expedition: any;
  items: any[];
}

export default function ReturnMerchandiseDialog({
  open,
  onOpenChange,
  expedition,
  items,
}: ReturnMerchandiseDialogProps) {
  const { isDark, theme } = useClientThemeClasses();
  const queryClient = useQueryClient();
  const [returnItems, setReturnItems] = useState<ReturnItem[]>([]);
  const [notes, setNotes] = useState("");

  // Quantidades já retornadas anteriormente para esta expedição
  const { data: previousReturns } = useQuery({
    queryKey: ["warehouse-return-items", expedition?.id],
    enabled: open && !!expedition?.id,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("warehouse_return_items")
        .select("expedition_item_id, product_id, quantity, warehouse_returns!inner(expedition_id)")
        .eq("warehouse_returns.expedition_id", expedition.id);
      if (error) throw error;
      return (data || []) as any[];
    },
  });

  // Initialize return items when dialog opens or items prop changes
  useEffect(() => {
    if (open && items && items.length > 0) {
      const returnedByItem = new Map<string, number>();
      (previousReturns || []).forEach((r: any) => {
        const key = r.expedition_item_id || `p:${r.product_id}`;
        returnedByItem.set(key, (returnedByItem.get(key) || 0) + Number(r.quantity || 0));
      });

      setReturnItems(
        items.map((it) => {
          const expedited = Number(it.quantity) || 0;
          const returned =
            (returnedByItem.get(it.id) || 0) + (returnedByItem.get(`p:${it.product_id}`) || 0);
          const available = Math.max(expedited - returned, 0);
          return {
            id: it.id,
            product_id: it.product_id,
            product_name: it.product_name || it.product_description || "Produto",
            expedited_qty: expedited,
            returned_qty: returned,
            available_qty: available,
            return_qty: available,
            serial_number_ids: it.serial_number_ids || [],
            selected: available > 0,
          };
        })
      );
    } else if (!open) {
      setReturnItems([]);
      setNotes("");
    }
  }, [open, items, expedition?.id, previousReturns]);

  const processReturnMutation = useMutation({
    mutationFn: async () => {
      const selectedItems = returnItems.filter((i) => i.selected && i.return_qty > 0);
      if (selectedItems.length === 0) throw new Error("Selecione ao menos um item para retornar.");

      const { data: userData } = await supabase.auth.getUser();
      const userId = userData.user?.id;
      if (!userId) throw new Error("Usuário não autenticado.");

      // 1. Create the return record first to get a return_id
      const { data: returnRecord, error: returnError } = await supabase
        .from("warehouse_returns")
        .insert({
          company_id: expedition.company_id,
          expedition_id: expedition.id,
          observations: notes, // Corrected column name from 'notes' to 'observations'
          created_by: userId,
          status: "concluido"
        } as any)
        .select()
        .single();

      if (returnError) throw returnError;

      // 2. Call the RPC to process the stock return
      const payload = selectedItems.map((i) => ({
        expedition_item_id: i.id, // Important for validation in RPC
        product_id: i.product_id,
        quantity: i.return_qty,
        serial_number_ids: i.serial_number_ids,
      }));

      const { error: rpcError } = await supabase.rpc("process_merchandise_return", {
        p_return_id: returnRecord.id,
        p_expedition_id: expedition.id,
        p_items: payload,
        p_user_id: userId
      });

      if (rpcError) throw rpcError;
    },
    onSuccess: () => {
      toast.success("Mercadoria retornada ao estoque com sucesso!");
      queryClient.invalidateQueries({ queryKey: ["warehouse-expeditions"] });
      queryClient.invalidateQueries({ queryKey: ["warehouse-expeditions-returns"] });
      queryClient.invalidateQueries({ queryKey: ["warehouse-return-items"] });
      queryClient.invalidateQueries({ queryKey: ["products"] });
      queryClient.invalidateQueries({ queryKey: ["stock-movements"] });
      onOpenChange(false);
    },
    onError: (err: any) => {
      console.error("Error processing return:", err);
      toast.error(`Erro ao processar retorno: ${err.message}`);
    },
  });

  const handleToggleItem = (index: number) => {
    const next = [...returnItems];
    next[index].selected = !next[index].selected;
    setReturnItems(next);
  };

  const handleChangeQty = (index: number, val: string) => {
    const next = [...returnItems];
    const num = Number(val);
    if (isNaN(num)) return;
    const max = next[index].available_qty;
    if (num > max) {
      toast.warning(`Qtd não pode ser maior que o saldo retornável (${max})`);
      next[index].return_qty = max;
    } else {
      next[index].return_qty = num;
    }
    setReturnItems(next);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className={cn("max-w-3xl", isDark && "bg-[#161b22] border-white/10 text-white")}>
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <RotateCcw className="h-5 w-5 text-emerald-500" />
            Retornar Mercadoria ao Estoque
          </DialogTitle>
          <DialogDescription className={isDark ? "text-slate-400" : ""}>
            Selecione os produtos e quantidades que estão voltando para o armazém. Kits retornam somente como unidade; a composição não altera o estoque.
            A nota fiscal {expedition?.numero_nota || "s/n"} permanecerá no sistema, mas o estoque será ajustado.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4 py-4">
          <div className="rounded-md border border-white/10 overflow-hidden">
            <Table>
              <TableHeader className={isDark ? "bg-white/5" : "bg-slate-50"}>
                <TableRow>
                  <TableHead className="w-[50px]"></TableHead>
                  <TableHead>Produto</TableHead>
                  <TableHead className="text-center">Qtd Expedida</TableHead>
                  <TableHead className="text-center">Já Retornado</TableHead>
                  <TableHead className="text-center">Saldo</TableHead>
                  <TableHead className="text-center w-[120px]">Qtd Retorno</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {returnItems.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={6} className="text-center py-8 text-slate-500">
                      Nenhum item encontrado nesta expedição.
                    </TableCell>
                  </TableRow>
                ) : (
                  returnItems.map((item, idx) => (
                    <TableRow key={idx} className={isDark ? "border-white/5" : ""}>
                      <TableCell>
                        <Checkbox
                          checked={item.selected}
                          disabled={item.available_qty <= 0}
                          onCheckedChange={() => handleToggleItem(idx)}
                        />
                      </TableCell>
                      <TableCell>
                        <div className="font-medium text-sm">{item.product_name}</div>
                        {item.serial_number_ids.length > 0 && (
                          <div className="text-[10px] text-slate-500">
                            {item.serial_number_ids.length} SNs vinculados
                          </div>
                        )}
                      </TableCell>
                      <TableCell className="text-center">{item.expedited_qty}</TableCell>
                      <TableCell className="text-center">{item.returned_qty}</TableCell>
                      <TableCell className="text-center font-medium">{item.available_qty}</TableCell>
                      <TableCell className="text-center">
                        <Input
                          type="number"
                          min="0"
                          max={item.available_qty}
                          value={item.return_qty}
                          onChange={(e) => handleChangeQty(idx, e.target.value)}
                          className={cn("h-8 text-center", isDark && "bg-white/5 border-white/10")}
                          disabled={!item.selected || item.available_qty <= 0}
                        />
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </div>

          <div className="space-y-2">
            <Label>Observações do Retorno</Label>
            <Textarea
              placeholder="Ex: Produto recusado pelo cliente, erro no envio..."
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className={cn(isDark && "bg-white/5 border-white/10")}
            />
          </div>
        </div>

        <DialogFooter>
          <Button variant="ghost" onClick={() => onOpenChange(false)}>
            Cancelar
          </Button>
          <Button
            onClick={() => processReturnMutation.mutate()}
            disabled={processReturnMutation.isPending || returnItems.length === 0}
            className="bg-emerald-600 hover:bg-emerald-700 text-white"
          >
            {processReturnMutation.isPending && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
            Confirmar Retorno ao Estoque
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
