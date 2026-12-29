import { Clock, FileText, XCircle, type LucideIcon } from "lucide-react";

export type KanbanStatus =
  | "pendente"
  | "confirmado"
  | "nf_emitida"
  | "em_preparacao"
  | "enviado"
  | "entregue"
  | "cancelado";

export type KanbanOrigin = "sale" | "lavajato" | "store_order" | "fiscal_invoice";

export interface KanbanVehicleInfo {
  marca?: string | null;
  modelo?: string | null;
  cor?: string | null;
  ano?: string | number | null;
  tipo?: string | null;
}

export interface KanbanOrderGroup {
  key: string;
  origem: KanbanOrigin;
  order_number: string | null;
  sale_number: number | null;
  sale_id: string | null;
  lavajato_order_id: string | null;
  lavajato_numero: number | null;
  placa: string | null;
  /** Dados do veículo da lavagem (marca, modelo, cor, ano, tipo). */
  vehicle?: KanbanVehicleInfo | null;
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
  /** Contrato comercial vinculado ao serviço. */
  contract_id?: string | null;
  contract_number?: string | null;
  contract_title?: string | null;
  /** Empresa do contrato — é ela quem emite a nota fiscal do serviço. */
  issuer_company_id?: string | null;
  issuer_company_name?: string | null;
  /** Contraparte do contrato — é ela quem figura como tomadora da nota fiscal. */
  contract_counterparty_name?: string | null;
  contract_counterparty_document?: string | null;
  contract_customer_id?: string | null;
  /** Cadastro completo do tomador do contrato (endereço, e-mail, IE etc.). */
  contract_tomador?: any;
}

export interface KanbanColumnConfig {
  key: KanbanStatus;
  label: string;
  hint: string;
  icon: LucideIcon;
  color: string;
}

/**
 * Colunas do Kanban focadas exclusivamente no fluxo fiscal de faturamento:
 * Pendentes (sem nota autorizada), NF Emitida e Cancelados.
 */
export const getKanbanColumns = (_hasLavajato = false): KanbanColumnConfig[] => [
  { key: "pendente", label: "Pendentes", hint: "Aguardando emissão de nota fiscal", icon: Clock, color: "#f59e0b" },
  { key: "nf_emitida", label: "NF Emitida", hint: "Nota fiscal emitida e autorizada", icon: FileText, color: "#10b981" },
  { key: "cancelado", label: "Cancelados", hint: "Pedidos ou notas canceladas", icon: XCircle, color: "#ef4444" },
];

/** Lista padrão das colunas do Kanban. */
export const KANBAN_COLUMNS: KanbanColumnConfig[] = getKanbanColumns(false);

/** Etapas legadas que passam a ser agrupadas em "Pendentes". */
const LEGACY_PENDING_STATUSES: KanbanStatus[] = ["confirmado", "em_preparacao", "enviado", "entregue"];

export const getColumnConfig = (status: KanbanStatus, hasLavajato = false): KanbanColumnConfig => {
  const columns = getKanbanColumns(hasLavajato);
  const found = columns.find((c) => c.key === status);
  if (found) return found;
  if (LEGACY_PENDING_STATUSES.includes(status)) return columns[0];
  return columns[0];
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

/**
 * Normaliza o status de pedidos da loja online (store_orders).
 * Fluxo fiscal: só existe "nf_emitida" quando há nota; cancelados à parte;
 * todo o restante (inclusive pagos/concluídos sem nota) fica em "pendente".
 */
export const normalizeStatus = (status?: string | null): KanbanStatus => {
  const s = String(status || "").toLowerCase();
  if (s === "cancelada" || s === "cancelado" || s === "cancelled" || s === "canceled") return "cancelado";
  if (s === "nf_emitida" || s === "nf_emitida_manual") return "nf_emitida";
  return "pendente";
};

/** Normaliza o status de um pedido da loja considerando a nota fiscal anexada. */
const normalizeStoreOrderStatus = (order: any): KanbanStatus => {
  const base = normalizeStatus(order?.status);
  if (base === "cancelado") return "cancelado";
  // Nota cancelada/rejeitada devolve o pedido para "Pendentes".
  if (order?.invoice_canceled === true) return "pendente";
  if (order?.nota_fiscal_numero || order?.nota_fiscal_url) return "nf_emitida";
  return base;
};

/** Normaliza o status operacional das ordens do Lava-Jato (fluxo fiscal). */
export const normalizeLavajatoStatus = (status?: string | null): KanbanStatus => {
  const s = String(status || "").toLowerCase();
  if (s === "cancelada" || s === "cancelado") return "cancelado";
  return "pendente";
};

const CANCELED_INVOICE_STATUSES = ["canceled", "cancelled", "cancelada", "cancelado"];
const REJECTED_INVOICE_STATUSES = ["rejected", "rejeitada", "rejeitado", "denied", "denegada", "failed", "error", "erro"];

export const isCanceledInvoiceStatus = (status?: string | null): boolean =>
  CANCELED_INVOICE_STATUSES.includes(String(status || "").toLowerCase());

/** Nota fiscal rejeitada pelo órgão emissor (não foi autorizada). */
export const isRejectedInvoiceStatus = (status?: string | null): boolean =>
  REJECTED_INVOICE_STATUSES.includes(String(status || "").toLowerCase());

const hasAuthorizedInvoice = (sale: any): boolean => {
  const invStatus = String(sale?.spedy_invoice_status || "").toLowerCase();
  if (CANCELED_INVOICE_STATUSES.includes(invStatus)) return false;
  // Nota rejeitada não é nota autorizada: o pedido volta para "Pendentes".
  if (REJECTED_INVOICE_STATUSES.includes(invStatus)) return false;
  if (invStatus === "manual" || invStatus === "autorizada" || invStatus === "authorized") return true;
  if (sale?.spedy_invoice_number || sale?.nota_fiscal_url || sale?.nota_fiscal_numero) return true;
  return false;
};

/**
 * Normaliza o status de vendas (PDV, balcão e Lava-Jato) para o fluxo fiscal:
 * 1) cancelada (venda ou nota) → "cancelado";
 * 2) nota autorizada → "nf_emitida";
 * 3) qualquer venda ativa sem nota (mesmo paga/concluída) → "pendente".
 */
export const normalizeSaleStatus = (sale: any, lavajatoStatus?: string | null): KanbanStatus => {
  // Pedido/venda cancelada vai SEMPRE para "Cancelados", mesmo que a nota
  // fiscal também esteja cancelada (antes o status da nota cancelada
  // devolvia o pedido para "Pendentes" e ele sumia de Cancelados).
  const raw = String(sale?.status || "").toLowerCase();
  if (raw === "cancelada" || raw === "cancelado") return "cancelado";
  const stage = String(sale?.pipeline_stage || "").toLowerCase();
  if (stage === "cancelado" || stage === "cancelada") return "cancelado";
  // Nota fiscal cancelada ou rejeitada devolve o pedido para "Pendentes"
  // (a nota cancelada continua listada na coluna "Cancelados").
  if (
    sale?.invoice_canceled ||
    isCanceledInvoiceStatus(sale?.spedy_invoice_status) ||
    isRejectedInvoiceStatus(sale?.spedy_invoice_status)
  ) {
    return "pendente";
  }
  if (hasAuthorizedInvoice(sale)) return "nf_emitida";
  if (stage === "nf_emitida") return "nf_emitida";
  if (lavajatoStatus && normalizeLavajatoStatus(lavajatoStatus) === "cancelado") return "cancelado";
  return "pendente";
};

/** Ação rápida do cartão: em "Pendentes" a única ação é emitir a nota fiscal. */
export const NEXT_STATUS: Partial<Record<KanbanStatus, { status: KanbanStatus; label: string }>> = {
  pendente: { status: "nf_emitida", label: "Emitir NF" },
};

/**
 * Próxima etapa do cartão. Em "Pendentes" retorna "Emitir NF" (abre o diálogo
 * fiscal); nas demais colunas não há avanço manual.
 */
export const getNextStatus = (
  status: KanbanStatus,
  _hasLavajato = true,
  _isLavajatoOrder = false,
): { status: KanbanStatus; label: string } | undefined => NEXT_STATUS[status];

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

const formatDateBR = (iso?: string | null): string => {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit", year: "numeric" });
};

/** Descrição textual do veículo da lavagem (ex.: "Duster Branco"). */
export const describeVehicle = (group: KanbanOrderGroup): string => {
  const v: KanbanVehicleInfo = group.vehicle || {};
  const parts = [v.marca, v.modelo, v.cor]
    .map((p) => String(p || "").trim())
    .filter(Boolean);
  if (v.ano) parts.push(String(v.ano));
  if (parts.length === 0 && v.tipo) parts.push(String(v.tipo));
  return parts.join(" ");
};

/**
 * Monta a descrição da NFS-e com um item por linha, trazendo placa, veículo,
 * data, lavagem/serviço e valor de cada item.
 */
export const buildServiceInvoiceDescription = (groups: KanbanOrderGroup[]): string => {
  const lines: string[] = [];
  (groups || []).forEach((group) => {
    const items = group.items || [];
    const placa = String(group.placa || "").trim();
    const veiculo = describeVehicle(group);
    const data = formatDateBR(group.date);
    const isLav =
      group.origem === "lavajato" ||
      group.tipo_venda === "lava-jato" ||
      !!placa ||
      !!veiculo;
    const details: string[] = [];
    if (placa) details.push(`Placa: ${placa}`);
    if (veiculo) details.push(`Veículo: ${veiculo}`);
    if (data && (isLav || details.length > 0)) details.push(`Data: ${data}`);
    const suffix = details.length > 0 ? ` — ${details.join(" | ")}` : "";

    if (items.length === 0) {
      lines.push(
        `${isLav ? "Lavagem" : "Serviço"}${suffix} — Valor: ${formatBRL(group.totalPrice)}`,
      );
      return;
    }
    items.forEach((it: any) => {
      const nome = it.produto_nome || it.nome || (isLav ? "Lavagem" : "Serviço");
      const qtd = toNumber(it.quantidade || 1);
      const valor = toNumber(it.preco_total ?? it.preco_unitario);
      const qtyPrefix = qtd > 1 ? `${qtd}x ` : "";
      lines.push(`${qtyPrefix}${nome}${suffix} — Valor: ${formatBRL(valor)}`);
    });
  });
  return lines.join("\n");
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
      const nextStatus = normalizeStoreOrderStatus(order);
      if (STATUS_PRIORITY[nextStatus] > STATUS_PRIORITY[lastGroup.status]) {
        lastGroup.status = nextStatus;
      }
      if (order.nota_fiscal_numero && !lastGroup.nota_fiscal_numero) {
        lastGroup.nota_fiscal_numero = order.nota_fiscal_numero;
      }
      if (order.nota_fiscal_url && !lastGroup.nota_fiscal_url) {
        lastGroup.nota_fiscal_url = order.nota_fiscal_url;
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
      status: normalizeStoreOrderStatus(order),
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
      vehicle: lav?.vehicle || null,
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
      contract_id: sale.contract_id || lav?.contract_id || null,
      contract_number: sale.contract_number || lav?.contract_number || null,
      contract_title: sale.contract_title || lav?.contract_title || null,
      issuer_company_id: sale.contract_company_id || lav?.contract_company_id || null,
      issuer_company_name: sale.contract_company_name || lav?.contract_company_name || null,
      contract_counterparty_name: sale.contract_counterparty_name || lav?.contract_counterparty_name || null,
      contract_counterparty_document: sale.contract_counterparty_document || lav?.contract_counterparty_document || null,
      contract_customer_id: sale.contract_customer_id || lav?.contract_customer_id || null,
      contract_tomador: sale.contract_tomador || lav?.contract_tomador || null,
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
      vehicle: order.vehicle || null,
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
        normalizeLavajatoStatus(order.status) === "cancelado"
          ? "cancelado"
          : order.invoice_canceled === true
            ? "pendente"
            : order.nota_fiscal_numero || order.nota_fiscal_url
              ? "nf_emitida"
              : "pendente",
      forma_pagamento: order.forma_pagamento || order.forma_pagamento_prevista || null,
      forma_entrega: "retirada",
      observacao: order.observacoes || null,
      comprovante_url: order.comprovante_url || null,
      nota_fiscal_url: order.nota_fiscal_url || null,
      nota_fiscal_numero: order.nota_fiscal_numero || null,
      nota_fiscal_chave: order.nota_fiscal_chave || null,
      spedy_invoice_status: order.invoice_canceled === true ? "canceled" : null,
      invoice_canceled: order.invoice_canceled === true,
      vendedor: null,
      pago: order.pago ?? null,
      payment_status: order.pagamento_status || null,
      contract_id: order.contract_id || null,
      contract_number: order.contract_number || null,
      contract_title: order.contract_title || null,
      issuer_company_id: order.contract_company_id || null,
      issuer_company_name: order.contract_company_name || null,
      contract_counterparty_name: order.contract_counterparty_name || null,
      contract_counterparty_document: order.contract_counterparty_document || null,
      contract_customer_id: order.contract_customer_id || null,
      contract_tomador: order.contract_tomador || null,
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

/**
 * Intervalo ISO (UTC) que cobre o mês/competência informado no fuso local,
 * usado para filtrar as consultas no banco (ex.: "2026-11" →
 * 2026-11-01T03:00:00.000Z até 2026-12-01T02:59:59.999Z em Brasília).
 */
export const monthRangeBounds = (monthKey?: string | null): { start: string; end: string } | null => {
  const key = String(monthKey || "");
  if (!/^\d{4}-\d{2}$/.test(key)) return null;
  const [y, m] = key.split("-").map((n) => Number(n));
  if (!y || !m || m < 1 || m > 12) return null;
  const start = new Date(y, m - 1, 1, 0, 0, 0, 0);
  const end = new Date(y, m, 0, 23, 59, 59, 999);
  return { start: start.toISOString(), end: end.toISOString() };
};

/** Últimos N meses corridos (YYYY-MM), do mais recente para o mais antigo. */
export const recentMonthKeys = (count = 24, reference: Date = new Date()): string[] => {
  const keys: string[] = [];
  for (let i = 0; i < count; i += 1) {
    const d = new Date(reference.getFullYear(), reference.getMonth() - i, 1);
    keys.push(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`);
  }
  return keys;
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

export interface ContractFilterOption {
  key: string;
  label: string;
  company: string | null;
  count: number;
}

/** Chave estável do contrato comercial vinculado ao pedido (vazia quando não há contrato). */
export const groupContractFilterKey = (group: KanbanOrderGroup): string =>
  group.contract_id ? `contract:${group.contract_id}` : "";

/** Rótulo do contrato: número + título (ou contraparte). */
export const groupContractLabel = (group: KanbanOrderGroup): string => {
  const numero = group.contract_number || "Contrato";
  const titulo = group.contract_title || group.contract_counterparty_name || "";
  return titulo ? `${numero} · ${titulo}` : numero;
};

/** Lista de contratos (com contagem de pedidos) para o filtro do Kanban. */
export const buildContractOptions = (groups: KanbanOrderGroup[]): ContractFilterOption[] => {
  const map = new Map<string, ContractFilterOption>();
  groups.forEach((group) => {
    const key = groupContractFilterKey(group);
    if (!key) return;
    const existing = map.get(key);
    if (existing) existing.count += 1;
    else
      map.set(key, {
        key,
        label: groupContractLabel(group),
        company: group.issuer_company_name || null,
        count: 1,
      });
  });
  return Array.from(map.values()).sort((a, b) =>
    a.label.localeCompare(b.label, "pt-BR", { sensitivity: "base" }),
  );
};

/**
 * Filtro por período em dias corridos: "todos", "hoje", "7", "30", "90" ou
 * "custom" (intervalo personalizado em AAAA-MM-DD).
 */
export const groupMatchesDateFilter = (
  group: KanbanOrderGroup,
  daysFilter: string,
  customFrom?: string,
  customTo?: string,
): boolean => {
  if (!daysFilter || daysFilter === "todos") return true;
  const date = new Date(group.date);
  if (Number.isNaN(date.getTime())) return false;
  const now = new Date();
  if (daysFilter === "hoje") {
    return (
      date.getFullYear() === now.getFullYear() &&
      date.getMonth() === now.getMonth() &&
      date.getDate() === now.getDate()
    );
  }
  if (daysFilter === "custom") {
    const from = customFrom ? new Date(`${customFrom}T00:00:00`) : null;
    const to = customTo ? new Date(`${customTo}T23:59:59.999`) : null;
    if (from && !Number.isNaN(from.getTime()) && date < from) return false;
    if (to && !Number.isNaN(to.getTime()) && date > to) return false;
    return true;
  }
  const days = Number(daysFilter);
  if (!Number.isFinite(days) || days <= 0) return true;
  const start = new Date(now.getFullYear(), now.getMonth(), now.getDate() - (days - 1), 0, 0, 0, 0);
  return date >= start;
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
    // Contrato comercial e empresa emitente do contrato (NF sai por ela).
    group.contract_number,
    group.contract_title,
    group.issuer_company_name,
    group.contract_counterparty_name,
    group.contract_counterparty_document,
    group.contract_tomador?.nome,
    group.contract_tomador?.cpf_cnpj,
    group.contract_tomador?.razao_social,
    group.contract_tomador?.nome_fantasia,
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
  if (isRejectedInvoiceStatus(status)) return false;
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
  if (items.length === 0) return false;
  const serviceItems = items.filter((it: any) => it.service_catalog_id);
  const productItems = items.filter((it: any) => it.product_id);
  // Só é serviço quando existe item de catálogo de serviço e nenhum produto.
  // Itens sem product_id (ex.: pedido da loja sem cadastro) não viram serviço.
  return serviceItems.length > 0 && productItems.length === 0;
};

/** Elegível para emissão em lote: qualquer pedido em aberto (não cancelado) sem nota fiscal autorizada. */
export const isEligibleForBatch = (group: KanbanOrderGroup): boolean =>
  group.origem !== "fiscal_invoice" &&
  group.status !== "cancelado" &&
  !hasIssuedInvoice(group);

/** Identidade do cliente para permitir unificação em uma única nota. */
export const groupCustomerKey = (group: KanbanOrderGroup): string => {
  const tomador: any = groupTomador(group) || {};
  const doc = String(tomador?.cpf_cnpj || "").replace(/\D/g, "");
  if (doc) return `doc:${doc}`;
  if (!group.contract_id && group.customer_id) return `id:${group.customer_id}`;
  const nome = normalizeText(tomador?.nome);
  return nome ? `nome:${nome}` : "";
};

/** Identidade tolerante do cliente (documento, id do cadastro e nome) para a unificação. */
export const groupCustomerIdentity = (group: KanbanOrderGroup) => {
  // Pedido com contrato: quem figura na nota é a contraparte do contrato (tomador).
  const c: any = groupTomador(group) || {};
  const rawName = c.nome || c.razao || c.razao_social || c.nome_fantasia || c.apelido || "";
  return {
    doc: String(c.cpf_cnpj || "").replace(/\D/g, ""),
    id: group.contract_id ? "" : group.customer_id ? String(group.customer_id) : "",
    nome: normalizeText(rawName),
  };
};

const namesLikelySame = (a: string, b: string): boolean => {
  if (!a || !b) return false;
  if (a === b) return true;
  // "Edivan" x "Edivan Cutrim Ferreira": um nome é o começo do outro.
  const [short, long] = a.length <= b.length ? [a, b] : [b, a];
  return short.length >= 4 && long.startsWith(`${short} `);
};

const sameCustomerIdentity = (
  a: ReturnType<typeof groupCustomerIdentity>,
  b: ReturnType<typeof groupCustomerIdentity>,
): boolean => {
  if (a.doc && b.doc) return a.doc === b.doc;
  if (a.id && b.id) return a.id === b.id;
  if (a.nome && b.nome) return namesLikelySame(a.nome, b.nome);
  return false;
};

/**
 * Todos os pedidos selecionados são do mesmo cliente?
 * Compara documento, id do cadastro e nome — assim um cartão antigo sem
 * customer_id (só com o nome) ainda casa com o cartão do mesmo cliente que tem id.
 */
export const groupsSameCustomer = (groups: KanbanOrderGroup[]): boolean => {
  if (groups.length === 0) return false;
  const identities = groups.map(groupCustomerIdentity);
  if (identities.some((i) => !i.doc && !i.id && !i.nome)) return false;
  const first = identities[0];
  return identities.every((i) => sameCustomerIdentity(first, i));
};

/** Motivo pelo qual a unificação em 1 nota está bloqueada (ou null quando pode unificar). */
export const unifyBlockReason = (groups: KanbanOrderGroup[]): string | null => {
  if (groups.length < 2) return "Selecione pelo menos 2 pedidos para unificar em uma única nota.";
  const hasService = groups.some(isServiceGroup);
  const hasProduct = groups.some((g) => !isServiceGroup(g));
  if (hasService && hasProduct) {
    return "Não é possível unificar NFS-e (serviço) com NF-e (mercadoria).";
  }
  if (!groupsSameCustomer(groups)) {
    return "Todos os pedidos selecionados precisam ser do mesmo cliente.";
  }
  const issuerIds = Array.from(
    new Set(groups.map((g) => g.issuer_company_id).filter(Boolean) as string[]),
  );
  if (issuerIds.length > 1) {
    return "Os pedidos selecionados têm contratos de empresas diferentes — a nota precisa ser emitida por cada empresa do contrato.";
  }
  return null;
};

/**
 * Empresa emitente da nota fiscal do serviço: quando o serviço tem contrato
 * comercial vinculado, a nota é emitida pela empresa do contrato.
 */
export const groupIssuerCompanyId = (
  group: KanbanOrderGroup,
  fallback?: string | null,
): string | null => group.issuer_company_id || fallback || null;

/** Empresa emitente comum a todos os grupos (ou o fallback quando divergem). */
export const groupsIssuerCompanyId = (
  groups: KanbanOrderGroup[],
  fallback?: string | null,
): string | null => {
  const ids = Array.from(
    new Set(groups.map((g) => g.issuer_company_id).filter(Boolean) as string[]),
  );
  if (ids.length === 1) return ids[0];
  return fallback || null;
};

/**
 * Tomador da nota fiscal do pedido. Quando o pedido tem contrato comercial
 * vinculado, o tomador é a contraparte do contrato (empresa/cliente contratante),
 * e não o cliente avulso lançado na venda.
 */
export const groupTomador = (group: KanbanOrderGroup): any => {
  const base: any = group.customer || {};
  if (!group.contract_id) return base;
  const tomador = group.contract_tomador || {};
  const nome = group.contract_counterparty_name || tomador.nome || base.nome || "";
  const doc = group.contract_counterparty_document || tomador.cpf_cnpj || base.cpf_cnpj || "";
  if (!nome && !doc) return base;
  return {
    ...base,
    ...tomador,
    nome,
    cpf_cnpj: doc,
  };
};

/** Id do cadastro do tomador (contraparte do contrato quando houver contrato). */
export const groupTomadorCustomerId = (group: KanbanOrderGroup): string | null => {
  if (group.contract_id) {
    // Só usa o id quando o cadastro é de tomadores (o diálogo de NFS-e busca por esse id).
    if (group.contract_tomador?._source === "tomador" && group.contract_tomador?.id) {
      return group.contract_tomador.id;
    }
    return null;
  }
  return group.customer_id || null;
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
  customer: groupTomador(group),
  customer_id: groupTomadorCustomerId(group),
  items: group.items,
  totalPrice: group.totalPrice,
  fiscal_scenario_id: group.fiscal_scenario_id || null,
  origem_pdv: group.origem === "sale",
  origem: group.origem,
  sale_id: group.sale_id,
  lavajato_order_id: group.lavajato_order_id,
  placa: group.placa || null,
  vehicle: group.vehicle || null,
  date: group.date,
  origem_tipo: group.tipo_venda || null,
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
