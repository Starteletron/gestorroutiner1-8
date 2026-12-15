import { useEffect, useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command";
import { ChevronsUpDown, Check } from "lucide-react";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Boxes, CheckCircle2, AlertTriangle, Sparkles, Recycle } from "lucide-react";
import { cn } from "@/lib/utils";
import { toast } from "sonner";

// Types describing the result returned to the parent
export interface KitComponentAllocation {
  kit_item_id: string;
  product_id: string;
  product_name: string;
  selected_serial_id: string;
  selected_serial_number: string;
  source_kit_instance_id: string | null;
  replacement_serial_id: string | null;
  replacement_serial_number?: string | null;
}

export interface KitAllocation {
  // local id (uuid-like) – the parent uses this to manage state
  local_id: string;
  kit_id: string;
  kit_name: string;
  mode: "reuse" | "build";
  reused_instance_id: string | null;
  reused_instance_name?: string | null;
  components: KitComponentAllocation[];
}
interface SnOption {
  serial_number_id: string;
  product_serial_numbers?: { serial_number?: string } | null;
  kit_instance_id?: string;
  kit_instances?: { name?: string; product_kits?: { name?: string } } | null;
}

const SearchableSnCombobox = ({
  value,
  onChange,
  options,
  chosenSerialIds,
  isDark,
  placeholder = "Selecione um SN...",
  emptyText = "Nenhum SN disponível",
}: {
  value: string;
  onChange: (v: string) => void;
  options: SnOption[];
  chosenSerialIds: Set<string>;
  isDark: boolean;
  placeholder?: string;
  emptyText?: string;
}) => {
  const [open, setOpen] = useState(false);
  const selected = options.find((o) => o.serial_number_id === value);
  const label = selected
    ? `${selected.product_serial_numbers?.serial_number || ""} — em "${selected.kit_instances?.name || selected.kit_instances?.product_kits?.name || "Kit"}"`
    : placeholder;
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          type="button"
          variant="outline"
          role="combobox"
          className={cn(
            "h-8 w-full justify-between text-xs font-normal",
            isDark && "bg-white/5 border-white/20 text-white hover:bg-white/10 hover:text-white",
            !selected && "text-muted-foreground",
          )}
        >
          <span className="truncate">{label}</span>
          <ChevronsUpDown className="ml-2 h-3.5 w-3.5 opacity-50 shrink-0" />
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-[--radix-popover-trigger-width] p-0" align="start">
        <Command>
          <CommandInput placeholder="Pesquisar SN..." className="h-9" />
          <CommandList>
            <CommandEmpty>{emptyText}</CommandEmpty>
            <CommandGroup heading="Em outros kits">
              {options.map((s) => {
                const taken = chosenSerialIds.has(s.serial_number_id) && value !== s.serial_number_id;
                const sn = s.product_serial_numbers?.serial_number || "";
                const kitName = s.kit_instances?.name || s.kit_instances?.product_kits?.name || "Kit";
                return (
                  <CommandItem
                    key={s.serial_number_id}
                    value={`${sn} ${kitName}`}
                    disabled={taken}
                    onSelect={() => {
                      if (taken) return;
                      onChange(s.serial_number_id);
                      setOpen(false);
                    }}
                  >
                    <Check className={cn("mr-2 h-3.5 w-3.5", value === s.serial_number_id ? "opacity-100" : "opacity-0")} />
                    <span className="truncate">
                      {sn} — em "{kitName}" {taken && "(já usado)"}
                    </span>
                  </CommandItem>
                );
              })}
            </CommandGroup>
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
};


interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  sourceCompanyIds: string[];
  isDark: boolean;
  onConfirm: (allocation: KitAllocation) => void;
}

const KitSeparationPicker = ({ open, onOpenChange, sourceCompanyIds, isDark, onConfirm }: Props) => {
  const [selectedKitId, setSelectedKitId] = useState<string>("");
  const [mode, setMode] = useState<"reuse" | "build">("build");
  const [reuseInstanceId, setReuseInstanceId] = useState<string>("");
  // For build mode, per-component selections: kit_item_id -> { selectedSerialId, replacementSerialId }
  const [selections, setSelections] = useState<Record<string, { selectedSerialId: string; replacementSerialId: string }>>({});

  useEffect(() => {
    if (!open) {
      setSelectedKitId("");
      setMode("build");
      setReuseInstanceId("");
      setSelections({});
    }
  }, [open]);

  // Load available kits (models)
  const { data: kits = [] } = useQuery({
    queryKey: ["kit-separation-kits", sourceCompanyIds],
    queryFn: async () => {
      if (sourceCompanyIds.length === 0) return [];
      const { data, error } = await supabase
        .from("product_kits")
        .select("id, name, product_kit_items(id, product_id, quantity, products(id, name, sku))")
        .in("company_id", sourceCompanyIds)
        .eq("active", true)
        .order("name");
      if (error) throw error;
      return (data || []) as any[];
    },
    enabled: open && sourceCompanyIds.length > 0,
  });

  const selectedKit = useMemo(() => kits.find((k: any) => k.id === selectedKitId), [kits, selectedKitId]);

  // Expand kit items into one row per quantity unit
  const componentRows = useMemo(() => {
    const rows: Array<{ row_id: string; kit_item_id: string; product_id: string; product_name: string }> = [];
    (selectedKit?.product_kit_items || []).forEach((it: any) => {
      const qty = Math.max(1, Number(it.quantity) || 1);
      for (let i = 0; i < qty; i++) {
        rows.push({
          row_id: `${it.id}_${i}`,
          kit_item_id: it.id,
          product_id: it.product_id,
          product_name: it.products?.name || "Produto",
        });
      }
    });
    return rows;
  }, [selectedKit]);

  const componentProductIds = useMemo(
    () => Array.from(new Set(componentRows.map((r) => r.product_id))),
    [componentRows],
  );

  // Existing kit instances of this kit, montadas, for "reuse"
  const { data: existingInstances = [] } = useQuery({
    queryKey: ["kit-separation-instances", selectedKitId, sourceCompanyIds],
    queryFn: async () => {
      if (!selectedKitId) return [];
      const { data, error } = await supabase
        .from("kit_instances")
        .select("id, name, status, assembled_at, kit_instance_serials(serial_number_id, product_serial_numbers(serial_number))")
        .eq("kit_id", selectedKitId)
        .in("company_id", sourceCompanyIds)
        .eq("status", "montado")
        .order("assembled_at", { ascending: false });
      if (error) throw error;
      return (data || []) as any[];
    },
    enabled: open && !!selectedKitId,
  });


  // SNs currently in OTHER kits (montado) per component product
  const { data: inKitSerials = [] } = useQuery({
    queryKey: ["kit-separation-inkit-sns", componentProductIds, sourceCompanyIds],
    queryFn: async () => {
      if (componentProductIds.length === 0) return [];
      const { data, error } = await supabase
        .from("kit_instance_serials")
        .select(
          "kit_instance_id, product_id, serial_number_id, " +
          "product_serial_numbers(id, serial_number, company_id, status), " +
          "kit_instances(id, name, status, kit_id, company_id, product_kits(name))",
        )
        .in("product_id", componentProductIds);
      if (error) throw error;
      return ((data || []) as any[]).filter(
        (r: any) =>
          r.kit_instances?.status === "montado" &&
          sourceCompanyIds.includes(r.kit_instances?.company_id) &&
          r.product_serial_numbers?.status === "em_kit",
      );
    },
    enabled: open && componentProductIds.length > 0,
  });


  const inKitByProduct = useMemo(() => {
    const map: Record<string, any[]> = {};
    inKitSerials.forEach((s: any) => {
      (map[s.product_id] ||= []).push(s);
    });
    return map;
  }, [inKitSerials]);

  // Track which SNs were chosen by other rows (to avoid reusing same SN twice)
  const chosenSerialIds = useMemo(() => {
    const set = new Set<string>();
    Object.values(selections).forEach((s) => {
      if (s.selectedSerialId) set.add(s.selectedSerialId);
      if (s.replacementSerialId) set.add(s.replacementSerialId);
    });
    return set;
  }, [selections]);

  const setRow = (rowId: string, patch: Partial<{ selectedSerialId: string; replacementSerialId: string }>) => {
    setSelections((prev) => {
      const cur = prev[rowId] || { selectedSerialId: "", replacementSerialId: "" };
      return { ...prev, [rowId]: { ...cur, ...patch } };
    });
  };

  const allComplete = useMemo(() => {
    if (!selectedKit) return false;
    if (mode === "reuse") return !!reuseInstanceId;
    if (componentRows.length === 0) return false;
    return componentRows.every((row) => {
      const sel = selections[row.row_id];
      if (!sel?.selectedSerialId) return false;
      // If picked from another kit, replacement is required
      const fromKit = (inKitByProduct[row.product_id] || []).find(
        (s: any) => s.serial_number_id === sel.selectedSerialId,
      );
      if (fromKit && !sel.replacementSerialId) return false;
      return true;
    });
  }, [selectedKit, mode, reuseInstanceId, componentRows, selections, inKitByProduct]);

  const handleConfirm = () => {
    if (!selectedKit) return;
    if (!allComplete) {
      toast.error("Complete todos os componentes do kit antes de adicionar.");
      return;
    }

    const localId = `kit_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;

    if (mode === "reuse") {
      const inst = existingInstances.find((i: any) => i.id === reuseInstanceId);
      const components: KitComponentAllocation[] = (inst?.kit_instance_serials || []).map((s: any) => {
        const item = (selectedKit.product_kit_items || []).find((it: any) => it.product_id === s.product_id);
        return {
          kit_item_id: item?.id || "",
          product_id: s.product_id,
          product_name: (selectedKit.product_kit_items || []).find((it: any) => it.product_id === s.product_id)?.products?.name || "Produto",
          selected_serial_id: s.serial_number_id,
          selected_serial_number: s.product_serial_numbers?.serial_number || "",
          source_kit_instance_id: null,
          replacement_serial_id: null,
        };
      });
      onConfirm({
        local_id: localId,
        kit_id: selectedKit.id,
        kit_name: selectedKit.name,
        mode: "reuse",
        reused_instance_id: reuseInstanceId,
        reused_instance_name: inst?.name || null,
        components,
      });
    } else {
      const components: KitComponentAllocation[] = componentRows.map((row) => {
        const sel = selections[row.row_id];
        const fromKit = (inKitByProduct[row.product_id] || []).find((s: any) => s.serial_number_id === sel.selectedSerialId);
        const repl = (inKitByProduct[row.product_id] || []).find((s: any) => s.serial_number_id === sel.replacementSerialId);
        return {
          kit_item_id: row.kit_item_id,
          product_id: row.product_id,
          product_name: row.product_name,
          selected_serial_id: sel.selectedSerialId,
          selected_serial_number: fromKit?.product_serial_numbers?.serial_number || "",
          source_kit_instance_id: fromKit?.kit_instance_id || null,
          replacement_serial_id: sel.replacementSerialId || null,
          replacement_serial_number: repl?.product_serial_numbers?.serial_number || null,
        };
      });
      onConfirm({
        local_id: localId,
        kit_id: selectedKit.id,
        kit_name: selectedKit.name,
        mode: "build",
        reused_instance_id: null,
        components,
      });
    }
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        className={cn("max-w-2xl max-h-[90vh] flex flex-col p-0", isDark && "bg-[#161b22] border-white/10")}
        onPointerDownOutside={(e) => e.preventDefault()}
        onEscapeKeyDown={(e) => e.preventDefault()}
      >
        <DialogHeader className={cn("p-4 border-b", isDark && "border-white/10")}>
          <DialogTitle className={cn("flex items-center gap-2", isDark && "text-white")}>
            <Boxes className="h-5 w-5" /> Adicionar Kit à Separação
          </DialogTitle>
        </DialogHeader>

        <ScrollArea className="flex-1 min-h-0">
          <div className="p-4 space-y-4">
            <div className="space-y-1.5">
              <Label className={cn("text-xs font-bold uppercase opacity-70", isDark && "text-slate-300")}>Modelo de Kit</Label>
              <Select value={selectedKitId} onValueChange={(v) => { setSelectedKitId(v); setSelections({}); setReuseInstanceId(""); }}>
                <SelectTrigger className={cn("h-9 text-sm", isDark && "bg-white/5 border-white/20 text-white")}>
                  <SelectValue placeholder="Selecione um modelo de kit..." />
                </SelectTrigger>
                <SelectContent>
                  {kits.length === 0 ? (
                    <div className="p-3 text-xs text-muted-foreground">Nenhum kit cadastrado</div>
                  ) : (
                    kits.map((k: any) => (
                      <SelectItem key={k.id} value={k.id}>
                        {k.name} ({(k.product_kit_items || []).length} componentes)
                      </SelectItem>
                    ))
                  )}
                </SelectContent>
              </Select>
            </div>

            {selectedKit && (
              <>
                <div className="grid grid-cols-2 gap-2">
                  <Button
                    type="button"
                    variant={mode === "reuse" ? "default" : "outline"}
                    onClick={() => setMode("reuse")}
                    className="h-auto py-2 flex flex-col items-start gap-0.5"
                    disabled={existingInstances.length === 0}
                  >
                    <span className="flex items-center gap-1.5 text-xs font-bold">
                      <Recycle className="h-3.5 w-3.5" /> Aproveitar montado
                    </span>
                    <span className="text-[10px] opacity-70">{existingInstances.length} disponível(eis)</span>
                  </Button>
                  <Button
                    type="button"
                    variant={mode === "build" ? "default" : "outline"}
                    onClick={() => setMode("build")}
                    className="h-auto py-2 flex flex-col items-start gap-0.5"
                  >
                    <span className="flex items-center gap-1.5 text-xs font-bold">
                      <Sparkles className="h-3.5 w-3.5" /> Montar novo kit
                    </span>
                    <span className="text-[10px] opacity-70">Selecionar SNs</span>
                  </Button>
                </div>

                {mode === "reuse" ? (
                  <div className="space-y-1.5">
                    <Label className={cn("text-xs font-bold uppercase opacity-70", isDark && "text-slate-300")}>Kit montado</Label>
                    <Select value={reuseInstanceId} onValueChange={setReuseInstanceId}>
                      <SelectTrigger className={cn("h-9 text-sm", isDark && "bg-white/5 border-white/20 text-white")}>
                        <SelectValue placeholder="Selecione um kit já montado..." />
                      </SelectTrigger>
                      <SelectContent>
                        {existingInstances.map((inst: any) => (
                          <SelectItem key={inst.id} value={inst.id}>
                            {inst.name || `Kit #${String(inst.id).slice(0, 6)}`} — {(inst.kit_instance_serials || []).length} SNs
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    {reuseInstanceId && (
                      <div className={cn("text-[11px] p-2 rounded border", isDark ? "border-white/10 bg-white/5" : "border-slate-200 bg-slate-50")}>
                        <div className="font-bold mb-1 opacity-70">SNs do kit:</div>
                        <div className="space-y-0.5 font-mono">
                          {(existingInstances.find((i: any) => i.id === reuseInstanceId)?.kit_instance_serials || []).map((s: any) => (
                            <div key={s.serial_number_id}>• {s.product_serial_numbers?.serial_number}</div>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <Label className={cn("text-xs font-bold uppercase opacity-70", isDark && "text-slate-300")}>
                        Componentes do kit ({componentRows.length})
                      </Label>
                      {allComplete ? (
                        <Badge className="bg-emerald-500/10 text-emerald-500 border-emerald-500/30 text-[10px]">
                          <CheckCircle2 className="h-3 w-3 mr-1" /> Kit completo
                        </Badge>
                      ) : (
                        <Badge variant="outline" className="border-amber-500/40 text-amber-500 text-[10px]">
                          <AlertTriangle className="h-3 w-3 mr-1" /> Faltam SNs
                        </Badge>
                      )}
                    </div>

                    {componentRows.map((row) => {
                      const sel = selections[row.row_id] || { selectedSerialId: "", replacementSerialId: "" };
                      
                      const inKit = inKitByProduct[row.product_id] || [];
                      const isFromKit = !!inKit.find((s: any) => s.serial_number_id === sel.selectedSerialId);
                      const sourceKit = inKit.find((s: any) => s.serial_number_id === sel.selectedSerialId);

                      return (
                        <div
                          key={row.row_id}
                          className={cn("p-2.5 rounded-lg border space-y-2", isDark ? "border-white/10 bg-white/[0.02]" : "border-slate-200 bg-white")}
                        >
                          <div className="flex items-center justify-between">
                            <span className={cn("text-xs font-bold", isDark && "text-slate-200")}>{row.product_name}</span>
                            {sel.selectedSerialId && (
                              <Badge variant="outline" className="text-[9px] h-4">
                                De outro kit
                              </Badge>
                            )}
                          </div>

                          <SearchableSnCombobox
                            value={sel.selectedSerialId}
                            onChange={(v) => setRow(row.row_id, { selectedSerialId: v, replacementSerialId: "" })}
                            options={inKit as SnOption[]}
                            chosenSerialIds={chosenSerialIds}
                            isDark={isDark}
                            placeholder="Selecione um SN..."
                            emptyText="Nenhum SN disponível para este produto"
                          />

                          {isFromKit && (
                            <div className="space-y-1 pt-1 border-t border-dashed">
                              <Label className="text-[10px] text-amber-500 font-bold">
                                Reposição obrigatória no kit de origem ({sourceKit?.kit_instances?.name || "Kit"})
                              </Label>
                              <SearchableSnCombobox
                                value={sel.replacementSerialId}
                                onChange={(v) => setRow(row.row_id, { replacementSerialId: v })}
                                options={(inKit as SnOption[]).filter((s) => s.kit_instance_id !== sourceKit?.kit_instance_id)}
                                chosenSerialIds={chosenSerialIds}
                                isDark={isDark}
                                placeholder="Selecione SN de reposição..."
                                emptyText="Sem SN disponível em outro kit para reposição"
                              />
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </>
            )}
          </div>
        </ScrollArea>

        <DialogFooter className={cn("p-4 border-t", isDark && "border-white/10 bg-white/[0.02]")}>
          <Button variant="ghost" onClick={() => onOpenChange(false)}>Cancelar</Button>
          <Button onClick={handleConfirm} disabled={!selectedKit || !allComplete}>
            Adicionar Kit
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};

export default KitSeparationPicker;
