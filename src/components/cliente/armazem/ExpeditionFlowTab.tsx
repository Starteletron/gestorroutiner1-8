import { useEffect, useMemo, useState } from "react";
import { usePersistentFilter } from "@/hooks/usePersistentFilter";

import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useClient } from "@/contexts/ClientContext";
import { useAuth } from "@/contexts/AuthContext";
import { useClientThemeClasses } from "@/hooks/useClientThemeClasses";
import { useModuleWriteAccess } from "@/hooks/useModuleWriteAccess";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { cn } from "@/lib/utils";
import { toast } from "sonner";
import { format } from "date-fns";
import { ptBR } from "date-fns/locale";
import { requestSeparationFromOrder, requestExpeditionFromOrder } from "@/lib/warehouse-flow";
import { isIssuedInvoiceStatus, issuedSpedyInvoiceNumber } from "@/lib/invoice-status";
import { DanfeViewerDialog, type DanfePreview } from "@/components/fiscal/DanfeViewerDialog";
import {
  Plus, Trash2, CheckCircle, XCircle, Truck, Package, Search,
  FileDown, Upload, ShoppingCart, Wrench, MinusCircle, Image as ImageIcon,
} from "lucide-react";


const TYPE_LABEL: Record<string, string> = { venda: "Venda", pos_venda: "Pós-venda" };
const STATUS_LABEL: Record<string, { label: string; color: string }> = {
  em_selecao: { label: "Em seleção", color: "bg-amber-500/15 text-amber-500 border-amber-500/30" },
  reservado: { label: "Reservado", color: "bg-indigo-500/15 text-indigo-500 border-indigo-500/30" },
  validado: { label: "Validado", color: "bg-blue-500/15 text-blue-500 border-blue-500/30" },
  reprovado: { label: "Reprovado", color: "bg-red-500/15 text-red-500 border-red-500/30" },
  entregue: { label: "Entregue", color: "bg-emerald-500/15 text-emerald-500 border-emerald-500/30" },
  cancelado: { label: "Cancelado", color: "bg-slate-500/15 text-slate-500 border-slate-500/30" },
};
const WRITEOFF_TYPE: Record<string, string> = {
  perda: "Perda", dano: "Dano", uso_interno: "Uso interno", ajuste: "Ajuste", outro: "Outro",
};

type PendingSlot = React.ReactNode | ((search: string) => React.ReactNode);

/** Normaliza texto: minúsculas, sem acentos. */
const norm = (v: any) =>
  String(v ?? "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
/** Versão compacta (só letras/números) para casar "COT-2026-000044" com "cot2026000044". */
const compact = (v: string) => v.replace(/[^a-z0-9]/g, "");

/**
 * Busca livre: junta todos os campos relevantes em um único texto e exige
 * que TODOS os termos digitados apareçam (em qualquer ordem).
 */
const matchesSearch = (query: string, fields: any[]) => {
  const q = norm(query).trim();
  if (!q) return true;
  const hay = norm(fields.filter((f) => f !== null && f !== undefined && f !== "").join(" | "));
  const hayCompact = compact(hay);
  return q.split(/\s+/).every((term) => {
    if (hay.includes(term)) return true;
    const c = compact(term);
    return !!c && hayCompact.includes(c);
  });
};


const ExpeditionFlowTab = ({ pendingSlot }: { pendingSlot?: PendingSlot } = {}) => {
  const { selectedCompany } = useClient();
  const { user } = useAuth();
  const { isDark, theme } = useClientThemeClasses();
  const { canWrite } = useModuleWriteAccess();
  const queryClient = useQueryClient();
  const companyId = selectedCompany?.id;

  const canManage =
    canWrite("armazem_expedicao") ||
    canWrite("pdv_entregas") ||
    canWrite("logistica") ||
    canWrite("pdv") ||
    canWrite("gestao_armazem");

  const [tab, setTab] = useState("orders");
  const [search, setSearch] = usePersistentFilter("ExpeditionFlowTab:search", "");
  const [orderDialogOpen, setOrderDialogOpen] = useState(false);
  const [writeoffDialogOpen, setWriteoffDialogOpen] = useState(false);
  const [editOrder, setEditOrder] = useState<any>(null);
  const [filterTipo, setFilterTipo] = usePersistentFilter<string>("ExpeditionFlowTab:tipo", "all");
  const [filterStatus, setFilterStatus] = usePersistentFilter<string>("ExpeditionFlowTab:status", "all");
  const [focusedOrderId, setFocusedOrderId] = useState<string | null>(null);
  const [danfePreview, setDanfePreview] = useState<DanfePreview | null>(null);
  const [markExpeditedOrder, setMarkExpeditedOrder] = useState<any>(null);


  // ----- Queries -----
  const { data: siteExpeditions = [] } = useQuery({
    queryKey: ["site-expeditions-main", companyId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("warehouse_expeditions")
        .select("*, warehouses(nome)")
        .eq("company_id", companyId!)
        .order("created_at", { ascending: false });
      
      if (error) throw error;
      
      return (data || []).filter((exp: any) =>
        exp.observacao?.toLowerCase().includes("site") ||
        (exp.numero_nota && exp.numero_nota.length > 10)
      );
    },
    enabled: !!companyId,
  });

  const { data: orders = [] } = useQuery({
    queryKey: ["wh-orders", companyId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("warehouse_orders")
        .select("*")
        .eq("company_id", companyId!)
        .order("created_at", { ascending: false });
      if (error) throw error;
      return data || [];
    },
    enabled: !!companyId,
  });

  // Vendas do financeiro geradas a partir de cotações (podem ainda não ter pedido de armazém)
  const { data: quoteSales = [] } = useQuery({
    queryKey: ["wh-quote-sales", companyId],
    queryFn: async () => {
      const { data, error } = await (supabase as any)
        .from("sales")
        .select(
          "id, company_id, sale_number, customer_id, customer_name, quote_id, total, status, created_at, nota_fiscal_numero, nota_fiscal_url, spedy_invoice_status, spedy_invoice_number, spedy_invoice_pdf_url, sale_items(id, product_id, product_name, quantity)",
        )
        .eq("company_id", companyId!)
        .neq("status", "cancelada")
        .order("created_at", { ascending: false });
      if (error) throw error;
      return data || [];
    },
    enabled: !!companyId,
  });

  // Cotações vinculadas aos pedidos (para descartar pedidos de cotações canceladas/recusadas)
  const quoteIds = useMemo(
    () => Array.from(new Set([
      ...orders.map((o: any) => o.quote_id),
      ...(quoteSales as any[]).map((s) => s.quote_id),
    ].filter(Boolean))) as string[],
    [orders, quoteSales],
  );

  const { data: linkedQuotes = [] } = useQuery({
    queryKey: ["wh-orders-quotes", quoteIds],
    queryFn: async () => {
      if (quoteIds.length === 0) return [];
      const { data, error } = await (supabase as any)
        .from("quotes")
        .select("id, quote_number, status, converted_sale_id, deleted_at")
        .in("id", quoteIds);
      if (error) throw error;
      return data || [];
    },
    enabled: quoteIds.length > 0,
  });
  const quoteById = useMemo(() => {
    const map: Record<string, any> = {};
    linkedQuotes.forEach((q: any) => { map[q.id] = q; });
    return map;
  }, [linkedQuotes]);

  // Vendas geradas a partir dessas cotações (NF anexada/emitida)
  const { data: linkedSales = [] } = useQuery({
    queryKey: ["wh-orders-sales", quoteIds],
    queryFn: async () => {
      if (quoteIds.length === 0) return [];
      const { data, error } = await (supabase as any)
        .from("sales")
        .select(
          "id, sale_number, quote_id, total, payment_method, status, nota_fiscal_url, nota_fiscal_xml_url, nota_fiscal_numero, spedy_invoice_status, spedy_invoice_number, spedy_invoice_pdf_url, spedy_invoice_xml_url, sale_items(id, product_id, product_name, quantity)",
        )
        .in("quote_id", quoteIds);
      if (error) throw error;
      return data || [];
    },
    enabled: quoteIds.length > 0,
  });
  const saleByQuote = useMemo(() => {
    const map: Record<string, any> = {};
    linkedSales.forEach((s: any) => { if (s.quote_id) map[s.quote_id] = s; });
    return map;
  }, [linkedSales]);

  const allSaleIds = useMemo(
    () => Array.from(new Set([
      ...(quoteSales as any[]).map((sale) => sale.id),
      ...(linkedSales as any[]).map((sale) => sale.id),
    ].filter(Boolean))) as string[],
    [quoteSales, linkedSales],
  );

  // Relação confiável entre cada NF autorizada/anexada e os itens que ela realmente faturou.
  const { data: invoiceAllocations = [] } = useQuery({
    queryKey: ["wh-order-invoice-allocations", allSaleIds],
    queryFn: async () => {
      if (allSaleIds.length === 0) return [];
      const { data, error } = await (supabase as any)
        .from("order_invoice_allocations")
        .select("order_key, item_id, quantity, invoice_number, invoice_status")
        .eq("order_kind", "sale")
        .in("order_key", allSaleIds);
      if (error) throw error;
      return data || [];
    },
    enabled: allSaleIds.length > 0,
  });

  const issuedAllocationQtyBySale = useMemo(() => {
    const map: Record<string, Record<string, number>> = {};
    (invoiceAllocations as any[]).forEach((allocation) => {
      if (!isIssuedInvoiceStatus(allocation.invoice_status)) return;
      const saleKey = String(allocation.order_key || "");
      const itemKey = String(allocation.item_id || "");
      if (!saleKey || !itemKey) return;
      const quantities = (map[saleKey] ||= {});
      quantities[itemKey] = (quantities[itemKey] || 0) + (Number(allocation.quantity) || 0);
    });
    return map;
  }, [invoiceAllocations]);

  const invoicedSaleItems = (sale: any) => {
    const quantities = issuedAllocationQtyBySale[String(sale?.id || "")] || {};
    return (sale?.sale_items || []).flatMap((item: any) => {
      const quantity = quantities[String(item.id)] || 0;
      return quantity > 0 ? [{ ...item, quantity: Math.min(Number(item.quantity) || quantity, quantity) }] : [];
    });
  };

  // Comprovantes de pagamento lançados no financeiro para essas vendas
  const saleIds = useMemo(() => linkedSales.map((s: any) => s.id), [linkedSales]);
  const { data: salePayments = [] } = useQuery({
    queryKey: ["wh-orders-sale-payments", saleIds],
    queryFn: async () => {
      if (saleIds.length === 0) return [];
      const { data, error } = await (supabase as any)
        .from("company_financial_transactions")
        .select("id, reference_id, comprovante_url, status, valor, data_pagamento")
        .in("reference_id", saleIds);
      if (error) throw error;
      return data || [];
    },
    enabled: saleIds.length > 0,
  });
  const paymentBySale = useMemo(() => {
    const map: Record<string, any> = {};
    salePayments.forEach((p: any) => {
      if (!p.reference_id) return;
      const cur = map[p.reference_id];
      if (!cur || (!cur.comprovante_url && p.comprovante_url)) map[p.reference_id] = p;
    });
    return map;
  }, [salePayments]);

  /** Info fiscal/financeira de um pedido gerado por cotação. */
  const orderMeta = (o: any) => {
    const quote = o.quote_id ? quoteById[o.quote_id] : null;
    const sale = o.quote_id ? saleByQuote[o.quote_id] : null;
    const payment = sale ? paymentBySale[sale.id] : null;
    const spedyNumber = issuedSpedyInvoiceNumber(sale?.spedy_invoice_status, sale?.spedy_invoice_number);
    const nfNumero = sale?.nota_fiscal_numero || spedyNumber;
    const nfUrl = sale?.nota_fiscal_url || (spedyNumber ? sale?.spedy_invoice_pdf_url : null) || null;
    const xmlUrl = sale?.nota_fiscal_xml_url || (spedyNumber ? sale?.spedy_invoice_xml_url : null) || null;
    return { quote, sale, payment, nfNumero, nfUrl, xmlUrl };
  };

  const orderIds = orders.map((o: any) => o.id);
  const { data: items = [] } = useQuery({
    queryKey: ["wh-order-items", orderIds],
    queryFn: async () => {
      if (orderIds.length === 0) return [];
      const { data, error } = await supabase
        .from("warehouse_order_items")
        .select("*")
        .in("order_id", orderIds);
      if (error) throw error;
      return data || [];
    },
    enabled: orderIds.length > 0,
  });

  const itemsByOrder = useMemo(() => {
    const map: Record<string, any[]> = {};
    items.forEach((i: any) => {
      if (!map[i.order_id]) map[i.order_id] = [];
      map[i.order_id].push(i);
    });
    return map;
  }, [items]);

  /** Itens que podem aparecer/seguir no armazém: somente os vinculados a uma NF válida. */
  const invoicedWarehouseItems = (order: any) => {
    const orderItems = itemsByOrder[order.id] || [];
    const sale = order.quote_id ? saleByQuote[order.quote_id] : null;
    if (!sale) return orderItems;

    const billedSaleItems = invoicedSaleItems(sale);
    return orderItems.flatMap((orderItem: any) => {
      const matched = billedSaleItems.filter((saleItem: any) =>
        (orderItem.product_id && saleItem.product_id && String(orderItem.product_id) === String(saleItem.product_id)) ||
        (!orderItem.product_id && norm(orderItem.product_name) === norm(saleItem.product_name)),
      );
      const billedQuantity = matched.reduce((sum: number, item: any) => sum + (Number(item.quantity) || 0), 0);
      return billedQuantity > 0
        ? [{ ...orderItem, quantity: Math.min(Number(orderItem.quantity) || billedQuantity, billedQuantity) }]
        : [];
    });
  };

  // Separações e expedições já vinculadas a pedidos
  const { data: orderSeparations = [] } = useQuery({
    queryKey: ["wh-order-separations", orderIds],
    queryFn: async () => {
      if (orderIds.length === 0) return [];
      const { data, error } = await supabase
        .from("warehouse_separations")
        .select("id, status, warehouse_order_id, title")
        .in("warehouse_order_id", orderIds);
      if (error) throw error;
      return data || [];
    },
    enabled: orderIds.length > 0,
  });

  const { data: orderExpeditions = [] } = useQuery({
    queryKey: ["wh-order-expeditions", orderIds],
    queryFn: async () => {
      if (orderIds.length === 0) return [];
      const { data, error } = await supabase
        .from("warehouse_expeditions")
        .select("id, warehouse_order_id, numero_nota, issuer_company_id, nota_fiscal_url, created_at, baixa_estoque")
        .in("warehouse_order_id", orderIds)
        .order("created_at", { ascending: true });
      if (error) throw error;
      return data || [];
    },
    enabled: orderIds.length > 0,
  });

  const separationByOrder = useMemo(() => {
    const map: Record<string, any> = {};
    (orderSeparations as any[]).forEach((s) => {
      const cur = map[s.warehouse_order_id];
      // prioriza separações já concluídas/separadas
      if (!cur || (cur.status === "pendente" && s.status !== "pendente")) map[s.warehouse_order_id] = s;
    });
    return map;
  }, [orderSeparations]);

  /** Todas as separações de cada pedido (um pedido pode ter várias: matriz e filial). */
  const separationsByOrder = useMemo(() => {
    const map: Record<string, any[]> = {};
    (orderSeparations as any[]).forEach((s) => {
      (map[s.warehouse_order_id] ||= []).push(s);
    });
    return map;
  }, [orderSeparations]);

  const expeditionByOrder = useMemo(() => {
    const map: Record<string, any> = {};
    (orderExpeditions as any[]).forEach((e) => { map[e.warehouse_order_id] = e; });
    return map;
  }, [orderExpeditions]);

  /** Todas as expedições (notas) de cada pedido. */
  const expeditionsByOrder = useMemo(() => {
    const map: Record<string, any[]> = {};
    (orderExpeditions as any[]).forEach((e) => {
      (map[e.warehouse_order_id] ||= []).push(e);
    });
    return map;
  }, [orderExpeditions]);

  /** Quantidade ainda não faturada de cada item do pedido. */
  const pendingQty = (i: any) => Math.max(0, (Number(i.quantity) || 0) - (Number(i.qty_invoiced) || 0));

  /** Resumo do atendimento do pedido, agrupado por empresa de origem. */
  const fulfillmentSummary = (o: any) => {
    const oi = itemsByOrder[o.id] || [];
    const groups: Record<string, { name: string; qty: number; separated: number; expedited: number; invoiced: number }> = {};
    oi.forEach((i: any) => {
      const key = i.source_company_id || "sem-empresa";
      const g = (groups[key] ||= {
        name: i.source_company_name || (i.source_company_id ? "Empresa" : "Origem não informada"),
        qty: 0, separated: 0, expedited: 0, invoiced: 0,
      });
      g.qty += Number(i.quantity) || 0;
      g.separated += Number(i.qty_separated) || 0;
      g.expedited += Number(i.qty_expedited) || 0;
      g.invoiced += Number(i.qty_invoiced) || 0;
    });
    const list = Object.entries(groups).map(([id, g]) => ({ id, ...g }));
    const total = list.reduce((s, g) => s + g.qty, 0);
    const invoiced = list.reduce((s, g) => s + Math.min(g.invoiced, g.qty), 0);
    const status: "pendente" | "parcial" | "completo" =
      o.fulfillment_status || (total > 0 && invoiced >= total ? "completo" : invoiced > 0 ? "parcial" : "pendente");
    return { groups: list, total, invoiced, status, multiEmpresa: list.length > 1 };
  };

  const handleSepararPedido = (o: any) => {
    const orderItems = invoicedWarehouseItems(o);
    if (orderItems.length === 0) {
      toast.error("Este pedido ainda não possui itens faturados para separar.");
      return;
    }
    // Só leva o que ainda falta atender — permite separar em partes (matriz e filial).
    const restantes = orderItems.filter((i: any) => pendingQty(i) > 0);
    const alvo = restantes.length > 0 ? restantes : orderItems;
    if (restantes.length === 0) {
      toast.info("Todos os itens deste pedido já foram faturados — abrindo separação com os itens originais.");
    }
    requestSeparationFromOrder({
      orderId: o.id,
      orderNumber: o.order_number || o.numero || null,
      customerName: o.customer_name || o.cliente_nome || null,
      notes: o.observacao || null,
      items: alvo.map((i: any) => ({
        product_id: i.product_id,
        product_name: i.product_name,
        product_sku: i.product_sku,
        quantity: restantes.length > 0 ? pendingQty(i) : Number(i.quantity) || 1,
        order_item_id: i.id,
        source_company_id: i.source_company_id || null,
        source_company_name: i.source_company_name || null,
      })),
    });
  };

  const handleExpedirPedido = (o: any, separation?: any) => {
    const sep = separation || separationByOrder[o.id];
    const meta = orderMeta(o);
    if (!sep) {
      toast.error("Nenhuma separação vinculada a este pedido.");
      return;
    }
    requestExpeditionFromOrder({
      orderId: o.id,
      orderNumber: o.order_number || o.numero || null,
      separationId: sep.id,
      numeroNota: meta.nfNumero,
      valorNota: meta.sale?.total ?? null,
      notaFiscalUrl: meta.nfUrl,
      customerName: o.customer_name || o.cliente_nome || null,
    });
  };

  // Vendas do financeiro que ainda não geraram pedido de armazém
  const pendingSales = useMemo(() => {
    const usedQuotes = new Set(orders.map((o: any) => o.quote_id).filter(Boolean));
    const usedSaleNumbers = new Set(
      orders
        .map((o: any) => String(o.comentario || "").match(/financeiro\s*#\s*(\d+)/i)?.[1])
        .filter(Boolean)
        .map((n: any) => String(n).trim()),
    );
    return (quoteSales as any[]).filter((s) => {
      if (s.quote_id && usedQuotes.has(s.quote_id)) return false;
      if (s.sale_number != null && usedSaleNumbers.has(String(s.sale_number).trim())) return false;
      return true;
    });
  }, [quoteSales, orders]);

  const filteredPendingSales = useMemo(() => {
    return pendingSales.filter((s: any) => {
      const quote = s.quote_id ? quoteById[s.quote_id] : null;
      // Cotação excluída: o pedido não deve mais aparecer.
      if (quote?.deleted_at) return false;
      if (filterTipo !== "all" && filterTipo !== "venda") return false;
      if (filterStatus !== "all" && filterStatus !== "em_selecao") return false;
      return matchesSearch(search, [
        s.sale_number,
        s.sale_number ? `venda #${s.sale_number}` : null,
        s.customer_name,
        s.customer_document,
        s.notes,
        s.payment_method,
        s.nota_fiscal_numero,
        s.spedy_invoice_number,
        s.total,
        quote?.quote_number,
        quote?.customer_name,
        quote?.status,
        s.created_at ? format(new Date(s.created_at), "dd/MM/yyyy") : null,
        ...(s.sale_items || []).flatMap((i: any) => [i.product_name, i.product_sku]),
      ]);
    });
  }, [pendingSales, search, filterTipo, filterStatus, quoteById]);


  const buildOrderFromSale = async (sale: any) => {
      const saleItems = invoicedSaleItems(sale).filter((i: any) => i.product_id || i.product_name);
      if (saleItems.length === 0) throw new Error("Esta venda ainda não possui itens faturados em uma nota fiscal.");
      const cid = sale.company_id || companyId;
      const quote = sale.quote_id ? quoteById[sale.quote_id] : null;

      const { data: numData, error: numErr } = await supabase
        .rpc("next_warehouse_order_number", { p_company_id: cid as string, p_tipo: "venda" });
      if (numErr) throw numErr;

      const { data: created, error } = await (supabase as any)
        .from("warehouse_orders")
        .insert({
          company_id: cid,
          tipo: "venda",
          status: "em_selecao",
          order_number: numData,
          customer_id: sale.customer_id || null,
          customer_name: sale.customer_name || null,
          quote_id: sale.quote_id || null,
          quote_number: quote?.quote_number || null,
          comentario: `Gerado do pedido do financeiro #${sale.sale_number ?? ""}`.trim(),
          created_by: user?.id || null,
        })
        .select("id, order_number, customer_name")
        .single();
      if (error) throw error;

      const itemsPayload = saleItems.map((i: any) => ({
        order_id: created.id,
        product_id: i.product_id,
        product_name: i.product_name,
        quantity: Number(i.quantity) || 1,
      }));
      const { error: itErr } = await supabase.from("warehouse_order_items").insert(itemsPayload as any);
      if (itErr) throw itErr;

      return { order: created, items: itemsPayload };
  };

  const createOrderFromSale = useMutation({
    mutationFn: buildOrderFromSale,
    onSuccess: ({ order, items }: any) => {
      queryClient.invalidateQueries({ queryKey: ["wh-orders"] });
      queryClient.invalidateQueries({ queryKey: ["wh-order-items"] });
      requestSeparationFromOrder({
        orderId: order.id,
        orderNumber: order.order_number,
        customerName: order.customer_name,
        notes: null,
        items: items.map((i: any) => ({
          product_id: i.product_id,
          product_name: i.product_name,
          product_sku: null,
          quantity: i.quantity,
        })),
      });
    },
    onError: (e: any) => toast.error(e.message),
  });

  const markSaleExpedited = useMutation({
    mutationFn: buildOrderFromSale,
    onSuccess: ({ order }: any) => {
      queryClient.invalidateQueries({ queryKey: ["wh-orders"] });
      queryClient.invalidateQueries({ queryKey: ["wh-order-items"] });
      setMarkExpeditedOrder(order);
    },
    onError: (e: any) => toast.error(e.message),
  });



  const { data: writeoffs = [] } = useQuery({
    queryKey: ["wh-writeoffs", companyId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("warehouse_writeoffs")
        .select("*")
        .eq("company_id", companyId!)
        .order("created_at", { ascending: false });
      if (error) throw error;
      return data || [];
    },
    enabled: !!companyId,
  });

  const siteExpeditionIds = useMemo(() => siteExpeditions.map((e: any) => e.id), [siteExpeditions]);
  const { data: siteItems = [] } = useQuery({
    queryKey: ["site-expedition-items", siteExpeditionIds],
    queryFn: async () => {
      if (siteExpeditionIds.length === 0) return [];
      const { data, error } = await supabase
        .from("warehouse_expedition_items")
        .select("*")
        .in("expedition_id", siteExpeditionIds);
      if (error) throw error;
      return data || [];
    },
    enabled: siteExpeditionIds.length > 0,
  });

  // ----- Mutations -----
  const updateStatus = useMutation({
    mutationFn: async ({ id, patch }: { id: string; patch: Record<string, any> }) => {
      const { error } = await supabase.from("warehouse_orders").update(patch as any).eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Pedido atualizado");
      queryClient.invalidateQueries({ queryKey: ["wh-orders"] });
    },
    onError: (e: any) => toast.error(e.message),
  });

  const deleteOrder = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("warehouse_orders").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Pedido excluído");
      queryClient.invalidateQueries({ queryKey: ["wh-orders"] });
    },
    onError: (e: any) => toast.error(e.message),
  });

  const deleteWriteoff = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("warehouse_writeoffs").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Baixa removida");
      queryClient.invalidateQueries({ queryKey: ["wh-writeoffs"] });
    },
    onError: (e: any) => toast.error(e.message),
  });

  // ----- Filters -----
  const filteredOrders = useMemo(() => {
    return orders.filter((o: any) => {
      // Pedidos gerados por cotações canceladas/recusadas/expiradas não devem aparecer
      const linkedQuote = o.quote_id ? quoteById[o.quote_id] : null;
      if (linkedQuote?.deleted_at) return false;
      if (linkedQuote && ["cancelada", "recusada", "expirada"].includes(linkedQuote.status)) return false;
      if (filterTipo !== "all" && o.tipo !== filterTipo) return false;
      // Pedido com expedição vinculada já saiu do armazém — trata como concluído
      // Atendimento parcial mantém o pedido ativo, mesmo com uma nota já emitida
      const parcial = o.fulfillment_status === "parcial";
      const concluido =
        o.status === "cancelado" ||
        (!parcial && (["entregue"].includes(o.status) || !!expeditionByOrder[o.id]));
      if (filterStatus === "concluidos") {
        if (!concluido) return false;
      } else if (filterStatus === "all") {
        if (concluido) return false;
      } else if (o.status !== filterStatus || concluido) {
        return false;
      }
      const orderItems = itemsByOrder[o.id] || [];
      const meta = orderMeta(o);
      return matchesSearch(search, [
        o.order_number,
        o.numero,
        o.customer_name,
        o.cliente_nome,
        o.responsavel_nome,
        o.comentario,
        o.observacao,
        o.tipo,
        o.status,
        meta.quote?.quote_number,
        meta.sale?.sale_number,
        meta.sale?.sale_number ? `venda #${meta.sale.sale_number}` : null,
        meta.sale?.customer_name,
        meta.sale?.customer_document,
        meta.nfNumero,
        meta.nfNumero ? `nf ${meta.nfNumero}` : null,
        expeditionByOrder[o.id]?.numero_nota,
        ...orderItems.flatMap((i: any) => [i.product_name, i.product_sku]),
        format(new Date(o.created_at), "dd/MM/yyyy"),
      ]);
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [orders, search, filterTipo, filterStatus, itemsByOrder, quoteById, expeditionByOrder, saleByQuote]);


  const filteredSiteExpeditions = useMemo(() => {
    const orderById: Record<string, any> = {};
    (orders as any[]).forEach((o) => { orderById[o.id] = o; });
    return siteExpeditions.filter((e: any) => {
      const concluido = ["expedido", "concluido", "entregue", "cancelado"].includes(e.status) || !!e.warehouse_order_id;
      if (filterStatus === "concluidos") {
        if (!concluido) return false;
      } else if (filterStatus === "all") {
        if (concluido) return false;
      } else if (e.status !== filterStatus || concluido) {
        return false;
      }
      const linkedOrder = e.warehouse_order_id ? orderById[e.warehouse_order_id] : null;
      const linkedQuote = linkedOrder?.quote_id ? quoteById[linkedOrder.quote_id] : null;
      return matchesSearch(search, [
        e.numero_nota,
        e.numero_nota ? `nf ${e.numero_nota}` : null,
        e.observacao,
        e.status,
        e.customer_name,
        e.destinatario,
        e.transportadora,
        linkedOrder?.order_number,
        linkedOrder?.customer_name,
        linkedQuote?.quote_number,
        format(new Date(e.created_at), "dd/MM/yyyy"),
      ]);
    });
  }, [siteExpeditions, search, filterStatus, orders, quoteById]);


  const filteredWriteoffs = useMemo(() => {
    return writeoffs.filter((w: any) =>
      matchesSearch(search, [
        w.writeoff_number,
        w.product_name,
        w.product_sku,
        w.observacao,
        w.tipo,
        w.created_at ? format(new Date(w.created_at), "dd/MM/yyyy") : null,
      ]),
    );
  }, [writeoffs, search]);



  return (
    <div className="space-y-3">
      <Tabs value={tab} onValueChange={setTab}>
        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3">
          <div className="relative flex-1 max-w-sm w-full">
            <Search className={cn("absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4", theme.textSecondary)} />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar por cotação, pedido, venda, NF, cliente, produto..."
              className={cn("pl-9", theme.inputBg, theme.border, theme.textPrimary)}
            />
          </div>

          <div className="flex flex-wrap gap-2 items-center">
            <Select value={filterTipo} onValueChange={setFilterTipo}>
              <SelectTrigger className={cn("w-[150px]", theme.inputBg, theme.border, theme.textPrimary)}>
                <SelectValue placeholder="Tipo" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Todos os tipos</SelectItem>
                <SelectItem value="venda">Venda</SelectItem>
                <SelectItem value="pos_venda">Pós-venda</SelectItem>
              </SelectContent>
            </Select>

            <Select value={filterStatus} onValueChange={setFilterStatus}>
              <SelectTrigger className={cn("w-[170px]", theme.inputBg, theme.border, theme.textPrimary)}>
                <SelectValue placeholder="Status" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Pendentes de expedição</SelectItem>
                <SelectItem value="concluidos">Atendidos (expedidos)</SelectItem>
                {Object.entries(STATUS_LABEL).map(([value, cfg]) => (
                  <SelectItem key={value} value={value}>{cfg.label}</SelectItem>
                ))}
              </SelectContent>
            </Select>

            {(search || filterTipo !== "all" || filterStatus !== "all") && (
              <Button
                variant="ghost"
                onClick={() => { setSearch(""); setFilterTipo("all"); setFilterStatus("all"); }}
                className={cn("gap-1.5", theme.textSecondary)}
              >
                <XCircle className="h-4 w-4" /> Limpar
              </Button>
            )}

            {canManage && (
              <Button
                onClick={() => {
                  if (tab === "orders") { setEditOrder(null); setOrderDialogOpen(true); }
                  else { setWriteoffDialogOpen(true); }
                }}
                className={cn(theme.accentBg, "text-white shrink-0")}
              >
                <Plus className="h-4 w-4 mr-1" /> Novo
              </Button>
            )}
          </div>
        </div>


        <TabsContent value="orders" className="space-y-2 mt-3">
          <div className="space-y-4">
            {/* New section for Site Orders */}
            <div className="space-y-2">
              <div className="flex items-center gap-2 px-1 invisible h-0 overflow-hidden">
                <ShoppingCart className={cn("h-4 w-4", theme.textSecondary)} />
              </div>
              {(() => {
                if (filteredSiteExpeditions.length === 0) return null;

                return filteredSiteExpeditions.map((exp: any) => {

                  const expItems = siteItems.filter((i: any) => i.expedition_id === exp.id);
                  return (
                    <Card key={exp.id} className={cn(theme.cardClass, "border-l-4 border-l-blue-500 bg-blue-500/5 cursor-pointer")} onClick={() => setFocusedOrderId(`site_${exp.id}`)}>
                      <CardContent className="p-3">
                        <div className="flex items-center justify-between gap-3">
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-2 mb-1">
                              <span className={cn("font-bold text-sm", theme.textPrimary)}>#{exp.numero_nota || exp.id.slice(0, 8)}</span>
                              <Badge className="bg-blue-500/20 text-blue-400 border-none text-[10px] h-4">SITE</Badge>
                              <Badge variant="outline" className="text-[10px] h-4 opacity-70">NF Emitida</Badge>
                            </div>
                            <p className={cn("text-xs truncate font-medium", theme.textPrimary)}>
                              {exp.observacao || "Pedido do site"}
                            </p>
                            <div className="flex items-center gap-2 mt-1">
                              <span className={cn("text-[10px]", theme.textSecondary)}>
                                {format(new Date(exp.created_at), "dd/MM/yyyy HH:mm")}
                              </span>
                              <span className="text-[10px] font-bold text-blue-400">
                                {expItems.length} {expItems.length === 1 ? "item" : "itens"}
                              </span>
                            </div>
                          </div>
                          {(() => {
                            const isAuthorized = ["expedido", "concluido", "entregue"].includes(exp.status) || !!exp.warehouse_order_id;
                            
                            return (
                              <Button 
                                size="sm" 
                                variant={isAuthorized ? "default" : "outline"} 
                                className={cn("h-8 gap-1.5 text-xs", isAuthorized && "bg-emerald-600 hover:bg-emerald-700 text-white")}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  if (!isAuthorized) {
                                    setFocusedOrderId(`site_${exp.id}`);
                                  } else {
                                    toast.info("Abrindo detalhes para finalizar expedição...");
                                  }
                                }}
                              >
                                {isAuthorized ? (
                                  <>
                                    <CheckCircle className="h-3.5 w-3.5" />
                                    Autorizado
                                  </>
                                ) : (
                                  <>
                                    <Package className="h-3.5 w-3.5" />
                                    Expedir
                                  </>
                                )}
                              </Button>
                            );
                          })()}

                        </div>
                      </CardContent>
                    </Card>
                  );
                });
              })()}
            </div>

            {filteredSiteExpeditions.length > 0 && <div className="pt-2 border-t border-border/50" />}

            {/* Pedidos do financeiro (vendas de cotações) ainda sem pedido de armazém */}
            {filteredPendingSales.map((s: any) => {
              const quote = s.quote_id ? quoteById[s.quote_id] : null;
              const nf = s.nota_fiscal_numero || issuedSpedyInvoiceNumber(s.spedy_invoice_status, s.spedy_invoice_number);
              const si = invoicedSaleItems(s);
              return (
                <Card key={`sale_${s.id}`} className={cn(theme.cardClass, "border-l-4 border-l-amber-500 bg-amber-500/5")}>
                  <CardContent className="p-4 space-y-2">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className={cn("font-bold text-sm", theme.textPrimary)}>Venda #{s.sale_number}</span>
                      <Badge variant="outline" className="text-[10px] bg-amber-500/15 text-amber-600 dark:text-amber-300 border-amber-500/30">
                        Aguardando separação
                      </Badge>
                      {quote?.quote_number && (
                        <Badge variant="outline" className="text-[10px] bg-blue-500/15 text-blue-600 dark:text-blue-300 border-blue-500/30">
                          Cotação {quote.quote_number}
                        </Badge>
                      )}
                      {nf ? (
                        (() => {
                           const nfUrl = s.nota_fiscal_url || (nf ? s.spedy_invoice_pdf_url : null) || null;
                          return (
                            <Badge
                              variant="outline"
                              className={cn("text-[10px] bg-emerald-500/15 text-emerald-600 dark:text-emerald-300 border-emerald-500/30", nfUrl && "cursor-pointer hover:bg-emerald-500/25")}
                              title={nfUrl ? "Clique para visualizar a nota fiscal" : undefined}
                              onClick={nfUrl ? (e) => { e.stopPropagation(); setDanfePreview({ url: nfUrl, title: `NF-e ${nf}`, subtitle: s.customer_name || undefined }); } : undefined}
                            >
                              NF {nf}
                            </Badge>
                          );
                        })()
                      ) : (
                        <Badge variant="outline" className="text-[10px] bg-red-500/15 text-red-500 border-red-500/30">Sem NF</Badge>
                      )}
                    </div>
                    <p className={cn("text-xs", theme.textSecondary)}>
                      {s.customer_name || "—"} • {format(new Date(s.created_at), "dd/MM/yyyy HH:mm", { locale: ptBR })}
                      {si.length > 0 && ` • ${si.length} produto(s)`}
                      {s.total != null && ` • R$ ${Number(s.total).toLocaleString("pt-BR", { minimumFractionDigits: 2 })}`}
                    </p>
                    {si.length > 0 && (
                      <div className={cn("text-xs space-y-0.5 p-2 rounded-lg", isDark ? "bg-white/5" : "bg-slate-50")}>
                        {si.map((i: any) => (
                          <div key={i.id} className="flex justify-between">
                            <span className={theme.textPrimary}>{i.product_name}</span>
                            <span className={theme.textSecondary}>x{i.quantity}</span>
                          </div>
                        ))}
                      </div>
                    )}
                    {si.length === 0 && (
                      <p className="text-xs text-amber-600 dark:text-amber-300">
                        Nenhum item deste pedido foi faturado em uma nota fiscal.
                      </p>
                    )}
                    {canManage && si.length > 0 && (
                      <div className="flex gap-2 flex-wrap">
                        <Button
                          size="sm"
                          variant="outline"
                          className="h-7 text-xs"
                          disabled={createOrderFromSale.isPending || si.length === 0}
                          onClick={() => createOrderFromSale.mutate(s)}
                        >
                          <Package className="h-3 w-3 mr-1" /> Separar
                        </Button>
                        <Button
                          size="sm"
                          variant="outline"
                          className="h-7 text-xs"
                          disabled={markSaleExpedited.isPending || si.length === 0}
                          onClick={() => markSaleExpedited.mutate(s)}
                        >
                          <CheckCircle className="h-3 w-3 mr-1" /> Já foi expedido
                        </Button>
                      </div>
                    )}
                  </CardContent>
                </Card>
              );
            })}

            {typeof pendingSlot === "function" ? pendingSlot(search) : pendingSlot}
          </div>


          {filteredOrders.length === 0 && filteredSiteExpeditions.length === 0 && filteredPendingSales.length === 0 ? (
            <Card className={theme.cardClass}>
              <CardContent className={cn("p-8 text-center", theme.textSecondary)}>
                <Package className="h-10 w-10 mx-auto mb-2 opacity-40" />
                <p>Nenhum pedido encontrado</p>
              </CardContent>
            </Card>
          ) : (


            filteredOrders.map((o: any) => {
              const oi = invoicedWarehouseItems(o);
              const st = STATUS_LABEL[o.status] || STATUS_LABEL.em_selecao;
              const meta = orderMeta(o);
              const fulfill = fulfillmentSummary(o);
              const expedido = fulfill.status === "completo" || (fulfill.status !== "parcial" && (!!expeditionByOrder[o.id] || o.status === "entregue"));

              return (
                <Card key={o.id} className={cn(theme.cardClass, "cursor-pointer transition-shadow hover:shadow-md", expedido && "border-l-4 border-l-emerald-500")} onClick={() => setFocusedOrderId(o.id)}>
                  <CardContent className="p-4 space-y-3">
                    <div className="flex items-start justify-between gap-3 flex-wrap">
                      <div>
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className={cn("font-bold text-sm", theme.textPrimary)}>#{o.order_number}</span>
                          <Badge variant="outline" className={cn("text-[10px]", isDark ? "border-white/20 text-white" : "")}>
                            {o.tipo === "pos_venda" ? <Wrench className="h-3 w-3 mr-1" /> : <ShoppingCart className="h-3 w-3 mr-1" />}
                            {TYPE_LABEL[o.tipo]}
                          </Badge>
                          {expedido ? (
                            <Badge variant="outline" className="text-[10px] bg-emerald-500/15 text-emerald-600 dark:text-emerald-300 border-emerald-500/30">
                              Expedido
                            </Badge>
                          ) : (
                            <Badge variant="outline" className={cn("text-[10px]", st.color)}>{st.label}</Badge>
                          )}
                          {o.motivo && <Badge variant="outline" className="text-[10px]">{o.motivo}</Badge>}
                          {(o.quote_number || meta.quote?.quote_number) && (
                            <Badge variant="outline" className="text-[10px] bg-blue-500/15 text-blue-600 dark:text-blue-300 border-blue-500/30">
                              Cotação {o.quote_number || meta.quote?.quote_number}
                            </Badge>
                          )}

                          {meta.sale && (
                            <Badge variant="outline" className="text-[10px] bg-violet-500/15 text-violet-600 dark:text-violet-300 border-violet-500/30">
                              Venda #{meta.sale.sale_number}
                            </Badge>
                          )}
                          {meta.nfNumero || meta.nfUrl ? (
                            <Badge
                              variant="outline"
                              className={cn("text-[10px] bg-emerald-500/15 text-emerald-600 dark:text-emerald-300 border-emerald-500/30", meta.nfUrl && "cursor-pointer hover:bg-emerald-500/25")}
                              title={meta.nfUrl ? "Clique para visualizar a nota fiscal" : undefined}
                              onClick={meta.nfUrl ? (e) => { e.stopPropagation(); setDanfePreview({ url: meta.nfUrl, title: `NF-e ${meta.nfNumero || "anexada"}` }); } : undefined}
                            >
                              NF {meta.nfNumero || "anexada"}
                            </Badge>
                          ) : meta.sale ? (
                            <Badge variant="outline" className="text-[10px] bg-red-500/15 text-red-500 border-red-500/30">
                              Sem NF
                            </Badge>
                          ) : null}
                          {meta.payment?.comprovante_url ? (
                            <Badge variant="outline" className="text-[10px] bg-emerald-500/15 text-emerald-600 dark:text-emerald-300 border-emerald-500/30">
                              Pago
                            </Badge>
                          ) : meta.sale ? (
                            <Badge variant="outline" className="text-[10px] bg-amber-500/15 text-amber-600 dark:text-amber-300 border-amber-500/30">
                              Pagamento pendente
                            </Badge>
                          ) : null}

                        </div>

                        <p className={cn("text-xs mt-1", theme.textSecondary)}>
                          {o.customer_name || "—"} • {format(new Date(o.created_at), "dd/MM/yyyy HH:mm", { locale: ptBR })}
                          {oi.length > 0 && ` • ${oi.length} produto(s)`}
                        </p>
                      </div>
                    </div>

                    {fulfill.status === "parcial" && (
                      <div className="rounded-lg border border-amber-500/30 bg-amber-500/10 p-2 text-xs space-y-1">
                        <div className="font-semibold text-amber-700 dark:text-amber-300">
                          Atendido parcialmente — {fulfill.invoiced} de {fulfill.total} item(ns) faturado(s)
                        </div>
                        {fulfill.multiEmpresa && (
                          <div className={theme.textSecondary}>
                            {fulfill.groups.map((g) => (
                              <div key={g.id}>
                                {g.name}: separado {g.separated}/{g.qty} • expedido {g.expedited}/{g.qty} • faturado {g.invoiced}/{g.qty}
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    )}

                    {oi.length > 0 && (
                      <div className={cn("text-xs space-y-0.5 p-2 rounded-lg", isDark ? "bg-white/5" : "bg-slate-50")}>
                        {oi.map((i: any) => (
                          <div key={i.id} className="flex justify-between gap-2">
                            <span className={theme.textPrimary}>
                              {i.product_name}
                              {i.source_company_name && (
                                <span className={cn("ml-1 text-[10px]", theme.textSecondary)}>({i.source_company_name})</span>
                              )}
                            </span>
                            <span className={theme.textSecondary}>
                              x{i.quantity}
                              {pendingQty(i) > 0 && Number(i.qty_invoiced) > 0 && ` • falta ${pendingQty(i)}`}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}

                    {(expeditionsByOrder[o.id]?.length || 0) > 1 && (
                      <div className={cn("text-xs space-y-0.5", theme.textSecondary)}>
                        {expeditionsByOrder[o.id].map((e: any) => (
                          <div key={e.id}>Nota {e.numero_nota || "sem número"} • {format(new Date(e.created_at), "dd/MM/yyyy")}</div>
                        ))}
                      </div>
                    )}


                    {o.comentario && <p className={cn("text-xs", theme.textSecondary)}>{o.comentario}</p>}

                    {canManage && (
                      <div className="flex gap-2 flex-wrap" onClick={(e) => e.stopPropagation()}>
                        {(() => {
                          const seps = separationsByOrder[o.id] || [];
                          const exps = expeditionsByOrder[o.id] || [];
                          const exp = expeditionByOrder[o.id];
                          const parcial = fulfill.status !== "completo";
                          const temNf = !!(meta.nfNumero || meta.nfUrl);
                          const pendentesExpedir = seps.filter((s: any) => s.status !== "pendente" && s.status !== "expedido");
                          return (
                            <>
                              <Button size="sm" variant="outline" className="h-7 text-xs"
                                onClick={() => handleSepararPedido(o)}>
                                <Package className="h-3 w-3 mr-1" />
                                {seps.length > 0 ? "Nova separação" : "Separar"}
                              </Button>
                              {seps.map((s: any) => (
                                <Badge key={s.id} variant="outline" className="text-[10px] self-center">
                                  {s.title ? `${s.title}: ` : "Separação: "}{s.status}
                                </Badge>
                              ))}
                              {temNf && pendentesExpedir.map((s: any) => (
                                <Button key={s.id} size="sm" className="h-7 text-xs bg-emerald-600 hover:bg-emerald-700 text-white"
                                  onClick={() => handleExpedirPedido(o, s)}>
                                  <Truck className="h-3 w-3 mr-1" /> Expedir {s.title || "separação"}
                                </Button>
                              ))}
                              {(!exp || parcial) && (
                                <Button size="sm" variant="outline" className="h-7 text-xs"
                                  onClick={() => setMarkExpeditedOrder({ ...o, __nfNumero: meta.nfNumero || null })}>

                                  <CheckCircle className="h-3 w-3 mr-1" /> Já foi expedido
                                </Button>
                              )}
                              {exps.map((e: any) => (
                                <Badge key={e.id} variant="outline" className="text-[10px] self-center bg-emerald-500/15 text-emerald-600 dark:text-emerald-300 border-emerald-500/30">
                                  Expedido{e.numero_nota ? ` • NF ${e.numero_nota}` : ""}
                                </Badge>
                              ))}
                            </>

                          );
                        })()}
                        {o.status === "em_selecao" && (
                          <Button size="sm" variant="outline" className="h-7 text-xs"
                            onClick={() => updateStatus.mutate({ id: o.id, patch: { status: "reservado" } })}>
                            Enviar (Reservado)
                          </Button>
                        )}
                        {o.status === "reservado" && (
                          <>
                            <Button size="sm" variant="outline" className="h-7 text-xs"
                              onClick={() => updateStatus.mutate({ id: o.id, patch: { status: "validado", validated_at: new Date().toISOString(), validated_by: user?.id } })}>
                              <CheckCircle className="h-3 w-3 mr-1" /> Confirmar
                            </Button>
                            <Button size="sm" variant="outline" className="h-7 text-xs text-destructive"
                              onClick={() => updateStatus.mutate({ id: o.id, patch: { status: "reprovado" } })}>
                              <XCircle className="h-3 w-3 mr-1" /> Reprovar
                            </Button>
                          </>
                        )}
                        {o.status === "validado" && (
                          <Button size="sm" variant="outline" className="h-7 text-xs"
                            onClick={() => updateStatus.mutate({ id: o.id, patch: { status: "entregue", delivered_at: new Date().toISOString(), delivered_by: user?.id } })}>
                            <Truck className="h-3 w-3 mr-1" /> Confirmar Entrega
                          </Button>
                        )}
                        {o.pdf_url && (
                          <Button size="sm" variant="outline" asChild className="h-7 text-xs">
                            <a href={o.pdf_url} target="_blank" rel="noopener noreferrer" onClick={(e) => e.stopPropagation()}>Ver Documento</a>
                          </Button>
                        )}
                        {meta.nfUrl && (
                          <Button size="sm" variant="outline" className="h-7 text-xs"
                            onClick={(e) => { e.stopPropagation(); setDanfePreview({ url: meta.nfUrl!, title: `NF-e ${meta.nfNumero || "anexada"}` }); }}>
                            <FileDown className="h-3 w-3 mr-1" /> Ver NF
                          </Button>
                        )}
                        {meta.xmlUrl && (
                          <Button size="sm" variant="outline" asChild className="h-7 text-xs">
                            <a href={meta.xmlUrl} target="_blank" rel="noopener noreferrer" onClick={(e) => e.stopPropagation()}>
                              XML
                            </a>
                          </Button>
                        )}
                        {meta.payment?.comprovante_url && (
                          <Button size="sm" variant="outline" asChild className="h-7 text-xs">
                            <a href={meta.payment.comprovante_url} target="_blank" rel="noopener noreferrer" onClick={(e) => e.stopPropagation()}>
                              Comprovante
                            </a>
                          </Button>
                        )}

                        <Button size="sm" variant="outline" className="h-7 text-xs"
                          onClick={() => { setEditOrder(o); setOrderDialogOpen(true); }}>
                          Editar
                        </Button>
                        <Button size="sm" variant="outline" className="h-7 text-xs text-destructive"
                          onClick={() => deleteOrder.mutate(o.id)}>
                          <Trash2 className="h-3 w-3 mr-1" /> Excluir
                        </Button>
                      </div>
                    )}
                  </CardContent>
                </Card>
              );
            })
          )}
        </TabsContent>


      </Tabs>

      <OrderDialog
        open={orderDialogOpen}
        onOpenChange={setOrderDialogOpen}
        order={editOrder}
        companyId={companyId}
      />
      <WriteoffDialog
        open={writeoffDialogOpen}
        onOpenChange={setWriteoffDialogOpen}
        companyId={companyId}
      />

      {/* Detalhe do pedido focado */}
      <Dialog open={!!focusedOrderId} onOpenChange={(o) => !o && setFocusedOrderId(null)}>
        <DialogContent className={cn("max-w-2xl max-h-[90vh]", isDark && "bg-[#161b22] border-white/10")}>
          {(() => {
            const isSiteOrder = focusedOrderId?.startsWith("site_");
            const o = isSiteOrder ? null : orders.find((x: any) => x.id === focusedOrderId);
            
            if (!o && !isSiteOrder) return null;
            
            const oi = o ? (itemsByOrder[o.id] || []) : [];
            const st = o ? (STATUS_LABEL[o.status] || STATUS_LABEL.em_selecao) : null;
            
            return (
              <>
                <DialogHeader>
                  <DialogTitle className={cn("flex items-center gap-2 flex-wrap", theme.textPrimary)}>
                    <span>{o ? `Pedido #${o.order_number}` : "Detalhes da Expedição do Site"}</span>
                    {o && (
                      <>
                        <Badge variant="outline" className={cn("text-[10px]", isDark ? "border-white/20 text-white" : "")}>
                          {o.tipo === "pos_venda" ? <Wrench className="h-3 w-3 mr-1" /> : <ShoppingCart className="h-3 w-3 mr-1" />}
                          {TYPE_LABEL[o.tipo]}
                        </Badge>
                        <Badge variant="outline" className={cn("text-[10px]", st.color)}>{st.label}</Badge>
                      </>
                    )}
                    {isSiteOrder && <Badge className="bg-blue-500/20 text-blue-400 border-none text-[10px]">SITE</Badge>}
                  </DialogTitle>
                </DialogHeader>
                <ScrollArea className="max-h-[70vh] pr-3">
                  <div className="space-y-4">
                    {isSiteOrder ? (
                      <div className="space-y-4">
                        <div className={cn("text-sm space-y-2 p-3 rounded-lg border", isDark ? "bg-white/5 border-white/10" : "bg-slate-50 border-slate-200")}>
                          <p className="flex justify-between items-center">
                            <span className={theme.textSecondary}>Data do Pedido:</span>
                            <span className={theme.textPrimary}>{format(new Date(siteExpeditions.find((e: any) => `site_${e.id}` === focusedOrderId)?.created_at || new Date()), "dd/MM/yyyy HH:mm")}</span>
                          </p>
                          <p className="flex justify-between items-center">
                            <span className={theme.textSecondary}>Status:</span>
                            <Badge variant="outline" className="text-[10px] opacity-70">NF Emitida</Badge>
                          </p>
                          {siteExpeditions.find((e: any) => `site_${e.id}` === focusedOrderId)?.numero_nota && (
                            <p className="flex justify-between items-center">
                              <span className={theme.textSecondary}>Nota Fiscal:</span>
                              <span className={cn("font-mono text-xs", theme.textPrimary)}>
                                {siteExpeditions.find((e: any) => `site_${e.id}` === focusedOrderId)?.numero_nota}
                              </span>
                            </p>
                          )}
                        </div>

                        <div className="flex flex-col gap-3 p-4 border rounded-xl bg-blue-500/5 border-blue-500/20">
                          <div className="flex items-center gap-3">
                            <div className="h-10 w-10 rounded-full bg-blue-500/10 flex items-center justify-center">
                              <FileDown className="h-5 w-5 text-blue-500" />
                            </div>
                            <div>
                              <p className={cn("text-sm font-bold", theme.textPrimary)}>Termo de Autorização</p>
                              <p className={cn("text-xs opacity-70", theme.textSecondary)}>Acesse a aba de Retiradas para anexar</p>
                            </div>
                          </div>
                          
                          <Button 
                            className="w-full bg-blue-600 hover:bg-blue-700 text-white gap-2"
                            onClick={() => { setFocusedOrderId(null); setTab("retiradas"); }}
                          >
                            <Truck className="h-4 w-4" />
                            Ir para Retiradas e Anexar
                          </Button>
                        </div>
                      </div>
                    ) : (
                      <div className={cn("text-sm space-y-1", theme.textSecondary)}>
                        <p><span className={theme.textPrimary}>Cliente:</span> {o.customer_name || "—"}</p>
                        <p><span className={theme.textPrimary}>Data:</span> {format(new Date(o.created_at), "dd/MM/yyyy HH:mm", { locale: ptBR })}</p>
                        {o.responsavel_nome && <p><span className={theme.textPrimary}>Responsável:</span> {o.responsavel_nome}</p>}
                        {o.motivo && <p><span className={theme.textPrimary}>Motivo:</span> {o.motivo}</p>}
                        {o.comentario && <p><span className={theme.textPrimary}>Comentário:</span> {o.comentario}</p>}
                      </div>
                    )}

                    {oi.length > 0 && (
                      <div>
                        <p className={cn("text-xs font-semibold mb-1", theme.textPrimary)}>Produtos</p>
                        <div className={cn("text-xs space-y-0.5 p-2 rounded-lg", isDark ? "bg-white/5" : "bg-slate-50")}>
                          {oi.map((i: any) => (
                            <div key={i.id} className="flex justify-between">
                              <span className={theme.textPrimary}>{i.product_name}</span>
                              <span className={theme.textSecondary}>x{i.quantity}</span>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    {canManage && o && (
                      <div className="flex gap-2 flex-wrap">
                        {o.status === "em_selecao" && (
                          <Button size="sm" variant="outline"
                            onClick={() => updateStatus.mutate({ id: o.id, patch: { status: "reservado" } })}>
                            Enviar (Reservado)
                          </Button>
                        )}
                        {o.status === "reservado" && (
                          <>
                            <Button size="sm" variant="outline"
                              onClick={() => updateStatus.mutate({ id: o.id, patch: { status: "validado", validated_at: new Date().toISOString(), validated_by: user?.id } })}>
                              <CheckCircle className="h-4 w-4 mr-1" /> Confirmar
                            </Button>
                            <Button size="sm" variant="outline" className="text-destructive"
                              onClick={() => updateStatus.mutate({ id: o.id, patch: { status: "reprovado" } })}>
                              <XCircle className="h-4 w-4 mr-1" /> Reprovar
                            </Button>
                          </>
                        )}
                        {o.status === "validado" && (
                          <Button size="sm" variant="outline"
                            onClick={() => updateStatus.mutate({ id: o.id, patch: { status: "entregue", delivered_at: new Date().toISOString(), delivered_by: user?.id } })}>
                            <Truck className="h-4 w-4 mr-1" /> Confirmar Entrega
                          </Button>
                        )}
                        {o.pdf_url && (
                          <Button size="sm" variant="outline" asChild>
                            <a href={o.pdf_url} target="_blank" rel="noopener noreferrer">Ver Documento</a>
                          </Button>
                        )}
                        <Button size="sm" variant="outline"
                          onClick={() => { setEditOrder(o); setOrderDialogOpen(true); setFocusedOrderId(null); }}>
                          Editar
                        </Button>
                        <Button size="sm" variant="outline" className="text-destructive"
                          onClick={() => { deleteOrder.mutate(o.id); setFocusedOrderId(null); }}>
                          <Trash2 className="h-4 w-4 mr-1" /> Excluir
                        </Button>
                      </div>
                    )}
                  </div>
                </ScrollArea>
              </>
            );
          })()}
        </DialogContent>
      </Dialog>

      <DanfeViewerDialog preview={danfePreview} onClose={() => setDanfePreview(null)} />
      <MarkExpeditedDialog
        order={markExpeditedOrder}
        companyId={companyId}
        onClose={() => setMarkExpeditedOrder(null)}
        onDone={async () => {
          await Promise.all([
            queryClient.invalidateQueries({ queryKey: ["wh-order-expeditions"] }),
            queryClient.invalidateQueries({ queryKey: ["wh-orders"] }),
            queryClient.invalidateQueries({ queryKey: ["site-expeditions-main"] }),
            queryClient.invalidateQueries({ queryKey: ["wh-quote-sales"] }),
          ]);
        }}
      />
    </div>
  );
};

// ============= Order Dialog =============
const OrderDialog = ({ open, onOpenChange, order, companyId }: any) => {
  const { user } = useAuth();
  const { isDark, theme } = useClientThemeClasses();
  const queryClient = useQueryClient();

  const [tipo, setTipo] = useState<"venda" | "pos_venda">("venda");
  const [customerId, setCustomerId] = useState<string>("");
  const [motivo, setMotivo] = useState("");
  const [comentario, setComentario] = useState("");
  const [selectedProduct, setSelectedProduct] = useState("");
  const [qty, setQty] = useState(1);
  const [items, setItems] = useState<any[]>([]);

  const { data: customers = [] } = useQuery({
    queryKey: ["wh-order-customers", companyId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("pdv_customers")
        .select("id, nome")
        .eq("company_id", companyId)
        .eq("ativo", true)
        .order("nome");
      if (error) throw error;
      return data || [];
    },
    enabled: !!companyId && open,
  });

  const { data: products = [] } = useQuery({
    queryKey: ["wh-order-products", companyId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("products")
        .select("id, name, sku, stock_quantity")
        .eq("company_id", companyId)
        .order("name");
      if (error) throw error;
      return data || [];
    },
    enabled: !!companyId && open,
  });

  // load existing
  const loadOrder = async () => {
    if (!order) {
      setTipo("venda"); setCustomerId(""); setMotivo(""); setComentario(""); setItems([]);
      return;
    }
    setTipo(order.tipo);
    setCustomerId(order.customer_id || "");
    setMotivo(order.motivo || "");
    setComentario(order.comentario || "");
    const { data } = await supabase
      .from("warehouse_order_items")
      .select("*")
      .eq("order_id", order.id);
    setItems((data || []).map((d: any) => ({
      product_id: d.product_id, product_name: d.product_name, quantity: d.quantity,
    })));
  };

  useMemo(() => { if (open) loadOrder(); }, [open, order?.id]);

  const addItem = () => {
    const p = products.find((x: any) => x.id === selectedProduct);
    if (!p) return;
    if (items.some((i) => i.product_id === p.id)) {
      toast.error("Produto já adicionado");
      return;
    }
    setItems([...items, { product_id: p.id, product_name: p.name, quantity: qty }]);
    setSelectedProduct(""); setQty(1);
  };

  const save = useMutation({
    mutationFn: async () => {
      if (items.length === 0) throw new Error("Adicione pelo menos um produto");
      const customer = customers.find((c: any) => c.id === customerId);
      let orderId = order?.id;
      const payload: any = {
        company_id: companyId,
        tipo,
        customer_id: customerId || null,
        customer_name: customer?.nome || null,
        motivo: tipo === "pos_venda" ? (motivo || null) : null,
        comentario: comentario || null,
      };

      if (orderId) {
        const { error } = await supabase.from("warehouse_orders").update(payload).eq("id", orderId);
        if (error) throw error;
        await supabase.from("warehouse_order_items").delete().eq("order_id", orderId);
      } else {
        // generate number
        const { data: numData, error: numErr } = await supabase
          .rpc("next_warehouse_order_number", { p_company_id: companyId, p_tipo: tipo });
        if (numErr) throw numErr;
        payload.order_number = numData;
        payload.created_by = user?.id || null;
        payload.status = "em_selecao";
        const { data, error } = await supabase.from("warehouse_orders").insert(payload).select("id").single();
        if (error) throw error;
        orderId = data.id;
      }

      const itemsPayload = items.map((i) => ({
        order_id: orderId,
        product_id: i.product_id,
        product_name: i.product_name,
        quantity: i.quantity,
      }));
      const { error: itErr } = await supabase.from("warehouse_order_items").insert(itemsPayload);
      if (itErr) throw itErr;
    },
    onSuccess: () => {
      toast.success("Pedido salvo");
      queryClient.invalidateQueries({ queryKey: ["wh-orders"] });
      queryClient.invalidateQueries({ queryKey: ["wh-order-items"] });
      onOpenChange(false);
    },
    onError: (e: any) => toast.error(e.message),
  });

  const inputClass = cn(theme.inputBg, theme.border, theme.textPrimary);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className={cn("max-w-xl max-h-[90vh]", isDark && "bg-[#161b22] border-white/10")}>
        <DialogHeader>
          <DialogTitle className={theme.textPrimary}>{order ? "Editar Pedido" : "Novo Pedido"}</DialogTitle>
        </DialogHeader>
        <ScrollArea className="max-h-[70vh] pr-3">
          <div className="space-y-3">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label className={theme.textSecondary}>Tipo</Label>
                <Select value={tipo} onValueChange={(v: any) => setTipo(v)}>
                  <SelectTrigger className={inputClass}><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="venda">Venda (drone, kit)</SelectItem>
                    <SelectItem value="pos_venda">Pós-venda (peça, bateria...)</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div>
                <Label className={theme.textSecondary}>Cliente / Subdealer *</Label>
                <Select value={customerId} onValueChange={setCustomerId}>
                  <SelectTrigger className={inputClass}><SelectValue placeholder="Selecione..." /></SelectTrigger>
                  <SelectContent>
                    {customers.map((c: any) => (
                      <SelectItem key={c.id} value={c.id}>{c.nome}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            {tipo === "pos_venda" && (
              <div>
                <Label className={theme.textSecondary}>Motivo</Label>
                <Select value={motivo} onValueChange={setMotivo}>
                  <SelectTrigger className={inputClass}><SelectValue placeholder="Selecione..." /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="garantia">Garantia</SelectItem>
                    <SelectItem value="troca">Troca</SelectItem>
                    <SelectItem value="reposicao">Reposição</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            )}

            <div className="space-y-2">
              <Label className={theme.textSecondary}>Produtos</Label>
              <div className="flex gap-2">
                <select
                  value={selectedProduct}
                  onChange={(e) => setSelectedProduct(e.target.value)}
                  className={cn("flex-1 h-10 rounded-md border px-3 text-sm", inputClass)}
                >
                  <option value="">Selecione um produto</option>
                  {products.map((p: any) => (
                    <option key={p.id} value={p.id}>
                      {p.name} {p.sku ? `(${p.sku})` : ""} — Estoque: {p.stock_quantity || 0}
                    </option>
                  ))}
                </select>
                <Input type="number" min={1} value={qty} onChange={(e) => setQty(parseInt(e.target.value) || 1)} className={cn("w-20", inputClass)} />
                <Button type="button" size="icon" onClick={addItem} disabled={!selectedProduct} className={cn(theme.accentBg, "text-white shrink-0")}>
                  <Plus className="h-4 w-4" />
                </Button>
              </div>
              {items.length > 0 && (
                <div className="space-y-1.5">
                  {items.map((it, idx) => (
                    <div key={idx} className={cn("flex items-center justify-between p-2 rounded-lg text-sm", isDark ? "bg-white/5" : "bg-slate-50")}>
                      <div className={theme.textPrimary}>
                        <span className="font-medium">{it.product_name}</span>
                        <span className={cn("ml-2", theme.textSecondary)}>x{it.quantity}</span>
                      </div>
                      <Button type="button" variant="ghost" size="icon" className="h-7 w-7 text-destructive"
                        onClick={() => setItems(items.filter((_, i) => i !== idx))}>
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div>
              <Label className={theme.textSecondary}>Comentário (opcional)</Label>
              <Textarea value={comentario} onChange={(e) => setComentario(e.target.value)} className={inputClass} />
            </div>

            <Button onClick={() => save.mutate()} disabled={save.isPending || !customerId} className={cn("w-full", theme.accentBg, "text-white")}>
              {save.isPending ? "Salvando..." : (order ? "Atualizar Pedido" : "Criar Pedido (Em seleção)")}
            </Button>
          </div>
        </ScrollArea>
      </DialogContent>
    </Dialog>
  );
};

// ============= Writeoff Dialog =============
const WriteoffDialog = ({ open, onOpenChange, companyId }: any) => {
  const { user } = useAuth();
  const { isDark, theme } = useClientThemeClasses();
  const queryClient = useQueryClient();

  const [productId, setProductId] = useState("");
  const [productName, setProductName] = useState("");
  const [quantity, setQuantity] = useState(1);
  const [tipo, setTipo] = useState("perda");
  const [observacao, setObservacao] = useState("");
  const [fotos, setFotos] = useState<string[]>([]);
  const [uploading, setUploading] = useState(false);

  const { data: products = [] } = useQuery({
    queryKey: ["wh-writeoff-products", companyId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("products")
        .select("id, name, sku, stock_quantity")
        .eq("company_id", companyId)
        .order("name");
      if (error) throw error;
      return data || [];
    },
    enabled: !!companyId && open,
  });

  const handleUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files) return;
    setUploading(true);
    try {
      const urls: string[] = [];
      for (const f of Array.from(files)) {
        const ext = f.name.split(".").pop();
        const path = `${companyId}/writeoffs/${Date.now()}_${Math.random().toString(36).slice(2)}.${ext}`;
        const { error } = await supabase.storage.from("company-documents").upload(path, f);
        if (error) throw error;
        const { data: u } = await supabase.storage.from("company-documents").createSignedUrl(path, 60 * 60 * 24 * 365);
        if (u?.signedUrl) urls.push(u.signedUrl);
      }
      setFotos([...fotos, ...urls]);
    } catch (e: any) {
      toast.error(e.message);
    } finally {
      setUploading(false);
    }
  };

  const save = useMutation({
    mutationFn: async () => {
      if (!productName) throw new Error("Selecione um produto");
      if (!observacao.trim()) throw new Error("Observação é obrigatória");
      const { data: num, error: nErr } = await supabase
        .rpc("next_warehouse_order_number", { p_company_id: companyId, p_tipo: "baixa" });
      if (nErr) throw nErr;
      const { error } = await supabase.from("warehouse_writeoffs").insert({
        company_id: companyId,
        writeoff_number: num,
        product_id: productId || null,
        product_name: productName,
        quantity,
        tipo,
        observacao,
        fotos,
        created_by: user?.id || null,
      });
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Baixa registrada");
      queryClient.invalidateQueries({ queryKey: ["wh-writeoffs"] });
      onOpenChange(false);
      setProductId(""); setProductName(""); setQuantity(1); setTipo("perda"); setObservacao(""); setFotos([]);
    },
    onError: (e: any) => toast.error(e.message),
  });

  const inputClass = cn(theme.inputBg, theme.border, theme.textPrimary);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className={cn("max-w-md", isDark && "bg-[#161b22] border-white/10")}>
        <DialogHeader>
          <DialogTitle className={theme.textPrimary}>Baixa Direta (sem pedido)</DialogTitle>
        </DialogHeader>
        <div className="space-y-3">
          <div>
            <Label className={theme.textSecondary}>Produto *</Label>
            <select
              value={productId}
              onChange={(e) => {
                const p = products.find((x: any) => x.id === e.target.value);
                setProductId(e.target.value);
                setProductName(p?.name || "");
              }}
              className={cn("w-full h-10 rounded-md border px-3 text-sm", inputClass)}
            >
              <option value="">Selecione...</option>
              {products.map((p: any) => (
                <option key={p.id} value={p.id}>{p.name} — {p.stock_quantity || 0} em estoque</option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label className={theme.textSecondary}>Quantidade *</Label>
              <Input type="number" min={1} value={quantity} onChange={(e) => setQuantity(parseInt(e.target.value) || 1)} className={inputClass} />
            </div>
            <div>
              <Label className={theme.textSecondary}>Tipo *</Label>
              <Select value={tipo} onValueChange={setTipo}>
                <SelectTrigger className={inputClass}><SelectValue /></SelectTrigger>
                <SelectContent>
                  {Object.entries(WRITEOFF_TYPE).map(([k, v]) => (
                    <SelectItem key={k} value={k}>{v}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          <div>
            <Label className={theme.textSecondary}>Observação *</Label>
            <Textarea value={observacao} onChange={(e) => setObservacao(e.target.value)} required className={inputClass} placeholder="Detalhe o motivo..." />
          </div>

          <div>
            <Label className={theme.textSecondary}>Fotos (opcional)</Label>
            <div className="flex gap-2 flex-wrap mt-1">
              {fotos.map((url, i) => (
                <div key={i} className="relative w-14 h-14 rounded border overflow-hidden">
                  <img src={url} className="w-full h-full object-cover" alt="" />
                  <button type="button" onClick={() => setFotos(fotos.filter((_, idx) => idx !== i))}
                    className="absolute top-0 right-0 bg-destructive text-white rounded-full w-4 h-4 text-[10px]">×</button>
                </div>
              ))}
              <label className={cn("w-14 h-14 rounded border-2 border-dashed flex items-center justify-center cursor-pointer", isDark ? "border-white/20" : "border-slate-300")}>
                <Upload className={cn("h-4 w-4", theme.textSecondary)} />
                <input type="file" accept="image/*" multiple onChange={handleUpload} className="hidden" />
              </label>
            </div>
            {uploading && <p className={cn("text-xs mt-1", theme.textSecondary)}>Enviando...</p>}
          </div>

          <Button onClick={() => save.mutate()} disabled={save.isPending} className={cn("w-full", theme.accentBg, "text-white")}>
            {save.isPending ? "Registrando..." : "Registrar Baixa"}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
};

/* ---- Informar que o pedido já foi expedido / vincular expedição ---- */
const MarkExpeditedDialog = ({
  order,
  companyId,
  onClose,
  onDone,
}: {
  order: any;
  companyId?: string;
  onClose: () => void;
  onDone: () => void | Promise<void>;
}) => {
  const [selected, setSelected] = useState<string>("nova");
  const [numeroNota, setNumeroNota] = useState("");
  const [observacao, setObservacao] = useState("");
  const { user } = useAuth();

  const { data: available = [] } = useQuery({
    queryKey: ["wh-unlinked-expeditions", companyId, order?.id],
    enabled: !!order && !!companyId,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("warehouse_expeditions")
        .select("id, numero_nota, cliente_nome, valor_nota, created_at")
        .eq("company_id", companyId!)
        .is("warehouse_order_id", null)
        .order("created_at", { ascending: false })
        .limit(100);
      if (error) throw error;
      return data || [];
    },
  });

  // Pré-seleciona a expedição cuja NF é a mesma do pedido (evita vínculo trocado)
  const nfPedido = String(order?.__nfNumero ?? "").replace(/^0+/, "").trim();
  useEffect(() => {
    if (!nfPedido) return;
    const match = (available as any[]).find(
      (e) => String(e.numero_nota ?? "").replace(/^0+/, "").trim() === nfPedido,
    );
    if (match) setSelected(match.id);
    else setNumeroNota((v) => v || nfPedido);
  }, [available, nfPedido]);


  const save = useMutation({
    mutationFn: async () => {
      if (!order) return;
      if (selected === "nova") {
        const { error } = await supabase.from("warehouse_expeditions").insert({
          company_id: companyId!,
          warehouse_order_id: order.id,
          numero_nota: numeroNota || null,
          cliente_nome: order.customer_name || order.cliente_nome || null,
          observacao: observacao || `Expedição informada manualmente para o pedido ${order.order_number || order.id}`,
          status: "expedido",
          baixa_estoque: false,
          created_by: user?.id || null,
        } as any);
        if (error) throw error;
      } else {
        const { error } = await supabase
          .from("warehouse_expeditions")
          .update({ warehouse_order_id: order.id })
          .eq("id", selected);
        if (error) throw error;
      }

      const { data: updatedOrder, error: orderError } = await supabase
        .from("warehouse_orders")
        .update({ status: "entregue", delivered_at: new Date().toISOString(), delivered_by: user?.id || null } as any)
        .eq("id", order.id)
        .select("id, status")
        .single();
      if (orderError) throw orderError;
      if (updatedOrder?.status !== "entregue") {
        throw new Error("Não foi possível confirmar o status expedido do pedido.");
      }
    },
    onSuccess: async () => {
      toast.success("Pedido marcado como expedido.");
      await onDone();
      onClose();
    },
    onError: (e: any) => toast.error(e.message || "Erro ao registrar expedição"),
  });

  return (
    <Dialog open={!!order} onOpenChange={(v) => !v && onClose()}>
      <DialogContent className="w-[calc(100vw-1.5rem)] sm:w-full max-w-md rounded-none p-4 sm:p-6 max-h-[90vh] overflow-y-auto">
        <DialogHeader className="pr-6">
          <DialogTitle className="text-sm sm:text-base leading-tight">Informar pedido já expedido</DialogTitle>
        </DialogHeader>
        <div className="space-y-3 min-w-0">
          <div className="space-y-1 min-w-0">
            <Label className="text-xs">Vincular expedição existente</Label>
            <Select value={selected} onValueChange={setSelected}>
              <SelectTrigger className="h-9 rounded-none w-full min-w-0 text-xs sm:text-sm [&>span]:truncate [&>span]:block [&>span]:text-left">
                <SelectValue placeholder="Selecione" />
              </SelectTrigger>
              <SelectContent className="max-w-[calc(100vw-2rem)] sm:max-w-md">
                <SelectItem value="nova">Registrar nova expedição</SelectItem>
                {(available as any[]).map((e) => (
                  <SelectItem key={e.id} value={e.id} className="text-xs sm:text-sm">
                    <span className="block truncate">
                      {e.numero_nota ? `NF ${e.numero_nota}` : "Sem NF"} • {e.cliente_nome || "—"} •{" "}
                      {format(new Date(e.created_at), "dd/MM/yyyy", { locale: ptBR })}
                    </span>
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {selected === "nova" && (
            <>
              <div className="space-y-1">
                <Label className="text-xs">Número da NF (opcional)</Label>
                <Input value={numeroNota} onChange={(e) => setNumeroNota(e.target.value)} className="h-9 rounded-none text-xs sm:text-sm" />
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Observação</Label>
                <Textarea value={observacao} onChange={(e) => setObservacao(e.target.value)} rows={3} className="rounded-none text-xs sm:text-sm resize-none" />
              </div>
            </>
          )}

          <Button onClick={() => save.mutate()} disabled={save.isPending} className="w-full rounded-none h-10 text-sm">
            {save.isPending ? "Registrando..." : "Confirmar expedição"}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
};

export default ExpeditionFlowTab;