import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useClient } from "@/contexts/ClientContext";
import type { StockOrigin } from "@/lib/quotes";

/**
 * Busca de produtos em TODOS os estoques acessíveis:
 * matriz, filiais, depósitos/armazéns e demais empresas do grupo às quais o
 * usuário tem acesso. Cada resultado carrega a origem do estoque.
 */

export interface StockSearchOrigin extends StockOrigin {
  product_id: string;
  reserved_qty: number;
  price: number;
  cost: number | null;
}

export interface StockSearchResult {
  key: string;
  name: string;
  code: string | null;
  sku: string | null;
  ncm: string | null;
  unit: string | null;
  description: string | null;
  category_id: string | null;
  is_service: boolean;
  active: boolean;
  image_url: string | null;
  price: number;
  cost: number | null;
  totalAvailable: number;
  totalReserved: number;
  origins: StockSearchOrigin[];
  /** produto "principal" (o da origem com maior estoque) */
  primary: any;
}

async function fetchAllPages<T>(build: (from: number, to: number) => any, pageSize = 1000): Promise<T[]> {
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

const PRODUCT_COLS =
  "id, company_id, name, nome_fiscal, sku, codigo_fiscal, barcode, gtin, ncm, unit, description, price, cost, price_bronze, price_prata, price_ouro, stock_quantity, reserved_quantity, min_stock, active, is_service, category_id, warehouse_id, image_url, corredor, prateleira, nivel_prateleira, zona, lado";

export function useMultiStockProducts(enabled = true) {
  const { selectedCompany, companies } = useClient();

  // 1) Empresas acessíveis: a selecionada, suas filiais, a matriz e as irmãs.
  const { data: scopeCompanies = [] } = useQuery({
    queryKey: ["pdv-stock-scope-companies", selectedCompany?.id],
    enabled: !!selectedCompany?.id && enabled,
    staleTime: 5 * 60 * 1000,
    queryFn: async () => {
      const base = selectedCompany!;
      const ids = new Set<string>([base.id]);
      const map = new Map<string, { id: string; name: string; isBranch: boolean }>();
      map.set(base.id, {
        id: base.id,
        name: base.nome_fantasia || base.razao_social || "Empresa",
        isBranch: false,
      });

      // filiais da empresa selecionada (RPC security-definer: RLS não bloqueia)
      const { data: branches } = await (supabase as any).rpc("get_company_branches", {
        p_company_id: base.id,
      });
      (branches || []).forEach((b: any) => {
        ids.add(b.id);
        map.set(b.id, { id: b.id, name: b.nome_fantasia || b.razao_social, isBranch: true });
      });

      // matriz + irmãs (se a selecionada for filial)
      const matrizId = (base as any).matriz_id;
      if (matrizId) {
        if (!map.has(matrizId)) {
          const { data: matriz } = await supabase
            .from("companies")
            .select("id, razao_social, nome_fantasia, matriz_id")
            .eq("id", matrizId)
            .maybeSingle();
          if (matriz) {
            ids.add(matriz.id);
            map.set(matriz.id, {
              id: matriz.id,
              name: (matriz as any).nome_fantasia || (matriz as any).razao_social,
              isBranch: false,
            });
          }
        }
        const { data: siblings } = await (supabase as any).rpc("get_company_branches", {
          p_company_id: matrizId,
        });
        (siblings || []).forEach((c: any) => {
          ids.add(c.id);
          map.set(c.id, {
            id: c.id,
            name: c.nome_fantasia || c.razao_social,
            isBranch: true,
          });
        });
      }


      // demais empresas às quais o usuário tem acesso
      (companies || []).forEach((c: any) => {
        ids.add(c.id);
        if (!map.has(c.id)) {
          map.set(c.id, { id: c.id, name: c.nome_fantasia || c.razao_social, isBranch: !!c.matriz_id });
        }
      });

      return Array.from(map.values());
    },
  });

  const companyIds = useMemo(() => scopeCompanies.map((c) => c.id), [scopeCompanies]);

  // 2) Depósitos/armazéns dessas empresas
  const { data: warehouses = [] } = useQuery({
    queryKey: ["pdv-stock-scope-warehouses", companyIds],
    enabled: companyIds.length > 0 && enabled,
    staleTime: 5 * 60 * 1000,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("warehouses")
        .select("id, company_id, nome, endereco")
        .in("company_id", companyIds);
      if (error) throw error;
      return data || [];
    },
  });

  // 3) Produtos ativos de todas as empresas do escopo
  const { data: products = [], isLoading } = useQuery({
    queryKey: ["pdv-stock-scope-products", companyIds],
    enabled: companyIds.length > 0 && enabled,
    staleTime: 60 * 1000,
    queryFn: async () =>
      fetchAllPages<any>((from, to) =>
        supabase
          .from("products")
          .select(PRODUCT_COLS)
          .in("company_id", companyIds)
          .eq("active", true)
          .order("name")
          .range(from, to),
      ),
  });

  const companyMap = useMemo(() => new Map(scopeCompanies.map((c) => [c.id, c])), [scopeCompanies]);
  const warehouseMap = useMemo(() => new Map(warehouses.map((w: any) => [w.id, w])), [warehouses]);
  /** Acesso direto ao produto por id (para resolver a origem escolhida). */
  const productById = useMemo(() => new Map((products as any[]).map((p) => [p.id, p])), [products]);


  /** Produtos agrupados por identidade (SKU/código/nome) com todas as origens. */
  const grouped = useMemo<StockSearchResult[]>(() => {
    const byKey = new Map<string, StockSearchResult>();

    for (const p of products as any[]) {
      // A identidade precisa considerar o NOME também: códigos fiscais/barcodes
      // genéricos são compartilhados por produtos diferentes e agrupavam itens
      // sem relação (ex.: bateria agrupada com "peças de drone").
      const normalizedName = String(p.name || "").trim().toLowerCase().replace(/\s+/g, " ");
      const codeIdentity = String(p.sku || p.codigo_fiscal || p.barcode || "").trim().toLowerCase();
      const identity = `${codeIdentity}::${normalizedName || p.id}`;

      const comp = companyMap.get(p.company_id);
      const wh = p.warehouse_id ? (warehouseMap.get(p.warehouse_id) as any) : null;
      const location =
        [p.zona, p.corredor && `Corredor ${p.corredor}`, p.prateleira && `Prateleira ${p.prateleira}`, p.nivel_prateleira, p.lado]
          .filter(Boolean)
          .join(" · ") || null;

      const origin: StockSearchOrigin = {
        product_id: p.id,
        company_id: p.company_id,
        company_name: comp?.name || null,
        branch_name: comp?.isBranch ? comp.name : null,
        warehouse_id: p.warehouse_id || null,
        warehouse_name: wh?.nome || null,
        location,
        available_qty: Number(p.stock_quantity) || 0,
        reserved_qty: Number(p.reserved_quantity) || 0,
        price: Number(p.price) || 0,
        cost: p.cost != null ? Number(p.cost) : null,
      };

      const existing = byKey.get(identity);
      if (existing) {
        existing.origins.push(origin);
        existing.totalAvailable += origin.available_qty;
        existing.totalReserved = (existing.totalReserved || 0) + origin.reserved_qty;
        if (origin.available_qty > (existing.primary?.stock_quantity ?? -1)) {
          existing.primary = p;
        }
      } else {
        byKey.set(identity, {
          key: identity,
          name: p.name,
          code: p.codigo_fiscal || p.barcode || null,
          sku: p.sku || null,
          ncm: p.ncm || null,
          unit: p.unit || null,
          description: p.description || null,
          category_id: p.category_id || null,
          is_service: !!p.is_service,
          active: !!p.active,
          image_url: p.image_url || null,
          price: Number(p.price) || 0,
          cost: p.cost != null ? Number(p.cost) : null,
          totalAvailable: Number(p.stock_quantity) || 0,
          totalReserved: Number(p.reserved_quantity) || 0,
          origins: [origin],
          primary: p,
        });
      }
    }

    for (const item of byKey.values()) {
      item.origins.sort((a, b) => b.available_qty - a.available_qty);
    }
    return Array.from(byKey.values());
  }, [products, companyMap, warehouseMap]);

  /** Busca livre por nome, código, SKU, NCM, descrição, empresa, depósito, localização. */
  const search = useMemo(() => {
    return (term: string, limit = 40): StockSearchResult[] => {
      const q = term.trim().toLowerCase();
      if (!q) return [];
      const tokens = q.split(/\s+/).filter(Boolean);

      const scored: { item: StockSearchResult; score: number }[] = [];
      for (const item of grouped) {
        const haystack = [
          item.name,
          item.sku,
          item.code,
          item.ncm,
          item.description,
          ...item.origins.map((o) => `${o.company_name || ""} ${o.warehouse_name || ""} ${o.location || ""}`),
        ]
          .filter(Boolean)
          .join(" ")
          .toLowerCase();

        if (!tokens.every((t) => haystack.includes(t))) continue;

        let score = 0;
        if (String(item.sku || "").toLowerCase() === q) score += 100;
        if (String(item.code || "").toLowerCase() === q) score += 90;
        if (item.name.toLowerCase().startsWith(q)) score += 50;
        if (item.totalAvailable > 0) score += 10;
        scored.push({ item, score });
      }

      scored.sort((a, b) => b.score - a.score || a.item.name.localeCompare(b.item.name));
      return scored.slice(0, limit).map((s) => s.item);
    };
  }, [grouped]);

  /** Origem (unidade/depósito) de cada produto, por product_id. */
  const originByProductId = useMemo(() => {
    const map = new Map<string, StockSearchOrigin>();
    for (const item of grouped) {
      for (const o of item.origins) map.set(o.product_id, o);
    }
    return map;
  }, [grouped]);

  return { search, grouped, products, productById, originByProductId, warehouses, scopeCompanies, isLoading };
}
