import { usePersistentFilter } from "@/hooks/usePersistentFilter";
import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import { Checkbox } from "@/components/ui/checkbox";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import {
  Plus,
  Trash2,
  Pencil,
  Tag,
  Percent,
  Gift,
  Truck,
  Ticket,
  X,
  Save,
  ChevronDown,
  ChevronUp,
  Package,
  Users,
  Copy,
} from "lucide-react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";

interface CustomerBenefitsTabProps {
  customerId: string;
  companyId: string;
  isDark: boolean;
  theme: Record<string, string>;
}

interface Benefit {
  id: string;
  tipo: string;
  nome: string;
  descricao: string | null;
  valor: number;
  tipo_valor: string;
  codigo_cupom: string | null;
  ativo: boolean;
  data_inicio: string | null;
  data_fim: string | null;
  escopo: string;
  categorias_ids: string[];
  produtos_ids: string[];
  aplicar_no_preco: boolean;
}

const TIPO_OPTIONS = [
  { value: "desconto", label: "Desconto", icon: Percent, color: "text-emerald-500" },
  { value: "cupom", label: "Cupom", icon: Ticket, color: "text-blue-500" },
  { value: "frete_gratis", label: "Frete Grátis", icon: Truck, color: "text-purple-500" },
  { value: "brinde", label: "Brinde", icon: Gift, color: "text-amber-500" },
  { value: "personalizado", label: "Personalizado", icon: Tag, color: "text-slate-500" },
];

const ESCOPO_OPTIONS = [
  { value: "todos", label: "Todos os produtos" },
  { value: "categorias", label: "Categorias específicas" },
  { value: "produtos", label: "Produtos específicos" },
];

const emptyForm = {
  tipo: "desconto",
  nome: "",
  descricao: "",
  valor: 0,
  tipo_valor: "percentual",
  codigo_cupom: "",
  ativo: true,
  data_inicio: "",
  data_fim: "",
  escopo: "todos",
  categorias_ids: [] as string[],
  produtos_ids: [] as string[],
  aplicar_no_preco: false,
};

const CustomerBenefitsTab = ({ customerId, companyId, isDark, theme }: CustomerBenefitsTabProps) => {
  const queryClient = useQueryClient();
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState(emptyForm);
  const [expandedScope, setExpandedScope] = useState(false);
  const [applyDialogOpen, setApplyDialogOpen] = useState(false);
  const [applyingBenefit, setApplyingBenefit] = useState<Benefit | null>(null);
  const [selectedCustomerIds, setSelectedCustomerIds] = useState<Set<string>>(new Set());
  const [customerSearch, setCustomerSearch] = usePersistentFilter("CustomerBenefitsTab:customerSearch", "");
  const { data: benefits = [], isLoading } = useQuery({
    queryKey: ["customer-benefits", customerId],
    queryFn: async () => {
      const { data, error } = await (supabase
        .from("customer_benefits" as any)
        .select("*")
        .eq("customer_id", customerId)
        .eq("company_id", companyId)
        .order("created_at", { ascending: false }) as any);
      if (error) throw error;
      return (data || []) as Benefit[];
    },
    enabled: !!customerId,
  });

  const { data: categories = [] } = useQuery({
    queryKey: ["product-categories-benefits", companyId],
    queryFn: async () => {
      const { data, error } = await (supabase
        .from("product_categories" as any)
        .select("id, name")
        .eq("company_id", companyId)
        .order("name") as any);
      if (error) throw error;
      return data as { id: string; name: string }[];
    },
    enabled: !!companyId,
  });

  const { data: products = [] } = useQuery({
    queryKey: ["products-benefits", companyId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("products")
        .select("id, name, sku")
        .eq("company_id", companyId)
        .eq("active", true)
        .order("name");
      if (error) throw error;
      return data as { id: string; name: string; sku: string | null }[];
    },
    enabled: !!companyId,
  });

  // Fetch all customers for "apply to others" dialog
  const { data: allCustomers = [] } = useQuery({
    queryKey: ["all-customers-for-benefits", companyId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("pdv_customers")
        .select("id, nome, cpf_cnpj")
        .eq("company_id", companyId)
        .eq("ativo", true)
        .neq("id", customerId)
        .order("nome");
      if (error) throw error;
      return data as { id: string; nome: string; cpf_cnpj: string | null }[];
    },
    enabled: !!companyId && applyDialogOpen,
  });

  const filteredCustomers = allCustomers.filter(c =>
    !customerSearch || c.nome.toLowerCase().includes(customerSearch.toLowerCase()) ||
    (c.cpf_cnpj && c.cpf_cnpj.includes(customerSearch))
  );

  const saveMutation = useMutation({
    mutationFn: async () => {
      const payload: any = {
        customer_id: customerId,
        company_id: companyId,
        tipo: form.tipo,
        nome: form.nome,
        descricao: form.descricao || null,
        valor: form.valor || 0,
        tipo_valor: form.tipo_valor,
        codigo_cupom: form.codigo_cupom || null,
        ativo: form.ativo,
        data_inicio: form.data_inicio || null,
        data_fim: form.data_fim || null,
        escopo: form.escopo,
        categorias_ids: form.escopo === "categorias" ? form.categorias_ids : [],
        produtos_ids: form.escopo === "produtos" ? form.produtos_ids : [],
        aplicar_no_preco: form.aplicar_no_preco,
      };

      if (editingId) {
        const { error } = await (supabase
          .from("customer_benefits" as any)
          .update(payload)
          .eq("id", editingId) as any);
        if (error) throw error;
      } else {
        const { error } = await (supabase
          .from("customer_benefits" as any)
          .insert(payload) as any);
        if (error) throw error;
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["customer-benefits", customerId] });
      toast.success(editingId ? "Benefício atualizado" : "Benefício adicionado");
      resetForm();
    },
    onError: () => toast.error("Erro ao salvar benefício"),
  });

  const deleteMutation = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await (supabase
        .from("customer_benefits" as any)
        .delete()
        .eq("id", id) as any);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["customer-benefits", customerId] });
      toast.success("Benefício removido");
    },
    onError: () => toast.error("Erro ao remover"),
  });

  const toggleActive = useMutation({
    mutationFn: async ({ id, ativo }: { id: string; ativo: boolean }) => {
      const { error } = await (supabase
        .from("customer_benefits" as any)
        .update({ ativo })
        .eq("id", id) as any);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["customer-benefits", customerId] });
    },
  });

  const applyToOthersMutation = useMutation({
    mutationFn: async ({ benefit, customerIds }: { benefit: Benefit; customerIds: string[] }) => {
      const payloads = customerIds.map(cid => ({
        customer_id: cid,
        company_id: companyId,
        tipo: benefit.tipo,
        nome: benefit.nome,
        descricao: benefit.descricao,
        valor: benefit.valor,
        tipo_valor: benefit.tipo_valor,
        codigo_cupom: benefit.codigo_cupom,
        ativo: benefit.ativo,
        data_inicio: benefit.data_inicio,
        data_fim: benefit.data_fim,
        escopo: benefit.escopo,
        categorias_ids: benefit.categorias_ids || [],
        produtos_ids: benefit.produtos_ids || [],
      }));
      const { error } = await (supabase
        .from("customer_benefits" as any)
        .insert(payloads) as any);
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success(`Benefício aplicado a ${selectedCustomerIds.size} cliente(s)`);
      setApplyDialogOpen(false);
      setApplyingBenefit(null);
      setSelectedCustomerIds(new Set());
      setCustomerSearch("");
    },
    onError: () => toast.error("Erro ao aplicar benefício"),
  });

  const handleApplyToOthers = (b: Benefit) => {
    setApplyingBenefit(b);
    setSelectedCustomerIds(new Set());
    setCustomerSearch("");
    setApplyDialogOpen(true);
  };

  const resetForm = () => {
    setForm(emptyForm);
    setEditingId(null);
    setShowForm(false);
    setExpandedScope(false);
  };

  const handleEdit = (b: Benefit) => {
    setForm({
      tipo: b.tipo,
      nome: b.nome,
      descricao: b.descricao || "",
      valor: b.valor,
      tipo_valor: b.tipo_valor,
      codigo_cupom: b.codigo_cupom || "",
      ativo: b.ativo,
      data_inicio: b.data_inicio || "",
      data_fim: b.data_fim || "",
      escopo: b.escopo,
      categorias_ids: b.categorias_ids || [],
      produtos_ids: b.produtos_ids || [],
      aplicar_no_preco: b.aplicar_no_preco ?? false,
    });
    setEditingId(b.id);
    setShowForm(true);
    setExpandedScope(b.escopo !== "todos");
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.nome.trim()) {
      toast.error("Nome do benefício é obrigatório");
      return;
    }
    saveMutation.mutate();
  };

  const toggleProductId = (id: string) => {
    setForm(prev => ({
      ...prev,
      produtos_ids: prev.produtos_ids.includes(id)
        ? prev.produtos_ids.filter(p => p !== id)
        : [...prev.produtos_ids, id],
    }));
  };

  const toggleCategoryId = (id: string) => {
    setForm(prev => ({
      ...prev,
      categorias_ids: prev.categorias_ids.includes(id)
        ? prev.categorias_ids.filter(c => c !== id)
        : [...prev.categorias_ids, id],
    }));
  };

  const getTipoInfo = (tipo: string) => TIPO_OPTIONS.find(t => t.value === tipo) || TIPO_OPTIONS[0];

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="flex items-center justify-between">
        <h4 className={cn("font-medium", theme.textPrimary)}>
          Benefícios Comerciais ({benefits.length})
        </h4>
        {!showForm && (
          <Button
            size="sm"
            onClick={() => { resetForm(); setShowForm(true); }}
            className={cn(theme.accentBg, "text-white hover:opacity-90")}
          >
            <Plus className="h-4 w-4 mr-1" />
            Novo Benefício
          </Button>
        )}
      </div>

      {/* Form */}
      {showForm && (
        <form
          onSubmit={handleSubmit}
          className={cn("rounded-lg border p-4 space-y-4", isDark ? "bg-[#0d1520] border-white/10" : "bg-slate-50 border-slate-200")}
        >
          <div className="flex items-center justify-between">
            <h5 className={cn("font-medium text-sm", theme.textPrimary)}>
              {editingId ? "Editar Benefício" : "Novo Benefício"}
            </h5>
            <button type="button" onClick={resetForm}>
              <X className={cn("h-4 w-4", theme.textSecondary)} />
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {/* Tipo */}
            <div>
              <Label className={cn("text-xs", theme.textSecondary)}>Tipo</Label>
              <Select value={form.tipo} onValueChange={v => setForm({ ...form, tipo: v })}>
                <SelectTrigger className={cn("h-9", theme.inputBg, theme.border, theme.textPrimary)}>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent className={cn(isDark && "bg-[#111111] border-white/10")}>
                  {TIPO_OPTIONS.map(t => (
                    <SelectItem key={t.value} value={t.value} className={cn(isDark && "text-white focus:bg-[#1e3a5f] focus:text-white")}>
                      {t.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            {/* Nome */}
            <div>
              <Label className={cn("text-xs", theme.textSecondary)}>Nome *</Label>
              <Input
                value={form.nome}
                onChange={e => setForm({ ...form, nome: e.target.value })}
                placeholder="Ex: Desconto 10% Linha Premium"
                className={cn("h-9", theme.inputBg, theme.border, theme.textPrimary)}
              />
            </div>

            {/* Valor + Tipo Valor */}
            {(form.tipo === "desconto" || form.tipo === "cupom") && (
              <>
                <div>
                  <Label className={cn("text-xs", theme.textSecondary)}>Valor</Label>
                  <Input
                    type="number"
                    step="0.01"
                    min="0"
                    value={form.valor}
                    onChange={e => setForm({ ...form, valor: parseFloat(e.target.value) || 0 })}
                    className={cn("h-9", theme.inputBg, theme.border, theme.textPrimary)}
                  />
                </div>
                <div>
                  <Label className={cn("text-xs", theme.textSecondary)}>Tipo de Valor</Label>
                  <Select value={form.tipo_valor} onValueChange={v => setForm({ ...form, tipo_valor: v })}>
                    <SelectTrigger className={cn("h-9", theme.inputBg, theme.border, theme.textPrimary)}>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent className={cn(isDark && "bg-[#111111] border-white/10")}>
                      <SelectItem value="percentual" className={cn(isDark && "text-white focus:bg-[#1e3a5f] focus:text-white")}>Percentual (%)</SelectItem>
                      <SelectItem value="fixo" className={cn(isDark && "text-white focus:bg-[#1e3a5f] focus:text-white")}>Valor Fixo (R$)</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </>
            )}

            {/* Código cupom */}
            {form.tipo === "cupom" && (
              <div>
                <Label className={cn("text-xs", theme.textSecondary)}>Código do Cupom</Label>
                <Input
                  value={form.codigo_cupom}
                  onChange={e => setForm({ ...form, codigo_cupom: e.target.value.toUpperCase() })}
                  placeholder="EX: PROMO10"
                  className={cn("h-9 font-mono", theme.inputBg, theme.border, theme.textPrimary)}
                />
              </div>
            )}

            {/* Datas */}
            <div>
              <Label className={cn("text-xs", theme.textSecondary)}>Data Início</Label>
              <Input
                type="date"
                value={form.data_inicio}
                onChange={e => setForm({ ...form, data_inicio: e.target.value })}
                className={cn("h-9", theme.inputBg, theme.border, theme.textPrimary)}
              />
            </div>
            <div>
              <Label className={cn("text-xs", theme.textSecondary)}>Data Fim</Label>
              <Input
                type="date"
                value={form.data_fim}
                onChange={e => setForm({ ...form, data_fim: e.target.value })}
                className={cn("h-9", theme.inputBg, theme.border, theme.textPrimary)}
              />
            </div>
          </div>

          {/* Descrição */}
          <div>
            <Label className={cn("text-xs", theme.textSecondary)}>Descrição</Label>
            <Textarea
              value={form.descricao}
              onChange={e => setForm({ ...form, descricao: e.target.value })}
              rows={2}
              className={cn(theme.inputBg, theme.border, theme.textPrimary)}
            />
          </div>

          {/* Aplicar no preço */}
          {(form.tipo === "desconto" || form.tipo === "cupom") && (
            <div className={cn("flex items-center justify-between p-3 rounded-lg border", isDark ? "bg-[#111111]/50 border-white/5" : "bg-amber-50 border-amber-200")}>
              <div>
                <Label className={cn("text-sm font-medium", theme.textPrimary)}>Aplicar no preço exibido</Label>
                <p className={cn("text-xs mt-0.5", theme.textSecondary)}>
                  O preço na loja já aparecerá com o desconto aplicado, sem mostrar o valor original.
                </p>
              </div>
              <Switch
                checked={form.aplicar_no_preco}
                onCheckedChange={(checked) => setForm({ ...form, aplicar_no_preco: checked })}
              />
            </div>
          )}

          {/* Escopo */}
          <div className={cn("border-t pt-3", theme.border)}>
            <button
              type="button"
              onClick={() => setExpandedScope(!expandedScope)}
              className={cn("flex items-center gap-2 text-sm font-medium w-full", theme.textPrimary)}
            >
              <Package className="h-4 w-4" />
              Aplicar a: {ESCOPO_OPTIONS.find(e => e.value === form.escopo)?.label}
              {expandedScope ? <ChevronUp className="h-3.5 w-3.5 ml-auto" /> : <ChevronDown className="h-3.5 w-3.5 ml-auto" />}
            </button>

            {expandedScope && (
              <div className="mt-3 space-y-3">
                <Select value={form.escopo} onValueChange={v => setForm({ ...form, escopo: v })}>
                  <SelectTrigger className={cn("h-9", theme.inputBg, theme.border, theme.textPrimary)}>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent className={cn(isDark && "bg-[#111111] border-white/10")}>
                    {ESCOPO_OPTIONS.map(e => (
                      <SelectItem key={e.value} value={e.value} className={cn(isDark && "text-white focus:bg-[#1e3a5f] focus:text-white")}>
                        {e.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>

                {form.escopo === "categorias" && (
                  <div className={cn("rounded-md border p-3 max-h-40 overflow-y-auto space-y-2", isDark ? "border-white/10" : "border-slate-200")}>
                    {categories.length === 0 ? (
                      <p className={cn("text-xs", theme.textSecondary)}>Nenhuma categoria cadastrada</p>
                    ) : categories.map(cat => (
                      <label key={cat.id} className="flex items-center gap-2 cursor-pointer">
                        <Checkbox
                          checked={form.categorias_ids.includes(cat.id)}
                          onCheckedChange={() => toggleCategoryId(cat.id)}
                        />
                        <span className={cn("text-sm", theme.textPrimary)}>{cat.name}</span>
                      </label>
                    ))}
                  </div>
                )}

                {form.escopo === "produtos" && (
                  <div className={cn("rounded-md border p-3 max-h-48 overflow-y-auto space-y-2", isDark ? "border-white/10" : "border-slate-200")}>
                    {products.length === 0 ? (
                      <p className={cn("text-xs", theme.textSecondary)}>Nenhum produto cadastrado</p>
                    ) : products.map(prod => (
                      <label key={prod.id} className="flex items-center gap-2 cursor-pointer">
                        <Checkbox
                          checked={form.produtos_ids.includes(prod.id)}
                          onCheckedChange={() => toggleProductId(prod.id)}
                        />
                        <span className={cn("text-sm", theme.textPrimary)}>
                          {prod.name}
                          {prod.sku && <span className={cn("ml-1 text-xs", theme.textSecondary)}>({prod.sku})</span>}
                        </span>
                      </label>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Actions */}
          <div className="flex items-center justify-between pt-2">
            <label className="flex items-center gap-2 cursor-pointer">
              <Switch checked={form.ativo} onCheckedChange={v => setForm({ ...form, ativo: v })} />
              <span className={cn("text-sm", theme.textSecondary)}>Ativo</span>
            </label>
            <div className="flex gap-2">
              <Button type="button" variant="outline" size="sm" onClick={resetForm} className={cn(isDark && "bg-[#111111] border-white/15 text-white hover:bg-[#1e3050]")}>
                Cancelar
              </Button>
              <Button type="submit" size="sm" disabled={saveMutation.isPending} className={cn(theme.accentBg, "text-white hover:opacity-90")}>
                <Save className="h-3.5 w-3.5 mr-1" />
                {saveMutation.isPending ? "Salvando..." : "Salvar"}
              </Button>
            </div>
          </div>
        </form>
      )}

      {/* Benefits List */}
      {isLoading ? (
        <p className={cn("text-sm text-center py-6", theme.textSecondary)}>Carregando...</p>
      ) : benefits.length === 0 && !showForm ? (
        <div className={cn("text-center py-8 rounded-lg border", isDark ? "border-white/10" : "border-slate-200")}>
          <Gift className={cn("h-10 w-10 mx-auto mb-2", theme.textSecondary)} />
          <p className={cn("text-sm", theme.textSecondary)}>Nenhum benefício configurado</p>
          <p className={cn("text-xs mt-1", theme.textSecondary)}>Adicione descontos, cupons e promoções exclusivas para este cliente</p>
        </div>
      ) : (
        <div className="space-y-2">
          {benefits.map(b => {
            const info = getTipoInfo(b.tipo);
            const Icon = info.icon;
            const isExpired = b.data_fim ? new Date(b.data_fim) < new Date() : false;
            return (
              <div
                key={b.id}
                className={cn(
                  "rounded-lg border p-3 flex items-start gap-3 transition-colors",
                  isDark ? "border-white/10 hover:border-white/20" : "border-slate-200 hover:border-slate-300",
                  !b.ativo && "opacity-50"
                )}
              >
                <div className={cn("p-2 rounded-lg", isDark ? "bg-white/5" : "bg-slate-100")}>
                  <Icon className={cn("h-4 w-4", info.color)} />
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className={cn("text-sm font-medium", theme.textPrimary)}>{b.nome}</span>
                    <Badge variant="outline" className="text-[10px] px-1.5 py-0">
                      {info.label}
                    </Badge>
                    {(b.tipo === "desconto" || b.tipo === "cupom") && b.valor > 0 && (
                      <Badge className="text-[10px] px-1.5 py-0 bg-emerald-500/10 text-emerald-600 border-emerald-500/30">
                        {b.tipo_valor === "percentual" ? `${b.valor}%` : `R$ ${b.valor.toFixed(2)}`}
                      </Badge>
                    )}
                    {b.codigo_cupom && (
                      <Badge variant="outline" className="text-[10px] px-1.5 py-0 font-mono">
                        {b.codigo_cupom}
                      </Badge>
                    )}
                    {isExpired && (
                      <Badge className="text-[10px] px-1.5 py-0 bg-red-500/10 text-red-500 border-red-500/30">
                        Expirado
                      </Badge>
                    )}
                  </div>
                  {b.descricao && (
                    <p className={cn("text-xs mt-0.5", theme.textSecondary)}>{b.descricao}</p>
                  )}
                  <div className={cn("flex items-center gap-3 mt-1 text-[11px]", theme.textSecondary)}>
                    {b.escopo === "todos" && <span>Todos os produtos</span>}
                    {b.escopo === "categorias" && <span>{b.categorias_ids?.length || 0} categorias</span>}
                    {b.escopo === "produtos" && <span>{b.produtos_ids?.length || 0} produtos</span>}
                    {b.data_inicio && <span>De: {new Date(b.data_inicio).toLocaleDateString("pt-BR")}</span>}
                    {b.data_fim && <span>Até: {new Date(b.data_fim).toLocaleDateString("pt-BR")}</span>}
                  </div>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  {b.ativo && (
                    <button
                      onClick={() => handleApplyToOthers(b)}
                      title="Aplicar a outros clientes"
                      className={cn("p-1.5 rounded-md hover:bg-blue-50 transition-colors", isDark && "hover:bg-white/10")}
                    >
                      <Copy className={cn("h-3.5 w-3.5 text-blue-500")} />
                    </button>
                  )}
                  <Switch
                    checked={b.ativo}
                    onCheckedChange={v => toggleActive.mutate({ id: b.id, ativo: v })}
                  />
                  <button
                    onClick={() => handleEdit(b)}
                    className={cn("p-1.5 rounded-md hover:bg-slate-100 transition-colors", isDark && "hover:bg-white/10")}
                  >
                    <Pencil className={cn("h-3.5 w-3.5", theme.textSecondary)} />
                  </button>
                  <button
                    onClick={() => {
                      if (confirm("Remover este benefício?")) deleteMutation.mutate(b.id);
                    }}
                    className="p-1.5 rounded-md hover:bg-red-50 transition-colors text-red-400 hover:text-red-500"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Apply to Others Dialog */}
      <Dialog open={applyDialogOpen} onOpenChange={v => { if (!v) { setApplyDialogOpen(false); setApplyingBenefit(null); setSelectedCustomerIds(new Set()); setCustomerSearch(""); } }}>
        <DialogContent className={cn("max-w-md max-h-[80vh] flex flex-col", isDark && "bg-[#161b22] border-white/10")}>
          <DialogHeader>
            <DialogTitle className={theme.textPrimary}>
              <div className="flex items-center gap-2">
                <Users className="h-4 w-4" />
                Aplicar a outros clientes
              </div>
            </DialogTitle>
          </DialogHeader>

          {applyingBenefit && (
            <div className="flex flex-col gap-3 flex-1 min-h-0">
              {/* Benefit info */}
              <div className={cn("rounded-lg border p-3", isDark ? "border-white/10 bg-white/5" : "border-slate-200 bg-slate-50")}>
                <p className={cn("text-sm font-medium", theme.textPrimary)}>{applyingBenefit.nome}</p>
                <p className={cn("text-xs mt-0.5", theme.textSecondary)}>
                  {getTipoInfo(applyingBenefit.tipo).label}
                  {(applyingBenefit.tipo === "desconto" || applyingBenefit.tipo === "cupom") && applyingBenefit.valor > 0 &&
                    ` • ${applyingBenefit.tipo_valor === "percentual" ? `${applyingBenefit.valor}%` : `R$ ${applyingBenefit.valor.toFixed(2)}`}`
                  }
                </p>
              </div>

              {/* Search */}
              <Input
                placeholder="Buscar cliente..."
                value={customerSearch}
                onChange={e => setCustomerSearch(e.target.value)}
                className={cn("h-9", theme.inputBg, theme.border, theme.textPrimary)}
              />

              {/* Select all */}
              <label className="flex items-center gap-2 cursor-pointer">
                <Checkbox
                  checked={filteredCustomers.length > 0 && filteredCustomers.every(c => selectedCustomerIds.has(c.id))}
                  onCheckedChange={checked => {
                    if (checked) {
                      setSelectedCustomerIds(new Set(filteredCustomers.map(c => c.id)));
                    } else {
                      setSelectedCustomerIds(new Set());
                    }
                  }}
                />
                <span className={cn("text-sm font-medium", theme.textPrimary)}>Selecionar todos ({filteredCustomers.length})</span>
              </label>

              {/* Customer list */}
              <div className={cn("flex-1 overflow-y-auto space-y-1 rounded-md border p-2 min-h-[150px] max-h-[300px]", isDark ? "border-white/10" : "border-slate-200")}>
                {filteredCustomers.length === 0 ? (
                  <p className={cn("text-xs text-center py-4", theme.textSecondary)}>Nenhum outro cliente encontrado</p>
                ) : filteredCustomers.map(c => (
                  <label key={c.id} className={cn("flex items-center gap-2 p-2 rounded-md cursor-pointer hover:bg-slate-50 transition-colors", isDark && "hover:bg-white/5")}>
                    <Checkbox
                      checked={selectedCustomerIds.has(c.id)}
                      onCheckedChange={() => {
                        setSelectedCustomerIds(prev => {
                          const next = new Set(prev);
                          if (next.has(c.id)) next.delete(c.id); else next.add(c.id);
                          return next;
                        });
                      }}
                    />
                    <div className="min-w-0">
                      <span className={cn("text-sm block truncate", theme.textPrimary)}>{c.nome}</span>
                      {c.cpf_cnpj && <span className={cn("text-[11px]", theme.textSecondary)}>{c.cpf_cnpj}</span>}
                    </div>
                  </label>
                ))}
              </div>

              {/* Actions */}
              <div className="flex justify-end gap-2 pt-2">
                <Button variant="outline" size="sm" onClick={() => setApplyDialogOpen(false)} className={cn(isDark && "bg-[#111111] border-white/15 text-white hover:bg-[#1e3050]")}>
                  Cancelar
                </Button>
                <Button
                  size="sm"
                  disabled={selectedCustomerIds.size === 0 || applyToOthersMutation.isPending}
                  onClick={() => applyToOthersMutation.mutate({ benefit: applyingBenefit, customerIds: Array.from(selectedCustomerIds) })}
                  className={cn(theme.accentBg, "text-white hover:opacity-90")}
                >
                  <Copy className="h-3.5 w-3.5 mr-1" />
                  {applyToOthersMutation.isPending ? "Aplicando..." : `Aplicar a ${selectedCustomerIds.size} cliente(s)`}
                </Button>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default CustomerBenefitsTab;
