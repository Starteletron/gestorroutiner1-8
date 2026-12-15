import { usePersistentFilter } from "@/hooks/usePersistentFilter";
import { useState, useMemo } from "react";
import { cn } from "@/lib/utils";
import { useClientThemeClasses } from "@/hooks/useClientThemeClasses";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { format } from "date-fns";
import { ptBR } from "date-fns/locale";
import {
  Search,
  Clock,
  Truck,
  PackageCheck,
  Image as ImageIcon,
  Receipt,
  ClipboardList,
} from "lucide-react";
import WarehouseOrderDetail from "./WarehouseOrderDetail";

const formatPrice = (v: number) =>
  v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

const STATUS_CONFIG: Record<string, { label: string; color: string; icon: any }> = {
  pendente: { label: "Aguardando Saída", color: "bg-amber-500/20 text-amber-400 border-amber-500/30", icon: Clock },
  em_transito: { label: "Em Trânsito", color: "bg-blue-500/20 text-blue-400 border-blue-500/30", icon: Truck },
  a_caminho: { label: "Em Trânsito", color: "bg-blue-500/20 text-blue-400 border-blue-500/30", icon: Truck },
  entregue: { label: "Entregue", color: "bg-emerald-500/20 text-emerald-400 border-emerald-500/30", icon: PackageCheck },
};

interface WarehouseDeliveryListProps {
  deliveries: any[];
  saleItemsMap: Record<string, any[]>;
  productsMap: Record<string, any>;
  storeOrders: any[];
  emptyIcon: React.ReactNode;
  emptyText: string;
  /** Oculta o campo de busca interno (quando a busca é feita pela barra da aba) */
  hideSearch?: boolean;
  /** Termo de busca vindo de fora (usado quando hideSearch = true) */
  externalSearch?: string;
  /** Não renderiza o estado vazio (a aba já mostra o seu) */
  hideEmptyState?: boolean;
}

const WarehouseDeliveryList = ({
  deliveries,
  saleItemsMap,
  productsMap,
  storeOrders,
  emptyIcon,
  emptyText,
  hideSearch = false,
  externalSearch,
  hideEmptyState = false,
}: WarehouseDeliveryListProps) => {
  const { theme } = useClientThemeClasses();
  const [internalSearch, setInternalSearch] = usePersistentFilter("WarehouseDeliveryList:searchTerm", "");
  const searchTerm = hideSearch ? (externalSearch ?? "") : internalSearch;
  const setSearchTerm = setInternalSearch;
  const [selectedDelivery, setSelectedDelivery] = useState<any>(null);


  const getOrderNumber = (delivery: any): string | null => {
    const notes = delivery.sales?.notes || "";
    const match = notes.match(/#(\d+)/);
    if (match) return match[1];
    return null;
  };

  // Build a map of order_number -> storeOrder for quick lookup
  const storeOrderMap = useMemo(() => {
    const map: Record<string, any> = {};
    storeOrders.forEach((so: any) => {
      if (so.order_number && !map[so.order_number]) {
        map[so.order_number] = so;
      }
    });
    return map;
  }, [storeOrders]);

  const filtered = useMemo(() => {
    let list = deliveries;
    
    if (searchTerm.trim()) {
      const term = searchTerm.toLowerCase();
      list = list.filter((d: any) => {
        const customer = d.sales?.pdv_customers;
        const items = saleItemsMap[d.sale_id] || [];
        const customerMatch = customer?.nome?.toLowerCase().includes(term);
        const cityMatch = customer?.endereco_cidade?.toLowerCase().includes(term);
        const productMatch = items.some((i: any) => i.product_name?.toLowerCase().includes(term));
        const saleNumMatch = String(d.sales?.sale_number || "").includes(term);
        const orderNum = getOrderNumber(d);
        const orderNumMatch = orderNum?.toLowerCase().includes(term);
        return customerMatch || cityMatch || productMatch || saleNumMatch || orderNumMatch;
      });
    }

    return list;
  }, [deliveries, searchTerm, saleItemsMap]);

  // Find matching store order for the selected delivery
  const getStoreOrderForDelivery = (delivery: any) => {
    const orderNum = getOrderNumber(delivery);
    if (!orderNum) return null;
    return storeOrders.find((so: any) => so.order_number === orderNum) || null;
  };

  // Show detail view
  if (selectedDelivery) {
    const items = saleItemsMap[selectedDelivery.sale_id] || [];
    const storeOrder = getStoreOrderForDelivery(selectedDelivery);
    return (
      <WarehouseOrderDetail
        delivery={selectedDelivery}
        saleItems={items}
        productsMap={productsMap}
        storeOrder={storeOrder}
        onBack={() => setSelectedDelivery(null)}
      />
    );
  }

  return (
    <>
      {!hideSearch && (
        <div className="relative mb-4">
          <Search className={cn("absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4", theme.textSecondary)} />
          <Input
            placeholder="Buscar por cliente, produto, cidade, pedido..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="pl-9"
          />
        </div>
      )}

      {filtered.length === 0 ? (
        hideEmptyState ? null : (
          <div className={cn("text-center py-12", theme.textSecondary)}>
            {emptyIcon}
            <p className="text-sm">{emptyText}</p>
          </div>
        )
      ) : (

        <div className="space-y-2">
          {filtered.map((delivery: any) => {
            const sale = delivery.sales;
            const customer = sale?.pdv_customers;
            const items = saleItemsMap[delivery.sale_id] || [];
            const st = STATUS_CONFIG[delivery.status] || STATUS_CONFIG.pendente;
            const itemCount = items.length;
            const firstItem = items[0];
            const firstProduct = firstItem ? productsMap[firstItem.product_id] : null;
            const thumbnail = firstProduct?.thumbnail;
            const orderNum = getOrderNumber(delivery);
            const matchedStoreOrder = orderNum ? storeOrderMap[orderNum] : null;
            const hasComprovante = !!matchedStoreOrder?.comprovante_url;
            const isRetirada = matchedStoreOrder?.forma_entrega === "retirada" || delivery.retirada_recebedor_nome;

            return (
              <div
                key={delivery.id}
                className={cn(
                  "border rounded-lg p-4 sm:p-5 cursor-pointer hover:border-primary/40 transition-all",
                  theme.cardBg, theme.border
                )}
                onClick={() => setSelectedDelivery(delivery)}
              >
                <div className="flex items-start gap-4">
                  <div className={cn("shrink-0 w-16 h-16 rounded-lg overflow-hidden flex items-center justify-center", theme.mutedBg)}>
                    {thumbnail ? (
                      <img src={thumbnail} alt="" className="w-full h-full object-cover" />
                    ) : (
                      <ImageIcon className={cn("h-6 w-6 opacity-40", theme.textSecondary)} />
                    )}
                  </div>

                  <div className="flex-1 min-w-0 space-y-1.5">
                    <div className="flex items-center gap-2.5 flex-wrap">
                      {(orderNum || sale?.sale_number) && (
                        <span className={cn("text-[10px] font-mono font-bold px-1.5 py-0.5 rounded", theme.mutedBg, theme.textSecondary)}>
                          #{orderNum || String(sale?.sale_number).padStart(6, "0")}
                        </span>
                      )}
                      <h3 className={cn("font-bold text-[15px] truncate", theme.textPrimary)}>
                        {itemCount === 1
                          ? (firstItem?.product_name || "Produto")
                          : itemCount > 1
                            ? `${itemCount} Produtos`
                            : (sale?.customer_name || customer?.nome || "Pedido")}
                      </h3>
                      <Badge variant="outline" className={cn("text-[10px] font-semibold border", st.color)}>
                        {st.label}
                      </Badge>
                    </div>

                    <div className={cn("flex items-center flex-wrap gap-x-5 gap-y-1 text-sm", theme.textSecondary)}>
                      {sale?.total && (
                        <span className="text-primary font-semibold">{formatPrice(sale.total)}</span>
                      )}
                      {sale?.payment_method && (
                        <span>
                          Pgto: <strong className={theme.textPrimary}>{sale.payment_method.replace("_", " ")}</strong>
                          {sale.parcelas > 1 && ` ${sale.parcelas}x`}
                        </span>
                      )}
                      <span className="text-xs opacity-70">
                        {itemCount} {itemCount === 1 ? "item" : "itens"}
                      </span>
                    </div>

                    {itemCount > 0 && (
                      <ul className={cn("mt-1 space-y-0.5 text-xs", theme.textSecondary)}>
                        {items.slice(0, 4).map((i: any, idx: number) => (
                          <li key={i.id || idx} className="flex items-center gap-2">
                            <span className="opacity-50">•</span>
                            <span className={cn("font-mono shrink-0", theme.textPrimary)}>{i.quantity}×</span>
                            <span className="break-words">{i.product_name}</span>
                            {productsMap[i.product_id]?.sku && (
                              <span className="opacity-60 font-mono text-[10px]">{productsMap[i.product_id].sku}</span>
                            )}
                          </li>
                        ))}
                        {items.length > 4 && (
                          <li className="opacity-70 text-[11px] pl-4">+ {items.length - 4} {items.length - 4 === 1 ? "outro item" : "outros itens"}</li>
                        )}
                      </ul>
                    )}

                    <div className={cn("flex items-center gap-x-3 text-sm", theme.textSecondary)}>
                      {(customer?.nome || sale?.customer_name) && (
                        <span>
                          <strong className={theme.textPrimary}>{customer?.nome || sale?.customer_name}</strong>
                          {customer?.endereco_cidade && customer?.endereco_uf && (
                            <span className="opacity-70"> · {customer.endereco_cidade} - {customer.endereco_uf}</span>
                          )}
                          {customer?.telefone && <span className="opacity-70"> · {customer.telefone}</span>}
                        </span>
                      )}
                      <span className="text-xs opacity-70">
                        {format(new Date(delivery.created_at), "dd/MM/yyyy 'às' HH:mm", { locale: ptBR })}
                      </span>
                    </div>

                    {/* Indicators for comprovante and retirada */}
                    {(hasComprovante || isRetirada) && (
                      <div className="flex items-center gap-3 pt-1">
                        {hasComprovante && (
                          <span className="inline-flex items-center gap-1 text-[10px] font-medium text-emerald-400">
                            <Receipt className="h-3 w-3" />
                            Comprovante
                          </span>
                        )}
                        {isRetirada && (
                          <span className="inline-flex items-center gap-1 text-[10px] font-medium text-blue-400">
                            <ClipboardList className="h-3 w-3" />
                            Retirada
                          </span>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </>
  );
};

export default WarehouseDeliveryList;
