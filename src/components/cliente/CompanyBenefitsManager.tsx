import { usePersistentFilter } from "@/hooks/usePersistentFilter";
import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useClient } from "@/contexts/ClientContext";
import { useClientThemeClasses } from "@/hooks/useClientThemeClasses";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { toast } from "sonner";
import {
  Gift, Percent, Ticket, Truck, Tag, Trash2, Edit2, Search, User, ChevronDown, ChevronUp, Plus,
} from "lucide-react";
import BenefitFormDialog from "./BenefitFormDialog";

interface BenefitRow {
  id: string;
  customer_id: string;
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

const TIPO_ICONS: Record<string, { icon: typeof Percent; color: string }> = {
  desconto: { icon: Percent, color: "text-emerald-500" },
  cupom: { icon: Ticket, color: "text-blue-500" },
  frete_gratis: { icon: Truck, color: "text-purple-500" },
  brinde: { icon: Gift, color: "text-amber-500" },
  personalizado: { icon: Tag, color: "text-slate-500" },
};

const CompanyBenefitsManager = () => {
  const { selectedCompany } = useClient();
  const { isDark, theme } = useClientThemeClasses();
  const queryClient = useQueryClient();
  const [search, setSearch] = usePersistentFilter("CompanyBenefitsManager:search", "");
  const [expandedCustomers, setExpandedCustomers] = useState<Set<string>>(new Set());
  const [formOpen, setFormOpen] = useState(false);
  const [editingBenefit, setEditingBenefit] = useState<BenefitRow | null>(null);

  const companyId = selectedCompany?.id;

  const { data: benefits = [], isLoading } = useQuery({
    queryKey: ["company-all-benefits", companyId],
    queryFn: async () => {
      const { data, error } = await (supabase
        .from("customer_benefits" as any)
        .select("*")
        .eq("company_id", companyId!)
        .order("created_at", { ascending: false }) as any);
      if (error) throw error;
      return (data || []) as BenefitRow[];
    },
    enabled: !!companyId,
  });

  const customerIds = [...new Set(benefits.map((b) => b.customer_id))];
  const { data: customers = [] } = useQuery({
    queryKey: ["benefits-customers", companyId, customerIds.join(",")],
    queryFn: async () => {
      if (customerIds.length === 0) return [];
      const { data, error } = await supabase
        .from("pdv_customers")
        .select("id, nome, cpf_cnpj")
        .eq("company_id", companyId!)
        .in("id", customerIds);
      if (error) throw error;
      return data as { id: string; nome: string; cpf_cnpj: string | null }[];
    },
    enabled: !!companyId && customerIds.length > 0,
  });

  const customerMap = Object.fromEntries(customers.map((c) => [c.id, c]));

  const toggleActive = useMutation({
    mutationFn: async ({ id, ativo }: { id: string; ativo: boolean }) => {
      const { error } = await (supabase
        .from("customer_benefits" as any)
        .update({ ativo })
        .eq("id", id) as any);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["company-all-benefits"] });
    },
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
      queryClient.invalidateQueries({ queryKey: ["company-all-benefits"] });
      toast.success("Benefício removido");
    },
    onError: () => toast.error("Erro ao remover"),
  });

  const saveMutation = useMutation({
    mutationFn: async ({ formData, customerId, editId }: { formData: any; customerId: string; editId?: string }) => {
      const payload: any = {
        customer_id: customerId,
        company_id: companyId,
        tipo: formData.tipo,
        nome: formData.nome,
        descricao: formData.descricao || null,
        valor: formData.valor || 0,
        tipo_valor: formData.tipo_valor,
        codigo_cupom: formData.codigo_cupom || null,
        ativo: formData.ativo,
        data_inicio: formData.data_inicio || null,
        data_fim: formData.data_fim || null,
        escopo: formData.escopo,
        categorias_ids: formData.escopo === "categorias" ? formData.categorias_ids : [],
        produtos_ids: formData.escopo === "produtos" ? formData.produtos_ids : [],
        aplicar_no_preco: formData.aplicar_no_preco,
      };

      if (editId) {
        const { error } = await (supabase
          .from("customer_benefits" as any)
          .update(payload)
          .eq("id", editId) as any);
        if (error) throw error;
      } else {
        const { error } = await (supabase
          .from("customer_benefits" as any)
          .insert(payload) as any);
        if (error) throw error;
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["company-all-benefits"] });
      toast.success(editingBenefit ? "Benefício atualizado" : "Benefício criado");
      setFormOpen(false);
      setEditingBenefit(null);
    },
    onError: () => toast.error("Erro ao salvar benefício"),
  });

  const handleSave = (formData: any, customerId: string) => {
    saveMutation.mutate({
      formData,
      customerId,
      editId: editingBenefit?.id,
    });
  };

  const handleEdit = (b: BenefitRow) => {
    setEditingBenefit(b);
    setFormOpen(true);
  };

  const handleNew = () => {
    setEditingBenefit(null);
    setFormOpen(true);
  };

  // Group benefits by customer
  const grouped = benefits.reduce<Record<string, BenefitRow[]>>((acc, b) => {
    (acc[b.customer_id] ||= []).push(b);
    return acc;
  }, {});

  const filteredCustomerIds = Object.keys(grouped).filter((cid) => {
    if (!search) return true;
    const cust = customerMap[cid];
    const custMatch = cust?.nome?.toLowerCase().includes(search.toLowerCase()) ||
      cust?.cpf_cnpj?.includes(search);
    const benefitMatch = grouped[cid].some(
      (b) => b.nome.toLowerCase().includes(search.toLowerCase())
    );
    return custMatch || benefitMatch;
  });

  const toggleExpand = (cid: string) => {
    setExpandedCustomers((prev) => {
      const next = new Set(prev);
      next.has(cid) ? next.delete(cid) : next.add(cid);
      return next;
    });
  };

  if (!companyId) return null;

  return (
    <>
      <Card className={cn(isDark ? "bg-[#0f1923] border-white/10" : "bg-white border-slate-200")}>
        <CardHeader className="pb-3">
          <div className="flex items-center justify-between">
            <CardTitle className={cn("text-base flex items-center gap-2", theme.textPrimary)}>
              <Gift className="h-5 w-5" />
              Benefícios Comerciais
            </CardTitle>
            <Button size="sm" onClick={handleNew} className="gap-1.5">
              <Plus className="h-4 w-4" />
              Novo Benefício
            </Button>
          </div>
          <p className={cn("text-xs", theme.textSecondary)}>
            Visualize e gerencie todos os benefícios configurados para os clientes da empresa.
          </p>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="relative">
            <Search className={cn("absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4", theme.textSecondary)} />
            <Input
              placeholder="Buscar por cliente ou benefício..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className={cn("pl-9 h-9 text-sm", theme.inputBg, theme.border, theme.textPrimary)}
            />
          </div>

          {isLoading ? (
            <p className={cn("text-sm text-center py-6", theme.textSecondary)}>Carregando...</p>
          ) : filteredCustomerIds.length === 0 ? (
            <div className={cn("text-center py-8 space-y-1", theme.textSecondary)}>
              <Gift className="h-8 w-8 mx-auto opacity-30" />
              <p className="text-sm">Nenhum benefício cadastrado</p>
              <p className="text-xs">Clique em "Novo Benefício" para começar</p>
            </div>
          ) : (
            <div className="space-y-2">
              {filteredCustomerIds.map((cid) => {
                const cust = customerMap[cid];
                const custBenefits = grouped[cid];
                const isExpanded = expandedCustomers.has(cid);
                const activeCount = custBenefits.filter((b) => b.ativo).length;

                return (
                  <div
                    key={cid}
                    className={cn(
                      "rounded-lg border overflow-hidden",
                      isDark ? "bg-[#111111]/50 border-white/5" : "bg-slate-50 border-slate-200"
                    )}
                  >
                    <button
                      onClick={() => toggleExpand(cid)}
                      className={cn(
                        "w-full flex items-center justify-between px-3 py-2.5 text-left",
                        "hover:bg-white/5 transition-colors"
                      )}
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <User className={cn("h-4 w-4 shrink-0", theme.textSecondary)} />
                        <span className={cn("text-sm font-medium truncate", theme.textPrimary)}>
                          {cust?.nome || "Cliente desconhecido"}
                        </span>
                        <Badge variant="secondary" className="text-[10px] shrink-0">
                          {activeCount}/{custBenefits.length} ativos
                        </Badge>
                      </div>
                      {isExpanded ? (
                        <ChevronUp className={cn("h-4 w-4 shrink-0", theme.textSecondary)} />
                      ) : (
                        <ChevronDown className={cn("h-4 w-4 shrink-0", theme.textSecondary)} />
                      )}
                    </button>

                    {isExpanded && (
                      <div className={cn("border-t px-3 py-2 space-y-2", isDark ? "border-white/5" : "border-slate-200")}>
                        {custBenefits.map((b) => {
                          const tipoInfo = TIPO_ICONS[b.tipo] || TIPO_ICONS.personalizado;
                          const Icon = tipoInfo.icon;
                          return (
                            <div
                              key={b.id}
                              className={cn(
                                "flex items-center gap-3 p-2 rounded-lg",
                                isDark ? "bg-[#0a0a0a]/60" : "bg-white",
                                !b.ativo && "opacity-50"
                              )}
                            >
                              <Icon className={cn("h-4 w-4 shrink-0", tipoInfo.color)} />
                              <div className="flex-1 min-w-0">
                                <p className={cn("text-sm font-medium truncate", theme.textPrimary)}>
                                  {b.nome}
                                </p>
                                <p className={cn("text-xs", theme.textSecondary)}>
                                  {b.tipo_valor === "percentual" ? `${b.valor}%` : `R$ ${(b.valor || 0).toFixed(2)}`}
                                  {" · "}
                                  {b.escopo === "todos" ? "Todos" : b.escopo === "categorias" ? "Categorias" : "Produtos"}
                                  {b.codigo_cupom && ` · Cupom: ${b.codigo_cupom}`}
                                  {b.aplicar_no_preco && " · Preço direto"}
                                </p>
                              </div>
                              <Switch
                                checked={b.ativo}
                                onCheckedChange={(checked) =>
                                  toggleActive.mutate({ id: b.id, ativo: checked })
                                }
                                className="shrink-0"
                              />
                              <Button
                                variant="ghost"
                                size="icon"
                                className="h-7 w-7 shrink-0"
                                onClick={() => handleEdit(b)}
                              >
                                <Edit2 className="h-3.5 w-3.5" />
                              </Button>
                              <Button
                                variant="ghost"
                                size="icon"
                                className="h-7 w-7 shrink-0 text-destructive hover:text-destructive"
                                onClick={() => deleteMutation.mutate(b.id)}
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </Button>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </CardContent>
      </Card>

      <BenefitFormDialog
        open={formOpen}
        onOpenChange={(open) => {
          setFormOpen(open);
          if (!open) setEditingBenefit(null);
        }}
        companyId={companyId}
        editData={editingBenefit}
        isDark={isDark}
        theme={theme}
        onSave={handleSave}
        isSaving={saveMutation.isPending}
      />
    </>
  );
};

export default CompanyBenefitsManager;
