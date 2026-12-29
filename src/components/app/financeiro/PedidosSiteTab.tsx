import { usePersistentFilter } from "@/hooks/usePersistentFilter";
import React, { useState, useMemo, useRef, useEffect } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { format } from "date-fns";
import { ptBR } from "date-fns/locale";
import { cn } from "@/lib/utils";
import { withFiscalDefaults } from "@/lib/fiscal-defaults";
import { useFiscalScenarios } from "@/hooks/useFiscalScenarios";
import { applyScenarioToItem } from "@/lib/fiscal/applyScenario";
import { DanfeViewerDialog, type DanfePreview } from "@/components/fiscal/DanfeViewerDialog";
import EmitServiceInvoiceDialog from "@/components/fiscal/EmitServiceInvoiceDialog";
import { computeItemTaxes, sumTaxes, type ItemTaxes } from "@/lib/fiscal/computeTaxes";
import type { RuleLevel } from "@/lib/fiscal/resolveFiscalRule";
import type { FiscalRuleRecord } from "@/lib/fiscal/resolveFiscalRule";
import { buildItemFiscalBase, buildEmissionItems, formatMissingDetails, validateEmission } from "@/lib/fiscal/emission";
import { isIssuedInvoiceStatus } from "@/lib/invoice-status";
import BatchEmitInvoiceDialog from "@/components/app/financeiro/BatchEmitInvoiceDialog";
import BatchEmitServiceInvoiceDialog from "@/components/app/financeiro/BatchEmitServiceInvoiceDialog";
import ItemFiscalSheet from "@/components/app/financeiro/ItemFiscalSheet";
import OrderInvoiceScopeDialog from "@/components/app/financeiro/OrderInvoiceScopeDialog";
import {
  useOrderInvoiceAllocations,
  useIssuerCompanies,
  saveManualAllocations,
  type OrderInvoiceScope,
} from "@/hooks/useOrderInvoiceScope";
import { useClientThemeClasses } from "@/hooks/useClientThemeClasses";
import { useBranchModules } from "@/hooks/useBranchModules";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent } from "@/components/ui/card";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import {
  Search,
  ShoppingBag,
  FileText,
  CheckCircle2,
  Clock,
  XCircle,
  Package,
  Truck,
  ExternalLink,
  AlertTriangle,
  ThumbsUp,
  ArrowLeft,
  Upload,
  Paperclip,
  Image as ImageIcon,
  Receipt,
} from "lucide-react";
import { resolveSpedyInvokeError, resolveSpedyDataError } from "@/lib/spedy-error";
import { toast } from "sonner";
import { Label } from "@/components/ui/label";

interface PedidosSiteTabProps {
  companyId: string;
  competencia: string;
  competencias?: string[];
}


const toFiniteNumber = (value: unknown): number => {
  const parsed = typeof value === "number" ? value : Number(value ?? 0);
  return Number.isFinite(parsed) ? parsed : 0;
};

const formatPrice = (value: unknown) =>
  toFiniteNumber(value).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

const STATUS_CONFIG: Record<string, { label: string; icon: any; color: string }> = {
  pendente: { label: "Pendente", icon: Clock, color: "bg-amber-100 text-amber-700 border-amber-200" },
  confirmado: { label: "Confirmado", icon: CheckCircle2, color: "bg-blue-100 text-blue-700 border-blue-200" },
  processando: { label: "Processando", icon: Package, color: "bg-violet-100 text-violet-700 border-violet-200" },
  enviado: { label: "Enviado", icon: Truck, color: "bg-cyan-100 text-cyan-700 border-cyan-200" },
  entregue: { label: "Entregue", icon: CheckCircle2, color: "bg-emerald-100 text-emerald-700 border-emerald-200" },
  cancelado: { label: "Cancelado", icon: XCircle, color: "bg-red-100 text-red-700 border-red-200" },
  nf_emitida: { label: "NF Emitida", icon: FileText, color: "bg-green-100 text-green-700 border-green-200" },
  nf_rejeitada: { label: "NF Rejeitada", icon: XCircle, color: "bg-red-100 text-red-700 border-red-200" },
  nf_emitida_manual: { label: "Emitida", icon: FileText, color: "bg-teal-100 text-teal-700 border-teal-200" },
};

// O rótulo da NF emitida precisa deixar claro se a nota saiu no ambiente de
// testes (sandbox) ou em produção.
const getStatusConfig = (status: string, environment: "sandbox" | "production" = "sandbox") => {
  const cfg = STATUS_CONFIG[status] || STATUS_CONFIG.pendente;
  if (status === "nf_emitida") {
    return { ...cfg, label: environment === "production" ? "Emitida" : "Emitida/Sandbox" };
  }
  return cfg;
};


interface OrderGroup {
  key: string;
  order_number: string | null;
  date: string;
  customer: any;
  customer_id: string;
  items: any[];
  totalPrice: number;
  status: string;
  forma_pagamento: string;
  parcelas: number;
  comprovante_url: string | null;
  observacao: string | null;
  nota_fiscal_url: string | null;
  nota_fiscal_numero: string | null;
  forma_entrega: string | null;
  fiscal_scenario_id?: string | null;
  nf_rejection_reason?: string | null;
  /** Cotação vinculada (vendas do PDV originadas de uma cotação) */
  quote_id?: string | null;
  /** Venda de serviço (Lava-Jato ou itens do catálogo de serviços) → NFS-e */
  is_service_sale?: boolean;
  /** Registro em fiscal_invoices da nota autorizada (habilita o cancelamento) */
  fiscal_invoice_id?: string | null;
  fiscal_invoice_status?: string | null;
}

const getCompetenciaDateRange = (competencia: string) => {
  const [year, month] = competencia.split("-").map(Number);
  const nextMonth = month === 12 ? 1 : month + 1;
  const nextMonthYear = month === 12 ? year + 1 : year;

  // O financeiro trabalha por competência no horário do Brasil. As vendas do PDV
  // são salvas em UTC; sem esse ajuste, uma venda feita em 30/06 às 22h aparece
  // no banco como 01/07 e fica fora de Junho em "Pedidos / Emissão NF".
  const BRAZIL_UTC_OFFSET_HOURS = 3;

  return {
    startDate: new Date(Date.UTC(year, month - 1, 1, BRAZIL_UTC_OFFSET_HOURS)).toISOString(),
    endDate: new Date(Date.UTC(nextMonthYear, nextMonth - 1, 1, BRAZIL_UTC_OFFSET_HOURS)).toISOString(),
  };
};

const normalizeMatchValue = (value?: string | null) =>
  (value || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();

const buildProductsSignature = (names: Array<string | null | undefined>) =>
  names
    .map((name) => normalizeMatchValue(name))
    .filter(Boolean)
    .sort()
    .join("|");

const toCurrencyCents = (value?: number | string | null) => Math.round(toFiniteNumber(value) * 100);

const parseSiteOrderNumberFromNotes = (notes?: string | null) => notes?.match(/pedido\s+site\s+#?(\d+)/i)?.[1] ?? null;

const isSiteSaleCancellation = (notes?: string | null) => {
  const normalizedNotes = normalizeMatchValue(notes);
  return normalizedNotes.includes("pedido site") || normalizedNotes.includes("pedido do site");
};

const REJECTED_INVOICE_STATUSES = ["rejected", "failed", "error", "rejeitada", "rejeitado", "denied", "denegada"];
const AUTHORIZED_INVOICE_STATUSES = ["authorized", "approved", "issued", "emitida", "autorizada"];

const isRejectedInvoiceStatus = (status?: string | null) =>
  REJECTED_INVOICE_STATUSES.includes(String(status || "").toLowerCase());

const isAuthorizedInvoiceStatus = (status?: string | null) =>
  AUTHORIZED_INVOICE_STATUSES.includes(String(status || "").toLowerCase());

const companyIntegrationScope = (companyId?: string | null) =>
  String(companyId || "").replace(/-/g, "").slice(0, 12);

const getPdvInvoiceIntegrationIds = (saleNumber?: string | number | null, companyId?: string | null) => {
  if (!saleNumber) return [];
  const number = String(saleNumber);
  const scope = companyIntegrationScope(companyId);
  return [
    scope ? `PDV-${scope}-${number}` : null,
    `PDV-${number}`,
    scope ? `PDV-NFCE-${scope}-${number}` : null,
    `PDV-NFCE-${number}`,
  ].filter(Boolean) as string[];
};

const PedidosSiteTab = ({ companyId, competencia, competencias }: PedidosSiteTabProps) => {
  const queryClient = useQueryClient();
  const [cancelInvoiceId, setCancelInvoiceId] = useState<string | null>(null);
  const { theme } = useClientThemeClasses();
  const { branches } = useBranchModules(["pdv", "vendas"]);
  const allCompanyIds = useMemo(() => {
    const ids = new Set<string>();
    if (companyId) ids.add(companyId);
    branches.forEach((b: any) => b?.branchId && ids.add(b.branchId));
    return Array.from(ids);
  }, [companyId, branches]);
  const [search, setSearch] = usePersistentFilter("PedidosSiteTab:search", "");
  const [statusFilter, setStatusFilter] = usePersistentFilter("PedidosSiteTab:statusFilter", "a_corrigir_emitir");
  const [selectedOrder, setSelectedOrder] = useState<OrderGroup | null>(null);
  const [batchKeys, setBatchKeys] = useState<string[]>([]);
  const [batchOpen, setBatchOpen] = useState(false);
  const [serviceBatchOpen, setServiceBatchOpen] = useState(false);
  const pendingSaleNumberRef = useRef<string | null>(null);
  
  const competenciaList = useMemo(() => 
    competencias && competencias.length > 0 ? competencias : [competencia]
  , [competencia, competencias]);

  const { startDate, endDate } = useMemo(() => {
    const ranges = competenciaList.map(c => getCompetenciaDateRange(c));
    const minStart = ranges.reduce((min, r) => r.startDate < min ? r.startDate : min, ranges[0].startDate);
    const maxEnd = ranges.reduce((max, r) => r.endDate > max ? r.endDate : max, ranges[0].endDate);
    return { startDate: minStart, endDate: maxEnd };
  }, [competenciaList]);


  const { data: orders = [], isLoading: ordersLoading } = useQuery({
    queryKey: ["financeiro-pedidos-site", companyId, competenciaList],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("store_orders")
        .select(`
          *,
          pdv_customers!store_orders_customer_id_fkey (id, nome, telefone, email, cpf_cnpj, indicador_ie, inscricao_estadual, categoria, endereco_rua, endereco_numero, endereco_bairro, endereco_cidade, endereco_uf, endereco_cep)
        `)
        .eq("company_id", companyId)
        .neq("status", "pendente")
        .neq("status", "cancelado")
        .gte("created_at", startDate)
        .lt("created_at", endDate)
        .order("created_at", { ascending: false });

      if (error) throw error;

      // Incluir pedidos do site Food (food_orders) já confirmados / em preparo
      const { data: stores } = await supabase
        .from("food_stores").select("id").eq("company_id", companyId);
      const storeIds = (stores || []).map((s: any) => s.id);
      let foodMapped: any[] = [];
      if (storeIds.length) {
        const { data: foods } = await supabase
          .from("food_orders")
          .select("id, numero, cliente_nome, cliente_telefone, endereco, modo, pagamento, total, status, observacoes, comprovante_url, created_at, fiscal_scenario_id, food_order_items(id, product_id, qtd, nome_snapshot, preco_unit)")
          .in("store_id", storeIds)
          .in("status", ["aceito", "em_preparo", "pronto", "saiu_entrega", "entregue"])
          .gte("created_at", startDate)
          .lt("created_at", endDate)
          .order("created_at", { ascending: false });
        const statusMap: Record<string, string> = {
          aceito: "confirmado", em_preparo: "confirmado", pronto: "confirmado",
          saiu_entrega: "enviado", entregue: "entregue",
        };
        foodMapped = (foods || []).flatMap((f: any): any[] => {
          const end = f.endereco || {};
          const items = (f.food_order_items || []) as any[];
          const customer = {
            id: null, nome: f.cliente_nome, email: null, telefone: f.cliente_telefone,
            cpf_cnpj: null,
            endereco_rua: end.rua || null, endereco_numero: end.numero || null,
            endereco_bairro: end.bairro || null, endereco_cidade: end.cidade || null,
            endereco_uf: end.uf || null, endereco_cep: end.cep || null,
          };
          const base = {
            company_id: companyId,
            customer_id: `food:${f.cliente_telefone || f.id}`,
            forma_pagamento: f.pagamento,
            status: statusMap[f.status] || "confirmado",
            observacao: f.observacoes,
            created_at: f.created_at,
            updated_at: f.created_at,
            parcelas: 1,
            comprovante_url: f.comprovante_url,
            forma_entrega: f.modo === "retirada" ? "retirada" : "entrega",
            order_number: String(f.numero),
            fiscal_scenario_id: (f as any).fiscal_scenario_id || null,
            pdv_customers: customer,
          };
          if (!items.length) {
            return [{
              ...base,
              source_order_id: f.id,
              id: f.id,
              product_id: null,
              produto_nome: `Pedido Food #${f.numero}`,
              quantidade: 1,
              preco_unitario: Number(f.total || 0),
              preco_total: Number(f.total || 0),
            }];
          }
          return items.map((it: any) => ({
            ...base,
            source_order_id: f.id,
            id: it.id,
            product_id: it.product_id,
            produto_nome: it.nome_snapshot,
            quantidade: Number(it.qtd || 0),
            preco_unitario: Number(it.preco_unit || 0),
            preco_total: Number(it.preco_unit || 0) * Number(it.qtd || 0),
          }));
        });
      }

      return [...(data || []), ...foodMapped].sort(
        (a: any, b: any) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
      );
    },
    enabled: !!companyId && !!competencia,
  });

  const { data: canceledSales = [], isLoading: canceledSalesLoading } = useQuery({
    queryKey: ["financeiro-pedidos-site-cancelados", companyId, competenciaList],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("sales")
        .select("id, customer_id, created_at, notes, total, sale_items(product_name)")
        .eq("company_id", companyId)
        .eq("status", "cancelada")
        .gte("created_at", startDate)
        .lt("created_at", endDate);

      if (error) throw error;
      return (data || []) as any[];
    },
    enabled: !!companyId && !!competencia,
  });

  // Vendas do PDV para emissão de NF (não canceladas, sem loja/site).
  // Não filtra por company_id: deixa a RLS incluir todas as empresas
  // acessíveis ao usuário (matriz + filiais + demais empresas do tenant).
  const { data: pdvSales = [], isLoading: pdvSalesLoading } = useQuery({
    queryKey: ["financeiro-pdv-sales", companyId, competenciaList],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("sales")
        .select(`
          id, company_id, sale_number, customer_id, customer_name, customer_document,
          total, payment_method, parcelas, status, notes, created_at, quote_id, fiscal_scenario_id,
          tipo_venda, is_service_sale,
          spedy_invoice_id, spedy_invoice_status, spedy_invoice_number, spedy_invoice_pdf_url,
          sale_items(id, product_id, service_catalog_id, product_name, quantity, unit_price, discount, total, serial_number, source_company_id),
          pdv_customers:customer_id (id, nome, telefone, email, cpf_cnpj, indicador_ie, inscricao_estadual, categoria, endereco_rua, endereco_numero, endereco_bairro, endereco_cidade, endereco_uf, endereco_cep)
        `)
        .gte("created_at", startDate)
        .lt("created_at", endDate)
        .order("created_at", { ascending: false });

      if (error) throw error;
      return (data || []).filter((s: any) => !isSiteSaleCancellation(s.notes));
    },
    enabled: !!competencia,
  });

  const pdvInvoiceIntegrationIds = useMemo(
    () => Array.from(new Set((pdvSales as any[])
      .flatMap((sale) => getPdvInvoiceIntegrationIds(sale.sale_number, sale.company_id)))),
    [pdvSales],
  );

  const { data: pdvInvoiceStatusByIntegration = {}, isLoading: pdvInvoicesLoading } = useQuery({
    queryKey: ["financeiro-pdv-invoice-status", companyId, allCompanyIds, pdvInvoiceIntegrationIds],
    queryFn: async () => {
      if (pdvInvoiceIntegrationIds.length === 0) return {} as Record<string, any>;

      // Reemissões gravam o integration_id com sufixo "-R<timestamp>",
      // então buscamos tanto o id exato quanto as variantes de reenvio.
      const orFilter = pdvInvoiceIntegrationIds
        .map((id) => `integration_id.eq.${id},integration_id.like.${id}-R%`)
        .join(",");

      const { data, error } = await supabase
        .from("fiscal_invoices")
        .select("id, integration_id, status, invoice_number, pdf_url, rejection_reason, processing_message, updated_at, created_at")
        .in("company_id", allCompanyIds)
        .or(orFilter)
        .order("updated_at", { ascending: false });

      if (error) throw error;

      const map: Record<string, any> = {};
      (data || []).forEach((invoice: any) => {
        const rawKey: string | null = invoice.integration_id;
        if (!rawKey) return;
        // Normaliza o sufixo de reenvio para agrupar com o pedido original.
        const key = pdvInvoiceIntegrationIds.find(
          (id) => rawKey === id || rawKey.startsWith(`${id}-R`),
        ) || rawKey.replace(/-R\d+$/, "");

        const current = map[key];
        const invoiceIsRejected = isRejectedInvoiceStatus(invoice.status);
        const invoiceIsAuthorized = isAuthorizedInvoiceStatus(invoice.status);
        const currentIsRejected = isRejectedInvoiceStatus(current?.status);
        const currentIsAuthorized = isAuthorizedInvoiceStatus(current?.status);

        // A lista vem ordenada por updated_at desc. Uma nota autorizada sempre
        // prevalece (é a reemissão bem-sucedida após a rejeição); caso não haja
        // autorizada, a rejeitada prevalece para voltar à correção.
        if (
          !current ||
          (invoiceIsAuthorized && !currentIsAuthorized) ||
          (invoiceIsRejected && !currentIsRejected && !currentIsAuthorized)
        ) {
          map[key] = invoice;
        }

      });
      return map;
    },
    enabled: pdvInvoiceIntegrationIds.length > 0,
  });

  const isLoading = ordersLoading || canceledSalesLoading || pdvSalesLoading || pdvInvoicesLoading;


  // Group orders by time proximity (5s window) + same customer (same as PDVPedidosSite)
  const groupedOrders = useMemo(() => {
    const sorted = [...orders].sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());
    const groups: OrderGroup[] = [];

    for (const order of sorted) {
      const orderTime = new Date(order.created_at).getTime();
      const lastGroup = groups[groups.length - 1];

      if (
        lastGroup &&
        Math.abs(orderTime - new Date(lastGroup.date).getTime()) < 5000 &&
        order.customer_id === lastGroup.items[0]?.customer_id
      ) {
        lastGroup.items.push(order);
        lastGroup.totalPrice += toFiniteNumber(order.preco_total);
        // Keep the lowest (first) order_number for the group
        if (order.order_number && (!lastGroup.order_number || order.order_number < lastGroup.order_number)) {
          lastGroup.order_number = order.order_number;
        }
        if (order.status === "cancelado") lastGroup.status = "cancelado";
      } else {
        groups.push({
          key: (order as any).source_order_id || order.id,
          order_number: order.order_number,
          date: order.created_at,
          customer: order.pdv_customers,
          customer_id: order.customer_id,
          items: [order],
          totalPrice: toFiniteNumber(order.preco_total),
          status: order.status,
          forma_pagamento: order.forma_pagamento,
          parcelas: order.parcelas,
          comprovante_url: order.comprovante_url,
          observacao: order.observacao,
          nota_fiscal_url: (order as any).nota_fiscal_url || null,
          nota_fiscal_numero: (order as any).nota_fiscal_numero || null,
          fiscal_scenario_id: (order as any).fiscal_scenario_id || null,
          forma_entrega: (order as any).forma_entrega || null,
          nf_rejection_reason: null,
        });
      }
    }

    return groups;
  }, [orders]);

  // Vendas do PDV mapeadas ao mesmo shape para aparecerem junto (pendentes de NF ou já emitidas)
  const pdvSaleGroups = useMemo<OrderGroup[]>(() => {
    return (pdvSales as any[]).map((sale) => {
      const integrationIds = getPdvInvoiceIntegrationIds(sale.sale_number, sale.company_id);
      const invoiceCandidates = integrationIds.map((id) => pdvInvoiceStatusByIntegration[id]).filter(Boolean);
      const invoiceFromFiscal =
        invoiceCandidates.find((inv: any) => isAuthorizedInvoiceStatus(inv?.status)) || invoiceCandidates[0] || null;
      const invStatus = String(invoiceFromFiscal?.status || sale.spedy_invoice_status || "").toLowerCase();
      // Nota anexada manualmente prevalece sobre qualquer rejeição anterior.
      const isManual = String(sale.spedy_invoice_status || "").toLowerCase() === "manual";
      const isCanceledInvoice = ["canceled", "cancelled", "cancelada", "cancelado"].includes(invStatus);
      const isRejected = !isManual && !isCanceledInvoice && isRejectedInvoiceStatus(invStatus);
      const isAuthorized =
        !isCanceledInvoice &&
        (isManual || isAuthorizedInvoiceStatus(invStatus) || (!!sale.spedy_invoice_number && !isRejected));
      const hasNf = isAuthorized;
      const items = (sale.sale_items || []).map((it: any) => ({
        id: it.id,
        product_id: it.product_id,
        service_catalog_id: it.service_catalog_id || null,
        produto_nome: it.product_name,
        quantidade: Number(it.quantity || 0),
        preco_unitario: toFiniteNumber(it.unit_price),
        preco_total: toFiniteNumber(it.total),
        desconto: toFiniteNumber(it.discount),
        source_company_id: it.source_company_id || null,


        customer_id: sale.customer_id,
        created_at: sale.created_at,
        order_number: sale.sale_number ? `PDV-${sale.sale_number}` : null,
      }));
      const isServiceSale =
        sale.is_service_sale === true ||
        sale.tipo_venda === "lava-jato" ||
        items.some((it: any) => it.service_catalog_id);
      const isCanceledSale =
        isCanceledInvoice ||
        ["cancelada", "cancelado", "canceled", "cancelled"].includes(String(sale.status || "").toLowerCase());
      return {
        key: sale.id,
        order_number: sale.sale_number ? `PDV-${sale.sale_number}` : null,
        date: sale.created_at,
        customer: sale.pdv_customers || { nome: sale.customer_name, cpf_cnpj: sale.customer_document },
        customer_id: sale.customer_id,
        is_service_sale: isServiceSale,
        items: items.length > 0 ? items : [{ produto_nome: "Venda PDV", quantidade: 1, preco_unitario: toFiniteNumber(sale.total), preco_total: toFiniteNumber(sale.total), customer_id: sale.customer_id }],
        totalPrice: toFiniteNumber(sale.total),
        status: isCanceledSale
          ? "cancelado"
          : isManual
            ? "nf_emitida_manual"
            : isRejected
              ? "nf_rejeitada"
              : hasNf
                ? "nf_emitida"
                : "confirmado",
        forma_pagamento: sale.payment_method,
        parcelas: sale.parcelas || 1,
        comprovante_url: null,
        observacao: sale.notes,
        nota_fiscal_url: (isManual ? sale.spedy_invoice_pdf_url : null) || invoiceFromFiscal?.pdf_url || sale.spedy_invoice_pdf_url || null,
        nota_fiscal_numero: isAuthorized
          ? ((isManual ? sale.spedy_invoice_number : null) || invoiceFromFiscal?.invoice_number || sale.spedy_invoice_number || null)
          : null,
        forma_entrega: null,
        fiscal_scenario_id: sale.fiscal_scenario_id || null,
        origem_pdv: true,
        nf_rejection_reason: isManual ? null : (invoiceFromFiscal?.rejection_reason || invoiceFromFiscal?.processing_message || null),
        quote_id: sale.quote_id || null,
        fiscal_invoice_id: isAuthorized ? (invoiceFromFiscal?.id ?? null) : null,
        fiscal_invoice_status: invStatus || null,
      } as OrderGroup & { origem_pdv: boolean };
    });
  }, [pdvSales, pdvInvoiceStatusByIntegration]);



  const canceledSiteSales = useMemo(
    () => canceledSales.filter((sale: any) => isSiteSaleCancellation(sale.notes)),
    [canceledSales]
  );

  const canceledOrderNumbers = useMemo(
    () => new Set(canceledSiteSales.map((sale: any) => parseSiteOrderNumberFromNotes(sale.notes)).filter(Boolean)),
    [canceledSiteSales]
  );

  // Cotações excluídas (soft delete): seus pedidos não devem mais aparecer aqui.
  const { data: deletedQuoteIds = new Set<string>() } = useQuery({
    queryKey: ["financeiro-pedidos-deleted-quotes"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("quotes")
        .select("id")
        .not("deleted_at", "is", null);
      if (error) throw error;
      return new Set<string>((data || []).map((q: any) => String(q.id)));
    },
  });

  const visibleGroupedOrders = useMemo(() => {
    const siteGroups = groupedOrders.filter((group) => {
      if (group.quote_id && deletedQuoteIds.has(String(group.quote_id))) return false;
      if (group.items.some((item: any) => item.order_number && canceledOrderNumbers.has(item.order_number))) {
        return false;
      }

      const groupSignature = buildProductsSignature(group.items.map((item: any) => item.produto_nome));
      const groupDay = group.date.slice(0, 10);
      const groupTotal = toCurrencyCents(group.totalPrice);

      const matchedLegacyCancellation = canceledSiteSales.some((sale: any) => {
        if (parseSiteOrderNumberFromNotes(sale.notes)) return false;
        if (!sale.customer_id || sale.customer_id !== group.customer_id) return false;
        if ((sale.created_at || "").slice(0, 10) !== groupDay) return false;
        if (toCurrencyCents(sale.total) !== groupTotal) return false;

        const saleSignature = buildProductsSignature((sale.sale_items || []).map((item: any) => item.product_name));
        return saleSignature.length > 0 && saleSignature === groupSignature;
      });

      return !matchedLegacyCancellation;
    });
    const pdvVisible = pdvSaleGroups.filter(
      (g) => !(g.quote_id && deletedQuoteIds.has(String(g.quote_id))),
    );
    const combined = [...siteGroups, ...pdvVisible];
    return combined.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
  }, [groupedOrders, canceledOrderNumbers, canceledSiteSales, pdvSaleGroups, deletedQuoteIds]);

  const visibleOrderKeys = useMemo(
    () => visibleGroupedOrders.map((group) => String(group.key)).filter(Boolean),
    [visibleGroupedOrders],
  );
  const { data: invoiceAllocations = [] } = useQuery({
    queryKey: ["financeiro-order-invoice-allocations", visibleOrderKeys],
    queryFn: async () => {
      if (visibleOrderKeys.length === 0) return [];
      const { data, error } = await (supabase as any)
        .from("order_invoice_allocations")
        .select("order_key, item_id, quantity, invoice_status")
        .in("order_key", visibleOrderKeys);
      if (error) throw error;
      return data || [];
    },
    enabled: visibleOrderKeys.length > 0,
  });
  const invoicedQuantityByOrderItem = useMemo(() => {
    const map: Record<string, Record<string, number>> = {};
    (invoiceAllocations as any[]).forEach((allocation) => {
      if (!isIssuedInvoiceStatus(allocation.invoice_status)) return;
      const quantities = (map[String(allocation.order_key)] ||= {});
      const itemId = String(allocation.item_id);
      quantities[itemId] = (quantities[itemId] || 0) + Number(allocation.quantity || 0);
    });
    return map;
  }, [invoiceAllocations]);
  const isPartiallyInvoicedGroup = (group: OrderGroup) => {
    const quantities = invoicedQuantityByOrderItem[String(group.key)] || {};
    let invoiced = 0;
    let total = 0;
    group.items.forEach((item: any) => {
      total += Number(item.quantidade || 0);
      invoiced += Math.min(Number(item.quantidade || 0), Number(quantities[String(item.id)] || 0));
    });
    return invoiced > 0.0001 && invoiced < total - 0.0001;
  };


  // Números das cotações vinculadas aos pedidos listados
  const listedQuoteIds = useMemo(
    () => Array.from(new Set(visibleGroupedOrders.map((g) => g.quote_id).filter(Boolean))) as string[],
    [visibleGroupedOrders],
  );
  const { data: quoteNumberById = {} } = useQuery({
    queryKey: ["financeiro-pedidos-quote-numbers", listedQuoteIds],
    enabled: listedQuoteIds.length > 0,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("quotes")
        .select("id, quote_number")
        .in("id", listedQuoteIds);
      if (error) throw error;
      const map: Record<string, string> = {};
      (data || []).forEach((q: any) => { if (q.quote_number) map[q.id] = String(q.quote_number); });
      return map;
    },
  });


  // Listen for "corrigir no pedido" jump from NotasFiscaisTab.
  useEffect(() => {
    const handler = (e: Event) => {
      const saleNumber = (e as CustomEvent).detail?.saleNumber;
      if (!saleNumber) return;
      pendingSaleNumberRef.current = String(saleNumber);
      tryOpenPending();
    };
    const tryOpenPending = () => {
      const target = pendingSaleNumberRef.current;
      if (!target) return;
      const wanted = `PDV-${target}`;
      const group = visibleGroupedOrders.find(g => g.order_number === wanted);
      if (group) {
        setSelectedOrder(group);
        pendingSaleNumberRef.current = null;
      }
    };
    window.addEventListener("financeiro:open-pdv-sale", handler);
    tryOpenPending();
    return () => window.removeEventListener("financeiro:open-pdv-sale", handler);
  }, [visibleGroupedOrders]);

  const filteredOrders = useMemo(() => {
    return visibleGroupedOrders.filter((group) => {
      if (statusFilter === "a_corrigir_emitir") {
        if (!["confirmado", "nf_rejeitada"].includes(group.status)) return false;
      } else if (statusFilter !== "todos" && group.status !== statusFilter) return false;
      if (search) {
        const normalizedSearch = search.toLowerCase().trim();
        const quoteNum = group.quote_id ? (quoteNumberById as Record<string, string>)[group.quote_id] : null;
        const matchName = group.customer?.nome?.toLowerCase().includes(normalizedSearch);
        const matchOrder = group.order_number?.toLowerCase().includes(normalizedSearch);
        const matchQuote = quoteNum ? String(quoteNum).toLowerCase().includes(normalizedSearch) : false;
        const matchNf = [group.nota_fiscal_numero, (group as any).spedy_invoice_number]
          .filter(Boolean)
          .some((n: any) => String(n).toLowerCase().includes(normalizedSearch));
        const matchProduct = group.items.some((item: any) => item.produto_nome?.toLowerCase().includes(normalizedSearch));
        if (!matchName && !matchOrder && !matchQuote && !matchNf && !matchProduct) return false;
      }
      return true;
    });
  }, [visibleGroupedOrders, statusFilter, search, quoteNumberById]);


  const stats = useMemo(() => {
    const confirmed = visibleGroupedOrders.filter((group) => group.status === "confirmado");
    const nfEmitida = visibleGroupedOrders.filter((group) => ["nf_emitida", "nf_emitida_manual"].includes(group.status));
    const enviados = visibleGroupedOrders.filter((group) => group.status === "enviado" || group.status === "entregue");

    return {
      totalPedidos: visibleGroupedOrders.length,
      pendentesNF: confirmed.length,
      valorPendenteNF: confirmed.reduce((sum, group) => sum + toFiniteNumber(group.totalPrice), 0),
      nfEmitidas: nfEmitida.length,
      valorNF: nfEmitida.reduce((sum, group) => sum + toFiniteNumber(group.totalPrice), 0),
      enviados: enviados.length,
      valorEnviados: enviados.reduce((sum, group) => sum + toFiniteNumber(group.totalPrice), 0),
    };
  }, [visibleGroupedOrders]);

  // Fetch product data for thumbnails and fiscal fields, including PDV sales.
  const productIds = useMemo(
    () => [
      ...new Set(
        visibleGroupedOrders
          .flatMap((group) => group.items.map((item: any) => item.product_id))
          .filter(Boolean)
      ),
    ],
    [visibleGroupedOrders]
  );
  const { data: productsMap = {} } = useQuery({
    queryKey: ["financeiro-order-products", productIds],
    queryFn: async () => {
      if (productIds.length === 0) return {};
      const { data: products } = await supabase
        .from("products")
        .select("id, name, sku, image_url, price, ncm, cfop, cest, codigo_fiscal, origem, cst_icms, aliquota_icms, cst_pis, aliquota_pis, cst_cofins, aliquota_cofins, cst_ibs, aliquota_ibs, cst_cbs, aliquota_cbs, codigo_beneficio_fiscal, gtin, peso_liquido, peso_bruto, tipo_base_icms, modalidade_bc_icms, reducao_bc_icms, cst_icms_st, modalidade_bc_icms_st, mva_icms_st, reducao_bc_icms_st, aliquota_icms_st, percentual_fcp, percentual_fcp_st, pis_bc_modalidade, cofins_bc_modalidade")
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
        };
      });
      return map;
    },
    enabled: productIds.length > 0,
  });

  // Fiscal defaults from tenant fiscal_settings (fallback when product lacks tax data)
  const { data: companyTaxInfo } = useQuery({
    queryKey: ["company-tax-info", companyId],
    queryFn: async () => {
      const { data } = await supabase
        .from("companies")
        .select("tenant_id, regime_tributario")
        .eq("id", companyId)
        .maybeSingle();
      return data;
    },
    enabled: !!companyId,
  });

  const { data: fiscalDefaults } = useQuery({
    queryKey: ["financeiro-fiscal-defaults", companyTaxInfo?.tenant_id, companyTaxInfo?.regime_tributario],
    queryFn: async () => {
      if (!companyTaxInfo) return withFiscalDefaults(null, null);
      if (!companyTaxInfo.tenant_id) return withFiscalDefaults(null, companyTaxInfo.regime_tributario);
      const { data } = await supabase
        .from("fiscal_settings")
        .select("default_cfop_interno, default_cfop_interestadual, default_icms_origin, default_icms_cst, default_icms_csosn, default_pis_cst, default_cofins_cst, environment")
        .eq("tenant_id", companyTaxInfo.tenant_id)
        .maybeSingle();
      return withFiscalDefaults(data, companyTaxInfo.regime_tributario);
    },
    enabled: !!companyTaxInfo,
  });

  /** Ainda há itens do pedido sem nota (faturamento parcial matriz/filial). */
  const hasPendingInvoiceItems = (o: any) =>
    ((o?.items || []) as any[]).some(
      (it: any) => Number(it.quantidade || 0) - Number(it.qty_invoiced || 0) > 0.0001,
    );

  /** Pedido apto a emitir NF: confirmado/rejeitado sem nota, ou faturado só em parte. */
  const canEmitInvoice = (o: any) =>
    o.status !== "cancelado" &&
    ((["confirmado", "nf_rejeitada"].includes(o.status) &&
      !["nf_emitida", "nf_emitida_manual"].includes(o.status) &&
      !o.nota_fiscal_url &&
      !o.nota_fiscal_numero) ||
      (Number(((o?.items || []) as any[]).reduce((s: number, it: any) => s + Number(it.qty_invoiced || 0), 0)) > 0 &&
        hasPendingInvoiceItems(o)));

  const emitableOrders = useMemo(
    () => (filteredOrders as any[]).filter(canEmitInvoice),
    [filteredOrders],
  );
  const batchOrders = useMemo(
    () => (filteredOrders as any[]).filter((o) => batchKeys.includes(o.key)),
    [filteredOrders, batchKeys],
  );
  /** Venda de serviço → NFS-e; mercadoria → NF-e/NFC-e */
  const isServiceSaleOrder = (o: any) =>
    Boolean(o?.is_service_sale) ||
    ((o?.items || []).length > 0 &&
      (o.items as any[]).every((it: any) => it.service_catalog_id || !it.product_id));
  const serviceBatchOrders = useMemo(() => batchOrders.filter(isServiceSaleOrder), [batchOrders]);
  const productBatchOrders = useMemo(() => batchOrders.filter((o) => !isServiceSaleOrder(o)), [batchOrders]);
  const batchTotal = batchOrders.reduce((s, o) => s + Number(o.totalPrice || 0), 0);



  if (selectedOrder) {
    return (
      <OrderDetailView
        group={selectedOrder}
        onBack={() => setSelectedOrder(null)}
        companyId={companyId}
        productsMap={productsMap}
        fiscalDefaults={fiscalDefaults || {}}
        environment={(fiscalDefaults as any)?.environment === "production" ? "production" : "sandbox"}
      />
    );
  }



  return (
    <div className="space-y-6">
      {/* KPI Stats - flat style, no cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-6">
        <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
          <div className="w-9 h-9 shrink-0 rounded-none bg-primary/10 flex items-center justify-center">
            <ShoppingBag className="h-4.5 w-4.5 text-primary" />
          </div>
          <div className="min-w-0">
            <p className={cn("text-[10px] sm:text-[11px] uppercase tracking-wider font-medium truncate", theme.textSecondary)}>Total Aprovados</p>
            <p className={cn("text-lg sm:text-xl font-bold", theme.textPrimary)}>{stats.totalPedidos}</p>
          </div>
        </div>
        <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
          <div className="w-9 h-9 shrink-0 rounded-none bg-info/10 flex items-center justify-center">
            <AlertTriangle className="h-4.5 w-4.5 text-info" />
          </div>
          <div className="min-w-0">
            <p className={cn("text-[10px] sm:text-[11px] uppercase tracking-wider font-medium truncate", theme.textSecondary)}>Pendentes NF</p>
            <p className={cn("text-lg sm:text-xl font-bold", theme.textPrimary)}>{stats.pendentesNF}</p>
            <p className={cn("text-[10px] truncate", theme.textSecondary)}>{formatPrice(stats.valorPendenteNF)}</p>
          </div>
        </div>
        <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
          <div className="w-9 h-9 shrink-0 rounded-none bg-emerald-500/10 flex items-center justify-center">
            <FileText className="h-4.5 w-4.5 text-emerald-600" />
          </div>
          <div className="min-w-0">
            <p className={cn("text-[10px] sm:text-[11px] uppercase tracking-wider font-medium truncate", theme.textSecondary)}>NF Emitidas</p>
            <p className={cn("text-lg sm:text-xl font-bold", theme.textPrimary)}>{stats.nfEmitidas}</p>
            <p className={cn("text-[10px] truncate", theme.textSecondary)}>{formatPrice(stats.valorNF)}</p>
          </div>
        </div>
        <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
          <div className="w-9 h-9 shrink-0 rounded-none bg-primary/10 flex items-center justify-center">
            <Truck className="h-4.5 w-4.5 text-primary" />
          </div>
          <div className="min-w-0">
            <p className={cn("text-[10px] sm:text-[11px] uppercase tracking-wider font-medium truncate", theme.textSecondary)}>Enviados/Entregues</p>
            <p className={cn("text-lg sm:text-xl font-bold", theme.textPrimary)}>{stats.enviados}</p>
            <p className={cn("text-[10px] truncate", theme.textSecondary)}>{formatPrice(stats.valorEnviados)}</p>
          </div>
        </div>
      </div>

      {/* Filters */}
      <div className="flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search className={cn("absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4", theme.textSecondary)} />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Buscar por cliente, pedido ou produto..."
            className="pl-10"
          />
        </div>
        <Select value={statusFilter} onValueChange={setStatusFilter}>
          <SelectTrigger className="w-full sm:w-[200px]">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="a_corrigir_emitir">A emitir/corrigir</SelectItem>
            <SelectItem value="todos">Todos os status</SelectItem>
            <SelectItem value="confirmado">Confirmado</SelectItem>
            <SelectItem value="processando">Processando</SelectItem>
            <SelectItem value="enviado">Enviado</SelectItem>
            <SelectItem value="entregue">Entregue</SelectItem>
            <SelectItem value="nf_emitida">NF Emitida</SelectItem>
            <SelectItem value="nf_emitida_manual">Emitida Manual</SelectItem>
            <SelectItem value="nf_rejeitada">NF Rejeitada</SelectItem>
            <SelectItem value="cancelado">Cancelado</SelectItem>
          </SelectContent>
        </Select>
      </div>

      {/* Barra de emissão em lote */}
      {emitableOrders.length > 0 && (
        <div className={cn("flex flex-col sm:flex-row sm:items-center justify-between gap-3 border rounded-none px-3 sm:px-4 py-2.5", theme.cardBg)}>
          <div className="flex items-start sm:items-center gap-3 min-w-0">
            <input
              type="checkbox"
              className="h-4 w-4 accent-primary"
              checked={batchKeys.length > 0 && batchKeys.length === emitableOrders.length}
              onChange={(e) =>
                setBatchKeys(e.target.checked ? emitableOrders.map((o) => o.key) : [])
              }
            />
            <span className={cn("text-sm", theme.textSecondary)}>
              {batchKeys.length > 0
                ? `${batchKeys.length} pedido(s) selecionado(s) · ${formatPrice(batchTotal)}`
                : `${emitableOrders.length} pedido(s) aptos a emitir NF`}
              {serviceBatchOrders.length > 0 && productBatchOrders.length > 0 && (
                <span className="block text-xs text-amber-600">
                  Serviço e mercadoria são emitidos separadamente: {serviceBatchOrders.length} NFS-e e{" "}
                  {productBatchOrders.length} NF-e.
                </span>
              )}
            </span>
          </div>
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 w-full sm:w-auto">
            {serviceBatchOrders.length > 0 && (
              <Button
                size="sm"
                className="rounded-none gap-1 w-full sm:w-auto"
                onClick={() => setServiceBatchOpen(true)}
              >
                <Receipt className="h-3.5 w-3.5" />
                Emitir NFS-e em lote ({serviceBatchOrders.length})
              </Button>
            )}
            <Button
              size="sm"
              variant={serviceBatchOrders.length > 0 ? "outline" : "default"}
              className="rounded-none gap-1 w-full sm:w-auto"
              disabled={productBatchOrders.length === 0}
              onClick={() => setBatchOpen(true)}
            >
              <FileText className="h-3.5 w-3.5" />
              Emitir NF em lote{productBatchOrders.length > 0 ? ` (${productBatchOrders.length})` : ""}
            </Button>
          </div>
        </div>
      )}

      {/* Orders List - Card based */}
      {isLoading ? (
        <div className={cn("flex items-center justify-center py-12", theme.textSecondary)}>
          Carregando pedidos...
        </div>
      ) : filteredOrders.length === 0 ? (
        <div className={cn("flex flex-col items-center justify-center py-12 text-center", theme.textSecondary)}>
          <ShoppingBag className="h-12 w-12 mb-3 opacity-30" />
          <p className="font-medium">Nenhum pedido encontrado</p>
          <p className="text-sm">Ajuste os filtros ou aguarde novos pedidos.</p>
        </div>
      ) : (
        <div className="space-y-2">
          {filteredOrders.map((group) => {
            const cfg = getStatusConfig(group.status, (fiscalDefaults as any)?.environment === "production" ? "production" : "sandbox");
            const Icon = cfg.icon;
            const isPartial = isPartiallyInvoicedGroup(group);
            const visibleStatusLabel = isPartial ? "Emitida" : cfg.label;
            const customer = group.customer;
            const itemCount = group.items.length;
            const firstProduct = productsMap[group.items[0]?.product_id];
            const thumbnail = firstProduct?.thumbnail;
            const canBatch = canEmitInvoice(group);

            return (
              <div
                key={group.key}
                className={cn("border rounded-none p-3 sm:p-5 cursor-pointer hover:border-primary/40 transition-all", theme.cardBg)}
                onClick={() => setSelectedOrder(group)}
              >
                <div className="flex items-start gap-2.5 sm:gap-4">
                  <div className="shrink-0 pt-1" onClick={(e) => e.stopPropagation()}>
                    <input
                      type="checkbox"
                      className="h-4 w-4 accent-primary disabled:opacity-30"
                      disabled={!canBatch}
                      title={canBatch ? "Selecionar para emissão em lote" : "Pedido não está apto a emitir NF"}
                      checked={batchKeys.includes(group.key)}
                      onChange={(e) =>
                        setBatchKeys((keys) =>
                          e.target.checked ? [...keys, group.key] : keys.filter((k) => k !== group.key),
                        )
                      }
                    />
                  </div>
                  <div className="shrink-0 w-11 h-11 sm:w-16 sm:h-16 rounded-none overflow-hidden bg-muted flex items-center justify-center">
                    {thumbnail ? (
                      <img src={thumbnail} alt="" className="w-full h-full object-cover" />
                    ) : (
                      <ImageIcon className={cn("h-6 w-6 opacity-40", theme.textSecondary)} />
                    )}
                  </div>
                  <div className="flex-1 min-w-0 space-y-1.5">
                    <div className="flex items-center gap-2.5 flex-wrap">
                      {group.order_number && (
                        <span className={cn("text-[10px] font-mono font-bold px-1.5 py-0.5 rounded", theme.mutedBg, theme.textSecondary)}>
                          #{group.order_number}
                        </span>
                      )}
                      {group.quote_id && (quoteNumberById as Record<string, string>)[group.quote_id] && (
                        <Badge variant="outline" className="text-[10px] font-semibold bg-blue-500/15 text-blue-600 dark:text-blue-300 border-blue-500/30">
                          Cotação {(quoteNumberById as Record<string, string>)[group.quote_id]}
                        </Badge>
                      )}

                      <h3 className={cn("font-bold text-[15px] truncate", theme.textPrimary)}>
                        {itemCount === 1 ? group.items[0].produto_nome : `${itemCount} Produtos`}
                      </h3>
                      <Badge className={cn("gap-1 text-[10px] font-semibold", cfg.color)}>
                        {visibleStatusLabel}
                      </Badge>
                      {isPartial && (
                        <Badge variant="outline" className="text-[10px] font-semibold bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/40">
                          Parcial
                        </Badge>
                      )}
                      {group.status === "nf_emitida" && group.fiscal_invoice_id && (
                        <Button
                          size="sm"
                          className="h-6 rounded-none bg-red-600 hover:bg-red-700 text-white text-[10px] px-2 gap-1"
                          onClick={(e) => {
                            e.stopPropagation();
                            setCancelInvoiceId(group.fiscal_invoice_id!);
                          }}
                          title="Cancelar nota fiscal na SEFAZ"
                        >
                          <XCircle className="h-3 w-3" />
                          Cancelar NF
                        </Button>
                      )}
                    </div>
                    <div className={cn("flex items-center flex-wrap gap-x-5 gap-y-1 text-sm", theme.textSecondary)}>
                      {itemCount > 1 && (
                        <span className="text-xs opacity-70">
                          {group.items.map((i: any) => i.produto_nome).join(", ")}
                        </span>
                      )}
                      <span className="text-primary font-semibold">{formatPrice(group.totalPrice)}</span>
                      <span>
                        Pgto: <strong className={cn("capitalize", theme.textPrimary)}>{group.forma_pagamento?.replace("_", " ")}</strong>
                        {group.parcelas > 1 && ` ${group.parcelas}x`}
                      </span>
                      {group.comprovante_url && (
                        <span onClick={(e) => e.stopPropagation()}>
                          <a href={group.comprovante_url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-primary hover:underline text-xs">
                            <Paperclip className="h-3.5 w-3.5" />
                            Comprovante
                          </a>
                        </span>
                      )}
                    </div>
                    <div className={cn("flex flex-wrap items-center gap-x-3 gap-y-0.5 text-sm", theme.textSecondary)}>
                      {customer && (
                        <span className="min-w-0 break-words">
                          <strong className={theme.textPrimary}>{customer.nome}</strong>
                          {customer.cpf_cnpj && <span className="opacity-70"> · {customer.cpf_cnpj}</span>}
                          {customer.telefone && <span className="opacity-70"> · {customer.telefone}</span>}
                        </span>
                      )}
                      <span className="text-xs opacity-70">
                        {format(new Date(group.date), "dd/MM/yyyy 'às' HH:mm", { locale: ptBR })}
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
      <CancelarNotaDialog
        invoiceId={cancelInvoiceId}
        open={!!cancelInvoiceId}
        onOpenChange={(v) => { if (!v) setCancelInvoiceId(null); }}
        onCancelled={() => {
          setCancelInvoiceId(null);
          queryClient.invalidateQueries({ queryKey: ["financeiro-pdv-invoice-status"] });
          queryClient.invalidateQueries({ queryKey: ["financeiro-pedidos-site"] });
          queryClient.invalidateQueries({ queryKey: ["financeiro-pedidos-site-cancelados"] });
          queryClient.invalidateQueries({ queryKey: ["financeiro-pdv-sales"] });
          queryClient.invalidateQueries({ queryKey: ["fiscal-invoices"] });
          queryClient.invalidateQueries({ queryKey: ["fiscal-canceled-invoice"] });
        }}
      />
      <BatchEmitInvoiceDialog
        open={batchOpen}
        onOpenChange={setBatchOpen}
        orders={productBatchOrders}
        companyId={companyId}
        productsMap={productsMap}
        fiscalDefaults={fiscalDefaults || {}}
        environment={(fiscalDefaults as any)?.environment === "production" ? "production" : "sandbox"}
        onDone={() => setBatchKeys([])}
      />

      <BatchEmitServiceInvoiceDialog
        open={serviceBatchOpen}
        onOpenChange={setServiceBatchOpen}
        orders={serviceBatchOrders}
        companyId={companyId}
        environment={(fiscalDefaults as any)?.environment === "production" ? "production" : "sandbox"}
        onDone={() => setBatchKeys([])}
      />
    </div>
  );
};

/* ---- Detail View ---- */

const OrderDetailView = ({
  group,
  onBack,
  companyId,
  productsMap,
  fiscalDefaults = {},
  environment = "sandbox",
}: {
  group: OrderGroup;
  onBack: () => void;
  companyId: string;
  productsMap: Record<string, any>;
  fiscalDefaults?: Record<string, any>;
  environment?: "sandbox" | "production";
}) => {
  const queryClient = useQueryClient();

  // --- Faturamento parcial (matriz/filial): itens já faturados e escopo atual ---
  const orderKind: "sale" | "store_order" = (group as any).origem_pdv ? "sale" : "store_order";
  const orderKey = String(group.key);
  const { data: allocations = [] } = useOrderInvoiceAllocations(orderKind, orderKey);
  const { data: issuerCompanies = [] } = useIssuerCompanies(companyId);
  const [scopeDialogOpen, setScopeDialogOpen] = useState(false);
  const [scopeNext, setScopeNext] = useState<"spedy" | "manual" | null>(null);
  const [invoiceScope, setInvoiceScope] = useState<OrderInvoiceScope | null>(null);

  const invoicedByItem = useMemo(() => {
    const map: Record<string, number> = {};
    for (const a of allocations as any[]) {
      map[a.item_id] = (map[a.item_id] || 0) + Number(a.quantity || 0);
    }
    return map;
  }, [allocations]);
  const pendingItems = useMemo(
    () =>
      (group.items as any[]).filter(
        (it: any) => Number(it.quantidade || 0) - Number(invoicedByItem[it.id] || 0) > 0.0001,
      ),
    [group.items, invoicedByItem],
  );
  const partiallyInvoiced = allocations.length > 0 && pendingItems.length > 0;
  /** Recupera a origem salva na cotação para vendas antigas que perderam esse campo ao virar venda. */
  const { data: quoteItemOrigins = [] as any[] } = useQuery({
    queryKey: ["order-quote-item-origins", group.quote_id],
    enabled: Boolean(group.quote_id),
    queryFn: async () => {
      const { data, error } = await (supabase as any)
        .from("quote_items")
        .select("product_id, product_name, source_company_id, source_company_name, position")
        .eq("quote_id", group.quote_id)
        .order("position", { ascending: true });
      if (error) throw error;
      return data || [];
    },
  });
  const quoteOriginByItem = useMemo(() => {
    const byProduct = new Map<string, any>();
    const byName = new Map<string, any>();
    quoteItemOrigins.forEach((item: any) => {
      if (item.product_id && !byProduct.has(String(item.product_id))) byProduct.set(String(item.product_id), item);
      const name = normalizeMatchValue(item.product_name);
      if (name && !byName.has(name)) byName.set(name, item);
    });
    return (item: any) =>
      (item.product_id ? byProduct.get(String(item.product_id)) : null) ||
      byName.get(normalizeMatchValue(item.produto_nome || item.nome));
  }, [quoteItemOrigins]);
  /** Origem de cada item — item sem origem conta como da própria empresa do pedido. */
  const itemOriginId = (it: any) => String(it.source_company_id || quoteOriginByItem(it)?.source_company_id || companyId);
  const sourceCompanyIds = useMemo(
    () => Array.from(new Set((group.items as any[]).map(itemOriginId))),
    [group.items, companyId, quoteOriginByItem],
  );
  /** Empresas de origem dos itens, inclusive quando a tela foi aberta por uma filial. */
  const { data: sourceCompanies = [] as any[] } = useQuery({
    queryKey: ["order-source-companies", [...sourceCompanyIds].sort().join(",")],
    enabled: sourceCompanyIds.length > 0,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("companies")
        .select("id, nome_fantasia, razao_social, cnpj, matriz_id")
        .in("id", sourceCompanyIds);
      if (error) throw error;
      return (data || []) as any[];
    },
  });
  const sourceCompanyNames = useMemo(
    () => Object.fromEntries(
      sourceCompanies.map((c: any) => [String(c.id), c.nome_fantasia || c.razao_social || "Empresa"]),
    ) as Record<string, string>,
    [sourceCompanies],
  );
  const availableIssuerCompanies = useMemo(() => {
    const byId = new Map<string, any>();
    issuerCompanies.forEach((c) => byId.set(String(c.id), c));
    sourceCompanies.forEach((c: any) => byId.set(String(c.id), {
      id: String(c.id),
      nome: c.nome_fantasia || c.razao_social || "Empresa",
      cnpj: c.cnpj ?? null,
      is_matriz: !c.matriz_id,
    }));
    return Array.from(byId.values());
  }, [issuerCompanies, sourceCompanies]);
  const defaultIssuerId = useMemo(() => {
    const pendingItem = (group.items as any[]).find(
      (it: any) =>
        Number(it.quantidade || 0) - Number(invoicedByItem[it.id] || 0) > 0.0001,
    );
    return pendingItem ? itemOriginId(pendingItem) : companyId;
  }, [group.items, invoicedByItem, companyId, quoteOriginByItem]);
  const scopeItems = useMemo(
    () =>
      (group.items as any[]).map((it: any) => ({
        id: String(it.id),
        nome: it.produto_nome || it.nome || "Item",
        quantidade: Number(it.quantidade || 0),
        total: Number(it.preco_total ?? it.total ?? 0),
        source_company_id: itemOriginId(it),
        source_company_name:
          it.source_company_name ?? quoteOriginByItem(it)?.source_company_name ?? (sourceCompanyNames as any)[itemOriginId(it)] ?? null,
      })),
    [group.items, sourceCompanyNames, companyId, quoteOriginByItem],
  );


  const [cancelInvoiceId, setCancelInvoiceId] = useState<string | null>(null);
  const { theme } = useClientThemeClasses();
  const [nfDialogOpen, setNfDialogOpen] = useState(false);
  const [nfNumber, setNfNumber] = useState("");
  const [danfePreview, setDanfePreview] = useState<DanfePreview | null>(null);
  const [nfObservacao, setNfObservacao] = useState("");
  const [nfFile, setNfFile] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [editingItemId, setEditingItemId] = useState<string | null>(null);
  const [fiscalMap, setFiscalMap] = useState<Record<string, any>>({});

  const getFiscal = (item: any) => {
    if (fiscalMap[item.id]) return fiscalMap[item.id];
    return buildItemFiscalBase(item, productsMap, fiscalDefaults || {});
  };
  const updateFiscal = (itemId: string, patch: any) => {
    setFiscalMap((m) => ({ ...m, [itemId]: { ...getFiscalForId(itemId), ...patch } }));
    setDirtyFiscal((d) => ({ ...d, [itemId]: true }));
  };
  const getFiscalForId = (itemId: string) => {
    const item = group.items.find((i: any) => i.id === itemId);
    return item ? getFiscal(item) : {};
  };

  /** Pendências de cadastro fiscal por item (NCM/CFOP/CST), para orientar a seleção. */
  const itemIssues = useMemo(() => {
    const map: Record<string, string[]> = {};
    for (const it of group.items as any[]) {
      const f = getFiscal(it) || {};
      const prod = (productsMap as any)[it.product_id] || {};
      const issues: string[] = [];
      if (it.product_id) {
        if (!(f.ncm || prod.ncm)) issues.push("NCM");
        if (!(f.cfop || prod.cfop)) issues.push("CFOP");
        if (!(f.cst_icms || prod.cst_icms)) issues.push("CST ICMS");
      }
      if (issues.length > 0) map[String(it.id)] = issues;
    }
    return map;
  }, [group.items, productsMap, fiscalMap, fiscalDefaults]);

  /**
   * Precisa escolher empresa/itens quando o pedido mistura empresas, já tem nota
   * parcial, há mais de uma emitente possível ou parte dos itens está incompleta.
   */
  const hasMixedFiscalReadiness =
    Object.keys(itemIssues).length > 0 &&
    (group.items as any[]).some((it: any) => !itemIssues[String(it.id)]);
  const needsScopeSelection =
    sourceCompanyIds.length > 1 ||
    partiallyInvoiced ||
    availableIssuerCompanies.length > 1 ||
    hasMixedFiscalReadiness;



  // --- Cenário fiscal ---
  const [scenarioId, setScenarioId] = useState<string>("");
  const { data: scenarios = [] } = useFiscalScenarios(companyId);
  const activeScenarios = useMemo(() => scenarios.filter((s: any) => s.ativo), [scenarios]);
  const { data: scenarioRules = [] } = useQuery({
    queryKey: ["fiscal-rules-emissao", scenarioId],
    enabled: !!scenarioId,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("fiscal_rules")
        .select("*")
        .eq("scenario_id", scenarioId)
        .eq("ativo", true);
      if (error) throw error;
      return (data || []) as unknown as FiscalRuleRecord[];
    },
    });
  const [scenarioMissing, setScenarioMissing] = useState<Record<string, string[]>>({});

  // --- Reemissão após cancelamento: localiza a última NF cancelada do pedido ---
  const canceledIntegrationIds = useMemo(() => {
    const raw = String(group.order_number || "");
    const saleNumber = raw.replace(/^PDV-/, "").trim();
    if (!saleNumber) return [] as string[];
    const scope = companyIntegrationScope(companyId);
    const ids: string[] = [];
    for (const prefix of ["PDV", "SITE", "FOOD"]) {
      for (const doc of ["", "-NFCE"]) {
        if (scope) ids.push(`${prefix}${doc}-${scope}-${saleNumber}`);
        ids.push(`${prefix}${doc}-${saleNumber}`);
      }
    }
    return ids;
  }, [group.order_number, companyId]);

  const { data: canceledInvoice = null } = useQuery({
    queryKey: ["fiscal-canceled-invoice", companyId, group.key],
    enabled: canceledIntegrationIds.length > 0,
    queryFn: async () => {
      const orFilter = canceledIntegrationIds
        .map((id) => `integration_id.eq.${id},integration_id.like.${id}-R%`)
        .join(",");
      const { data, error } = await supabase
        .from("fiscal_invoices")
        .select("id, integration_id, invoice_number, series, status, updated_at")
        .eq("company_id", companyId)
        .in("status", ["canceled", "cancelled"])
        .or(orFilter)
        .order("updated_at", { ascending: false })
        .limit(1);
      if (error) throw error;
      return (data?.[0] ?? null) as unknown as { id: string; invoice_number: number | null; series: string | null } | null;
    },
  });
  const [reuseCanceledNumber, setReuseCanceledNumber] = useState(true);
  useEffect(() => {
    setReuseCanceledNumber(true);
  }, [group.key, canceledInvoice?.id]);

  // Restaura o cenário salvo no pedido; sem cenário salvo, usa o último utilizado na empresa
  const lastScenarioGroupKeyRef = useRef<string | null>(null);
  useEffect(() => {
    const changedGroup = lastScenarioGroupKeyRef.current !== group.key;
    lastScenarioGroupKeyRef.current = group.key;
    if (!changedGroup && scenarioId) return;
    const saved = (group as any).fiscal_scenario_id;
    if (saved && (scenarios as any[]).some((s: any) => s.id === saved)) {
      setScenarioId(saved);
      return;
    }
    try {
      const last = localStorage.getItem(`fiscal:last-scenario:${companyId}`);
      if (last && (scenarios as any[]).some((s: any) => s.id === last)) setScenarioId(last);
    } catch {
      /* storage indisponível */
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [group.key, group.fiscal_scenario_id, scenarios]);

  // Persiste o cenário selecionado no pedido (uma vez escolhido, permanece)
  const persistScenario = (id: string) => {
    try {
      localStorage.setItem(`fiscal:last-scenario:${companyId}`, id);
    } catch {
      /* storage indisponível */
    }
    const handleError = (error: any) => {
      if (error) {
        toast.error(
          `Não foi possível salvar o cenário no pedido: ${error.message}`,
          { duration: 6000 }
        );
      }
    };
    if ((group as any).origem_pdv) {
      supabase
        .from("sales")
        .update({ fiscal_scenario_id: id })
        .eq("id", group.key)
        .then(({ error }: any) => handleError(error));
      queryClient.invalidateQueries({ queryKey: ["financeiro-pdv-sales", companyId] });
    } else {
      const ids = Array.from(
        new Set(group.items.map((i: any) => (i as any).source_order_id || i.id).filter(Boolean))
      );
      if (ids.length === 0) return;
      supabase
        .from("store_orders")
        .update({ fiscal_scenario_id: id })
        .in("id", ids)
        .then(({ error }: any) => handleError(error));
      supabase
        .from("food_orders")
        .update({ fiscal_scenario_id: id })
        .in("id", ids)
        .then(({ error }: any) => handleError(error));
      queryClient.invalidateQueries({ queryKey: ["financeiro-pedidos-site", companyId] });
    }
  };
  const [scenarioLevels, setScenarioLevels] = useState<Record<string, Partial<Record<string, RuleLevel>>>>({});



  // --- Save fiscal data of an item (this invoice only or product cadastre) ---
  const [dirtyFiscal, setDirtyFiscal] = useState<Record<string, boolean>>({});
  const [savingFiscal, setSavingFiscal] = useState<string | null>(null);

  const NUMERIC_FISCAL_FIELDS = [
    "aliquota_icms", "aliquota_pis", "aliquota_cofins", "reducao_bc_icms",
    "mva_icms_st", "reducao_bc_icms_st", "aliquota_icms_st",
    "percentual_fcp", "percentual_fcp_st", "peso_liquido", "peso_bruto",
  ];
  const TEXT_FISCAL_FIELDS = [
    "ncm", "cfop", "cest", "codigo_fiscal", "origem", "cst_icms", "cst_pis", "cst_cofins",
    "tipo_base_icms", "modalidade_bc_icms", "cst_icms_st", "modalidade_bc_icms_st",
    "pis_bc_modalidade", "cofins_bc_modalidade", "gtin", "codigo_beneficio_fiscal",
  ];

  const saveFiscalToProduct = async (item: any) => {
    if (!item?.product_id) {
      toast.error("Este item não está vinculado a um produto do estoque.");
      return;
    }
    const f = getFiscal(item);
    const payload: Record<string, any> = {};
    TEXT_FISCAL_FIELDS.forEach((k) => {
      const v = f[k];
      payload[k] = v === "" || v === undefined ? null : String(v);
    });
    NUMERIC_FISCAL_FIELDS.forEach((k) => {
      const v = f[k];
      const n = v === "" || v === null || v === undefined ? null : Number(v);
      payload[k] = n === null || Number.isNaN(n) ? null : n;
    });
    setSavingFiscal(item.id);
    const { error } = await supabase.from("products").update(payload as never).eq("id", item.product_id);
    setSavingFiscal(null);
    if (error) {
      toast.error(`Erro ao salvar no cadastro do produto: ${error.message}`);
      return;
    }
    setDirtyFiscal((d) => ({ ...d, [item.id]: false }));
    toast.success("Dados fiscais salvos no cadastro do produto.");
    queryClient.invalidateQueries({ queryKey: ["financeiro-pdv-products"] });
    queryClient.invalidateQueries({ queryKey: ["products"] });
  };

  const saveFiscalForInvoice = (item: any) => {
    // Ensure the current values are materialized in the override map
    setFiscalMap((m) => ({ ...m, [item.id]: { ...getFiscal(item) } }));
    setDirtyFiscal((d) => ({ ...d, [item.id]: false }));
    setEditingItemId(null);
    toast.success("Alterações salvas para esta emissão.");
  };

  // --- Extra invoice-level data ---
  const [nfeExtras, setNfeExtras] = useState({
    natureza_operacao: "",
    finalidade: "1",
    indicador_presenca: "9",
    consumidor_final: "1",
    modalidade_frete: "9",
    transportadora_nome: "",
    numero_pedido_compra: "",
    observacoes: "",
    informacoes_fisco: "",
  });
  /** Campos editados manualmente pelo usuário — não são sobrescritos automaticamente. */
  const [extrasDirty, setExtrasDirty] = useState<Record<string, boolean>>({});
  const updateExtras = (patch: Partial<typeof nfeExtras>) => {
    setExtrasDirty((d) => {
      const next = { ...d };
      Object.keys(patch).forEach((k) => { next[k] = true; });
      return next;
    });
    setNfeExtras((s) => ({ ...s, ...patch }));
  };

  // Número da cotação vinculada à venda (vai para "Nº do Pedido de Compra do Cliente")
  const { data: quoteNumber } = useQuery({
    queryKey: ["pedido-quote-number", group.quote_id],
    enabled: !!group.quote_id,
    queryFn: async () => {
      const { data } = await supabase
        .from("quotes")
        .select("quote_number")
        .eq("id", group.quote_id as string)
        .maybeSingle();
      return (data as any)?.quote_number ? String((data as any).quote_number) : null;
    },
  });

  useEffect(() => {
    if (extrasDirty.numero_pedido_compra) return;
    const valor = quoteNumber || (group.order_number ? String(group.order_number) : "");
    if (!valor) return;
    setNfeExtras((s) => (s.numero_pedido_compra === valor ? s : { ...s, numero_pedido_compra: valor }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [quoteNumber, group.order_number, extrasDirty.numero_pedido_compra]);

  // Pickup order removed from Financeiro - now handled in Gestão de Pedidos

  const cfg = getStatusConfig(group.status, environment);
  const Icon = cfg.icon;
  const baseCustomer = group.customer;
  const needsCustomerLookup = !baseCustomer?.endereco_rua && !baseCustomer?.endereco_cidade && !!(baseCustomer?.nome || baseCustomer?.cpf_cnpj);
  const { data: fetchedCustomer } = useQuery({
    queryKey: ["pdv-customer-fallback", companyId, baseCustomer?.cpf_cnpj || baseCustomer?.nome],
    queryFn: async () => {
      const doc = (baseCustomer?.cpf_cnpj || "").replace(/\D/g, "");
      if (doc) {
        const { data } = await supabase
          .from("pdv_customers")
          .select("*")
          .eq("company_id", companyId)
          .ilike("cpf_cnpj", `%${doc.slice(0, 8)}%`)
          .limit(1);
        if (data?.[0]) return data[0];
      }
      if (baseCustomer?.nome) {
        const { data } = await supabase
          .from("pdv_customers")
          .select("*")
          .eq("company_id", companyId)
          .ilike("nome", baseCustomer.nome)
          .limit(1);
        return data?.[0] ?? null;
      }
      return null;
    },
    enabled: !!companyId && needsCustomerLookup,
  });
  const customer = needsCustomerLookup && fetchedCustomer ? { ...fetchedCustomer, ...baseCustomer, ...(fetchedCustomer as any) } : baseCustomer;

  // Fallback: se o cliente PDV não tem IE/indicador, herda do tomador com o mesmo CPF/CNPJ
  const customerDoc = String(customer?.cpf_cnpj || "").replace(/\D/g, "");
  const missingIeData = !!customerDoc && !customer?.indicador_ie && !customer?.inscricao_estadual;
  const { data: tomadorIe } = useQuery({
    queryKey: ["pdv-customer-ie-fallback", companyId, customerDoc],
    enabled: !!companyId && missingIeData,
    queryFn: async () => {
      const { data } = await supabase
        .from("tomadores")
        .select("indicador_ie, inscricao_estadual")
        .eq("company_id", companyId)
        .eq("cpf_cnpj", customerDoc)
        .limit(1);
      return (data?.[0] as any) ?? null;
    },
  });
  // Condição automática do cadastro do cliente: padrão "9 - Não contribuinte"
  const indicadorIeCadastro = String(
    customer?.indicador_ie || tomadorIe?.indicador_ie || (customer?.inscricao_estadual || tomadorIe?.inscricao_estadual ? "1" : "9"),
  );
  // Exceção manual nesta nota: "auto" segue o cadastro do cliente
  const [contribuinteOverride, setContribuinteOverride] = useState<"auto" | "1" | "2" | "9">("auto");
  // Em homologação a SEFAZ usa um cadastro de teste e recusa IEs reais
  // (rejeição 209/233). Por isso o modo automático emite sem IE em sandbox.
  const homologacao = environment === "sandbox";
  const indicadorIeAutomatico = homologacao && indicadorIeCadastro === "1" ? "9" : indicadorIeCadastro;
  const indicadorIeEfetivo = contribuinteOverride === "auto" ? indicadorIeAutomatico : contribuinteOverride;
  // Correção pontual da IE apenas nesta nota (não altera o cadastro do cliente)
  const [ieOverride, setIeOverride] = useState("");
  const inscricaoEstadualCadastro = customer?.inscricao_estadual || tomadorIe?.inscricao_estadual || null;
  const inscricaoEstadualEfetiva =
    indicadorIeEfetivo === "1"
      ? (ieOverride.replace(/\D/g, "") || inscricaoEstadualCadastro)
      : null;

  // Fetch company info for sender details
  const { data: companyInfo } = useQuery({
    queryKey: ["company-info-financeiro", companyId],
    queryFn: async () => {
      const { data } = await supabase
        .from("companies")
        .select("razao_social, nome_fantasia, cnpj, email, telefone, endereco_rua, endereco_numero, endereco_bairro, endereco_cidade, endereco_uf, endereco_cep")
        .eq("id", companyId)
        .maybeSingle();
      return data;
    },
    enabled: !!companyId,
  });

  const ufEmitente = String((companyInfo as any)?.endereco_uf || "").toUpperCase() || null;
  const ufDestinoCliente = (customer?.endereco_uf || "").toUpperCase() || null;
  // Fallback: sem UF no cliente, assume a UF do emitente (operação interna).
  const ufDestino = ufDestinoCliente || ufEmitente;
  const ufAssumida = !ufDestinoCliente && !!ufEmitente;
  const consumidorFinalFlag = nfeExtras.consumidor_final === "1";
  const contribuinteFlag = indicadorIeEfetivo === "1";
  const colunaCenario = consumidorFinalFlag
    ? contribuinteFlag
      ? "consumidor_contribuinte"
      : "consumidor_nao_contribuinte"
    : "venda";
  const COLUNA_LABEL: Record<string, string> = {
    venda: "Venda / Revenda",
    consumidor_contribuinte: "Consumidor final contribuinte",
    consumidor_nao_contribuinte: "Consumidor final não contribuinte",
  };

  const applyScenario = (opts?: { silent?: boolean; force?: boolean }) => {
    if (!scenarioId || scenarioRules.length === 0) {
      if (!opts?.silent) toast.error("Nenhuma regra ativa encontrada neste cenário.");
      return;
    }
    const coluna = colunaCenario;

    // Natureza/finalidade da nota seguem o cenário selecionado (continuam editáveis).
    const cenario: any = activeScenarios.find((s: any) => s.id === scenarioId);
    if (cenario) {
      const patch: any = {};
      if (cenario.natureza_operacao) patch.natureza_operacao = cenario.natureza_operacao;
      if (cenario.finalidade) patch.finalidade = cenario.finalidade;
      if (Object.keys(patch).length) setNfeExtras((s) => ({ ...s, ...patch }));
    }

    const nextMap: Record<string, any> = { ...fiscalMap };
    const missing: Record<string, string[]> = {};
    const infos: string[] = [];
    // Observação do cenário: usa "Informações complementares" e, na falta dela,
    // a descrição cadastrada no cenário.
    const infoCenario = (String((cenario as any)?.info_complementar ?? "").trim()
      || String((cenario as any)?.descricao ?? "").trim());
    if (infoCenario) infos.push(infoCenario);
    const levels: Record<string, Partial<Record<string, RuleLevel>>> = {};
    group.items.forEach((item: any) => {
      const base = getFiscal(item);
      const result = applyScenarioToItem(scenarioRules, {
        productId: item.product_id || null,
        ncm: base.ncm || null,
        ufDestino,
        coluna: coluna as any,
        consumidorFinal: consumidorFinalFlag,
      });
      levels[item.id] = result.levels;
      result.infoComplementar.forEach((t) => { if (!infos.includes(t)) infos.push(t); });
      // preserva edições manuais quando a aplicação é automática
      if (!opts?.force && dirtyFiscal[item.id]) return;
      nextMap[item.id] = { ...base, ...result.fields };
      if (result.missing.length) {
        const details = (result.missingDetails || []).filter((d) => result.missing.includes(d.tax));
        const label = item.produto_nome || item.product_name || "Item";
        const ncm = String(base.ncm || "").replace(/\D/g, "");
        const msgs = details.length
          ? formatMissingDetails(label, ncm, details, {
              ufDestino,
              ufAssumida,
              docType: "NFE",
            })
          : [result.missing.join(", ").toUpperCase()];
        missing[item.id] = msgs;
      }
    });
    // Informações complementares das regras do cenário → Observações da NF-e
    if (infos.length && (opts?.force || !extrasDirty.observacoes)) {
      setNfeExtras((s) => ({ ...s, observacoes: infos.join(" ") }));
      if (opts?.force) setExtrasDirty((d) => ({ ...d, observacoes: false }));
    }

    setFiscalMap(nextMap);
    setScenarioMissing(missing);
    setScenarioLevels(levels);
    if (opts?.silent) return;
    const semRegra = Object.keys(missing).length;
    toast.success(
      semRegra
        ? `Cenário aplicado. ${semRegra} item(ns) sem regra para algum imposto — confira os campos.`
        : "Cenário fiscal aplicado aos itens.",
    );
  };

  // Aplicação automática ao escolher o cenário / mudar UF, contribuinte ou consumidor final
  useEffect(() => {
    if (!scenarioId || scenarioRules.length === 0) return;
    applyScenario({ silent: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scenarioId, scenarioRules, ufDestino, contribuinteFlag, consumidorFinalFlag]);

  // Cálculo dos impostos por item
  const itemTaxes = useMemo(() => {
    const map: Record<string, ItemTaxes> = {};
    group.items.forEach((item: any) => {
      map[item.id] = computeItemTaxes({
        valor: Number(item.preco_total || 0),
        fiscal: getFiscal(item),
      });
    });
    return map;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [group.items, fiscalMap, productsMap, fiscalDefaults]);

  const taxTotals = useMemo(() => sumTaxes(Object.values(itemTaxes)), [itemTaxes]);

  // Mark as NF emitida and advance logistics to "pendente" (payment confirmed + awaiting dispatch)
  const markNFMutation = useMutation({
    mutationFn: async ({ nfNum, obs, fileUrl }: { nfNum: string; obs: string; fileUrl?: string }) => {
      if ((group as any).origem_pdv) {
        // Venda do PDV: a nota anexada manualmente sobrepõe a rejeição anterior.
        const { error: saleError } = await supabase
          .from("sales")
          .update({
            spedy_invoice_status: "manual",
            spedy_invoice_number: nfNum,
            spedy_invoice_pdf_url: fileUrl || null,
          } as any)
          .eq("id", group.key);
        if (saleError) throw saleError;
      } else {
        const orderIds = group.items.map((i: any) => i.id);
        const { error } = await supabase
          .from("store_orders")
          .update({
            status: "nf_emitida",
            observacao: `NF: ${nfNum}${obs ? ` | ${obs}` : ""}`,
            nota_fiscal_url: fileUrl || null,
            nota_fiscal_numero: nfNum,
          } as any)
          .in("id", orderIds);
        if (error) throw error;
      }

      // Find linked deliveries to advance logistics
      // Strategy 1: Site orders (tipo_venda = 'site') matched by order_number in notes
      const orderNumber = group.order_number || "";
      const { data: linkedSalesSite } = await supabase
        .from("sales")
        .select("id")
        .eq("company_id", companyId)
        .eq("tipo_venda", "site")
        .ilike("notes", `%${orderNumber}%`);

      // Strategy 2: PDV orders - extract sale number from observacao "Venda PDV #NN"
      const pdvMatch = group.items[0]?.observacao?.match(/Venda PDV #(\d+)/);
      let linkedSalesPDV: { id: string }[] = [];
      if (pdvMatch) {
        const saleNum = parseInt(pdvMatch[1]);
        const { data } = await supabase
          .from("sales")
          .select("id")
          .eq("company_id", companyId)
          .eq("sale_number", saleNum);
        linkedSalesPDV = data || [];
      }

      const allLinkedSaleIds = [
        ...(linkedSalesSite || []).map((s: any) => s.id),
        ...linkedSalesPDV.map((s: any) => s.id),
      ];

      if (allLinkedSaleIds.length > 0) {
        const { data: deliveries } = await supabase
          .from("pdv_deliveries")
          .select("id, forma_entrega")
          .in("sale_id", allLinkedSaleIds)
          .in("status", ["venda", "pesquisa", "pagamento"]);

        if (deliveries && deliveries.length > 0) {
          const { data: { user } } = await supabase.auth.getUser();
          const now = new Date().toISOString();

          const hasPickupOrder = group.items.some((i: any) => i.retirada_ordem_criada);

          for (const delivery of deliveries) {
            const isRetirada = (delivery as any).forma_entrega === "retirada";
            // If pickup order already created, set to pendente (awaiting dispatch)
            const newStatus = isRetirada ? (hasPickupOrder ? "pendente" : "venda") : "pendente";

            await supabase
              .from("pdv_deliveries")
              .update({
                status: newStatus,
                pagamento_confirmado_por: user?.id || null,
                pagamento_confirmado_em: now,
              } as any)
              .eq("id", (delivery as any).id);

            await supabase
              .from("pdv_delivery_history" as any)
              .insert({
                delivery_id: (delivery as any).id,
                status: "pagamento_confirmado",
                observacao: `NF emitida: ${nfNum}`,
                created_by: user?.id || null,
              });

            if (!isRetirada || hasPickupOrder) {
              await supabase
                .from("pdv_delivery_history" as any)
                .insert({
                  delivery_id: (delivery as any).id,
                  status: "pendente",
                  observacao: isRetirada 
                    ? "Aguardando saída - NF emitida e ordem de retirada criada"
                    : "Aguardando saída - pagamento confirmado",
                  created_by: user?.id || null,
                });
            }
          }
        }
      }
      // Create revenue transaction in company_financial_transactions
      const orderDate = new Date(group.date);
      const transactionCompetencia = `${orderDate.getFullYear()}-${String(orderDate.getMonth() + 1).padStart(2, "0")}`;
      const lastDayOfMonth = new Date(orderDate.getFullYear(), orderDate.getMonth() + 1, 0);
      const dataVencimento = `${transactionCompetencia}-${String(lastDayOfMonth.getDate()).padStart(2, "0")}`;
      const isPdv = group.items[0]?.observacao?.includes("Venda PDV");
      const origem = isPdv ? "pdv" : "site";
      const transactionOrigin = "manual";

      // Check if revenue transaction already exists for this order
      const referenceId = group.key;
      const referenceType = `venda_nf_${origem}`;
      const { data: existingTx } = await supabase
        .from("company_financial_transactions")
        .select("id")
        .eq("company_id", companyId)
        .eq("reference_id", referenceId)
        .eq("reference_type", referenceType)
        .maybeSingle();

      if (!existingTx) {
        await supabase
          .from("company_financial_transactions")
          .insert({
            company_id: companyId,
            tipo: "receita",
            origem: transactionOrigin,
            descricao: `Venda ${isPdv ? "PDV" : "Site"} - NF ${nfNum}${group.customer?.nome ? ` - ${group.customer.nome}` : ""}`,
            valor: group.totalPrice,
            competencia: transactionCompetencia,
            data_vencimento: dataVencimento,
            status: "pago",
            data_pagamento: new Date().toISOString().split("T")[0],
            reference_id: referenceId,
            reference_type: referenceType,
          });
      }
    },
    onSuccess: (_, variables) => {
      toast.success("Nota fiscal registrada e receita lançada com sucesso!");
      // Registra quais itens esta nota anexada cobre (atendimento parcial).
      void (async () => {
        try {
          const scope: OrderInvoiceScope = invoiceScope ?? {
            issuerCompanyId: companyId,
            issuerCompanyName: "",
            items: pendingItems.map((it: any) => ({
              item_id: String(it.id),
              quantity: Number(it.quantidade || 0) - Number(invoicedByItem[it.id] || 0),
              amount: Number(it.preco_total ?? it.total ?? 0),
            })),
          };
          await saveManualAllocations({
            companyId,
            orderKind,
            orderKey,
            scope,
            invoiceNumber: (variables as any)?.nfNum || "",
            invoiceUrl: (variables as any)?.fileUrl || null,
          });
        } catch (err) {
          console.error("Falha ao registrar os itens da nota anexada:", err);
        } finally {
          setInvoiceScope(null);
          queryClient.invalidateQueries({ queryKey: ["order-invoice-allocations"] });
          queryClient.invalidateQueries({ queryKey: ["financeiro-order-invoice-allocations"] });
        }
      })();
      queryClient.invalidateQueries({ queryKey: ["financeiro-pedidos-site"] });
      queryClient.invalidateQueries({ queryKey: ["logistica-deliveries"] });
      queryClient.invalidateQueries({ queryKey: ["pdv-deliveries"] });
      queryClient.invalidateQueries({ queryKey: ["financial-transactions", companyId] });
      queryClient.invalidateQueries({ queryKey: ["client-financial-transactions"] });
      queryClient.invalidateQueries({ queryKey: ["financeiro-pdv-sales"] });
      queryClient.invalidateQueries({ queryKey: ["financeiro-pdv-invoice-status"] });
      setNfDialogOpen(false);
      onBack();

      // Dispatch NF emission email with NF number and file URL
      const emailItems = group.items.map((item: any) => ({
        nome: item.produto_nome || item.product_name || "Produto",
        quantidade: item.quantidade || 1,
        preco_unitario: item.preco_unitario || item.preco_total,
        preco_total: item.preco_total,
      }));
      supabase.functions.invoke("notify-order-confirmation", {
        body: {
          company_id: companyId,
          order_number: group.order_number || "N/A",
          customer_name: group.customer?.nome || "Cliente",
          customer_email: group.customer?.email || null,
          items: emailItems,
          forma_pagamento: group.forma_pagamento || "pix",
          total: group.totalPrice,
          forma_entrega: group.forma_entrega || "entrega",
          event_type: "emissao_nota_fiscal",
          nf_number: variables.nfNum,
          nf_file_url: variables.fileUrl || null,
        },
      }).catch((err) => console.error("NF emission email error:", err));
    },
    onError: (err: any) => {
      console.error("Erro ao registrar NF manualmente:", err);
      toast.error(`Erro ao registrar nota fiscal: ${err?.message || "falha desconhecida"}`);
    },
  });

  const handleRascunhoNF = async () => {
    try {
      const { default: jsPDF } = await import("jspdf");
      const autoTable = (await import("jspdf-autotable")).default;
      const doc = new jsPDF({ unit: "pt", format: "a4" });
      const pageW = doc.internal.pageSize.getWidth();
      const pageH = doc.internal.pageSize.getHeight();
      const brl = (v: any) => Number(v || 0).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

      // Header
      doc.setFontSize(14).setFont("helvetica", "bold");
      doc.text(serviceOnlyOrder ? "PRÉ-VISUALIZAÇÃO DE NFS-e" : "PRÉ-VISUALIZAÇÃO DE NOTA FISCAL", pageW / 2, 40, { align: "center" });
      doc.setFontSize(9).setFont("helvetica", "normal");
      doc.text(`${serviceOnlyOrder ? "Ordem de serviço" : "Pedido"}: ${group.order_number || group.key}`, 40, 60);
      doc.text(`Data: ${format(new Date(group.date), "dd/MM/yyyy HH:mm")}`, pageW - 40, 60, { align: "right" });

      // Emitente / Prestador
      doc.setFont("helvetica", "bold").text(serviceOnlyOrder ? "PRESTADOR" : "EMITENTE", 40, 85);
      doc.setFont("helvetica", "normal");
      const emitLines = [
        companyInfo?.razao_social || companyInfo?.nome_fantasia || "-",
        `CNPJ: ${companyInfo?.cnpj || "-"}`,
        [companyInfo?.endereco_rua, companyInfo?.endereco_numero, companyInfo?.endereco_bairro].filter(Boolean).join(", ") || "-",
        [companyInfo?.endereco_cidade, companyInfo?.endereco_uf, companyInfo?.endereco_cep].filter(Boolean).join(" - "),
      ];
      emitLines.forEach((l, i) => doc.text(l, 40, 100 + i * 12));

      // Destinatário / Tomador
      const cust = group.customer || {};
      doc.setFont("helvetica", "bold").text(serviceOnlyOrder ? "TOMADOR DO SERVIÇO" : "DESTINATÁRIO", 40, 165);
      doc.setFont("helvetica", "normal");
      doc.text(cust.nome || "-", 40, 180);
      doc.text(`CPF/CNPJ: ${cust.cpf_cnpj || "-"}`, 40, 192);
      doc.text(`IE: ${cust.inscricao_estadual || (String(cust.indicador_ie || "") === "2" ? "Isento" : "-")}`, 40, 204);

      // Items table
      const body = group.items.map((it: any) => {
        const f = getFiscal(it);
        const prod = productsMap[it.product_id] || {};
        if (serviceOnlyOrder) {
          const cat = it.service_catalog_id ? (serviceCatalogMap as any)[it.service_catalog_id] : null;
          return [
            cat?.code || "-",
            it.produto_nome || "",
            String(it.quantidade),
            brl(it.preco_unitario),
            brl(it.preco_total),
            cat ? `${cat.federal_service_code || "-"} / ${cat.nbs_code || "-"}` : "-",
            `${Number(cat?.iss_rate) || 0}%`,
          ];
        }
        return [
          prod.codigo_fiscal || f.codigo_fiscal || "-",
          it.produto_nome || "",
          String(it.quantidade),
          brl(it.preco_unitario),
          brl(it.preco_total),
          f.ncm || "-",
          f.cfop || "-",
          `${f.cst_icms || "-"} / ${f.aliquota_icms || 0}%`,
          `${f.cst_pis || "-"} / ${f.aliquota_pis || 0}%`,
          `${f.cst_cofins || "-"} / ${f.aliquota_cofins || 0}%`,
        ];
      });
      autoTable(doc, {
        startY: 215,
        head: [serviceOnlyOrder
          ? ["Cód.", "Serviço", "Qtd", "Unit.", "Total", "LC116/NBS", "ISS"]
          : ["Cód.", "Produto", "Qtd", "Unit.", "Total", "NCM", "CFOP", "ICMS", "PIS", "COFINS"]],
        body,
        styles: { fontSize: 8, cellPadding: 3 },
        headStyles: { fillColor: [40, 40, 40] },
        margin: { left: 40, right: 40 },
      });

      // Totais + pagamento
      const finalY = (doc as any).lastAutoTable?.finalY || 260;

      doc.setFontSize(9).setFont("helvetica", "normal");
      if (serviceOnlyOrder) {
        if (serviceTaxTotals.any) {
          doc.text(`ISS: ${brl(serviceTaxTotals.iss)}`, 40, finalY + 20);
          doc.text(`PIS: ${brl(serviceTaxTotals.pis)} · COFINS: ${brl(serviceTaxTotals.cofins)}`, 40, finalY + 34);
          doc.text(`CSLL: ${brl(serviceTaxTotals.csll)} · IR: ${brl(serviceTaxTotals.ir)} · INSS: ${brl(serviceTaxTotals.inss)}`, 40, finalY + 48);
        } else {
          doc.text("Tributos calculados na emissão da NFS-e", 40, finalY + 20);
        }
        doc.text(`Forma de pagamento: ${group.forma_pagamento || "-"}${group.parcelas ? ` (${group.parcelas}x)` : ""}`, 40, finalY + 62);
      } else {
        const totalIcms = group.items.reduce((s: number, it: any) => {
          const f = getFiscal(it); return s + toFiniteNumber(it.preco_total) * (Number(f.aliquota_icms) || 0) / 100;
        }, 0);
        const totalPis = group.items.reduce((s: number, it: any) => {
          const f = getFiscal(it); return s + toFiniteNumber(it.preco_total) * (Number(f.aliquota_pis) || 0) / 100;
        }, 0);
        const totalCofins = group.items.reduce((s: number, it: any) => {
          const f = getFiscal(it); return s + toFiniteNumber(it.preco_total) * (Number(f.aliquota_cofins) || 0) / 100;
        }, 0);
        doc.text(`ICMS previsto: ${brl(totalIcms)}`, 40, finalY + 20);
        doc.text(`PIS previsto: ${brl(totalPis)}`, 40, finalY + 34);
        doc.text(`COFINS previsto: ${brl(totalCofins)}`, 40, finalY + 48);
        doc.text(`Forma de pagamento: ${group.forma_pagamento || "-"}${group.parcelas ? ` (${group.parcelas}x)` : ""}`, 40, finalY + 62);
      }
      doc.setFont("helvetica", "bold").setFontSize(12);
      doc.text(`TOTAL: ${brl(group.totalPrice)}`, pageW - 40, finalY + 40, { align: "right" });

      // Watermark on all pages
      const pageCount = (doc as any).internal.getNumberOfPages();
      for (let i = 1; i <= pageCount; i++) {
        doc.setPage(i);
        doc.saveGraphicsState?.();
        (doc as any).setGState?.(new (doc as any).GState({ opacity: 0.15 }));
        doc.setTextColor(200, 0, 0).setFont("helvetica", "bold").setFontSize(60);
        doc.text("RASCUNHO - SEM VALOR FISCAL", pageW / 2, pageH / 2, { align: "center", angle: 30 });
        (doc as any).setGState?.(new (doc as any).GState({ opacity: 1 }));
        doc.restoreGraphicsState?.();
        doc.setTextColor(0, 0, 0);
      }

      doc.save(`rascunho-nf-${group.order_number || group.key}.pdf`);
    } catch (e) {
      console.error(e);
      toast.error("Erro ao gerar rascunho.");
    }
  };

  /** Itens que realmente vão para esta nota (escopo escolhido ou itens ainda não faturados). */
  const itemsForEmission = useMemo(() => {
    if (invoiceScope) {
      return (group.items as any[]).filter((it: any) =>
        invoiceScope.items.some((s) => s.item_id === String(it.id)),
      );
    }
    return pendingItems.length > 0 ? pendingItems : (group.items as any[]);
  }, [group.items, invoiceScope, pendingItems]);

  const validateBeforeEmission = (docType: "NFE" | "NFCE" = "NFE"): string[] =>
    validateEmission({
      customer: customer || group.customer,
      // Mostra a empresa de origem no aviso, para identificar itens de outra empresa.
      items: itemsForEmission.map((it: any) => {
        const origin = itemOriginId(it);
        const originName = (sourceCompanyNames as any)[origin];
        return originName && origin !== companyId
          ? { ...it, produto_nome: `${it.produto_nome || "Item"} (${originName})` }
          : it;
      }),
      docType,

      getFiscal,
      productsMap,
    });


  const handleEmitirNF = async () => {
    // A nota manual já foi emitida em outro sistema. Não aplicar as validações
    // fiscais exigidas exclusivamente para emissão integrada pela Spedy.
    if (!nfNumber.trim()) {
      toast.error("Informe o número da nota fiscal.");
      return;
    }
    if (!nfFile) {
      toast.error("Anexe o arquivo da nota fiscal.");
      return;
    }

    let fileUrl: string | undefined;
    if (nfFile) {
      setUploading(true);
      try {
        const ext = nfFile.name.split(".").pop();
        const safeName = String(group.order_number || group.key).replace(/[^a-zA-Z0-9._-]/g, "-");
        // O primeiro nível da pasta DEVE ser o company_id (exigido pelas policies do bucket).
        const path = `${companyId}/nf/${safeName}_${Date.now()}.${ext}`;
        const { error: uploadError } = await supabase.storage
          .from("company-documents")
          .upload(path, nfFile, { upsert: true, contentType: nfFile.type || undefined });
        if (uploadError) throw uploadError;
        const { data: urlData, error: urlError } = await supabase.storage.from("company-documents").createSignedUrl(path, 60 * 60 * 24 * 365);
        if (urlError) throw urlError;
        fileUrl = urlData?.signedUrl ?? "";
      } catch (err: any) {
        console.error("Erro no upload da NF:", err);
        toast.error(`Erro ao fazer upload do arquivo: ${err?.message || "falha desconhecida"}`);
        setUploading(false);
        return;
      }
      setUploading(false);
    }

    markNFMutation.mutate({ nfNum: nfNumber, obs: nfObservacao, fileUrl });
  };

  const [emittingSpedy, setEmittingSpedy] = useState(false);
  const [docTypeDialogOpen, setDocTypeDialogOpen] = useState(false);
  const [selectedDocType, setSelectedDocType] = useState<"NFE" | "NFCE" | "NFSE" | null>(null);
  const [serviceInvoiceOpen, setServiceInvoiceOpen] = useState(false);
  const isPdvSale = !!(group.order_number && group.order_number.startsWith("PDV-"));
  const isRejectedOrder = group.status === "nf_rejeitada";
  const hasIssuedInvoice = !isRejectedOrder && !partiallyInvoiced && (Boolean(group.nota_fiscal_url || group.nota_fiscal_numero) || ["nf_emitida", "nf_emitida_manual"].includes(group.status));
  // Com faturamento parcial o pedido continua emitindo até todos os itens terem nota.
  const canEditAndIssue =
    (["confirmado", "nf_rejeitada"].includes(group.status) && !hasIssuedInvoice) || partiallyInvoiced;
  /** Pedido de serviço: tratativa por NFS-e (sem cenário fiscal de mercadoria) */
  const isServiceOrder =
    Boolean((group as any).is_service_sale) || group.items.some((it: any) => it.service_catalog_id);
  const hasProductItems = group.items.some((it: any) => !it.service_catalog_id && it.product_id);
  const serviceOnlyOrder = isServiceOrder && !hasProductItems;
  /** Dados fiscais do catálogo de serviços dos itens (NFS-e) */
  const serviceCatalogIds = useMemo(
    () => Array.from(new Set(group.items.map((it: any) => it.service_catalog_id).filter(Boolean))) as string[],
    [group.items],
  );
  const { data: serviceCatalogMap = {} as Record<string, any> } = useQuery({
    queryKey: ["service-catalog-by-ids", serviceCatalogIds.sort().join(",")],
    enabled: serviceCatalogIds.length > 0,
    queryFn: async () => {
      const { data } = await supabase
        .from("service_catalog")
        .select("id, name, code, national_taxation_code, federal_service_code, nbs_code, city_service_code, iss_rate, pis_rate, cofins_rate, csll_rate, ir_rate, inss_rate")
        .in("id", serviceCatalogIds);
      return Object.fromEntries((data || []).map((s: any) => [s.id, s]));
    },
  });
  /** Tributos estimados do serviço (soma dos itens com catálogo vinculado) */
  const serviceTaxTotals = useMemo(() => {
    const acc = { iss: 0, pis: 0, cofins: 0, csll: 0, ir: 0, inss: 0, any: false };
    for (const it of group.items as any[]) {
      const cat = it.service_catalog_id ? (serviceCatalogMap as any)[it.service_catalog_id] : null;
      if (!cat) continue;
      const base = toFiniteNumber(it.preco_total);
      acc.iss += base * (Number(cat.iss_rate) || 0) / 100;
      acc.pis += base * (Number(cat.pis_rate) || 0) / 100;
      acc.cofins += base * (Number(cat.cofins_rate) || 0) / 100;
      acc.csll += base * (Number(cat.csll_rate) || 0) / 100;
      acc.ir += base * (Number(cat.ir_rate) || 0) / 100;
      acc.inss += base * (Number(cat.inss_rate) || 0) / 100;
      acc.any = true;
    }
    return acc;
  }, [group.items, serviceCatalogMap]);
  /** Prefill da NFS-e a partir do pedido */
  const serviceInvoicePrefill = useMemo(() => {
    const serviceItems = group.items.filter((it: any) => !hasProductItems || it.service_catalog_id);
    const descricao = serviceItems.map((it: any) => it.produto_nome).filter(Boolean).join(", ");
    const valor = serviceItems.reduce((acc: number, it: any) => acc + toFiniteNumber(it.preco_total), 0) || group.totalPrice;
    const c = group.customer || {};
    return {
      description: descricao || `Serviços — Pedido ${group.order_number || ""}`.trim(),
      amount: valor,
      origin_type: "sale" as const,
      origin_id: group.key,
      customer_id: group.customer_id || null,
      additional_information: `Pedido ${group.order_number || group.key}`,
      service_catalog_id: serviceItems.find((it: any) => it.service_catalog_id)?.service_catalog_id || null,
      receiver: {
        name: c.nome || "",
        document: (c.cpf_cnpj || "").replace(/\D/g, ""),
        email: c.email || "",
        phone: c.telefone || "",
        state_tax_number: c.inscricao_estadual || "",
        street: c.endereco_rua || "",
        number: c.endereco_numero || "",
        district: c.endereco_bairro || "",
        postal_code: (c.endereco_cep || "").replace(/\D/g, ""),
        city_name: c.endereco_cidade || "",
        state: c.endereco_uf || "",
      },
    };
  }, [group, hasProductItems]);

  /**
   * Resolve o cenário fiscal no momento da emissão (não depende do que ficou
   * na tela) e devolve, por item, os campos fiscais e os impostos calculados.
   */
  const buildEmissionPayloadItems = (docType: "NFE" | "NFCE" = "NFE") =>
    buildEmissionItems({
      items: itemsForEmission,

      rules: scenarioRules,
      scenario: activeScenarios.find((s: any) => s.id === scenarioId),
      ufDestino,
      ufEmitente,
      ufAssumida,
      docType,
      coluna: colunaCenario as any,
      consumidorFinal: consumidorFinalFlag,
      getFiscal,
      dirtyFiscal,
    });

  const handleEmitirSpedy = async (docType: "NFE" | "NFCE") => {

    const errors = validateBeforeEmission(docType);
    if (errors.length > 0) {
      toast.error(`Não é possível emitir a nota:\n• ${errors.slice(0, 5).join("\n• ")}${errors.length > 5 ? `\n(+${errors.length - 5} pendências)` : ""}`, { duration: 8000 });
      return;
    }
    if (!scenarioId || scenarioRules.length === 0) {
      toast.error("Selecione um cenário fiscal com regras ativas antes de emitir a nota.", { duration: 8000 });
      return;
    }
    // Emissão suportada para PDV, vendas do site (store_orders) e Food (food_orders)

    const { items: emissionItems, pendencias, infos, cenario } = buildEmissionPayloadItems(docType);
    if (pendencias.length > 0) {
      toast.error(`Cenário fiscal incompleto:\n• ${pendencias.slice(0, 5).join("\n• ")}${pendencias.length > 5 ? `\n(+${pendencias.length - 5} pendências)` : ""}`, { duration: 10000 });
      return;
    }

    const observacoes = extrasDirty.observacoes
      ? nfeExtras.observacoes
      : (infos.join(" ") || nfeExtras.observacoes);
    const naturezaOperacao = extrasDirty.natureza_operacao
      ? nfeExtras.natureza_operacao
      : (cenario?.natureza_operacao || nfeExtras.natureza_operacao);
    const finalidade = extrasDirty.finalidade
      ? nfeExtras.finalidade
      : (cenario?.finalidade || nfeExtras.finalidade);

    setEmittingSpedy(true);
    try {
      const { data, error } = await supabase.functions.invoke("emit-spedy-product-invoice", {
        body: {
          sale_id: group.key,
          fiscal_document_type: docType,
          overrides: {
            natureza_operacao: naturezaOperacao || undefined,
            finalidade,
            indicador_presenca: nfeExtras.indicador_presenca,
            consumidor_final: nfeExtras.consumidor_final,
            indicador_ie: indicadorIeEfetivo,
            inscricao_estadual: inscricaoEstadualEfetiva || undefined,
            modalidade_frete: nfeExtras.modalidade_frete,
            transportadora_nome: nfeExtras.transportadora_nome || undefined,
            numero_pedido_compra: nfeExtras.numero_pedido_compra || undefined,
            observacoes: observacoes || undefined,
            additionalInformation: observacoes || undefined,
            informacoes_fisco: nfeExtras.informacoes_fisco || undefined,
            fiscoInformation: nfeExtras.informacoes_fisco || undefined,
            reuse_canceled_number: canceledInvoice ? reuseCanceledNumber : false,
            items: emissionItems,
            // Faturamento parcial: itens/quantidades desta nota e empresa emitente
            item_scope: invoiceScope
              ? invoiceScope.items.map((s) => ({ item_id: s.item_id, quantity: s.quantity }))
              : undefined,
            issuer_company_id: invoiceScope?.issuerCompanyId || undefined,
          },

        },
      });
      if (error) {
        const info = await resolveSpedyInvokeError(error, "Falha ao emitir NF-e na Spedy.");
        console.error("[Spedy] emit-spedy-product-invoice erro:", info.details ?? error);
        throw new Error(info.message);
      }
      if (data?.ok === false) {
        const info = resolveSpedyDataError(data, "Falha ao emitir NF-e na Spedy.");
        console.error("[Spedy] emissão recusada:", data);
        const hint = (data as any)?.rejection_hint as string | undefined;
        toast.error(hint ? `${info.message}\n\n${hint}` : info.message, { duration: 15000 });
      } else {
        toast.success(
          environment === "sandbox"
            ? "NF-e emitida em Sandbox (teste) com sucesso!"
            : "NF-e emitida com sucesso!",
        );
        queryClient.invalidateQueries({ queryKey: ["financeiro-pdv-sales"] });
        queryClient.invalidateQueries({ queryKey: ["financeiro-pdv-invoice-status"] });
        queryClient.invalidateQueries({ queryKey: ["fiscal-invoices"] });
        queryClient.invalidateQueries({ queryKey: ["fiscal-canceled-invoice"] });
        queryClient.invalidateQueries({ queryKey: ["order-invoice-allocations"] });
        setInvoiceScope(null);
      }
    } catch (err: any) {
      toast.error(err?.message || "Erro ao chamar a Spedy.");
    } finally {
      setEmittingSpedy(false);
    }
  };


  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center gap-2 sm:gap-3">
        <Button variant="ghost" size="icon" onClick={onBack}>
          <ArrowLeft className="h-5 w-5" />
        </Button>
        <div className="flex-1 min-w-0 basis-[calc(100%-3rem)] sm:basis-auto">
          <h2 className={cn("text-base sm:text-lg font-bold break-words", theme.textPrimary)}>
            Pedido #{group.order_number || "—"} · {format(new Date(group.date), "dd/MM/yyyy", { locale: ptBR })}
          </h2>
          <p className={cn("text-xs flex items-center gap-2 flex-wrap", theme.textSecondary)}>
            <span>{group.items.length} {serviceOnlyOrder ? "serviço(s)" : "produto(s)"} · {format(new Date(group.date), "HH:mm")}</span>
            {isServiceOrder && (
              <Badge variant="outline" className="text-[10px] font-semibold bg-violet-500/15 text-violet-600 dark:text-violet-300 border-violet-500/30">
                Prestação de Serviço
              </Badge>
            )}
            {quoteNumber && (
              <Badge variant="outline" className="text-[10px] font-semibold bg-blue-500/15 text-blue-600 dark:text-blue-300 border-blue-500/30">
                Cotação {quoteNumber}
              </Badge>
            )}
          </p>

        </div>
        <Badge variant="outline" className={cn("gap-1 text-xs font-semibold border", cfg.color)}>
          <Icon className="h-3.5 w-3.5" />
          {partiallyInvoiced ? "Emitida" : cfg.label}
        </Badge>
        {partiallyInvoiced && (
          <Badge variant="outline" className="text-xs font-semibold bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/40">
            Parcial
          </Badge>
        )}
        {group.status === "nf_emitida" && group.fiscal_invoice_id && (
          <Button
            size="sm"
            className="rounded-none bg-red-600 hover:bg-red-700 text-white gap-2"
            onClick={() => setCancelInvoiceId(group.fiscal_invoice_id!)}
            title="Cancelar nota fiscal na SEFAZ"
          >
            <XCircle className="h-4 w-4" />
            Cancelar NF
          </Button>
        )}
        {canEditAndIssue && (
          <>
            <Button
              size="sm"
              variant="outline"
              className="gap-2"
              onClick={() => handleRascunhoNF()}
            >
              <FileText className="h-4 w-4" />
              Visualizar Rascunho
            </Button>
            <Button
              size="sm"
              variant="outline"
              className="gap-2"
              onClick={() => {
                setScopeNext("manual");
                setScopeDialogOpen(true);
              }}
              title="Registrar NF manualmente (sem emitir pela Spedy)"
            >
              <Upload className="h-4 w-4" />
              Registrar Manualmente
            </Button>
            <span
              className={cn(
                "self-center px-2 py-1 text-[10px] uppercase tracking-wider border",
                environment === "sandbox"
                  ? "border-amber-500 text-amber-600"
                  : "border-emerald-500 text-emerald-600",
              )}
              title={environment === "sandbox"
                ? "As notas são enviadas ao ambiente de teste da SEFAZ e não têm validade fiscal."
                : "As notas são enviadas ao ambiente de produção da SEFAZ."}
            >
              {environment === "sandbox" ? "Homologação" : "Produção"}
            </span>
            <Button
              size="sm"
              className={cn(
                "gap-2 text-white",
                environment === "sandbox"
                  ? "bg-amber-600 hover:bg-amber-700"
                  : "bg-emerald-600 hover:bg-emerald-700",
              )}
              onClick={() => {
                if (serviceOnlyOrder) {
                  setServiceInvoiceOpen(true);
                  return;
                }
                if (needsScopeSelection) {
                  setScopeNext("spedy");
                  setScopeDialogOpen(true);
                  return;
                }
                setInvoiceScope(null);
                setSelectedDocType(null);
                setDocTypeDialogOpen(true);
              }}
              disabled={emittingSpedy}
              title={serviceOnlyOrder
                ? "Emitir NFS-e via Spedy (Ambiente Nacional)"
                : environment === "sandbox" ? "Emitir NF via Spedy (Sandbox)" : "Emitir NF via Spedy (Produção)"}
            >
              <FileText className="h-4 w-4" />
              {emittingSpedy
                ? "Emitindo..."
                : group.status === "nf_rejeitada"
                  ? serviceOnlyOrder ? "Reenviar NFS-e Corrigida" : "Reenviar NF Corrigida"
                  : serviceOnlyOrder ? "Emitir NFS-e" : "Emitir Nota Fiscal"}
            </Button>

          </>
        )}

        {hasIssuedInvoice && (
          <>
            {group.nota_fiscal_url && (
              <Button
                size="sm"
                variant="outline"
                className="gap-2"
                onClick={() => setDanfePreview({ url: group.nota_fiscal_url!, title: `NF-e ${group.nota_fiscal_numero ?? "s/nº"}`, subtitle: group.customer?.nome })}
              >
                <FileText className="h-4 w-4" />
                Ver DANFE
              </Button>
            )}
            <Button
              size="sm"
              variant="outline"
              className="gap-2"
              onClick={() => {
                setNfNumber("");
                setNfObservacao("");
                setNfFile(null);
                setNfDialogOpen(true);
              }}
            >
              <FileText className="h-4 w-4" />
              Retificar NF
            </Button>
          </>
        )}
      </div>

      {group.status === "nf_rejeitada" && (
        <div className="border border-destructive/30 bg-destructive/10 text-destructive px-4 py-3 text-sm">
          <div className="font-semibold">Nota rejeitada — corrija os dados fiscais do pedido e reenvie.</div>
          {group.nf_rejection_reason && <div className="mt-1 whitespace-pre-wrap">{group.nf_rejection_reason}</div>}
        </div>
      )}

      {allocations.length > 0 && (
        <div className={cn("border p-4 space-y-3", partiallyInvoiced ? "border-amber-500/40 bg-amber-500/10" : "border-emerald-500/40 bg-emerald-500/10")}>
          <div className="flex items-center justify-between flex-wrap gap-2">
            <span className="font-semibold text-sm">
              {partiallyInvoiced ? "Pedido faturado parcialmente" : "Pedido totalmente faturado"}
            </span>
            <span className="text-xs text-muted-foreground">
              {pendingItems.length > 0
                ? `${pendingItems.length} item(ns) ainda sem nota`
                : "Todos os itens têm nota"}
            </span>
          </div>
          <div className="space-y-1 text-xs">
            {(group.items as any[]).map((it: any) => {
              const qtd = Number(it.quantidade || 0);
              const fat = Number(invoicedByItem[it.id] || 0);
              return (
                <div key={it.id} className="flex flex-wrap items-center justify-between gap-x-3 gap-y-0.5">
                  <span className="truncate min-w-0">{it.produto_nome || "Item"}</span>
                  <span className="tabular-nums whitespace-nowrap text-right">
                    {fat} de {qtd} faturado(s)
                    {it.source_company_name ? ` · ${it.source_company_name}` : ""}
                  </span>
                </div>
              );
            })}
          </div>
          <div className="space-y-1 text-xs">
            {Array.from(
              new Map(
                (allocations as any[]).map((a: any) => [
                  `${a.invoice_number}|${a.issuer_company_id}`,
                  a,
                ]),
              ).values(),
            ).map((a: any) => (
              <div key={a.id} className="flex flex-wrap items-center gap-2">
                <FileText className="h-3 w-3 shrink-0" />
                <span className="min-w-0 break-words">
                  NF {a.invoice_number || "s/nº"} · {a.issuer_company_name || "empresa"} ·{" "}
                  {a.invoice_status || "—"}
                </span>
                {a.invoice_url && (
                  <a className="underline" href={a.invoice_url} target="_blank" rel="noreferrer">
                    abrir
                  </a>
                )}
              </div>
            ))}
          </div>
        </div>
      )}



      {/* Invoice-style Sender + Customer addresses */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6 border-b pb-5">
        {/* Sender */}
        <div className="space-y-1">
          <p className={cn("text-xs font-semibold uppercase tracking-wider mb-2", theme.textSecondary)}>{serviceOnlyOrder ? "Prestador" : "Remetente"}</p>
          <p className={cn("font-bold", theme.textPrimary)}>{companyInfo?.razao_social || companyInfo?.nome_fantasia || "—"}</p>
          {companyInfo?.endereco_rua && (
            <p className={cn("text-sm", theme.textPrimary)}>
              {[companyInfo.endereco_rua, companyInfo.endereco_numero, companyInfo.endereco_bairro].filter(Boolean).join(", ")}
            </p>
          )}
          {(companyInfo?.endereco_cidade || companyInfo?.endereco_uf) && (
            <p className={cn("text-sm", theme.textPrimary)}>
              {[companyInfo.endereco_cidade, companyInfo.endereco_uf].filter(Boolean).join(", ")}
              {companyInfo?.endereco_cep && ` · CEP: ${companyInfo.endereco_cep}`}
            </p>
          )}
          {companyInfo?.cnpj && <p className={cn("text-sm", theme.textPrimary)}>CNPJ: {companyInfo.cnpj}</p>}
          {companyInfo?.email && <p className={cn("text-sm", theme.textPrimary)}>Email: {companyInfo.email}</p>}
          {companyInfo?.telefone && <p className={cn("text-sm", theme.textPrimary)}>Tel: {companyInfo.telefone}</p>}
        </div>

        {/* Customer / Shipping */}
        <div className="space-y-1">
          <p className={cn("text-xs font-semibold uppercase tracking-wider mb-2", theme.textSecondary)}>{serviceOnlyOrder ? "Tomador do Serviço" : "Endereço de Entrega"}</p>
          <p className={cn("font-bold", theme.textPrimary)}>{customer?.nome || "—"}</p>
          {customer?.endereco_rua && (
            <p className={cn("text-sm", theme.textPrimary)}>
              {[customer.endereco_rua, customer.endereco_numero, customer.endereco_bairro].filter(Boolean).join(", ")}
            </p>
          )}
          {(customer?.endereco_cidade || customer?.endereco_uf) && (
            <p className={cn("text-sm", theme.textPrimary)}>
              {[customer.endereco_cidade, customer.endereco_uf].filter(Boolean).join(", ")}
              {customer?.endereco_cep && ` · CEP: ${customer.endereco_cep}`}
            </p>
          )}
          {customer?.cpf_cnpj && <p className={cn("text-sm", theme.textPrimary)}>Doc: {customer.cpf_cnpj}</p>}
          <p className={cn("text-sm", theme.textPrimary)}>
            IE: {inscricaoEstadualEfetiva || (indicadorIeEfetivo === "2" ? "Isento" : "—")}
            {inscricaoEstadualCadastro && !inscricaoEstadualEfetiva && (
              <span className="ml-2 text-xs text-amber-600">
                (cadastro: {inscricaoEstadualCadastro} — não enviada nesta nota)
              </span>
            )}
          </p>
          {customer?.email && <p className={cn("text-sm", theme.textPrimary)}>Email: {customer.email}</p>}
          {customer?.telefone && <p className={cn("text-sm", theme.textPrimary)}>Tel: {customer.telefone}</p>}
        </div>
      </div>

      {/* Cenário fiscal (não se aplica a pedidos exclusivamente de serviço) */}
      <div className={cn("border-t px-3 sm:px-6 py-4 flex flex-col md:flex-row md:items-end gap-3", serviceOnlyOrder && "hidden")}>
        <div className="flex-1 min-w-0">
          <Label className="text-[10px] uppercase tracking-wider">Cenário Fiscal</Label>
          <Select
            value={scenarioId}
            onValueChange={(v) => {
              setScenarioId(v);
              persistScenario(v);
            }}
          >
            <SelectTrigger className="h-10 rounded-none w-full justify-between text-left [&>span]:block [&>span]:w-full [&>span]:truncate [&>span]:text-left">
              <SelectValue placeholder={activeScenarios.length ? "Selecione um cenário" : "Nenhum cenário ativo"} />
            </SelectTrigger>
            <SelectContent className="rounded-none w-[min(560px,90vw)] max-h-72">
              {activeScenarios.length === 0 && (
                <div className="px-3 py-4 text-xs text-muted-foreground">
                  Nenhum cenário fiscal ativo. Cadastre em Empresa › Configuração de Impostos.
                </div>
              )}
              {activeScenarios.map((s: any) => (
                <SelectItem key={s.id} value={s.id} className="rounded-none py-2">
                  <div className="flex flex-col items-start gap-0.5 text-left">
                    <span className="font-medium leading-tight">{s.nome}</span>
                    <span className="text-[11px] text-muted-foreground leading-tight">
                      {[s.natureza_operacao, (s.tipos_atividade || []).join(", ")].filter(Boolean).join(" · ") ||
                        "Sem natureza definida"}
                    </span>
                  </div>
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <p className={cn("text-[10px] mt-1", theme.textSecondary)}>
            {ufDestino ? (
              <span className={cn("font-medium", theme.textPrimary)}>
                Destino {ufDestino}
                {ufAssumida ? " (UF do emitente)" : ""} · {COLUNA_LABEL[colunaCenario]} ·{" "}
              </span>
            ) : (
              <span className="text-amber-500 font-medium">Cliente sem UF cadastrada — regras por UF não serão aplicadas · </span>
            )}
            Aplica automaticamente CFOP, ICMS, ICMS-ST, PIS, COFINS e FCP dos itens conforme as regras do cenário
            (Produto+UF › NCM+UF › Produto › NCM › Regra geral). Campos sem regra mantêm o valor atual e continuam editáveis.
          </p>
        </div>
        <Button
          variant="outline"
          className="h-9 rounded-none w-full md:w-auto"
          disabled={!scenarioId}
          onClick={() => applyScenario({ force: true })}
        >
          {Object.keys(scenarioMissing).length > 0 ? "Reaplicar cenário" : "Aplicar cenário"}
        </Button>
      </div>

      {/* Numeração da reemissão (quando há NF cancelada neste pedido) */}
      {canceledInvoice && (
        <div className="border-t px-3 sm:px-6 py-4 space-y-2">
          <Label className="text-[10px] uppercase tracking-wider">Numeração da reemissão</Label>
          <div className="grid gap-2 md:grid-cols-2">
            <button
              type="button"
              onClick={() => setReuseCanceledNumber(true)}
              className={cn(
                "text-left border px-3 py-2.5 rounded-none transition-colors",
                reuseCanceledNumber ? "border-emerald-600 bg-emerald-50 dark:bg-emerald-950/30" : "border-border",
              )}
            >
              <span className={cn("block text-sm font-semibold", theme.textPrimary)}>
                Reutilizar número cancelado
              </span>
              <span className={cn("block text-xs", theme.textSecondary)}>
                Nº {canceledInvoice.invoice_number} · Série {canceledInvoice.series || "1"} — a numeração cancelada fica livre na SEFAZ
              </span>
            </button>
            <button
              type="button"
              onClick={() => setReuseCanceledNumber(false)}
              className={cn(
                "text-left border px-3 py-2.5 rounded-none transition-colors",
                !reuseCanceledNumber ? "border-emerald-600 bg-emerald-50 dark:bg-emerald-950/30" : "border-border",
              )}
            >
              <span className={cn("block text-sm font-semibold", theme.textPrimary)}>
                Usar próximo número da sequência
              </span>
              <span className={cn("block text-xs", theme.textSecondary)}>
                Emite com um número novo; o número cancelado ficará sem uso
              </span>
            </button>
          </div>
        </div>
      )}

      {/* Product table */}

      <div className="border-t overflow-x-auto">
        <table className="w-full min-w-[680px] text-sm">
          <thead>
            <tr className="border-b">
              <th className={cn("text-left px-4 py-3 font-semibold w-12", theme.textPrimary)}>Nº</th>
              <th className={cn("text-left px-4 py-3 font-semibold", theme.textPrimary)}>{serviceOnlyOrder ? "Serviço" : "Produto"}</th>
              {!serviceOnlyOrder && (
                <>
                  <th className={cn("text-left px-2 py-3 font-semibold w-24", theme.textPrimary)}>NCM</th>
                  <th className={cn("text-left px-2 py-3 font-semibold w-20", theme.textPrimary)}>CFOP</th>
                </>
              )}
              <th className={cn("text-right px-4 py-3 font-semibold w-24", theme.textPrimary)}>Preço Unit.</th>
              <th className={cn("text-center px-4 py-3 font-semibold w-16", theme.textPrimary)}>Qtd</th>
              <th className={cn("text-right px-4 py-3 font-semibold w-24", theme.textPrimary)}>Total</th>
              {!serviceOnlyOrder && (
                <>
                  <th className={cn("text-right px-3 py-3 font-semibold w-36", theme.textPrimary)}>Impostos</th>
                  <th className={cn("text-center px-2 py-3 font-semibold w-24", theme.textPrimary)}>Fiscal</th>
                </>
              )}
            </tr>
          </thead>
          <tbody>
            {group.items.map((item: any, idx: number) => {
              const prod = productsMap[item.product_id];
              const thumb = prod?.thumbnail;
              const fiscal = getFiscal(item);
              return (
                <tr key={item.id} className="border-b last:border-b-0">
                  <td className={cn("px-4 py-4 align-top", theme.textSecondary)}>{idx + 1}</td>
                  <td className="px-4 py-4 align-top">
                    <div className="flex items-start gap-3">
                      <div className={cn("shrink-0 w-14 h-14 rounded-none overflow-hidden flex items-center justify-center", theme.mutedBg)}>
                        {thumb ? (
                          <img src={thumb} alt={item.produto_nome} className="w-full h-full object-cover" />
                        ) : (
                          <ImageIcon className={cn("h-5 w-5 opacity-40", theme.textSecondary)} />
                        )}
                      </div>
                       <div className="space-y-0.5 min-w-0">
                         <p className={cn("font-semibold leading-tight", theme.textPrimary)}>{item.produto_nome}</p>
                         {prod?.sku && <p className={cn("text-xs", theme.textSecondary)}>SKU: {prod.sku}</p>}
                         {prod?.codigo_fiscal && <p className={cn("text-[10px]", theme.textSecondary)}>Cód. Fiscal: {prod.codigo_fiscal}</p>}
                         {(() => {
                           const cat = item.service_catalog_id ? (serviceCatalogMap as any)[item.service_catalog_id] : null;
                           if (!cat) return null;
                           const fiscalBits = [
                             cat.national_taxation_code && `Trib. ${cat.national_taxation_code}`,
                             cat.federal_service_code && `LC 116: ${cat.federal_service_code}`,
                             cat.nbs_code && `NBS ${cat.nbs_code}`,
                             `ISS ${Number(cat.iss_rate) || 0}%`,
                           ].filter(Boolean);
                           return (
                             <p className={cn("text-[10px]", theme.textSecondary)}>
                               {fiscalBits.join(" · ")}
                             </p>
                           );
                         })()}
                       </div>
                     </div>
                   </td>
                   {!serviceOnlyOrder && (
                     <>
                       <td className={cn("px-2 py-4 align-top text-xs", theme.textPrimary)}>
                         {item.service_catalog_id ? <span className={theme.textSecondary}>—</span> : (fiscal.ncm || <span className="text-amber-500">—</span>)}
                       </td>
                       <td className={cn("px-2 py-4 align-top text-xs", theme.textPrimary)}>
                         {item.service_catalog_id ? <span className={theme.textSecondary}>—</span> : (fiscal.cfop || <span className="text-amber-500">—</span>)}
                       </td>
                     </>
                   )}
                  <td className={cn("px-4 py-4 text-right align-top font-medium", theme.textPrimary)}>
                    {formatPrice(item.preco_unitario)}
                    {(item as any).desconto_valor > 0 && (item as any).preco_original && (
                      <div className={cn("text-[10px] line-through", theme.textSecondary)}>{formatPrice((item as any).preco_original)}</div>
                    )}
                    {(item as any).desconto_nome && (item as any).desconto_valor > 0 && (
                      <div className="text-[10px] text-emerald-600 font-medium whitespace-nowrap">🏷️ {(item as any).desconto_nome}</div>
                    )}
                  </td>
                  <td className={cn("px-4 py-4 text-center align-top", theme.textPrimary)}>{item.quantidade}</td>
                  <td className={cn("px-4 py-4 text-right align-top font-bold", theme.textPrimary)}>{formatPrice(item.preco_total)}</td>
                  {!serviceOnlyOrder && (
                    <>
                  <td className="px-3 py-4 text-right align-top">
                    {(() => {
                      const t = item.service_catalog_id ? null : itemTaxes[item.id];
                      if (!t) return <span className={theme.textSecondary}>—</span>;
                      return (
                        <div className="space-y-0.5">
                          <p className={cn("font-semibold", theme.textPrimary)}>{formatPrice(t.totalTributos)}</p>
                          <p className={cn("text-[10px]", theme.textSecondary)}>ICMS {formatPrice(t.icms.valor)}</p>
                          {t.reducaoBaseIcms > 0 && (
                            <p className="text-[10px] font-medium text-amber-600 dark:text-amber-400">
                              BC reduzida {t.reducaoBaseIcms.toLocaleString("pt-BR", { maximumFractionDigits: 4 })}%
                            </p>
                          )}
                          {t.icmsSt.valor > 0 && (
                            <p className={cn("text-[10px]", theme.textSecondary)}>ST {formatPrice(t.icmsSt.valor)}</p>
                          )}
                          <p className={cn("text-[10px]", theme.textSecondary)}>
                            PIS {formatPrice(t.pis.valor)} · COFINS {formatPrice(t.cofins.valor)}
                          </p>
                        </div>
                      );
                    })()}
                  </td>
                  <td className="px-2 py-4 text-center align-top">
                    {!item.service_catalog_id && (
                      <Button
                        size="sm"
                        variant="outline"
                        className="h-7 text-xs gap-1"
                        onClick={() => setEditingItemId(item.id)}
                      >
                        Editar
                      </Button>
                    )}
                  </td>
                    </>
                  )}
                </tr>
              );
            })}
          </tbody>
        </table>

        {/* Painel lateral de edição fiscal do item */}
        {(() => {
          const editingItem = editingItemId ? group.items.find((i: any) => i.id === editingItemId) : null;
          if (!editingItem) return null;
          return (
            <ItemFiscalSheet
              open={!!editingItemId}
              onClose={() => setEditingItemId(null)}
              item={editingItem}
              prod={productsMap[editingItem.product_id]}
              fiscal={getFiscal(editingItem)}
              dirty={!!dirtyFiscal[editingItem.id]}
              saving={savingFiscal === editingItem.id}
              missingScenario={scenarioMissing[editingItem.id]}
              taxes={itemTaxes[editingItem.id]}
              levels={scenarioLevels[editingItem.id]}
              onUpdate={(patch) => updateFiscal(editingItem.id, patch)}
              onSaveInvoice={() => saveFiscalForInvoice(editingItem)}
              onSaveProduct={() => saveFiscalToProduct(editingItem)}
            />
          );
        })()}

        {/* Totals + Payment side by side */}
        <div className="border-t px-3 sm:px-4 py-4">
          <div className="flex flex-col md:flex-row gap-6">
            {/* Payment Info - left */}
            <div className="flex-1 space-y-3">
              <p className={cn("text-xs font-semibold uppercase tracking-wider", theme.textSecondary)}>Pagamento</p>
              <div className="grid grid-cols-2 gap-y-2 gap-x-4 text-sm">
                <span className={theme.textSecondary}>Forma:</span>
                <span className={cn("font-medium capitalize", theme.textPrimary)}>{group.forma_pagamento?.replace("_", " ")}</span>
                <span className={theme.textSecondary}>Parcelas:</span>
                <span className={cn("font-medium", theme.textPrimary)}>
                  {group.parcelas > 1 ? `${group.parcelas}x de ${formatPrice(group.totalPrice / group.parcelas)}` : "À vista"}
                </span>
              </div>
              {group.comprovante_url && (
                <a
                  href={group.comprovante_url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-2 text-sm text-primary hover:underline"
                >
                  <Paperclip className="h-4 w-4" />
                  Ver comprovante
                  <ExternalLink className="h-3.5 w-3.5" />
                </a>
              )}
              {group.nota_fiscal_url && (
                <div className="mt-2">
                  <button
                    type="button"
                    onClick={() => setDanfePreview({ url: group.nota_fiscal_url!, title: `NF-e ${group.nota_fiscal_numero ?? "s/nº"}`, subtitle: group.customer?.nome })}
                    className={cn("inline-flex items-center gap-1.5 text-sm font-medium text-primary hover:underline")}
                  >
                    <FileText className="h-4 w-4" />
                    Ver Nota Fiscal {group.nota_fiscal_numero ? `#${group.nota_fiscal_numero}` : ""}
                  </button>
                </div>
              )}
              <DanfeViewerDialog preview={danfePreview} onClose={() => setDanfePreview(null)} />
              {group.observacao && (
                <div className="mt-2">
                  <p className={cn("text-xs mb-1", theme.textSecondary)}>Observação</p>
                  <p className={cn("text-sm italic", theme.textPrimary)}>"{group.observacao}"</p>
                </div>
              )}
            </div>

            {/* Totals - right */}
            <div className="flex flex-col items-stretch md:items-end gap-1.5 text-sm w-full md:w-auto [&>div]:justify-between md:[&>div]:justify-end">
              <div className="flex gap-8">
                <span className={theme.textSecondary}>Subtotal:</span>
                <span className={cn("font-medium w-28 text-right", theme.textPrimary)}>{formatPrice(group.totalPrice)}</span>
              </div>
              {!serviceOnlyOrder && (
                <>
                  <div className="flex gap-8">
                    <span className={theme.textSecondary}>Frete:</span>
                    <span className={cn("w-28 text-right", theme.textPrimary)}>
                      {formatPrice((group as any).freight_amount || 0)}
                    </span>
                  </div>
                  <div className="flex gap-8">
                    <span className={theme.textSecondary}>Entrega:</span>
                    <span className={cn("w-28 text-right capitalize", theme.textPrimary)}>
                      {group.forma_entrega || "Não informada"}
                    </span>
                  </div>
                </>
              )}
              {(() => {
                const r2 = (n: number) => Math.round(n * 100) / 100;
                const desconto = r2((group.items || []).reduce((s: number, it: any) => {
                  const bruto = r2(Number(it.quantidade || 0) * Number(it.preco_unitario || 0)) || Number(it.preco_total || 0);
                  const proprio = Math.max(0, Number(it.desconto || 0));
                  return s + Math.min(bruto, Math.max(r2(bruto - Number(it.preco_total || 0)), proprio));
                }, 0));
                if (!(desconto > 0.004)) return null;
                return (
                  <div className="flex gap-8 justify-end text-xs">
                    <span className={theme.textSecondary}>Desconto da nota:</span>
                    <span className={cn("w-28 text-right", theme.textPrimary)}>{formatPrice(desconto)}</span>
                  </div>
                );
              })()}

              <div className="flex gap-8 border-t pt-2 mt-1">
                <span className={cn("font-bold", theme.textPrimary)}>Total:</span>
                <span className="font-bold text-lg text-primary w-28 text-right">
                  {formatPrice(group.totalPrice + (serviceOnlyOrder ? 0 : (group as any).freight_amount || 0))}
                </span>
              </div>
              <div className="border-t pt-2 mt-2 w-full space-y-1">
                {serviceOnlyOrder ? (
                  <>
                    <p className={cn("text-[10px] uppercase tracking-wider text-right", theme.textSecondary)}>
                      Tributos do serviço (estimativa)
                    </p>
                    {serviceTaxTotals.any ? (
                      <>
                        {([
                          ["ISS", serviceTaxTotals.iss],
                          ["PIS", serviceTaxTotals.pis],
                          ["COFINS", serviceTaxTotals.cofins],
                          ["CSLL", serviceTaxTotals.csll],
                          ["IR", serviceTaxTotals.ir],
                          ["INSS", serviceTaxTotals.inss],
                        ] as const).map(([label, valor]) => (
                          <div key={label} className="flex gap-8 justify-end text-xs">
                            <span className={theme.textSecondary}>{label}:</span>
                            <span className={cn("w-28 text-right", theme.textPrimary)}>{formatPrice(valor)}</span>
                          </div>
                        ))}
                        <div className="flex gap-8 justify-end text-xs font-semibold">
                          <span className={theme.textPrimary}>Total estimado:</span>
                          <span className={cn("w-28 text-right", theme.textPrimary)}>
                            {formatPrice(serviceTaxTotals.iss + serviceTaxTotals.pis + serviceTaxTotals.cofins + serviceTaxTotals.csll + serviceTaxTotals.ir + serviceTaxTotals.inss)}
                          </span>
                        </div>
                        <p className={cn("text-[10px] text-right", theme.textSecondary)}>
                          Conforme alíquotas do catálogo de serviços
                        </p>
                      </>
                    ) : (
                      <p className={cn("text-xs text-right", theme.textSecondary)}>
                        Tributos calculados na emissão da NFS-e
                      </p>
                    )}
                  </>
                ) : (
                  <>
                    <p className={cn("text-[10px] uppercase tracking-wider text-right", theme.textSecondary)}>
                      Resumo tributário
                    </p>
                    {([
                      ["ICMS", taxTotals.icms],
                      ["ICMS-ST", taxTotals.icmsSt],
                      ["FCP", taxTotals.fcp + taxTotals.fcpSt],
                      ["IPI", taxTotals.ipi],
                      ["PIS", taxTotals.pis],
                      ["COFINS", taxTotals.cofins],
                    ] as const).map(([label, valor]) => (
                      <div key={label} className="flex gap-8 justify-end text-xs">
                        <span className={theme.textSecondary}>{label}:</span>
                        <span className={cn("w-28 text-right", theme.textPrimary)}>{formatPrice(valor)}</span>
                      </div>
                    ))}
                    <div className="flex gap-8 justify-end text-xs font-semibold">
                      <span className={theme.textPrimary}>Total de tributos:</span>
                      <span className={cn("w-28 text-right", theme.textPrimary)}>{formatPrice(taxTotals.total)}</span>
                    </div>
                  </>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Dados complementares da nota fiscal */}
      {canEditAndIssue && (
        <div className="border">
          <div className="px-4 py-3 border-b">
            <p className={cn("text-xs font-semibold uppercase tracking-wider", theme.textSecondary)}>
              {serviceOnlyOrder ? "Dados complementares da NFS-e" : "Dados complementares da nota fiscal"}
            </p>
          </div>
          <div className="p-4 space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <div>
                <Label className="text-[10px] uppercase" title="Descrição da operação que será impressa na nota. Ex.: Venda de mercadoria.">Natureza da Operação</Label>
                <Input
                  value={nfeExtras.natureza_operacao}
                  onChange={(e) => updateExtras({ natureza_operacao: e.target.value })}
                  placeholder={serviceOnlyOrder ? "Prestação de serviço" : "Venda de mercadoria"}
                  className="h-9 text-xs"
                />
              </div>
              <div>
                <Label className="text-[10px] uppercase" title="Finalidade da emissão: 1=Normal, 2=Complementar, 3=Ajuste, 4=Devolução.">Finalidade</Label>
                <Select value={nfeExtras.finalidade} onValueChange={(v) => updateExtras({ finalidade: v })}>
                  <SelectTrigger className="h-9 text-xs"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="1">1 — Normal</SelectItem>
                    <SelectItem value="2">2 — Complementar</SelectItem>
                    <SelectItem value="3">3 — Ajuste</SelectItem>
                    <SelectItem value="4">4 — Devolução</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              {!serviceOnlyOrder && (
              <div>
                <Label className="text-[10px] uppercase" title="Indica se a compra foi presencial, pela internet, telefone etc.">Presença do Comprador</Label>
                <Select value={nfeExtras.indicador_presenca} onValueChange={(v) => updateExtras({ indicador_presenca: v })}>
                  <SelectTrigger className="h-9 text-xs"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="0">0 — Não se aplica</SelectItem>
                    <SelectItem value="1">1 — Presencial</SelectItem>
                    <SelectItem value="2">2 — Internet</SelectItem>
                    <SelectItem value="3">3 — Teleatendimento</SelectItem>
                    <SelectItem value="4">4 — Entrega a domicílio (NFC-e)</SelectItem>
                    <SelectItem value="9">9 — Outros (não presencial)</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              )}
              {!serviceOnlyOrder && (
              <div>
                <Label className="text-[10px] uppercase" title="Indica se o destinatário é consumidor final da mercadoria.">Consumidor Final</Label>
                <Select value={nfeExtras.consumidor_final} onValueChange={(v) => updateExtras({ consumidor_final: v })}>
                  <SelectTrigger className="h-9 text-xs"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="1">Sim — consumidor final</SelectItem>
                    <SelectItem value="0">Não — revenda/industrialização</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              )}
              {!serviceOnlyOrder && (<>
              <div>
                <Label className="text-[10px] uppercase" title="Vem automaticamente do cadastro do cliente (indicador de IE). Quando o cliente não tem essa informação, o padrão é Não contribuinte. Você pode alterar como exceção apenas nesta nota.">Contribuinte de ICMS</Label>
                <Select value={contribuinteOverride} onValueChange={(v) => setContribuinteOverride(v as "auto" | "1" | "2" | "9")}>
                  <SelectTrigger className="h-9 text-xs"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="auto">
                      Automático — {indicadorIeAutomatico === "1" ? "Sim, contribuinte" : indicadorIeAutomatico === "2" ? "Isento de IE" : homologacao && indicadorIeCadastro === "1" ? "Sem IE (homologação)" : "Não contribuinte (padrão)"}
                    </SelectItem>
                    <SelectItem value="1">1 — Contribuinte com IE (exceção nesta nota)</SelectItem>
                    <SelectItem value="2">2 — Contribuinte isento de IE (exceção nesta nota)</SelectItem>
                    <SelectItem value="9">9 — Não contribuinte (exceção nesta nota)</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div>
                <Label className="text-[10px] uppercase" title="A IE só é enviada à SEFAZ quando o indicador é 1 (contribuinte com IE). Se a SEFAZ recusar com 'IE do destinatário não cadastrada', confira a IE ou use os indicadores 2/9.">Inscrição Estadual (nesta nota)</Label>
                <Input
                  className="h-9 text-xs"
                  value={indicadorIeEfetivo === "1" ? (ieOverride || inscricaoEstadualCadastro || "") : ""}
                  disabled={indicadorIeEfetivo !== "1"}
                  placeholder={indicadorIeEfetivo === "2" ? "ISENTO" : indicadorIeEfetivo === "9" ? "Não se aplica" : "Somente números"}
                  onChange={(e) => setIeOverride(e.target.value.replace(/\D/g, ""))}
                />
                {homologacao && indicadorIeCadastro === "1" && (
                  <p className="mt-1 text-[10px] text-amber-600">
                    Ambiente de homologação: a SEFAZ não reconhece IEs reais. A nota vai sem IE.
                  </p>
                )}
              </div>
              <div>
                <Label className="text-[10px] uppercase" title="Quem paga e responde pelo frete: 0=Emitente (CIF), 1=Destinatário (FOB), 2=Terceiros, 9=Sem transporte.">Modalidade do Frete</Label>
                <Select value={nfeExtras.modalidade_frete} onValueChange={(v) => updateExtras({ modalidade_frete: v })}>
                  <SelectTrigger className="h-9 text-xs"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="0">0 — Por conta do emitente (CIF)</SelectItem>
                    <SelectItem value="1">1 — Por conta do destinatário (FOB)</SelectItem>
                    <SelectItem value="2">2 — Por conta de terceiros</SelectItem>
                    <SelectItem value="3">3 — Transporte próprio (remetente)</SelectItem>
                    <SelectItem value="4">4 — Transporte próprio (destinatário)</SelectItem>
                    <SelectItem value="9">9 — Sem transporte</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div>
                <Label className="text-[10px] uppercase" title="Nome da transportadora responsável pela entrega (opcional).">Transportadora</Label>
                <Input
                  value={nfeExtras.transportadora_nome}
                  onChange={(e) => updateExtras({ transportadora_nome: e.target.value })}
                  className="h-9 text-xs"
                />
              </div>
              </>)}
              <div className="md:col-span-3">
                <Label className="text-[10px] uppercase" title="Número do pedido de compra do cliente, quando informado.">Nº do Pedido de Compra do Cliente</Label>
                <Input
                  value={nfeExtras.numero_pedido_compra}
                  onChange={(e) => updateExtras({ numero_pedido_compra: e.target.value })}
                  className="h-9 text-xs"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <div>
                <Label className="text-[10px] uppercase" title="Texto livre impresso no campo Informações Complementares da DANFE.">Observações (informações complementares)</Label>
                <Textarea
                  value={nfeExtras.observacoes}
                  onChange={(e) => updateExtras({ observacoes: e.target.value })}
                  rows={3}
                  className="text-xs"
                  placeholder="Ex.: Mercadoria destinada a consumo final. Garantia de 12 meses."
                />
              </div>
              <div>
                <Label className="text-[10px] uppercase" title="Texto destinado ao fisco (informações de interesse da fiscalização).">Informações ao Fisco</Label>
                <Textarea
                  value={nfeExtras.informacoes_fisco}
                  onChange={(e) => updateExtras({ informacoes_fisco: e.target.value })}
                  rows={3}
                  className="text-xs"
                  placeholder="Ex.: Documento emitido por ME optante pelo Simples Nacional."
                />
              </div>
            </div>
          </div>
        </div>
      )}



      {/* Fiscal Document Type Selection Dialog */}
      <Dialog open={docTypeDialogOpen} onOpenChange={setDocTypeDialogOpen}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <FileText className="h-5 w-5 text-emerald-600" />
              Selecione o Tipo de Documento Fiscal
            </DialogTitle>
            <p className="text-sm text-muted-foreground pt-1">
              Escolha qual documento fiscal deseja emitir para esta venda.
            </p>
          </DialogHeader>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 py-2">
            {[
              ...(serviceOnlyOrder
                ? []
                : [
                    {
                      type: "NFCE" as const,
                      title: "NFC-e",
                      subtitle: "Nota Fiscal de Consumidor Eletrônica",
                      desc: "Indicada para vendas ao consumidor final, normalmente realizadas no PDV.",
                    },
                    {
                      type: "NFE" as const,
                      title: "NF-e",
                      subtitle: "Nota Fiscal Eletrônica",
                      desc: "Indicada para operações entre empresas, vendas com entrega e transportadoras.",
                    },
                  ]),
              ...(isServiceOrder
                ? [
                    {
                      type: "NFSE" as const,
                      title: "NFS-e",
                      subtitle: "Nota Fiscal de Serviço Eletrônica",
                      desc: "Indicada para prestação de serviços — emitida no Ambiente Nacional da NFS-e.",
                    },
                  ]
                : []),
            ].map((opt) => {
              const active = selectedDocType === opt.type;
              return (
                <button
                  key={opt.type}
                  type="button"
                  onClick={() => setSelectedDocType(opt.type)}
                  className={cn(
                    "text-left rounded-lg border-2 p-4 transition-all hover:border-emerald-400",
                    active
                      ? "border-emerald-600 bg-emerald-50 dark:bg-emerald-950/30 ring-2 ring-emerald-200"
                      : "border-border bg-card",
                  )}
                >
                  <div className="flex items-center gap-2 mb-1">
                    <FileText className={cn("h-4 w-4", active ? "text-emerald-600" : "text-muted-foreground")} />
                    <span className="font-semibold">{opt.title}</span>
                  </div>
                  <p className="text-xs font-medium text-muted-foreground mb-2">{opt.subtitle}</p>
                  <p className="text-xs text-muted-foreground">{opt.desc}</p>
                </button>
              );
            })}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDocTypeDialogOpen(false)}>
              Cancelar
            </Button>
            <Button
              disabled={!selectedDocType || emittingSpedy}
              onClick={() => {
                if (!selectedDocType) {
                  toast.error("Selecione o tipo de documento fiscal para continuar.");
                  return;
                }
                setDocTypeDialogOpen(false);
                if (selectedDocType === "NFSE") {
                  setServiceInvoiceOpen(true);
                  return;
                }
                handleEmitirSpedy(selectedDocType);
              }}
              className="bg-emerald-600 hover:bg-emerald-700 text-white"
            >
              Continuar
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Seleção de empresa emitente e itens (faturamento parcial matriz/filial) */}
      <OrderInvoiceScopeDialog
        open={scopeDialogOpen}
        onOpenChange={setScopeDialogOpen}
        items={scopeItems}
        itemIssues={itemIssues}

        allocations={allocations as any}
        companies={availableIssuerCompanies}
        defaultIssuerId={defaultIssuerId}
        onConfirm={(scope) => {
          setInvoiceScope(scope);
          setScopeDialogOpen(false);
          if (scopeNext === "manual") {
            setNfDialogOpen(true);
          } else {
            setSelectedDocType(null);
            setDocTypeDialogOpen(true);
          }
        }}
      />

      {/* Emissão de NFS-e para pedidos de serviço */}
      <EmitServiceInvoiceDialog
        companyId={companyId}
        open={serviceInvoiceOpen}
        onOpenChange={setServiceInvoiceOpen}
        prefill={serviceInvoicePrefill as any}
        onEmitted={() => {
          setServiceInvoiceOpen(false);
          queryClient.invalidateQueries({ queryKey: ["financeiro-pdv-sales"] });
          queryClient.invalidateQueries({ queryKey: ["service-invoices"] });
        }}
      />



      <Dialog open={nfDialogOpen} onOpenChange={setNfDialogOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <FileText className="h-5 w-5 text-emerald-600" />
              Registrar Nota Fiscal
            </DialogTitle>
            <DialogDescription>
              Anexe uma nota emitida em outro sistema. O cadastro fiscal dos itens não será validado.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div className="rounded-none bg-muted/50 p-3 space-y-1.5">
              <div className="flex justify-between text-sm">
                <span className="text-muted-foreground">Pedido:</span>
                <span className="font-mono font-bold">#{group.order_number || "—"}</span>
              </div>
              <div className="flex justify-between text-sm">
                <span className="text-muted-foreground">Cliente:</span>
                <span className="font-medium">{customer?.nome || "—"}</span>
              </div>
              <div className="flex justify-between text-sm">
                <span className="text-muted-foreground">Valor:</span>
                <span className="font-bold text-emerald-700">{formatPrice(group.totalPrice)}</span>
              </div>
            </div>

            <div className="space-y-2">
              <label className="text-sm font-medium">
                Número da Nota Fiscal <span className="text-destructive">*</span>
              </label>
              <Input
                value={nfNumber}
                onChange={(e) => setNfNumber(e.target.value)}
                placeholder="Ex: 001234"
              />
            </div>

            <div className="space-y-2">
              <label className="text-sm font-medium">Anexar Nota Fiscal (PDF/Imagem)</label>
              <input
                type="file"
                ref={fileInputRef}
                accept=".pdf,.png,.jpg,.jpeg"
                className="hidden"
                onChange={(e) => setNfFile(e.target.files?.[0] || null)}
              />
              <div
                className="border-2 border-dashed rounded-none p-4 text-center cursor-pointer hover:border-primary/50 transition-colors"
                onClick={() => fileInputRef.current?.click()}
              >
                {nfFile ? (
                  <div className="flex items-center justify-center gap-2 text-sm text-foreground">
                    <Paperclip className="h-4 w-4 text-primary" />
                    {nfFile.name}
                  </div>
                ) : (
                  <div className="flex flex-col items-center gap-1 text-muted-foreground">
                    <Upload className="h-5 w-5" />
                    <span className="text-xs">Clique para selecionar arquivo</span>
                  </div>
                )}
              </div>
            </div>

            <div className="space-y-2">
              <label className="text-sm font-medium">Observação</label>
              <Textarea
                value={nfObservacao}
                onChange={(e) => setNfObservacao(e.target.value)}
                placeholder="Informações adicionais sobre a NF..."
                rows={2}
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setNfDialogOpen(false)}>
              Cancelar
            </Button>
            <Button
              onClick={handleEmitirNF}
              disabled={markNFMutation.isPending || uploading || !nfNumber.trim()}
              className="bg-emerald-600 hover:bg-emerald-700 text-white gap-1"
            >
              <CheckCircle2 className="h-4 w-4" />
              {uploading ? "Enviando..." : markNFMutation.isPending ? "Salvando..." : "Confirmar NF"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Pickup Order Dialog removed - now in Gestão de Pedidos */}
      <CancelarNotaDialog
        invoiceId={cancelInvoiceId}
        open={!!cancelInvoiceId}
        onOpenChange={(v) => { if (!v) setCancelInvoiceId(null); }}
        onCancelled={() => {
          setCancelInvoiceId(null);
          queryClient.invalidateQueries({ queryKey: ["financeiro-pdv-invoice-status"] });
          queryClient.invalidateQueries({ queryKey: ["financeiro-pedidos-site"] });
          queryClient.invalidateQueries({ queryKey: ["financeiro-pedidos-site-cancelados"] });
          queryClient.invalidateQueries({ queryKey: ["financeiro-pdv-sales"] });
          queryClient.invalidateQueries({ queryKey: ["fiscal-invoices"] });
          queryClient.invalidateQueries({ queryKey: ["fiscal-canceled-invoice"] });
        }}
      />
    </div>
  );
};

/* -------------------- Cancelamento de NF-e -------------------- */

function CancelarNotaDialog({
  invoiceId,
  open,
  onOpenChange,
  onCancelled,
}: {
  invoiceId: string | null;
  open: boolean;
  onOpenChange: (v: boolean) => void;
  onCancelled: () => void;
}) {
  const [justification, setJustification] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const handleConfirm = async () => {
    const j = justification.trim();
    if (j.length < 15) {
      toast.error("A justificativa deve ter no mínimo 15 caracteres.");
      return;
    }
    if (j.length > 255) {
      toast.error("A justificativa deve ter no máximo 255 caracteres.");
      return;
    }
    if (!invoiceId) return;
    setSubmitting(true);
    try {
      const { data, error } = await supabase.functions.invoke("spedy-cancel-invoice", {
        body: { invoice_id: invoiceId, justification: j },
      });
      if (error) {
        const ctx: any = (error as any)?.context;
        let detail: any = null;
        try { detail = ctx && typeof ctx.text === "function" ? JSON.parse(await ctx.text()) : null; } catch { /* ignore */ }
        throw new Error(detail?.error || detail?.details?.message || error.message);
      }
      if ((data as any)?.success === false) {
        throw new Error((data as any)?.error || "Falha ao cancelar");
      }
      toast.success(
        "Nota fiscal cancelada com sucesso" +
          ((data as any)?.protocol ? ` (protocolo ${(data as any).protocol})` : ""),
      );
      setJustification("");
      onOpenChange(false);
      onCancelled();
    } catch (e: any) {
      toast.error(e?.message || "Erro ao cancelar nota fiscal");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={(v) => { if (!v) setJustification(""); onOpenChange(v); }}>
      <DialogContent className="max-w-lg rounded-none shadow-none">
        <DialogHeader>
          <DialogTitle>Cancelar Nota Fiscal</DialogTitle>
        </DialogHeader>
        <div className="space-y-3">
          <p className="text-sm text-muted-foreground">
            O cancelamento é enviado à SEFAZ e não pode ser desfeito. Informe a justificativa
            (entre 15 e 255 caracteres).
          </p>
          <Textarea
            rows={4}
            className="rounded-none"
            value={justification}
            onChange={(e) => setJustification(e.target.value)}
            placeholder="Ex.: Pedido cancelado pelo cliente antes do faturamento"
          />
          <div className="text-xs text-muted-foreground">{justification.trim().length}/255</div>
        </div>
        <DialogFooter>
          <Button variant="outline" className="rounded-none" onClick={() => onOpenChange(false)} disabled={submitting}>
            Voltar
          </Button>
          <Button
            className="rounded-none bg-red-600 hover:bg-red-700 text-white"
            onClick={handleConfirm}
            disabled={submitting}
          >
            {submitting ? "Cancelando..." : "Confirmar Cancelamento"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export default PedidosSiteTab;
