import { usePersistentFilter } from "@/hooks/usePersistentFilter";
import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useClient } from "@/contexts/ClientContext";
import { useToast } from "@/hooks/use-toast";
import { useClientThemeClasses } from "@/hooks/useClientThemeClasses";
import { useModuleWriteAccess } from "@/hooks/useModuleWriteAccess";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Plus, Pencil, Trash2, Search, Palette } from "lucide-react";
import { cn } from "@/lib/utils";

interface ColorForm {
  id?: string;
  name: string;
  hex_code: string;
}

const initialForm: ColorForm = { name: "", hex_code: "#000000" };

const PRESET_COLORS = [
  "#000000", "#ffffff", "#ef4444", "#f97316", "#f59e0b",
  "#84cc16", "#10b981", "#06b6d4", "#3b82f6", "#8b5cf6",
  "#ec4899", "#78716c", "#1e3a5f", "#fbbf24", "#a855f7",
  "#14b8a6", "#e11d48", "#0ea5e9", "#d946ef", "#64748b",
];

const ProductColorsManager = () => {
  const { selectedCompany } = useClient();
  const { toast } = useToast();
  const { isDark, theme } = useClientThemeClasses();
  const queryClient = useQueryClient();
  const { canWrite } = useModuleWriteAccess();
  const canManage = canWrite("pdv") || canWrite("pdv_configuracoes");

  const [dialogOpen, setDialogOpen] = useState(false);
  const [form, setForm] = useState<ColorForm>(initialForm);
  const [search, setSearch] = usePersistentFilter("ProductColorsManager:search", "");
  const [deleteId, setDeleteId] = useState<string | null>(null);

  const { data: colors = [], isLoading } = useQuery({
    queryKey: ["product-colors", selectedCompany?.id],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("product_colors")
        .select("*")
        .eq("company_id", selectedCompany!.id)
        .order("name");
      if (error) throw error;
      return data;
    },
    enabled: !!selectedCompany?.id,
  });

  const saveMutation = useMutation({
    mutationFn: async (values: ColorForm) => {
      if (values.id) {
        const { error } = await supabase
          .from("product_colors")
          .update({ name: values.name, hex_code: values.hex_code })
          .eq("id", values.id);
        if (error) throw error;
      } else {
        const { error } = await supabase
          .from("product_colors")
          .insert({ name: values.name, hex_code: values.hex_code, company_id: selectedCompany!.id });
        if (error) throw error;
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["product-colors"] });
      setDialogOpen(false);
      setForm(initialForm);
      toast({ title: form.id ? "Cor atualizada" : "Cor cadastrada" });
    },
    onError: (err: any) => {
      toast({ title: "Erro", description: err.message, variant: "destructive" });
    },
  });

  const deleteMutation = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("product_colors").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["product-colors"] });
      setDeleteId(null);
      toast({ title: "Cor removida" });
    },
    onError: (err: any) => {
      toast({ title: "Erro", description: err.message, variant: "destructive" });
    },
  });

  const filtered = colors.filter((c: any) =>
    c.name.toLowerCase().includes(search.toLowerCase())
  );

  const handleEdit = (color: any) => {
    setForm({ id: color.id, name: color.name, hex_code: color.hex_code });
    setDialogOpen(true);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.name.trim()) return;
    saveMutation.mutate(form);
  };

  return (
    <div className={cn("rounded-xl border p-4 space-y-4", theme.cardBg, theme.border)}>
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Palette className="h-5 w-5" style={{ color: "#8b5cf6" }} />
          <h3 className={cn("font-semibold", theme.textPrimary)}>Cores de Produtos</h3>
          <span className={cn("text-xs px-2 py-0.5 rounded-full", theme.mutedBg, theme.textSecondary)}>
            {colors.length}
          </span>
        </div>
        {canManage && (
          <Button
            size="sm"
            onClick={() => { setForm(initialForm); setDialogOpen(true); }}
            className="gap-1.5"
          >
            <Plus className="h-3.5 w-3.5" /> Nova Cor
          </Button>
        )}
      </div>

      {colors.length > 5 && (
        <div className="relative">
          <Search className={cn("absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4", theme.textMuted)} />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Buscar cor..."
            className={cn("pl-9 h-9", theme.inputBg, theme.border, theme.textPrimary)}
          />
        </div>
      )}

      {isLoading ? (
        <div className={cn("text-sm text-center py-6", theme.textSecondary)}>Carregando...</div>
      ) : filtered.length === 0 ? (
        <div className={cn("text-sm text-center py-6", theme.textSecondary)}>
          {search ? "Nenhuma cor encontrada" : "Nenhuma cor cadastrada"}
        </div>
      ) : (
        <div className="flex flex-wrap gap-2">
          {filtered.map((color: any) => (
            <div
              key={color.id}
              className={cn(
                "flex items-center gap-2 px-3 py-2 rounded-lg border text-sm group transition-all",
                theme.cardBgAlt,
                theme.border
              )}
            >
              <span
                className="w-5 h-5 rounded-full border border-slate-300 shrink-0"
                style={{ backgroundColor: color.hex_code }}
              />
              <span className={cn("font-medium", theme.textPrimary)}>{color.name}</span>
              {canManage && (
                <div className="flex items-center gap-0.5 opacity-0 group-hover:opacity-100 transition-opacity ml-1">
                  <button onClick={() => handleEdit(color)} className="p-1 rounded hover:bg-black/10">
                    <Pencil className="h-3 w-3" />
                  </button>
                  <button onClick={() => setDeleteId(color.id)} className="p-1 rounded hover:bg-red-500/20 text-red-500">
                    <Trash2 className="h-3 w-3" />
                  </button>
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {/* Form Dialog */}
      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent 
          className={cn("max-w-md", isDark && "bg-[#161b22] border-white/10")}
          onPointerDownOutside={(e) => e.preventDefault()}
          onEscapeKeyDown={(e) => e.preventDefault()}
        >
          <DialogHeader>
            <DialogTitle className={theme.textPrimary}>
              {form.id ? "Editar Cor" : "Nova Cor"}
            </DialogTitle>
          </DialogHeader>
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-2">
              <Label className={theme.textSecondary}>Nome da Cor *</Label>
              <Input
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                placeholder="Ex: Azul Marinho, Vermelho, Branco..."
                className={cn(theme.inputBg, theme.border, theme.textPrimary)}
                required
              />
            </div>

            <div className="space-y-2">
              <Label className={theme.textSecondary}>Cor</Label>
              <div className="flex items-center gap-3">
                <input
                  type="color"
                  value={form.hex_code}
                  onChange={(e) => setForm({ ...form, hex_code: e.target.value })}
                  className="w-12 h-10 rounded-lg border cursor-pointer"
                />
                <Input
                  value={form.hex_code}
                  onChange={(e) => setForm({ ...form, hex_code: e.target.value })}
                  placeholder="#000000"
                  className={cn("w-28 font-mono text-sm", theme.inputBg, theme.border, theme.textPrimary)}
                />
                <div
                  className="w-10 h-10 rounded-lg border shadow-inner shrink-0"
                  style={{ backgroundColor: form.hex_code }}
                />
              </div>
            </div>

            <div className="space-y-2">
              <Label className={theme.textSecondary}>Cores Rápidas</Label>
              <div className="flex flex-wrap gap-2">
                {PRESET_COLORS.map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => setForm({ ...form, hex_code: c })}
                    className={cn(
                      "w-7 h-7 rounded-full border-2 transition-all hover:scale-110",
                      form.hex_code === c ? "border-blue-500 ring-2 ring-blue-500/30" : "border-slate-300"
                    )}
                    style={{ backgroundColor: c }}
                  />
                ))}
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="ghost" onClick={() => setDialogOpen(false)}>
                Cancelar
              </Button>
              <Button type="submit" disabled={saveMutation.isPending}>
                {saveMutation.isPending ? "Salvando..." : form.id ? "Atualizar" : "Cadastrar"}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      {/* Delete Confirmation */}
      <AlertDialog open={!!deleteId} onOpenChange={() => setDeleteId(null)}>
        <AlertDialogContent className={cn(isDark && "bg-[#161b22] border-white/10")}>
          <AlertDialogHeader>
            <AlertDialogTitle className={theme.textPrimary}>Remover cor?</AlertDialogTitle>
            <AlertDialogDescription>
              Produtos com esta cor ficarão sem cor atribuída.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => deleteId && deleteMutation.mutate(deleteId)}
              className="bg-red-600 hover:bg-red-700"
            >
              Remover
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
};

export default ProductColorsManager;
