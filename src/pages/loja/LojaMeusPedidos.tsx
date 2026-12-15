import { useState, useEffect } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import StoreLoginDialog, { StoreCustomerSession } from "@/components/loja/StoreLoginDialog";
import CustomerLevelBadge from "@/components/loja/CustomerLevelBadge";
import PickupCustomerDataDialog from "@/components/loja/PickupCustomerDataDialog";
import { extractTrustConfig } from "@/lib/trust-levels";
import {
  ChevronLeft,
  Package,
  Clock,
  CheckCircle,
  XCircle,
  ShoppingCart,
  LogIn,
  LogOut,
  Loader2,
  FileText,
  CreditCard,
  Calendar,
  ChevronDown,
  ChevronUp,
  Truck,
  Download,
  Image as ImageIcon,
  User,
  Phone,
  Mail,
  MapPin,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import * as XLSX from "xlsx";

const formatPrice = (v: number) =>
  v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

const extractInvoiceUrl = (text?: string | null) => {
  if (!text) return null;
  const match = text.match(/https?:\/\/[^\s"')]+/i);
  return match?.[0] || null;
};

const sanitizeObservation = (text?: string | null) => {
  if (!text) return null;
  return text
    .replace(/\s*\|\s*Anexo:\s*https?:\/\/[^\s"')]+/i, "")
    .replace(/https?:\/\/[^\s"')]+/gi, "")
    .replace(/\s{2,}/g, " ")
    .trim() || null;
};

const formatDate = (d: string) =>
  new Date(d).toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" });

const formatDateShort = (d: string) =>
  new Date(d).toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit", year: "numeric" });

const STATUS_MAP: Record<string, { label: string; color: string; icon: React.ElementType }> = {
  pendente: { label: "Pendente", color: "#f59e0b", icon: Clock },
  confirmado: { label: "Confirmado", color: "#3b82f6", icon: CheckCircle },
  nf_emitida: { label: "NF Emitida", color: "#0ea5e9", icon: FileText },
  processando: { label: "Processando", color: "#8b5cf6", icon: Package },
  enviado: { label: "Enviado", color: "#06b6d4", icon: Truck },
  entregue: { label: "Entregue", color: "#22c55e", icon: CheckCircle },
  cancelado: { label: "Cancelado", color: "#ef4444", icon: XCircle },
};

const getPaymentLabel = (method: string) => {
  const map: Record<string, string> = {
    pix: "Pix",
    dinheiro: "Dinheiro",
    cartao_credito: "Cartão de Crédito",
    cartao_debito: "Cartão de Débito",
    boleto: "Boleto",
    financiamento: "Financiamento",
  };
  return map[method] || method;
};

interface LojaMeusPedidosProps {
  embedded?: boolean;
}

const LojaMeusPedidos = ({ embedded = false }: LojaMeusPedidosProps = {}) => {
  const { slug } = useParams<{ slug: string }>();
  const navigate = useNavigate();

  const queryClient = useQueryClient();
  const [showLoginDialog, setShowLoginDialog] = useState(false);
  const [customerSession, setCustomerSession] = useState<StoreCustomerSession | null>(null);
  const [expandedOrder, setExpandedOrder] = useState<string | null>(null);
  const [pickupDialogOrder, setPickupDialogOrder] = useState<string | null>(null);

  const { data: store } = useQuery({
    queryKey: ["public-store", slug],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("company_store_config")
        .select("*")
        .eq("slug", slug!)
        .eq("ativo", true)
        .maybeSingle();
      if (error) throw error;
      return data as any;
    },
    enabled: !!slug,
  });

  const companyId = store?.company_id;
  const primary = store?.cor_primaria || "#0ea5e9";

  const { data: expedicaoConfig } = useQuery({
    queryKey: ["expedicao-config-loja", companyId],
    queryFn: async () => {
      if (!companyId) return null;
      const { data } = await supabase
        .from("companies")
        .select("configuracoes")
        .eq("id", companyId)
        .maybeSingle();
      const cfg = (data?.configuracoes as any)?.expedicao_config || {};
      return {
        prazo_separacao_horas: cfg.prazo_separacao_horas ?? 24,
        prazo_despacho_horas: cfg.prazo_despacho_horas ?? 48,
        prazo_entrega_dias: cfg.prazo_entrega_dias ?? 5,
        prazo_retirada_dias: cfg.prazo_retirada_dias ?? 7,
      };
    },
    enabled: !!companyId,
  });

  const { data: companyConfig } = useQuery({
    queryKey: ["store-company-config", companyId],
    queryFn: async () => {
      const { data } = await supabase
        .from("companies")
        .select("configuracoes")
        .eq("id", companyId!)
        .single();
      const cfg = data?.configuracoes as Record<string, any> | null;
      return {
        trustConfig: extractTrustConfig(data?.configuracoes),
        taxaBoletoPercent: cfg?.pdv_taxa_boleto ?? 1,
      };
    },
    enabled: !!companyId,
  });
  const trustConfig = companyConfig?.trustConfig;
  const taxaBoletoPercent = companyConfig?.taxaBoletoPercent ?? 1;
  useEffect(() => {
    if (!companyId) return;
    const saved = localStorage.getItem(`store_session_${companyId}`);
    if (saved) {
      try { setCustomerSession(JSON.parse(saved)); } catch { }
    }
  }, [companyId]);

  const handleLogout = () => {
    if (companyId) localStorage.removeItem(`store_session_${companyId}`);
    setCustomerSession(null);
  };

  // Fetch orders
  const { data: orders = [], isLoading: ordersLoading } = useQuery({
    queryKey: ["store-my-orders", companyId, customerSession?.customer_id],
    queryFn: async () => {
      const { data, error } = await supabase
        .rpc("get_store_customer_orders", {
          p_company_id: companyId!,
          p_customer_id: customerSession!.customer_id,
        });
      if (error) throw error;
      return (data as any[]) || [];
    },
    enabled: !!companyId && !!customerSession?.customer_id,
  });

  // Fetch product images for all product_ids in orders
  const productIds = [...new Set(orders.filter(o => o.product_id).map(o => o.product_id!))];
  const { data: productImages = [] } = useQuery({
    queryKey: ["store-order-product-images", productIds],
    queryFn: async () => {
      if (!productIds.length) return [];
      const { data } = await supabase
        .from("product_images")
        .select("product_id, image_url, sort_order")
        .in("product_id", productIds)
        .order("sort_order", { ascending: true });
      return data || [];
    },
    enabled: productIds.length > 0,
  });

  // Fetch products for fallback image_url
  const { data: productsData = [] } = useQuery({
    queryKey: ["store-order-products", productIds],
    queryFn: async () => {
      if (!productIds.length) return [];
      const { data } = await supabase
        .from("products")
        .select("id, name, image_url, sku")
        .in("id", productIds);
      return data || [];
    },
    enabled: productIds.length > 0,
  });

  // Fetch customer details
  const { data: customerData } = useQuery({
    queryKey: ["store-customer-detail", customerSession?.customer_id],
    queryFn: async () => {
      const { data } = await supabase
        .from("pdv_customers")
        .select("*")
        .eq("id", customerSession!.customer_id)
        .maybeSingle();
      return data;
    },
    enabled: !!customerSession?.customer_id,
  });

  // Fetch vendor names
  const vendorIds = [...new Set(orders.filter(o => o.vendedor_id).map(o => o.vendedor_id!))];
  const { data: vendorsData = [] } = useQuery({
    queryKey: ["store-order-vendors", vendorIds],
    queryFn: async () => {
      if (!vendorIds.length) return [];
      const { data } = await supabase
        .from("company_members")
        .select("id, nome")
        .in("id", vendorIds);
      return data || [];
    },
    enabled: vendorIds.length > 0,
  });

  const getProductImage = (productId: string | null) => {
    if (!productId) return null;
    const img = productImages.find(i => i.product_id === productId);
    if (img) return img.image_url;
    const prod = productsData.find(p => p.id === productId);
    return prod?.image_url || null;
  };

  const getVendorName = (vendorId: string | null) => {
    if (!vendorId) return null;
    return vendorsData.find(v => v.id === vendorId)?.nome || null;
  };

  // Group orders
  const groupedOrders = (() => {
    if (!orders.length) return [];
    const groups: { key: string; date: string; items: typeof orders; totalPrice: number; status: string; paymentMethod: string; parcelas: number; observacao: string | null; notaFiscalUrl: string | null; notaFiscalNumero: string | null; vendedorId: string | null; formaEntrega: string | null; orderNumber: string | null; pickupDataSubmitted: boolean }[] = [];
    let currentGroup: typeof orders = [];
    let lastTime = 0;

    const pushGroup = (group: typeof orders) => {
      const total = group.reduce((s, o) => s + (o.preco_total || 0), 0);
      groups.push({
        key: group[0].id,
        date: group[0].created_at,
        items: group,
        totalPrice: total,
        status: group[0].status || "pendente",
        paymentMethod: group[0].forma_pagamento || "pix",
        parcelas: group[0].parcelas || 1,
        observacao: sanitizeObservation(group[0].observacao || null),
        notaFiscalUrl: (group[0] as any).nota_fiscal_url || extractInvoiceUrl(group[0].observacao || null),
        notaFiscalNumero: (group[0] as any).nota_fiscal_numero || null,
        vendedorId: group[0].vendedor_id || null,
        formaEntrega: (group[0] as any).forma_entrega || null,
        orderNumber: (group[0] as any).order_number || null,
        pickupDataSubmitted: Boolean((group[0] as any).retirada_dados_preenchidos_em),
      });
    };

    for (const order of orders) {
      const orderTime = new Date(order.created_at).getTime();
      if (currentGroup.length === 0 || Math.abs(orderTime - lastTime) < 5000) {
        currentGroup.push(order);
      } else {
        pushGroup(currentGroup);
        currentGroup = [order];
      }
      lastTime = orderTime;
    }
    if (currentGroup.length > 0) pushGroup(currentGroup);
    return groups;
  })();

  const getStatusInfo = (status: string) => STATUS_MAP[status] || STATUS_MAP.pendente;

  // Excel export
  const handleExportExcel = (group: typeof groupedOrders[0]) => {
    const wb = XLSX.utils.book_new();

    // Header info
    const headerRows: any[][] = [
      ["COTAÇÃO / PEDIDO"],
      [],
      ["Loja", store?.nome_loja || ""],
      ["Data do Pedido", formatDateShort(group.date)],
      ["Status", getStatusInfo(group.status).label],
      [],
      ["DADOS DO CLIENTE"],
      ["Nome", customerData?.nome || customerSession?.nome || ""],
      ["CPF/CNPJ", customerData?.cpf_cnpj || ""],
      ["Email", customerData?.email || ""],
      ["Telefone", customerData?.telefone || ""],
      ["Categoria", customerData?.categoria || ""],
      ["Endereço", [
        customerData?.endereco_rua,
        customerData?.endereco_numero ? `Nº ${customerData.endereco_numero}` : "",
        customerData?.endereco_complemento,
        customerData?.endereco_bairro,
        customerData?.endereco_cidade,
        customerData?.endereco_uf,
        customerData?.endereco_cep ? `CEP: ${customerData.endereco_cep}` : "",
      ].filter(Boolean).join(", ") || ""],
      [],
      ["ITENS DO PEDIDO"],
      ["#", "Produto", "SKU", "Qtd", "Preço Unit.", "Total"],
    ];

    group.items.forEach((item, idx) => {
      const prod = productsData.find(p => p.id === item.product_id);
      headerRows.push([
        idx + 1,
        item.produto_nome,
        prod?.sku || "",
        item.quantidade,
        item.preco_unitario,
        item.preco_total,
      ]);
    });

    headerRows.push([]);
    headerRows.push(["", "", "", "", "TOTAL", group.totalPrice]);
    headerRows.push([]);
    headerRows.push(["PAGAMENTO"]);
    headerRows.push(["Forma", getPaymentLabel(group.paymentMethod)]);
    if (group.parcelas > 1) {
      headerRows.push(["Parcelas", `${group.parcelas}x de ${formatPrice(group.totalPrice / group.parcelas)}`]);
    }
    const vendorName = getVendorName(group.vendedorId);
    if (vendorName) {
      headerRows.push(["Vendedor", vendorName]);
    }
    if (group.observacao) {
      headerRows.push(["Observação", group.observacao]);
    }
    if (group.notaFiscalUrl) {
      headerRows.push(["Nota Fiscal", group.notaFiscalUrl]);
    }

    const ws = XLSX.utils.aoa_to_sheet(headerRows);

    // Column widths
    ws["!cols"] = [
      { wch: 5 },
      { wch: 40 },
      { wch: 15 },
      { wch: 8 },
      { wch: 15 },
      { wch: 15 },
    ];

    XLSX.utils.book_append_sheet(wb, ws, "Pedido");
    XLSX.writeFile(wb, `pedido_${formatDateShort(group.date).replace(/\//g, "-")}_${customerData?.nome?.split(" ")[0] || "cliente"}.xlsx`);
  };

  return (
    <div className={embedded ? "" : "min-h-screen bg-slate-50"}>
      {/* Header (hidden when embedded inside parent shell) */}
      {!embedded && (
        <header className="sticky top-0 z-50 shadow-md" style={{ backgroundColor: primary }}>
          <div className="max-w-4xl mx-auto px-4 py-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <button onClick={() => navigate(`/loja/${slug}`)} className="text-white/80 hover:text-white transition-colors">
                  <ChevronLeft className="h-5 w-5" />
                </button>
                {store?.logo_url ? (
                  <img src={store.logo_url} alt={store?.nome_loja} className="h-8 w-auto max-w-[100px] object-contain" />
                ) : (
                  <span className="text-white font-bold text-lg">{store?.nome_loja}</span>
                )}
              </div>
              <div className="flex items-center gap-3">
                <button onClick={() => navigate(`/loja/${slug}/carrinho`)} className="text-white/80 hover:text-white transition-colors" title="Carrinho">
                  <ShoppingCart className="h-5 w-5" />
                </button>
                {customerSession ? (
                  <div className="flex items-center gap-2">
                    <CustomerLevelBadge nivel={customerSession.nivel_confianca} config={trustConfig} />
                    <span className="text-white/80 text-xs hidden sm:inline truncate max-w-[100px]">{customerSession.nome}</span>
                    <button onClick={handleLogout} className="text-white/60 hover:text-white transition-colors" title="Sair">
                      <LogOut className="h-4 w-4" />
                    </button>
                  </div>
                ) : (
                  <button onClick={() => setShowLoginDialog(true)} className="flex items-center gap-1.5 text-white/80 hover:text-white text-xs font-medium transition-colors">
                    <LogIn className="h-4 w-4" />
                    <span className="hidden sm:inline">Entrar</span>
                  </button>
                )}
              </div>
            </div>
          </div>
        </header>
      )}

      <div className="max-w-4xl mx-auto px-4 py-6">
        <h1 className="text-xl font-bold text-slate-800 mb-1 flex items-center gap-2">
          <Package className="h-5 w-5" style={{ color: primary }} />
          Meus Pedidos
        </h1>
        <p className="text-sm text-slate-500 mb-6">Acompanhe o status dos seus pedidos</p>

        {!customerSession ? (
          <div className="bg-white rounded-xl shadow-sm border border-slate-100 p-10 text-center">
            <LogIn className="h-10 w-10 mx-auto text-slate-300 mb-3" />
            <h2 className="text-lg font-semibold text-slate-700 mb-2">Faça login para ver seus pedidos</h2>
            <p className="text-sm text-slate-500 mb-4">Entre com sua conta de cliente para acompanhar seus pedidos.</p>
            <button onClick={() => setShowLoginDialog(true)} className="px-6 py-2.5 rounded-lg text-white font-medium text-sm hover:opacity-90" style={{ backgroundColor: primary }}>
              Entrar
            </button>
          </div>
        ) : ordersLoading ? (
          <div className="flex items-center justify-center py-20">
            <Loader2 className="h-8 w-8 animate-spin text-slate-400" />
          </div>
        ) : groupedOrders.length === 0 ? (
          <div className="bg-white rounded-xl shadow-sm border border-slate-100 p-10 text-center">
            <Package className="h-10 w-10 mx-auto text-slate-300 mb-3" />
            <h2 className="text-lg font-semibold text-slate-700 mb-2">Nenhum pedido encontrado</h2>
            <p className="text-sm text-slate-500 mb-4">Você ainda não fez nenhum pedido nesta loja.</p>
            <button onClick={() => navigate(`/loja/${slug}`)} className="px-6 py-2.5 rounded-lg text-white font-medium text-sm hover:opacity-90" style={{ backgroundColor: primary }}>
              Explorar Produtos
            </button>
          </div>
        ) : (
          <div className="space-y-4">
            {groupedOrders.map((group) => {
              const statusInfo = getStatusInfo(group.status);
              const StatusIcon = statusInfo.icon;
              const isExpanded = expandedOrder === group.key;
              const vendorName = getVendorName(group.vendedorId);

              return (
                <div key={group.key} className="bg-white rounded-xl shadow-sm border border-slate-100 overflow-hidden">
                  {/* Order header */}
                  <button
                    onClick={() => setExpandedOrder(isExpanded ? null : group.key)}
                    className="w-full p-4 flex items-center justify-between hover:bg-slate-50/50 transition-colors"
                  >
                    <div className="flex items-center gap-3 text-left min-w-0">
                      {/* Thumbnail of first product */}
                      {(() => {
                        const firstImg = getProductImage(group.items[0]?.product_id);
                        return firstImg ? (
                          <img src={firstImg} alt="" className="w-12 h-12 rounded-lg object-cover border border-slate-200 shrink-0" />
                        ) : (
                          <div className="w-12 h-12 rounded-lg bg-slate-100 flex items-center justify-center shrink-0">
                            <ImageIcon className="h-5 w-5 text-slate-300" />
                          </div>
                        );
                      })()}
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          {group.items[0]?.order_number && (
                            <span className="text-[10px] font-mono font-bold px-1.5 py-0.5 rounded bg-slate-100 text-slate-500">
                              #{group.items[0].order_number}
                            </span>
                          )}
                          <span className="text-sm font-semibold text-slate-800">
                            {group.items.length === 1
                              ? group.items[0].produto_nome
                              : `${group.items.length} itens`}
                          </span>
                          <Badge
                            className="text-[10px] px-2 py-0 font-medium border-0"
                            style={{ backgroundColor: `${statusInfo.color}20`, color: statusInfo.color }}
                          >
                            {statusInfo.label}
                          </Badge>
                        </div>
                        <div className="flex items-center gap-3 text-xs text-slate-500 mt-0.5">
                          <span className="flex items-center gap-1">
                            <Calendar className="h-3 w-3" />
                            {formatDate(group.date)}
                          </span>
                          <span className="font-medium" style={{ color: primary }}>
                            {formatPrice(group.totalPrice)}
                          </span>
                        </div>
                      </div>
                    </div>
                    <div className="shrink-0 text-slate-400">
                      {isExpanded ? <ChevronUp className="h-5 w-5" /> : <ChevronDown className="h-5 w-5" />}
                    </div>
                  </button>

                  {/* Expanded details */}
                  {isExpanded && (
                    <div className="border-t border-slate-100 px-4 pb-4">
                      {/* Pickup data CTA banner */}
                      {group.formaEntrega?.toLowerCase() === "retirada"
                        && group.status === "nf_emitida"
                        && !group.pickupDataSubmitted
                        && group.orderNumber && (
                        <div className="mt-4 rounded-xl border-2 border-amber-300 bg-gradient-to-br from-amber-50 to-yellow-50 p-4 shadow-sm">
                          <div className="flex items-start gap-3">
                            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-amber-400 text-white">
                              <FileText className="h-5 w-5" />
                            </div>
                            <div className="min-w-0 flex-1">
                              <h4 className="text-sm font-bold text-amber-900">Informe os dados de retirada</h4>
                              <p className="mt-0.5 text-xs text-amber-800/90">
                                Sua nota fiscal foi emitida! Para o armazém liberar a mercadoria, precisamos saber quem vai retirar.
                              </p>
                              <button
                                onClick={() => setPickupDialogOrder(group.orderNumber)}
                                className="mt-3 inline-flex items-center gap-1.5 rounded-lg bg-amber-500 px-4 py-2 text-xs font-semibold text-white shadow-sm hover:bg-amber-600 transition-colors"
                              >
                                <User className="h-3.5 w-3.5" />
                                Informar dados agora
                              </button>
                            </div>
                          </div>
                        </div>
                      )}

                      {/* Pickup data submitted confirmation + deadlines */}
                      {group.formaEntrega?.toLowerCase() === "retirada" && group.pickupDataSubmitted && (
                        <div className="mt-4 space-y-2">
                          <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 flex items-start gap-2.5">
                            <CheckCircle className="h-4 w-4 shrink-0 text-emerald-600 mt-0.5" />
                            <div className="text-xs text-emerald-800">
                              <p className="font-semibold">Dados de retirada enviados</p>
                              <p className="text-emerald-700/85 mt-0.5">O armazém foi notificado e está preparando a liberação.</p>
                            </div>
                          </div>
                          {expedicaoConfig && (
                            <div className="rounded-xl border border-sky-200 bg-sky-50 p-3">
                              <div className="flex items-center gap-2 mb-2">
                                <Clock className="h-4 w-4 text-sky-600" />
                                <p className="text-xs font-semibold text-sky-800">Prazos do seu pedido</p>
                              </div>
                              <ul className="text-[11px] text-sky-900/85 space-y-1 pl-1">
                                <li>📦 Separação em até <strong>{expedicaoConfig.prazo_separacao_horas}h</strong></li>
                                <li>🚚 Liberação para retirada em até <strong>{expedicaoConfig.prazo_despacho_horas}h</strong></li>
                                <li>⏰ Você tem <strong>{expedicaoConfig.prazo_retirada_dias} dias</strong> para retirar a mercadoria</li>
                              </ul>
                            </div>
                          )}
                        </div>
                      )}

                      {/* Delivery deadlines for non-pickup orders */}
                      {group.formaEntrega?.toLowerCase() !== "retirada"
                        && expedicaoConfig
                        && ["confirmado", "nf_emitida", "processando", "enviado"].includes(group.status) && (
                        <div className="mt-4 rounded-xl border border-sky-200 bg-sky-50 p-3">
                          <div className="flex items-center gap-2 mb-2">
                            <Clock className="h-4 w-4 text-sky-600" />
                            <p className="text-xs font-semibold text-sky-800">Prazos do seu pedido</p>
                          </div>
                          <ul className="text-[11px] text-sky-900/85 space-y-1 pl-1">
                            <li>📦 Separação em até <strong>{expedicaoConfig.prazo_separacao_horas}h</strong></li>
                            <li>🚚 Despacho em até <strong>{expedicaoConfig.prazo_despacho_horas}h</strong></li>
                            <li>📬 Entrega estimada em até <strong>{expedicaoConfig.prazo_entrega_dias} dias</strong> após o despacho</li>
                          </ul>
                        </div>
                      )}

                      {/* Status timeline */}
                      <div className="py-4">
                        <h3 className="text-xs font-semibold text-slate-600 uppercase tracking-wider mb-3">Acompanhamento</h3>
                        <div className="flex items-center gap-1">
                          {(() => {
                            const isRetirada = group.formaEntrega?.toLowerCase() === "retirada";
                            const steps = isRetirada
                              ? ["pendente", "confirmado", "nf_emitida", "processando", "entregue"]
                              : ["pendente", "confirmado", "nf_emitida", "processando", "enviado", "entregue"];
                            const stepLabels: Record<string, string> = {
                              ...Object.fromEntries(Object.entries(STATUS_MAP).map(([k, v]) => [k, v.label])),
                              ...(isRetirada ? { processando: "Em Separação", entregue: "Retirado" } : {}),
                            };
                            // Status alias: when "enviado" arrives in pickup flow, treat as completed up to processando
                            const normalizedStatus = isRetirada && group.status === "enviado" ? "processando" : group.status;
                            const currentIdx = steps.indexOf(normalizedStatus);

                            return steps.map((step, i, arr) => {
                              const stepInfo = STATUS_MAP[step];
                              const stepIdx = i;
                              const isCompleted = group.status !== "cancelado" && stepIdx <= currentIdx;
                              const isCurrent = stepIdx === currentIdx && group.status !== "cancelado";

                              return (
                                <div key={step} className="flex items-center gap-1 flex-1">
                                  <div className="flex flex-col items-center flex-1">
                                    <div
                                      className={`w-7 h-7 rounded-full flex items-center justify-center transition-all ${isCompleted ? "shadow-sm" : "border-2 border-slate-200"} ${isCurrent ? "ring-2 ring-offset-1" : ""}`}
                                      style={{
                                        backgroundColor: isCompleted ? stepInfo.color : "white",
                                        ...(isCurrent ? { boxShadow: `0 0 0 2px white, 0 0 0 4px ${stepInfo.color}` } : {}),
                                      }}
                                    >
                                      {isCompleted ? (
                                        <CheckCircle className="h-3.5 w-3.5 text-white" />
                                      ) : (
                                        <div className="w-2 h-2 rounded-full bg-slate-300" />
                                      )}
                                    </div>
                                    <span className={`text-[10px] mt-1 text-center leading-tight ${isCompleted ? "font-medium text-slate-700" : "text-slate-400"}`}>
                                      {stepLabels[step] || stepInfo.label}
                                    </span>
                                  </div>
                                  {i < arr.length - 1 && (
                                    <div
                                      className="h-0.5 w-full mt-[-14px]"
                                      style={{ backgroundColor: isCompleted && stepIdx < currentIdx ? stepInfo.color : "#e2e8f0" }}
                                    />
                                  )}
                                </div>
                              );
                            });
                          })()}
                        </div>
                        {group.status === "cancelado" && (
                          <div className="mt-3 px-3 py-2 bg-red-50 rounded-lg text-xs text-red-600 flex items-center gap-2">
                            <XCircle className="h-4 w-4 shrink-0" />
                            <span>
                              Pedido cancelado
                              {group.items[0]?.motivo_cancelamento && `: ${group.items[0].motivo_cancelamento}`}
                            </span>
                          </div>
                        )}
                      </div>

                      {/* Items with images */}
                      <div className="space-y-2">
                        <h3 className="text-xs font-semibold text-slate-600 uppercase tracking-wider">Itens do Pedido</h3>
                        {group.items.map((item) => {
                          const imgUrl = getProductImage(item.product_id);
                          const prod = productsData.find(p => p.id === item.product_id);
                          return (
                            <div key={item.id} className="flex items-center gap-3 py-3 px-3 bg-slate-50 rounded-lg">
                              {imgUrl ? (
                                <img src={imgUrl} alt={item.produto_nome} className="w-14 h-14 rounded-lg object-cover border border-slate-200 shrink-0" />
                              ) : (
                                <div className="w-14 h-14 rounded-lg bg-slate-200 flex items-center justify-center shrink-0">
                                  <ImageIcon className="h-5 w-5 text-slate-400" />
                                </div>
                              )}
                              <div className="min-w-0 flex-1">
                                <p className="text-sm font-medium text-slate-700 truncate">{item.produto_nome}</p>
                                {prod?.sku && (
                                  <p className="text-[10px] text-slate-400">SKU: {prod.sku}</p>
                                )}
                                <p className="text-xs text-slate-500">
                                  {item.quantidade}x {formatPrice(item.preco_unitario)}
                                  {(item as any).desconto_valor > 0 && (item as any).preco_original && (
                                    <span className="ml-1 text-slate-400 line-through">{formatPrice((item as any).preco_original)}</span>
                                  )}
                                </p>
                                {(item as any).desconto_valor > 0 && (item as any).desconto_nome && (
                                  <p className="text-[10px] text-emerald-600 font-medium">
                                    🏷️ {(item as any).desconto_nome} (-{formatPrice((item as any).desconto_valor * item.quantidade)})
                                  </p>
                                )}
                              </div>
                              <span className="text-sm font-semibold text-slate-800 shrink-0">
                                {formatPrice(item.preco_total)}
                              </span>
                            </div>
                          );
                        })}
                      </div>

                      {/* Vendor info */}
                      {vendorName && (
                        <div className="mt-3 pt-3 border-t border-slate-100 flex items-center gap-2 text-sm text-slate-600">
                          <User className="h-4 w-4 text-slate-400" />
                          <span>Vendedor: <strong className="text-slate-700">{vendorName}</strong></span>
                        </div>
                      )}

                      {group.observacao && (
                        <div className="mt-2 px-3 py-2 bg-amber-50 rounded-lg text-xs text-amber-700">
                          <strong>Obs:</strong> {group.observacao}
                        </div>
                      )}

                      {group.notaFiscalUrl && (
                        <a
                          href={group.notaFiscalUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="mt-2 inline-flex items-center gap-1.5 text-xs font-medium hover:underline"
                          style={{ color: primary }}
                        >
                          <FileText className="h-3.5 w-3.5" />
                          Ver nota fiscal {group.notaFiscalNumero ? `#${group.notaFiscalNumero}` : ""}
                        </a>
                      )}

                      {/* Customer info summary */}
                      {customerData && (
                        <div className="mt-3 pt-3 border-t border-slate-100">
                          <h3 className="text-xs font-semibold text-slate-600 uppercase tracking-wider mb-2">Dados do Cliente</h3>
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 text-xs text-slate-600">
                            <div className="flex items-center gap-1.5">
                              <User className="h-3.5 w-3.5 text-slate-400" />
                              <span>{customerData.nome}</span>
                            </div>
                            {customerData.cpf_cnpj && (
                              <div className="flex items-center gap-1.5">
                                <FileText className="h-3.5 w-3.5 text-slate-400" />
                                <span>{customerData.cpf_cnpj}</span>
                              </div>
                            )}
                            {customerData.email && (
                              <div className="flex items-center gap-1.5">
                                <Mail className="h-3.5 w-3.5 text-slate-400" />
                                <span>{customerData.email}</span>
                              </div>
                            )}
                            {customerData.telefone && (
                              <div className="flex items-center gap-1.5">
                                <Phone className="h-3.5 w-3.5 text-slate-400" />
                                <span>{customerData.telefone}</span>
                              </div>
                            )}
                            {customerData.endereco_cidade && (
                              <div className="flex items-center gap-1.5 sm:col-span-2">
                                <MapPin className="h-3.5 w-3.5 text-slate-400 shrink-0" />
                                <span>
                                  {[
                                    customerData.endereco_rua,
                                    customerData.endereco_numero ? `Nº ${customerData.endereco_numero}` : "",
                                    customerData.endereco_bairro,
                                    customerData.endereco_cidade,
                                    customerData.endereco_uf,
                                    customerData.endereco_cep ? `CEP: ${customerData.endereco_cep}` : "",
                                  ].filter(Boolean).join(", ")}
                                </span>
                              </div>
                            )}
                          </div>
                        </div>
                      )}

                      {/* Payment info */}
                      <div className="mt-3 pt-3 border-t border-slate-100">
                        {(() => {
                          const isBoleto = group.paymentMethod === "boleto";
                          const itemsSubtotal = group.items.reduce((s, o) => s + (o.preco_unitario * o.quantidade), 0);
                          const totalOriginal = group.items.reduce((s, o) => s + (((o as any).preco_original || o.preco_unitario) * o.quantidade), 0);
                          const totalDiscountAmt = totalOriginal - itemsSubtotal;
                          const boletoFee = isBoleto ? itemsSubtotal * (taxaBoletoPercent / 100) : 0;
                          const displayTotal = itemsSubtotal + boletoFee;
                          return (
                            <>
                              {totalDiscountAmt > 0 && (
                                <div className="flex items-center justify-between text-xs text-slate-500 mb-1">
                                  <span className="text-slate-400 line-through">Valor original: {formatPrice(totalOriginal)}</span>
                                  <span className="text-emerald-600 font-medium">Economia: -{formatPrice(totalDiscountAmt)}</span>
                                </div>
                              )}
                              {isBoleto && (
                                <div className="flex items-center justify-between text-xs text-slate-500 mb-1">
                                  <span>Subtotal: {formatPrice(itemsSubtotal)}</span>
                                  <span className="text-amber-600">Taxa Boleto ({taxaBoletoPercent}%): + {formatPrice(boletoFee)}</span>
                                </div>
                              )}
                              <div className="flex items-center justify-between text-sm">
                                <div className="flex items-center gap-2 text-slate-600">
                                  <CreditCard className="h-4 w-4" />
                                  <span>{getPaymentLabel(group.paymentMethod)}</span>
                                  {group.parcelas > 1 && (
                                    <span className="text-xs text-slate-500">({group.parcelas}x de {formatPrice(displayTotal / group.parcelas)})</span>
                                  )}
                                </div>
                                <span className="font-bold text-slate-800">{formatPrice(displayTotal)}</span>
                              </div>
                            </>
                          );
                        })()}
                        {group.items[0]?.comprovante_url && (
                          <div className="flex flex-col gap-1 mt-2">
                            {group.items[0].comprovante_url
                              .split(/\r?\n/)
                              .map((u: string) => u.trim())
                              .filter(Boolean)
                              .map((url: string, i: number, arr: string[]) => (
                                <a
                                  key={url}
                                  href={url}
                                  target="_blank"
                                  rel="noopener"
                                  onClick={async (e) => {
                                    e.preventDefault();
                                    const { resolveStorageUrl } = await import("@/lib/storage-urls");
                                    const signed = await resolveStorageUrl(url, "order-receipts");
                                    window.open(signed || url, "_blank", "noopener");
                                  }}
                                  className="flex items-center gap-1.5 text-xs hover:underline"
                                  style={{ color: primary }}
                                >
                                  <FileText className="h-3.5 w-3.5" />
                                  {arr.length > 1 ? `Ver comprovante ${i + 1}` : "Ver comprovante"}
                                </a>
                              ))}
                          </div>
                        )}
                      </div>

                      {/* Export button */}
                      <div className="mt-4">
                        <button
                          onClick={() => handleExportExcel(group)}
                          className="w-full flex items-center justify-center gap-2 py-2.5 rounded-lg text-white text-sm font-medium hover:opacity-90 transition-opacity"
                          style={{ backgroundColor: primary }}
                        >
                          <Download className="h-4 w-4" />
                          Exportar Cotação (Excel)
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {store && (
        <StoreLoginDialog
          open={showLoginDialog}
          onOpenChange={setShowLoginDialog}
          companyId={store.company_id}
          primary={primary}
          storeName={store.nome_loja}
          onLogin={(session) => {
            setCustomerSession(session);
            localStorage.setItem(`store_session_${store.company_id}`, JSON.stringify(session));
            setShowLoginDialog(false);
          }}
        />
      )}

      {companyId && customerSession && pickupDialogOrder && (
        <PickupCustomerDataDialog
          open={!!pickupDialogOrder}
          onOpenChange={(open) => !open && setPickupDialogOrder(null)}
          companyId={companyId}
          customerId={customerSession.customer_id}
          orderNumber={pickupDialogOrder}
          primary={primary}
          onSubmitted={() => {
            queryClient.invalidateQueries({ queryKey: ["store-my-orders", companyId, customerSession.customer_id] });
          }}
        />
      )}
    </div>
  );
};

export default LojaMeusPedidos;
