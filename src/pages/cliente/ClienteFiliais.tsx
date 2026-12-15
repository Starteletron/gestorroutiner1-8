import { useState } from "react";
import { useClient } from "@/contexts/ClientContext";
import { useClientTheme } from "@/contexts/ClientThemeContext";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Switch } from "@/components/ui/switch";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";
import {
  Building2, MapPin, Phone, Mail, Hash, GitBranch, ArrowLeft,
  DollarSign, Package, ShoppingCart, Users, FileText, Receipt,
  Warehouse, Truck, ClipboardList, Settings, ChevronRight,
  BarChart3, TrendingUp, Box, Save, Copy, Loader2,
} from "lucide-react";
import { cn } from "@/lib/utils";

interface BranchData {
  id: string;
  razao_social: string;
  nome_fantasia: string | null;
  cnpj: string;
  endereco_cidade: string | null;
  endereco_uf: string | null;
  telefone: string | null;
  email: string | null;
  status: string;
  regime_tributario: string | null;
}

const MODULE_SECTIONS = [
  {
    title: "Financeiro",
    icon: DollarSign,
    color: "emerald",
    items: [
      { key: "contas_pagar", label: "Contas a Pagar", icon: Receipt, description: "Controle de pagamentos e vencimentos" },
      { key: "contas_receber", label: "Contas a Receber", icon: TrendingUp, description: "Recebíveis e faturamento" },
      { key: "fluxo_caixa", label: "Fluxo de Caixa", icon: BarChart3, description: "Entradas e saídas financeiras" },
    ],
  },
  {
    title: "Estoque & Compras",
    icon: Package,
    color: "sky",
    items: [
      { key: "produtos", label: "Produtos", icon: Box, description: "Catálogo e quantidades em estoque" },
      { key: "compras", label: "Compras", icon: ShoppingCart, description: "Pedidos de compra e recebimento" },
      { key: "movimentacoes", label: "Movimentações", icon: Warehouse, description: "Entradas, saídas e transferências" },
    ],
  },
  {
    title: "Operações",
    icon: ClipboardList,
    color: "violet",
    items: [
      { key: "vendas", label: "Vendas", icon: ShoppingCart, description: "Registro e histórico de vendas" },
      { key: "entregas", label: "Entregas", icon: Truck, description: "Logística e rastreamento" },
      { key: "rh", label: "RH", icon: Users, description: "Equipe vinculada à filial" },
    ],
  },
  {
    title: "Fiscal & Documentos",
    icon: FileText,
    color: "amber",
    items: [
      { key: "notas_fiscais", label: "Notas Fiscais", icon: FileText, description: "Emissão e consulta de NF-e/NFS-e" },
      { key: "impostos", label: "Impostos", icon: Receipt, description: "Guias e obrigações tributárias" },
      { key: "configuracoes", label: "Configurações", icon: Settings, description: "Parâmetros fiscais da filial" },
    ],
  },
];

const ALL_MODULE_KEYS = MODULE_SECTIONS.flatMap(s => s.items.map(i => i.key));

const colorMap: Record<string, { bg: string; bgDark: string; text: string; textDark: string }> = {
  emerald: { bg: "bg-emerald-50", bgDark: "bg-emerald-500/10", text: "text-emerald-700", textDark: "text-emerald-400" },
  sky: { bg: "bg-sky-50", bgDark: "bg-sky-500/10", text: "text-sky-700", textDark: "text-sky-400" },
  violet: { bg: "bg-violet-50", bgDark: "bg-violet-500/10", text: "text-violet-700", textDark: "text-violet-400" },
  amber: { bg: "bg-amber-50", bgDark: "bg-amber-500/10", text: "text-amber-700", textDark: "text-amber-400" },
};

const ClienteFiliais = () => {
  const { selectedCompany } = useClient();
  const { isDark } = useClientTheme();
  const queryClient = useQueryClient();
  const [selectedFilial, setSelectedFilial] = useState<BranchData | null>(null);

  const { data: filiais = [], isLoading } = useQuery({
    queryKey: ["client-filiais", selectedCompany?.id],
    queryFn: async () => {
      if (!selectedCompany?.id) return [];
      const { data, error } = await supabase
        .rpc("get_company_branches", { p_company_id: selectedCompany.id });
      if (error) throw error;
      return (data || []) as BranchData[];
    },
    enabled: !!selectedCompany?.id,
  });

  const { data: branchModules = [] } = useQuery({
    queryKey: ["branch-modules", selectedFilial?.id],
    queryFn: async () => {
      if (!selectedFilial?.id) return [];
      const { data, error } = await (supabase as any)
        .from("branch_modules")
        .select("*")
        .eq("branch_id", selectedFilial.id);
      if (error) throw error;
      return data as { id: string; module_key: string; enabled: boolean }[];
    },
    enabled: !!selectedFilial?.id,
  });

  const enabledModules = new Set(branchModules.filter(m => m.enabled).map(m => m.module_key));

  const toggleMutation = useMutation({
    mutationFn: async ({ moduleKey, enabled }: { moduleKey: string; enabled: boolean }) => {
      if (!selectedFilial || !selectedCompany) return;
      const existing = branchModules.find(m => m.module_key === moduleKey);
      if (existing) {
        const { error } = await (supabase as any)
          .from("branch_modules")
          .update({ enabled, updated_at: new Date().toISOString() })
          .eq("id", existing.id);
        if (error) throw error;
      } else {
        const { error } = await (supabase as any)
          .from("branch_modules")
          .insert({
            company_id: selectedCompany.id,
            branch_id: selectedFilial.id,
            module_key: moduleKey,
            enabled,
          });
        if (error) throw error;
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["branch-modules", selectedFilial?.id] });
    },
    onError: () => {
      toast.error("Erro ao atualizar módulo");
    },
  });

  const handleToggle = (moduleKey: string, checked: boolean) => {
    toggleMutation.mutate({ moduleKey, enabled: checked });
  };

  const enableAllMutation = useMutation({
    mutationFn: async (sectionKeys: string[]) => {
      if (!selectedFilial || !selectedCompany) return;
      for (const key of sectionKeys) {
        const existing = branchModules.find(m => m.module_key === key);
        if (existing) {
          await (supabase as any).from("branch_modules").update({ enabled: true, updated_at: new Date().toISOString() }).eq("id", existing.id);
        } else {
          await (supabase as any).from("branch_modules").insert({ company_id: selectedCompany.id, branch_id: selectedFilial.id, module_key: key, enabled: true });
        }
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["branch-modules", selectedFilial?.id] });
      toast.success("Módulos ativados!");
    },
  });

  const syncStockConfigMutation = useMutation({
    mutationFn: async () => {
      if (!selectedCompany?.id || !selectedFilial?.id) throw new Error("Empresa/filial não selecionada");
      const parentId = selectedCompany.id;
      const branchId = selectedFilial.id;
      let totalSynced = 0;

      // 1. Sync stock_location_options
      const { data: parentLocations } = await (supabase as any)
        .from("stock_location_options")
        .select("tipo, valor")
        .eq("company_id", parentId);
      if (parentLocations?.length) {
        const locRows = parentLocations.map((l: any) => ({ company_id: branchId, tipo: l.tipo, valor: l.valor }));
        for (let b = 0; b < locRows.length; b += 500) {
          await (supabase as any).from("stock_location_options").upsert(locRows.slice(b, b + 500), { onConflict: "company_id,tipo,valor", ignoreDuplicates: true });
        }
        totalSynced += locRows.length;
      }

      // 2. Sync product_categories
      const { data: parentCats } = await (supabase as any)
        .from("product_categories")
        .select("name, description")
        .eq("company_id", parentId);
      if (parentCats?.length) {
        for (const cat of parentCats) {
          const { data: existing } = await (supabase as any)
            .from("product_categories")
            .select("id")
            .eq("company_id", branchId)
            .eq("name", cat.name)
            .maybeSingle();
          if (!existing) {
            await (supabase as any).from("product_categories").insert({ company_id: branchId, name: cat.name, description: cat.description });
          }
        }
        totalSynced += parentCats.length;
      }

      // 3. Sync product_colors
      const { data: parentColors } = await (supabase as any)
        .from("product_colors")
        .select("name, hex_code")
        .eq("company_id", parentId);
      if (parentColors?.length) {
        for (const color of parentColors) {
          const { data: existing } = await (supabase as any)
            .from("product_colors")
            .select("id")
            .eq("company_id", branchId)
            .eq("name", color.name)
            .maybeSingle();
          if (!existing) {
            await (supabase as any).from("product_colors").insert({ company_id: branchId, name: color.name, hex_code: color.hex_code });
          }
        }
        totalSynced += parentColors.length;
      }

      // 4. Sync product_models
      const { data: parentModels } = await (supabase as any)
        .from("product_models")
        .select("name, brand")
        .eq("company_id", parentId);
      if (parentModels?.length) {
        for (const model of parentModels) {
          const { data: existing } = await (supabase as any)
            .from("product_models")
            .select("id")
            .eq("company_id", branchId)
            .eq("name", model.name)
            .maybeSingle();
          if (!existing) {
            await (supabase as any).from("product_models").insert({ company_id: branchId, name: model.name, brand: model.brand });
          }
        }
        totalSynced += parentModels.length;
      }

      return totalSynced;
    },
    onSuccess: (count) => {
      toast.success(`Configurações de estoque sincronizadas! (${count} itens processados)`);
      queryClient.invalidateQueries({ queryKey: ["stock-location-options"] });
    },
    onError: (err: any) => {
      toast.error("Erro ao sincronizar: " + (err?.message || "erro desconhecido"));
    },
  });

  if (isLoading) {
    return (
      <div className="flex items-center justify-center py-20">
        <div className={cn("animate-pulse", isDark ? "text-white/40" : "text-muted-foreground")}>
          Carregando filiais...
        </div>
      </div>
    );
  }

  // Detail view
  if (selectedFilial) {
    const displayName = selectedFilial.nome_fantasia || selectedFilial.razao_social;
    const location = [selectedFilial.endereco_cidade, selectedFilial.endereco_uf].filter(Boolean).join(" - ");
    const totalEnabled = enabledModules.size;
    const totalModules = ALL_MODULE_KEYS.length;

    return (
      <div className="space-y-6">
        <div className="flex items-center gap-3">
          <button
            onClick={() => setSelectedFilial(null)}
            className={cn("p-2 rounded-lg transition-colors", isDark ? "hover:bg-white/10 text-white/60" : "hover:bg-muted text-muted-foreground")}
          >
            <ArrowLeft className="h-5 w-5" />
          </button>
          <div className={cn("shrink-0 w-11 h-11 rounded-xl flex items-center justify-center", isDark ? "bg-sky-500/15" : "bg-primary/10")}>
            <Building2 className={cn("h-5 w-5", isDark ? "text-sky-400" : "text-primary")} />
          </div>
          <div className="min-w-0 flex-1">
            <h1 className={cn("text-xl font-bold truncate", isDark ? "text-white" : "text-foreground")}>{displayName}</h1>
            <p className={cn("text-xs font-mono", isDark ? "text-white/40" : "text-muted-foreground")}>{selectedFilial.cnpj}</p>
          </div>
          <span className={cn(
            "text-[11px] px-2.5 py-1 rounded-full font-medium shrink-0",
            selectedFilial.status === "ativo"
              ? isDark ? "bg-emerald-500/15 text-emerald-400" : "bg-emerald-100 text-emerald-700"
              : isDark ? "bg-red-500/15 text-red-400" : "bg-red-100 text-red-700"
          )}>
            {selectedFilial.status === "ativo" ? "Ativa" : "Inativa"}
          </span>
        </div>

        {/* Info bar */}
        <div className={cn("rounded-xl border p-4 flex flex-wrap gap-x-6 gap-y-2", isDark ? "bg-white/[0.03] border-white/10" : "bg-muted/30 border-border")}>
          {location && (
            <div className="flex items-center gap-2">
              <MapPin className={cn("h-3.5 w-3.5", isDark ? "text-white/30" : "text-muted-foreground/60")} />
              <span className={cn("text-sm", isDark ? "text-white/60" : "text-muted-foreground")}>{location}</span>
            </div>
          )}
          {selectedFilial.telefone && (
            <div className="flex items-center gap-2">
              <Phone className={cn("h-3.5 w-3.5", isDark ? "text-white/30" : "text-muted-foreground/60")} />
              <span className={cn("text-sm", isDark ? "text-white/60" : "text-muted-foreground")}>{selectedFilial.telefone}</span>
            </div>
          )}
          {selectedFilial.email && (
            <div className="flex items-center gap-2">
              <Mail className={cn("h-3.5 w-3.5", isDark ? "text-white/30" : "text-muted-foreground/60")} />
              <span className={cn("text-sm", isDark ? "text-white/60" : "text-muted-foreground")}>{selectedFilial.email}</span>
            </div>
          )}
          {selectedFilial.regime_tributario && (
            <div className="flex items-center gap-2">
              <FileText className={cn("h-3.5 w-3.5", isDark ? "text-white/30" : "text-muted-foreground/60")} />
              <span className={cn("text-sm", isDark ? "text-white/60" : "text-muted-foreground")}>{selectedFilial.regime_tributario}</span>
            </div>
          )}
        </div>

        {/* Summary */}
        <div className={cn("rounded-xl border p-4 flex items-center justify-between", isDark ? "bg-white/[0.03] border-white/10" : "bg-muted/30 border-border")}>
          <div>
            <h2 className={cn("text-sm font-semibold uppercase tracking-wider", isDark ? "text-white/40" : "text-muted-foreground")}>
              Módulos Gerenciados
            </h2>
            <p className={cn("text-xs mt-1", isDark ? "text-white/30" : "text-muted-foreground/70")}>
              Ative os módulos que serão controlados nesta filial
            </p>
          </div>
          <div className={cn("text-right")}>
            <span className={cn("text-2xl font-bold", isDark ? "text-white" : "text-foreground")}>{totalEnabled}</span>
            <span className={cn("text-sm", isDark ? "text-white/40" : "text-muted-foreground")}>/{totalModules}</span>
          </div>
        </div>

        {/* Sync stock config button */}
        <div className={cn("rounded-xl border p-4", isDark ? "bg-white/[0.03] border-white/10" : "bg-muted/30 border-border")}>
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className={cn("w-9 h-9 rounded-lg flex items-center justify-center", isDark ? "bg-sky-500/15" : "bg-primary/10")}>
                <Package className={cn("h-4 w-4", isDark ? "text-sky-400" : "text-primary")} />
              </div>
              <div>
                <p className={cn("text-sm font-semibold", isDark ? "text-white/80" : "text-foreground")}>Configurações de Estoque</p>
                <p className={cn("text-xs", isDark ? "text-white/35" : "text-muted-foreground")}>
                  Copiar localizações, categorias, cores e modelos da matriz para esta filial
                </p>
              </div>
            </div>
            <Button
              size="sm"
              variant="outline"
              className={cn("gap-2", isDark ? "border-white/10 hover:bg-white/5" : "")}
              onClick={() => {
                if (confirm("Deseja copiar todas as configurações de estoque da matriz para esta filial? (dados existentes não serão duplicados)")) {
                  syncStockConfigMutation.mutate();
                }
              }}
              disabled={syncStockConfigMutation.isPending}
            >
              {syncStockConfigMutation.isPending ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Copy className="h-3.5 w-3.5" />
              )}
              {syncStockConfigMutation.isPending ? "Sincronizando..." : "Sincronizar"}
            </Button>
          </div>
        </div>

        {/* Module sections with toggles */}
        <div className="grid gap-5 md:grid-cols-2">
          {MODULE_SECTIONS.map((section) => {
            const colors = colorMap[section.color];
            const SectionIcon = section.icon;
            const sectionKeys = section.items.map(i => i.key);
            const allEnabled = sectionKeys.every(k => enabledModules.has(k));

            return (
              <div
                key={section.title}
                className={cn("rounded-xl border p-5 space-y-3", isDark ? "bg-white/[0.03] border-white/10" : "bg-card border-border")}
              >
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2.5">
                    <div className={cn("w-8 h-8 rounded-lg flex items-center justify-center", isDark ? colors.bgDark : colors.bg)}>
                      <SectionIcon className={cn("h-4 w-4", isDark ? colors.textDark : colors.text)} />
                    </div>
                    <h3 className={cn("text-sm font-semibold", isDark ? "text-white/80" : "text-foreground")}>{section.title}</h3>
                  </div>
                  {!allEnabled && (
                    <button
                      onClick={() => enableAllMutation.mutate(sectionKeys)}
                      className={cn("text-[11px] px-2 py-1 rounded-md transition-colors", isDark ? "text-sky-400 hover:bg-sky-500/10" : "text-primary hover:bg-primary/10")}
                    >
                      Ativar todos
                    </button>
                  )}
                </div>
                <div className="space-y-1">
                  {section.items.map((item) => {
                    const ItemIcon = item.icon;
                    const isEnabled = enabledModules.has(item.key);
                    return (
                      <div
                        key={item.key}
                        className={cn(
                          "flex items-center gap-3 rounded-lg p-3 transition-all",
                          isEnabled
                            ? isDark ? "bg-white/[0.04]" : "bg-muted/40"
                            : isDark ? "opacity-50" : "opacity-60"
                        )}
                      >
                        <ItemIcon className={cn("h-4 w-4 shrink-0", isDark ? colors.textDark : colors.text)} />
                        <div className="min-w-0 flex-1">
                          <p className={cn("text-sm font-medium", isDark ? "text-white/80" : "text-foreground")}>{item.label}</p>
                          <p className={cn("text-xs", isDark ? "text-white/35" : "text-muted-foreground")}>{item.description}</p>
                        </div>
                        <Switch
                          checked={isEnabled}
                          onCheckedChange={(checked) => handleToggle(item.key, checked)}
                          disabled={toggleMutation.isPending}
                        />
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    );
  }

  // List view
  return (
    <div className="space-y-6">
      <div className="flex items-center gap-3">
        <div className={cn("p-2.5 rounded-xl", isDark ? "bg-sky-500/15" : "bg-primary/10")}>
          <GitBranch className={cn("h-6 w-6", isDark ? "text-sky-400" : "text-primary")} />
        </div>
        <div>
          <h1 className={cn("text-2xl font-bold", isDark ? "text-white" : "text-foreground")}>Filiais</h1>
          <p className={cn("text-sm", isDark ? "text-white/50" : "text-muted-foreground")}>
            {filiais.length} filial(is) vinculada(s) à empresa {selectedCompany?.nome_fantasia || selectedCompany?.razao_social}
          </p>
        </div>
      </div>

      {filiais.length === 0 ? (
        <div className={cn(
          "flex flex-col items-center justify-center py-16 rounded-xl border",
          isDark ? "bg-white/[0.03] border-white/10" : "bg-muted/30 border-border"
        )}>
          <Building2 className={cn("h-12 w-12 mb-4", isDark ? "text-white/20" : "text-muted-foreground/40")} />
          <p className={cn("text-lg font-medium", isDark ? "text-white/60" : "text-muted-foreground")}>Nenhuma filial cadastrada</p>
          <p className={cn("text-sm mt-1", isDark ? "text-white/30" : "text-muted-foreground/60")}>As filiais da empresa aparecerão aqui quando cadastradas.</p>
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {filiais.map((filial) => {
            const displayName = filial.nome_fantasia || filial.razao_social;
            const cidade = filial.endereco_cidade;
            const uf = filial.endereco_uf;
            const loc = cidade && uf ? `${cidade} - ${uf}` : cidade || uf || null;

            return (
              <div
                key={filial.id}
                onClick={() => setSelectedFilial(filial)}
                className={cn(
                  "rounded-xl border p-5 transition-all cursor-pointer",
                  isDark
                    ? "bg-white/[0.04] border-white/10 hover:bg-white/[0.07] hover:border-sky-400/30"
                    : "bg-card border-border hover:shadow-md hover:border-primary/30"
                )}
              >
                <div className="flex items-start gap-3 mb-4">
                  <div className={cn("shrink-0 w-11 h-11 rounded-lg flex items-center justify-center", isDark ? "bg-sky-500/15" : "bg-primary/10")}>
                    <Building2 className={cn("h-5 w-5", isDark ? "text-sky-400" : "text-primary")} />
                  </div>
                  <div className="min-w-0 flex-1">
                    <h3 className={cn("font-semibold truncate", isDark ? "text-white" : "text-foreground")}>{displayName}</h3>
                    {filial.nome_fantasia && filial.razao_social !== filial.nome_fantasia && (
                      <p className={cn("text-xs truncate mt-0.5", isDark ? "text-white/40" : "text-muted-foreground")}>{filial.razao_social}</p>
                    )}
                  </div>
                  <ChevronRight className={cn("h-4 w-4 shrink-0 mt-1", isDark ? "text-white/20" : "text-muted-foreground/40")} />
                </div>
                <div className="space-y-2">
                  <div className="flex items-center gap-2">
                    <Hash className={cn("h-3.5 w-3.5 shrink-0", isDark ? "text-white/30" : "text-muted-foreground/60")} />
                    <span className={cn("text-xs font-mono", isDark ? "text-white/50" : "text-muted-foreground")}>{filial.cnpj}</span>
                  </div>
                  {loc && (
                    <div className="flex items-center gap-2">
                      <MapPin className={cn("h-3.5 w-3.5 shrink-0", isDark ? "text-white/30" : "text-muted-foreground/60")} />
                      <span className={cn("text-xs", isDark ? "text-white/50" : "text-muted-foreground")}>{loc}</span>
                    </div>
                  )}
                </div>
                <div className="mt-4 flex items-center justify-between">
                  <span className={cn(
                    "text-[11px] px-2 py-0.5 rounded-full font-medium",
                    filial.status === "ativo"
                      ? isDark ? "bg-emerald-500/15 text-emerald-400" : "bg-emerald-100 text-emerald-700"
                      : isDark ? "bg-red-500/15 text-red-400" : "bg-red-100 text-red-700"
                  )}>
                    {filial.status === "ativo" ? "Ativa" : "Inativa"}
                  </span>
                  {filial.regime_tributario && (
                    <span className={cn("text-[11px]", isDark ? "text-white/25" : "text-muted-foreground/50")}>{filial.regime_tributario}</span>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};

export default ClienteFiliais;
