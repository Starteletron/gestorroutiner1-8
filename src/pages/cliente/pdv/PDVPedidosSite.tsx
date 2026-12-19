import { usePersistentFilter } from "@/hooks/usePersistentFilter";
import { useState, useMemo, useRef, useEffect } from "react";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Separator } from "@/components/ui/separator";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useClient } from "@/contexts/ClientContext";
import { useClientThemeClasses } from "@/hooks/useClientThemeClasses";
import { useLanguage } from "@/contexts/LanguageContext";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogDescription } from "@/components/ui/dialog";
import { ShoppingCart, Clock, CheckCircle, XCircle, Truck, Package, Paperclip, ExternalLink, ArrowLeft, Plus, X, Save, Ban, UserCheck, FileSpreadsheet, FileText, Image as ImageIcon, ChevronDown, ChevronUp, ClipboardList, Car, User, Trash2, Upload, Send, FileCheck, Info, AlertTriangle, CreditCard, FileJson } from "lucide-react";
import { useMediaViewer } from "@/components/ui/MediaViewer";
import { format } from "date-fns";
import { toast } from "sonner";
import * as XLSX from "xlsx";
import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";
import type { TranslationKeys } from "@/i18n";
import { getTrustLevelDisplay, extractTrustConfig } from "@/lib/trust-levels";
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


const getStatusMap = (t: TranslationKeys): Record<string, { label: string; color: string; icon: typeof Clock }> => ({
  pendente: { label: t.orderStatusPending, color: "bg-amber-100 text-amber-800", icon: Clock },
  confirmado: { label: t.orderStatusConfirmed, color: "bg-blue-100 text-blue-800", icon: CheckCircle },
  nf_emitida: { label: "NF Emitida", color: "bg-emerald-100 text-emerald-800", icon: CheckCircle },
  em_preparacao: { label: t.orderStatusInPreparation, color: "bg-purple-100 text-purple-800", icon: Package },
  enviado: { label: t.orderStatusSent, color: "bg-cyan-100 text-cyan-800", icon: Truck },
  entregue: { label: t.orderStatusDelivered, color: "bg-emerald-100 text-emerald-800", icon: CheckCircle },
  cancelado: { label: t.orderStatusCancelled, color: "bg-red-100 text-red-800", icon: XCircle },
});

const getPaymentLabels = (t: TranslationKeys): Record<string, string> => ({
  pix: t.paymentPix,
  dinheiro: t.paymentMoney,
  cartao_credito: t.paymentCreditCard,
  cartao_debito: t.paymentDebitCard,
  boleto: t.paymentBoleto,
  financiamento: t.paymentFinancing,
});

const formatPrice = (v: number) =>
  v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

interface OrderGroup {
  key: string;
  order_number: string | null;
  date: string;
  customer: any;
  vendedor: any;
  items: any[];
  totalPrice: number;
  status: string;
  forma_pagamento: string;
  forma_entrega: string;
  parcelas: number;
  comprovante_url: string | null;
  observacao: string | null;
}

const groupOrders = (orders: any[]): OrderGroup[] => {
  const groups: OrderGroup[] = [];
  const sorted = [...orders].sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());

  for (const order of sorted) {
    const orderTime = new Date(order.created_at).getTime();
    const lastGroup = groups[groups.length - 1];

    if (
      lastGroup &&
      Math.abs(orderTime - new Date(lastGroup.date).getTime()) < 5000 &&
      order.customer_id === lastGroup.items[0]?.customer_id
    ) {
      lastGroup.items.push(order);
      lastGroup.totalPrice += order.preco_total;
      // Keep the lowest (first) order_number for the group
      if (order.order_number && (!lastGroup.order_number || order.order_number < lastGroup.order_number)) {
        lastGroup.order_number = order.order_number;
      }
      // Update group status to reflect the most advanced item status
      const statusPriority: Record<string, number> = { pendente: 0, confirmado: 1, nf_emitida: 2, em_preparacao: 3, enviado: 4, entregue: 5, cancelado: 99 };
      const currentPriority = statusPriority[lastGroup.status] ?? 0;
      const newPriority = statusPriority[order.status] ?? 0;
      if (newPriority > currentPriority) lastGroup.status = order.status;
    } else {
      groups.push({
        key: order.id,
        order_number: order.order_number || null,
        date: order.created_at,
        customer: order.pdv_customers,
        vendedor: order.vendedor,
        items: [order],
        totalPrice: order.preco_total,
        status: order.status,
        forma_pagamento: order.forma_pagamento,
        forma_entrega: order.forma_entrega || "entrega",
        parcelas: order.parcelas || 1,
        comprovante_url: order.comprovante_url,
        observacao: order.observacao,
      });
    }
  }
  return groups;
};

const PDVPedidosSite = () => {
  const { selectedCompany } = useClient();
  const { openMedia } = useMediaViewer();
  const openComprovante = async (url: string | null | undefined) => {
    if (!url) return;
    const m = url.match(/\/food-comprovantes\/(.+?)(\?|$)/);
    if (m) {
      const { data } = await supabase.storage.from("food-comprovantes").createSignedUrl(decodeURIComponent(m[1]), 3600);
      openMedia(data?.signedUrl || url, "Comprovante");
    } else {
      openMedia(url, "Comprovante");
    }
  };
  const { theme } = useClientThemeClasses();
  const { t } = useLanguage();
  const STATUS_MAP = getStatusMap(t);
  const PAYMENT_LABELS = getPaymentLabels(t);
  const companyId = selectedCompany?.id;
  const queryClient = useQueryClient();
  const companyConfig = selectedCompany?.configuracoes as Record<string, any> | null;
  const taxaBoletoPercent = companyConfig?.pdv_taxa_boleto ?? 1;
  const [statusFilter, setStatusFilter] = usePersistentFilter("PDVPedidosSite:statusFilter", "pendencias");
  const [selectedGroup, setSelectedGroup] = useState<OrderGroup | null>(null);
  const [deleteGroup, setDeleteGroup] = useState<OrderGroup | null>(null);

  const deleteMutation = useMutation({
    mutationFn: async (group: OrderGroup) => {
      const ids = group.items.map((i: any) => i.id);
      const { error } = await supabase.from("store_orders").delete().in("id", ids);
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Pedido excluído com sucesso");
      queryClient.invalidateQueries({ queryKey: ["store-orders", companyId] });
      setDeleteGroup(null);
    },
    onError: (err: any) => {
      toast.error("Erro ao excluir pedido: " + (err?.message || ""));
    },
  });


  const { data: orders = [], isLoading } = useQuery({
    queryKey: ["store-orders", companyId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("store_orders")
        .select("*, pdv_customers(nome, email, telefone, cpf_cnpj, endereco_rua, endereco_numero, endereco_bairro, endereco_cidade, endereco_uf, endereco_cep, nivel_confianca, categoria, responsavel), vendedor:company_members!store_orders_vendedor_id_fkey(id, nome)")
        .eq("company_id", companyId!)
        .order("created_at", { ascending: false });
      if (error) throw error;

      // Também trazer pedidos do site Food (food_orders) das lojas dessa empresa
      const { data: stores } = await supabase
        .from("food_stores").select("id").eq("company_id", companyId!);
      const storeIds = (stores || []).map((s: any) => s.id);
      let foodMapped: any[] = [];
      if (storeIds.length) {
        const { data: foods } = await supabase
          .from("food_orders")
          .select("id, numero, cliente_nome, cliente_telefone, endereco, modo, pagamento, total, subtotal, status, observacoes, comprovante_url, created_at, food_order_items(qtd, nome_snapshot)")
          .in("store_id", storeIds)
          .order("created_at", { ascending: false });
        const statusMap: Record<string, string> = {
          recebido: "pendente", aceito: "confirmado", em_preparo: "em_preparacao",
          saiu_entrega: "enviado", entregue: "entregue", cancelado: "cancelado",
        };
        foodMapped = (foods || []).map((f: any) => {
          const end = f.endereco || {};
          const items = f.food_order_items || [];
          const totalQtd = items.reduce((s: number, i: any) => s + Number(i.qtd || 0), 0) || 1;
          const nome = items.length
            ? items.map((i: any) => `${i.qtd}x ${i.nome_snapshot}`).join(", ")
            : `Pedido Food #${f.numero}`;
          return {
            id: f.id,
            company_id: companyId,
            customer_id: `food:${f.cliente_telefone || f.id}`,
            product_id: null,
            produto_nome: nome,
            quantidade: totalQtd,
            preco_unitario: Number(f.total || 0),
            preco_total: Number(f.total || 0),
            forma_pagamento: f.pagamento,
            status: statusMap[f.status] || "pendente",
            observacao: f.observacoes,
            created_at: f.created_at,
            updated_at: f.created_at,
            parcelas: 1,
            comprovante_url: f.comprovante_url,
            forma_entrega: f.modo === "retirada" ? "retirada" : "entrega",
            order_number: String(f.numero),
            vendedor: null,
            pdv_customers: {
              nome: f.cliente_nome, email: null, telefone: f.cliente_telefone,
              cpf_cnpj: null,
              endereco_rua: end.rua || null, endereco_numero: end.numero || null,
              endereco_bairro: end.bairro || null, endereco_cidade: end.cidade || null,
              endereco_uf: end.uf || null, endereco_cep: end.cep || null,
              nivel_confianca: null, categoria: "cliente final", responsavel: null,
            },
          };
        });
      }

      return [...(data || []), ...foodMapped].sort(
        (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
      );
    },
    enabled: !!companyId,
  });

  const { data: cancelledSiteOrderNumbers = [] } = useQuery({
    queryKey: ["cancelled-site-order-numbers", companyId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("sales")
        .select("notes")
        .eq("company_id", companyId!)
        .eq("tipo_venda", "site")
        .eq("status", "cancelada");

      if (error) throw error;

      return Array.from(
        new Set(
          (data || [])
            .map((sale: any) => sale.notes?.match(/Pedido Site #(\d+)/i)?.[1])
            .filter(Boolean)
        )
      ) as string[];
    },
    enabled: !!companyId,
  });

  const productIds = [...new Set(orders.map((o: any) => o.product_id).filter(Boolean))];
  const { data: productsMap = {} } = useQuery({
    queryKey: ["order-products", productIds],
    queryFn: async () => {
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
    enabled: productIds.length > 0,
  });

  // Statuses that represent actionable pending items
  // Confirmado e NF Emitida não são considerados pendência.
  const PENDING_STATUSES = ["pendente"];

  const cancelledSiteOrderNumberSet = useMemo(
    () => new Set(cancelledSiteOrderNumbers),
    [cancelledSiteOrderNumbers]
  );

  const getEffectiveGroupStatus = (group: OrderGroup) => {
    if (group.status === "cancelado") return "cancelado";
    if (group.order_number && cancelledSiteOrderNumberSet.has(group.order_number)) return "cancelado";
    return group.status;
  };

  const groups = useMemo(() => groupOrders(orders), [orders]);
  const filtered = statusFilter === "todos"
    ? groups
    : statusFilter === "pendencias"
      ? groups.filter((g) => {
          const effectiveStatus = getEffectiveGroupStatus(g);
          if (!PENDING_STATUSES.includes(effectiveStatus)) return false;
          // Exclude retirada orders that already have pickup order created
          if (g.forma_entrega === "retirada" && g.items.some((i: any) => i.retirada_ordem_criada)) return false;
          return true;
        })
      : groups.filter((g) => getEffectiveGroupStatus(g) === statusFilter);

  if (selectedGroup) {
    const freshGroup =
      groups.find((g) => g.items?.[0]?.id === selectedGroup.items?.[0]?.id) || selectedGroup;
    return (
      <OrderDetailView
        group={freshGroup}
        effectiveStatus={getEffectiveGroupStatus(freshGroup)}
        onBack={() => setSelectedGroup(null)}
        productsMap={productsMap}
        company={selectedCompany}
      />
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <ShoppingCart className="h-5 w-5 text-primary" />
          <h2 className={`text-lg font-bold ${theme.textPrimary}`}>{t.siteOrders}</h2>
          <Badge variant="secondary">{groups.length}</Badge>
        </div>
        {(() => {
          const pendingCount = groups.filter((g) => PENDING_STATUSES.includes(getEffectiveGroupStatus(g))).length;
          return pendingCount > 0 ? (
            <Badge variant="destructive" className="text-[10px] ml-[-8px] mt-[-12px]">{pendingCount}</Badge>
          ) : null;
        })()}
        <Select value={statusFilter} onValueChange={setStatusFilter}>
          <SelectTrigger className="w-[180px]">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="todos">{t.all}</SelectItem>
            <SelectItem value="pendencias">📋 Pendências</SelectItem>
            {Object.entries(STATUS_MAP).map(([k, v]) => (
              <SelectItem key={k} value={k}>{v.label}</SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      {isLoading ? (
        <div className="text-center py-12 text-muted-foreground">{t.loading}</div>
      ) : filtered.length === 0 ? (
        <div className="text-center py-16 bg-card rounded-xl border">
          <ShoppingCart className="h-12 w-12 mx-auto mb-3 text-muted-foreground/30" />
          <p className="text-muted-foreground">{t.noOrdersFound}</p>
        </div>
      ) : (
        <div className="space-y-2">
          {filtered.map((group) => {
            const st = STATUS_MAP[getEffectiveGroupStatus(group)] || STATUS_MAP.pendente;
            const customer = group.customer;
            const itemCount = group.items.length;
            const firstProduct = productsMap[group.items[0]?.product_id];
            const thumbnail = firstProduct?.thumbnail;
            return (
              <div
                key={group.key}
                className={`${theme.cardBg} border ${theme.border} p-4 sm:p-5 cursor-pointer hover:border-primary/40 transition-all relative`}
                onClick={() => setSelectedGroup(group)}
              >
                <Button
                  variant="ghost"
                  size="icon"
                  className="absolute top-2 right-2 h-7 w-7 text-muted-foreground hover:text-destructive"
                  onClick={(e) => {
                    e.stopPropagation();
                    setDeleteGroup(group);
                  }}
                  title="Excluir pedido"
                >
                  <Trash2 className="h-4 w-4" />
                </Button>
                <div className="flex items-start gap-4">
                  <div className="shrink-0 w-16 h-16 rounded-lg overflow-hidden bg-muted flex items-center justify-center">
                    {thumbnail ? (
                      <img src={thumbnail} alt="" className="w-full h-full object-cover" />
                    ) : (
                      <ImageIcon className="h-6 w-6 text-muted-foreground/40" />
                    )}
                  </div>
                    <div className="flex-1 min-w-0 space-y-1.5">
                      <div className="flex items-center gap-2.5 flex-wrap">
                        {group.order_number && (
                          <span className="text-[10px] font-mono font-bold px-1.5 py-0.5 rounded bg-muted text-muted-foreground">
                            #{group.order_number}
                          </span>
                        )}
                        <h3 className={`font-bold text-[15px] ${theme.textPrimary} truncate`}>
                          {itemCount === 1 ? group.items[0].produto_nome : `${itemCount} ${t.products}`}
                      </h3>
                      <Badge className={st.color}>{st.label}</Badge>
                    </div>
                    <div className={`flex items-center flex-wrap gap-x-5 gap-y-1 text-sm ${theme.textSecondary}`}>
                      {itemCount > 1 && (
                        <span className={`text-xs ${theme.textMuted}`}>
                          {group.items.map((i: any) => i.produto_nome).join(", ")}
                        </span>
                      )}
                      <span className="text-primary font-semibold">{formatPrice(group.totalPrice)}</span>
                      <span>{t.orderPaymentLabel} <strong className={theme.textPrimary}>{PAYMENT_LABELS[group.forma_pagamento] || group.forma_pagamento}</strong></span>
                      <span className="inline-flex items-center gap-1">{group.forma_entrega === "retirada" ? "📦 Retirada" : "🚚 Envio"}</span>
                      {group.comprovante_url && (
                        <span onClick={(e) => e.stopPropagation()}>
                          <button 
                            type="button"
                            onClick={() => openComprovante(group.comprovante_url)}
                            className="inline-flex items-center gap-1 text-primary hover:underline text-xs"
                          >
                            <Paperclip className="h-3.5 w-3.5" />
                            {t.orderReceipt}
                          </button>
                        </span>
                      )}
                    </div>
                    <div className={`flex items-center gap-x-3 text-sm ${theme.textSecondary}`}>
                      {customer && (
                        <span>
                          <strong className={theme.textPrimary}>{customer.nome}</strong>
                          {customer.cpf_cnpj && <span className={theme.textMuted}> · {customer.cpf_cnpj}</span>}
                          {customer.telefone && <span className={theme.textMuted}> · {customer.telefone}</span>}
                        </span>
                      )}
                      {group.vendedor && (
                        <span className={`text-xs ${theme.textMuted}`}>
                          <UserCheck className="h-3 w-3 inline mr-0.5" />
                          {group.vendedor.nome}
                        </span>
                      )}
                      <span className={`text-xs ${theme.textMuted}`}>
                        {format(new Date(group.date), "dd/MM/yyyy 'às' HH:mm")}
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      <AlertDialog open={!!deleteGroup} onOpenChange={(o) => !o && setDeleteGroup(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Excluir pedido?</AlertDialogTitle>
            <AlertDialogDescription>
              Esta ação removerá permanentemente o pedido
              {deleteGroup?.order_number ? ` #${deleteGroup.order_number}` : ""}
              {" "}e todos os seus itens. Esta ação não pode ser desfeita.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => deleteGroup && deleteMutation.mutate(deleteGroup)}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              {deleteMutation.isPending ? "Excluindo..." : "Excluir"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
};

/* ---- Invoice-style Order Detail View ---- */

export const OrderDetailView = ({ group, effectiveStatus, onBack, productsMap, company }: { group: any; effectiveStatus?: string; onBack: () => void; productsMap: Record<string, any>; company: any }) => {
  const { selectedCompany } = useClient();
  const queryClient = useQueryClient();
  const { theme, isDark } = useClientThemeClasses();
  const { openMedia } = useMediaViewer();
  const openComprovante = async (url: string | null | undefined) => {
    if (!url) return;
    const m = url.match(/\/food-comprovantes\/(.+?)(\?|$)/);
    if (m) {
      const { data } = await supabase.storage.from("food-comprovantes").createSignedUrl(decodeURIComponent(m[1]), 3600);
      openMedia(data?.signedUrl || url, "Comprovante");
    } else {
      openMedia(url, "Comprovante");
    }
  };
  const { t } = useLanguage();
  const STATUS_MAP = getStatusMap(t);
  const PAYMENT_LABELS = getPaymentLabels(t);
  const companyConfig = selectedCompany?.configuracoes as Record<string, any> | null;
  const taxaBoletoPercent = companyConfig?.pdv_taxa_boleto ?? 1;
  const [cancelDialogOpen, setCancelDialogOpen] = useState(false);
  const [cancelReason, setCancelReason] = useState("");
  const [addressesOpen, setAddressesOpen] = useState(true);
  const [activeSnItem, setActiveSnItem] = useState<string | null>(null);
  const [snSelections, setSnSelections] = useState<Record<string, string[]>>({});
  const [kitCompSnSelections, setKitCompSnSelections] = useState<Record<string, string[]>>({});
  const [activeKitCompSn, setActiveKitCompSn] = useState<string | null>(null);
  const [kitCompSnSearch, setKitCompSnSearch] = usePersistentFilter("PDVPedidosSite:kitCompSnSearch", "");
  const [snSearch, setSnSearch] = usePersistentFilter("PDVPedidosSite:snSearch", "");

  // Parametrization State
  const [fiscalForm, setFiscalForm] = useState({
    operationNature: "Venda de Mercadoria",
    operationType: "outgoing",
    destination: "auto",
    presenceType: "internet",
    purposeType: "normal",
    isFinalCustomer: true,
    sendEmailToCustomer: true,
    additionalInformation: `Pedido Site #${group.order_number || ""}`,
    fiscoInformation: "",
  });

  const [logisticsForm, setLogisticsForm] = useState({
    freightModality: group.forma_entrega === "retirada" ? "9" : "0",
    carrier_name: "",
    carrier_document: "",
    vehicle_plate: "",
    vehicle_state: "",
    vehicle_rntc: "",
    volume_quantity: "",
    volume_type: "VOLUME",
    net_weight: "",
    gross_weight: "",
  });

  const [customerForm, setCustomerForm] = useState({
    name: group.customer?.nome || "",
    document: group.customer?.cpf_cnpj || "",
    email: group.customer?.email || "",
    phone: group.customer?.telefone || "",
    stateRegistration: group.customer?.inscricao_estadual || "",
    taxpayerType: group.customer?.inscricao_estadual ? "1" : "9",
    street: group.customer?.endereco_rua || "",
    number: group.customer?.endereco_numero || "",
    complement: group.customer?.endereco_complemento || "",
    district: group.customer?.endereco_bairro || "",
    postalCode: group.customer?.endereco_cep || "",
    city: group.customer?.endereco_cidade || "",
    state: group.customer?.endereco_uf || "",
  });

  const [itemsFiscal, setItemsFiscal] = useState<Record<string, any>>({});

  // Initialize items fiscal data
  useEffect(() => {
    const initialItems: Record<string, any> = {};
    group.items.forEach((item: any) => {
      const prod = productsMap[item.product_id];
      initialItems[item.id] = {
        ncm: prod?.ncm || "",
        cfop: prod?.cfop || "",
        cest: prod?.cest || "",
        origin: prod?.origem || "0",
      };
    });
    setItemsFiscal(initialItems);
  }, [group.items, productsMap]);

  // Pickup order state
  const [pickupDialogOpen, setPickupDialogOpen] = useState(false);
  const [pickupRecebedor, setPickupRecebedor] = useState("");
  const [pickupRecebedorCpf, setPickupRecebedorCpf] = useState("");
  const [pickupAutorizante, setPickupAutorizante] = useState("");
  const [pickupAutorizanteCpf, setPickupAutorizanteCpf] = useState("");
  const [pickupLocalRetirada, setPickupLocalRetirada] = useState("");
  const [pickupDestinatarioNome, setPickupDestinatarioNome] = useState("");
  const [pickupDestinatarioCnpjCpf, setPickupDestinatarioCnpjCpf] = useState("");
  const [pickupDescricaoMercadoria, setPickupDescricaoMercadoria] = useState("");
  const [pickupPlaca, setPickupPlaca] = useState("");
  const [pickupCorVeiculo, setPickupCorVeiculo] = useState("");
  const [pickupModeloVeiculo, setPickupModeloVeiculo] = useState("");
  const [pickupResponsavelVenda, setPickupResponsavelVenda] = useState("");
  const [savingPickup, setSavingPickup] = useState(false);
  const [pickupStep, setPickupStep] = useState<"form" | "upload">("form");
  const [pickupSignedFile, setPickupSignedFile] = useState<File | null>(null);
  const [pickupSignedUrl, setPickupSignedUrl] = useState<string | null>(null);
  const [uploadingSignedDoc, setUploadingSignedDoc] = useState(false);
  const [sendingPickupEmail, setSendingPickupEmail] = useState(false);
  const signedDocInputRef = useRef<HTMLInputElement>(null);
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [uploadingReceipt, setUploadingReceipt] = useState(false);
  const [localComprovanteUrl, setLocalComprovanteUrl] = useState<string | null>(group.comprovante_url);
  const receiptInputRef = useRef<HTMLInputElement>(null);
  const [uploadingInvoice, setUploadingInvoice] = useState(false);
  const [localInvoiceUrl, setLocalInvoiceUrl] = useState<string | null>(group.nota_fiscal_url);
  const invoiceInputRef = useRef<HTMLInputElement>(null);


  const handleInvoiceUpload = async (file: File) => {
    if (!companyId) return;
    setUploadingInvoice(true);
    try {
      const ext = file.name.split(".").pop() || "pdf";
      const filePath = `${companyId}/invoices/${group.key}_${Date.now()}.${ext}`;
      const { error: uploadError } = await supabase.storage
        .from("order-receipts")
        .upload(filePath, file);
      if (uploadError) throw uploadError;

      const { data: urlData } = supabase.storage
        .from("order-receipts")
        .getPublicUrl(filePath);

      const publicUrl = urlData.publicUrl;

      // Update all items in the group
      const ids = group.items.map((i: any) => i.id);
      const { error: updateError } = await supabase
        .from("store_orders")
        .update({ nota_fiscal_url: publicUrl, status: "nf_emitida" })
        .in("id", ids);
      if (updateError) throw updateError;

      setLocalInvoiceUrl(publicUrl);
      queryClient.invalidateQueries({ queryKey: ["store-orders"] });
      toast.success("Nota Fiscal anexada com sucesso!");
    } catch (err: any) {
      toast.error("Erro ao anexar Nota Fiscal: " + err.message);
    } finally {
      setUploadingInvoice(false);
    }
  };

  const isRetiradaOrder = group.forma_entrega === "retirada";
  const st = STATUS_MAP[group.status] || STATUS_MAP.pendente;
  const customer = group.customer;
  const companyId = group.items[0]?.company_id;

  const handleReceiptUpload = async (file: File) => {
    if (!companyId) return;
    setUploadingReceipt(true);
    try {
      const ext = file.name.split(".").pop() || "jpg";
      const filePath = `${companyId}/${group.key}_${Date.now()}.${ext}`;
      const { error: uploadError } = await supabase.storage
        .from("order-receipts")
        .upload(filePath, file);
      if (uploadError) throw uploadError;

      const { data: urlData } = supabase.storage
        .from("order-receipts")
        .getPublicUrl(filePath);

      const publicUrl = urlData.publicUrl;

      // Update all items in the group
      const ids = group.items.map((i: any) => i.id);
      const { error: updateError } = await supabase
        .from("store_orders")
        .update({ comprovante_url: publicUrl })
        .in("id", ids);
      if (updateError) throw updateError;

      setLocalComprovanteUrl(publicUrl);
      queryClient.invalidateQueries({ queryKey: ["store-orders"] });
      toast.success("Comprovante anexado com sucesso!");
    } catch (err: any) {
      toast.error("Erro ao anexar comprovante: " + err.message);
    } finally {
      setUploadingReceipt(false);
    }
  };

  // Check pickup order status directly from store_orders flag
  const pickupOrdemCriada = isRetiradaOrder && group.items.some((i: any) => i.retirada_ordem_criada);

  // Check if delivery exists without signed term (to allow attaching later)
  const orderNumber = group.order_number || "";
  const { data: existingDeliveryData } = useQuery({
    queryKey: ["pickup-delivery-status", companyId, orderNumber],
    queryFn: async () => {
      if (!companyId || !orderNumber) return null;
      const { data: linkedSales } = await supabase
        .from("sales").select("id").eq("company_id", companyId).eq("tipo_venda", "site").ilike("notes", `%${orderNumber}%`);
      if (!linkedSales || linkedSales.length === 0) return null;
      const saleIds = linkedSales.map((s: any) => s.id);
      const { data: deliveries } = await supabase.from("pdv_deliveries").select("id, retirada_termo_assinado_url, retirada_recebedor_nome").in("sale_id", saleIds);
      return deliveries;
    },
    enabled: isRetiradaOrder && pickupOrdemCriada && !!companyId && !!orderNumber,
  });

  const hasDeliveryWithoutSignedTerm = isRetiradaOrder && pickupOrdemCriada && existingDeliveryData && existingDeliveryData.length > 0 && 
    existingDeliveryData.some((d: any) => d.retirada_recebedor_nome && !d.retirada_termo_assinado_url);
  const hasDeliveryFullyComplete = isRetiradaOrder && pickupOrdemCriada && existingDeliveryData && existingDeliveryData.length > 0 && 
    existingDeliveryData.some((d: any) => d.retirada_recebedor_nome && d.retirada_termo_assinado_url);
  const canCreatePickupOrder = isRetiradaOrder && !pickupOrdemCriada && (group.status === "nf_emitida" || group.status === "confirmado");
  const canRectifyPickupOrder = isRetiradaOrder && pickupOrdemCriada;

  // Fetch store config for colors
  const { data: storeConfig } = useQuery({
    queryKey: ["store-config-colors", companyId],
    queryFn: async () => {
      const { data } = await supabase
        .from("company_store_config")
        .select("cor_primaria, cor_secundaria")
        .eq("company_id", companyId!)
        .maybeSingle();
      return data;
    },
    enabled: !!companyId,
  });

  // Fetch serials for the active item
  const activeItem = group.items.find((i: any) => i.id === activeSnItem);
  const activeProductId = activeItem?.product_id;

  const { data: availableSerials = [] } = useQuery({
    queryKey: ["available-serials", activeProductId, companyId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("product_serial_numbers")
        .select("id, serial_number, status")
        .eq("product_id", activeProductId!)
        .eq("company_id", companyId!)
        .in("status", ["disponivel", "em_kit"])
        .order("serial_number");
      if (error) throw error;
      return data || [];
    },
    enabled: !!activeProductId && !!companyId,
  });

  const allSelectedSNIds = Object.values(snSelections).flat();
  const { data: allSerialDetails = [] } = useQuery({
    queryKey: ["assigned-serial-details-group", allSelectedSNIds],
    queryFn: async () => {
      if (allSelectedSNIds.length === 0) return [];
      const { data, error } = await supabase
        .from("product_serial_numbers")
        .select("id, serial_number, status")
        .in("id", allSelectedSNIds);
      if (error) throw error;
      return data || [];
    },
    enabled: allSelectedSNIds.length > 0,
  });

  const serialMap = new Map(allSerialDetails.map((s: any) => [s.id, s]));

  // Fetch kit components for any kit items
  const kitIds = [...new Set(group.items.map((i: any) => i.kit_id).filter(Boolean))] as string[];
  const { data: kitComponentsMap = {} } = useQuery({
    queryKey: ["kit-components-order", kitIds],
    queryFn: async () => {
      if (kitIds.length === 0) return {};
      const { data: kitItems, error } = await supabase
        .from("product_kit_items")
        .select("id, kit_id, quantity, product_id, deduct_stock")
        .in("kit_id", kitIds);
      if (error) throw error;
      if (!kitItems || kitItems.length === 0) return {};

      const componentProductIds = [...new Set(kitItems.map((ki: any) => ki.product_id))];
      const { data: componentProducts } = await supabase
        .from("products")
        .select("id, name, sku, image_url, stock_quantity")
        .in("id", componentProductIds);

      const { data: componentImages } = await supabase
        .from("product_images")
        .select("product_id, image_url")
        .in("product_id", componentProductIds);

      const prodMap: Record<string, any> = {};
      (componentProducts || []).forEach((p: any) => {
        const imgs = (componentImages || []).filter((i: any) => i.product_id === p.id);
        prodMap[p.id] = { ...p, thumbnail: imgs[0]?.image_url || p.image_url || null };
      });

      const result: Record<string, any[]> = {};
      kitIds.forEach((kitId) => {
        result[kitId] = kitItems
          .filter((ki: any) => ki.kit_id === kitId)
          .map((ki: any) => ({ ...ki, product: prodMap[ki.product_id] || null }));
      });
      return result;
    },
    enabled: kitIds.length > 0,
  });

  // Fetch available serials for ALL kit component product IDs
  const allKitComponentProductIds = useMemo(() => {
    const ids: string[] = [];
    Object.values(kitComponentsMap).forEach((comps: any[]) => {
      comps.forEach((c: any) => { if (c.product_id) ids.push(c.product_id); });
    });
    return [...new Set(ids)];
  }, [kitComponentsMap]);

  const { data: kitCompSerials = {} } = useQuery({
    queryKey: ["kit-comp-serials", allKitComponentProductIds, companyId],
    queryFn: async () => {
      if (allKitComponentProductIds.length === 0) return {};
      const { data, error } = await supabase
        .from("product_serial_numbers")
        .select("id, serial_number, status, product_id")
        .eq("company_id", companyId!)
        .in("product_id", allKitComponentProductIds)
        .in("status", ["disponivel", "em_kit"])
        .order("serial_number");
      if (error) throw error;
      const map: Record<string, any[]> = {};
      (data || []).forEach((s: any) => {
        if (!map[s.product_id]) map[s.product_id] = [];
        map[s.product_id].push(s);
      });
      return map;
    },
    enabled: allKitComponentProductIds.length > 0 && !!companyId,
  });

  // All kit comp selected SN IDs for detail lookup
  const allKitCompSelectedSNIds = Object.values(kitCompSnSelections).flat();
  const { data: kitCompSerialDetails = [] } = useQuery({
    queryKey: ["kit-comp-serial-details", allKitCompSelectedSNIds],
    queryFn: async () => {
      if (allKitCompSelectedSNIds.length === 0) return [];
      const { data, error } = await supabase
        .from("product_serial_numbers")
        .select("id, serial_number, status")
        .in("id", allKitCompSelectedSNIds);
      if (error) throw error;
      return data || [];
    },
    enabled: allKitCompSelectedSNIds.length > 0,
  });
  const kitCompSerialMap = new Map(kitCompSerialDetails.map((s: any) => [s.id, s]));

  const addKitCompSN = (key: string, snId: string) => {
    setKitCompSnSelections((prev) => ({
      ...prev,
      [key]: [...(prev[key] || []), snId],
    }));
  };

  const removeKitCompSN = (key: string, snId: string) => {
    setKitCompSnSelections((prev) => ({
      ...prev,
      [key]: (prev[key] || []).filter((id) => id !== snId),
    }));
  };

  // Delete cancelled store orders permanently
  const deleteOrderMutation = useMutation({
    mutationFn: async () => {
      const ids = group.items.map((i: any) => i.id);

      // Also find and delete any linked sale + deliveries (in case partially linked)
      const orderNumber = group.order_number;
      const compId = group.items[0]?.company_id;
      const customerId = group.items[0]?.customer_id;

      if (orderNumber && compId) {
        const { data: linkedSales } = await supabase
          .from("sales")
          .select("id")
          .eq("company_id", compId)
          .eq("tipo_venda", "site")
          .ilike("notes", `%${orderNumber}%`);

        if (linkedSales && linkedSales.length > 0) {
          const saleIds = linkedSales.map((s: any) => s.id);

          // Get delivery ids
          const { data: deliveries } = await supabase
            .from("pdv_deliveries")
            .select("id")
            .in("sale_id", saleIds);

          const deliveryIds = (deliveries || []).map((d: any) => d.id);

          if (deliveryIds.length > 0) {
            await supabase.from("pdv_delivery_history").delete().in("delivery_id", deliveryIds);
            await supabase.from("pdv_deliveries").delete().in("id", deliveryIds);
          }

          // Delete related records
          for (const saleId of saleIds) {
            await supabase.from("sale_items").delete().eq("sale_id", saleId);
            await supabase.from("stock_movements").delete().eq("reference_id", saleId);
            await supabase.from("delivery_orders").delete().eq("sale_id", saleId);
            // Delete loan items before loans (FK constraint)
            const { data: loans } = await supabase.from("merchandise_loans").select("id").eq("sale_id", saleId);
            if (loans && loans.length > 0) {
              const loanIds = loans.map((l: any) => l.id);
              await supabase.from("merchandise_loan_items").delete().in("loan_id", loanIds);
            }
            await supabase.from("merchandise_loans").delete().eq("sale_id", saleId);
          }

          await supabase.from("sales").delete().in("id", saleIds);
        }
      }

      // Delete the store orders themselves
      const { error } = await supabase
        .from("store_orders")
        .delete()
        .in("id", ids);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["store-orders"] });
      queryClient.invalidateQueries({ queryKey: ["pdv-sales"] });
      queryClient.invalidateQueries({ queryKey: ["pdv-deliveries"] });
      queryClient.invalidateQueries({ queryKey: ["warehouse-deliveries"] });
      queryClient.invalidateQueries({ queryKey: ["warehouse-store-orders"] });
      toast.success("Pedido deletado permanentemente.");
      setDeleteDialogOpen(false);
      onBack();
    },
    onError: (err: any) => {
      console.error("Erro ao deletar pedido:", err);
      toast.error("Erro ao deletar pedido. Verifique se você tem permissão.");
    },
  });

  const cancelOrder = useMutation({
    mutationFn: async (motivo: string) => {
      const ids = group.items.map((i: any) => i.id);
      const { error } = await supabase
        .from("store_orders")
        .update({
          status: "cancelado",
          motivo_cancelamento: motivo,
          updated_at: new Date().toISOString(),
        } as any)
        .in("id", ids);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["store-orders"] });
      setCancelDialogOpen(false);
      setCancelReason("");
      toast.success(t.orderCancelled);
      onBack();
    },
  });

  const saveSNs = useMutation({
    mutationFn: async () => {
      const firstItem = group.items?.[0];
      if (!firstItem) throw new Error("Pedido sem itens");
      const compId = firstItem.company_id;

      // Food order: apenas atualiza status para "em_preparo" e retorna
      const isFood = typeof firstItem.customer_id === "string" && firstItem.customer_id.startsWith("food:");
      if (isFood) {
        for (const item of group.items) {
          const { error } = await supabase
            .from("food_orders")
            .update({ status: "em_preparo", updated_at: new Date().toISOString() } as any)
            .eq("id", item.id);
          if (error) throw error;
        }
        return;
      }

      // 1. Update status to "confirmado"
      for (const item of group.items) {
        const { error } = await supabase
          .from("store_orders")
          .update({
            status: "confirmado",
            updated_at: new Date().toISOString(),
          } as any)
          .eq("id", item.id);
        if (error) throw error;
      }

      // 2. Create a sales record for logistics integration
      const totalAmount = group.items.reduce((sum: number, i: any) => sum + Number(i.preco_total || 0), 0);
      const { data: sale, error: saleError } = await supabase
        .from("sales")
        .insert({
          company_id: compId,
          customer_id: firstItem.customer_id,
          customer_name: customerForm.name || "Cliente",
          customer_document: customerForm.document || null,
          payment_method: group.forma_pagamento || "pix",
          parcelas: group.parcelas || 1,
          subtotal: totalAmount,
          total: totalAmount,
          discount: 0,
          tipo_venda: "site",
          notes: `Pedido Site #${group.order_number || ""}`,
          nfe_details: {
            fiscal: fiscalForm,
            logistics: logisticsForm,
            customer: customerForm,
            items_fiscal: itemsFiscal,
          }
        } as any)
        .select()
        .single();
      if (saleError) throw saleError;

      // 3. Create sale_items
      const saleItems = group.items.map((item: any) => ({
        sale_id: sale.id,
        product_id: item.product_id || null,
        product_name: item.produto_nome,
        quantity: item.quantidade || 1,
        unit_price: item.preco_unitario || item.preco_total,
        total: item.preco_total,
        kit_instance_id: null,
      }));
      const { error: itemsError } = await supabase.from("sale_items").insert(saleItems);
      if (itemsError) throw itemsError;

      // 4. Create delivery with status "venda" (first logistics step)
      const formaEntrega = logisticsForm.freightModality === "9" ? "retirada" : "entrega";
      const endereco = formaEntrega === "retirada"
        ? "Retirada no local"
        : customerForm.street
          ? `${customerForm.street}${customerForm.number ? `, ${customerForm.number}` : ""}`
          : "Entrega a definir";
      const { error: deliveryError } = await supabase
        .from("pdv_deliveries")
        .insert({
          company_id: compId,
          sale_id: sale.id,
          customer_id: firstItem.customer_id,
          endereco_rua: endereco,
          endereco_bairro: formaEntrega === "retirada" ? null : (customerForm.district || null),
          endereco_cidade: formaEntrega === "retirada" ? null : (customerForm.city || null),
          endereco_uf: formaEntrega === "retirada" ? null : (customerForm.state || null),
          endereco_cep: formaEntrega === "retirada" ? null : (customerForm.postalCode || null),
          status: "venda",
          taxa_entrega: 0,
          forma_entrega: formaEntrega,
        } as any);
      if (deliveryError) throw deliveryError;

    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["store-orders"] });
      queryClient.invalidateQueries({ queryKey: ["logistica-deliveries"] });
      queryClient.invalidateQueries({ queryKey: ["pdv-deliveries"] });
      toast.success(t.snsAndOrderSent);

      // Dispatch order confirmation email
      const firstItem = group.items[0];
      const emailItems = group.items.map((item: any) => ({
        nome: item.produto_nome || "Produto",
        quantidade: item.quantidade || 1,
        preco_unitario: item.preco_unitario || item.preco_total,
        preco_total: item.preco_total,
      }));
      const totalAmount = group.items.reduce((sum: number, i: any) => sum + Number(i.preco_total || 0), 0);
      supabase.functions.invoke("notify-order-confirmation", {
        body: {
          company_id: firstItem?.company_id,
          order_number: group.order_number || "N/A",
          customer_name: customer?.nome || "Cliente",
          customer_email: customer?.email || null,
          items: emailItems,
          forma_pagamento: group.forma_pagamento || "pix",
          total: totalAmount,
          forma_entrega: group.forma_entrega || "entrega",
          event_type: "confirmacao_venda_site",
        },
      }).catch((err) => console.error("Confirmation email error:", err));
    },
  });

  const handleExportExcel = async () => {
    const XLSX_STYLE = (await import("xlsx-js-style")).default;
    const companyName = company?.razao_social || company?.nome_fantasia || "Empresa";
    const companyCnpj = company?.cnpj || "";
    const companyPhone = company?.telefone || "";
    const companyEmail = company?.email || "";
    const companyAddress = [company?.endereco_rua, company?.endereco_numero, company?.endereco_bairro, company?.endereco_cidade, company?.endereco_uf].filter(Boolean).join(", ");
    const companyCep = company?.endereco_cep || "";
    const customerAddress = [customer?.endereco_rua, customer?.endereco_numero, customer?.endereco_bairro].filter(Boolean).join(", ");
    const customerCity = [customer?.endereco_cidade, customer?.endereco_uf].filter(Boolean).join(", ");

    // Helper to convert hex to hex without #
    const hexClean = (hex: string) => hex.replace("#", "").toUpperCase();
    const primaryHex = hexClean(storeConfig?.cor_primaria || "#1E3A5F");
    const secondaryHex = hexClean(storeConfig?.cor_secundaria || "#0F172A");

    // Theme-aware colors using store configured colors
    const mainBg = isDark ? secondaryHex : primaryHex;
    const mainFg = "FFFFFF";
    const accentColor = primaryHex;
    const sectionBorder = isDark ? primaryHex : primaryHex;
    const textColor = isDark ? "E2E8F0" : "000000";
    const textMuted = isDark ? "94A3B8" : "444444";
    const rowEvenBg = isDark ? secondaryHex : "F0F4F8";
    const rowOddBg = isDark ? (() => {
      const r = parseInt(secondaryHex.substring(0, 2), 16);
      const g = parseInt(secondaryHex.substring(2, 4), 16);
      const b = parseInt(secondaryHex.substring(4, 6), 16);
      return [Math.min(r + 15, 255).toString(16).padStart(2, "0"), Math.min(g + 15, 255).toString(16).padStart(2, "0"), Math.min(b + 15, 255).toString(16).padStart(2, "0")].join("").toUpperCase();
    })() : "FFFFFF";
    const rowBorder = isDark ? primaryHex : "DEE2E6";
    const totalHighlight = isDark ? primaryHex : "D6E4F0";
    const paymentBg = isDark ? "0D3320" : "2D6A4F";
    const paymentAccent = isDark ? "34D399" : "2D6A4F";
    const discountColor = "10B981";

    // Styles
    const titleStyle = {
      font: { bold: true, sz: 16, color: { rgb: mainFg } },
      fill: { fgColor: { rgb: mainBg } },
      alignment: { horizontal: "center" as const, vertical: "center" as const },
    };
    const sectionHeaderStyle = {
      font: { bold: true, sz: 10, color: { rgb: accentColor } },
      border: { bottom: { style: "medium" as const, color: { rgb: sectionBorder } } },
    };
    const boldStyle = { font: { bold: true, sz: 10, color: { rgb: textColor } } };
    const normalStyle = { font: { sz: 9, color: { rgb: textMuted } } };
    const tableHeaderStyle = {
      font: { bold: true, sz: 10, color: { rgb: mainFg } },
      fill: { fgColor: { rgb: accentColor } },
      alignment: { horizontal: "center" as const },
      border: {
        bottom: { style: "thin" as const, color: { rgb: sectionBorder } },
        top: { style: "thin" as const, color: { rgb: sectionBorder } },
      },
    };
    const rowEvenStyle = {
      font: { sz: 9, color: { rgb: textColor } },
      fill: { fgColor: { rgb: rowEvenBg } },
      border: { bottom: { style: "thin" as const, color: { rgb: rowBorder } } },
    };
    const rowOddStyle = {
      font: { sz: 9, color: { rgb: textColor } },
      fill: { fgColor: { rgb: rowOddBg } },
      border: { bottom: { style: "thin" as const, color: { rgb: rowBorder } } },
    };
    const currencyEvenStyle = {
      ...rowEvenStyle,
      alignment: { horizontal: "right" as const },
      numFmt: '"R$ "#,##0.00',
    };
    const currencyOddStyle = {
      ...rowOddStyle,
      alignment: { horizontal: "right" as const },
      numFmt: '"R$ "#,##0.00',
    };
    const totalLabelStyle = {
      font: { bold: true, sz: 12, color: { rgb: accentColor } },
      alignment: { horizontal: "right" as const },
      border: { top: { style: "medium" as const, color: { rgb: sectionBorder } } },
    };
    const totalValueStyle = {
      font: { bold: true, sz: 12, color: { rgb: accentColor } },
      fill: { fgColor: { rgb: totalHighlight } },
      alignment: { horizontal: "right" as const },
      numFmt: '"R$ "#,##0.00',
      border: { top: { style: "medium" as const, color: { rgb: sectionBorder } } },
    };
    const snStyle = {
      font: { sz: 8, italic: true, color: { rgb: textMuted } },
      fill: { fgColor: { rgb: rowOddBg } },
    };
    const paymentHeaderStyle = {
      font: { bold: true, sz: 10, color: { rgb: mainFg } },
      fill: { fgColor: { rgb: paymentBg } },
    };
    const paymentLabelStyle = {
      font: { bold: true, sz: 9, color: { rgb: paymentAccent } },
    };
    const paymentValueStyle = { font: { sz: 9, color: { rgb: textColor } } };

    const rows: any[][] = [];
    const styles: Record<string, any> = {};

    const addRow = (cells: any[], cellStyles?: Record<number, any>) => {
      const r = rows.length;
      rows.push(cells);
      if (cellStyles) {
        const cols = ["A", "B", "C", "D", "E", "F"];
        Object.entries(cellStyles).forEach(([colIdx, style]) => {
          styles[`${cols[Number(colIdx)]}${r + 1}`] = style;
        });
      }
      return r;
    };

    // Row 0 - Title
    const titleRow = addRow(["COTAÇÃO / PEDIDO", "", "", "", "", ""], { 0: titleStyle, 1: titleStyle, 2: titleStyle, 3: titleStyle, 4: titleStyle, 5: titleStyle });
    const dateRow = addRow([`Data: ${format(new Date(group.date), "dd/MM/yyyy HH:mm")}`, "", "", "", "", ""], { 0: { font: { sz: 8, color: { rgb: textMuted } }, alignment: { horizontal: "left" as const } } });

    // Addresses - no empty rows
    const addrHeaderRow = addRow(["REMETENTE", "", "", "ENDEREÇO DE ENTREGA", "", ""], { 0: sectionHeaderStyle, 1: sectionHeaderStyle, 2: sectionHeaderStyle, 3: sectionHeaderStyle, 4: sectionHeaderStyle, 5: sectionHeaderStyle });
    const addrStartRow = rows.length;
    addRow([companyName, "", "", `${customer?.nome || "—"}${customer?.endereco_cidade ? `(${customer.endereco_cidade}-${customer?.endereco_uf || ""})` : ""}`, "", ""], { 0: boldStyle, 3: boldStyle });
    addRow([companyAddress, "", "", customerAddress || "—", "", ""], { 0: normalStyle, 3: normalStyle });
    addRow([companyCep ? `CEP: ${companyCep}` : "", "", "", customerCity || "", "", ""], { 0: normalStyle, 3: normalStyle });
    addRow([`Email: ${companyEmail}`, "", "", customer?.endereco_cep ? `CEP: ${customer.endereco_cep}` : "", "", ""], { 0: normalStyle, 3: normalStyle });
    addRow([`Tel: ${companyPhone}`, "", "", customer?.cpf_cnpj ? `Doc: ${customer.cpf_cnpj}` : "", "", ""], { 0: normalStyle, 3: normalStyle });
    addRow([companyCnpj ? `CNPJ: ${companyCnpj}` : "", "", "", customer?.telefone ? `Tel: ${customer.telefone}` : "", "", ""], { 0: normalStyle, 3: normalStyle });
    const addrEndRow = rows.length - 1;

    // Product header
    addRow(["Nº", "Produto", "SKU", "Preço Unit.", "Qtd", "Total"], { 0: tableHeaderStyle, 1: { ...tableHeaderStyle, alignment: { horizontal: "left" as const } }, 2: tableHeaderStyle, 3: tableHeaderStyle, 4: tableHeaderStyle, 5: tableHeaderStyle });

    // Products
    group.items.forEach((item: any, idx: number) => {
      const prod = productsMap[item.product_id];
      const isEven = idx % 2 === 0;
      const rowStyle = isEven ? rowEvenStyle : rowOddStyle;
      const curStyle = isEven ? currencyEvenStyle : currencyOddStyle;
      addRow([
        idx + 1,
        item.produto_nome,
        prod?.sku || "—",
        item.preco_unitario,
        item.quantidade,
        item.preco_total,
      ], { 0: { ...rowStyle, alignment: { horizontal: "center" as const } }, 1: rowStyle, 2: rowStyle, 3: curStyle, 4: { ...rowStyle, alignment: { horizontal: "center" as const } }, 5: curStyle });

    });

    // Totals
    const isBoleto = group.forma_pagamento === "boleto";
    const itemsSubtotal = group.items.reduce((sum: number, i: any) => sum + (i.preco_unitario * i.quantidade), 0);
    const boletoFee = isBoleto ? itemsSubtotal * (taxaBoletoPercent / 100) : 0;
    const displayTotal = itemsSubtotal + boletoFee;
    const valorParcela = group.parcelas > 1 ? displayTotal / group.parcelas : displayTotal;
    const subtotalLabel = { font: { sz: 9, color: { rgb: textMuted } }, alignment: { horizontal: "right" as const } };
    const subtotalValue = { font: { sz: 9, color: { rgb: textColor } }, alignment: { horizontal: "right" as const }, numFmt: '"R$ "#,##0.00' };
    const discountStyle = { font: { sz: 9, color: { rgb: discountColor } }, alignment: { horizontal: "right" as const } };
    const discountValueStyle = { font: { sz: 9, color: { rgb: discountColor } }, alignment: { horizontal: "right" as const }, numFmt: '"R$ "#,##0.00' };

    // Discount info
    const totalOriginal = group.items.reduce((sum: number, i: any) => sum + (((i as any).preco_original || i.preco_unitario) * i.quantidade), 0);
    const totalDiscountAmt = totalOriginal - itemsSubtotal;
    if (totalDiscountAmt > 0) {
      addRow(["", "", "", "", "Valor original:", totalOriginal], { 4: { ...subtotalLabel, font: { sz: 9, color: { rgb: textMuted }, strikethrough: true } }, 5: { ...subtotalValue, font: { ...subtotalValue.font, strikethrough: true } } });
      addRow(["", "", "", "", "Descontos:", -totalDiscountAmt], { 4: discountStyle, 5: discountValueStyle });
    }

    addRow(["", "", "", "", "Subtotal:", itemsSubtotal], { 4: subtotalLabel, 5: subtotalValue });
    if (isBoleto) {
      addRow(["", "", "", "", `Taxa Boleto (${taxaBoletoPercent}%):`, boletoFee], { 4: subtotalLabel, 5: { ...subtotalValue, font: { sz: 9, color: { rgb: "F59E0B" } } } });
    }
    addRow(["", "", "", "", "Frete:", 0], { 4: subtotalLabel, 5: subtotalValue });
    addRow(["", "", "", "", "Impostos:", 0], { 4: subtotalLabel, 5: subtotalValue });
    addRow(["", "", "", "", "TOTAL:", displayTotal], { 4: totalLabelStyle, 5: totalValueStyle });

    // Payment section
    addRow(["PAGAMENTO", "", "", "", "", ""], { 0: paymentHeaderStyle, 1: paymentHeaderStyle, 2: paymentHeaderStyle, 3: paymentHeaderStyle, 4: paymentHeaderStyle, 5: paymentHeaderStyle });
    addRow(["Forma:", PAYMENT_LABELS[group.forma_pagamento] || group.forma_pagamento, "", "", "", ""], { 0: paymentLabelStyle, 1: paymentValueStyle });
    if (isBoleto && group.parcelas > 1) {
      addRow(["Entrada via Pix:", formatPrice(valorParcela), "", "", "", ""], { 0: paymentLabelStyle, 1: paymentValueStyle });
      addRow(["Parcelas Boleto:", `${group.parcelas - 1}x de ${formatPrice(valorParcela)}`, "", "", "", ""], { 0: paymentLabelStyle, 1: paymentValueStyle });
    } else {
      addRow(["Parcelas:", group.parcelas > 1 ? `${group.parcelas}x de ${formatPrice(valorParcela)}` : "À vista", "", "", "", ""], { 0: paymentLabelStyle, 1: paymentValueStyle });
    }
    addRow(["Status:", st.label, "", "", "", ""], { 0: paymentLabelStyle, 1: paymentValueStyle });
    addRow(["Vendedor:", group.vendedor?.nome || "—", "", "", "", ""], { 0: paymentLabelStyle, 1: paymentValueStyle });
    addRow(["Data:", format(new Date(group.date), "dd/MM/yyyy HH:mm"), "", "", "", ""], { 0: paymentLabelStyle, 1: paymentValueStyle });
    if (group.observacao) {
      addRow(["Observação:", group.observacao, "", "", "", ""], { 0: paymentLabelStyle, 1: { font: { sz: 9, italic: true, color: { rgb: textColor } } } });
    }

    // Build worksheet with xlsx-js-style
    const ws = XLSX_STYLE.utils.aoa_to_sheet(rows);

    // Apply all styles
    Object.entries(styles).forEach(([ref, style]) => {
      if (ws[ref]) ws[ref].s = style;
    });

    ws["!cols"] = [
      { wch: 6 }, { wch: 44 }, { wch: 18 }, { wch: 16 }, { wch: 12 }, { wch: 18 },
    ];
    const merges: import("xlsx-js-style").Range[] = [
      { s: { r: titleRow, c: 0 }, e: { r: titleRow, c: 5 } },
      { s: { r: dateRow, c: 0 }, e: { r: dateRow, c: 5 } },
      { s: { r: addrHeaderRow, c: 0 }, e: { r: addrHeaderRow, c: 2 } },
      { s: { r: addrHeaderRow, c: 3 }, e: { r: addrHeaderRow, c: 5 } },
    ];
    for (let r = addrStartRow; r <= addrEndRow; r++) {
      merges.push({ s: { r, c: 0 }, e: { r, c: 2 } });
      merges.push({ s: { r, c: 3 }, e: { r, c: 5 } });
    }
    ws["!merges"] = merges;

    const wb = XLSX_STYLE.utils.book_new();
    XLSX_STYLE.utils.book_append_sheet(wb, ws, "Pedido");
    const fileName = `pedido_${(customer?.nome || "cliente").replace(/\s+/g, "_")}_${format(new Date(group.date), "ddMMyyyy")}.xlsx`;
    XLSX_STYLE.writeFile(wb, fileName);
    toast.success(t.excelExported);
  };

  const handleExportPDF = () => {
    const doc = new jsPDF();
    const companyName = company?.razao_social || company?.nome_fantasia || "Empresa";
    const companyCnpj = company?.cnpj || "";
    const companyPhone = company?.telefone || "";
    const companyEmail = company?.email || "";
    const companyAddress = [company?.endereco_rua, company?.endereco_numero, company?.endereco_bairro].filter(Boolean).join(", ");
    const companyCity = [company?.endereco_cidade, company?.endereco_uf].filter(Boolean).join(", ");
    const companyCep = company?.endereco_cep || "";
    const customerAddress = [customer?.endereco_rua, customer?.endereco_numero, customer?.endereco_bairro].filter(Boolean).join(", ");
    const customerCity = [customer?.endereco_cidade, customer?.endereco_uf].filter(Boolean).join(", ");

    // Helper to convert hex to RGB
    const hexToRgb = (hex: string): [number, number, number] => {
      const h = hex.replace("#", "");
      return [parseInt(h.substring(0, 2), 16), parseInt(h.substring(2, 4), 16), parseInt(h.substring(4, 6), 16)];
    };

    // Store configured colors
    const primaryHex = storeConfig?.cor_primaria || "#1E3A5F";
    const secondaryHex = storeConfig?.cor_secundaria || "#0f172a";
    const primaryRgb = hexToRgb(primaryHex);
    const secondaryRgb = hexToRgb(secondaryHex);

    // Theme-aware RGB colors using store colors
    const mainBg: [number, number, number] = isDark ? secondaryRgb : primaryRgb;
    const accentRgb: [number, number, number] = primaryRgb;
    const textMain: [number, number, number] = isDark ? [226, 232, 240] : [0, 0, 0];
    const textMuted: [number, number, number] = isDark ? [148, 163, 184] : [68, 68, 68];
    const pageBg: [number, number, number] = isDark ? secondaryRgb : [255, 255, 255];
    const rowAltBg: [number, number, number] = isDark ? [Math.min(secondaryRgb[0] + 15, 255), Math.min(secondaryRgb[1] + 15, 255), Math.min(secondaryRgb[2] + 15, 255)] : [240, 244, 248];
    const paymentBg: [number, number, number] = isDark ? [13, 51, 32] : [45, 106, 79];
    const paymentAccent: [number, number, number] = isDark ? [52, 211, 153] : [45, 106, 79];
    const discountRgb: [number, number, number] = [16, 185, 129];

    // Background fill for dark mode
    if (isDark) {
      doc.setFillColor(...pageBg);
      doc.rect(0, 0, 210, 297, "F");
    }

    // Title bar
    doc.setFillColor(...mainBg);
    doc.rect(0, 0, 210, 20, "F");
    doc.setTextColor(255, 255, 255);
    doc.setFontSize(16);
    doc.setFont("helvetica", "bold");
    doc.text("COTAÇÃO / PEDIDO", 105, 13, { align: "center" });

    doc.setFontSize(9);
    doc.text(`Pedido #${group.order_number || "—"}`, 14, 8);
    doc.text(`Data: ${format(new Date(group.date), "dd/MM/yyyy HH:mm")}`, 195, 8, { align: "right" });

    let y = 30;

    // Addresses side by side
    doc.setFontSize(8);
    doc.setTextColor(...accentRgb);
    doc.setFont("helvetica", "bold");
    doc.text("REMETENTE", 14, y);
    doc.text("ENDEREÇO DE ENTREGA", 112, y);
    doc.setDrawColor(...accentRgb);
    doc.setLineWidth(0.5);
    doc.line(14, y + 1, 90, y + 1);
    doc.line(112, y + 1, 196, y + 1);
    y += 6;

    doc.setTextColor(...textMain);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(10);
    doc.text(companyName, 14, y);
    doc.text(customer?.nome || "—", 112, y);
    y += 5;

    doc.setFont("helvetica", "normal");
    doc.setFontSize(8);
    doc.setTextColor(...textMuted);
    const leftLines = [companyAddress, companyCity, companyCep ? `CEP: ${companyCep}` : "", `Email: ${companyEmail}`, `Tel: ${companyPhone}`, companyCnpj ? `CNPJ: ${companyCnpj}` : ""].filter(Boolean);
    const rightLines = [customerAddress, customerCity, customer?.endereco_cep ? `CEP: ${customer.endereco_cep}` : "", customer?.cpf_cnpj ? `Doc: ${customer.cpf_cnpj}` : "", customer?.email ? `Email: ${customer.email}` : "", customer?.telefone ? `Tel: ${customer.telefone}` : ""].filter(Boolean);

    const maxLines = Math.max(leftLines.length, rightLines.length);
    for (let i = 0; i < maxLines; i++) {
      if (leftLines[i]) doc.text(leftLines[i], 14, y);
      if (rightLines[i]) doc.text(rightLines[i], 112, y);
      y += 4;
    }
    y += 4;

    // Product table
    const tableBody: any[][] = [];
    group.items.forEach((item: any, idx: number) => {
      const prod = productsMap[item.product_id];
      tableBody.push([
        (idx + 1).toString(),
        item.produto_nome,
        prod?.sku || "—",
        formatPrice(item.preco_unitario),
        item.quantidade.toString(),
        formatPrice(item.preco_total),
      ]);
    });

    autoTable(doc, {
      startY: y,
      head: [["Nº", "Produto", "SKU", "Preço Unit.", "Qtd", "Total"]],
      body: tableBody,
      theme: "grid",
      headStyles: {
        fillColor: accentRgb,
        textColor: [255, 255, 255],
        fontStyle: "bold",
        fontSize: 9,
      },
      styles: {
        fontSize: 8,
        cellPadding: 3,
        textColor: textMain,
        ...(isDark ? { fillColor: pageBg } : {}),
      },
      alternateRowStyles: { fillColor: rowAltBg },
      columnStyles: {
        0: { halign: "center", cellWidth: 12 },
        1: { cellWidth: 65 },
        2: { cellWidth: 25 },
        3: { halign: "right", cellWidth: 28 },
        4: { halign: "center", cellWidth: 15 },
        5: { halign: "right", cellWidth: 28 },
      },
      margin: { left: 14, right: 14 },
    });

    y = (doc as any).lastAutoTable.finalY + 6;

    // Totals
    const totalsX = 140;
    const isBoleto = group.forma_pagamento === "boleto";
    const itemsSubtotal = group.items.reduce((sum: number, i: any) => sum + (i.preco_unitario * i.quantidade), 0);
    const boletoFee = isBoleto ? itemsSubtotal * (taxaBoletoPercent / 100) : 0;
    const displayTotal = itemsSubtotal + boletoFee;
    const valorParcela = group.parcelas > 1 ? displayTotal / group.parcelas : displayTotal;

    doc.setFontSize(9);
    doc.setFont("helvetica", "normal");
    doc.setTextColor(...textMuted);

    // Discount info
    const totalOriginal = group.items.reduce((sum: number, i: any) => sum + (((i as any).preco_original || i.preco_unitario) * i.quantidade), 0);
    const totalDiscountAmt = totalOriginal - itemsSubtotal;
    if (totalDiscountAmt > 0) {
      doc.text("Valor original:", totalsX, y);
      doc.text(formatPrice(totalOriginal), 196, y, { align: "right" });
      y += 5;
      doc.setTextColor(...discountRgb);
      doc.text("Descontos:", totalsX, y);
      doc.text(`- ${formatPrice(totalDiscountAmt)}`, 196, y, { align: "right" });
      y += 5;
      doc.setTextColor(...textMuted);
    }

    doc.text("Subtotal:", totalsX, y);
    doc.setTextColor(...textMain);
    doc.text(formatPrice(itemsSubtotal), 196, y, { align: "right" });
    y += 5;
    if (isBoleto) {
      doc.setTextColor(245, 158, 11);
      doc.text(`Taxa Boleto (${taxaBoletoPercent}%):`, totalsX, y);
      doc.text(`+ ${formatPrice(boletoFee)}`, 196, y, { align: "right" });
      y += 5;
    }
    
    const freightVal = parseFloat(logisticsForm.gross_weight || "0") > 0 ? 0 : 0; // Simplified for now
    doc.setTextColor(...textMuted);
    doc.text("Frete:", totalsX, y);
    doc.setTextColor(...textMain);
    doc.text("R$ 0,00", 196, y, { align: "right" });
    y += 5;
    doc.setTextColor(...textMuted);
    doc.text("Impostos:", totalsX, y);
    doc.setTextColor(...textMain);
    doc.text("R$ 0,00", 196, y, { align: "right" });
    y += 2;

    doc.setDrawColor(...accentRgb);
    doc.setLineWidth(0.5);
    doc.line(totalsX, y, 196, y);
    y += 5;
    doc.setFont("helvetica", "bold");
    doc.setFontSize(12);
    doc.setTextColor(...accentRgb);
    doc.text("TOTAL:", totalsX, y);
    doc.text(formatPrice(displayTotal), 196, y, { align: "right" });
    y += 10;

    // Payment info
    doc.setFillColor(...paymentBg);
    doc.rect(14, y - 3, 182, 7, "F");
    doc.setTextColor(255, 255, 255);
    doc.setFontSize(9);
    doc.setFont("helvetica", "bold");
    doc.text("PAGAMENTO", 18, y + 2);
    y += 10;

    doc.setFont("helvetica", "normal");
    doc.setFontSize(9);

    const paymentInfo: [string, string][] = [
      ["Forma:", PAYMENT_LABELS[group.forma_pagamento] || group.forma_pagamento],
    ];
    if (isBoleto && group.parcelas > 1) {
      paymentInfo.push(["Entrada via Pix:", formatPrice(valorParcela)]);
      paymentInfo.push(["Parcelas Boleto:", `${group.parcelas - 1}x de ${formatPrice(valorParcela)}`]);
    } else {
      paymentInfo.push(["Parcelas:", group.parcelas > 1 ? `${group.parcelas}x de ${formatPrice(valorParcela)}` : "À vista"]);
    }
    paymentInfo.push(["Status:", st.label]);
    paymentInfo.push(["Vendedor:", group.vendedor?.nome || "—"]);

    paymentInfo.forEach(([label, value]) => {
      doc.setFont("helvetica", "bold");
      doc.setTextColor(...paymentAccent);
      doc.text(label, 18, y);
      doc.setFont("helvetica", "normal");
      doc.setTextColor(...textMain);
      doc.text(value, 50, y);
      y += 5;
    });

    if (group.observacao) {
      y += 2;
      doc.setFont("helvetica", "bold");
      doc.setTextColor(...paymentAccent);
      doc.text("Observação:", 18, y);
      doc.setFont("helvetica", "italic");
      doc.setTextColor(...textMain);
      doc.text(`"${group.observacao}"`, 50, y);
    }

    // Kit components
    const kitItemsInOrder = group.items.filter((i: any) => i.kit_id);
    if (kitItemsInOrder.length > 0) {
      y += 10;
      if (y > 260) { doc.addPage(); y = 20; if (isDark) { doc.setFillColor(...pageBg); doc.rect(0, 0, 210, 297, "F"); } }
      
      kitItemsInOrder.forEach((item: any) => {
        const components = kitComponentsMap[item.kit_id] || [];
        if (components.length === 0) return;

        doc.setTextColor(...accentRgb);
        doc.setFont("helvetica", "bold");
        doc.setFontSize(9);
        doc.text(`Composição do Kit: ${item.produto_nome}`, 14, y);
        y += 2;

        const kitBody = components.map((comp: any) => {
          const prod = comp.product;
          const snKey = `${item.id}_${comp.id}`;
          const snText = "";
          return [
            prod?.name || "Produto",
            prod?.sku || "—",
            comp.quantity.toString(),
            (comp.quantity * item.quantidade).toString(),
            snText,
          ];
        });

        autoTable(doc, {
          startY: y,
          head: [["Produto", "SKU", "Qtd/Kit", "Total", "SNs"]],
          body: kitBody,
          theme: "grid",
          headStyles: { fillColor: accentRgb, textColor: [255, 255, 255], fontStyle: "bold", fontSize: 8 },
          styles: {
            fontSize: 7,
            cellPadding: 2,
            textColor: textMain,
            ...(isDark ? { fillColor: pageBg } : {}),
          },
          alternateRowStyles: { fillColor: rowAltBg },
          margin: { left: 14, right: 14 },
        });
        y = (doc as any).lastAutoTable.finalY + 6;
      });
    }

    // Footer
    const pageCount = doc.getNumberOfPages();
    for (let i = 1; i <= pageCount; i++) {
      doc.setPage(i);
      if (isDark && i > 1) { doc.setFillColor(...pageBg); doc.rect(0, 0, 210, 297, "F"); }
      doc.setFontSize(7);
      doc.setTextColor(150, 150, 150);
      doc.setFont("helvetica", "normal");
      doc.text(`Gerado em ${format(new Date(), "dd/MM/yyyy HH:mm")} · Página ${i}/${pageCount}`, 105, 290, { align: "center" });
    }

    const fileName = `pedido_${(customer?.nome || "cliente").replace(/\s+/g, "_")}_${format(new Date(group.date), "ddMMyyyy")}.pdf`;
    doc.save(fileName);
    toast.success(t.pdfGenerated);
  };

  const OrderDetailView = ({ group, effectiveStatus, onBack, productsMap, company }: any) => {
    const st = getStatusMap(t)[effectiveStatus || group.status] || { label: group.status, color: "bg-gray-100 text-gray-800", icon: Clock };
    return (
      <>
        <div className="flex items-center gap-3 flex-wrap">
        <Button variant="ghost" size="icon" onClick={onBack}>
          <ArrowLeft className={`h-5 w-5 ${theme.textPrimary}`} />
        </Button>
        <div className="flex-1 min-w-0">
          <h2 className={`text-lg font-bold ${theme.textPrimary}`}>
            {t.orderDetail} · {format(new Date(group.date), "dd/MM/yyyy")}
          </h2>
          <p className={`text-xs ${theme.textMuted}`}>
            {group.items.length} {group.items.length === 1 ? t.product : t.products} · {format(new Date(group.date), "HH:mm")}
          </p>
        </div>
        <Badge className={st.color}>{st.label}</Badge>
        <Badge variant="outline" className={`text-xs gap-1 ${isDark ? "border-white/20" : "border-border"}`}>
          {group.forma_entrega === "retirada" ? "📦 Retirada" : "🚚 Envio"}
        </Badge>
        {group.status === "pendente" && (
          <>
            <Button
              size="sm"
              onClick={() => saveSNs.mutate()}
              disabled={saveSNs.isPending}
              className="gap-2 bg-emerald-600 hover:bg-emerald-700 text-white"
            >
              <CheckCircle className="h-4 w-4" />
              Confirmar Pedido
            </Button>
            <Button
              size="sm"
              variant="outline"
              className="gap-2 border-destructive/50 text-destructive hover:bg-destructive hover:text-white"
              onClick={() => setCancelDialogOpen(true)}
            >
              <Ban className="h-4 w-4" />
              {t.cancelOrder}
            </Button>
          </>
        )}
        {group.status !== "pendente" && group.status !== "cancelado" && (
          <Button
            size="sm"
            disabled
            className="gap-2 bg-emerald-600/80 text-white cursor-default opacity-100"
          >
            <CheckCircle className="h-4 w-4" />
            Pedido Confirmado
          </Button>
        )}
      </div>

      <div className="w-full mt-6">
        <h3 className="text-lg font-semibold mb-4 px-1">Parametrização Fiscal e Logística</h3>
        <Tabs defaultValue="geral" className="w-full">
            <TabsList className="flex flex-wrap w-full justify-start overflow-auto">
              <TabsTrigger value="geral">Geral</TabsTrigger>
              <TabsTrigger value="destinatario">Destinatário</TabsTrigger>
              <TabsTrigger value="produtos">Itens</TabsTrigger>
              <TabsTrigger value="financeiro">Financeiro</TabsTrigger>
              <TabsTrigger value="logistica">Logística</TabsTrigger>
              <TabsTrigger value="fiscal">Fiscal (Spedy)</TabsTrigger>
            </TabsList>

            <TabsContent value="geral" className="p-4 bg-card rounded-b-lg border-x border-b">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                 <div>
                    <Label>Natureza da Operação</Label>
                    <Input value={fiscalForm.operationNature} onChange={(e) => setFiscalForm(prev => ({...prev, operationNature: e.target.value}))} />
                 </div>
                 <div>
                    <Label>Finalidade</Label>
                    <Select value={fiscalForm.purposeType} onValueChange={(v) => setFiscalForm(prev => ({...prev, purposeType: v}))}>
                        <SelectTrigger><SelectValue /></SelectTrigger>
                        <SelectContent>
                            <SelectItem value="normal">Normal</SelectItem>
                            <SelectItem value="complementary">Complementar</SelectItem>
                            <SelectItem value="adjustment">Ajuste</SelectItem>
                            <SelectItem value="devolution">Devolução</SelectItem>
                        </SelectContent>
                    </Select>
                 </div>
              </div>
            </TabsContent>

            <TabsContent value="destinatario" className="p-4 space-y-4 bg-card rounded-b-lg border-x border-b">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                 <div className="md:col-span-2"><Label>Nome / Razão Social</Label><Input value={customerForm.name} onChange={e => setCustomerForm(p => ({...p, name: e.target.value}))} /></div>
                 <div><Label>CPF/CNPJ</Label><Input value={customerForm.document} onChange={e => setCustomerForm(p => ({...p, document: e.target.value}))} /></div>
                 <div><Label>Inscrição Estadual</Label><Input value={customerForm.stateRegistration} onChange={e => setCustomerForm(p => ({...p, stateRegistration: e.target.value}))} /></div>
                 <div><Label>E-mail</Label><Input value={customerForm.email} onChange={e => setCustomerForm(p => ({...p, email: e.target.value}))} /></div>
                 <div><Label>Telefone</Label><Input value={customerForm.phone} onChange={e => setCustomerForm(p => ({...p, phone: e.target.value}))} /></div>
              </div>
              <Separator className="my-2" />
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                 <div className="md:col-span-2"><Label>Endereço</Label><Input value={customerForm.street} onChange={e => setCustomerForm(p => ({...p, street: e.target.value}))} /></div>
                 <div><Label>Número</Label><Input value={customerForm.number} onChange={e => setCustomerForm(p => ({...p, number: e.target.value}))} /></div>
                 <div><Label>Complemento</Label><Input value={customerForm.complement} onChange={e => setCustomerForm(p => ({...p, complement: e.target.value}))} /></div>
                 <div><Label>Bairro</Label><Input value={customerForm.district} onChange={e => setCustomerForm(p => ({...p, district: e.target.value}))} /></div>
                 <div><Label>CEP</Label><Input value={customerForm.postalCode} onChange={e => setCustomerForm(p => ({...p, postalCode: e.target.value}))} /></div>
                 <div><Label>Cidade</Label><Input value={customerForm.city} onChange={e => setCustomerForm(p => ({...p, city: e.target.value}))} /></div>
                 <div><Label>UF</Label><Input value={customerForm.state} onChange={e => setCustomerForm(p => ({...p, state: e.target.value}))} /></div>
              </div>
            </TabsContent>

            <TabsContent value="produtos" className="p-4 bg-card rounded-b-lg border-x border-b">
              <div className="space-y-4">
                {group.items.map((item: any) => (
                    <div key={item.id} className="p-3 border rounded-lg space-y-3">
                       <div className="font-medium">{item.produto_nome} (Qtd: {item.quantidade})</div>
                       <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                          <div><Label className="text-xs">NCM</Label><Input className="h-8 text-xs" value={itemsFiscal[item.id]?.ncm || ""} onChange={e => setItemsFiscal(p => ({...p, [item.id]: {...p[item.id], ncm: e.target.value}}))} /></div>
                          <div><Label className="text-xs">CFOP</Label><Input className="h-8 text-xs" value={itemsFiscal[item.id]?.cfop || ""} onChange={e => setItemsFiscal(p => ({...p, [item.id]: {...p[item.id], cfop: e.target.value}}))} /></div>
                          <div><Label className="text-xs">CEST</Label><Input className="h-8 text-xs" value={itemsFiscal[item.id]?.cest || ""} onChange={e => setItemsFiscal(p => ({...p, [item.id]: {...p[item.id], cest: e.target.value}}))} /></div>
                          <div><Label className="text-xs">Origem</Label>
                            <Select value={itemsFiscal[item.id]?.origin || "0"} onValueChange={v => setItemsFiscal(p => ({...p, [item.id]: {...p[item.id], origin: v}}))}>
                              <SelectTrigger className="h-8 text-xs"><SelectValue /></SelectTrigger>
                              <SelectContent>
                                <SelectItem value="0">0 - Nacional</SelectItem>
                                <SelectItem value="1">1 - Estrangeira (Importação Direta)</SelectItem>
                                <SelectItem value="2">2 - Estrangeira (Mercado Interno)</SelectItem>
                              </SelectContent>
                            </Select>
                          </div>
                       </div>
                    </div>
                ))}
              </div>
            </TabsContent>

            <TabsContent value="financeiro" className="p-4 space-y-4 bg-card rounded-b-lg border-x border-b">
               <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div><Label>Forma de Pagamento</Label><Input value={group.forma_pagamento} disabled /></div>
                  <div><Label>Valor Total</Label><Input value={formatPrice(group.totalPrice)} disabled /></div>
               </div>
            </TabsContent>

            <TabsContent value="logistica" className="p-4 space-y-4 bg-card rounded-b-lg border-x border-b">
               <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div><Label>Modalidade Frete</Label><Select value={logisticsForm.freightModality} onValueChange={(v) => setLogisticsForm(p => ({...p, freightModality: v}))}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent><SelectItem value="0">0 - CIF (Remetente)</SelectItem><SelectItem value="1">1 - FOB (Destinatário)</SelectItem><SelectItem value="9">9 - Sem Frete</SelectItem></SelectContent></Select></div>
                  <div><Label>Transportadora</Label><Input value={logisticsForm.carrier_name} onChange={e => setLogisticsForm(p => ({...p, carrier_name: e.target.value}))} /></div>
                  <div><Label>Placa Veículo</Label><Input value={logisticsForm.vehicle_plate} onChange={e => setLogisticsForm(p => ({...p, vehicle_plate: e.target.value}))} /></div>
                  <div><Label>UF Veículo</Label><Input value={logisticsForm.vehicle_state} onChange={e => setLogisticsForm(p => ({...p, vehicle_state: e.target.value}))} /></div>
                  <div><Label>Qtd Volumes</Label><Input type="number" value={logisticsForm.volume_quantity} onChange={e => setLogisticsForm(p => ({...p, volume_quantity: e.target.value}))} /></div>
                  <div><Label>Espécie Volumes</Label><Input value={logisticsForm.volume_type} onChange={e => setLogisticsForm(p => ({...p, volume_type: e.target.value}))} /></div>
                  <div><Label>Peso Líquido (kg)</Label><Input type="number" value={logisticsForm.net_weight} onChange={e => setLogisticsForm(p => ({...p, net_weight: e.target.value}))} /></div>
                  <div><Label>Peso Bruto (kg)</Label><Input type="number" value={logisticsForm.gross_weight} onChange={e => setLogisticsForm(p => ({...p, gross_weight: e.target.value}))} /></div>
               </div>
            </TabsContent>

            <TabsContent value="fiscal" className="p-4 space-y-4 bg-card rounded-b-lg border-x border-b">
              <div className="grid grid-cols-1 gap-4">
                 <div>
                    <Label>Informações Adicionais (Contribuinte)</Label>
                    <Textarea value={fiscalForm.additionalInformation} onChange={(e) => setFiscalForm(prev => ({...prev, additionalInformation: e.target.value}))} rows={3} />
                 </div>
                 <div>
                    <Label>Informações Complementares (Fisco)</Label>
                    <Textarea value={fiscalForm.fiscoInformation} onChange={(e) => setFiscalForm(prev => ({...prev, fiscoInformation: e.target.value}))} rows={3} />
                 </div>
              </div>
            </TabsContent>

          </Tabs>
        </div>

        <div className="flex flex-wrap gap-2 mt-4 pt-4 border-t">



        {group.status === "cancelado" && (
          <Button
            size="sm"
            variant="destructive"
            className="gap-2"
            onClick={() => setDeleteDialogOpen(true)}
          >
            <Trash2 className="h-4 w-4" />
            Deletar
          </Button>
        )}
        {customer?.telefone && group.status !== "cancelado" && (
          <Button
            size="sm"
            variant="outline"
            className="gap-2 border-emerald-500/50 text-emerald-600 hover:bg-emerald-500 hover:text-white"
            onClick={() => {
              const tel = String(customer.telefone).replace(/\D/g, "");
              const itens = group.items.map((i: any) => {
                const obs = i.observacoes || i.observacao;
                return `• ${i.quantidade}x ${i.produto_nome}${obs ? ` _(${obs})_` : ""}`;
              }).join("\n");
              const end = [customer.endereco_rua, customer.endereco_numero, customer.endereco_bairro, customer.endereco_cidade, customer.endereco_uf]
                .filter(Boolean).join(", ");
              const isRetirada = group.forma_entrega === "retirada";
              const previsao = isRetirada ? "20 a 30 minutos (retirada)" : "35 a 45 minutos";
              const statusLabel = STATUS_MAP[group.status]?.label || group.status;
              const msg =
                `*Pedido #${group.order_number || "—"}*\n\n` +
                `✅ *Status:* Confirmado pelo estabelecimento\n` +
                `🍽️ *Itens do pedido:*\n${itens}\n\n` +
                `💰 *Total:* ${formatPrice(group.totalPrice)}\n` +
                `💳 *Pagamento:* ${PAYMENT_LABELS[group.forma_pagamento] || group.forma_pagamento}\n` +
                `${isRetirada ? "📦 *Retirada no local*" : `📍 *Entrega:* ${end || "endereço a confirmar"}`}\n` +
                `🕒 *Pedido feito às:* ${format(new Date(group.date), "dd/MM/yyyy HH:mm")}\n` +
                `⏱️ *Previsão:* ${previsao}\n` +
                `👨‍🍳 *Status atual:* ${statusLabel}\n\n` +
                `Qualquer dúvida é só responder por aqui. Obrigado pela preferência! 🙌`;
              window.open(`https://wa.me/55${tel}?text=${encodeURIComponent(msg)}`, "_blank");
            }}
          >
            <Send className="h-4 w-4" />
            WhatsApp
          </Button>
        )}
        {/* Ordem de Retirada movida para Gestão de Armazém → Expedição */}
        <Button variant="outline" size="sm" onClick={handleExportExcel} className="gap-2">
          <FileSpreadsheet className="h-4 w-4" />
          Excel
        </Button>
        <Button variant="outline" size="sm" onClick={handleExportPDF} className="gap-2">
          <FileText className="h-4 w-4" />
          PDF
        </Button>
      </div>
      </>
    );
  };

  return (
    <div className="space-y-6">
      <OrderDetailView 
        group={group} 
        effectiveStatus={effectiveStatus} 
        onBack={onBack} 
        productsMap={productsMap} 
        company={company} 
      />

      {/* Kit Composition */}
      {kitIds.length > 0 && (
        <div className="space-y-4">
          {group.items.filter((item: any) => item.kit_id).map((item: any) => {
            const components = kitComponentsMap[item.kit_id] || [];
            if (components.length === 0) return null;
            return (
              <div key={item.id} className={`${theme.cardBg} border ${theme.border} rounded-lg overflow-hidden`}>
                <div className={`px-5 py-3 border-b ${theme.border} flex items-center gap-2`}>
                  <Package className="h-4 w-4 text-primary" />
                  <span className={`text-sm font-semibold ${theme.textPrimary}`}>
                    {t.kitComposition}: {item.produto_nome}
                  </span>
                  <Badge variant="secondary" className="text-xs">{components.length} {t.orderComponents}</Badge>
                </div>
                <div className="divide-y divide-border">
                  {/* Header */}
                  <div className={`grid grid-cols-[1fr_100px_60px_70px] px-4 py-2.5`}>
                    <span className={`font-medium ${theme.textMuted} text-xs`}>{t.product}</span>
                    <span className={`font-medium ${theme.textMuted} text-xs`}>SKU</span>
                    <span className={`font-medium ${theme.textMuted} text-xs text-center`}>{t.orderQtyCol}</span>
                    <span className={`font-medium ${theme.textMuted} text-xs text-center`}>{t.total}</span>
                  </div>

                  {components.map((comp: any) => {
                    const prod = comp.product;
                    const totalQty = comp.quantity * item.quantidade;
                    const snKey = `${item.id}_${comp.id}`;
                    const selectedCompSNs = kitCompSnSelections[snKey] || [];
                    const availCompSerials = kitCompSerials[comp.product_id] || [];
                    const isActiveComp = activeKitCompSn === snKey;
                    const filteredAvail = availCompSerials
                      .filter((s: any) => !selectedCompSNs.includes(s.id))
                      .filter((s: any) => !kitCompSnSearch || s.serial_number.toLowerCase().includes(kitCompSnSearch.toLowerCase()));

                    return (
                      <div key={comp.id} className="px-4 py-3">
                        <div className="grid grid-cols-[1fr_100px_60px_70px] items-center">
                          <div className="flex items-center gap-3">
                            <div className="shrink-0 w-10 h-10 rounded-md overflow-hidden bg-muted flex items-center justify-center">
                              {prod?.thumbnail ? (
                                <img src={prod.thumbnail} alt={prod?.name} className="w-full h-full object-cover" />
                              ) : (
                                <ImageIcon className="h-4 w-4 text-muted-foreground/40" />
                              )}
                            </div>
                            <div className="min-w-0">
                              <span className={`font-medium ${theme.textPrimary} block`}>{prod?.name || "Produto"}</span>
                              {comp.deduct_stock === false && (
                                <span className="text-[10px] uppercase font-semibold text-amber-600 dark:text-amber-400">Sem baixa de estoque</span>
                              )}
                            </div>
                          </div>
                          <span className={`${theme.textMuted} text-xs`}>{prod?.sku || "—"}</span>
                          <span className={`text-center ${theme.textPrimary}`}>{comp.quantity}</span>
                          <span className={`text-center ${theme.textPrimary} font-medium`}>{totalQty}</span>
                        </div>

                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Cancel reason (shown when cancelled) */}
      {group.status === "cancelado" && group.items[0]?.motivo_cancelamento && (
        <div className={`${theme.cardBg} border border-destructive/30 p-5 rounded-lg space-y-2`}>
          <p className="text-xs font-semibold uppercase tracking-wider text-destructive">{t.orderCancellationReason}</p>
          <p className={`text-sm ${theme.textPrimary} italic`}>"{group.items[0].motivo_cancelamento}"</p>
        </div>
      )}

      {/* Cancel Dialog */}
      <Dialog open={cancelDialogOpen} onOpenChange={setCancelDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t.cancelOrder}</DialogTitle>
          </DialogHeader>
          <div className="space-y-3 py-2">
            <p className="text-sm text-muted-foreground">
              {t.cancelOrderDesc} {group.items.length} {group.items.length === 1 ? t.item : t.items}.
            </p>
            <Textarea
              placeholder={t.cancelReasonPlaceholder}
              value={cancelReason}
              onChange={(e) => setCancelReason(e.target.value)}
              rows={3}
            />
          </div>
          <DialogFooter>
            <Button variant="ghost" onClick={() => setCancelDialogOpen(false)}>
              {t.back}
            </Button>
            <Button
              variant="destructive"
              disabled={!cancelReason.trim() || cancelOrder.isPending}
              onClick={() => cancelOrder.mutate(cancelReason.trim())}
            >
              <Ban className="h-4 w-4 mr-2" />
              {t.confirmCancellation}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Pickup Order Dialog */}
      <Dialog open={pickupDialogOpen} onOpenChange={(open) => {
        if (!open) { setPickupDialogOpen(false); setPickupSignedFile(null); setPickupSignedUrl(null); }
      }}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <ClipboardList className="h-5 w-5 text-primary" />
              {pickupStep === "form" ? "Ordem de Retirada" : "Anexar Termo Assinado"}
            </DialogTitle>
          </DialogHeader>

          {pickupStep === "form" ? (
            <>
              <p className="text-sm text-muted-foreground">
                Preencha os dados para autorizar a retirada do pedido <strong>#{group.order_number || "—"}</strong>. Um termo de autorização em PDF será gerado automaticamente.
              </p>
              <div className="space-y-4 pt-1 max-h-[60vh] overflow-y-auto pr-1">
                <div className="space-y-2">
                  <Label>Quem autoriza a retirada <span className="text-destructive">*</span></Label>
                  <div className="relative">
                    <User className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                    <Input value={pickupAutorizante} onChange={(e) => setPickupAutorizante(e.target.value)} placeholder="Nome completo de quem autoriza" className="pl-10" />
                  </div>
                </div>
                <div className="space-y-2">
                  <Label>CPF de quem autoriza <span className="text-destructive">*</span></Label>
                  <Input value={pickupAutorizanteCpf} onChange={(e) => setPickupAutorizanteCpf(e.target.value)} placeholder="000.000.000-00" />
                </div>
                <div className="space-y-2">
                  <Label>Quem vai retirar a mercadoria <span className="text-destructive">*</span></Label>
                  <div className="relative">
                    <User className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                    <Input value={pickupRecebedor} onChange={(e) => setPickupRecebedor(e.target.value)} placeholder="Nome completo do recebedor" className="pl-10" />
                  </div>
                </div>
                <div className="space-y-2">
                  <Label>CPF de quem retira <span className="text-destructive">*</span></Label>
                  <Input value={pickupRecebedorCpf} onChange={(e) => setPickupRecebedorCpf(e.target.value)} placeholder="000.000.000-00" />
                </div>
                <div className="space-y-2">
                  <Label>Local de retirada</Label>
                  <Input value={pickupLocalRetirada} onChange={(e) => setPickupLocalRetirada(e.target.value)} placeholder="Ex: DMARI Locação, Transportes e Logística LTDA (Filial em Imperatriz-MA)" />
                </div>
                <div className="space-y-2">
                  <Label>Empresa/Pessoa destinatária <span className="text-destructive">*</span></Label>
                  <Input value={pickupDestinatarioNome} onChange={(e) => setPickupDestinatarioNome(e.target.value)} placeholder="Nome/Razão Social do destinatário" />
                </div>
                <div className="space-y-2">
                  <Label>CNPJ/CPF do destinatário</Label>
                  <Input value={pickupDestinatarioCnpjCpf} onChange={(e) => setPickupDestinatarioCnpjCpf(e.target.value)} placeholder="00.000.000/0000-00 ou 000.000.000-00" />
                </div>
                <div className="space-y-2">
                  <Label>Descrição da mercadoria</Label>
                  <Textarea value={pickupDescricaoMercadoria} onChange={(e) => setPickupDescricaoMercadoria(e.target.value)} placeholder="Ex: 2 un. de Dispersores de Sólidos (um para T25P e um para T70P)" rows={2} />
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div className="space-y-2">
                    <Label>Modelo do veículo</Label>
                    <Input value={pickupModeloVeiculo} onChange={(e) => setPickupModeloVeiculo(e.target.value)} placeholder="Ex: Fiat Strada" />
                  </div>
                  <div className="space-y-2">
                    <Label>Cor do veículo</Label>
                    <Input value={pickupCorVeiculo} onChange={(e) => setPickupCorVeiculo(e.target.value)} placeholder="Ex: Branca" />
                  </div>
                  <div className="space-y-2">
                    <Label>Placa do veículo</Label>
                    <Input value={pickupPlaca} onChange={(e) => setPickupPlaca(e.target.value.toUpperCase())} placeholder="ABC-1234" maxLength={8} />
                  </div>
                </div>
                <div className="space-y-2">
                  <Label>Responsável pela venda <span className="text-destructive">*</span></Label>
                  <Input value={pickupResponsavelVenda} onChange={(e) => setPickupResponsavelVenda(e.target.value)} placeholder="Nome do vendedor responsável" />
                </div>
              </div>
              <DialogFooter className="gap-2">
                <Button variant="outline" onClick={() => setPickupDialogOpen(false)}>Cancelar</Button>
                <Button
                  onClick={async () => {
                    if (!pickupAutorizante.trim()) { toast.error("Informe quem autoriza a retirada."); return; }
                    if (!pickupAutorizanteCpf.trim()) { toast.error("Informe o CPF de quem autoriza."); return; }
                    if (!pickupRecebedor.trim()) { toast.error("Informe quem vai retirar o produto."); return; }
                    if (!pickupRecebedorCpf.trim()) { toast.error("Informe o CPF de quem retira."); return; }
                    if (!pickupDestinatarioNome.trim()) { toast.error("Informe o destinatário."); return; }
                    if (!pickupResponsavelVenda.trim()) { toast.error("Informe o responsável pela venda."); return; }
                    setSavingPickup(true);
                    try {
                      const orderNumber = group.order_number || "";
                      const { data: linkedSales } = await supabase
                        .from("sales").select("id").eq("company_id", companyId!).eq("tipo_venda", "site").ilike("notes", `%${orderNumber}%`);
                      if (linkedSales && linkedSales.length > 0) {
                        const saleIds = linkedSales.map((s: any) => s.id);
                        const { data: deliveries } = await supabase.from("pdv_deliveries").select("id").in("sale_id", saleIds);
                        const { data: { user } } = await supabase.auth.getUser();
                        const now = new Date().toISOString();
                        if (deliveries && deliveries.length > 0) {
                          for (const delivery of deliveries) {
                            await supabase.from("pdv_deliveries").update({
                              retirada_recebedor_nome: pickupRecebedor.trim(),
                              retirada_placa_veiculo: pickupPlaca.trim() || null,
                              retirada_cor_veiculo: pickupCorVeiculo.trim() || null,
                              retirada_modelo_veiculo: pickupModeloVeiculo.trim() || null,
                              retirada_responsavel_venda: pickupResponsavelVenda.trim(),
                              retirada_ordem_criada_em: now,
                              retirada_ordem_criada_por: user?.id || null,
                              status: "pendente",
                            } as any).eq("id", (delivery as any).id);
                            await supabase.from("pdv_delivery_history" as any).insert({
                              delivery_id: (delivery as any).id,
                              status: "ordem_retirada",
                              observacao: `Ordem de retirada criada. Recebedor: ${pickupRecebedor.trim()} (CPF: ${pickupRecebedorCpf.trim()})${pickupPlaca.trim() ? ` | Veículo: ${pickupModeloVeiculo.trim()} ${pickupCorVeiculo.trim()} - ${pickupPlaca.trim()}` : ""} | Vendedor: ${pickupResponsavelVenda.trim()}`,
                              created_by: user?.id || null,
                            });
                          }
                        }
                      }

                      // Mark store orders as having pickup order created
                      const orderIds = group.items.map((i: any) => i.id);
                      await supabase.from("store_orders").update({ retirada_ordem_criada: true } as any).in("id", orderIds);

                      // Generate Authorization PDF
                      const supplierName = company?.razao_social || company?.nome_fantasia || "Fornecedor";
                      const todayStr = format(new Date(), "dd/MM/yyyy");
                      const cityUf = [company?.endereco_cidade, company?.endereco_uf].filter(Boolean).join(" - ") || "Local";
                      
                      const itemsDesc = pickupDescricaoMercadoria.trim() || group.items.map((item: any) => {
                        const prod = productsMap[item.product_id];
                        return `${item.quantidade} un. de ${prod?.name || item.produto_nome || "Produto"}`;
                      }).join(", ");

                      const doc = new jsPDF();
                      const pageWidth = doc.internal.pageSize.getWidth();
                      const margin = 20;
                      const contentWidth = pageWidth - margin * 2;
                      let y = 30;

                      doc.setFontSize(18);
                      doc.setFont("helvetica", "bold");
                      doc.text("AUTORIZAÇÃO DE RETIRADA", pageWidth / 2, y, { align: "center" });
                      y += 15;

                      doc.setDrawColor(0);
                      doc.setLineWidth(0.5);
                      doc.line(margin, y, pageWidth - margin, y);
                      y += 12;

                      doc.setFontSize(12);
                      doc.setFont("helvetica", "normal");

                      const bodyText = `Eu, ${pickupAutorizante.trim()}, portador(a) do CPF nº ${pickupAutorizanteCpf.trim()}, autorizo o(a) Sr.(a) ${pickupRecebedor.trim()}, portador(a) do CPF nº ${pickupRecebedorCpf.trim()}, a retirar a mercadoria${pickupLocalRetirada.trim() ? ` na ${pickupLocalRetirada.trim()}` : ""}, destinada a ${pickupDestinatarioNome.trim()}${pickupDestinatarioCnpjCpf.trim() ? `, inscrita no CNPJ/CPF ${pickupDestinatarioCnpjCpf.trim()}` : ""}, referente à compra de ${itemsDesc}, cujo fornecedor é a ${supplierName}.`;

                      const lines = doc.splitTextToSize(bodyText, contentWidth);
                      doc.text(lines, margin, y);
                      y += lines.length * 7 + 10;

                      if (pickupModeloVeiculo.trim() || pickupCorVeiculo.trim() || pickupPlaca.trim()) {
                        doc.setFont("helvetica", "bold");
                        doc.text("Dados do veículo utilizado para retirada da mercadoria:", margin, y);
                        y += 8;
                        doc.setFont("helvetica", "normal");
                        if (pickupModeloVeiculo.trim()) { doc.text(`Modelo: ${pickupModeloVeiculo.trim()}`, margin, y); y += 7; }
                        if (pickupCorVeiculo.trim()) { doc.text(`Cor: ${pickupCorVeiculo.trim()}`, margin, y); y += 7; }
                        if (pickupPlaca.trim()) { doc.text(`Placa: ${pickupPlaca.trim()}`, margin, y); y += 7; }
                        y += 8;
                      }

                      y = Math.max(y, 180);
                      doc.setFont("helvetica", "italic");
                      doc.setFontSize(10);
                      doc.text("(Assinatura e carimbo da Empresa, preferencialmente com CNPJ)", pageWidth / 2, y, { align: "center" });
                      y += 15;
                      doc.line(margin + 20, y, pageWidth - margin - 20, y);
                      y += 20;

                      doc.setFont("helvetica", "normal");
                      doc.setFontSize(12);
                      doc.text(`${cityUf}, ${todayStr}.`, pageWidth / 2, y, { align: "center" });

                      doc.setFontSize(8);
                      doc.setTextColor(150);
                      doc.text(`Pedido #${orderNumber} — Gerado automaticamente pelo Gestor Routiner`, pageWidth / 2, doc.internal.pageSize.getHeight() - 10, { align: "center" });
                      doc.setTextColor(0);

                      doc.save(`Termo_Autorizacao_Retirada_${orderNumber}.pdf`);

                      toast.success("Termo de Autorização gerado! Agora anexe o documento assinado para confirmar a ordem.");
                      queryClient.invalidateQueries({ queryKey: ["store-orders"] });
                      queryClient.invalidateQueries({ queryKey: ["warehouse-deliveries"] });
                      queryClient.invalidateQueries({ queryKey: ["pdv-deliveries"] });
                      queryClient.invalidateQueries({ queryKey: ["pickup-delivery-status"] });
                      setPickupStep("upload");
                    } catch (err) {
                      toast.error("Erro ao criar ordem de retirada.");
                    } finally {
                      setSavingPickup(false);
                    }
                  }}
                  disabled={savingPickup || !pickupRecebedor.trim() || !pickupAutorizante.trim() || !pickupAutorizanteCpf.trim() || !pickupRecebedorCpf.trim() || !pickupDestinatarioNome.trim() || !pickupResponsavelVenda.trim()}
                  className="gap-1"
                >
                  <Car className="h-4 w-4" />
                  {savingPickup ? "Gerando..." : "Gerar Termo de Autorização"}
                </Button>
              </DialogFooter>
            </>
          ) : (
            <>
              <p className="text-sm text-muted-foreground">
                O Termo de Autorização do pedido <strong>#{group.order_number || "—"}</strong> foi gerado e baixado. Agora, anexe o documento <strong>assinado</strong> para confirmar a ordem e enviar por e-mail.
              </p>
              <div className="space-y-4 pt-2">
                <input
                  ref={signedDocInputRef}
                  type="file"
                  accept=".pdf,.jpg,.jpeg,.png"
                  className="hidden"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) {
                      if (file.size > 10 * 1024 * 1024) {
                        toast.error("Arquivo muito grande. Máximo 10MB.");
                        return;
                      }
                      setPickupSignedFile(file);
                    }
                  }}
                />
                <div
                  onClick={() => signedDocInputRef.current?.click()}
                  className="border-2 border-dashed rounded-lg p-6 text-center cursor-pointer hover:bg-muted/50 transition-colors"
                >
                  {pickupSignedFile ? (
                    <div className="flex flex-col items-center gap-2">
                      <FileCheck className="h-10 w-10 text-emerald-500" />
                      <p className="text-sm font-medium">{pickupSignedFile.name}</p>
                      <p className="text-xs text-muted-foreground">{(pickupSignedFile.size / 1024).toFixed(0)} KB</p>
                      <Button variant="ghost" size="sm" onClick={(e) => { e.stopPropagation(); setPickupSignedFile(null); }}>
                        <X className="h-4 w-4 mr-1" /> Remover
                      </Button>
                    </div>
                  ) : (
                    <div className="flex flex-col items-center gap-2">
                      <Upload className="h-10 w-10 text-muted-foreground" />
                      <p className="text-sm font-medium">Clique para anexar o termo assinado</p>
                      <p className="text-xs text-muted-foreground">PDF, JPG ou PNG — máx. 10MB</p>
                    </div>
                  )}
                </div>
              </div>
              <DialogFooter className="gap-2">
                <Button variant="outline" onClick={() => { setPickupDialogOpen(false); setPickupSignedFile(null); }}>
                  Pular (sem anexo)
                </Button>
                <Button
                  disabled={!pickupSignedFile || uploadingSignedDoc || sendingPickupEmail}
                  onClick={async () => {
                    if (!pickupSignedFile || !companyId) return;
                    setUploadingSignedDoc(true);
                    try {
                      const orderNumber = group.order_number || "";
                      const ext = pickupSignedFile.name.split(".").pop() || "pdf";
                      const filePath = `${companyId}/termo_assinado_${orderNumber}_${Date.now()}.${ext}`;
                      
                      const { error: uploadErr } = await supabase.storage
                        .from("order-receipts")
                        .upload(filePath, pickupSignedFile);
                      if (uploadErr) throw uploadErr;

                      const { data: urlData } = supabase.storage
                        .from("order-receipts")
                        .getPublicUrl(filePath);
                      const signedDocUrl = urlData?.publicUrl || null;
                      setPickupSignedUrl(signedDocUrl);

                      // Update delivery records with signed doc URL
                      const { data: linkedSales } = await supabase
                        .from("sales").select("id").eq("company_id", companyId).eq("tipo_venda", "site").ilike("notes", `%${orderNumber}%`);
                      if (linkedSales && linkedSales.length > 0) {
                        const saleIds = linkedSales.map((s: any) => s.id);
                        const { data: deliveries } = await supabase.from("pdv_deliveries").select("id").in("sale_id", saleIds);
                        if (deliveries && deliveries.length > 0) {
                          for (const delivery of deliveries) {
                            await supabase.from("pdv_deliveries").update({
                              retirada_termo_assinado_url: signedDocUrl,
                            } as any).eq("id", (delivery as any).id);
                          }
                        }
                      }

                      // Send email notification
                      setSendingPickupEmail(true);
                      const customerName = group.customer?.nome || "Cliente";
                      const customerEmail = group.customer?.email || null;
                      const itemsList = group.items.map((item: any) => {
                        const prod = productsMap[item.product_id];
                        return {
                          nome: prod?.name || item.produto_nome || "Produto",
                          quantidade: item.quantidade,
                          preco_unitario: item.preco_unitario || 0,
                          preco_total: item.preco_total || 0,
                        };
                      });

                      await supabase.functions.invoke("notify-order-confirmation", {
                        body: {
                          company_id: companyId,
                          order_number: orderNumber,
                          customer_name: customerName,
                          customer_email: customerEmail,
                          items: itemsList,
                          forma_pagamento: group.forma_pagamento,
                          total: group.totalPrice,
                          forma_entrega: group.forma_entrega,
                          event_type: "termo_autorizacao",
                          signed_doc_url: signedDocUrl,
                          recebedor_nome: pickupRecebedor.trim(),
                          recebedor_cpf: pickupRecebedorCpf.trim(),
                          autorizante_nome: pickupAutorizante.trim(),
                          destinatario_nome: pickupDestinatarioNome.trim(),
                        },
                      });

                      toast.success("Termo assinado anexado e e-mail enviado com sucesso!");
                      queryClient.invalidateQueries({ queryKey: ["store-orders"] });
                      queryClient.invalidateQueries({ queryKey: ["warehouse-deliveries"] });
                      queryClient.invalidateQueries({ queryKey: ["pdv-deliveries"] });
                      queryClient.invalidateQueries({ queryKey: ["pickup-delivery-status"] });
                      setPickupDialogOpen(false);
                      setPickupStep("form");
                      setPickupSignedFile(null);
                      setPickupSignedUrl(null);
                    } catch (err) {
                      console.error("Error uploading signed doc:", err);
                      toast.error("Erro ao enviar o termo assinado.");
                    } finally {
                      setUploadingSignedDoc(false);
                      setSendingPickupEmail(false);
                    }
                  }}
                  className="gap-1"
                >
                  <Send className="h-4 w-4" />
                  {uploadingSignedDoc || sendingPickupEmail ? "Enviando..." : "Confirmar e Enviar por E-mail"}
                </Button>
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>

      {/* Delete Permanently Dialog */}
      <AlertDialog open={deleteDialogOpen} onOpenChange={setDeleteDialogOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Deletar pedido permanentemente</AlertDialogTitle>
            <AlertDialogDescription>
              Esta ação irá remover o pedido #{group.order_number || "—"} e todos os dados relacionados permanentemente. Esta ação não pode ser desfeita.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deleteOrderMutation.isPending}>Voltar</AlertDialogCancel>
            <AlertDialogAction
              disabled={deleteOrderMutation.isPending}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              onClick={(e) => {
                e.preventDefault();
                deleteOrderMutation.mutate();
              }}
            >
              {deleteOrderMutation.isPending ? "Deletando..." : "Deletar permanentemente"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
};

export default PDVPedidosSite;
