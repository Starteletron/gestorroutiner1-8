/**
 * Módulo de Cotações — tipos, rótulos e utilidades compartilhadas
 * entre o PDV (montagem/conversão) e a aba de Cotações.
 */

export type QuoteStatus =
  | "rascunho"
  | "enviada"
  | "em_negociacao"
  | "aguardando_resposta"
  | "aprovada"
  | "convertida"
  | "recusada"
  | "expirada"
  | "cancelada";

export const QUOTE_STATUS_LABELS: Record<QuoteStatus, string> = {
  rascunho: "Analisando",
  enviada: "Enviada",
  em_negociacao: "Em negociação",
  aguardando_resposta: "Aguardando resposta",
  aprovada: "Aprovada pelo cliente",
  convertida: "Convertida em venda",
  recusada: "Recusada",
  expirada: "Expirada",
  cancelada: "Cancelada",
};

/** Classes de cor (tokens semânticos + utilitários neutros) por status. */
export const QUOTE_STATUS_CLASSES: Record<QuoteStatus, string> = {
  rascunho: "bg-blue-500/15 text-blue-600 dark:text-blue-300 border-blue-500/30",
  enviada: "bg-sky-500/15 text-sky-600 dark:text-sky-300 border-sky-500/30",
  em_negociacao: "bg-amber-500/15 text-amber-600 dark:text-amber-300 border-amber-500/30",
  aguardando_resposta: "bg-violet-500/15 text-violet-600 dark:text-violet-300 border-violet-500/30",
  aprovada: "bg-emerald-500/15 text-emerald-600 dark:text-emerald-300 border-emerald-500/30",
  convertida: "bg-emerald-600/20 text-emerald-700 dark:text-emerald-300 border-emerald-600/40",
  recusada: "bg-destructive/15 text-destructive border-destructive/30",
  expirada: "bg-orange-500/15 text-orange-600 dark:text-orange-300 border-orange-500/30",
  cancelada: "bg-muted text-muted-foreground border-border line-through",
};

export const QUOTE_STATUS_OPTIONS = (Object.keys(QUOTE_STATUS_LABELS) as QuoteStatus[]).map((v) => ({
  value: v,
  label: QUOTE_STATUS_LABELS[v],
}));

/** Origem do estoque de um item (empresa/filial + depósito + localização). */
export interface StockOrigin {
  company_id: string | null;
  company_name: string | null;
  branch_name: string | null;
  warehouse_id: string | null;
  warehouse_name: string | null;
  location: string | null;
  available_qty: number;
}

export interface QuoteItemDraft {
  key: string;
  product_id: string | null;
  /** Preenchido quando o item é um serviço do catálogo (`service_catalog`). */
  service_catalog_id?: string | null;
  /** true = serviço (NFS-e), false/ausente = produto (NF-e/NFC-e). */
  is_service?: boolean;
  product_name: string;
  product_code: string | null;
  sku: string | null;
  ncm: string | null;
  unit: string | null;
  description: string | null;
  quantity: number;
  unit_price: number;
  original_price: number | null;
  cost: number | null;
  discount: number;
  total: number;
  notes: string | null;
  serial_numbers: string[];
  origin: StockOrigin | null;
}

/** Item mínimo vindo da busca do PDV (produto ou serviço do catálogo). */
export interface StockSearchItemLike {
  key: string;
  name: string;
  code?: string | null;
  sku?: string | null;
  ncm?: string | null;
  unit?: string | null;
  description?: string | null;
  price?: number | null;
  cost?: number | null;
  is_service?: boolean;
  source?: "product" | "service_catalog";
  service_catalog_id?: string | null;
  origins?: StockOrigin[];
}

/**
 * Monta o item do carrinho do PDV a partir de um resultado da busca,
 * preservando a identificação de serviço (service_catalog_id) ou de produto.
 */
export function quoteItemFromStock(item: StockSearchItemLike, quantity = 1): QuoteItemDraft {
  const isService = item.source === "service_catalog" || !!item.is_service;
  const price = Number(item.price) || 0;
  return {
    key: `${item.key}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    product_id: isService ? null : item.key,
    service_catalog_id: isService ? item.service_catalog_id ?? null : null,
    is_service: isService,
    product_name: item.name,
    product_code: item.code ?? null,
    sku: item.sku ?? null,
    ncm: isService ? null : item.ncm ?? null,
    unit: item.unit ?? null,
    description: item.description ?? null,
    quantity,
    unit_price: price,
    original_price: price,
    cost: item.cost ?? null,
    discount: 0,
    total: price * quantity,
    notes: null,
    serial_numbers: [],
    origin: item.origins?.[0] ?? null,
  };
}

export interface QuoteDraft {
  /** "edicao" = editar a cotação existente no PDV; "conversao" = converter em venda. */
  mode?: "edicao" | "conversao";
  quote_id?: string | null;
  quote_number?: string | null;
  customer_id?: string | null;
  customer_name?: string | null;
  customer_document?: string | null;
  customer_phone?: string | null;
  customer_email?: string | null;
  customer_address?: string | null;
  customer_contact?: string | null;
  payment_method?: string | null;
  payment_terms?: string | null;
  delivery_time?: string | null;
  delivery_place?: string | null;
  delivery_method?: string | null;
  incoterm?: string | null;
  warranty?: string | null;
  validity_date?: string | null;
  extra_info?: string | null;
  notes?: string | null;
  discount?: number;
  freight?: number;
  other_expenses?: number;
  items: QuoteItemDraft[];
}

const DRAFT_KEY = "pdv:quote-draft";

/** Guarda a cotação a ser carregada pelo PDV (ponte entre a aba Cotações e o PDV). */
export function stashQuoteDraft(draft: QuoteDraft) {
  try {
    sessionStorage.setItem(DRAFT_KEY, JSON.stringify(draft));
  } catch {
    /* ignore */
  }
}

/** Consome (e limpa) a cotação pendente de carregamento no PDV. */
export function consumeQuoteDraft(): QuoteDraft | null {
  try {
    const raw = sessionStorage.getItem(DRAFT_KEY);
    if (!raw) return null;
    sessionStorage.removeItem(DRAFT_KEY);
    return JSON.parse(raw) as QuoteDraft;
  } catch {
    return null;
  }
}

export function formatMoney(value: number | null | undefined): string {
  return (Number(value) || 0).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
}

export function formatOrigin(origin: StockOrigin | null | undefined): string {
  if (!origin) return "—";
  return [origin.company_name, origin.warehouse_name, origin.location]
    .filter(Boolean)
    .join(" · ");
}

/**
 * Rótulo da unidade do item: informa se é Matriz ou Filial e o nome.
 * Aceita tanto um StockOrigin quanto uma linha de quote_items (source_*).
 */
export function formatUnitLabel(
  source:
    | { company_name?: string | null; branch_name?: string | null }
    | { source_company_name?: string | null; source_branch_name?: string | null }
    | null
    | undefined,
  fallback = "—",
): string {
  if (!source) return fallback;
  const s = source as any;
  const branch = s.branch_name ?? s.source_branch_name ?? null;
  const company = s.company_name ?? s.source_company_name ?? null;
  if (branch) return `Filial - ${branch}`;
  if (company) return `Matriz - ${company}`;
  return fallback;
}


/** Data de validade padrão (hoje + dias). */
export function defaultValidityDate(days = 15): string {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return d.toISOString().split("T")[0];
}
