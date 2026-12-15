import { usePersistentFilter } from "@/hooks/usePersistentFilter";
import { useState, useMemo } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useClient } from "@/contexts/ClientContext";
import { useClientThemeClasses } from "@/hooks/useClientThemeClasses";
import { useLanguage } from "@/contexts/LanguageContext";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Search,
  ChevronRight,
  Package,
  Truck,
  ShoppingCart,
  User,
  FileText,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { LogisticaOrderDetail } from "@/components/cliente/LogisticaOrderDetail";
import { getDeliveryStatusInfo, normalizeDeliveryStatus } from "@/hooks/useDeliveryStatus";
import { ReorderableTabsList } from "@/components/ui/reorderable-tabs-list";
import { issuedSpedyInvoiceNumber } from "@/lib/invoice-status";

const ClienteLogistica = () => {
  const { selectedCompany } = useClient();
  const { isDark, theme } = useClientThemeClasses();
  const { t } = useLanguage();
  const [searchTerm, setSearchTerm] = usePersistentFilter("ClienteLogistica:searchTerm", "");
  const [selectedOrder, setSelectedOrder] = useState<any | null>(null);

  const { data: deliveries, isLoading } = useQuery({
    queryKey: ["logistica-deliveries", selectedCompany?.id],
    queryFn: async () => {
      if (!selectedCompany?.id) return [];

      const { data: dels, error } = await supabase
        .from("pdv_deliveries")
        .select(`
          id,
          status,
          forma_entrega,
          observacoes,
          created_at,
          data_entregue,
          driver_id,
          sales (
            id, sale_number, total, discount, customer_name, customer_document, payment_method, parcelas, sold_by, salesperson_id, notes,
            nota_fiscal_numero, nota_fiscal_url, spedy_invoice_status, spedy_invoice_number, spedy_invoice_pdf_url,
            sale_items (id, product_id, product_name, quantity, unit_price, total, kit_instance_id),
            pdv_customers (id, nome, telefone, email, cpf_cnpj, endereco_rua, endereco_numero, endereco_bairro, endereco_cidade, endereco_uf, endereco_cep, nivel_confianca)
          )
        `)
        .eq("company_id", selectedCompany.id)
        .neq("status", "cancelada")
        .order("created_at", { ascending: false });
      if (error) throw error;

      // Fetch store_orders for these deliveries to get kit_id and other details
      const orderNumbers = (dels || [])
        .map((d: any) => d.sales?.notes?.match(/Pedido Site #(\d+)/i)?.[1])
        .filter(Boolean);

      let storeOrdersMap: Record<string, any[]> = {};
      if (orderNumbers.length > 0) {
        const { data: soData } = await supabase
          .from("store_orders")
          .select("*")
          .in("order_number", orderNumbers)
          .eq("company_id", selectedCompany.id);
        
        if (soData) {
          soData.forEach((so: any) => {
            if (!storeOrdersMap[so.order_number]) storeOrdersMap[so.order_number] = [];
            storeOrdersMap[so.order_number].push(so);
          });
        }
      }

      // Resolve seller names: registered salespeople + user profiles
      const salespersonIds = [...new Set((dels || []).map((d: any) => d.sales?.salesperson_id).filter(Boolean))] as string[];
      const soldByIds = [...new Set((dels || []).map((d: any) => d.sales?.sold_by).filter(Boolean))] as string[];

      const salespeopleMap: Record<string, string> = {};
      if (salespersonIds.length > 0) {
        const { data: sps } = await supabase
          .from("company_salespeople")
          .select("id, nome")
          .in("id", salespersonIds);
        (sps || []).forEach((sp: any) => { salespeopleMap[sp.id] = sp.nome; });
      }

      const profilesMap: Record<string, string> = {};
      if (soldByIds.length > 0) {
        const { data: profs } = await supabase
          .from("profiles")
          .select("id, full_name")
          .in("id", soldByIds);
        (profs || []).forEach((p: any) => { profilesMap[p.id] = p.full_name; });
      }

      return (dels || []).map((d: any) => {
        const sale = d.sales || {};
        const customer = sale.pdv_customers || null;
        const orderNumber = sale.notes?.match(/Pedido Site #(\d+)/i)?.[1] || null;
        const matchingStoreOrders = orderNumber ? storeOrdersMap[orderNumber] : [];

        const items = (sale.sale_items || []).map((it: any) => {
          // Try to find matching store order item to get kit_id
          const matchingSO = matchingStoreOrders.find((so: any) => 
            so.product_id === it.product_id || so.produto_nome === it.product_name
          );

          return {
            id: it.id,
            product_id: it.product_id,
            produto_nome: it.product_name,
            quantidade: Number(it.quantity || 1),
            preco_unitario: Number(it.unit_price || 0),
            preco_total: Number(it.total || 0),
            kit_id: matchingSO?.kit_id || it.kit_id || null,
            kit_instance_id: it.kit_instance_id || null,
            preco_original: matchingSO?.preco_original || it.preco_original || null,
            desconto_valor: matchingSO?.desconto_valor || it.desconto_valor || 0,
            desconto_nome: matchingSO?.desconto_nome || it.desconto_nome || null,
            company_id: selectedCompany.id,
            customer_id: customer?.id || null,
            forma_entrega: d.forma_entrega,
            status: d.status,
            motivo_cancelamento: null,
            retirada_ordem_criada: false,
            comprovante_url: null,
            nota_fiscal_url: null,
          };
        });

        const vendedor = sale.salesperson_id
          ? salespeopleMap[sale.salesperson_id] || null
          : sale.sold_by
            ? profilesMap[sale.sold_by] || null
            : null;
        const customerDisplay = customer?.nome || sale.customer_name || null;
        const customerDocument = customer?.cpf_cnpj || sale.customer_document || null;

        return {
          key: d.id,
          sale_id: sale.id || null,
          order_number: orderNumber || (sale.sale_number ? String(sale.sale_number) : null),
          date: d.created_at,
          customer,
          customerDisplay,
          customerDocument,
          vendedor,
          items,
          totalPrice: Number(sale.total || 0),
          desconto_total: Number(sale.discount || 0),
          status: d.status,
          data_entregue: d.data_entregue || null,
          forma_pagamento: sale.payment_method || "pix",
          forma_entrega: d.forma_entrega || "entrega",
          parcelas: sale.parcelas || 1,
          observacao: d.observacoes || null,
          comprovante_url: null,
          nota_fiscal_numero: sale.nota_fiscal_numero || null,
          spedy_invoice_number: issuedSpedyInvoiceNumber(sale.spedy_invoice_status, sale.spedy_invoice_number),
          nota_fiscal_url: sale.nota_fiscal_url || null,
          spedy_invoice_pdf_url: sale.spedy_invoice_pdf_url || null,
        };
      });
    },
    enabled: !!selectedCompany?.id,
  });

  const { data: allProductsMap = {} } = useQuery({
    queryKey: ["all-logistics-products", deliveries],
    queryFn: async () => {
      if (!deliveries || deliveries.length === 0) return {};
      
      const productIds = new Set<string>();
      const kitIds = new Set<string>();
      
      deliveries.forEach((d: any) => {
        d.items.forEach((i: any) => {
          if (i.product_id) productIds.add(i.product_id);
          if (i.kit_id) kitIds.add(i.kit_id);
        });
      });

      // Also fetch kit component product IDs
      if (kitIds.size > 0) {
        const { data: kitComps } = await supabase
          .from("product_kit_items")
          .select("product_id")
          .in("kit_id", Array.from(kitIds));
        
        if (kitComps) {
          kitComps.forEach(kc => productIds.add(kc.product_id));
        }
      }

      if (productIds.size === 0) return {};
      
      const { data: products } = await supabase
        .from("products")
        .select("id, name, sku, image_url, price, category_id")
        .in("id", Array.from(productIds));
        
      const { data: images } = await supabase
        .from("product_images")
        .select("product_id, image_url")
        .in("product_id", Array.from(productIds));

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
    enabled: !!deliveries && deliveries.length > 0,
  });

  const filteredOrders = useMemo(() => {
    if (!deliveries) return [];
    if (!searchTerm) return deliveries;
    const term = searchTerm.toLowerCase();
    return deliveries.filter(
      (o) =>
        (o.customerDisplay || "").toLowerCase().includes(term) ||
        (o.customerDocument || "").toLowerCase().includes(term) ||
        (o.vendedor || "").toLowerCase().includes(term) ||
        String(o.order_number || "").includes(term)
    );
  }, [deliveries, searchTerm]);

  if (selectedOrder) {
    return (
      <LogisticaOrderDetail
        order={selectedOrder}
        productsMap={allProductsMap}
        onBack={() => setSelectedOrder(null)}
      />
    );
  }

  const formatCurrency = (v: number) =>
    v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

  const getStatusConfig = (status: string, formaEntrega?: string) => {
    const info = getDeliveryStatusInfo(status, (formaEntrega || "").toLowerCase() === "retirada");
    const classes: Record<string, string> = {
      pendente: "bg-amber-500/15 text-amber-400 border-amber-500/30",
      a_caminho: "bg-blue-500/15 text-blue-400 border-blue-500/30",
      entregue: "bg-green-500/15 text-green-400 border-green-500/30",
      cancelada: "bg-red-500/15 text-red-400 border-red-500/30",
    };
    return { label: info.label, className: classes[info.key] };
  };

  const formatDateShort = (d?: string | null) =>
    d
      ? new Date(d).toLocaleDateString("pt-BR", {
          day: "2-digit",
          month: "2-digit",
          hour: "2-digit",
          minute: "2-digit",
        })
      : "-";

  const renderOrderCard = (order: any) => {
    const statusConfig = getStatusConfig(order.status, order.forma_entrega);
    const nfNumero = order.nota_fiscal_numero || order.spedy_invoice_number || null;
    const totalItens = (order.items || []).reduce(
      (acc: number, it: any) => acc + Number(it.quantidade || 0),
      0
    );
    return (
      <Card
        key={order.key}
        className={cn(
          "cursor-pointer transition-all border",
          isDark
            ? "bg-[#0d1422] border-white/10 hover:border-white/20 hover:bg-[#111a2e]"
            : "bg-white border-slate-200 hover:border-blue-300 hover:shadow-md"
        )}
        onClick={() => setSelectedOrder(order)}
      >
        <CardContent className="p-4 space-y-3">
          <div className="flex items-center gap-3">
            <div className={cn(
              "w-10 h-10 rounded-full flex items-center justify-center flex-shrink-0",
              isDark ? "bg-blue-500/20" : "bg-blue-100"
            )}>
              <User className={cn("h-5 w-5", isDark ? "text-blue-400" : "text-blue-600")} />
            </div>
            <div className="min-w-0 flex-1">
              <p className={cn("font-bold truncate", theme.textPrimary)}>
                {order.customerDisplay || "Cliente não informado"}
              </p>
              <p className={cn("text-xs truncate", theme.textSecondary)}>
                {formatDateShort(order.date)}
              </p>
            </div>
            {order.order_number && (
              <span className={cn(
                "text-[11px] font-mono font-bold px-2 py-0.5 rounded shrink-0",
                isDark ? "bg-white/10 text-slate-300" : "bg-slate-100 text-slate-600"
              )}>
                #{order.order_number}
              </span>
            )}
          </div>

          <div className={cn("flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px]", theme.textSecondary)}>
            {order.vendedor && (
              <span className="inline-flex items-center gap-1">
                <User className="h-3 w-3 opacity-60" />
                {order.vendedor}
              </span>
            )}
            {totalItens > 0 && (
              <span className="inline-flex items-center gap-1">
                <Package className="h-3 w-3 opacity-60" />
                {totalItens} {totalItens === 1 ? "item" : "itens"}
              </span>
            )}
            {nfNumero && (
              <span className={cn(
                "inline-flex items-center gap-1 font-medium",
                isDark ? "text-emerald-400" : "text-emerald-600"
              )}>
                <FileText className="h-3 w-3" />
                NF {nfNumero}
              </span>
            )}
          </div>

          <div className={cn("h-px w-full", isDark ? "bg-white/5" : "bg-slate-200")} />

          <div className="flex items-center justify-between gap-2">
            <Badge variant="outline" className={cn("border", statusConfig.className)}>
              {statusConfig.label}
            </Badge>
            <span className={cn("font-bold", theme.textPrimary)}>
              {formatCurrency(order.totalPrice)}
            </span>
          </div>
        </CardContent>
      </Card>
    );
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h1 className={cn("text-2xl font-bold", theme.textPrimary)}>Logística</h1>
      </div>

      <Tabs defaultValue="vendas" className="space-y-4">
        <ReorderableTabsList groupKey="ClienteLogistica" className={cn(
          "bg-transparent border-b w-full justify-start rounded-none h-auto p-0",
          isDark ? "border-white/10" : "border-slate-200"
        )}>
          <TabsTrigger
            value="vendas"
            className={cn(
              "gap-2 rounded-none border-b-2 border-transparent data-[state=active]:border-blue-500 data-[state=active]:bg-transparent data-[state=active]:shadow-none px-4 py-2 relative",
              isDark ? "data-[state=active]:text-blue-400" : "data-[state=active]:text-blue-600"
            )}
          >
            <Truck className="h-4 w-4" />
            Vendas
            {deliveries?.some((d: any) => !["entregue", "cancelada"].includes(normalizeDeliveryStatus(d.status))) && (
              <span className="absolute top-1 right-1 flex h-2 w-2">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-red-400 opacity-75"></span>
                <span className="relative inline-flex rounded-full h-2 w-2 bg-red-500"></span>
              </span>
            )}
          </TabsTrigger>
          <TabsTrigger
            value="compras"
            className={cn(
              "gap-2 rounded-none border-b-2 border-transparent data-[state=active]:border-blue-500 data-[state=active]:bg-transparent data-[state=active]:shadow-none px-4 py-2",
              isDark ? "data-[state=active]:text-blue-400" : "data-[state=active]:text-blue-600"
            )}
          >
            <ShoppingCart className="h-4 w-4" />
            Compras
          </TabsTrigger>
        </ReorderableTabsList>

        <div className="relative">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input
            placeholder="Buscar por cliente, pedido ou documento..."
            className={cn(
              "pl-9 h-11",
              isDark ? "bg-[#0d1422] border-white/10" : ""
            )}
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
          />
        </div>

        <TabsContent value="vendas" className="mt-0">
          {isLoading ? (
            <p className={cn("text-center py-10", theme.textSecondary)}>Carregando...</p>
          ) : filteredOrders.length === 0 ? (
            <div className={cn("text-center py-12", theme.textSecondary)}>
              <Package className="h-12 w-12 mx-auto mb-3 opacity-30" />
              <p>Nenhuma venda encontrada</p>
            </div>
          ) : (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {filteredOrders.map(renderOrderCard)}
            </div>
          )}
        </TabsContent>

        <TabsContent value="compras" className="mt-0">
          <div className={cn("text-center py-12", theme.textSecondary)}>
            <ShoppingCart className="h-12 w-12 mx-auto mb-3 opacity-30" />
            <p>Nenhuma compra registrada</p>
          </div>
        </TabsContent>
      </Tabs>
    </div>
  );
};

export default ClienteLogistica;
