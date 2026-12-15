import { useMemo, useState, useEffect } from "react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import { Loader2, Building2 } from "lucide-react";
import { isBundleUnit } from "@/components/cliente/UnitCombobox";
import StockReportDialog from "@/components/cliente/StockReportDialog";

interface Props {
  scopedCompanyIds: string[];
  companyNameMap: Record<string, string>;
}

const PRODUCT_COLS =
  "id, company_id, name, nome_fiscal, codigo_fiscal, sku, barcode, gtin, description, unit, price, cost, price_bronze, price_prata, price_ouro, fixed_discount_percentage, stock_quantity, min_stock, active, category_id, color_id, peso_kg, peso_liquido, peso_bruto, largura_cm, altura_cm, profundidade_cm, ncm, cfop, cest, origem, cst_icms, cst_pis, cst_cofins, aliquota_icms, aliquota_pis, aliquota_cofins, aliquota_ipi, cst_icms_st, aliquota_icms_st, mva_icms_st, reducao_bc_icms, reducao_bc_icms_st, percentual_fcp, percentual_fcp_st, cst_ibs, aliquota_ibs, cst_cbs, aliquota_cbs, codigo_beneficio_fiscal, protocolo_inicial, protocolo_final, warehouse_id, zona, corredor, prateleira, nivel_prateleira, bloco_prateleira, lado";

/** Busca todas as linhas em blocos de 1000 (limite padrão do PostgREST). */
async function fetchAll<T>(build: (from: number, to: number) => any, pageSize = 1000): Promise<T[]> {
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

/**
 * Estoque consolidado: matriz + filiais em uma única planilha.
 * Usa as mesmas fontes de quantidade do painel de estoque (saldo, composições e SNs).
 */
export default function EstoqueConsolidadoTab({ scopedCompanyIds, companyNameMap }: Props) {
  const [selectedIds, setSelectedIds] = useState<string[]>(scopedCompanyIds);
  const [mergeEqual, setMergeEqual] = useState(false);

  useEffect(() => {
    setSelectedIds(scopedCompanyIds);
  }, [scopedCompanyIds.join(",")]);

  const { data: products = [], isLoading } = useQuery({
    queryKey: ["consolidated-stock-products", scopedCompanyIds],
    enabled: scopedCompanyIds.length > 0,
    staleTime: 60 * 1000,
    queryFn: () =>
      fetchAll<any>((from, to) =>
        supabase
          .from("products")
          .select(PRODUCT_COLS)
          .in("company_id", scopedCompanyIds)
          .order("name")
          .range(from, to),
      ),
  });

  const { data: kitInstances = [] } = useQuery({
    queryKey: ["consolidated-stock-kit-instances", scopedCompanyIds],
    enabled: scopedCompanyIds.length > 0,
    staleTime: 60 * 1000,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("kit_instances")
        .select("kit_id, company_id, product_kits(product_kit_items(product_id, quantity))")
        .in("company_id", scopedCompanyIds)
        .eq("status", "montado");
      if (error) throw error;
      return data || [];
    },
  });

  const { data: kitTemplates = [] } = useQuery({
    queryKey: ["consolidated-stock-kit-templates", scopedCompanyIds],
    enabled: scopedCompanyIds.length > 0,
    staleTime: 60 * 1000,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("product_kits")
        .select("id, sku, name, company_id, product_kit_items(product_id, quantity)")
        .in("company_id", scopedCompanyIds);
      if (error) throw error;
      return data || [];
    },
  });

  const { data: serials = [] } = useQuery({
    queryKey: ["consolidated-stock-serials", scopedCompanyIds],
    enabled: scopedCompanyIds.length > 0,
    staleTime: 60 * 1000,
    queryFn: () =>
      fetchAll<any>((from, to) =>
        supabase
          .from("product_serial_numbers")
          .select("product_id, company_id, status")
          .in("company_id", scopedCompanyIds)
          .range(from, to),
      ),
  });

  const filteredProducts = useMemo(
    () => (products as any[]).filter((p) => selectedIds.includes(p.company_id)),
    [products, selectedIds],
  );

  const rawUnitNames = useMemo(() => {
    const map: Record<string, string> = {};
    (products as any[]).forEach((p) => {
      map[p.id] = companyNameMap[p.company_id] || "Unidade";
    });
    return map;
  }, [products, companyNameMap]);

  /** Quantidades em composições (kits montados + kits cadastrados como produto). */
  const rawProductsInKits = useMemo(() => {
    const map: Record<string, number> = {};
    (kitInstances as any[]).forEach((inst) => {
      if (!selectedIds.includes(inst.company_id)) return;
      const items = inst.product_kits?.product_kit_items;
      if (Array.isArray(items)) {
        items.forEach((it: any) => {
          map[it.product_id] = (map[it.product_id] || 0) + Number(it.quantity || 0);
        });
      }
    });

    const templatesByCompanySku = new Map<string, any>();
    (kitTemplates as any[]).forEach((t) => {
      if (t.sku) templatesByCompanySku.set(`${t.company_id}|${String(t.sku).trim().toUpperCase()}`, t);
    });

    filteredProducts.forEach((kp: any) => {
      if (!isBundleUnit(kp.unit) || Number(kp.stock_quantity) <= 0) return;
      const tpl = kp.sku
        ? templatesByCompanySku.get(`${kp.company_id}|${String(kp.sku).trim().toUpperCase()}`)
        : null;
      if (!tpl || !Array.isArray(tpl.product_kit_items)) return;
      const qty = Number(kp.stock_quantity);
      tpl.product_kit_items.forEach((it: any) => {
        map[it.product_id] = (map[it.product_id] || 0) + Number(it.quantity || 0) * qty;
      });
    });

    return map;
  }, [kitInstances, kitTemplates, filteredProducts, selectedIds]);

  const rawProductsWithSerials = useMemo(() => {
    const set = new Set<string>();
    (serials as any[]).forEach((s) => set.add(s.product_id));
    return set;
  }, [serials]);

  const rawSerialCounts = useMemo(() => {
    const map: Record<string, number> = {};
    (serials as any[]).forEach((s) => {
      if (s.status === "disponivel" || s.status === "em_kit") {
        map[s.product_id] = (map[s.product_id] || 0) + 1;
      }
    });
    return map;
  }, [serials]);

  /** Modo "somar produtos iguais": agrupa por código e usa o cadastro da matriz. */
  const merged = useMemo(() => {
    if (!mergeEqual) {
      return {
        products: filteredProducts,
        unitNames: rawUnitNames,
        inKits: rawProductsInKits,
        withSerials: rawProductsWithSerials,
        serialCounts: rawSerialCounts,
      };
    }

    const matrizId = scopedCompanyIds[0];
    const norm = (v: any) =>
      String(v ?? "")
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .trim()
        .toLowerCase()
        .replace(/\s+/g, " ");
    const keyOf = (p: any) =>
      norm(p.sku) || norm(p.codigo_fiscal) || norm(p.gtin) || norm(p.barcode) || `nome:${norm(p.name)}`;

    const baseByKey = new Map<string, any>();
    const baseIdByProductId: Record<string, string> = {};

    filteredProducts.forEach((p: any) => {
      const key = keyOf(p);
      const current = baseByKey.get(key);
      if (!current) {
        baseByKey.set(key, { ...p, stock_quantity: Number(p.stock_quantity || 0) });
        return;
      }
      const preferNew = current.company_id !== matrizId && p.company_id === matrizId;
      const qty = Number(current.stock_quantity || 0) + Number(p.stock_quantity || 0);
      baseByKey.set(key, preferNew ? { ...p, stock_quantity: qty } : { ...current, stock_quantity: qty });
    });

    filteredProducts.forEach((p: any) => {
      baseIdByProductId[p.id] = baseByKey.get(keyOf(p))!.id;
    });

    const products = Array.from(baseByKey.values());
    const unitNames: Record<string, string> = {};
    const inKits: Record<string, number> = {};
    const withSerials = new Set<string>();
    const serialCounts: Record<string, number> = {};

    // Quantidade por unidade (mesma regra do painel: SN disponível quando houver SN).
    const qtyByCompany: Record<string, Record<string, number>> = {};
    filteredProducts.forEach((p: any) => {
      const base = baseIdByProductId[p.id];
      if (!base) return;
      const qty = rawProductsWithSerials.has(p.id)
        ? Number(rawSerialCounts[p.id] || 0)
        : Number(p.stock_quantity || 0);
      const row = qtyByCompany[base] || (qtyByCompany[base] = {});
      row[p.company_id] = (row[p.company_id] || 0) + qty;
    });

    products.forEach((p: any) => {
      const row = qtyByCompany[p.id] || {};
      const ordered = scopedCompanyIds.filter((cid) => cid in row);
      const withQty = ordered.filter((cid) => row[cid] > 0);
      const list = withQty.length ? withQty : ordered;
      unitNames[p.id] = list
        .map((cid) => {
          const nome = companyNameMap[cid] || "Unidade";
          return withQty.length ? `${nome} (${row[cid]})` : nome;
        })
        .join(", ");
    });
    Object.entries(rawProductsInKits).forEach(([pid, qty]) => {
      const base = baseIdByProductId[pid];
      if (base) inKits[base] = (inKits[base] || 0) + Number(qty || 0);
    });
    rawProductsWithSerials.forEach((pid) => {
      const base = baseIdByProductId[pid];
      if (base) withSerials.add(base);
    });
    Object.entries(rawSerialCounts).forEach(([pid, qty]) => {
      const base = baseIdByProductId[pid];
      if (base) serialCounts[base] = (serialCounts[base] || 0) + Number(qty || 0);
    });

    return { products, unitNames, inKits, withSerials, serialCounts };
  }, [
    mergeEqual,
    filteredProducts,
    rawUnitNames,
    rawProductsInKits,
    rawProductsWithSerials,
    companyNameMap,
    rawSerialCounts,
    scopedCompanyIds,
  ]);

  const countByCompany = useMemo(() => {
    const map: Record<string, number> = {};
    (products as any[]).forEach((p) => {
      map[p.company_id] = (map[p.company_id] || 0) + 1;
    });
    return map;
  }, [products]);

  const toggle = (id: string) =>
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          <Building2 className="h-4 w-4" />
          Estoque consolidado (matriz + filiais)
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        <p className="text-sm text-muted-foreground">
          Gere uma planilha única com o estoque de todas as unidades. A coluna “Unidade” identifica a
          matriz ou filial dona de cada produto.
        </p>

        <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {scopedCompanyIds.map((id) => (
            <label
              key={id}
              className="flex items-center gap-2 rounded-lg border p-3 cursor-pointer hover:bg-muted/50"
            >
              <Checkbox checked={selectedIds.includes(id)} onCheckedChange={() => toggle(id)} />
              <span className="text-sm flex-1 truncate">{companyNameMap[id] || "Unidade"}</span>
              <span className="text-xs text-muted-foreground">{countByCompany[id] || 0} itens</span>
            </label>
          ))}
        </div>

        <div className="flex items-center gap-3 rounded-lg border p-3">
          <Switch id="merge-equal" checked={mergeEqual} onCheckedChange={setMergeEqual} />
          <Label htmlFor="merge-equal" className="text-sm cursor-pointer">
            Somar produtos iguais entre unidades (usar nome da matriz)
          </Label>
        </div>

        <div className="flex items-center gap-3 flex-wrap">
          {isLoading ? (
            <span className="flex items-center gap-2 text-sm text-muted-foreground">
              <Loader2 className="h-4 w-4 animate-spin" /> Carregando estoque das unidades...
            </span>
          ) : (
            <>
              <StockReportDialog
                products={merged.products as any}
                movements={[]}
                productsInKits={merged.inKits}
                productsWithSerials={merged.withSerials}
                serialAvailableCountByProduct={merged.serialCounts}
                unitNameByProductId={merged.unitNames}
                triggerLabel="Gerar planilha"
              />
              <span className="text-sm text-muted-foreground">
                {merged.products.length} produtos
                {mergeEqual ? " únicos" : ""} em {selectedIds.length} unidade(s)
              </span>
            </>
          )}
        </div>
      </CardContent>
    </Card>
  );
}
