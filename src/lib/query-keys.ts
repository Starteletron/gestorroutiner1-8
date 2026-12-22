// Chaves padronizadas do TanStack Query.
// Use SEMPRE estas chaves para que todos os componentes compartilhem o mesmo cache
// e para que a invalidação após uma alteração atinja todas as telas interessadas.

export const CACHE_TIMES = {
  /** Cadastros que quase não mudam: categorias, depósitos, empresas, unidades, fornecedores */
  reference: 30 * 60 * 1000, // 30 min
  /** Configurações da empresa / módulos */
  config: 60 * 60 * 1000, // 1 hora
  /** Produtos */
  products: 3 * 60 * 1000, // 3 min
  /** Dados operacionais (movimentações, expedições, compras) */
  operational: 60 * 1000, // 1 min
} as const;

export const queryKeys = {
  products: (companyId?: string | null, extra?: unknown) =>
    extra === undefined ? (["products", companyId] as const) : (["products", companyId, extra] as const),
  productDetail: (productId?: string | null) => ["product-detail", productId] as const,
  categories: (companyId?: string | null) => ["product-categories", companyId] as const,
  warehouses: (companyId?: string | null) => ["warehouses", companyId] as const,
  companies: (scopeId?: string | null) => ["companies", scopeId] as const,
  suppliers: (companyId?: string | null) => ["suppliers", companyId] as const,
  units: (companyId?: string | null) => ["product-units", companyId] as const,
  companyConfig: (companyId?: string | null) => ["company-config", companyId] as const,
  stockMovements: (companyId?: string | null, extra?: unknown) =>
    extra === undefined
      ? (["stock-movements", companyId] as const)
      : (["stock-movements", companyId, extra] as const),
  expeditions: (companyId?: string | null, extra?: unknown) =>
    extra === undefined ? (["expeditions", companyId] as const) : (["expeditions", companyId, extra] as const),
  purchases: (companyId?: string | null, extra?: unknown) =>
    extra === undefined ? (["purchases", companyId] as const) : (["purchases", companyId, extra] as const),
} as const;

/** Colunas mínimas para listagens de produtos (evita SELECT * com 70+ colunas). */
export const PRODUCT_LIST_COLUMNS =
  "id, name, nome_fiscal, sku, codigo_fiscal, barcode, unit, stock_quantity, min_stock, price, cost, active, is_service, service_catalog_id, category_id, warehouse_id, image_url";

