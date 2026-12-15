import { useState, useEffect } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { useClientThemeClasses } from "@/hooks/useClientThemeClasses";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "sonner";
import { Package, Cpu, AlertCircle, CheckCircle2, Layers } from "lucide-react";
import { cn } from "@/lib/utils";

interface ComponentReturn {
  product_id: string;
  product_name: string;
  originalSN: string;
  returnSN: string;
}

interface ReturnItem {
  sale_item_id: string;
  product_id: string | null;
  product_name: string;
  quantity: number;
  kit_instance_id: string | null;
  isKit: boolean;
  // For standalone items
  standaloneSN: string | null;
  returnSN: string;
  // For kit items - one entry per component
  components: ComponentReturn[];
}

interface LoanReturnDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  sale: any;
  companyId: string;
}

const LoanReturnDialog = ({ open, onOpenChange, sale, companyId }: LoanReturnDialogProps) => {
  const { user } = useAuth();
  const { isDark, theme } = useClientThemeClasses();
  const queryClient = useQueryClient();
  const [returnItems, setReturnItems] = useState<ReturnItem[]>([]);
  const [notes, setNotes] = useState("");

  // Fetch kit_components to know which products and quantities are in each kit
  const kitInstanceIds = (sale?.items || [])
    .map((i: any) => i.kit_instance_id)
    .filter(Boolean) as string[];

  const { data: kitComponentsData = [] } = useQuery({
    queryKey: ["loan-return-kit-components", kitInstanceIds.join(",")],
    queryFn: async () => {
      if (!kitInstanceIds.length) return [];
      // Get kit_instance -> kit_id mapping
      const { data: instances } = await supabase
        .from("kit_instances")
        .select("id, kit_id")
        .in("id", kitInstanceIds);
      if (!instances?.length) return [];

      const kitIds = [...new Set(instances.map((i: any) => i.kit_id))];
      
      // Get kit components (template)
      const { data: components } = await supabase
        .from("product_kit_items")
        .select("id, kit_id, product_id, quantity")
        .in("kit_id", kitIds);

      // Get product names
      const productIds = [...new Set((components || []).map((c: any) => c.product_id))];
      const { data: products } = await supabase
        .from("products")
        .select("id, name")
        .in("id", productIds);
      const prodMap = new Map((products || []).map((p: any) => [p.id, p.name]));

      // Get kit_instance_serials for original SNs
      const { data: instanceSerials } = await supabase
        .from("kit_instance_serials")
        .select("kit_instance_id, product_id, serial_number_id")
        .in("kit_instance_id", kitInstanceIds);

      const serialIds = (instanceSerials || []).map((s: any) => s.serial_number_id).filter(Boolean);
      let serialMap = new Map<string, string>();
      if (serialIds.length) {
        const { data: serials } = await supabase
          .from("product_serial_numbers")
          .select("id, serial_number")
          .in("id", serialIds);
        serialMap = new Map((serials || []).map((s: any) => [s.id, s.serial_number]));
      }

      // Build per-instance component list
      const instanceKitMap = new Map(instances.map((i: any) => [i.id, i.kit_id]));
      
      return kitInstanceIds.map((instanceId) => {
        const kitId = instanceKitMap.get(instanceId);
        const kitComps = (components || []).filter((c: any) => c.kit_id === kitId);
        const instSerials = (instanceSerials || []).filter((s: any) => s.kit_instance_id === instanceId);
        
        const comps = kitComps.map((comp: any) => {
          const matchSerial = instSerials.find((s: any) => s.product_id === comp.product_id);
          const originalSN = matchSerial ? serialMap.get(matchSerial.serial_number_id) || "" : "";
          return {
            product_id: comp.product_id,
            product_name: prodMap.get(comp.product_id) || "Componente",
            quantity: comp.quantity,
            originalSN,
          };
        });
        return { instanceId, comps };
      });
    },
    enabled: kitInstanceIds.length > 0 && open,
  });

  // Build return items from sale items + kit components
  useEffect(() => {
    if (!sale?.items) return;

    const kitCompMap = new Map<string, any[]>();
    (kitComponentsData || []).forEach((entry: any) => {
      kitCompMap.set(entry.instanceId, entry.comps);
    });

    setReturnItems(
      sale.items.map((item: any) => {
        const isKit = !!item.kit_instance_id;
        const kitComps = isKit ? kitCompMap.get(item.kit_instance_id) || [] : [];

        return {
          sale_item_id: item.id,
          product_id: item.product_id,
          product_name: item.product_name || "Produto",
          quantity: item.quantity,
          kit_instance_id: item.kit_instance_id,
          isKit,
          standaloneSN: item.standaloneSN || null,
          returnSN: "",
          components: kitComps.map((comp: any) => ({
            product_id: comp.product_id,
            product_name: comp.product_name,
            originalSN: comp.originalSN,
            returnSN: "",
          })),
        };
      })
    );
    setNotes("");
  }, [sale, kitComponentsData]);

  const updateStandaloneSN = (idx: number, value: string) => {
    setReturnItems((prev) => {
      const next = [...prev];
      next[idx] = { ...next[idx], returnSN: value };
      return next;
    });
  };

  const updateComponentSN = (itemIdx: number, compIdx: number, value: string) => {
    setReturnItems((prev) => {
      const next = [...prev];
      const comps = [...next[itemIdx].components];
      comps[compIdx] = { ...comps[compIdx], returnSN: value };
      next[itemIdx] = { ...next[itemIdx], components: comps };
      return next;
    });
  };

  const returnMutation = useMutation({
    mutationFn: async () => {
      if (!user?.id) throw new Error("Não autenticado");

      for (const item of returnItems) {
        if (item.isKit && item.components.length > 0) {
          // Kit return: create stock movement for EACH component
          for (const comp of item.components) {
            if (comp.product_id) {
              await supabase.from("stock_movements").insert({
                company_id: companyId,
                product_id: comp.product_id,
                type: "devolucao_emprestimo",
                quantity: 1,
                reference_id: sale.id,
                created_by: user.id,
                notes: `Devolução empréstimo #${sale.sale_number} - ${comp.product_name}${comp.returnSN ? ` - SN entrada: ${comp.returnSN}` : ""}`,
              });
            }

            // Update serial status if provided
            if (comp.returnSN.trim()) {
              const { data: matchingSN } = await supabase
                .from("product_serial_numbers")
                .select("id")
                .eq("company_id", companyId)
                .eq("serial_number", comp.returnSN.trim())
                .maybeSingle();

              if (matchingSN) {
                await supabase
                  .from("product_serial_numbers")
                  .update({ status: "disponivel", updated_at: new Date().toISOString() })
                  .eq("id", matchingSN.id);
              }
            }
          }
        } else {
          // Standalone item return
          if (item.product_id) {
            await supabase.from("stock_movements").insert({
              company_id: companyId,
              product_id: item.product_id,
              type: "devolucao_emprestimo",
              quantity: item.quantity,
              reference_id: sale.id,
              created_by: user.id,
              notes: `Devolução empréstimo #${sale.sale_number}${item.returnSN ? ` - SN entrada: ${item.returnSN}` : ""}`,
            });
          }

          if (item.returnSN.trim()) {
            const { data: matchingSN } = await supabase
              .from("product_serial_numbers")
              .select("id")
              .eq("company_id", companyId)
              .eq("serial_number", item.returnSN.trim())
              .maybeSingle();

            if (matchingSN) {
              await supabase
                .from("product_serial_numbers")
                .update({ status: "disponivel", updated_at: new Date().toISOString() })
                .eq("id", matchingSN.id);
            }
          }
        }
      }

      // Update or create merchandise_loans record
      const { data: existingLoan } = await supabase
        .from("merchandise_loans")
        .select("id")
        .eq("sale_id", sale.id)
        .eq("company_id", companyId)
        .maybeSingle();

      const returnNotes = buildReturnNotes();

      if (existingLoan) {
        await supabase
          .from("merchandise_loans")
          .update({
            status: "devolvido",
            returned_at: new Date().toISOString(),
            returned_by: user.id,
            notes: returnNotes,
            updated_at: new Date().toISOString(),
          })
          .eq("id", existingLoan.id);
      } else {
        await supabase.from("merchandise_loans").insert({
          company_id: companyId,
          sale_id: sale.id,
          customer_name: sale.customer_name,
          customer_document: sale.customer_document,
          status: "devolvido",
          returned_at: new Date().toISOString(),
          returned_by: user.id,
          notes: returnNotes,
        });
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["emprestimo-sales"] });
      queryClient.invalidateQueries({ queryKey: ["merchandise-loans-status"] });
      queryClient.invalidateQueries({ queryKey: ["products"] });
      queryClient.invalidateQueries({ queryKey: ["stock-movements"] });
      toast.success("Devolução registrada com sucesso!");
      onOpenChange(false);
    },
    onError: (err: any) => {
      toast.error("Erro ao registrar devolução: " + (err.message || "Erro desconhecido"));
    },
  });

  const buildReturnNotes = () => {
    const entries: string[] = [];
    for (const item of returnItems) {
      if (item.isKit && item.components.length > 0) {
        for (const comp of item.components) {
          if (comp.returnSN.trim()) {
            entries.push(`${comp.product_name}: SN ${comp.returnSN.trim()}`);
          }
        }
      } else if (item.returnSN.trim()) {
        entries.push(`${item.product_name}: SN ${item.returnSN.trim()}`);
      }
    }
    return [entries.join("; "), notes].filter(Boolean).join(" | ");
  };

  const hasAnySN = returnItems.some((i) =>
    i.isKit
      ? i.components.some((c) => c.returnSN.trim())
      : i.returnSN.trim()
  );

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className={cn("max-w-lg max-h-[85vh] overflow-y-auto", isDark && "bg-[#0a0a0a] border-white/10")}>
        <DialogHeader>
          <DialogTitle className={theme.textPrimary}>
            Devolver Empréstimo #{sale?.sale_number}
          </DialogTitle>
          <p className={cn("text-sm", theme.textSecondary)}>
            Cliente: {sale?.customer_name || "—"}
          </p>
        </DialogHeader>

        <div className="space-y-4 py-2">
          <p className={cn("text-xs font-semibold uppercase tracking-wider", theme.textSecondary)}>
            Informe o SN de cada item que está sendo devolvido
          </p>

          {returnItems.map((item, idx) => (
            <div
              key={item.sale_item_id}
              className={cn(
                "rounded-lg p-3 space-y-2",
                isDark ? "bg-[#111111] border border-white/5" : "bg-slate-50 border border-slate-200"
              )}
            >
              {/* Product info */}
              <div className="flex items-start gap-2">
                <div className={cn("w-7 h-7 rounded-lg flex items-center justify-center shrink-0 mt-0.5", isDark ? "bg-[#1e3a5f]" : "bg-primary/10")}>
                  {item.isKit ? (
                    <Layers className={cn("h-3.5 w-3.5", isDark ? "text-blue-400" : "text-primary")} />
                  ) : (
                    <Package className={cn("h-3.5 w-3.5", isDark ? "text-blue-400" : "text-primary")} />
                  )}
                </div>
                <div className="flex-1 min-w-0">
                  <p className={cn("text-sm font-medium", theme.textPrimary)}>
                    {item.product_name}
                    {item.isKit && (
                      <span className={cn("ml-2 text-[10px] font-normal px-1.5 py-0.5 rounded", isDark ? "bg-blue-500/15 text-blue-400" : "bg-blue-50 text-blue-600")}>
                        KIT
                      </span>
                    )}
                  </p>
                  <p className={cn("text-xs", theme.textSecondary)}>
                    Qtd: {item.quantity}
                  </p>

                  {/* Show original SN for standalone */}
                  {!item.isKit && item.standaloneSN && (
                    <div className="mt-1 flex items-center gap-1.5">
                      <Cpu className={cn("h-3 w-3", isDark ? "text-cyan-400" : "text-cyan-600")} />
                      <span className={cn("text-[10px] font-mono", isDark ? "text-cyan-400" : "text-cyan-700")}>
                        SN saída: {item.standaloneSN}
                      </span>
                    </div>
                  )}
                </div>
              </div>

              {/* Kit components - individual SN inputs */}
              {item.isKit && item.components.length > 0 && (
                <div className={cn("ml-4 space-y-3 pt-2 border-t", isDark ? "border-white/5" : "border-slate-200")}>
                  <p className={cn("text-[10px] font-semibold uppercase tracking-wider", theme.textMuted)}>
                    Componentes do Kit — informe o SN de cada item
                  </p>
                  {item.components.map((comp, compIdx) => (
                    <div
                      key={`${comp.product_id}-${compIdx}`}
                      className={cn("rounded-md p-2.5 space-y-1.5", isDark ? "bg-[#0d1a2d] border border-white/5" : "bg-white border border-slate-100")}
                    >
                      <div className="flex items-center gap-2">
                        <div className={cn("w-1.5 h-1.5 rounded-full shrink-0", isDark ? "bg-cyan-500" : "bg-cyan-400")} />
                        <span className={cn("text-xs font-medium", theme.textPrimary)}>
                          {comp.product_name}
                        </span>
                      </div>
                      {comp.originalSN && (
                        <div className="flex items-center gap-1.5 ml-3.5">
                          <Cpu className={cn("h-2.5 w-2.5", isDark ? "text-cyan-400/70" : "text-cyan-500")} />
                          <span className={cn("text-[10px] font-mono", isDark ? "text-cyan-400/70" : "text-cyan-600")}>
                            SN saída: {comp.originalSN}
                          </span>
                        </div>
                      )}
                      <div className="ml-3.5">
                        <Input
                          value={comp.returnSN}
                          onChange={(e) => updateComponentSN(idx, compIdx, e.target.value)}
                          placeholder={`SN do(a) ${comp.product_name} que está entrando`}
                          className={cn("h-7 text-xs font-mono", theme.inputBg, theme.border, theme.textPrimary)}
                        />
                        {comp.returnSN.trim() && (
                          <div className="flex items-center gap-1 mt-1">
                            <CheckCircle2 className="h-2.5 w-2.5 text-green-500" />
                            <span className="text-[10px] text-green-500">SN informado</span>
                          </div>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {/* Standalone SN input */}
              {!item.isKit && (
                <div className="ml-9">
                  <Label className={cn("text-xs", theme.textSecondary)}>
                    SN do item que está entrando (substituição)
                  </Label>
                  <Input
                    value={item.returnSN}
                    onChange={(e) => updateStandaloneSN(idx, e.target.value)}
                    placeholder="Ex: B28WNHJ0010A7Q"
                    className={cn("mt-1 h-8 text-sm font-mono", theme.inputBg, theme.border, theme.textPrimary)}
                  />
                  {item.returnSN.trim() && (
                    <div className="flex items-center gap-1 mt-1">
                      <CheckCircle2 className="h-3 w-3 text-green-500" />
                      <span className="text-[10px] text-green-500">SN informado</span>
                    </div>
                  )}
                </div>
              )}
            </div>
          ))}

          {/* General notes */}
          <div>
            <Label className={cn("text-xs", theme.textSecondary)}>Observações da devolução</Label>
            <Textarea
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Observações adicionais sobre a devolução..."
              rows={2}
              className={cn("mt-1 text-sm", theme.inputBg, theme.border, theme.textPrimary)}
            />
          </div>

          {!hasAnySN && (
            <div className={cn("flex items-center gap-2 p-2 rounded-lg text-xs", isDark ? "bg-amber-500/10 text-amber-400" : "bg-amber-50 text-amber-700")}>
              <AlertCircle className="h-4 w-4 shrink-0" />
              <span>Informe pelo menos um SN para registrar a devolução com rastreabilidade</span>
            </div>
          )}
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)} className={cn(isDark && "border-white/10")}>
            Cancelar
          </Button>
          <Button
            onClick={() => returnMutation.mutate()}
            disabled={returnMutation.isPending}
            className="bg-green-600 hover:bg-green-700 text-white"
          >
            {returnMutation.isPending ? "Registrando..." : "Confirmar Devolução"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};

export default LoanReturnDialog;
