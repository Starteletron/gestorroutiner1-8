import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { format } from "date-fns";
import { ptBR } from "date-fns/locale";
import { ArrowLeft, Car, Droplets, LayoutGrid, List, Package, Search, Store, X } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useClient } from "@/contexts/ClientContext";
import { useClientThemeClasses } from "@/hooks/useClientThemeClasses";
import { usePersistentFilter } from "@/hooks/usePersistentFilter";
import { useBranchModules } from "@/hooks/useBranchModules";
import { useModuleWriteAccess } from "@/hooks/useModuleWriteAccess";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { OrderDetailView } from "@/pages/cliente/pdv/PDVPedidosSite";
import PedidosKanbanBoard from "./PedidosKanbanBoard";
import {
  buildLavajatoGroups,
  buildSaleGroups,
  deliveryLabel,
  formatBRL,
  getColumnConfig,
  groupItemCount,
  groupMatchesSearch,
  groupOrders,
  groupPrimaryProduct,
  mergeGroups,
  paymentLabel,
  type KanbanOrderGroup,
  type KanbanStatus,
} from "./pedidos-kanban-utils";

type ViewMode = "kanban" | "lista";

const LAVAJATO_ACTIVE_STATUSES = ["aguardando", "em_lavagem", "pausada", "aguardando_retirada"];

const LAVAJATO_STATUS_BY_KANBAN: Record<KanbanStatus, string> = {
  pendente: "aguardando",
  confirmado: "aguardando",
  nf_emitida: "aguardando",
  em_preparacao: "em_lavagem",
  enviado: "aguardando_retirada",
  entregue: "finalizada",
  cancelado: "cancelada",
};

const originMeta = (group: KanbanOrderGroup) => {
  if (group.origem === "lavajato" || group.tipo_venda === "lava-jato") {
    return { label: "Lava-Jato", icon: Droplets, color: "#0ea5e9" };
  }
  if (group.origem === "sale") return { label: "PDV", icon: Store, color: "#8b5cf6" };
  return { label: "Site", icon: Package, color: "#10b981" };
};

const LavajatoOrderDetail = ({
  group,
  onBack,
  isDark,
  theme,
}: {
  group: KanbanOrderGroup;
  onBack: () => void;
  isDark: boolean;
  theme: any;
}) => {
  const cfg = getColumnConfig(group.status);
  return (
    <div className="space-y-4">
      <div className="flex items-center gap-3">
        <Button type="button" size="sm" variant="outline" onClick={onBack} className="h-8 gap-1.5 text-xs">
          <ArrowLeft className="h-3.5 w-3.5" /> Voltar
        </Button>
        <span className={cn("font-mono text-sm font-semibold", theme.textPrimary)}>
          #{group.order_number || "—"}
        </span>
        <span
          className="text-[10px] font-semibold px-2 py-0.5 rounded-full"
          style={{ backgroundColor: `${cfg.color}22`, color: cfg.color }}
        >
          {cfg.label}
        </span>
      </div>

      <div
        className={cn(
          "rounded-xl border p-4 space-y-3",
          isDark ? "bg-white/[0.02] border-white/10" : "bg-white border-slate-200",
        )}
      >
        <div className="flex flex-wrap items-center gap-2">
          <span className={cn("text-sm font-bold", theme.textPrimary)}>
            {group.customer?.nome || "Cliente não informado"}
          </span>
          {group.customer?.telefone && (
            <span className={cn("text-xs", theme.textSecondary)}>{group.customer.telefone}</span>
          )}
          {group.placa && (
            <span
              className={cn(
                "inline-flex items-center gap-1 rounded border px-1.5 py-0.5 font-mono text-[11px] font-bold tracking-wider",
                isDark ? "border-sky-400/30 bg-sky-400/10 text-sky-300" : "border-sky-300 bg-sky-50 text-sky-700",
              )}
            >
              <Car className="h-3 w-3" /> {group.placa}
            </span>
          )}
        </div>

        <div className={cn("rounded-lg border divide-y", isDark ? "border-white/10 divide-white/10" : "border-slate-200 divide-slate-200")}>
          {group.items.map((item: any) => (
            <div key={item.id} className="flex items-center justify-between gap-3 px-3 py-2 text-xs">
              <span className={theme.textPrimary}>
                {Number(item.quantidade || 1)}x {item.produto_nome || "Serviço"}
              </span>
              <span className={cn("font-semibold", theme.textPrimary)}>{formatBRL(item.preco_total)}</span>
            </div>
          ))}
        </div>

        <div className="flex items-center justify-between gap-3 flex-wrap">
          <span className={cn("text-xs", theme.textSecondary)}>
            {format(new Date(group.date), "dd/MM/yyyy HH:mm", { locale: ptBR })} ·{" "}
            {paymentLabel(group.forma_pagamento)}
          </span>
          <span className={cn("text-base font-bold", theme.textPrimary)}>{formatBRL(group.totalPrice)}</span>
        </div>

        {group.observacao && (
          <p className={cn("text-xs", theme.textSecondary)}>Observações: {group.observacao}</p>
        )}
      </div>
    </div>
  );
};

const PedidosKanbanPage = () => {
  const { selectedCompany } = useClient();
  const { theme, isDark } = useClientThemeClasses();
  const { canWrite } = useModuleWriteAccess();
  const queryClient = useQueryClient();
  const companyId = selectedCompany?.id;

  const { branches } = useBranchModules(["pdv", "vendas"]);
  const scopedCompanyIds = useMemo(() => {
    const ids = new Set<string>();
    if (companyId) ids.add(companyId);
    branches.forEach((b: any) => b?.branchId && ids.add(b.branchId));
    return Array.from(ids);
  }, [companyId, branches]);

  const [search, setSearch] = usePersistentFilter<string>("PDVPedidosSite:search", "");
  const [viewMode, setViewMode] = usePersistentFilter<ViewMode>("PDVPedidosSite:viewMode", "kanban");
  const [selectedGroup, setSelectedGroup] = useState<KanbanOrderGroup | null>(null);

  const canEditOrders = canWrite("gestao_pedidos") || canWrite("financeiro") || canWrite("pdv");

  const { data: source = { storeOrders: [], sales: [], lavajatoActive: [], lavajatoBySaleId: {} }, isLoading } = useQuery({
    queryKey: ["store-orders", scopedCompanyIds.join(",")],
    queryFn: async () => {
      if (scopedCompanyIds.length === 0) {
        return { storeOrders: [], sales: [], lavajatoActive: [], lavajatoBySaleId: {} };
      }

      const [storeOrdersRes, salesRes, lavajatoActiveRes] = await Promise.all([
        supabase
          .from("store_orders")
          .select(
            "id, order_number, produto_nome, quantidade, preco_unitario, preco_total, product_id, created_at, customer_id, forma_entrega, forma_pagamento, status, company_id, comprovante_url, nota_fiscal_url, nota_fiscal_numero, observacao, pdv_customers(nome, telefone, email, cpf_cnpj)",
          )
          .in("company_id", scopedCompanyIds)
          .order("created_at", { ascending: false }),

        supabase
          .from("sales")
          .select(
            `id, company_id, sale_number, customer_id, customer_name, customer_document,
             total, payment_method, parcelas, status, payment_status, notes, created_at, quote_id,
             tipo_venda, is_service_sale, fiscal_scenario_id,
             spedy_invoice_status, spedy_invoice_number, spedy_invoice_pdf_url,
             nota_fiscal_url, nota_fiscal_numero,
             sale_items(id, product_id, service_catalog_id, product_name, quantity, unit_price, discount, total, source_company_id),
             pdv_customers:customer_id(nome, telefone, email, cpf_cnpj)`,
          )
          .in("company_id", scopedCompanyIds)
          .order("created_at", { ascending: false })
          .limit(200),

        supabase
          .from("lavajato_orders")
          .select(
            "id, company_id, numero, status, total, placa, cliente_nome, customer_id, forma_pagamento, forma_pagamento_prevista, pago, pagamento_status, observacoes, comprovante_url, entrada_at, created_at, sale_id, lavajato_order_items(id, tipo, nome, quantidade, preco_unitario, total)",
          )
          .in("company_id", scopedCompanyIds)
          .in("status", LAVAJATO_ACTIVE_STATUSES)
          .order("created_at", { ascending: false }),
      ]);

      if (storeOrdersRes.error) throw storeOrdersRes.error;
      if (salesRes.error) throw salesRes.error;
      if (lavajatoActiveRes.error) throw lavajatoActiveRes.error;

      const sales = (salesRes.data || []) as any[];
      const saleIds = sales.map((s) => s.id).filter(Boolean);

      let lavajatoBySaleId: Record<string, any> = {};
      if (saleIds.length > 0) {
        const { data: linked } = await supabase
          .from("lavajato_orders")
          .select("id, sale_id, numero, placa, status, cliente_nome, forma_pagamento, pago, comprovante_url")
          .in("sale_id", saleIds);
        (linked || []).forEach((row: any) => {
          if (row.sale_id) lavajatoBySaleId[row.sale_id] = row;
        });
      }

      return {
        storeOrders: (storeOrdersRes.data || []) as any[],
        sales,
        lavajatoActive: (lavajatoActiveRes.data || []) as any[],
        lavajatoBySaleId,
      };
    },
    enabled: scopedCompanyIds.length > 0,
  });

  const { data: productsMap = {} } = useQuery({
    queryKey: ["store-orders-products", source.storeOrders.length, source.sales.length],
    queryFn: async () => {
      const productIds = Array.from(
        new Set([
          ...source.storeOrders.map((o: any) => o.product_id),
          ...source.sales.flatMap((s: any) => (s.sale_items || []).map((it: any) => it.product_id)),
        ].filter(Boolean)),
      ) as string[];
      if (productIds.length === 0) return {};
      const { data: products } = await supabase
        .from("products")
        .select("id, name, sku, image_url, price")
        .in("id", productIds);
      const { data: images } = await supabase
        .from("product_images")
        .select("product_id, image_url")
        .in("product_id", productIds);
      const map: Record<string, any> = {};
      (products || []).forEach((p: any) => {
        const productImages = (images || []).filter((i: any) => i.product_id === p.id);
        map[p.id] = {
          ...p,
          thumbnail: productImages[0]?.image_url || p.image_url || null,
          all_images: productImages.map((i: any) => i.image_url),
        };
      });
      return map;
    },
    enabled: source.storeOrders.length > 0 || source.sales.length > 0,
  });

  const groups = useMemo(() => {
    const storeGroups = groupOrders(source.storeOrders);
    const saleGroups = buildSaleGroups(source.sales, source.lavajatoBySaleId);
    const linkedSaleIds = new Set(source.sales.map((s: any) => s.id));
    const standaloneLavajato = source.lavajatoActive.filter(
      (o: any) => !o.sale_id || !linkedSaleIds.has(o.sale_id),
    );
    const lavajatoGroups = buildLavajatoGroups(standaloneLavajato);
    return mergeGroups(storeGroups, saleGroups, lavajatoGroups);
  }, [source]);

  const filteredGroups = useMemo(
    () => groups.filter((group) => groupMatchesSearch(group, search)),
    [groups, search],
  );

  const statusMutation = useMutation({
    mutationFn: async ({ group, status }: { group: KanbanOrderGroup; status: KanbanStatus }) => {
      if (group.origem === "store_order") {
        const ids = group.items.map((item: any) => item.id).filter(Boolean);
        if (ids.length === 0) throw new Error("Pedido sem itens para atualizar.");
        const { error } = await supabase
          .from("store_orders")
          .update({ status, updated_at: new Date().toISOString() } as any)
          .in("id", ids);
        if (error) throw error;
        return status;
      }

      if (group.origem === "sale" && group.sale_id) {
        const patch: Record<string, any> = { pipeline_stage: status };
        if (status === "cancelado") patch.status = "cancelada";
        else if (status === "entregue") patch.status = "concluida";
        else if (status === "pendente") patch.payment_status = "pendente";
        const { error } = await supabase.from("sales").update(patch as any).eq("id", group.sale_id);
        if (error) throw error;
        if (group.lavajato_order_id) {
          const { error: lavError } = await supabase
            .from("lavajato_orders")
            .update({ status: LAVAJATO_STATUS_BY_KANBAN[status], updated_at: new Date().toISOString() } as any)
            .eq("id", group.lavajato_order_id);
          if (lavError) throw lavError;
        }
        return status;
      }

      if (group.origem === "lavajato" && group.lavajato_order_id) {
        const { error } = await supabase
          .from("lavajato_orders")
          .update({ status: LAVAJATO_STATUS_BY_KANBAN[status], updated_at: new Date().toISOString() } as any)
          .eq("id", group.lavajato_order_id);
        if (error) throw error;
        return status;
      }

      throw new Error("Registro sem identificador para atualizar.");
    },
    onSuccess: (status) => {
      void queryClient.invalidateQueries({ queryKey: ["store-orders"] });
      void queryClient.invalidateQueries({ queryKey: ["store-orders-products"] });
      void queryClient.invalidateQueries({ queryKey: ["lavajato-orders"] });
      void queryClient.invalidateQueries({ queryKey: ["financeiro-pdv-sales"] });
      const cfg = getColumnConfig(status);
      toast.success(`Pedido movido para "${cfg.label}".`);
    },
    onError: (error: any) => {
      toast.error(error?.message || "Não foi possível atualizar o status do pedido.");
    },
  });

  const handleMove = (group: KanbanOrderGroup, status: KanbanStatus) => {
    if (!canEditOrders) {
      toast.error("Você não tem permissão para alterar pedidos.");
      return;
    }
    if (status === group.status) return;
    statusMutation.mutate({ group, status });
  };

  const handleOpen = (group: KanbanOrderGroup) => setSelectedGroup(group);

  if (selectedGroup) {
    if (selectedGroup.origem === "lavajato") {
      return (
        <LavajatoOrderDetail
          group={selectedGroup}
          onBack={() => setSelectedGroup(null)}
          isDark={isDark}
          theme={theme}
        />
      );
    }
    return (
      <OrderDetailView
        group={selectedGroup as any}
        effectiveStatus={selectedGroup.status}
        onBack={() => setSelectedGroup(null)}
        productsMap={productsMap}
        company={selectedCompany}
      />
    );
  }

  return (
    <div className="space-y-4">
      {/* Cabeçalho: busca + contadores + alternador de visão */}
      <div
        className={cn(
          "rounded-xl border p-3 flex flex-wrap items-center gap-3",
          isDark ? "bg-white/[0.02] border-white/10" : "bg-white border-slate-200",
        )}
      >
        <div className="relative flex-1 min-w-[220px]">
          <Search className={cn("absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5", theme.textSecondary)} />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Buscar por cliente, número, placa ou produto..."
            className="pl-8 h-9 text-xs"
          />
          {search && (
            <button
              type="button"
              onClick={() => setSearch("")}
              className={cn("absolute right-2 top-1/2 -translate-y-1/2", theme.textSecondary)}
              title="Limpar busca"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>

        <div className="flex items-center gap-2 text-xs">
          <span className={cn("px-2 py-1 rounded-md border", isDark ? "border-white/10 bg-white/5" : "border-slate-200 bg-slate-50", theme.textSecondary)}>
            {filteredGroups.length} {filteredGroups.length === 1 ? "pedido" : "pedidos"}
          </span>
          <span className={cn("px-2 py-1 rounded-md border font-semibold", isDark ? "border-white/10 bg-white/5" : "border-slate-200 bg-slate-50", theme.textPrimary)}>
            {formatBRL(filteredGroups.reduce((sum, g) => sum + g.totalPrice, 0))}
          </span>
        </div>

        <div
          className={cn(
            "flex items-center rounded-lg border p-0.5",
            isDark ? "border-white/10 bg-white/5" : "border-slate-200 bg-slate-100",
          )}
        >
          <Button
            type="button"
            size="sm"
            variant="ghost"
            onClick={() => setViewMode("kanban")}
            className={cn(
              "h-7 px-2.5 text-xs gap-1.5",
              viewMode === "kanban"
                ? isDark
                  ? "bg-white/15 text-white"
                  : "bg-white text-slate-900 shadow-sm"
                : theme.textSecondary,
            )}
          >
            <LayoutGrid className="h-3.5 w-3.5" /> Kanban
          </Button>
          <Button
            type="button"
            size="sm"
            variant="ghost"
            onClick={() => setViewMode("lista")}
            className={cn(
              "h-7 px-2.5 text-xs gap-1.5",
              viewMode === "lista"
                ? isDark
                  ? "bg-white/15 text-white"
                  : "bg-white text-slate-900 shadow-sm"
                : theme.textSecondary,
            )}
          >
            <List className="h-3.5 w-3.5" /> Lista
          </Button>
        </div>
      </div>

      {isLoading ? (
        <p className={cn("text-sm py-6 text-center", theme.textSecondary)}>Carregando pedidos...</p>
      ) : viewMode === "kanban" ? (
        <PedidosKanbanBoard
          groups={filteredGroups}
          productsMap={productsMap}
          onOpen={handleOpen}
          onMove={handleMove}
          canWrite={canEditOrders}
          isDark={isDark}
          theme={theme}
        />
      ) : (
        <div
          className={cn(
            "rounded-xl border divide-y",
            isDark ? "bg-white/[0.02] border-white/10 divide-white/10" : "bg-white border-slate-200 divide-slate-200",
          )}
        >
          {filteredGroups.length === 0 ? (
            <p className={cn("text-sm py-8 text-center", theme.textSecondary)}>Nenhum pedido encontrado.</p>
          ) : (
            filteredGroups.map((group) => {
              const cfg = getColumnConfig(group.status);
              const meta = originMeta(group);
              const MetaIcon = meta.icon;
              const firstItem = group.items[0];
              const product = firstItem?.product_id ? productsMap[firstItem.product_id] : null;
              const thumb = product?.image_url || product?.thumbnail || null;
              return (
                <button
                  key={group.key}
                  type="button"
                  onClick={() => handleOpen(group)}
                  className={cn(
                    "w-full text-left flex items-center gap-3 px-3 py-2.5 transition-colors",
                    isDark ? "hover:bg-white/5" : "hover:bg-slate-50",
                  )}
                >
                  <div
                    className={cn(
                      "h-9 w-9 shrink-0 rounded-md overflow-hidden flex items-center justify-center border",
                      isDark ? "bg-white/5 border-white/10" : "bg-slate-100 border-slate-200",
                    )}
                  >
                    {thumb ? (
                      <img src={thumb} alt={groupPrimaryProduct(group)} className="h-full w-full object-cover" />
                    ) : group.origem === "lavajato" ? (
                      <Droplets className={cn("h-4 w-4", theme.textMuted)} />
                    ) : (
                      <Package className={cn("h-4 w-4", theme.textMuted)} />
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span
                        className="inline-flex items-center gap-1 text-[9px] font-bold uppercase px-1.5 py-0.5 rounded"
                        style={{ backgroundColor: `${meta.color}22`, color: meta.color }}
                      >
                        <MetaIcon className="h-2.5 w-2.5" />
                        {meta.label}
                      </span>
                      <span className={cn("font-mono text-[11px] font-semibold", theme.textPrimary)}>
                        #{group.order_number || "—"}
                      </span>
                      {group.placa && (
                        <span className={cn("font-mono text-[10px] font-bold", theme.textSecondary)}>
                          {group.placa}
                        </span>
                      )}
                      <span
                        className="text-[10px] font-semibold px-1.5 py-0.5 rounded-full"
                        style={{ backgroundColor: `${cfg.color}22`, color: cfg.color }}
                      >
                        {cfg.label}
                      </span>
                      <span className={cn("text-[10px]", theme.textSecondary)}>
                        {format(new Date(group.date), "dd/MM/yyyy HH:mm", { locale: ptBR })}
                      </span>
                    </div>
                    <p className={cn("text-xs font-medium truncate", theme.textPrimary)}>
                      {group.customer?.nome || "Cliente não informado"} · {groupPrimaryProduct(group)}
                    </p>
                    <p className={cn("text-[10px]", theme.textSecondary)}>
                      {groupItemCount(group)} {groupItemCount(group) === 1 ? "item" : "itens"} · {paymentLabel(group.forma_pagamento)} · {deliveryLabel(group.forma_entrega)}
                    </p>
                  </div>
                  <span className={cn("text-sm font-bold shrink-0", theme.textPrimary)}>
                    {formatBRL(group.totalPrice)}
                  </span>
                </button>
              );
            })
          )}
        </div>
      )}
    </div>
  );
};

export default PedidosKanbanPage;
