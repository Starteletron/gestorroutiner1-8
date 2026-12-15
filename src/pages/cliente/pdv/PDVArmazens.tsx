import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useClient } from "@/contexts/ClientContext";
import { useAuth } from "@/contexts/AuthContext";
import { useClientThemeClasses } from "@/hooks/useClientThemeClasses";
import { useModuleWriteAccess } from "@/hooks/useModuleWriteAccess";
import { useLanguage } from "@/contexts/LanguageContext";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger,
} from "@/components/ui/dialog";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Plus, Pencil, Trash2, Warehouse, MapPin, AlertCircle } from "lucide-react";
import { cn } from "@/lib/utils";
import { toast } from "sonner";

interface WarehouseForm {
  id?: string;
  nome: string;
  endereco: string;
  observacao: string;
  ativo: boolean;
}

const initialForm: WarehouseForm = { nome: "", endereco: "", observacao: "", ativo: true };

const PDVArmazens = () => {
  const { selectedCompany, loading: clientLoading } = useClient();
  const { roles } = useAuth();
  const { isDark, theme } = useClientThemeClasses();
  const { t } = useLanguage();
  const queryClient = useQueryClient();
  const [dialogOpen, setDialogOpen] = useState(false);
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [warehouseToDelete, setWarehouseToDelete] = useState<any>(null);
  const [form, setForm] = useState<WarehouseForm>(initialForm);

  const { canWrite } = useModuleWriteAccess();
  const canManageWarehouses = canWrite("armazem_armazens") || canWrite("pdv") || canWrite("gestao_armazem");

  if (clientLoading) {
    return (
      <div className="flex items-center justify-center py-12">
        <span className="animate-spin h-8 w-8 border-4 border-primary border-t-transparent rounded-full" />
      </div>
    );
  }

  if (!selectedCompany?.id) {
    return (
      <div className="flex flex-col items-center justify-center py-12 gap-4">
        <AlertCircle className="h-12 w-12 text-destructive" />
        <p className={cn("text-destructive text-center font-medium", theme.textPrimary)}>
          {t.userNotLinkedCompany}
        </p>
      </div>
    );
  }

  const { data: warehouses, isLoading } = useQuery({
    queryKey: ["pdv-warehouses", selectedCompany?.id],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("warehouses")
        .select("*")
        .eq("company_id", selectedCompany!.id)
        .order("nome");
      if (error) throw error;
      return data;
    },
    enabled: !!selectedCompany?.id,
  });

  const { data: productCounts } = useQuery({
    queryKey: ["pdv-warehouse-product-counts", selectedCompany?.id],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("products")
        .select("warehouse_id")
        .eq("company_id", selectedCompany!.id)
        .not("warehouse_id", "is", null);
      if (error) throw error;
      const counts: Record<string, number> = {};
      data?.forEach((p: any) => {
        counts[p.warehouse_id] = (counts[p.warehouse_id] || 0) + 1;
      });
      return counts;
    },
    enabled: !!selectedCompany?.id,
  });

  const saveMutation = useMutation({
    mutationFn: async (data: WarehouseForm) => {
      const payload = {
        company_id: selectedCompany!.id,
        nome: data.nome,
        endereco: data.endereco || null,
        observacao: data.observacao || null,
        ativo: data.ativo,
      };
      if (data.id) {
        const { error } = await supabase.from("warehouses").update(payload).eq("id", data.id);
        if (error) throw error;
      } else {
        const { error } = await supabase.from("warehouses").insert(payload);
        if (error) throw error;
      }
    },
    onSuccess: () => {
      toast.success(form.id ? t.warehouseUpdated : t.warehouseCreated);
      setDialogOpen(false);
      setForm(initialForm);
      queryClient.invalidateQueries({ queryKey: ["pdv-warehouses"] });
    },
    onError: (error) => {
      toast.error(error.message);
    },
  });

  const deleteMutation = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("warehouses").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success(t.warehouseDeleted);
      setDeleteDialogOpen(false);
      setWarehouseToDelete(null);
      queryClient.invalidateQueries({ queryKey: ["pdv-warehouses"] });
    },
    onError: (error) => {
      toast.error(error.message);
    },
  });

  const handleEdit = (warehouse: any) => {
    setForm({ id: warehouse.id, nome: warehouse.nome, endereco: warehouse.endereco || "", observacao: warehouse.observacao || "", ativo: warehouse.ativo });
    setDialogOpen(true);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.nome.trim()) { toast.error(t.nameRequired); return; }
    saveMutation.mutate(form);
  };

  return (
    <div className="space-y-4">
      <div className="flex justify-between items-center">
        <h2 className={cn("text-lg font-semibold", theme.textPrimary)}>{t.warehouses}</h2>
        {canManageWarehouses && (
          <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
            <DialogTrigger asChild>
              <Button onClick={() => setForm(initialForm)} className={cn(theme.accentBg, "text-white hover:opacity-90")}>
                <Plus className="h-4 w-4 mr-2" />
                {t.newWarehouse}
              </Button>
            </DialogTrigger>
            <DialogContent className={cn("max-w-md", isDark && "bg-[#161b22] border-white/10")}>
              <DialogHeader>
                <DialogTitle className={theme.textPrimary}>
                  {form.id ? t.editWarehouse : t.newWarehouse}
                </DialogTitle>
              </DialogHeader>
              <form onSubmit={handleSubmit} className="space-y-4">
                <div className="space-y-2">
                  <Label className={theme.textSecondary}>{t.name} *</Label>
                  <Input value={form.nome} onChange={(e) => setForm({ ...form, nome: e.target.value })} placeholder={t.warehouseName} required className={cn(theme.inputBg, theme.border, theme.textPrimary)} />
                </div>
                <div className="space-y-2">
                  <Label className={theme.textSecondary}>{t.address}</Label>
                  <Input value={form.endereco} onChange={(e) => setForm({ ...form, endereco: e.target.value })} placeholder={t.warehouseAddress} className={cn(theme.inputBg, theme.border, theme.textPrimary)} />
                </div>
                <div className="space-y-2">
                  <Label className={theme.textSecondary}>{t.observation}</Label>
                  <Textarea value={form.observacao} onChange={(e) => setForm({ ...form, observacao: e.target.value })} placeholder={t.notes} className={cn(theme.inputBg, theme.border, theme.textPrimary)} />
                </div>
                <div className="flex items-center gap-2">
                  <Switch checked={form.ativo} onCheckedChange={(checked) => setForm({ ...form, ativo: checked })} />
                  <Label className={theme.textPrimary}>{t.active}</Label>
                </div>
                <Button type="submit" className={cn("w-full", theme.accentBg, "text-white hover:opacity-90")} disabled={saveMutation.isPending}>
                  {saveMutation.isPending ? t.saving : t.save}
                </Button>
              </form>
            </DialogContent>
          </Dialog>
        )}
      </div>

      <AlertDialog open={deleteDialogOpen} onOpenChange={setDeleteDialogOpen}>
        <AlertDialogContent className={cn(isDark && "bg-[#161b22] border-white/10")}>
          <AlertDialogHeader>
            <AlertDialogTitle className={theme.textPrimary}>{t.deleteWarehouse}</AlertDialogTitle>
            <AlertDialogDescription className={theme.textSecondary}>
              {t.deleteWarehouseConfirm} "{warehouseToDelete?.nome}"? {t.linkedProductsWarning}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className={cn(isDark && "border-white/20 text-white hover:bg-white/10")}>{t.cancel}</AlertDialogCancel>
            <AlertDialogAction className="bg-destructive text-destructive-foreground hover:bg-destructive/90" onClick={() => warehouseToDelete && deleteMutation.mutate(warehouseToDelete.id)}>
              {deleteMutation.isPending ? t.processing : t.delete}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {isLoading ? (
        <p className={theme.textSecondary}>{t.loading}</p>
      ) : !warehouses?.length ? (
        <Card className={theme.cardClass}>
          <CardContent className={cn("p-6 text-center", theme.textSecondary)}>
            {t.noWarehouses}
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {warehouses.map((warehouse: any) => {
            const count = productCounts?.[warehouse.id] || 0;
            return (
              <Card key={warehouse.id} className={theme.cardClass}>
                <CardContent className="p-4 space-y-3">
                  <div className="flex items-start justify-between">
                    <div className="flex items-center gap-3">
                      <div className={cn("h-10 w-10 rounded-xl flex items-center justify-center shrink-0", warehouse.ativo ? (isDark ? "bg-[#1e3a5f] text-white" : "bg-[#1e3a5f]/10 text-[#1e3a5f]") : (isDark ? "bg-white/10 text-white/40" : "bg-slate-100 text-slate-400"))}>
                        <Warehouse className="h-5 w-5" />
                      </div>
                      <div>
                        <h3 className={cn("font-semibold text-sm", theme.textPrimary)}>{warehouse.nome}</h3>
                        {warehouse.endereco && (
                          <p className={cn("text-xs flex items-center gap-1 mt-0.5", theme.textSecondary)}>
                            <MapPin className="h-3 w-3" />{warehouse.endereco}
                          </p>
                        )}
                      </div>
                    </div>
                    {!warehouse.ativo && (
                      <span className={cn("text-[10px] px-2 py-0.5 rounded-full", isDark ? "bg-white/10 text-white/50" : "bg-slate-100 text-slate-500")}>
                        {t.inactive}
                      </span>
                    )}
                  </div>
                  <div className={cn("text-xs", theme.textSecondary)}>
                    <span className={cn("font-medium", theme.textPrimary)}>{count}</span> {t.linkedProducts}
                  </div>
                  {warehouse.observacao && <p className={cn("text-xs", theme.textSecondary)}>{warehouse.observacao}</p>}
                  {canManageWarehouses && (
                    <div className="flex gap-2">
                      <Button variant="outline" size="sm" onClick={() => handleEdit(warehouse)} className={cn("h-8 text-xs flex-1", isDark ? "bg-[#1e3050] border-white/15 text-white hover:bg-[#253d5e]" : "border-slate-200")}>
                        <Pencil className="h-3 w-3 mr-1" />{t.edit}
                      </Button>
                      <Button variant="outline" size="sm" onClick={() => { setWarehouseToDelete(warehouse); setDeleteDialogOpen(true); }} className={cn("h-8 text-xs text-destructive", isDark ? "bg-red-500/10 border-white/15 hover:bg-red-500/20" : "border-slate-200 hover:bg-red-50")}>
                        <Trash2 className="h-3 w-3 mr-1" />{t.delete}
                      </Button>
                    </div>
                  )}
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
};

export default PDVArmazens;
