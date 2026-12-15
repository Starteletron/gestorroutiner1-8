import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useClient } from "@/contexts/ClientContext";
import { useToast } from "@/hooks/use-toast";
import { useClientThemeClasses } from "@/hooks/useClientThemeClasses";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Plus, X, MapPin, Layers } from "lucide-react";
import { cn } from "@/lib/utils";

const LOCATION_TYPES = [
  { key: "zona", label: "Zona / Setor", placeholder: "Ex: A, Zona 1, Seco" },
  { key: "corredor", label: "Corredor", placeholder: "Ex: C3, Corredor 5" },
  { key: "prateleira", label: "Rack", placeholder: "Ex: R2, Rack B" },
  { key: "nivel", label: "Nível", placeholder: "Ex: N1, Nível 3" },
  { key: "bloco", label: "Bloco / Posição", placeholder: "Ex: B1, Posição 4" },
] as const;

type LocationType = typeof LOCATION_TYPES[number]["key"];

const StockLocationManager = () => {
  const { selectedCompany } = useClient();
  const { toast } = useToast();
  const { isDark, theme } = useClientThemeClasses();
  const queryClient = useQueryClient();
  const [newValues, setNewValues] = useState<Record<string, string>>({});
  const [bulkOpen, setBulkOpen] = useState(false);
  const [bulkType, setBulkType] = useState<string>("bloco");
  const [bulkPrefix, setBulkPrefix] = useState("");
  const [bulkStart, setBulkStart] = useState(1);
  const [bulkEnd, setBulkEnd] = useState(100);

  const { data: options, isLoading } = useQuery({
    queryKey: ["stock-location-options", selectedCompany?.id],
    queryFn: async () => {
      if (!selectedCompany?.id) return [];
      const { data, error } = await supabase
        .from("stock_location_options" as any)
        .select("*")
        .eq("company_id", selectedCompany.id)
        .order("tipo")
        .order("valor");
      if (error) throw error;
      return data as any[];
    },
    enabled: !!selectedCompany?.id,
  });

  const addMutation = useMutation({
    mutationFn: async ({ tipo, valor }: { tipo: string; valor: string }) => {
      if (!selectedCompany?.id) throw new Error("Empresa não selecionada");
      const { error } = await (supabase.from("stock_location_options" as any).insert({
        company_id: selectedCompany.id,
        tipo,
        valor: valor.trim(),
      }) as any);
      if (error) throw error;
    },
    onSuccess: (_, vars) => {
      queryClient.invalidateQueries({ queryKey: ["stock-location-options"] });
      setNewValues((prev) => ({ ...prev, [vars.tipo]: "" }));
      toast({ title: "Opção adicionada" });
    },
    onError: (error: any) => {
      const msg = error?.message?.includes("unique") ? "Valor já cadastrado" : error?.message;
      toast({ title: "Erro", description: msg, variant: "destructive" });
    },
  });

  const bulkMutation = useMutation({
    mutationFn: async ({ tipo, prefix, start, end }: { tipo: string; prefix: string; start: number; end: number }) => {
      if (!selectedCompany?.id) throw new Error("Empresa não selecionada");
      const rows = [];
      for (let i = start; i <= end; i++) {
        rows.push({
          company_id: selectedCompany.id,
          tipo,
          valor: prefix ? `${prefix}${i}` : String(i),
        });
      }
      // Insert in batches of 500
      for (let b = 0; b < rows.length; b += 500) {
        const batch = rows.slice(b, b + 500);
        const { error } = await (supabase.from("stock_location_options" as any).upsert(batch, { onConflict: "company_id,tipo,valor", ignoreDuplicates: true }) as any);
        if (error) throw error;
      }
      return rows.length;
    },
    onSuccess: (count) => {
      queryClient.invalidateQueries({ queryKey: ["stock-location-options"] });
      setBulkOpen(false);
      toast({ title: "Cadastro em lote concluído", description: `${count} opções criadas.` });
    },
    onError: (error: any) => {
      toast({ title: "Erro no cadastro em lote", description: error.message, variant: "destructive" });
    },
  });

  const deleteMutation = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await (supabase.from("stock_location_options" as any).delete().eq("id", id) as any);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["stock-location-options"] });
    },
    onError: (error: any) => {
      toast({ title: "Erro ao excluir", description: error.message, variant: "destructive" });
    },
  });

  const deleteAllMutation = useMutation({
    mutationFn: async (tipo: string) => {
      if (!selectedCompany?.id) throw new Error("Empresa não selecionada");
      const { error } = await (supabase.from("stock_location_options" as any).delete().eq("company_id", selectedCompany.id).eq("tipo", tipo) as any);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["stock-location-options"] });
      toast({ title: "Todos removidos" });
    },
    onError: (error: any) => {
      toast({ title: "Erro", description: error.message, variant: "destructive" });
    },
  });

  const naturalSort = (a: string, b: string) =>
    a.localeCompare(b, undefined, { numeric: true, sensitivity: "base" });

  const getOptionsForType = (tipo: string) =>
    (options || []).filter((o: any) => o.tipo === tipo).sort((a: any, b: any) => naturalSort(a.valor, b.valor));

  const handleAdd = (tipo: string) => {
    const val = (newValues[tipo] || "").trim();
    if (!val) return;
    addMutation.mutate({ tipo, valor: val });
  };

  const bulkCount = bulkEnd - bulkStart + 1;
  const bulkPreview = bulkCount > 0
    ? [bulkStart, bulkStart + 1, bulkStart + 2].filter(n => n <= bulkEnd).map(n => bulkPrefix ? `${bulkPrefix}${n}` : String(n)).join(", ") + (bulkCount > 3 ? ` ... ${bulkPrefix ? `${bulkPrefix}${bulkEnd}` : bulkEnd}` : "")
    : "";

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between mb-1">
        <div className="flex items-center gap-2">
          <MapPin className={cn("h-5 w-5", isDark ? "text-[#5b9bd5]" : "text-[#1e3a5f]")} />
          <div>
            <p className={cn("text-sm font-semibold", theme.textPrimary)}>Localização do Estoque</p>
            <p className={cn("text-xs", theme.textSecondary)}>
              Cadastre opções de localização para selecionar ao cadastrar produtos
            </p>
          </div>
        </div>
        <Button
          size="sm"
          variant="outline"
          className={cn("gap-1.5 text-xs", theme.border)}
          onClick={() => setBulkOpen(true)}
        >
          <Layers className="h-3.5 w-3.5" />
          Cadastro em Lote
        </Button>
      </div>

      {LOCATION_TYPES.map(({ key, label, placeholder }) => {
        const items = getOptionsForType(key);
        return (
          <div key={key} className="space-y-2">
            <div className="flex items-center justify-between">
              <Label className={cn("text-xs font-medium", theme.textSecondary)}>
                {label} {items.length > 0 && <span className="opacity-60">({items.length})</span>}
              </Label>
              {items.length > 3 && (
                <button
                  onClick={() => {
                    if (confirm(`Remover todas as ${items.length} opções de "${label}"?`)) {
                      deleteAllMutation.mutate(key);
                    }
                  }}
                  className={cn("text-[10px] hover:underline", isDark ? "text-red-400/70" : "text-red-500/70")}
                >
                  Remover todos
                </button>
              )}
            </div>
            <div className="flex gap-2">
              <Input
                value={newValues[key] || ""}
                onChange={(e) => setNewValues((prev) => ({ ...prev, [key]: e.target.value }))}
                placeholder={placeholder}
                className={cn("h-8 text-xs flex-1", theme.inputBg, theme.border, theme.textPrimary)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    handleAdd(key);
                  }
                }}
              />
              <Button
                size="sm"
                variant="outline"
                className={cn("h-8 px-2", theme.border)}
                onClick={() => handleAdd(key)}
                disabled={!(newValues[key] || "").trim()}
              >
                <Plus className="h-3.5 w-3.5" />
              </Button>
            </div>
            {items.length > 0 && (
              <div className="flex flex-wrap gap-1.5 max-h-[120px] overflow-y-auto">
                {items.map((item: any) => (
                  <span
                    key={item.id}
                    className={cn(
                      "inline-flex items-center gap-1 px-2 py-0.5 text-xs rounded-sm",
                      isDark ? "bg-white/5 text-white/80" : "bg-slate-100 text-slate-700"
                    )}
                  >
                    {item.valor}
                    <button
                      onClick={() => deleteMutation.mutate(item.id)}
                      className="opacity-50 hover:opacity-100 transition-opacity"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </span>
                ))}
              </div>
            )}
          </div>
        );
      })}

      {/* Bulk creation dialog */}
      <Dialog open={bulkOpen} onOpenChange={setBulkOpen}>
        <DialogContent className={cn("sm:max-w-md", isDark ? "bg-[#0a0a0a] border-white/10" : "")}>
          <DialogHeader>
            <DialogTitle className={theme.textPrimary}>Cadastro em Lote</DialogTitle>
            <DialogDescription className={theme.textSecondary}>
              Gere múltiplas opções de localização automaticamente com numeração sequencial.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 pt-2">
            <div className="space-y-1.5">
              <Label className={cn("text-xs", theme.textSecondary)}>Tipo de localização</Label>
              <Select value={bulkType} onValueChange={setBulkType}>
                <SelectTrigger className={cn("h-9 text-sm", theme.inputBg, theme.border, theme.textPrimary)}>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {LOCATION_TYPES.map(lt => (
                    <SelectItem key={lt.key} value={lt.key}>{lt.label}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label className={cn("text-xs", theme.textSecondary)}>Prefixo <span className="text-red-400">*</span></Label>
              <Input
                value={bulkPrefix}
                onChange={(e) => setBulkPrefix(e.target.value)}
                placeholder="Ex: B, Bloco-, Pos"
                className={cn("h-9 text-sm", theme.inputBg, theme.border, theme.textPrimary)}
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label className={cn("text-xs", theme.textSecondary)}>De (número inicial)</Label>
                <Input
                  type="number"
                  min={1}
                  value={bulkStart}
                  onChange={(e) => setBulkStart(Math.max(1, Number(e.target.value) || 1))}
                  className={cn("h-9 text-sm", theme.inputBg, theme.border, theme.textPrimary)}
                />
              </div>
              <div className="space-y-1.5">
                <Label className={cn("text-xs", theme.textSecondary)}>Até (número final)</Label>
                <Input
                  type="number"
                  min={bulkStart}
                  value={bulkEnd}
                  onChange={(e) => setBulkEnd(Math.max(bulkStart, Number(e.target.value) || bulkStart))}
                  className={cn("h-9 text-sm", theme.inputBg, theme.border, theme.textPrimary)}
                />
              </div>
            </div>

            {bulkCount > 0 && (
              <div className={cn("p-3 rounded-lg text-xs space-y-1", isDark ? "bg-white/5" : "bg-slate-50")}>
                <p className={theme.textSecondary}>
                  <strong className={theme.textPrimary}>{bulkCount.toLocaleString()}</strong> opções serão criadas
                </p>
                <p className={cn("font-mono text-[11px]", theme.textSecondary)}>
                  {bulkPreview}
                </p>
              </div>
            )}

            <Button
              className={cn(
                "w-full gap-2",
                "bg-gradient-to-r from-[#1e3a5f] to-[#2a4f7f] text-white",
                "hover:from-[#1a3355] hover:to-[#254570]"
              )}
              disabled={bulkCount <= 0 || bulkCount > 10000 || !bulkPrefix.trim() || bulkMutation.isPending}
              onClick={() => bulkMutation.mutate({ tipo: bulkType, prefix: bulkPrefix, start: bulkStart, end: bulkEnd })}
            >
              <Layers className="h-4 w-4" />
              {bulkMutation.isPending ? "Criando..." : `Criar ${bulkCount.toLocaleString()} opções`}
            </Button>

            {bulkCount > 10000 && (
              <p className="text-xs text-red-400">Máximo de 10.000 por vez.</p>
            )}
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default StockLocationManager;
