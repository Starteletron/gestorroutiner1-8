import {
  Clock,
  CheckCircle2,
  FileText,
  Package,
  Truck,
  PackageCheck,
  XCircle,
  type LucideIcon,
} from "lucide-react";

export type KanbanStatus =
  | "pendente"
  | "confirmado"
  | "nf_emitida"
  | "em_preparacao"
  | "enviado"
  | "entregue"
  | "cancelado";

export type KanbanOrigin = "sale" | "lavajato" | "store_order";

export interface KanbanOrderGroup {
  key: string;
  origem: KanbanOrigin;
  order_number: string | null;
  sale_number: number | null;
  sale_id: string | null;
  lavajato_order_id: string | null;
  lavajato_numero: number | null;
  placa: string | null;
  tipo_venda: string | null;
  is_service_sale: boolean;
  origem_pdv: boolean;
  date: string;
  customer: any;
  customer_id: string | null;
  items: any[];
  totalPrice: number;
  status: KanbanStatus;
  forma_pagamento: string | null;
  forma_entrega: string | null;
  observacao: string | null;
  comprovante_url: string | null;
  nota_fiscal_url: string | null;
  nota_fiscal_numero: string | null;
  vendedor?: any;
  fiscal_scenario_id?: string | null;
  quote_id?: string | null;
  parcelas?: number;
  payment_status?: string | null;
  pago?: boolean;
}

export interface KanbanColumnConfig {
  key: KanbanStatus;
  label: string;
  hint: string;
  icon: LucideIcon;
  color: string;
}

export const KANBAN_COLUMNS: KanbanColumnConfig[] = [
  { key: "pendente", label: "Pendentes", hint: "Aguardando confirmação/pagamento", icon: Clock, color: "#f59e0b" },
  { key: "confirmado", label: "Confirmados", hint: "Pagamento confirmado, pronto para faturamento", icon: CheckCircle2, color: "#3b82f6" },
  { key: "nf_emitida", label: "NF Emitida", hint: "Nota fiscal emitida", icon: FileText, color: "#10b981" },
  { key: "em_preparacao", label: "Em Preparação / Em Lavagem", hint: "Separação no armazém ou lavagem em andamento", icon: Package, color: "#8b5cf6" },
  { key: "enviado", label: "Prontos / A Caminho", hint: "Em transporte ou aguardando retirada", icon: Truck, color: "#06b6d4" },
  { key: "entregue", label: "Entregues / Concluídos", hint: "Concluído", icon: PackageCheck, color: "#059669" },
  { key: "cancelado", label: "Cancelados", hint: "Pedidos, vendas ou lavagens canceladas", icon: XCircle, color: "#ef4444" },
];

export const getColumnConfig = (status: KanbanStatus): KanbanColumnConfig =>
  KANBAN_COLUMNS.find((c) => c.key === status) ?? KANBAN_COLUMNS[0];

const STATUS_PRIORITY: Record<KanbanStatus, number> = {
  pendente: 0,
  confirmado: 1,
  nf_emitida: 2,
  em_preparacao: 3,
  enviado: 4,
  entregue: 5,
  cancelado: 6,
};

const VALID_STATUSES: KanbanStatus[] = [
  "pendente",
  "confirmado",
  "nf_emitida",
  "em_preparacao",
  "enviado",
  "entregue",
  "cancelado",
];

const isKanbanStatus = (value: unknown): value is KanbanStatus =>
  VALID_STATUSES.includes(String(value || "").toLowerCase() as KanbanStatus);

/** Normaliza o status de pedidos da loja online (store_orders). */
export const normalizeStatus = (status?: string | null): KanbanStatus => {
  const s = String(status || "").toLowerCase();
  if (s === "nf_emitida" || s === "nf_emitida_manual") return "nf_emitida";
  if (s === "processando") return "em_preparacao";
  if (s === "nf_rejeitada") return "confirmado";
  if (isKanbanStatus(s)) return s;
  return "pendente";
};

/** Normaliza o status operacional das ordens do Lava-Jato. */
export const normalizeLavajatoStatus = (status?: string | null): KanbanStatus => {
  const s = String(status || "").toLowerCase();
  if (s === "cancelada" || s === "cancelado") return "cancelado";
  if (s === "finalizada" || s === "finalizado") return "entregue";
  if (s === "aguardando_retirada" || s === "pronta") return "enviado";
  if (s === "em_lavagem" || s === "pausada" || s === "em_execucao") return "em_preparacao";
  if (s === "aguardando" || s === "aberto" || s === "aguardando_inicio") return "pendente";
  return "pendente";
};

const hasAuthorizedInvoice = (sale: any): boolean => {
  const invStatus = String(sale?.spedy_invoice_status || "").toLowerCase();
  if (invStatus === "manual" || invStatus === "autorizada" || invStatus === "authorized") return true;
  if (sale?.spedy_invoice_number || sale?.nota_fiscal_url || sale?.nota_fiscal_numero) return true;
  return false;
};

/** Normaliza o status de vendas (PDV, balcão e Lava-Jato). */
export const normalizeSaleStatus = (sale: any, lavajatoStatus?: string | null): KanbanStatus => {
  const raw = String(sale?.status || "").toLowerCase();
  if (raw === "cancelada" || raw === "cancelado") return "cancelado";
  if (isKanbanStatus(sale?.pipeline_stage)) return sale.pipeline_stage as KanbanStatus;
  if (hasAuthorizedInvoice(sale)) return "nf_emitida";
  if (lavajatoStatus) {
    const lav = normalizeLavajatoStatus(lavajatoStatus);
    if (lav === "em_preparacao" || lav === "enviado") return lav;
  }
  const pay = String(sale?.payment_status || "").toLowerCase();
  if (pay === "pendente" || pay === "parcial" || raw === "aberta" || raw === "pendente") return "pendente";
  if (raw === "concluida" || raw === "concluído" || raw === "paga") return "entregue";
  return "confirmado";
};

export const NEXT_STATUS: Partial<Record<KanbanStatus, { status: KanbanStatus; label: string }>> = {
  pendente: { status: "confirmado", label: "Confirmar" },
  confirmado: { status: "em_preparacao", label: "Preparar" },
  nf_emitida: { status: "em_preparacao", label: "Preparar" },
  em_preparacao: { status: "enviado", label: "Enviar" },
  enviado: { status: "entregue", label: "Entregar" },
};

export const PAYMENT_LABELS: Record<string, string> = {
  pix: "PIX",
  dinheiro: "Dinheiro",
  cartao_credito: "Cartão de Crédito",
  cartao_debito: "Cartão de Débito",
  credito: "Cartão de Crédito",
  debito: "Cartão de Débito",
  boleto: "Boleto",
  transferencia: "Transferência",
  fiado: "Fiado",
  crediario: "Crediário",
  link_pagamento: "Link de Pagamento",
};

export const paymentLabel = (value?: string | null): string => {
  const key = String(value || "").toLowerCase();
  if (!key) return "—";
  return PAYMENT_LABELS[key] || String(value);
};

export const deliveryLabel = (value?: string | null): string => {
  const key = String(value || "").toLowerCase();
  if (key === "retirada") return "📦 Retirada";
  if (key === "entrega" || key === "envio" || key === "delivery") return "🚚 Envio";
  return "—";
};

export const formatBRL = (value: unknown): string => {
  const n = typeof value === "number" ? value : Number(value ?? 0);
  return (Number.isFinite(n) ? n : 0).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
};

export const normalizeText = (value?: string | null): string =>
  String(value || "")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .trim();

const toNumber = (value: unknown): number => {
  const n = typeof value === "number" ? value : Number(value ?? 0);
  return Number.isFinite(n) ? n : 0;
};

/**
 * Agrupa os itens de store_orders em pedidos (mesma janela de 5s + mesmo cliente),
 * exatamente como a listagem original de Pedidos.
 */
export const groupOrders = (orders: any[]): KanbanOrderGroup[] => {
  const sorted = [...orders].sort(
    (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime(),
  );
  const groups: KanbanOrderGroup[] = [];

  for (const order of sorted) {
    const orderTime = new Date(order.created_at).getTime();
    const lastGroup = groups[groups.length - 1];

    if (
      lastGroup &&
      Math.abs(orderTime - new Date(lastGroup.date).getTime()) < 5000 &&
      order.customer_id === lastGroup.customer_id
    ) {
      lastGroup.items.push(order);
      lastGroup.totalPrice += toNumber(order.preco_total);
      if (order.order_number && (!lastGroup.order_number || order.order_number < lastGroup.order_number)) {
        lastGroup.order_number = order.order_number;
      }
      const nextStatus = normalizeStatus(order.status);
      if (STATUS_PRIORITY[nextStatus] > STATUS_PRIORITY[lastGroup.status]) {
        lastGroup.status = nextStatus;
      }
      continue;
    }

    groups.push({
      key: order.order_number || order.id,
      origem: "store_order",
      order_number: order.order_number || null,
      sale_number: null,
      sale_id: null,
      lavajato_order_id: null,
      lavajato_numero: null,
      placa: null,
      tipo_venda: null,
      is_service_sale: false,
      origem_pdv: false,
      date: order.created_at,
      customer: order.pdv_customers || null,
      customer_id: order.customer_id || null,
      items: [order],
      totalPrice: toNumber(order.preco_total),
      status: normalizeStatus(order.status),
      forma_pagamento: order.forma_pagamento || null,
      forma_entrega: order.forma_entrega || null,
      observacao: order.observacao || null,
      comprovante_url: order.comprovante_url || null,
      nota_fiscal_url: order.nota_fiscal_url || null,
      nota_fiscal_numero: order.nota_fiscal_numero || null,
      vendedor: null,
    });
  }

  return groups;
};

/** Converte vendas (PDV, balcão e Lava-Jato) em grupos do Kanban. */
export const buildSaleGroups = (sales: any[], lavajatoBySaleId: Record<string, any> = {}): KanbanOrderGroup[] =>
  (sales || []).map((sale) => {
    const lav = sale?.id ? lavajatoBySaleId[sale.id] : null;
    const rawItems = Array.isArray(sale?.sale_items) ? sale.sale_items : [];
    const orderNumber = sale?.sale_number ? `PDV-${sale.sale_number}` : null;
    const items = rawItems.map((it: any) => ({
      id: it.id,
      product_id: it.product_id || null,
      service_catalog_id: it.service_catalog_id || null,
      produto_nome: it.product_name || "Item",
      quantidade: toNumber(it.quantity || 1),
      preco_unitario: toNumber(it.unit_price),
      preco_total: toNumber(it.total),
      desconto: toNumber(it.discount),
      source_company_id: it.source_company_id || null,
      customer_id: sale.customer_id || null,
      created_at: sale.created_at,
      order_number: orderNumber,
      observacao: sale.notes || null,
      status: sale.status || null,
      forma_pagamento: sale.payment_method || null,
      forma_entrega: null,
      comprovante_url: null,
      nota_fiscal_url: sale.nota_fiscal_url || sale.spedy_invoice_pdf_url || null,
      nota_fiscal_numero: sale.nota_fiscal_numero || sale.spedy_invoice_number || null,
      fiscal_scenario_id: sale.fiscal_scenario_id || null,
      quote_id: sale.quote_id || null,
    }));
    const isServiceSale =
      sale?.is_service_sale === true ||
      sale?.tipo_venda === "lava-jato" ||
      items.some((it: any) => it.service_catalog_id);
    const customer =
      sale?.pdv_customers ||
      (sale?.customer_name
        ? { nome: sale.customer_name, cpf_cnpj: sale.customer_document, telefone: lav?.customer_phone || null }
        : lav?.customer_name
          ? { nome: lav.customer_name, telefone: lav.customer_phone || null }
          : null);

    return {
      key: sale.id,
      origem: "sale",
      order_number: orderNumber,
      sale_number: sale.sale_number ?? null,
      sale_id: sale.id,
      lavajato_order_id: lav?.id || null,
      lavajato_numero: lav?.numero ?? null,
      placa: lav?.placa || null,
      tipo_venda: sale.tipo_venda || null,
      is_service_sale: isServiceSale,
      origem_pdv: true,
      date: sale.created_at,
      customer,
      customer_id: sale.customer_id || null,
      items:
        items.length > 0
          ? items
          : [
              {
                id: `sale-${sale.id}`,
                produto_nome: isServiceSale ? "Serviço" : "Venda PDV",
                quantidade: 1,
                preco_unitario: toNumber(sale.total),
                preco_total: toNumber(sale.total),
                customer_id: sale.customer_id || null,
                created_at: sale.created_at,
                order_number: orderNumber,
              },
            ],
      totalPrice: toNumber(sale.total),
      status: normalizeSaleStatus(sale, lav?.status || null),
      forma_pagamento: sale.payment_method || lav?.forma_pagamento || null,
      forma_entrega: null,
      observacao: sale.notes || null,
      comprovante_url: lav?.comprovante_url || null,
      nota_fiscal_url: sale.nota_fiscal_url || sale.spedy_invoice_pdf_url || null,
      nota_fiscal_numero: sale.nota_fiscal_numero || sale.spedy_invoice_number || null,
      vendedor: null,
      fiscal_scenario_id: sale.fiscal_scenario_id || null,
      quote_id: sale.quote_id || null,
      parcelas: sale.parcelas || 1,
      payment_status: sale.payment_status || null,
      pago: lav?.pago ?? null,
    } as KanbanOrderGroup;
  });

/** Converte ordens operacionais do Lava-Jato (sem venda vinculada) em grupos do Kanban. */
export const buildLavajatoGroups = (orders: any[]): KanbanOrderGroup[] =>
  (orders || []).map((order) => {
    const rawItems = Array.isArray(order?.lavajato_order_items) ? order.lavajato_order_items : [];
    const numero = order?.numero ?? null;
    const items = rawItems.map((it: any) => ({
      id: it.id,
      produto_nome: it.nome || "Serviço",
      quantidade: toNumber(it.quantidade || 1),
      preco_unitario: toNumber(it.preco_unitario),
      preco_total: toNumber(it.total),
      created_at: order.created_at,
      order_number: numero ? `LAV-${numero}` : null,
    }));
    return {
      key: `lavajato:${order.id}`,
      origem: "lavajato",
      order_number: numero ? `LAV-${numero}` : null,
      sale_number: null,
      sale_id: null,
      lavajato_order_id: order.id,
      lavajato_numero: numero,
      placa: order.placa || null,
      tipo_venda: "lava-jato",
      is_service_sale: true,
      origem_pdv: false,
      date: order.entrada_at || order.created_at,
      customer: order.pdv_customers || (order.cliente_nome ? { nome: order.cliente_nome, telefone: order.customer_phone || null } : null),
      customer_id: order.customer_id || null,
      items:
        items.length > 0
          ? items
          : [
              {
                id: `lav-${order.id}`,
                produto_nome: "Lavagem",
                quantidade: 1,
                preco_unitario: toNumber(order.total),
                preco_total: toNumber(order.total),
                created_at: order.created_at,
              },
            ],
      totalPrice: toNumber(order.total),
      status: normalizeLavajatoStatus(order.status),
      forma_pagamento: order.forma_pagamento || order.forma_pagamento_prevista || null,
      forma_entrega: "retirada",
      observacao: order.observacoes || null,
      comprovante_url: order.comprovante_url || null,
      nota_fiscal_url: null,
      nota_fiscal_numero: null,
      vendedor: null,
      pago: order.pago ?? null,
      payment_status: order.pagamento_status || null,
    } as KanbanOrderGroup;
  });

/** Junta todas as origens e ordena por data decrescente. */
export const mergeGroups = (...lists: KanbanOrderGroup[][]): KanbanOrderGroup[] =>
  lists
    .flat()
    .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());

export const groupMatchesSearch = (group: KanbanOrderGroup, search: string): boolean => {
  const term = normalizeText(search);
  if (!term) return true;
  const haystack = [
    group.order_number,
    group.placa,
    group.tipo_venda,
    group.customer?.nome,
    group.customer?.telefone,
    group.customer?.email,
    ...group.items.map((item: any) => item.produto_nome || item.nome),
  ]
    .map((v) => normalizeText(v))
    .join(" ");
  return haystack.includes(term);
};

export const groupItemCount = (group: KanbanOrderGroup): number =>
  group.items.reduce((sum, item: any) => sum + toNumber(item.quantidade || 1), 0);

export const groupPrimaryProduct = (group: KanbanOrderGroup): string => {
  const first = group.items[0];
  if (!first) return "Pedido";
  const name = first.produto_nome || first.nome || "Produto";
  const totalQty = groupItemCount(group);
  if (group.items.length === 1) {
    return totalQty > 1 ? `${totalQty}x ${name}` : name;
  }
  return `${totalQty} ${totalQty === 1 ? "item" : "itens"}`;
};
