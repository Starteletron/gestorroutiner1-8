import { useMemo, useState, useEffect } from "react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useClient } from "@/contexts/ClientContext";
import { useClientThemeClasses } from "@/hooks/useClientThemeClasses";
import { useLanguage } from "@/contexts/LanguageContext";
import { useBranchModules } from "@/hooks/useBranchModules";
import { BranchCompanyProvider } from "@/components/cliente/BranchCompanyProvider";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { ReorderableTabsList } from "@/components/ui/reorderable-tabs-list";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { cn } from "@/lib/utils";
import {
  Clock,
  Truck,
  PackageCheck,
  AlertTriangle,
  Package,
  BarChart3,
  TrendingDown,
  Boxes,
  GitBranch,
  PackageOpen,
  Settings,
} from "lucide-react";
import OverviewSubTabs from "@/components/cliente/armazem/OverviewSubTabs";
import ExpeditionSettingsTab from "@/components/cliente/armazem/ExpeditionSettingsTab";
import WarehouseDeliveryList from "@/components/cliente/armazem/WarehouseDeliveryList";
import WarehouseDamagesList from "@/components/cliente/armazem/WarehouseDamagesList";
import PDVEstoque from "@/pages/cliente/pdv/PDVEstoque";
import PDVCompras from "@/pages/cliente/pdv/PDVCompras";
import { RawMaterialsTab } from "@/components/cliente/armazem/RawMaterialsTab";
import PDVArmazens from "@/pages/cliente/pdv/PDVArmazens";
import WarehouseExpeditionTab from "@/components/cliente/armazem/WarehouseExpeditionTab";
import ExpeditionFlowTab from "@/components/cliente/armazem/ExpeditionFlowTab";
import PickupAuthorizationTab from "@/components/cliente/armazem/PickupAuthorizationTab";
import WarehouseStockExits from "@/components/cliente/armazem/WarehouseStockExits";
import SeparacaoMercadoriaTab from "@/components/cliente/armazem/SeparacaoMercadoriaTab";
import RecebimentoTab from "@/components/cliente/armazem/recebimento/RecebimentoTab";

import { WAREHOUSE_SEPARATION_EVENT, WAREHOUSE_EXPEDITION_EVENT } from "@/lib/warehouse-flow";

// PDV-style tab trigger with icon + underline
interface TabIconTriggerProps {
  value: string;
  icon: any;
  label: string;
  activeTab: string;
  isDark: boolean;
  hasPendency?: boolean;
}

const TabIconTrigger = ({ value, icon: Icon, label, activeTab, isDark, hasPendency }: TabIconTriggerProps) => {
  const isActive = activeTab === value;
  return (
    <TabsTrigger
      value={value}
      title={label}
      aria-label={label}
      className={cn(
        "relative flex items-center justify-center gap-2 rounded-none px-3 py-2.5 transition-all duration-200",
        "data-[state=active]:shadow-none data-[state=active]:bg-transparent",
        isDark
          ? cn("text-slate-400 hover:text-white", "data-[state=active]:text-white")
          : cn("text-slate-500 hover:text-[#1e3a5f]", "data-[state=active]:text-[#1e3a5f]")
      )}
    >
      <div className="relative">
        <Icon className="h-4 w-4 shrink-0" />
        {hasPendency && (
          <span className="absolute -top-1.5 -right-1.5 flex h-2.5 w-2.5">
            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-red-400 opacity-75"></span>
            <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-red-500"></span>
          </span>
        )}
      </div>
      <span className="max-w-[7.5rem] truncate text-xs font-medium">{label}</span>
      {isActive && (
        <span className={cn(
          "absolute bottom-0 left-1/2 -translate-x-1/2 h-0.5 w-3/4 rounded-full",
          isDark ? "bg-[#5b9bd5]" : "bg-[#1e3a5f]"
        )} />
      )}
    </TabsTrigger>
  );
};

const ClienteGestaoArmazem = () => {
  const { selectedCompany, companies, setSelectedCompany, memberModules } = useClient();
  const { theme, isDark } = useClientThemeClasses();
  const { t } = useLanguage();
  const [activeTab, setActiveTab] = useState(() => {
    // Restaurar aba do sessionStorage se existir
    const savedTab = sessionStorage.getItem("armazem_active_tab");
    return savedTab || "overview";
  });
  const [expedicaoTab, setExpedicaoTab] = useState(() => {
    const savedExpTab = sessionStorage.getItem("armazem_expedicao_tab");
    return savedExpTab || "retiradas";
  });
  const companyId = selectedCompany?.id;

  useEffect(() => {
    if (!selectedCompany && companies.length === 1) {
      setSelectedCompany(companies[0]);
    }
  }, [selectedCompany, companies, setSelectedCompany]);

  // Persistir abas quando mudarem
  useEffect(() => {
    sessionStorage.setItem("armazem_active_tab", activeTab);
  }, [activeTab]);

  useEffect(() => {
    sessionStorage.setItem("armazem_expedicao_tab", expedicaoTab);
  }, [expedicaoTab]);

  // Fluxo "Pedido → Separar → Expedir": troca de aba ao receber a solicitação
  useEffect(() => {
    const goSeparar = () => {
      setActiveTab("expedicao");
      setExpedicaoTab("separar");
    };
    const goExpedir = () => {
      setActiveTab("expedicao");
      setExpedicaoTab("notas");
    };
    window.addEventListener(WAREHOUSE_SEPARATION_EVENT, goSeparar);
    window.addEventListener(WAREHOUSE_EXPEDITION_EVENT, goExpedir);
    return () => {
      window.removeEventListener(WAREHOUSE_SEPARATION_EVENT, goSeparar);
      window.removeEventListener(WAREHOUSE_EXPEDITION_EVENT, goExpedir);
    };
  }, []);


  // Fetch branches with estoque/compras modules enabled
  const { branches: estoqueBranches } = useBranchModules(["produtos", "movimentacoes"]);

  const hasWarehouseSubmodule = (subKey: string): boolean => {
    if (memberModules === null) return true;
    
    const hasWarehouseModule = memberModules.includes("gestao_armazem");
    if (!hasWarehouseModule) return false;

    // Se tiver o módulo pai, permite tudo por padrão, a menos que existam sub-permissões específicas
    const hasWarehouseSubKeys = memberModules.some((m) => m.startsWith("armazem_"));

    if (hasWarehouseModule && !hasWarehouseSubKeys) {
      return true;
    }

    if (subKey === "armazem_overview") {
      return hasWarehouseModule || hasWarehouseSubKeys || memberModules.includes(subKey);
    }

    // Se tiver a chave específica ou se o módulo pai estiver habilitado sem restrições
    return memberModules.includes(subKey) || (hasWarehouseModule && !hasWarehouseSubKeys);
  };

  const hasLegacyExpeditionAccess =
    memberModules !== null &&
    (memberModules.includes("logistica") || memberModules.includes("pdv_entregas"));

  const hasExpeditionWorkflowAccess = (): boolean =>
    hasWarehouseSubmodule("armazem_expedicao") ||
    hasWarehouseSubmodule("armazem_overview") ||
    hasWarehouseSubmodule("armazem_pendentes") ||
    hasWarehouseSubmodule("armazem_transito") ||
    hasWarehouseSubmodule("armazem_entregues") ||
    hasLegacyExpeditionAccess;

  const availableTabs = useMemo(
    () => [
      { id: "overview", key: "armazem_overview", allowed: hasWarehouseSubmodule("armazem_overview") },
      { id: "estoque", key: "armazem_estoque", allowed: hasWarehouseSubmodule("armazem_estoque") },
      { id: "materias-primas", key: "armazem_estoque", allowed: hasWarehouseSubmodule("armazem_estoque") },
      { id: "compras", key: "armazem_compras", allowed: hasWarehouseSubmodule("armazem_compras") },
      { id: "armazens", key: "armazem_armazens", allowed: hasWarehouseSubmodule("armazem_armazens") },
      { id: "recebimento", key: "armazem_compras", allowed: hasWarehouseSubmodule("armazem_compras") || hasWarehouseSubmodule("armazem_armazens") },
      { id: "expedicao", key: "armazem_expedicao", allowed: hasExpeditionWorkflowAccess() },
      { id: "pending", key: "armazem_pendentes", allowed: hasWarehouseSubmodule("armazem_pendentes") },
      { id: "transit", key: "armazem_transito", allowed: hasWarehouseSubmodule("armazem_transito") },
      { id: "delivered", key: "armazem_entregues", allowed: hasWarehouseSubmodule("armazem_entregues") },
      
    ],
    [memberModules, hasLegacyExpeditionAccess]
  );

  const firstAvailableTab = availableTabs.find((tab) => tab.allowed)?.id || "overview";

  const allValidTabIds = useMemo(() => {
    const ids = new Set(availableTabs.filter((t) => t.allowed).map((t) => t.id));
    estoqueBranches.forEach((b) => ids.add(`estoque-${b.branchId}`));
    return ids;
  }, [availableTabs, estoqueBranches]);

  const safeActiveTab = allValidTabIds.has(activeTab) ? activeTab : firstAvailableTab;

  const canViewOverview = hasWarehouseSubmodule("armazem_overview");
  const canViewEstoque = hasWarehouseSubmodule("armazem_estoque");
  const canViewCompras = hasWarehouseSubmodule("armazem_compras");
  const canViewArmazens = hasWarehouseSubmodule("armazem_armazens");
  const canViewRecebimento = canViewCompras || canViewArmazens;
  const canViewExpedicao = hasExpeditionWorkflowAccess();
  const canViewPending = hasWarehouseSubmodule("armazem_pendentes");
  const canViewTransit = hasWarehouseSubmodule("armazem_transito");
  const canViewDelivered = hasWarehouseSubmodule("armazem_entregues");
  const canViewDamages = hasWarehouseSubmodule("armazem_avarias");

  // Fetch deliveries
  const { data: deliveries = [] } = useQuery({
    queryKey: ["warehouse-deliveries", companyId],
    queryFn: async () => {
      if (!companyId) return [];
      const { data, error } = await supabase
        .from("pdv_deliveries")
        .select(`*, sales(id, sale_number, total, notes, tipo_venda, payment_method, parcelas, customer_name, pdv_customers(id, nome, telefone, email, cpf_cnpj, endereco_cidade, endereco_uf))`)
        .eq("company_id", companyId)
        .order("created_at", { ascending: false });
      if (error) throw error;
      return data || [];
    },
    enabled: !!companyId && (canViewOverview || canViewPending || canViewTransit || canViewDelivered),
  });

  const saleIds = [...new Set(deliveries.map((d: any) => d.sale_id).filter(Boolean))];
  const { data: allSaleItems = [] } = useQuery({
    queryKey: ["warehouse-sale-items", saleIds],
    queryFn: async () => {
      if (saleIds.length === 0) return [];
      const { data, error } = await supabase
        .from("sale_items")
        .select("id, sale_id, product_id, product_name, quantity, unit_price, total")
        .in("sale_id", saleIds);
      if (error) throw error;
      return data || [];
    },
    enabled: saleIds.length > 0 && (canViewOverview || canViewPending || canViewTransit || canViewDelivered),
  });

  const productIds = [...new Set(allSaleItems.map((i: any) => i.product_id).filter(Boolean))];
  const { data: productsMap = {} } = useQuery({
    queryKey: ["warehouse-products-map", productIds],
    queryFn: async () => {
      if (productIds.length === 0) return {};
      const { data: products } = await supabase.from("products").select("id, name, sku, image_url, price, stock_quantity").in("id", productIds);
      const { data: images } = await supabase.from("product_images").select("product_id, image_url").in("product_id", productIds);
      const map: Record<string, any> = {};
      (products || []).forEach((p: any) => {
        const productImages = (images || []).filter((i: any) => i.product_id === p.id);
        map[p.id] = { ...p, thumbnail: productImages[0]?.image_url || p.image_url || null };
      });
      return map;
    },
    enabled: productIds.length > 0 && (canViewOverview || canViewPending || canViewTransit || canViewDelivered),
  });

  // Fetch all products for overview stats (matrix)
  const { data: allProducts = [] } = useQuery({
    queryKey: ["warehouse-products-stats", companyId],
    queryFn: async () => {
      if (!companyId) return [];
      const { data, error } = await supabase
        .from("products")
        .select("id, name, stock_quantity, image_url, sku, category_id, zona, corredor, prateleira, nivel_prateleira, bloco_prateleira, lado")
        .eq("company_id", companyId);
      if (error) throw error;
      return data || [];
    },
    enabled: !!companyId && (canViewOverview || canViewEstoque),
  });

  // Fetch product kits for unit/kit identification
  const { data: kits = [] } = useQuery({
    queryKey: ["warehouse-kits", companyId],
    queryFn: async () => {
      if (!companyId) return [];
      const { data, error } = await supabase
        .from("product_kits")
        .select("id, sku, active")
        .eq("company_id", companyId)
        .eq("active", true);
      if (error) throw error;
      return data || [];
    },
    enabled: !!companyId && canViewOverview,
  });

  // Fetch all serial numbers for units/kits count
  const { data: serialNumbers = [] } = useQuery({
    queryKey: ["warehouse-serials", companyId],
    queryFn: async () => {
      if (!companyId) return [];
      const { data, error } = await (supabase
        .from("standalone_serials" as any)
        .select("id, product_id, product_name, status, company_id")
        .eq("company_id", companyId) as any);
      if (error) throw error;
      return (data || []) as any[];
    },
    enabled: !!companyId && canViewOverview,
  });

  const serialStats = useMemo(() => {
    const kitIds = new Set(kits.map(k => k.id).filter(Boolean));
    const kitSkus = new Set(kits.map(k => String(k.sku).trim().toUpperCase()).filter(Boolean));

    let kitCount = 0;
    let unitCount = 0;

    serialNumbers.forEach(sn => {
      let isKit = false;
      if (sn.product_id && kitIds.has(sn.product_id)) {
        isKit = true;
      } else if (sn.product_name) {
        const nameUpper = sn.product_name.trim().toUpperCase();
        if (kitSkus.has(nameUpper)) {
          isKit = true;
        }
      }

      if (isKit) kitCount++;
      else unitCount++;
    });

    return { kitCount, unitCount, total: serialNumbers.length };
  }, [serialNumbers, kits]);


  // Fetch branch products for overview
  const branchIds = estoqueBranches.map((b) => b.branchId);
  const { data: branchProducts = [] } = useQuery({
    queryKey: ["warehouse-branch-products-stats", branchIds],
    queryFn: async () => {
      if (branchIds.length === 0) return [];
      const { data, error } = await supabase.from("products").select("id, name, stock_quantity, image_url, sku, category_id, company_id, zona, corredor, prateleira, nivel_prateleira, bloco_prateleira, lado").in("company_id", branchIds);
      if (error) throw error;
      return data || [];
    },
    enabled: branchIds.length > 0 && canViewOverview,
  });

  // Fetch branch deliveries for overview
  const { data: branchDeliveries = [] } = useQuery({
    queryKey: ["warehouse-branch-deliveries", branchIds],
    queryFn: async () => {
      if (branchIds.length === 0) return [];
      const { data, error } = await supabase.from("pdv_deliveries").select("id, status, company_id").in("company_id", branchIds);
      if (error) throw error;
      return data || [];
    },
    enabled: branchIds.length > 0 && canViewOverview,
  });

  // Fetch branch damages for overview
  const { data: branchDamages = [] } = useQuery({
    queryKey: ["warehouse-branch-damages", branchIds],
    queryFn: async () => {
      if (branchIds.length === 0) return [];
      const { data, error } = await supabase.from("product_damages").select("id, status, company_id").in("company_id", branchIds);
      if (error) throw error;
      return data || [];
    },
    enabled: branchIds.length > 0 && canViewOverview,
  });

  // Fetch damages
  const { data: damages = [] } = useQuery({
    queryKey: ["warehouse-damages", companyId],
    queryFn: async () => {
      if (!companyId) return [];
      const { data, error } = await supabase.from("product_damages").select("*, products(name, sku, image_url)").eq("company_id", companyId).order("created_at", { ascending: false });
      if (error) throw error;
      return data || [];
    },
    enabled: !!companyId && (canViewOverview || canViewDamages),
  });

  const { data: storeOrders = [] } = useQuery({
    queryKey: ["warehouse-store-orders", companyId],
    queryFn: async () => {
      if (!companyId) return [];
      const { data, error } = await supabase
        .from("store_orders")
        .select("id, order_number, product_id, produto_nome, preco_total, created_at, customer_id, comprovante_url, forma_entrega, nota_fiscal_url, nota_fiscal_numero, forma_pagamento, parcelas, status")
        .eq("company_id", companyId);
      if (error) throw error;
      return data || [];
    },
    enabled: !!companyId && (canViewOverview || canViewPending || canViewTransit || canViewDelivered),
  });

  // Pedidos aguardando separação física (bolinha vermelha na aba "Pedidos")
  const { data: pendingSeparationOrders = 0 } = useQuery({
    queryKey: ["warehouse-orders-pending-separation", companyId],
    queryFn: async () => {
      if (!companyId) return 0;
      const { count, error } = await supabase
        .from("warehouse_orders")
        .select("id", { count: "exact", head: true })
        .eq("company_id", companyId)
        .in("status", ["pendente", "separando"]);
      if (error) throw error;
      return count || 0;
    },
    enabled: !!companyId && canViewExpedicao,
  });


  const saleItemsMap = useMemo(() => {
    const map: Record<string, any[]> = {};
    allSaleItems.forEach((item: any) => {
      if (!map[item.sale_id]) map[item.sale_id] = [];
      map[item.sale_id].push(item);
    });
    return map;
  }, [allSaleItems]);

  const pendingDeliveries = useMemo(() => deliveries.filter((d: any) => d.status === "pendente"), [deliveries]);
  const inTransitDeliveries = useMemo(() => deliveries.filter((d: any) => d.status === "em_transito" || d.status === "a_caminho"), [deliveries]);
  const deliveredDeliveries = useMemo(() => deliveries.filter((d: any) => d.status === "entregue"), [deliveries]);

  const productsWithoutImage = useMemo(() => allProducts.filter((p: any) => !p.image_url), [allProducts]);
  const lowStockProducts = useMemo(() => allProducts.filter((p: any) => (p.stock_quantity || 0) <= 5 && (p.stock_quantity || 0) > 0), [allProducts]);
  const outOfStockProducts = useMemo(() => allProducts.filter((p: any) => (p.stock_quantity || 0) === 0), [allProducts]);
  const productsWithLocationCount = useMemo(() => {
    return allProducts.filter((p: any) => {
      const hasLocation = Boolean(p.zona || p.corredor || p.prateleira || p.nivel_prateleira || p.bloco_prateleira || p.lado);
      const hasStock = (p.stock_quantity || 0) !== 0;
      return hasLocation && hasStock;
    }).length;
  }, [allProducts]);
  const openDamages = useMemo(() => damages.filter((d: any) => d.status !== "resolvido"), [damages]);

  // Branch stats for overview
  const branchStats = useMemo(() => {
    const kitIds = new Set(kits.map(k => k.id).filter(Boolean));
    const kitSkus = new Set(kits.map(k => String(k.sku).trim().toUpperCase()).filter(Boolean));

    return estoqueBranches.map((branch) => {
      const bProducts = branchProducts.filter((p: any) => p.company_id === branch.branchId);
      const bDeliveries = branchDeliveries.filter((d: any) => d.company_id === branch.branchId);
      const bDamages = branchDamages.filter((d: any) => d.company_id === branch.branchId);
      const bSerials = serialNumbers.filter((sn: any) => {
        // Here we assume serial numbers might not have branch_id, or they might.
        // If the table 'standalone_serials' doesn't have company_id per SN, it's harder.
        // But usually, they are linked to a warehouse, and warehouse is linked to a branch.
        // For now, let's filter if they have company_id (standard pattern).
        return sn.company_id === branch.branchId;
      });

      let kitCount = 0;
      let unitCount = 0;
      bSerials.forEach(sn => {
        let isKit = false;
        if (sn.product_id && kitIds.has(sn.product_id)) isKit = true;
        else if (sn.product_name && kitSkus.has(sn.product_name.trim().toUpperCase())) isKit = true;
        
        if (isKit) kitCount++;
        else unitCount++;
      });

      return {
        branchName: branch.branchName,
        branchId: branch.branchId,
        pendingCount: bDeliveries.filter((d: any) => d.status === "pendente").length,
        inTransitCount: bDeliveries.filter((d: any) => d.status === "em_transito" || d.status === "a_caminho").length,
        deliveredCount: bDeliveries.filter((d: any) => d.status === "entregue").length,
        openDamagesCount: bDamages.filter((d: any) => d.status !== "resolvido").length,
        outOfStockProducts: bProducts.filter((p: any) => (p.stock_quantity || 0) === 0),
        lowStockProducts: bProducts.filter((p: any) => (p.stock_quantity || 0) <= 5 && (p.stock_quantity || 0) > 0),
        productsWithoutImage: bProducts.filter((p: any) => !p.image_url),
        productsWithLocationCount: bProducts.filter((p: any) => {
          const hasLocation = Boolean(p.zona || p.corredor || p.prateleira || p.nivel_prateleira || p.bloco_prateleira || p.lado);
          const hasStock = (p.stock_quantity || 0) !== 0;
          return hasLocation && hasStock;
        }).length,
        serialStats: { kitCount, unitCount, total: bSerials.length }
      };
    });
  }, [estoqueBranches, branchProducts, branchDeliveries, branchDamages, serialNumbers, kits]);

  return (
    <div className="space-y-3">
      {companies.length > 1 && (
        <div className="flex justify-end">
          <Select
            value={selectedCompany?.id || ""}
            onValueChange={(companyId) => {
              const company = companies.find((item) => item.id === companyId) || null;
              setSelectedCompany(company);
            }}
          >
            <SelectTrigger className="w-full sm:w-80">
              <SelectValue placeholder="Selecione uma empresa" />
            </SelectTrigger>
            <SelectContent>
              {companies.map((company) => (
                <SelectItem key={company.id} value={company.id}>
                  {company.razao_social || company.nome_fantasia || company.cnpj || "Empresa"}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      )}
      {!selectedCompany && companies.length !== 0 && (
        <div className="rounded-lg border bg-card p-6 text-center text-muted-foreground">
          Selecione uma empresa para acessar a gestão de armazém.
        </div>
      )}
      <Tabs value={safeActiveTab} onValueChange={setActiveTab}>
        <div className="p-1.5">
          <ReorderableTabsList groupKey="armazem" className={cn("w-full max-w-full flex-wrap justify-start gap-1 bg-transparent h-auto p-0")}>
            {canViewOverview && (
              <TabIconTrigger 
                value="overview" 
                icon={BarChart3} 
                label="Visão Geral" 
                activeTab={safeActiveTab} 
                isDark={isDark} 
                hasPendency={storeOrders.some((o: any) => o.forma_entrega === "retirada" && !o.retirada_ordem_criada && o.status !== "cancelado")}
              />
            )}
            {canViewEstoque && (
              <TabIconTrigger 
                value="estoque" 
                icon={Package} 
                label={t.stock} 
                activeTab={safeActiveTab} 
                isDark={isDark} 
                hasPendency={outOfStockProducts.length > 0}
              />
            )}
            {canViewEstoque && (
              <TabIconTrigger value="materias-primas" icon={Boxes} label="Matérias-Primas" activeTab={safeActiveTab} isDark={isDark} />
            )}

            {canViewCompras && (
              <TabIconTrigger value="compras" icon={TrendingDown} label={t.purchases} activeTab={safeActiveTab} isDark={isDark} />
            )}
            {canViewArmazens && (
              <TabIconTrigger value="armazens" icon={Boxes} label={t.warehouses} activeTab={safeActiveTab} isDark={isDark} />
            )}
            {canViewRecebimento && (
              <TabIconTrigger value="recebimento" icon={PackageCheck} label="Recebimento" activeTab={safeActiveTab} isDark={isDark} />
            )}
            {canViewExpedicao && (
              <TabIconTrigger 
                value="expedicao" 
                icon={PackageOpen} 
                label="Expedição" 
                activeTab={safeActiveTab} 
                isDark={isDark} 
                hasPendency={pendingDeliveries.length > 0}
              />
            )}
            {/* Aba Pendentes removida - conteúdo agora dentro de Expedição > Pedidos */}
            {/* Aba Em Trânsito removida - conteúdo agora dentro de Expedição */}
            {canViewDelivered && (
              <TabIconTrigger value="delivered" icon={PackageCheck} label="Entregues" activeTab={safeActiveTab} isDark={isDark} />
            )}
            {/* Aba Avarias removida — cada estoque possui sua própria subaba de Avarias */}
            {estoqueBranches.map((branch) => (
              <TabIconTrigger key={`estoque-${branch.branchId}`} value={`estoque-${branch.branchId}`} icon={GitBranch} label={`${t.stock} (${branch.branchName})`} activeTab={safeActiveTab} isDark={isDark} />
            ))}
          </ReorderableTabsList>
        </div>
        <div className="border-b" style={{ borderColor: "hsl(var(--border))" }} />


        {canViewOverview && (
          <TabsContent value="overview" className="mt-3">
            <OverviewSubTabs
              isDark={isDark}
              theme={theme}
              branchStats={branchStats}
              pendingDeliveries={pendingDeliveries}
              inTransitDeliveries={inTransitDeliveries}
              deliveredDeliveries={deliveredDeliveries}
              openDamages={openDamages}
              outOfStockProducts={outOfStockProducts}
              lowStockProducts={lowStockProducts}
              productsWithoutImage={productsWithoutImage}
              productsWithLocationCount={productsWithLocationCount}
              serialStats={serialStats}
            />
          </TabsContent>
        )}

        {canViewEstoque && <TabsContent value="estoque" className="mt-3"><PDVEstoque /></TabsContent>}
        {canViewEstoque && <TabsContent value="materias-primas" className="mt-3"><RawMaterialsTab /></TabsContent>}
        {canViewCompras && <TabsContent value="compras" className="mt-3"><PDVCompras /></TabsContent>}
        {canViewArmazens && <TabsContent value="armazens" className="mt-3"><PDVArmazens /></TabsContent>}
        {canViewRecebimento && <TabsContent value="recebimento" className="mt-3"><RecebimentoTab /></TabsContent>}
        {canViewExpedicao && (
          <TabsContent value="expedicao" className="mt-3">
            <Tabs value={expedicaoTab} onValueChange={setExpedicaoTab} className="space-y-3">
              <div className="p-1.5">
                <ReorderableTabsList groupKey="armazem_expedicao" className={cn("w-full max-w-full flex-wrap justify-start gap-1 bg-transparent h-auto p-0")}>
                  <TabIconTrigger value="retiradas" icon={PackageCheck} label="Retiradas" activeTab={expedicaoTab} isDark={isDark} />
                  <TabIconTrigger value="separar" icon={Package} label="Separar Mercadoria" activeTab={expedicaoTab} isDark={isDark} />
                  <TabIconTrigger
                    value="pedidos"
                    icon={PackageOpen}
                    label="Pedidos"
                    activeTab={expedicaoTab}
                    isDark={isDark}
                    hasPendency={pendingSeparationOrders > 0 || pendingDeliveries.length > 0}
                  />

                  <TabIconTrigger value="notas" icon={Truck} label="Expedição de NF" activeTab={expedicaoTab} isDark={isDark} />
                  <TabIconTrigger value="config" icon={Settings} label="Configurações" activeTab={expedicaoTab} isDark={isDark} />
                </ReorderableTabsList>
              </div>
              <div className="border-b" style={{ borderColor: "hsl(var(--border))" }} />

              <TabsContent value="retiradas" className="mt-2">
                <PickupAuthorizationTab />
              </TabsContent>

              <TabsContent value="separar" className="mt-2">
                <SeparacaoMercadoriaTab />
              </TabsContent>

              <TabsContent value="pedidos" className="mt-2">
                <ExpeditionFlowTab
                  pendingSlot={(search: string) => (
                    <WarehouseDeliveryList
                      deliveries={pendingDeliveries}
                      saleItemsMap={saleItemsMap}
                      productsMap={productsMap}
                      storeOrders={storeOrders}
                      emptyIcon={<Clock className="h-10 w-10 mx-auto mb-2 opacity-40" />}
                      emptyText=""
                      hideSearch
                      hideEmptyState
                      externalSearch={search}
                    />
                  )}
                />
              </TabsContent>


              <TabsContent value="notas" className="mt-2">
                <WarehouseExpeditionTab />
              </TabsContent>

              <TabsContent value="config" className="mt-2">
                <ExpeditionSettingsTab />
              </TabsContent>
            </Tabs>
          </TabsContent>
        )}


        {/* TabsContent "pending" removido - exibido dentro de Expedição via pendingSlot */}

        {/* TabsContent "transit" removido - redundante com Expedição */}

        <TabsContent value="delivered" className="space-y-6 mt-3">
          <WarehouseDeliveryList deliveries={deliveredDeliveries} saleItemsMap={saleItemsMap} productsMap={productsMap} storeOrders={storeOrders} emptyIcon={<PackageCheck className="h-10 w-10 mx-auto mb-2 opacity-40" />} emptyText="Nenhuma entrega concluída" />
        </TabsContent>

        {/* TabsContent "damages" removido — cada estoque tem sua aba de avarias */}

        {estoqueBranches.map((branch) => (
          <TabsContent key={`estoque-${branch.branchId}`} value={`estoque-${branch.branchId}`} className="mt-3">
            <BranchCompanyProvider branchId={branch.branchId} branchName={branch.branchName}>
              <PDVEstoque />
            </BranchCompanyProvider>
          </TabsContent>
        ))}

      </Tabs>
    </div>
  );
};

export default ClienteGestaoArmazem;
