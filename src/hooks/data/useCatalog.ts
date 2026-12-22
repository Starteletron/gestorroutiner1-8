import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { CACHE_TIMES, PRODUCT_LIST_COLUMNS, queryKeys } from "@/lib/query-keys";

/**
 * Hooks compartilhados de cadastros.
 *
 * Todos os componentes que precisam de produtos, categorias, depósitos ou
 * configurações devem usar estes hooks. Assim a mesma consulta não é executada
 * por vários componentes ao mesmo tempo — o TanStack Query serve o cache global.
 */

const sel = (s: string): string => s;

/** Busca todas as linhas em blocos de 1000 (limite padrão do PostgREST). */
async function fetchAll<T>(
  build: (from: number, to: number) => any,
  pageSize = 1000,
): Promise<T[]> {
  const out: T[] = [];
  for (let from = 0; ; from += pageSize) {
    const { data, error } = await build(from, from + pageSize - 1);
    if (error) throw error;
    const rows = (data ?? []) as T[];
    out.push(...rows);
    if (rows.length < pageSize) break;
  }
  return out;
}

export interface ProductListItem {
  id: string;
  name: string | null;
  nome_fiscal: string | null;
  sku: string | null;
  codigo_fiscal: string | null;
  barcode: string | null;
  unit: string | null;
  stock_quantity: number | null;
  min_stock: number | null;
  price: number | null;
  cost: number | null;
  active: boolean | null;
  is_service: boolean | null;
  /** Preenchido quando a linha é o espelho de um serviço do catálogo (`service_catalog`). */
  service_catalog_id?: string | null;
  category_id: string | null;
  warehouse_id: string | null;
  image_url: string | null;
}

/** Lista enxuta de produtos da empresa (somente colunas usadas em listagens). */
export function useProductsList(companyId?: string | null, enabled = true) {
  return useQuery({
    queryKey: queryKeys.products(companyId, "list"),
    enabled: !!companyId && enabled,
    staleTime: CACHE_TIMES.products,
    queryFn: async () => {
      const rows = await fetchAll<ProductListItem>((from, to) =>
        supabase
          .from("products")
          .select(sel(PRODUCT_LIST_COLUMNS))
          .eq("company_id", companyId!)
          .order("name")
          .range(from, to),
      );
      // Serviços do catálogo espelhados em `products` não entram nas listagens de
      // produtos físicos (etiquetas, unidades, estoque): eles vêm de `service_catalog`.
      return rows.filter((p) => !p.service_catalog_id);
    },
  });
}

/** Produto completo — carregado apenas ao abrir o detalhe/edição. */
export function useProductDetail(productId?: string | null, enabled = true) {
  return useQuery({
    queryKey: queryKeys.productDetail(productId),
    enabled: !!productId && enabled,
    staleTime: CACHE_TIMES.products,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("products")
        .select("*")
        .eq("id", productId!)
        .maybeSingle();
      if (error) throw error;
      return data;
    },
  });
}

export function useProductCategories(companyId?: string | null, enabled = true) {
  return useQuery({
    queryKey: queryKeys.categories(companyId),
    enabled: !!companyId && enabled,
    staleTime: CACHE_TIMES.reference,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("product_categories")
        .select("id, name, color")
        .eq("company_id", companyId!)
        .order("name");
      if (error) throw error;
      return data ?? [];
    },
  });
}

export function useWarehouses(companyId?: string | null, enabled = true) {
  return useQuery({
    queryKey: queryKeys.warehouses(companyId),
    enabled: !!companyId && enabled,
    staleTime: CACHE_TIMES.reference,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("warehouses")
        .select("id, nome, ativo, endereco")
        .eq("company_id", companyId!)
        .order("nome");
      if (error) throw error;
      return data ?? [];
    },
  });
}

/** Unidades de medida em uso pela empresa (derivadas dos produtos, sem consulta extra). */
export function useProductUnits(companyId?: string | null) {
  const { data } = useProductsList(companyId);
  const units = Array.from(
    new Set((data ?? []).map((p) => (p.unit || "").trim()).filter(Boolean)),
  ).sort();
  return units;
}

export function useCompanyConfig(companyId?: string | null, enabled = true) {
  return useQuery({
    queryKey: queryKeys.companyConfig(companyId),
    enabled: !!companyId && enabled,
    staleTime: CACHE_TIMES.config,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("companies")
        .select("id, razao_social, nome_fantasia, cnpj, configuracoes, parent_company_id")
        .eq("id", companyId!)
        .maybeSingle();
      if (error) throw error;
      return data;
    },
  });
}

/**
 * Invalidação centralizada: chame depois de qualquer alteração de estoque/produto
 * para que TODAS as telas abertas recebam o dado novo sem recarregar a página.
 */
export function useCatalogInvalidation() {
  const qc = useQueryClient();
  return {
    invalidateProducts: (companyId?: string | null) => {
      qc.invalidateQueries({ queryKey: ["products", companyId] });
      qc.invalidateQueries({ queryKey: ["product-detail"] });
      qc.invalidateQueries({ queryKey: ["pdv-services", companyId] });
      qc.invalidateQueries({ queryKey: ["pdv-stock-scope-services"] });
      qc.invalidateQueries({ queryKey: ["pdv-stock-scope-products"] });
    },
    invalidateStock: (companyId?: string | null) => {
      qc.invalidateQueries({ queryKey: ["products", companyId] });
      qc.invalidateQueries({ queryKey: ["stock-movements", companyId] });
    },
    invalidateCategories: (companyId?: string | null) =>
      qc.invalidateQueries({ queryKey: queryKeys.categories(companyId) }),
    invalidateWarehouses: (companyId?: string | null) =>
      qc.invalidateQueries({ queryKey: queryKeys.warehouses(companyId) }),
    invalidateExpeditions: (companyId?: string | null) =>
      qc.invalidateQueries({ queryKey: ["expeditions", companyId] }),
    invalidatePurchases: (companyId?: string | null) =>
      qc.invalidateQueries({ queryKey: ["purchases", companyId] }),
  };
}
