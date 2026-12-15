import { usePersistentFilter } from "@/hooks/usePersistentFilter";
import { useState, useMemo } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useClient } from "@/contexts/ClientContext";
import { useAuth } from "@/contexts/AuthContext";
import { useClientThemeClasses } from "@/hooks/useClientThemeClasses";
import { useLanguage } from "@/contexts/LanguageContext";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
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
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { format } from "date-fns";
import { ptBR } from "date-fns/locale";
import { cn } from "@/lib/utils";
import { Search, ChevronDown, ChevronRight, Package, Boxes, Trash2 } from "lucide-react";
import { toast } from "sonner";
import SalesQuotesTimeline from "@/components/cliente/pdv/SalesQuotesTimeline";

interface KitComponent {
  product_name: string;
  serial_number: string | null;
}

const PDVHistorico = () => {
  const { selectedCompany } = useClient();
  const { isDark, theme } = useClientThemeClasses();
  const { user, roles } = useAuth();
  const { t } = useLanguage();
  const queryClient = useQueryClient();
  const canCancelOperation = roles.includes("cliente_admin") || roles.includes("socio_admin");
  const [search, setSearch] = usePersistentFilter("PDVHistorico:search", "");
  const [activeTab, setActiveTab] = useState<"vendas" | "movimentacoes">("vendas");
  const [expandedSaleId, setExpandedSaleId] = useState<string | null>(null);
  const [saleToCancel, setSaleToCancel] = useState<{ id: string; saleNumber: number } | null>(null);
  const [saleToDelete, setSaleToDelete] = useState<{ id: string; saleNumber: number } | null>(null);

  const { data: sales, isLoading } = useQuery({
    queryKey: ["pdv-sales", selectedCompany?.id, user?.id, canCancelOperation],
    queryFn: async () => {
      if (!selectedCompany?.id) return [];
      let query = supabase
        .from("sales")
        .select(`
          *,
          sale_items (*)
        `)
        .eq("company_id", selectedCompany.id)
        .order("created_at", { ascending: false })
        .limit(50);

      if (!canCancelOperation && user?.id) {
        query = query.eq("salesperson_id", user.id);
      }

      const { data, error } = await query;
      if (error) throw error;
      return data;
    },
    enabled: !!selectedCompany?.id,
  });

  // Collect all kit_instance_ids from sales
  const kitInstanceIds = useMemo(() => {
    if (!sales) return [];
    const ids = new Set<string>();
    sales.forEach((sale) => {
      ((sale as any).sale_items || []).forEach((item: any) => {
        if (item.kit_instance_id) ids.add(item.kit_instance_id);
      });
    });
    return Array.from(ids);
  }, [sales]);

  // Fetch kit component details (products) for sold kits
  const { data: kitComponents } = useQuery({
    queryKey: ["kit-components-sold", kitInstanceIds],
    queryFn: async () => {
      if (kitInstanceIds.length === 0) return {};
      const { data, error } = await supabase
        .from("kit_instance_serials")
        .select(`
          kit_instance_id,
          product_id,
          products:product_id (name)
        `)
        .in("kit_instance_id", kitInstanceIds);

      if (error) throw error;

      // Group by kit_instance_id
      const map: Record<string, KitComponent[]> = {};
      (data || []).forEach((row: any) => {
        const kiId = row.kit_instance_id;
        if (!map[kiId]) map[kiId] = [];
        map[kiId].push({
          product_name: row.products?.name || "Produto",
          serial_number: null,
        });
      });
      return map;
    },
    enabled: kitInstanceIds.length > 0,
  });


  // Filter sales by search term (product name or customer)
  const filteredSales = useMemo(() => {
    if (!sales) return [];
    if (!search.trim()) return sales;
    const term = search.toLowerCase().trim();

    return sales.filter((sale) => {
      const items = (sale as any).sale_items || [];
      
      return items.some((item: any) => {
        // Match by product name
        if ((item.product_name || "").toLowerCase().includes(term)) return true;

        // Match by kit component name
        if (item.kit_instance_id && kitComponents) {
          const components = kitComponents[item.kit_instance_id] || [];
          if (components.some((c) => 
            c.product_name.toLowerCase().includes(term)
          )) return true;
        }

        return false;
      });
    });
  }, [sales, search, kitComponents]);

  const cancelSaleMutation = useMutation({
    mutationFn: async (saleId: string) => {
      if (!selectedCompany?.id) throw new Error("Empresa não selecionada.");

      const { data: sale, error: saleFetchError } = await supabase
        .from("sales")
        .select("id, sale_number, status, notes, customer_id")
        .eq("id", saleId)
        .eq("company_id", selectedCompany.id)
        .maybeSingle();

      if (saleFetchError) throw saleFetchError;
      if (sale.status === "cancelada") return;

      const { data: saleItems, error: saleItemsError } = await supabase
        .from("sale_items")
        .select("product_id, quantity, kit_instance_id, products(is_service)")
        .eq("sale_id", saleId);
      if (saleItemsError) throw saleItemsError;

      const stockReversalEntries = (saleItems || [])
        .filter((item: any) => item.product_id && !item.products?.is_service)
        .map((item: any) => ({
          company_id: selectedCompany.id,
          product_id: item.product_id,
          type: "entrada" as const,
          quantity: item.quantity,
          reference_id: saleId,
          created_by: user?.id,
          notes: "Cancelamento via histórico - devolução ao estoque",
        }));

      if (stockReversalEntries.length > 0) {
        const { error: stockReversalError } = await supabase
          .from("stock_movements")
          .insert(stockReversalEntries);
        if (stockReversalError) throw stockReversalError;
      }

      const kitInstanceIds = (saleItems || [])
        .map((item: any) => item.kit_instance_id)
        .filter(Boolean) as string[];

      if (kitInstanceIds.length > 0) {
        const { data: kitInstances, error: kitInstancesError } = await supabase
          .from("kit_instances")
          .select("id, product_kits(name, product_kit_items(product_id, quantity))")
          .in("id", kitInstanceIds);
        if (kitInstancesError) throw kitInstancesError;

        const componentReassemblyMovements = (kitInstances || []).flatMap((kit: any) =>
          (((kit.product_kits as any)?.product_kit_items || []) as Array<{ product_id: string; quantity: number }>).map((ki) => ({
            company_id: selectedCompany.id,
            product_id: ki.product_id,
            type: "saida" as const,
            quantity: ki.quantity,
            created_by: user?.id,
            notes: `Recomposição de kit após cancelamento - ${(kit.product_kits as any)?.name || "Kit"}`,
          }))
        );

        if (componentReassemblyMovements.length > 0) {
          const { error: kitMovementError } = await supabase
            .from("stock_movements")
            .insert(componentReassemblyMovements);
          if (kitMovementError) throw kitMovementError;
        }

        const { error: resetKitError } = await supabase
          .from("kit_instances")
          .update({ status: "montado", disassembled_at: null })
          .in("id", kitInstanceIds);
        if (resetKitError) throw resetKitError;
      }

      const { error: saleUpdateError } = await supabase
        .from("sales")
        .update({ status: "cancelada" })
        .eq("id", saleId);
      if (saleUpdateError) throw saleUpdateError;

      // Also cancel linked store_orders (site orders)
      const orderNumberMatch = sale.notes?.match(/Pedido Site #(\d+)/i);
      if (orderNumberMatch?.[1] && sale.customer_id) {
        const { data: anchorOrder } = await supabase
          .from("store_orders")
          .select("id, created_at")
          .eq("company_id", selectedCompany.id)
          .eq("customer_id", sale.customer_id)
          .eq("order_number", orderNumberMatch[1])
          .maybeSingle();

        if (anchorOrder?.created_at) {
          const anchorTime = new Date(anchorOrder.created_at).getTime();
          const { data: relatedOrders } = await supabase
            .from("store_orders")
            .select("id, created_at")
            .eq("company_id", selectedCompany.id)
            .eq("customer_id", sale.customer_id);

          const linkedIds = (relatedOrders || [])
            .filter((o) => Math.abs(new Date(o.created_at).getTime() - anchorTime) < 5000)
            .map((o) => o.id);

          if (linkedIds.length > 0) {
            await supabase
              .from("store_orders")
              .update({ status: "cancelado", updated_at: new Date().toISOString() })
              .in("id", linkedIds);
          }
        }
      }

      // Also cancel linked store_orders for PDV sales
      if (!orderNumberMatch && sale.customer_id && sale.sale_number) {
        const { data: linkedOrders } = await supabase
          .from("store_orders")
          .select("id")
          .eq("company_id", selectedCompany.id)
          .eq("customer_id", sale.customer_id)
          .like("observacao", `Venda PDV #${sale.sale_number}`);

        const pdvLinkedIds = (linkedOrders || []).map((o: any) => o.id);
        if (pdvLinkedIds.length > 0) {
          await supabase
            .from("store_orders")
            .update({ status: "cancelado", updated_at: new Date().toISOString() })
            .in("id", pdvLinkedIds);
        }
      }

      const { data: deliveries, error: deliveriesFetchError } = await supabase
        .from("pdv_deliveries")
        .select("id")
        .eq("sale_id", saleId);
      if (deliveriesFetchError) throw deliveriesFetchError;

      if ((deliveries || []).length > 0) {
        const deliveryIds = deliveries.map((delivery) => delivery.id);

        const { error: deliveryUpdateError } = await supabase
          .from("pdv_deliveries")
          .update({ status: "cancelada" })
          .in("id", deliveryIds);
        if (deliveryUpdateError) throw deliveryUpdateError;

        const deliveryHistoryRows = deliveryIds.map((deliveryId) => ({
          delivery_id: deliveryId,
          status: "cancelada",
          observacao: "Cancelada pelo histórico - operação estornada e estoque devolvido",
        }));

        const { error: deliveryHistoryError } = await supabase
          .from("pdv_delivery_history")
          .insert(deliveryHistoryRows);
        if (deliveryHistoryError) throw deliveryHistoryError;
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["pdv-sales"] });
      queryClient.invalidateQueries({ queryKey: ["pdv-products"] });
      queryClient.invalidateQueries({ queryKey: ["pdv-products-stock"] });
      queryClient.invalidateQueries({ queryKey: ["kit-instances"] });
      queryClient.invalidateQueries({ queryKey: ["stock-movements"] });
      queryClient.invalidateQueries({ queryKey: ["pdv-deliveries"] });
      queryClient.invalidateQueries({ queryKey: ["pdv-delivery-history"] });
      queryClient.invalidateQueries({ queryKey: ["store-orders"] });
      toast.success("Operação cancelada e estoque devolvido.");
      setSaleToCancel(null);
    },
    onError: () => {
      toast.error("Não foi possível cancelar a operação.");
    },
  });

  const deleteSaleMutation = useMutation({
    mutationFn: async (saleId: string) => {
      const runDelete = async (operation: () => PromiseLike<{ error: any }>) => {
        const { error } = await operation();
        if (error) throw error;
      };

      const { data: sale, error: saleError } = await supabase
        .from("sales")
        .select("id, company_id, customer_id, notes, tipo_venda, sale_number")
        .eq("id", saleId)
        .maybeSingle();

      if (saleError) throw saleError;
      if (!sale) throw new Error("Venda não encontrada.");

      const { data: deliveries, error: deliveriesError } = await supabase
        .from("pdv_deliveries")
        .select("id")
        .eq("sale_id", saleId);

      if (deliveriesError) throw deliveriesError;

      const { data: loans, error: loansError } = await supabase
        .from("merchandise_loans")
        .select("id")
        .eq("sale_id", saleId);

      if (loansError) throw loansError;

      const deliveryIds = (deliveries || []).map((delivery) => delivery.id);
      const loanIds = (loans || []).map((loan) => loan.id);
      let linkedStoreOrderIds: string[] = [];

      // For site sales, match by order number in notes
      const orderNumberMatch = sale.tipo_venda === "site"
        ? sale.notes?.match(/Pedido Site #(\d+)/i)
        : null;

      // For PDV sales with a customer, check for linked store_orders by observacao pattern
      if (!orderNumberMatch && sale.customer_id && sale.sale_number) {
        const { data: linkedOrders } = await supabase
          .from("store_orders")
          .select("id")
          .eq("company_id", sale.company_id)
          .eq("customer_id", sale.customer_id)
          .like("observacao", `Venda PDV #${sale.sale_number}`);

        linkedStoreOrderIds = (linkedOrders || []).map((o: any) => o.id);
      }

      if (orderNumberMatch?.[1] && sale.customer_id) {
        const { data: anchorOrder, error: anchorOrderError } = await supabase
          .from("store_orders")
          .select("id, created_at")
          .eq("company_id", sale.company_id)
          .eq("customer_id", sale.customer_id)
          .eq("order_number", orderNumberMatch[1])
          .maybeSingle();

        if (anchorOrderError) throw anchorOrderError;

        if (anchorOrder?.created_at) {
          const anchorTime = new Date(anchorOrder.created_at).getTime();
          const { data: relatedOrders, error: relatedOrdersError } = await supabase
            .from("store_orders")
            .select("id, created_at")
            .eq("company_id", sale.company_id)
            .eq("customer_id", sale.customer_id);

          if (relatedOrdersError) throw relatedOrdersError;

          linkedStoreOrderIds = (relatedOrders || [])
            .filter((order) => Math.abs(new Date(order.created_at).getTime() - anchorTime) < 5000)
            .map((order) => order.id);
        }
      }

      if (deliveryIds.length > 0) {
        await runDelete(
          () => supabase
            .from("pdv_delivery_history")
            .delete()
            .in("delivery_id", deliveryIds)
        );
      }

      if (loanIds.length > 0) {
        await runDelete(
          () => supabase
            .from("merchandise_loan_items")
            .delete()
            .in("loan_id", loanIds)
        );
      }

      await Promise.all([
        runDelete(
          () => supabase
            .from("sale_items")
            .delete()
            .eq("sale_id", saleId)
        ),
        runDelete(
          () => supabase
            .from("stock_movements")
            .delete()
            .eq("reference_id", saleId)
        ),
        runDelete(
          () => supabase
            .from("certificate_stock_movements")
            .delete()
            .eq("sale_id", saleId)
        ),
        runDelete(
          () => supabase
            .from("delivery_orders")
            .delete()
            .eq("sale_id", saleId)
        ),
        runDelete(
          () => supabase
            .from("merchandise_loans")
            .delete()
            .eq("sale_id", saleId)
        ),
        ...(linkedStoreOrderIds.length > 0
          ? [
              runDelete(
                () => supabase
                  .from("store_orders")
                  .delete()
                  .in("id", linkedStoreOrderIds)
              ),
            ]
          : []),
        ...(deliveryIds.length > 0
          ? [
              runDelete(
                () => supabase
                  .from("pdv_deliveries")
                  .delete()
                  .in("id", deliveryIds)
              ),
            ]
          : []),
      ]);

      await runDelete(
        () => supabase
          .from("sales")
          .delete()
          .eq("id", saleId)
      );
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["pdv-sales"] });
      queryClient.invalidateQueries({ queryKey: ["pdv-deliveries"] });
      queryClient.invalidateQueries({ queryKey: ["pdv-delivery-history"] });
      queryClient.invalidateQueries({ queryKey: ["store-orders"] });
      queryClient.invalidateQueries({ queryKey: ["warehouse-deliveries"] });
      queryClient.invalidateQueries({ queryKey: ["warehouse-store-orders"] });
      queryClient.invalidateQueries({ queryKey: ["logistica-deliveries"] });
      queryClient.invalidateQueries({ queryKey: ["stock-movements"] });
      queryClient.invalidateQueries({ queryKey: ["merchandise-loans"] });
      toast.success("Venda deletada permanentemente.");
      setSaleToDelete(null);
    },
    onError: (error: any) => {
      console.error("Erro ao deletar venda:", error);
      toast.error(`Não foi possível deletar a venda: ${error.message || "Erro desconhecido"}`);
    },
  });

  const getPaymentLabel = (method: string) => {
    const labels: Record<string, string> = {
      dinheiro: t.cash,
      pix: t.pix,
      cartao_debito: t.debit,
      cartao_credito: t.credit,
      outros: t.others,
    };
    return labels[method] || method;
  };

  const getStatusBadge = (status: string) => {
    if (status === "concluida") {
      return <Badge className={cn(isDark ? "bg-green-500/20 text-green-400 border-green-500/30" : "bg-green-100 text-green-800")}>{t.completedStatus}</Badge>;
    }
    return <Badge variant="destructive">{t.cancelledStatus}</Badge>;
  };

  const toggleExpand = (saleId: string) => {
    setExpandedSaleId(expandedSaleId === saleId ? null : saleId);
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-4 border-b border-border/60">
        <button
          onClick={() => setActiveTab("vendas")}
          className={cn(
            "pb-2 text-sm font-semibold transition-colors border-b-2",
            activeTab === "vendas"
              ? cn("border-primary", theme.textPrimary)
              : cn("border-transparent", theme.textSecondary)
          )}
        >
          {t.salesHistory}
        </button>
        <button
          onClick={() => setActiveTab("movimentacoes")}
          className={cn(
            "pb-2 text-sm font-semibold transition-colors border-b-2",
            activeTab === "movimentacoes"
              ? cn("border-primary", theme.textPrimary)
              : cn("border-transparent", theme.textSecondary)
          )}
        >
          Movimentações (Vendas & Cotações)
        </button>
      </div>

      {activeTab === "vendas" ? (
      <>
      {/* Search bar */}

      <div className="relative">
        <Search className={cn("absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4", theme.textSecondary)} />
        <Input
          placeholder="Buscar por nome do produto, SN ou componente de kit..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className={cn("pl-10 rounded-none border-x-0 border-t-0", theme.inputBg, theme.border, theme.textPrimary)}
        />
      </div>

      <div>
        <div className="p-0">
          {isLoading ? (
            <p className={cn("text-center py-8", theme.textSecondary)}>{t.loading}</p>
          ) : filteredSales && filteredSales.length > 0 ? (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow className={cn(isDark && "border-white/10")}>
                    <TableHead className={cn("w-8", theme.textSecondary)} />
                    <TableHead className={theme.textSecondary}>{t.date}</TableHead>
                    <TableHead className={theme.textSecondary}>{t.saleNumberCol}</TableHead>
                    <TableHead className={theme.textSecondary}>{t.customer}</TableHead>
                    <TableHead className={theme.textSecondary}>{t.items}</TableHead>
                    <TableHead className={theme.textSecondary}>{t.payment}</TableHead>
                    <TableHead className={cn("text-right", theme.textSecondary)}>{t.total}</TableHead>
                    <TableHead className={theme.textSecondary}>{t.status}</TableHead>
                    <TableHead className={cn("text-right", theme.textSecondary)}>Ações</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filteredSales.map((sale) => {
                    const items = (sale as any).sale_items || [];
                    const isExpanded = expandedSaleId === sale.id;
                    return (
                      <>
                        <TableRow
                          key={sale.id}
                          className={cn(
                            isDark ? "border-white/10 hover:bg-white/[0.04]" : "hover:bg-slate-50",
                            "cursor-pointer transition-colors"
                          )}
                          onClick={() => toggleExpand(sale.id)}
                        >
                          <TableCell className={theme.textPrimary}>
                            {isExpanded ? (
                              <ChevronDown className="h-4 w-4" />
                            ) : (
                              <ChevronRight className="h-4 w-4" />
                            )}
                          </TableCell>
                          <TableCell className={cn("whitespace-nowrap", theme.textPrimary)}>
                            {format(new Date(sale.created_at), "dd/MM/yy HH:mm", {
                              locale: ptBR,
                            })}
                          </TableCell>
                          <TableCell className={theme.textPrimary}>#{sale.sale_number}</TableCell>
                          <TableCell className={theme.textPrimary}>{sale.customer_name || "-"}</TableCell>
                          <TableCell className={theme.textPrimary}>
                            {items.length} {t.item}(s)
                          </TableCell>
                          <TableCell className={theme.textPrimary}>{getPaymentLabel(sale.payment_method)}</TableCell>
                          <TableCell className={cn("text-right font-medium", isDark ? "text-white" : "text-[#1e3a5f]")}>
                            R$ {Number(sale.total).toFixed(2)}
                          </TableCell>
                          <TableCell>{getStatusBadge(sale.status || "concluida")}</TableCell>
                          <TableCell className="text-right">
                            <div className="flex gap-2 justify-end">
                              {canCancelOperation && sale.status !== "cancelada" && (
                                <Button
                                  type="button"
                                  variant="destructive"
                                  size="sm"
                                  className="h-8"
                                  onClick={(event) => {
                                    event.stopPropagation();
                                    setSaleToCancel({ id: sale.id, saleNumber: sale.sale_number });
                                  }}
                                >
                                  Cancelar
                                </Button>
                              )}
                              {canCancelOperation && sale.status === "cancelada" && (
                                <Button
                                  type="button"
                                  variant="destructive"
                                  size="sm"
                                  className="h-8"
                                  onClick={(event) => {
                                    event.stopPropagation();
                                    setSaleToDelete({ id: sale.id, saleNumber: sale.sale_number });
                                  }}
                                >
                                  <Trash2 className="h-3 w-3 mr-1" />
                                  Deletar
                                </Button>
                              )}
                            </div>
                          </TableCell>
                        </TableRow>
                        {isExpanded && items.length > 0 && (
                          <TableRow key={`${sale.id}-details`} className={cn(
                            isDark ? "bg-[#0f1c30] border-white/10" : "bg-slate-50/80",
                            "hover:bg-transparent"
                          )}>
                            <TableCell colSpan={9} className="p-0 border-b-0">
                              <div className="px-6 py-3">
                                <p className={cn("text-xs font-medium mb-2 flex items-center gap-1", theme.textSecondary)}>
                                  <Package className="h-3 w-3" />
                                  Produtos desta venda
                                </p>
                                <div className="space-y-2">
                                  {items.map((item: any) => {
                                    const isKit = !!item.kit_instance_id;
                                    const components = isKit && kitComponents ? (kitComponents[item.kit_instance_id] || []) : [];
                                    const sns: string[] = [];
                                    const highlightTerm = search.trim().toLowerCase();
                                    const nameMatches = highlightTerm && (item.product_name || "").toLowerCase().includes(highlightTerm);

                                    return (
                                      <div
                                        key={item.id}
                                        className={cn(
                                          "text-sm rounded-lg overflow-hidden border",
                                          isDark ? "bg-white/[0.03] border-white/[0.06]" : "bg-white border-border/50",
                                          nameMatches && (isDark ? "ring-1 ring-primary/40" : "ring-1 ring-primary/30")
                                        )}
                                      >
                                        {/* Main item row */}
                                        <div className="flex items-center justify-between py-2 px-3">
                                          <div className="flex items-center gap-2 flex-1">
                                            {isKit && (
                                              <Badge className={cn(
                                                "text-[10px] py-0 gap-1",
                                                isDark ? "bg-blue-500/15 text-blue-400 border-blue-500/25" : "bg-blue-100 text-blue-700 border-blue-200"
                                              )}>
                                                <Boxes className="h-3 w-3" />
                                                Kit
                                              </Badge>
                                            )}
                                            <span className={cn("font-medium", theme.textPrimary)}>
                                              {item.product_name}
                                            </span>
                                            <span className={cn("text-xs", theme.textSecondary)}>
                                              x{item.quantity}
                                            </span>
                                          </div>
                                          <span className={cn("text-sm font-medium", isDark ? "text-white" : "text-[#1e3a5f]")}>
                                            R$ {Number(item.total).toFixed(2)}
                                          </span>
                                        </div>


                                        {/* Kit components */}
                                        {isKit && components.length > 0 && (
                                          <div className={cn(
                                            "mx-3 mb-2 rounded-lg border overflow-hidden",
                                            isDark ? "border-white/[0.08] bg-white/[0.02]" : "border-border/60 bg-slate-50/80"
                                          )}>
                                            <p className={cn("text-[10px] font-semibold uppercase tracking-wider px-3 py-1.5 border-b", 
                                              isDark ? "border-white/[0.08] text-white/40 bg-white/[0.02]" : "border-border/40 text-muted-foreground bg-slate-100/60"
                                            )}>
                                              Componentes do Kit
                                            </p>
                                            {components.map((comp, idx) => {
                                              const compNameMatches = highlightTerm && comp.product_name.toLowerCase().includes(highlightTerm);
                                              return (
                                                <div
                                                  key={idx}
                                                  className={cn(
                                                    "flex items-center justify-between px-3 py-2 text-xs",
                                                    idx > 0 && (isDark ? "border-t border-white/[0.06]" : "border-t border-border/40"),
                                                    compNameMatches && (isDark ? "bg-primary/10" : "bg-primary/5")
                                                  )}
                                                >
                                                  <span className={cn("font-medium", theme.textPrimary)}>
                                                    {comp.product_name}
                                                  </span>
                                                </div>
                                              );
                                            })}
                                          </div>
                                        )}
                                      </div>
                                    );
                                  })}
                                </div>
                              </div>
                            </TableCell>
                          </TableRow>
                        )}
                      </>
                    );
                  })}
                </TableBody>
              </Table>
            </div>
          ) : (
            <p className={cn("text-center py-8", theme.textSecondary)}>
              {search.trim() ? "Nenhuma venda encontrada para esta busca." : t.noSalesRegistered}
            </p>
          )}
        </div>
      </div>
      </>
      ) : (
        <SalesQuotesTimeline />
      )}
      <AlertDialog open={!!saleToCancel} onOpenChange={(open) => !open && setSaleToCancel(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Cancelar operação</AlertDialogTitle>
            <AlertDialogDescription>
              Esta ação cancela a venda #{saleToCancel?.saleNumber} e devolve os produtos ao estoque.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={cancelSaleMutation.isPending}>Voltar</AlertDialogCancel>
            <AlertDialogAction
              disabled={cancelSaleMutation.isPending || !saleToCancel}
              onClick={(event) => {
                event.preventDefault();
                if (saleToCancel) {
                  cancelSaleMutation.mutate(saleToCancel.id);
                }
              }}
            >
              {cancelSaleMutation.isPending ? "Cancelando..." : "Confirmar cancelamento"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
      <AlertDialog open={!!saleToDelete} onOpenChange={(open) => !open && setSaleToDelete(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Deletar venda permanentemente</AlertDialogTitle>
            <AlertDialogDescription>
              Esta ação irá remover a venda #{saleToDelete?.saleNumber} e todos os dados relacionados permanentemente. Esta ação não pode ser desfeita.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deleteSaleMutation.isPending}>Voltar</AlertDialogCancel>
            <AlertDialogAction
              disabled={deleteSaleMutation.isPending || !saleToDelete}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              onClick={(event) => {
                event.preventDefault();
                if (saleToDelete) {
                  deleteSaleMutation.mutate(saleToDelete.id);
                }
              }}
            >
              {deleteSaleMutation.isPending ? "Deletando..." : "Deletar permanentemente"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
};

export default PDVHistorico;
