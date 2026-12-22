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

/** Serviço pode ser vendido no PDV? (ativo + módulo Vendas / PDV habilitado) */
export function isServiceEnabledForPdv(service: Partial<ServiceCatalogRow> | null | undefined): boolean {
  if (!service) return false;
  if (service.active === false) return false;
  const mods = Array.isArray(service.modules) ? service.modules : [];
  return mods.includes(PDV_SERVICE_MODULE);
}

/** Preço do serviço no PDV: preço padrão e, na falta dele, o valor sugerido. */
export function servicePrice(service: Partial<ServiceCatalogRow>): number {
  const price = service.default_price ?? service.suggested_amount ?? 0;
  return Number(price) || 0;
}

/** Texto pesquisável de um serviço (nome, descrição, código, categoria, códigos fiscais). */
export function serviceHaystack(service: Partial<ServiceCatalogRow>): string {
  return [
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
    .join(" ")
    .toLowerCase();
}

/** Todos os tokens do termo precisam existir no serviço (busca por parte do nome, código etc.). */
export function serviceMatchesTerm(service: Partial<ServiceCatalogRow>, term: string): boolean {
  const q = term.trim().toLowerCase();
  if (!q) return false;
  const tokens = q.split(/\s+/).filter(Boolean);
  const haystack = serviceHaystack(service);
  return tokens.every((t) => haystack.includes(t));
}

/** Pontuação de relevância (mesma lógica usada para produtos). */
export function serviceSearchScore(service: Partial<ServiceCatalogRow>, term: string): number {
  const q = term.trim().toLowerCase();
  const code = String(service.code || "").trim().toLowerCase();
  const name = String(service.name || "").trim().toLowerCase();
  let score = 0;
  if (code && code === q) score += 100;
  if (name.startsWith(q)) score += 50;
  if (name.includes(q)) score += 20;
  return score;
}
