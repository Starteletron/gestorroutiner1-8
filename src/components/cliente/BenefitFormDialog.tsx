import { useState, useEffect } from "react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Checkbox } from "@/components/ui/checkbox";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { cn } from "@/lib/utils";
import { Save, Package, ChevronDown, ChevronUp, Eye, EyeOff } from "lucide-react";

interface BenefitFormData {
  tipo: string;
  nome: string;
  descricao: string;
  valor: number;
  tipo_valor: string;
  codigo_cupom: string;
  ativo: boolean;
  data_inicio: string;
  data_fim: string;
  escopo: string;
  categorias_ids: string[];
  produtos_ids: string[];
  aplicar_no_preco: boolean;
}

interface BenefitFormDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  companyId: string;
  customerId?: string;
  editData?: any | null;
  isDark: boolean;
  theme: Record<string, string>;
  onSave: (data: BenefitFormData, customerId: string) => void;
  isSaving?: boolean;
}

const TIPO_OPTIONS = [
  { value: "desconto", label: "Desconto" },
  { value: "cupom", label: "Cupom" },
  { value: "frete_gratis", label: "Frete Grátis" },
  { value: "brinde", label: "Brinde" },
  { value: "personalizado", label: "Personalizado" },
];

const ESCOPO_OPTIONS = [
  { value: "todos", label: "Todos os produtos" },
  { value: "categorias", label: "Categorias específicas" },
  { value: "produtos", label: "Produtos específicos" },
];

const emptyForm: BenefitFormData = {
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
  categorias_ids: [],
  produtos_ids: [],
  aplicar_no_preco: false,
};

const BenefitFormDialog = ({
  open, onOpenChange, companyId, customerId, editData, isDark, theme, onSave, isSaving,
}: BenefitFormDialogProps) => {
  const [form, setForm] = useState<BenefitFormData>(emptyForm);
  const [selectedCustomerId, setSelectedCustomerId] = useState(customerId || "");
  const [expandedScope, setExpandedScope] = useState(false);

  useEffect(() => {
    if (editData) {
      setForm({
        tipo: editData.tipo,
        nome: editData.nome,
        descricao: editData.descricao || "",
        valor: editData.valor || 0,
        tipo_valor: editData.tipo_valor,
        codigo_cupom: editData.codigo_cupom || "",
        ativo: editData.ativo,
        data_inicio: editData.data_inicio || "",
        data_fim: editData.data_fim || "",
        escopo: editData.escopo,
        categorias_ids: editData.categorias_ids || [],
        produtos_ids: editData.produtos_ids || [],
        aplicar_no_preco: editData.aplicar_no_preco ?? false,
      });
      setSelectedCustomerId(editData.customer_id || customerId || "");
      setExpandedScope(editData.escopo !== "todos");
    } else {
      setForm(emptyForm);
      setSelectedCustomerId(customerId || "");
      setExpandedScope(false);
    }
  }, [editData, customerId, open]);

  const { data: customers = [] } = useQuery({
    queryKey: ["all-customers-benefit-form", companyId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("pdv_customers")
        .select("id, nome, cpf_cnpj")
        .eq("company_id", companyId)
        .eq("ativo", true)
        .order("nome");
      if (error) throw error;
      return data as { id: string; nome: string; cpf_cnpj: string | null }[];
    },
    enabled: !!companyId && open,
  });

  const { data: categories = [] } = useQuery({
    queryKey: ["product-categories-benefit-form", companyId],
    queryFn: async () => {
      const { data, error } = await (supabase
        .from("product_categories" as any)
        .select("id, name")
        .eq("company_id", companyId)
        .order("name") as any);
      if (error) throw error;
      return data as { id: string; name: string }[];
    },
    enabled: !!companyId && open,
  });

  const { data: products = [] } = useQuery({
    queryKey: ["products-benefit-form", companyId],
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
    enabled: !!companyId && open,
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.nome.trim()) return;
    if (!selectedCustomerId && !editData) return;
    onSave(form, selectedCustomerId);
  };

  const inputCls = cn("h-9", theme.inputBg, theme.border, theme.textPrimary);
  const labelCls = cn("text-xs", theme.textSecondary);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className={cn(
        "max-w-lg max-h-[90vh] overflow-y-auto",
        isDark && "bg-[#0f1923] border-white/10 text-white"
      )}>
        <DialogHeader>
          <DialogTitle className={theme.textPrimary}>
            {editData ? "Editar Benefício" : "Novo Benefício"}
          </DialogTitle>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4">
          {/* Customer selector (only for new) */}
          {!editData && (
            <div>
              <Label className={labelCls}>Cliente *</Label>
              <Select value={selectedCustomerId} onValueChange={setSelectedCustomerId}>
                <SelectTrigger className={inputCls}>
                  <SelectValue placeholder="Selecione um cliente" />
                </SelectTrigger>
                <SelectContent className={cn(isDark && "bg-[#111111] border-white/10")}>
                  {customers.map(c => (
                    <SelectItem key={c.id} value={c.id} className={cn(isDark && "text-white focus:bg-[#1e3a5f] focus:text-white")}>
                      {c.nome} {c.cpf_cnpj ? `(${c.cpf_cnpj})` : ""}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          )}

          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label className={labelCls}>Tipo</Label>
              <Select value={form.tipo} onValueChange={v => setForm({ ...form, tipo: v })}>
                <SelectTrigger className={inputCls}>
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
            <div>
              <Label className={labelCls}>Nome *</Label>
              <Input value={form.nome} onChange={e => setForm({ ...form, nome: e.target.value })} placeholder="Ex: Desconto 10%" className={inputCls} />
            </div>
          </div>

          {(form.tipo === "desconto" || form.tipo === "cupom") && (
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label className={labelCls}>Valor</Label>
                <Input type="number" step="0.01" min="0" value={form.valor} onChange={e => setForm({ ...form, valor: parseFloat(e.target.value) || 0 })} className={inputCls} />
              </div>
              <div>
                <Label className={labelCls}>Tipo de Valor</Label>
                <Select value={form.tipo_valor} onValueChange={v => setForm({ ...form, tipo_valor: v })}>
                  <SelectTrigger className={inputCls}><SelectValue /></SelectTrigger>
                  <SelectContent className={cn(isDark && "bg-[#111111] border-white/10")}>
                    <SelectItem value="percentual" className={cn(isDark && "text-white focus:bg-[#1e3a5f] focus:text-white")}>Percentual (%)</SelectItem>
                    <SelectItem value="fixo" className={cn(isDark && "text-white focus:bg-[#1e3a5f] focus:text-white")}>Valor Fixo (R$)</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
          )}

          {form.tipo === "cupom" && (
            <div>
              <Label className={labelCls}>Código do Cupom</Label>
              <Input value={form.codigo_cupom} onChange={e => setForm({ ...form, codigo_cupom: e.target.value.toUpperCase() })} placeholder="EX: PROMO10" className={cn(inputCls, "font-mono")} />
            </div>
          )}

          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label className={labelCls}>Data Início</Label>
              <Input type="date" value={form.data_inicio} onChange={e => setForm({ ...form, data_inicio: e.target.value })} className={inputCls} />
            </div>
            <div>
              <Label className={labelCls}>Data Fim</Label>
              <Input type="date" value={form.data_fim} onChange={e => setForm({ ...form, data_fim: e.target.value })} className={inputCls} />
            </div>
          </div>

          <div>
            <Label className={labelCls}>Descrição</Label>
            <Textarea value={form.descricao} onChange={e => setForm({ ...form, descricao: e.target.value })} rows={2} className={cn(theme.inputBg, theme.border, theme.textPrimary)} />
          </div>

          {/* Modo de exibição do desconto */}
          {(form.tipo === "desconto" || form.tipo === "cupom") && (
            <div className={cn("p-3 rounded-lg border space-y-3", isDark ? "bg-[#111111]/50 border-white/5" : "bg-slate-50 border-slate-200")}>
              <Label className={cn("text-sm font-medium", theme.textPrimary)}>
                Como exibir o desconto na loja?
              </Label>
              <RadioGroup
                value={form.aplicar_no_preco ? "oculto" : "visual"}
                onValueChange={(v) => setForm({ ...form, aplicar_no_preco: v === "oculto" })}
                className="space-y-2"
              >
                <label className={cn(
                  "flex items-start gap-3 p-3 rounded-lg border cursor-pointer transition-colors",
                  !form.aplicar_no_preco
                    ? (isDark ? "bg-[#1e3a5f]/40 border-blue-500/50" : "bg-blue-50 border-blue-300")
                    : (isDark ? "bg-transparent border-white/10 hover:border-white/20" : "bg-white border-slate-200 hover:border-slate-300")
                )}>
                  <RadioGroupItem value="visual" className="mt-0.5" />
                  <div className="flex-1 min-w-0">
                    <div className={cn("flex items-center gap-1.5 text-sm font-medium", theme.textPrimary)}>
                      <Eye className="h-4 w-4 text-blue-500" />
                      Visual (mostrar desconto)
                    </div>
                    <p className={cn("text-xs mt-0.5", theme.textSecondary)}>
                      Exibe o preço original riscado com o selo de desconto. Ex: <span className="line-through">R$ 100</span> → R$ 57 <span className="text-emerald-500">(-43%)</span>
                    </p>
                  </div>
                </label>

                <label className={cn(
                  "flex items-start gap-3 p-3 rounded-lg border cursor-pointer transition-colors",
                  form.aplicar_no_preco
                    ? (isDark ? "bg-[#1e3a5f]/40 border-blue-500/50" : "bg-blue-50 border-blue-300")
                    : (isDark ? "bg-transparent border-white/10 hover:border-white/20" : "bg-white border-slate-200 hover:border-slate-300")
                )}>
                  <RadioGroupItem value="oculto" className="mt-0.5" />
                  <div className="flex-1 min-w-0">
                    <div className={cn("flex items-center gap-1.5 text-sm font-medium", theme.textPrimary)}>
                      <EyeOff className="h-4 w-4 text-amber-500" />
                      Oculto (preço direto)
                    </div>
                    <p className={cn("text-xs mt-0.5", theme.textSecondary)}>
                      O cliente vê apenas o valor final já com desconto, sem saber o preço original. Ex: aparece somente R$ 57.
                    </p>
                  </div>
                </label>
              </RadioGroup>
            </div>
          )}

          {/* Escopo */}
          <div className={cn("border-t pt-3", theme.border)}>
            <button type="button" onClick={() => setExpandedScope(!expandedScope)} className={cn("flex items-center gap-2 text-sm font-medium w-full", theme.textPrimary)}>
              <Package className="h-4 w-4" />
              Aplicar a: {ESCOPO_OPTIONS.find(e => e.value === form.escopo)?.label}
              {expandedScope ? <ChevronUp className="h-4 w-4 ml-auto" /> : <ChevronDown className="h-4 w-4 ml-auto" />}
            </button>

            {expandedScope && (
              <div className="mt-3 space-y-3">
                <Select value={form.escopo} onValueChange={v => setForm({ ...form, escopo: v })}>
                  <SelectTrigger className={inputCls}><SelectValue /></SelectTrigger>
                  <SelectContent className={cn(isDark && "bg-[#111111] border-white/10")}>
                    {ESCOPO_OPTIONS.map(e => (
                      <SelectItem key={e.value} value={e.value} className={cn(isDark && "text-white focus:bg-[#1e3a5f] focus:text-white")}>{e.label}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>

                {form.escopo === "categorias" && (
                  <div className="max-h-32 overflow-y-auto space-y-1">
                    {categories.map(c => (
                      <label key={c.id} className={cn("flex items-center gap-2 text-sm px-2 py-1 rounded cursor-pointer hover:bg-white/5", theme.textPrimary)}>
                        <Checkbox checked={form.categorias_ids.includes(c.id)} onCheckedChange={() => {
                          setForm(prev => ({
                            ...prev,
                            categorias_ids: prev.categorias_ids.includes(c.id)
                              ? prev.categorias_ids.filter(x => x !== c.id)
                              : [...prev.categorias_ids, c.id],
                          }));
                        }} />
                        {c.name}
                      </label>
                    ))}
                  </div>
                )}

                {form.escopo === "produtos" && (
                  <div className="max-h-32 overflow-y-auto space-y-1">
                    {products.map(p => (
                      <label key={p.id} className={cn("flex items-center gap-2 text-sm px-2 py-1 rounded cursor-pointer hover:bg-white/5", theme.textPrimary)}>
                        <Checkbox checked={form.produtos_ids.includes(p.id)} onCheckedChange={() => {
                          setForm(prev => ({
                            ...prev,
                            produtos_ids: prev.produtos_ids.includes(p.id)
                              ? prev.produtos_ids.filter(x => x !== p.id)
                              : [...prev.produtos_ids, p.id],
                          }));
                        }} />
                        {p.name} {p.sku ? `(${p.sku})` : ""}
                      </label>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Ativo */}
          <div className="flex items-center gap-2">
            <Switch checked={form.ativo} onCheckedChange={c => setForm({ ...form, ativo: c })} />
            <Label className={cn("text-sm", theme.textPrimary)}>Ativo</Label>
          </div>

          <Button type="submit" disabled={isSaving || !form.nome.trim() || (!editData && !selectedCustomerId)} className="w-full">
            <Save className="h-4 w-4 mr-2" />
            {editData ? "Salvar Alterações" : "Criar Benefício"}
          </Button>
        </form>
      </DialogContent>
    </Dialog>
  );
};

export default BenefitFormDialog;
