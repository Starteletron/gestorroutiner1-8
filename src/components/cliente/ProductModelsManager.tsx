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
import { Textarea } from "@/components/ui/textarea";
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
import { Badge } from "@/components/ui/badge";
import { Plus, Pencil, Trash2, Search, Tag, Package } from "lucide-react";
import { cn } from "@/lib/utils";

interface ModelForm {
  id?: string;
  name: string;
  description: string;
  category: string;
}

const initialModelForm: ModelForm = {
  name: "",
  description: "",
  category: "",
};

const ProductModelsManager = () => {
  const { selectedCompany } = useClient();
  const { toast } = useToast();
  const { isDark, theme } = useClientThemeClasses();
  const queryClient = useQueryClient();
  const { canWrite } = useModuleWriteAccess();
  const canManage = canWrite("pdv");
  const [dialogOpen, setDialogOpen] = useState(false);
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [modelToDelete, setModelToDelete] = useState<any>(null);
  const [form, setForm] = useState<ModelForm>(initialModelForm);
  const [searchTerm, setSearchTerm] = usePersistentFilter("ProductModelsManager:searchTerm", "");

  // Fetch models
  const { data: models, isLoading } = useQuery({
    queryKey: ["product-models", selectedCompany?.id],
    queryFn: async () => {
      if (!selectedCompany?.id) return [];
      const { data, error } = await supabase
        .from("product_models" as any)
        .select("*")
        .eq("company_id", selectedCompany.id)
        .order("name");
      if (error) throw error;
      return data as any[];
    },
    enabled: !!selectedCompany?.id,
  });

  // Fetch compatibility counts per model
  const { data: compatCounts } = useQuery({
    queryKey: ["product-model-compat-counts", selectedCompany?.id],
    queryFn: async () => {
      if (!selectedCompany?.id) return {};
      const { data, error } = await supabase
        .from("product_model_compatibility" as any)
        .select("model_id, product_id")
        .in("model_id", (models || []).map((m: any) => m.id));
      if (error) throw error;
      const counts: Record<string, number> = {};
      (data || []).forEach((row: any) => {
        counts[row.model_id] = (counts[row.model_id] || 0) + 1;
      });
      return counts;
    },
    enabled: !!models && models.length > 0,
  });

  // Save mutation
  const saveMutation = useMutation({
    mutationFn: async (data: ModelForm) => {
      if (!selectedCompany?.id) throw new Error("Empresa não selecionada");
      const payload = {
        company_id: selectedCompany.id,
        name: data.name.trim(),
        description: data.description || null,
        category: data.category || null,
      };
      if (data.id) {
        const { error } = await (supabase.from("product_models" as any).update(payload).eq("id", data.id) as any);
        if (error) throw error;
      } else {
        const { error } = await (supabase.from("product_models" as any).insert(payload) as any);
        if (error) throw error;
      }
    },
    onSuccess: () => {
      toast({ title: `Modelo ${form.id ? "atualizado" : "criado"} com sucesso!` });
      setDialogOpen(false);
      setForm(initialModelForm);
      queryClient.invalidateQueries({ queryKey: ["product-models"] });
    },
    onError: (error: any) => {
      const msg = error?.message?.includes("unique") ? "Já existe um modelo com este nome" : error?.message;
      toast({ title: "Erro ao salvar modelo", description: msg, variant: "destructive" });
    },
  });

  // Delete mutation
  const deleteMutation = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await (supabase.from("product_models" as any).delete().eq("id", id) as any);
      if (error) throw error;
    },
    onSuccess: () => {
      toast({ title: "Modelo excluído com sucesso!" });
      setDeleteDialogOpen(false);
      setModelToDelete(null);
      queryClient.invalidateQueries({ queryKey: ["product-models"] });
      queryClient.invalidateQueries({ queryKey: ["product-model-compat-counts"] });
    },
    onError: (error: any) => {
      toast({ title: "Erro ao excluir", description: error.message, variant: "destructive" });
    },
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.name.trim()) {
      toast({ title: "Nome do modelo é obrigatório", variant: "destructive" });
      return;
    }
    saveMutation.mutate(form);
  };

  const handleEdit = (model: any) => {
    setForm({
      id: model.id,
      name: model.name,
      description: model.description || "",
      category: model.category || "",
    });
    setDialogOpen(true);
  };

  const handleDelete = (model: any) => {
    setModelToDelete(model);
    setDeleteDialogOpen(true);
  };

  const filteredModels = (models || []).filter((m: any) =>
    m.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
    (m.category || "").toLowerCase().includes(searchTerm.toLowerCase())
  );

  // Get unique categories
  const categories = [...new Set((models || []).map((m: any) => m.category).filter(Boolean))];

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h3 className={cn("text-sm font-semibold", theme.textPrimary)}>Modelos de Produto</h3>
          <p className={cn("text-xs", theme.textSecondary)}>
            Configure modelos/equipamentos para associar peças compatíveis
          </p>
        </div>
        {canManage && (
          <Button
            size="sm"
            onClick={() => { setForm(initialModelForm); setDialogOpen(true); }}
            className={cn("h-8 text-xs", theme.accentBg, "text-white hover:opacity-90")}
          >
            <Plus className="h-3.5 w-3.5 mr-1.5" />
            Novo Modelo
          </Button>
        )}
      </div>

      {/* Search */}
      <div className="relative">
        <Search className={cn("absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4", theme.textSecondary)} />
        <Input
          placeholder="Buscar modelo..."
          value={searchTerm}
          onChange={(e) => setSearchTerm(e.target.value)}
          className={cn("pl-9 h-9 text-sm", theme.inputBg, theme.border, theme.textPrimary)}
        />
      </div>

      {/* Categories summary */}
      {categories.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {categories.map((cat) => (
            <Badge
              key={cat}
              variant="outline"
              className={cn("text-[10px] cursor-pointer", isDark ? "border-white/20 text-white/70" : "border-slate-200")}
              onClick={() => setSearchTerm(cat as string)}
            >
              <Tag className="h-3 w-3 mr-1" />
              {cat as string}
            </Badge>
          ))}
        </div>
      )}

      {/* Models list */}
      {isLoading ? (
        <div className={cn("text-center py-8 text-sm", theme.textSecondary)}>Carregando...</div>
      ) : filteredModels.length === 0 ? (
        <div className={cn("text-center py-12", theme.textSecondary)}>
          <Package className="h-10 w-10 mx-auto mb-3 opacity-30" />
          <p className="text-sm font-medium">Nenhum modelo cadastrado</p>
          <p className="text-xs mt-1">Crie modelos para associar peças compatíveis</p>
        </div>
      ) : (
        <div className="space-y-0 divide-y divide-border/40">
          {filteredModels.map((model: any) => {
            const count = compatCounts?.[model.id] || 0;
            return (
              <div
                key={model.id}
                className={cn(
                  "flex items-center justify-between gap-3 py-3 px-1 transition-colors",
                  isDark ? "hover:bg-white/[0.03]" : "hover:bg-slate-50/80"
                )}
              >
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <p className={cn("text-sm font-medium truncate", theme.textPrimary)}>{model.name}</p>
                    {model.category && (
                      <Badge variant="outline" className={cn("text-[9px] shrink-0", isDark ? "border-white/15 text-white/50" : "border-slate-200 text-slate-400")}>
                        {model.category}
                      </Badge>
                    )}
                  </div>
                  <div className="flex items-center gap-3 mt-0.5">
                    {model.description && (
                      <p className={cn("text-xs truncate", theme.textSecondary)}>{model.description}</p>
                    )}
                    <span className={cn("text-[10px] shrink-0", count > 0 ? (isDark ? "text-blue-400" : "text-blue-600") : theme.textSecondary)}>
                      {count} {count === 1 ? "peça" : "peças"} compatíveis
                    </span>
                  </div>
                </div>
                {canManage && (
                  <div className="flex items-center gap-1 shrink-0">
                    <Button variant="ghost" size="icon" className="h-7 w-7" onClick={() => handleEdit(model)}>
                      <Pencil className={cn("h-3.5 w-3.5", theme.textSecondary)} />
                    </Button>
                    <Button variant="ghost" size="icon" className="h-7 w-7" onClick={() => handleDelete(model)}>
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
              {form.id ? "Editar Modelo" : "Novo Modelo"}
            </DialogTitle>
          </DialogHeader>
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-2">
              <Label className={theme.textSecondary}>Nome *</Label>
              <Input
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                placeholder="Ex: Motor T25/T25P, Gerador 5kW"
                className={cn(theme.inputBg, theme.border, theme.textPrimary)}
                required
              />
            </div>
            <div className="space-y-2">
              <Label className={theme.textSecondary}>Categoria</Label>
              <Input
                value={form.category}
                onChange={(e) => setForm({ ...form, category: e.target.value })}
                placeholder="Ex: Motores, Geradores, Bombas"
                className={cn(theme.inputBg, theme.border, theme.textPrimary)}
                list="model-categories"
              />
              <datalist id="model-categories">
                {categories.map((cat) => (
                  <option key={cat as string} value={cat as string} />
                ))}
              </datalist>
            </div>
            <div className="space-y-2">
              <Label className={theme.textSecondary}>Descrição</Label>
              <Textarea
                value={form.description}
                onChange={(e) => setForm({ ...form, description: e.target.value })}
                placeholder="Detalhes sobre o modelo..."
                className={cn("resize-none", theme.inputBg, theme.border, theme.textPrimary)}
                rows={3}
              />
            </div>
            <Button
              type="submit"
              className={cn("w-full", theme.accentBg, "text-white hover:opacity-90")}
              disabled={saveMutation.isPending}
            >
              {saveMutation.isPending ? "Salvando..." : form.id ? "Atualizar" : "Criar Modelo"}
            </Button>
          </form>
        </DialogContent>
      </Dialog>

      {/* Delete Confirmation */}
      <AlertDialog open={deleteDialogOpen} onOpenChange={setDeleteDialogOpen}>
        <AlertDialogContent className={cn(isDark && "bg-[#161b22] border-white/10")}>
          <AlertDialogHeader>
            <AlertDialogTitle className={theme.textPrimary}>Excluir modelo?</AlertDialogTitle>
            <AlertDialogDescription>
              Ao excluir o modelo <strong>{modelToDelete?.name}</strong>, todas as associações de compatibilidade com peças serão removidas.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className={cn(isDark && "bg-white/5 border-white/15 text-white hover:bg-white/10")}>
              Cancelar
            </AlertDialogCancel>
            <AlertDialogAction
              onClick={() => modelToDelete && deleteMutation.mutate(modelToDelete.id)}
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

export default ProductModelsManager;
