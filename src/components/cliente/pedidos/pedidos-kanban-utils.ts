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

export type KanbanOrigin = "sale" | "lavajato" | "store_order" | "fiscal_invoice";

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
  nota_fiscal_chave?: string | null;
  spedy_invoice_number?: string | null;
  spedy_invoice_status?: string | null;
  /** Nota fiscal cancelada (detectada em fiscal_invoices ou no status da venda). */
  invoice_canceled?: boolean;
  vendedor?: any;
  seller_name?: string | null;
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

/**
 * Colunas do Kanban com rótulos contextuais: empresas sem o módulo Lava-Jato
 * não veem menções a lavagem/veículos.
 */
export const getKanbanColumns = (hasLavajato: boolean): KanbanColumnConfig[] => [
  { key: "pendente", label: "Pendentes", hint: "Aguardando confirmação/pagamento", icon: Clock, color: "#f59e0b" },
  { key: "confirmado", label: "Confirmados", hint: "Pagamento confirmado, pronto para faturamento", icon: CheckCircle2, color: "#3b82f6" },
  { key: "nf_emitida", label: "NF Emitida", hint: "Nota fiscal emitida", icon: FileText, color: "#10b981" },
  hasLavajato
    ? {
        key: "em_preparacao",
        label: "Em Preparação / Em Lavagem",
        hint: "Separação no armazém ou lavagem em andamento",
        icon: Package,
        color: "#8b5cf6",
      }
    : {
        key: "em_preparacao",
        label: "Em Preparação",
        hint: "Separação e conferência de mercadorias no armazém",
        icon: Package,
        color: "#8b5cf6",
      },
  {
    key: "enviado",
    label: "Prontos / A Caminho",
    hint: hasLavajato
      ? "Em transporte ou aguardando retirada"
      : "Pronto para envio ou aguardando retirada",
    icon: Truck,
    color: "#06b6d4",
  },
  { key: "entregue", label: "Entregues / Concluídos", hint: "Concluído", icon: PackageCheck, color: "#059669" },
  {
    key: "cancelado",
    label: "Cancelados",
    hint: hasLavajato ? "Pedidos, vendas ou lavagens canceladas" : "Pedidos ou vendas canceladas",
    icon: XCircle,
    color: "#ef4444",
  },
];

/** Lista padrão (empresa com Lava-Jato) — mantida para compatibilidade. */
export const KANBAN_COLUMNS: KanbanColumnConfig[] = getKanbanColumns(true);

export const getColumnConfig = (status: KanbanStatus, hasLavajato = true): KanbanColumnConfig => {
  const columns = getKanbanColumns(hasLavajato);
  return columns.find((c) => c.key === status) ?? columns[0];
};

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
  if (s === "cancelada" || s === "cancelado" || s === "cancelled" || s === "canceled") return "cancelado";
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

const CANCELED_INVOICE_STATUSES = ["canceled", "cancelled", "cancelada", "cancelado"];

export const isCanceledInvoiceStatus = (status?: string | null): boolean =>
  CANCELED_INVOICE_STATUSES.includes(String(status || "").toLowerCase());

const hasAuthorizedInvoice = (sale: any): boolean => {
  const invStatus = String(sale?.spedy_invoice_status || "").toLowerCase();
  if (CANCELED_INVOICE_STATUSES.includes(invStatus)) return false;
  if (invStatus === "manual" || invStatus === "autorizada" || invStatus === "authorized") return true;
  if (sale?.spedy_invoice_number || sale?.nota_fiscal_url || sale?.nota_fiscal_numero) return true;
  return false;
};

/** Normaliza o status de vendas (PDV, balcão e Lava-Jato). */
export const normalizeSaleStatus = (sale: any, lavajatoStatus?: string | null): KanbanStatus => {
  const raw = String(sale?.status || "").toLowerCase();
  if (raw === "cancelada" || raw === "cancelado") return "cancelado";
  // Nota fiscal cancelada leva o pedido para a coluna "Cancelados",
  // mesmo que a venda continue marcada como emitida/concluída.
  if (sale?.invoice_canceled || isCanceledInvoiceStatus(sale?.spedy_invoice_status)) return "cancelado";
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
  confirmado: { status: "em_preparacao", label: "Preparar pedido" },
  nf_emitida: { status: "em_preparacao", label: "Preparar pedido" },
  em_preparacao: { status: "enviado", label: "Enviar" },
  enviado: { status: "entregue", label: "Entregar" },
};

/**
 * Próxima etapa do cartão com rótulo contextual. Empresas sem Lava-Jato nunca
 * exibem "Lavar"; empresas com Lava-Jato usam "Lavar" apenas em ordens de lavagem.
 */
export const getNextStatus = (
  status: KanbanStatus,
  hasLavajato = true,
  isLavajatoOrder = false,
): { status: KanbanStatus; label: string } | undefined => {
  const next = NEXT_STATUS[status];
  if (!next) return undefined;
  if (status === "confirmado" || status === "nf_emitida") {
    return { ...next, label: hasLavajato && isLavajatoOrder ? "Lavar" : "Preparar pedido" };
  }
  return next;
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
      nota_fiscal_chave: sale.nota_fiscal_chave || null,
      spedy_invoice_number: sale.spedy_invoice_number || null,
      spedy_invoice_status: sale.spedy_invoice_status || null,
      invoice_canceled: sale.invoice_canceled === true || isCanceledInvoiceStatus(sale.spedy_invoice_status),
      vendedor: null,
      seller_name:
        sale.salesperson_name ||
        sale.company_salespeople?.nome ||
        sale.salesperson?.nome ||
        null,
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
      status:
        order.nota_fiscal_numero && normalizeLavajatoStatus(order.status) === "pendente"
          ? "nf_emitida"
          : normalizeLavajatoStatus(order.status),
      forma_pagamento: order.forma_pagamento || order.forma_pagamento_prevista || null,
      forma_entrega: "retirada",
      observacao: order.observacoes || null,
      comprovante_url: order.comprovante_url || null,
      nota_fiscal_url: order.nota_fiscal_url || null,
      nota_fiscal_numero: order.nota_fiscal_numero || null,
      nota_fiscal_chave: order.nota_fiscal_chave || null,
      vendedor: null,
      pago: order.pago ?? null,
      payment_status: order.pagamento_status || null,
    } as KanbanOrderGroup;
  });

/**
 * Cartões de notas fiscais canceladas sem pedido comercial vinculado
 * (notas avulsas ou cujo pedido de origem não existe mais).
 * Garante que toda nota oficialmente cancelada apareça em "Cancelados".
 */
export const buildCanceledInvoiceGroups = (invoices: any[]): KanbanOrderGroup[] =>
  (invoices || []).map((inv) => {
    const numero = inv.invoice_number ? String(inv.invoice_number) : null;
    const amount = toNumber(inv.amount);
    const isService = String(inv.invoice_type || "").toLowerCase().includes("service");
    return {
      key: `fiscal:${inv.id}`,
      origem: "fiscal_invoice",
      order_number: numero ? `NF-${numero}` : null,
      sale_number: null,
      sale_id: null,
      lavajato_order_id: null,
      lavajato_numero: null,
      placa: null,
      tipo_venda: isService ? "servico" : "mercadoria",
      is_service_sale: isService,
      origem_pdv: false,
      date: inv.canceled_at || inv.created_at,
      customer: inv.receiver_name
        ? { nome: inv.receiver_name, cpf_cnpj: inv.receiver_document || null }
        : null,
      customer_id: inv.customer_id || null,
      items: [
        {
          id: `fiscal-${inv.id}`,
          produto_nome: inv.description || (isService ? "Serviço" : "Nota fiscal"),
          quantidade: 1,
          preco_unitario: amount,
          preco_total: amount,
          created_at: inv.created_at,
        },
      ],
      totalPrice: amount,
      status: "cancelado",
      forma_pagamento: null,
      forma_entrega: null,
      observacao: null,
      comprovante_url: null,
      nota_fiscal_url: inv.pdf_url || null,
      nota_fiscal_numero: numero,
      nota_fiscal_chave: inv.access_key || null,
      spedy_invoice_number: numero,
      spedy_invoice_status: "canceled",
      invoice_canceled: true,
      vendedor: null,
    } as KanbanOrderGroup;
  });

/** Junta todas as origens e ordena por data decrescente. */
export const mergeGroups = (...lists: KanbanOrderGroup[][]): KanbanOrderGroup[] =>
  lists
    .flat()
    .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());

const onlyDigits = (value: unknown): string => String(value ?? "").replace(/\D/g, "");
const onlyAlnum = (value: unknown): string => normalizeText(value as string).replace(/[^a-z0-9]/g, "");

/** Competência (YYYY-MM) de uma data, respeitando o fuso horário local. */
export const groupMonthKey = (date?: string | null): string => {
  if (!date) return "";
  const d = new Date(date);
  if (Number.isNaN(d.getTime())) return "";
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
};

/** Nome de exibição do cliente do pedido. */
export const groupCustomerLabel = (group: KanbanOrderGroup): string => {
  const c: any = group.customer || {};
  return c.nome || c.razao || c.razao_social || c.nome_fantasia || c.apelido || "Cliente não informado";
};

/** Chave estável do cliente para o filtro de clientes. */
export const groupCustomerFilterKey = (group: KanbanOrderGroup): string => {
  const key = groupCustomerKey(group);
  if (key) return key;
  const nome = normalizeText(groupCustomerLabel(group));
  return nome ? `nome:${nome}` : "sem-cliente";
};

export interface CustomerFilterOption {
  key: string;
  label: string;
  count: number;
}

/** Lista de clientes (com contagem de pedidos) para o seletor do Kanban. */
export const buildCustomerOptions = (groups: KanbanOrderGroup[]): CustomerFilterOption[] => {
  const map = new Map<string, CustomerFilterOption>();
  groups.forEach((group) => {
    const key = groupCustomerFilterKey(group);
    const label = groupCustomerLabel(group);
    const existing = map.get(key);
    if (existing) existing.count += 1;
    else map.set(key, { key, label, count: 1 });
  });
  return Array.from(map.values()).sort((a, b) =>
    a.label.localeCompare(b.label, "pt-BR", { sensitivity: "base" }),
  );
};

/**
 * Busca multi-termos (AND) do Kanban: cada palavra digitada precisa existir em
 * algum campo do pedido. Ignora acentos, pontuação, máscara de CPF/CNPJ,
 * telefone e hífen de placa.
 */
export const groupMatchesSearch = (group: KanbanOrderGroup, search: string): boolean => {
  const raw = String(search || "").trim();
  if (!raw) return true;
  const tokens = normalizeText(raw).split(/\s+/).filter(Boolean);
  if (tokens.length === 0) return true;

  const tipoVenda = String(group.tipo_venda || "").toLowerCase();
  const origemLabel =
    group.origem === "lavajato" || tipoVenda === "lava-jato"
      ? "lava-jato lava jato lavagem"
      : group.origem === "sale"
        ? "balcao pdv venda"
        : group.origem === "fiscal_invoice"
          ? "nota fiscal cancelada nf nfse"
          : "loja site pedido online";

  const parts: unknown[] = [
    group.order_number,
    group.lavajato_numero != null ? `lav-${group.lavajato_numero}` : null,
    group.lavajato_numero,
    group.sale_number != null ? `pdv-${group.sale_number}` : null,
    group.sale_number,
    group.sale_id,
    group.key,
    group.placa,
    group.tipo_venda,
    origemLabel,
    group.customer?.nome,
    group.customer?.razao,
    group.customer?.razao_social,
    group.customer?.nome_fantasia,
    group.customer?.apelido,
    group.customer?.cpf_cnpj,
    group.customer?.telefone,
    group.customer?.email,
    group.seller_name,
    group.vendedor?.nome,
    group.vendedor?.full_name,
    group.vendedor?.name,
    group.forma_pagamento,
    paymentLabel(group.forma_pagamento),
    group.observacao,
    ...group.items.map((item: any) => item.produto_nome || item.nome),
  ];

  const haystack = parts.map((v) => normalizeText(v as string)).filter(Boolean).join(" ");
  const digitsHaystack = parts.map(onlyDigits).filter(Boolean).join(" ");
  const alnumHaystack = parts.map(onlyAlnum).filter(Boolean).join(" ");

  return tokens.every((token) => {
    if (haystack.includes(token)) return true;
    const tokenDigits = onlyDigits(token);
    if (tokenDigits.length >= 3 && digitsHaystack.includes(tokenDigits)) return true;
    const tokenAlnum = onlyAlnum(token);
    if (tokenAlnum.length >= 3 && alnumHaystack.includes(tokenAlnum)) return true;
    return false;
  });
};

/** O pedido já possui nota fiscal autorizada ou anexada manualmente? */
export const hasIssuedInvoice = (group: KanbanOrderGroup): boolean => {
  const status = String(group.spedy_invoice_status || "").toLowerCase();
  if (group.invoice_canceled || isCanceledInvoiceStatus(status)) return false;
  if (["manual", "autorizada", "authorized", "approved", "issued", "emitida"].includes(status)) return true;
  return Boolean(group.nota_fiscal_numero || group.spedy_invoice_number);
};

/** Situação da nota fiscal exibida no cartão: emitida, pendente ou rejeitada. */
export const invoiceBadgeState = (
  group: KanbanOrderGroup,
): { state: "emitida" | "pendente" | "erro" | "cancelada"; label: string } => {
  const status = String(group.spedy_invoice_status || "").toLowerCase();
  if (group.invoice_canceled || isCanceledInvoiceStatus(status)) {
    const numero = group.nota_fiscal_numero || group.spedy_invoice_number;
    return { state: "cancelada", label: numero ? `NF ${numero} cancelada` : "NF cancelada" };
  }
  if (hasIssuedInvoice(group)) {
    const numero = group.nota_fiscal_numero || group.spedy_invoice_number;
    return { state: "emitida", label: numero ? `NF ${numero}` : "NF emitida" };
  }
  if (["rejeitada", "rejected", "error", "erro", "denied"].includes(status)) {
    return { state: "erro", label: "NF rejeitada" };
  }
  return { state: "pendente", label: "NF pendente" };
};

/** Pedido de serviço (NFS-e) x pedido de mercadoria (NF-e/NFC-e). */
export const isServiceGroup = (group: KanbanOrderGroup): boolean => {
  if (group.origem === "lavajato" || group.tipo_venda === "lava-jato") return true;
  if (group.origem === "fiscal_invoice") return group.is_service_sale === true;
  if (group.is_service_sale) return true;
  const items = group.items || [];
  return items.length > 0 && items.every((it: any) => it.service_catalog_id || !it.product_id);
};

/** Elegível para emissão em lote: em aberto/confirmado e ainda sem nota. */
export const isEligibleForBatch = (group: KanbanOrderGroup): boolean =>
  !hasIssuedInvoice(group) && (group.status === "pendente" || group.status === "confirmado");

/** Identidade do cliente para permitir unificação em uma única nota. */
export const groupCustomerKey = (group: KanbanOrderGroup): string => {
  const doc = String(group.customer?.cpf_cnpj || "").replace(/\D/g, "");
  if (doc) return `doc:${doc}`;
  if (group.customer_id) return `id:${group.customer_id}`;
  const nome = normalizeText(group.customer?.nome);
  return nome ? `nome:${nome}` : "";
};

/** Converte o grupo do Kanban no formato esperado pelos diálogos fiscais. */
export const buildInvoiceOrder = (group: KanbanOrderGroup) => ({
  // Pedidos do site usam o id do pedido; vendas usam o id da venda.
  key:
    group.origem === "store_order"
      ? group.items[0]?.id || group.key
      : group.origem === "fiscal_invoice"
        ? group.key
        : group.sale_id || group.key,
  order_number: group.order_number,
  customer: group.customer || {},
  customer_id: group.customer_id,
  items: group.items,
  totalPrice: group.totalPrice,
  fiscal_scenario_id: group.fiscal_scenario_id || null,
  origem_pdv: group.origem === "sale",
  origem: group.origem,
  sale_id: group.sale_id,
  lavajato_order_id: group.lavajato_order_id,
});

/** Junta os itens de vários pedidos em uma única carga (soma itens idênticos). */
export const mergeItemsForUnified = (groups: KanbanOrderGroup[]): any[] => {
  const merged = new Map<string, any>();
  groups.forEach((group) => {
    (group.items || []).forEach((item: any) => {
      const unit = toNumber(item.preco_unitario);
      const key = `${item.product_id || item.service_catalog_id || normalizeText(item.produto_nome)}|${unit}`;
      const existing = merged.get(key);
      if (existing) {
        existing.quantidade = toNumber(existing.quantidade) + toNumber(item.quantidade || 1);
        existing.preco_total = toNumber(existing.preco_total) + toNumber(item.preco_total);
      } else {
        merged.set(key, { ...item, quantidade: toNumber(item.quantidade || 1), preco_total: toNumber(item.preco_total) });
      }
    });
  });
  return Array.from(merged.values());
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
