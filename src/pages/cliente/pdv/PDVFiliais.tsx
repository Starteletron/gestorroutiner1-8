import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useClient } from "@/contexts/ClientContext";
import { useClientThemeClasses } from "@/hooks/useClientThemeClasses";
import { useModuleWriteAccess } from "@/hooks/useModuleWriteAccess";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from "@/components/ui/alert-dialog";
import { Badge } from "@/components/ui/badge";
import { toast } from "sonner";
import { Plus, Pencil, Trash2, Building2, MapPin, Phone, Mail, Package } from "lucide-react";
import { cn } from "@/lib/utils";

interface Branch {
  id: string;
  nome: string;
  codigo: string | null;
  endereco_rua: string | null;
  endereco_numero: string | null;
  endereco_bairro: string | null;
  endereco_cidade: string | null;
  endereco_uf: string | null;
  endereco_cep: string | null;
  telefone: string | null;
  email: string | null;
  responsavel_nome: string | null;
  estoque_proprio: boolean;
  ativo: boolean;
  created_at: string;
}

const PDVFiliais = () => {
  const { selectedCompany } = useClient();
  const { isDark, theme } = useClientThemeClasses();
  const { canWrite } = useModuleWriteAccess();
  const canManageBranches = canWrite("pdv_filiais") || canWrite("pdv");
  const queryClient = useQueryClient();
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingBranch, setEditingBranch] = useState<Branch | null>(null);
  const [formData, setFormData] = useState({
    nome: "",
    codigo: "",
    endereco_rua: "",
    endereco_numero: "",
    endereco_bairro: "",
    endereco_cidade: "",
    endereco_uf: "",
    endereco_cep: "",
    telefone: "",
    email: "",
    responsavel_nome: "",
    estoque_proprio: true,
  });

  const { data: branches, isLoading } = useQuery({
    queryKey: ["pdv-branches", selectedCompany?.id],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("pdv_branches")
        .select("*")
        .eq("company_id", selectedCompany!.id)
        .eq("ativo", true)
        .order("nome");

      if (error) throw error;
      return data as Branch[];
    },
    enabled: !!selectedCompany?.id,
  });

  const saveMutation = useMutation({
    mutationFn: async (data: typeof formData) => {
      const payload = {
        nome: data.nome,
        codigo: data.codigo || null,
        endereco_rua: data.endereco_rua || null,
        endereco_numero: data.endereco_numero || null,
        endereco_bairro: data.endereco_bairro || null,
        endereco_cidade: data.endereco_cidade || null,
        endereco_uf: data.endereco_uf || null,
        endereco_cep: data.endereco_cep || null,
        telefone: data.telefone || null,
        email: data.email || null,
        responsavel_nome: data.responsavel_nome || null,
        estoque_proprio: data.estoque_proprio,
      };

      if (editingBranch) {
        const { error } = await supabase
          .from("pdv_branches")
          .update(payload)
          .eq("id", editingBranch.id);
        if (error) throw error;
      } else {
        const { error } = await supabase
          .from("pdv_branches")
          .insert({ ...payload, company_id: selectedCompany!.id });
        if (error) throw error;
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["pdv-branches"] });
      toast.success(editingBranch ? "Filial atualizada!" : "Filial cadastrada!");
      resetForm();
    },
    onError: () => {
      toast.error("Erro ao salvar filial");
    },
  });

  const deleteMutation = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase
        .from("pdv_branches")
        .update({ ativo: false })
        .eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["pdv-branches"] });
      toast.success("Filial removida!");
    },
    onError: () => {
      toast.error("Erro ao remover filial");
    },
  });

  const resetForm = () => {
    setFormData({
      nome: "",
      codigo: "",
      endereco_rua: "",
      endereco_numero: "",
      endereco_bairro: "",
      endereco_cidade: "",
      endereco_uf: "",
      endereco_cep: "",
      telefone: "",
      email: "",
      responsavel_nome: "",
      estoque_proprio: true,
    });
    setEditingBranch(null);
    setDialogOpen(false);
  };

  const handleEdit = (branch: Branch) => {
    setEditingBranch(branch);
    setFormData({
      nome: branch.nome,
      codigo: branch.codigo || "",
      endereco_rua: branch.endereco_rua || "",
      endereco_numero: branch.endereco_numero || "",
      endereco_bairro: branch.endereco_bairro || "",
      endereco_cidade: branch.endereco_cidade || "",
      endereco_uf: branch.endereco_uf || "",
      endereco_cep: branch.endereco_cep || "",
      telefone: branch.telefone || "",
      email: branch.email || "",
      responsavel_nome: branch.responsavel_nome || "",
      estoque_proprio: branch.estoque_proprio,
    });
    setDialogOpen(true);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.nome.trim()) {
      toast.error("Nome é obrigatório");
      return;
    }
    saveMutation.mutate(formData);
  };

  if (!selectedCompany) {
    return (
      <Card className={theme.cardClass}>
        <CardContent className={cn("p-6 text-center", theme.textSecondary)}>
          Selecione uma empresa para gerenciar filiais.
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex justify-between items-center">
        <h2 className={cn("text-lg font-semibold", theme.textPrimary)}>Filiais / Lojas</h2>
        {canManageBranches && (
        <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
          <DialogTrigger asChild>
            <Button onClick={() => { resetForm(); setDialogOpen(true); }} className={cn(theme.accentBg, "text-white hover:opacity-90")}>
              <Plus className="h-4 w-4 mr-2" />
              Nova Filial
            </Button>
          </DialogTrigger>
          <DialogContent className={cn("max-w-lg max-h-[90vh] overflow-y-auto", isDark && "bg-[#161b22] border-white/10")}>
            <DialogHeader>
              <DialogTitle className={theme.textPrimary}>{editingBranch ? "Editar Filial" : "Nova Filial"}</DialogTitle>
            </DialogHeader>
            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="grid grid-cols-3 gap-4">
                <div className="col-span-2">
                  <Label className={theme.textSecondary}>Nome *</Label>
                  <Input
                    value={formData.nome}
                    onChange={(e) => setFormData({ ...formData, nome: e.target.value })}
                    required
                    className={cn(theme.inputBg, theme.border, theme.textPrimary)}
                  />
                </div>
                <div>
                  <Label className={theme.textSecondary}>Código</Label>
                  <Input
                    value={formData.codigo}
                    onChange={(e) => setFormData({ ...formData, codigo: e.target.value })}
                    placeholder="Ex: F001"
                    className={cn(theme.inputBg, theme.border, theme.textPrimary)}
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <Label className={theme.textSecondary}>Telefone</Label>
                  <Input
                    value={formData.telefone}
                    onChange={(e) => setFormData({ ...formData, telefone: e.target.value })}
                    className={cn(theme.inputBg, theme.border, theme.textPrimary)}
                  />
                </div>
                <div>
                  <Label className={theme.textSecondary}>Email</Label>
                  <Input
                    type="email"
                    value={formData.email}
                    onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                    className={cn(theme.inputBg, theme.border, theme.textPrimary)}
                  />
                </div>
              </div>

              <div>
                <Label className={theme.textSecondary}>Responsável</Label>
                <Input
                  value={formData.responsavel_nome}
                  onChange={(e) => setFormData({ ...formData, responsavel_nome: e.target.value })}
                  className={cn(theme.inputBg, theme.border, theme.textPrimary)}
                />
              </div>

              <div className={cn("border-t pt-4", theme.border)}>
                <h4 className={cn("font-medium mb-3", theme.textPrimary)}>Endereço</h4>
                <div className="grid grid-cols-3 gap-4">
                  <div>
                    <Label className={theme.textSecondary}>CEP</Label>
                    <Input
                      value={formData.endereco_cep}
                      onChange={(e) => setFormData({ ...formData, endereco_cep: e.target.value })}
                      className={cn(theme.inputBg, theme.border, theme.textPrimary)}
                    />
                  </div>
                  <div className="col-span-2">
                    <Label className={theme.textSecondary}>Rua</Label>
                    <Input
                      value={formData.endereco_rua}
                      onChange={(e) => setFormData({ ...formData, endereco_rua: e.target.value })}
                      className={cn(theme.inputBg, theme.border, theme.textPrimary)}
                    />
                  </div>
                  <div>
                    <Label className={theme.textSecondary}>Número</Label>
                    <Input
                      value={formData.endereco_numero}
                      onChange={(e) => setFormData({ ...formData, endereco_numero: e.target.value })}
                      className={cn(theme.inputBg, theme.border, theme.textPrimary)}
                    />
                  </div>
                  <div>
                    <Label className={theme.textSecondary}>Bairro</Label>
                    <Input
                      value={formData.endereco_bairro}
                      onChange={(e) => setFormData({ ...formData, endereco_bairro: e.target.value })}
                      className={cn(theme.inputBg, theme.border, theme.textPrimary)}
                    />
                  </div>
                  <div>
                    <Label className={theme.textSecondary}>Cidade</Label>
                    <Input
                      value={formData.endereco_cidade}
                      onChange={(e) => setFormData({ ...formData, endereco_cidade: e.target.value })}
                      className={cn(theme.inputBg, theme.border, theme.textPrimary)}
                    />
                  </div>
                  <div>
                    <Label className={theme.textSecondary}>UF</Label>
                    <Input
                      value={formData.endereco_uf}
                      onChange={(e) => setFormData({ ...formData, endereco_uf: e.target.value })}
                      maxLength={2}
                      className={cn(theme.inputBg, theme.border, theme.textPrimary)}
                    />
                  </div>
                </div>
              </div>

              <div className={cn("flex items-center justify-between border-t pt-4", theme.border)}>
                <div>
                  <Label className={theme.textPrimary}>Estoque Próprio</Label>
                  <p className={cn("text-sm", theme.textSecondary)}>
                    Esta filial terá controle de estoque separado
                  </p>
                </div>
                <Switch
                  checked={formData.estoque_proprio}
                  onCheckedChange={(checked) => setFormData({ ...formData, estoque_proprio: checked })}
                />
              </div>

              <div className="flex justify-end gap-2">
                <Button type="button" variant="outline" onClick={resetForm} className={cn(isDark && "bg-[#111111] border-white/15 text-white hover:bg-[#1e3050]")}>
                  Cancelar
                </Button>
                <Button type="submit" disabled={saveMutation.isPending} className={cn(theme.accentBg, "text-white hover:opacity-90")}>
                  {saveMutation.isPending ? "Salvando..." : "Salvar"}
                </Button>
              </div>
            </form>
          </DialogContent>
        </Dialog>
        )}
      </div>

      {isLoading ? (
        <p className={theme.textSecondary}>Carregando...</p>
      ) : !branches?.length ? (
        <Card className={theme.cardClass}>
          <CardContent className={cn("p-6 text-center", theme.textSecondary)}>
            Nenhuma filial cadastrada
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {branches.map((branch) => (
            <Card key={branch.id} className={theme.cardClass}>
              <CardHeader className={cn("pb-2", theme.border, "border-b")}>
                <div className="flex items-start justify-between">
                  <div>
                    <CardTitle className={cn("text-base flex items-center gap-2", theme.textPrimary)}>
                      <Building2 className={cn("h-4 w-4", theme.accent)} />
                      {branch.nome}
                    </CardTitle>
                    {branch.codigo && (
                      <Badge variant="outline" className={cn("mt-1", isDark && "border-white/20 text-white/70")}>
                        {branch.codigo}
                      </Badge>
                    )}
                  </div>
                  {canManageBranches && (
                  <div className="flex gap-1">
                    <Button variant="ghost" size="icon" onClick={() => handleEdit(branch)} className={cn(isDark && "text-white hover:bg-white/10")}>
                      <Pencil className="h-4 w-4" />
                    </Button>
                    <AlertDialog>
                      <AlertDialogTrigger asChild>
                        <Button variant="ghost" size="icon" className={cn(isDark && "hover:bg-white/10")}>
                          <Trash2 className="h-4 w-4 text-destructive" />
                        </Button>
                      </AlertDialogTrigger>
                      <AlertDialogContent className={cn(isDark && "bg-[#161b22] border-white/10")}>
                        <AlertDialogHeader>
                          <AlertDialogTitle className={theme.textPrimary}>Remover filial?</AlertDialogTitle>
                          <AlertDialogDescription className={theme.textSecondary}>
                            A filial será desativada.
                          </AlertDialogDescription>
                        </AlertDialogHeader>
                        <AlertDialogFooter>
                          <AlertDialogCancel className={cn(isDark && "border-white/20 text-white hover:bg-white/10")}>Cancelar</AlertDialogCancel>
                          <AlertDialogAction onClick={() => deleteMutation.mutate(branch.id)} className="bg-destructive text-destructive-foreground hover:bg-destructive/90">
                            Confirmar
                          </AlertDialogAction>
                        </AlertDialogFooter>
                      </AlertDialogContent>
                    </AlertDialog>
                  </div>
                  )}
                </div>
              </CardHeader>
              <CardContent className="space-y-2 text-sm pt-4">
                {branch.endereco_cidade && (
                  <p className={cn("flex items-center gap-2", theme.textSecondary)}>
                    <MapPin className="h-3 w-3" />
                    {branch.endereco_cidade}/{branch.endereco_uf}
                  </p>
                )}
                {branch.telefone && (
                  <p className={cn("flex items-center gap-2", theme.textSecondary)}>
                    <Phone className="h-3 w-3" />
                    {branch.telefone}
                  </p>
                )}
                {branch.email && (
                  <p className={cn("flex items-center gap-2", theme.textSecondary)}>
                    <Mail className="h-3 w-3" />
                    {branch.email}
                  </p>
                )}
                <div className="flex items-center gap-2 pt-2">
                  <Package className="h-3 w-3" />
                  <Badge variant={branch.estoque_proprio ? "default" : "secondary"} className={cn(branch.estoque_proprio && theme.accentBg)}>
                    {branch.estoque_proprio ? "Estoque Próprio" : "Estoque Compartilhado"}
                  </Badge>
                </div>
                {branch.responsavel_nome && (
                  <p className={cn("pt-1", theme.textSecondary)}>
                    Responsável: {branch.responsavel_nome}
                  </p>
                )}
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
};

export default PDVFiliais;
