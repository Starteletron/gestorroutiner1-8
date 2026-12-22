/**
 * Integração do cadastro de Serviços (`service_catalog`) com o PDV / Vendas.
 *
 * Regras:
 * - Só entram no PDV serviços ATIVOS e habilitados para o módulo "vendas" (Vendas / PDV).
 * - Serviço habilitado apenas para "cotacoes" NÃO aparece no PDV.
 * - Serviço habilitado para "vendas" e "cotacoes" aparece nos dois.
 * - A pesquisa considera nome, descrição, código, categoria e códigos fiscais.
 * - Nenhum parâmetro fiscal é alterado aqui: o serviço continua sendo serviço
 *   (NFS-e), nunca é tratado como mercadoria.
 */

/** Chave do módulo "Vendas / PDV" no array `service_catalog.modules`. */
export const PDV_SERVICE_MODULE = "vendas";

/** Módulos que habilitam o serviço a aparecer no PDV / Cotações. */
export const PDV_SERVICE_MODULES = ["vendas", "pdv", "cotacoes", "area_cliente", "cliente"] as const;

/** Estoque simbólico de serviços: nunca bloqueia venda por falta de estoque. */
export const SERVICE_UNLIMITED_STOCK = 999999;

export interface ServiceCatalogRow {
  id: string;
  company_id: string;
  code?: string | null;
  name: string;
  default_description?: string | null;
  category?: string | null;
  unit?: string | null;
  default_price?: number | null;
  suggested_amount?: number | null;
  unit_cost?: number | null;
  active?: boolean | null;
  modules?: string[] | null;
  emits_nfse?: boolean | null;
  federal_service_code?: string | null;
  city_service_code?: string | null;
  nbs_code?: string | null;
  cnae_code?: string | null;
  national_taxation_code?: string | null;
}

/** Colunas lidas do catálogo de serviços (sem tocar em dados fiscais). */
export const SERVICE_CATALOG_COLS =
  "id, company_id, code, name, default_description, category, unit, default_price, suggested_amount, unit_cost, active, modules, emits_nfse, federal_service_code, city_service_code, nbs_code, cnae_code, national_taxation_code";

/**
 * Serviço pode ser vendido no PDV / Cotações?
 * Ativo e com o módulo Vendas/PDV (ou Cotações / Área do cliente) habilitado.
 * Serviço sem restrição de módulos (vazio/nulo) também é considerado disponível.
 */
export function isServiceEnabledForPdv(service: Partial<ServiceCatalogRow> | null | undefined): boolean {
  if (!service) return false;
  if (service.active === false) return false;
  const mods = Array.isArray(service.modules) ? service.modules : [];
  if (mods.length === 0) return true;
  return mods.some((m) => (PDV_SERVICE_MODULES as readonly string[]).includes(String(m)));
}

/** Item de serviço no formato consumido pela busca/carrinho do PDV. */
export interface PdvServiceItem {
  id: string;
  service_catalog_id: string;
  name: string;
  sku: string;
  barcode: null;
  price: number;
  stock_quantity: number;
  reserved_quantity: number;
  is_service: true;
  unit: string;
  tipo_item: "servico";
  description: string | null;
  category: string | null;
  category_id: null;
}

/** Normaliza um serviço do catálogo para o formato de item pesquisável do PDV. */
export function serviceToPdvItem(service: Partial<ServiceCatalogRow> & { id: string }): PdvServiceItem {
  return {
    // O id é o próprio UUID do serviço no catálogo: assim, mesmo que alguma tela
    // grave `product_id` com esse valor, o gatilho do banco move para
    // `service_catalog_id` e zera `product_id` (nunca vira produto).
    id: service.id,
    service_catalog_id: service.id,
    name: service.name || "Serviço",
    sku: service.code || `SRV-${String(service.id).slice(0, 6)}`,
    barcode: null,
    price: servicePrice(service),
    stock_quantity: SERVICE_UNLIMITED_STOCK, // Serviços não possuem limitação de estoque físico
    reserved_quantity: 0,
    is_service: true,
    unit: service.unit || "UN",
    tipo_item: "servico",
    description: service.default_description || null,
    category: service.category || null,
    category_id: null,
  };
}

/** Filtra itens de serviço já normalizados pelo termo digitado (sem acento, multi-termo). */
export function filterServiceItemsByTerm(items: PdvServiceItem[], term: string): PdvServiceItem[] {
  const q = normalizeServiceText(term).trim();
  if (!q) return [];
  const tokens = q.split(/\s+/).filter(Boolean);
  return items.filter((s) => {
    const haystack = normalizeServiceText(
      [s.name, s.sku, s.description, s.category, "servico"].filter(Boolean).join(" "),
    );
    return tokens.every((t) => haystack.includes(t));
  });
}

/**
 * Junta os resultados de produtos com os serviços do catálogo, sem duplicar
 * serviços que já tenham vindo na lista de produtos.
 */
export function mergePdvCatalog<T extends { id?: string | null; service_catalog_id?: string | null; is_service?: boolean }>(
  products: T[],
  serviceItems: PdvServiceItem[],
  term: string,
): (T | PdvServiceItem)[] {
  const existingServiceIds = new Set(
    products.map((p) => p.service_catalog_id).filter(Boolean) as string[],
  );
  const services = filterServiceItemsByTerm(serviceItems, term).filter(
    (s) => !existingServiceIds.has(s.service_catalog_id),
  );
  return [...products, ...services];
}

/** Preço do serviço no PDV: preço padrão e, na falta dele, o valor sugerido. */
export function servicePrice(service: Partial<ServiceCatalogRow>): number {
  const price = service.default_price ?? service.suggested_amount ?? 0;
  return Number(price) || 0;
}

/** Normaliza texto para busca: sem acentos, minúsculo. */
export function normalizeServiceText(value: unknown): string {
  return String(value ?? "")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase();
}

/** Texto pesquisável de um serviço (nome, descrição, código, categoria, códigos fiscais). */
export function serviceHaystack(service: Partial<ServiceCatalogRow>): string {
  return normalizeServiceText(
    [
      service.name,
      service.default_description,
      service.code,
      service.category,
      service.federal_service_code,
      service.city_service_code,
      service.nbs_code,
      service.cnae_code,
      service.national_taxation_code,
    ]
      .filter(Boolean)
      .join(" "),
  );
}

/** Todos os tokens do termo precisam existir no serviço (busca por parte do nome, código etc.). */
export function serviceMatchesTerm(service: Partial<ServiceCatalogRow>, term: string): boolean {
  const q = normalizeServiceText(term).trim();
  if (!q) return false;
  const tokens = q.split(/\s+/).filter(Boolean);
  const haystack = serviceHaystack(service);
  return tokens.every((t) => haystack.includes(t));
}

/** Pontuação de relevância (mesma lógica usada para produtos). */
export function serviceSearchScore(service: Partial<ServiceCatalogRow>, term: string): number {
  const q = normalizeServiceText(term).trim();
  const code = normalizeServiceText(service.code).trim();
  const name = normalizeServiceText(service.name).trim();
  let score = 0;
  if (code && code === q) score += 100;
  if (name.startsWith(q)) score += 50;
  if (name.includes(q)) score += 20;
  return score;
}

/** Item de carrinho do PDV (produto ou serviço). */
export interface PdvCartItemLike {
  product_id?: string | null;
  service_catalog_id?: string | null;
  is_service?: boolean;
  name?: string | null;
  product_name?: string | null;
  quantity: number;
  unit_price: number;
  total: number;
  discount?: number | null;
  serial_number?: string | null;
  source_company_id?: string | null;
}

/**
 * Monta a linha de `sale_items` para um item do carrinho do PDV.
 * Serviços gravam `product_id: null` + `service_catalog_id` (nunca baixam estoque físico).
 */
export function buildSaleItemRow(item: PdvCartItemLike, saleId: string) {
  const isService = !!item.is_service || !!item.service_catalog_id;
  const rawProductId = item.product_id ? String(item.product_id) : null;
  const serviceId =
    item.service_catalog_id ||
    (rawProductId && rawProductId.startsWith("svc-") ? rawProductId.slice(4) : null);
  return {
    sale_id: saleId,
    product_id: isService ? null : rawProductId,
    service_catalog_id: isService ? serviceId : null,
    product_name: item.name || item.product_name || (isService ? "Serviço" : "Item"),
    quantity: Number(item.quantity) || 1,
    unit_price: Number(item.unit_price) || 0,
    discount: Number(item.discount) || 0,
    total: Number(item.total) || 0,
    serial_number: isService ? null : item.serial_number || null,
    source_company_id: isService ? null : item.source_company_id || null,
  };
}

/** Item do carrinho é serviço? (não sofre bloqueio de estoque) */
export function isServiceCartItem(item: { is_service?: boolean; service_catalog_id?: string | null }): boolean {
  return !!item?.is_service || !!item?.service_catalog_id;
}
