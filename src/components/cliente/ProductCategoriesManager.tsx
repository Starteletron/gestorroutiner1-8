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
import { Plus, Pencil, Trash2, Search, Tag } from "lucide-react";
import { cn } from "@/lib/utils";

interface CategoryForm {
  id?: string;
  name: string;
  description: string;
  color: string;
}

const initialForm: CategoryForm = { name: "", description: "", color: "#3b82f6" };

const PRESET_COLORS = [
  "#3b82f6", "#10b981", "#f59e0b", "#ef4444", "#8b5cf6",
  "#ec4899", "#06b6d4", "#84cc16", "#f97316", "#6366f1",
];

const ProductCategoriesManager = () => {
  const { selectedCompany } = useClient();
  const { toast } = useToast();
  const { isDark, theme } = useClientThemeClasses();
  const queryClient = useQueryClient();
  const { canWrite } = useModuleWriteAccess();
  const canManage =
    canWrite("pdv") ||
    canWrite("pdv_configuracoes") ||
    canWrite("armazem") ||
    canWrite("warehouse") ||
    canWrite("estoque") ||
    canWrite("gestao_armazem") ||
    canWrite("armazem_estoque") ||
    canWrite("estoque_configuracoes");

  const [dialogOpen, setDialogOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [toDelete, setToDelete] = useState<any>(null);
  const [form, setForm] = useState<CategoryForm>(initialForm);
  const [searchTerm, setSearchTerm] = usePersistentFilter("ProductCategoriesManager:searchTerm", "");

  const { data: categories, isLoading } = useQuery({
    queryKey: ["product-categories", selectedCompany?.id],
    queryFn: async () => {
      if (!selectedCompany?.id) return [];
      const { data, error } = await supabase
        .from("product_categories" as any)
        .select("*")
        .eq("company_id", selectedCompany.id)
        .order("name");
      if (error) throw error;
      return data as any[];
    },
    enabled: !!selectedCompany?.id,
  });

  // Count products per category
  const { data: productCounts } = useQuery({
    queryKey: ["product-category-counts", selectedCompany?.id],
    queryFn: async () => {
      if (!selectedCompany?.id) return {};
      const { data, error } = await supabase
        .from("products")
        .select("category_id")
        .eq("company_id", selectedCompany.id)
        .not("category_id", "is", null);
      if (error) throw error;
      const counts: Record<string, number> = {};
      (data || []).forEach((row: any) => {
        counts[row.category_id] = (counts[row.category_id] || 0) + 1;
      });
      return counts;
    },
    enabled: !!selectedCompany?.id,
  });

  const saveMutation = useMutation({
    mutationFn: async (data: CategoryForm) => {
      if (!selectedCompany?.id) throw new Error("Empresa não selecionada");
      const payload = {
        company_id: selectedCompany.id,
        name: data.name.trim(),
        description: data.description || null,
        color: data.color || null,
      };
      if (data.id) {
        const { error } = await (supabase.from("product_categories" as any).update(payload).eq("id", data.id) as any);
        if (error) throw error;
      } else {
        const { error } = await (supabase.from("product_categories" as any).insert(payload) as any);
        if (error) throw error;
      }
    },
    onSuccess: () => {
      toast({ title: `Categoria ${form.id ? "atualizada" : "criada"} com sucesso!` });
      setDialogOpen(false);
      setForm(initialForm);
      queryClient.invalidateQueries({ queryKey: ["product-categories"] });
    },
    onError: (error: any) => {
      const msg = error?.message?.includes("unique") ? "Já existe uma categoria com este nome" : error?.message;
      toast({ title: "Erro ao salvar categoria", description: msg, variant: "destructive" });
    },
  });

  const deleteMutation = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await (supabase.from("product_categories" as any).delete().eq("id", id) as any);
      if (error) throw error;
    },
    onSuccess: () => {
      toast({ title: "Categoria excluída com sucesso!" });
      setDeleteOpen(false);
      setToDelete(null);
      queryClient.invalidateQueries({ queryKey: ["product-categories"] });
      queryClient.invalidateQueries({ queryKey: ["product-category-counts"] });
    },
    onError: (error: any) => {
      toast({ title: "Erro ao excluir", description: error.message, variant: "destructive" });
    },
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.name.trim()) {
      toast({ title: "Nome da categoria é obrigatório", variant: "destructive" });
      return;
    }
    saveMutation.mutate(form);
  };

  const handleEdit = (cat: any) => {
    setForm({ id: cat.id, name: cat.name, description: cat.description || "", color: cat.color || "#3b82f6" });
    setDialogOpen(true);
  };

  const filtered = (categories || []).filter((c: any) =>
    c.name.toLowerCase().includes(searchTerm.toLowerCase())
  );

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className={cn("w-10 h-10 rounded-xl flex items-center justify-center", isDark ? "bg-[#1e3a5f]/40" : "bg-[#1e3a5f]/10")}>
            <Tag className={cn("h-5 w-5", isDark ? "text-[#5b9bd5]" : "text-[#1e3a5f]")} />
          </div>
          <div>
            <h3 className={cn("text-sm font-semibold", theme.textPrimary)}>Categorias de Produtos</h3>
            <p className={cn("text-xs", theme.textSecondary)}>Organize seus produtos em categorias</p>
          </div>
        </div>
        {canManage && (
          <Button
            size="sm"
            onClick={() => { setForm(initialForm); setDialogOpen(true); }}
            className={cn("h-8 text-xs", theme.accentBg, "text-white hover:opacity-90")}
          >
            <Plus className="h-3.5 w-3.5 mr-1.5" />
            Nova Categoria
          </Button>
        )}
      </div>

      {(categories || []).length > 3 && (
        <div className="relative">
          <Search className={cn("absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4", theme.textSecondary)} />
          <Input
            placeholder="Buscar categoria..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className={cn("pl-9 h-9 text-sm", theme.inputBg, theme.border, theme.textPrimary)}
          />
        </div>
      )}

      {isLoading ? (
        <div className={cn("text-center py-6 text-sm", theme.textSecondary)}>Carregando...</div>
      ) : filtered.length === 0 ? (
        <div className={cn("text-center py-8", theme.textSecondary)}>
          <Tag className="h-8 w-8 mx-auto mb-2 opacity-30" />
          <p className="text-sm font-medium">Nenhuma categoria cadastrada</p>
          <p className="text-xs mt-1">Crie categorias para organizar seus produtos</p>
        </div>
      ) : (
        <div className="space-y-0 divide-y divide-border/40">
          {filtered.map((cat: any) => {
            const count = productCounts?.[cat.id] || 0;
            return (
              <div
                key={cat.id}
                className={cn(
                  "flex items-center justify-between gap-3 py-3 px-1 transition-colors",
                  isDark ? "hover:bg-white/[0.03]" : "hover:bg-slate-50/80"
                )}
              >
                <div className="flex items-center gap-3 min-w-0 flex-1">
                  <div
                    className="w-3.5 h-3.5 rounded-full shrink-0 border border-black/10"
                    style={{ backgroundColor: cat.color || "#3b82f6" }}
                  />
                  <div className="min-w-0 flex-1">
                    <p className={cn("text-sm font-medium truncate", theme.textPrimary)}>{cat.name}</p>
                    <div className="flex items-center gap-3 mt-0.5">
                      {cat.description && (
                        <p className={cn("text-xs truncate", theme.textSecondary)}>{cat.description}</p>
                      )}
                      <span className={cn("text-[10px] shrink-0", count > 0 ? (isDark ? "text-blue-400" : "text-blue-600") : theme.textSecondary)}>
                        {count} {count === 1 ? "produto" : "produtos"}
                      </span>
                    </div>
                  </div>
                </div>
                {canManage && (
                  <div className="flex items-center gap-1 shrink-0">
                    <Button variant="ghost" size="icon" className="h-7 w-7" onClick={() => handleEdit(cat)}>
                      <Pencil className={cn("h-3.5 w-3.5", theme.textSecondary)} />
                    </Button>
                    <Button variant="ghost" size="icon" className="h-7 w-7" onClick={() => { setToDelete(cat); setDeleteOpen(true); }}>
                      <Trash2 className="h-3.5 w-3.5 text-destructive" />
                    </Button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Create/Edit Dialog */}
      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent 
          className={cn("max-w-md", isDark && "bg-[#161b22] border-white/10")}
          onPointerDownOutside={(e) => e.preventDefault()}
          onEscapeKeyDown={(e) => e.preventDefault()}
        >
          <DialogHeader>
            <DialogTitle className={theme.textPrimary}>
              {form.id ? "Editar Categoria" : "Nova Categoria"}
            </DialogTitle>
          </DialogHeader>
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-2">
              <Label className={theme.textSecondary}>Nome *</Label>
              <Input
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                placeholder="Ex: Peças, Acessórios, Eletrônicos"
                className={cn(theme.inputBg, theme.border, theme.textPrimary)}
                required
              />
            </div>
            <div className="space-y-2">
              <Label className={theme.textSecondary}>Descrição</Label>
              <Input
                value={form.description}
                onChange={(e) => setForm({ ...form, description: e.target.value })}
                placeholder="Descrição opcional..."
                className={cn(theme.inputBg, theme.border, theme.textPrimary)}
              />
            </div>
            <div className="space-y-2">
              <Label className={theme.textSecondary}>Cor</Label>
              <div className="flex items-center gap-2 flex-wrap">
                {PRESET_COLORS.map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => setForm({ ...form, color: c })}
                    className={cn(
                      "w-7 h-7 rounded-full border-2 transition-transform",
                      form.color === c ? "scale-110 border-white shadow-lg" : "border-transparent hover:scale-105"
                    )}
                    style={{ backgroundColor: c }}
                  />
                ))}
              </div>
            </div>
            <Button
              type="submit"
              className={cn("w-full", theme.accentBg, "text-white hover:opacity-90")}
              disabled={saveMutation.isPending}
            >
              {saveMutation.isPending ? "Salvando..." : form.id ? "Atualizar" : "Criar Categoria"}
            </Button>
          </form>
        </DialogContent>
      </Dialog>

      {/* Delete Confirmation */}
      <AlertDialog open={deleteOpen} onOpenChange={setDeleteOpen}>
        <AlertDialogContent className={cn(isDark && "bg-[#161b22] border-white/10")}>
          <AlertDialogHeader>
            <AlertDialogTitle className={theme.textPrimary}>Excluir categoria?</AlertDialogTitle>
            <AlertDialogDescription>
              Ao excluir <strong>{toDelete?.name}</strong>, os produtos vinculados ficarão sem categoria.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className={cn(isDark && "bg-white/5 border-white/15 text-white hover:bg-white/10")}>
              Cancelar
            </AlertDialogCancel>
            <AlertDialogAction
              onClick={() => toDelete && deleteMutation.mutate(toDelete.id)}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              Excluir
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
};

export default ProductCategoriesManager;
