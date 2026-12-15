import { usePersistentFilter } from "@/hooks/usePersistentFilter";
import { useState } from "react";
import { isBundleUnit } from "@/components/cliente/UnitCombobox";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { FileSpreadsheet } from "lucide-react";
import { cn } from "@/lib/utils";
import { useClientThemeClasses } from "@/hooks/useClientThemeClasses";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import * as XLSX from "xlsx";

interface Product {
  id: string;
  name: string;
  nome_fiscal?: string | null;
  codigo_fiscal?: string | null;
  sku: string | null;
  barcode: string | null;
  gtin?: string | null;
  description: string | null;
  unit: string;
  price: number;
  cost: number;
  price_bronze?: number | null;
  price_prata?: number | null;
  price_ouro?: number | null;
  fixed_discount_percentage?: number | null;
  stock_quantity: number;
  min_stock: number;
  active: boolean;
  category_id?: string | null;
  color_id?: string | null;
  peso_kg?: number | null;
  peso_liquido?: number | null;
  peso_bruto?: number | null;
  largura_cm?: number | null;
  altura_cm?: number | null;
  profundidade_cm?: number | null;
  ncm: string | null;
  cfop: string | null;
  cest: string | null;
  origem: number;
  cst_icms: string | null;
  cst_pis: string | null;
  cst_cofins: string | null;
  aliquota_icms: number;
  aliquota_pis: number;
  aliquota_cofins: number;
  aliquota_ipi: number;
  cst_icms_st?: string | null;
  aliquota_icms_st?: number | null;
  mva_icms_st?: number | null;
  reducao_bc_icms?: number | null;
  reducao_bc_icms_st?: number | null;
  percentual_fcp?: number | null;
  percentual_fcp_st?: number | null;
  cst_ibs?: string | null;
  aliquota_ibs?: number | null;
  cst_cbs?: string | null;
  aliquota_cbs?: number | null;
  codigo_beneficio_fiscal?: string | null;
  protocolo_inicial?: string | null;
  protocolo_final?: string | null;
  warehouse_id?: string | null;
  zona?: string | null;
  corredor?: string | null;
  prateleira?: string | null;
  nivel_prateleira?: string | null;
  bloco_prateleira?: string | null;
  lado?: string | null;
}

interface StockMovement {
  id: string;
  product_id: string;
  type: string;
  quantity: number;
  notes: string | null;
  created_at: string;
  products: { name: string } | null;
}

interface StockReportDialogProps {
  products: Product[] | undefined;
  movements: StockMovement[] | undefined;
  productsInKits: Record<string, number>;
  /** Produtos controlados por número de série (ids). */
  productsWithSerials?: Set<string> | string[];
  /** Quantidade de SNs disponíveis por produto (fonte usada no painel de estoque). */
  serialAvailableCountByProduct?: Record<string, number>;
  companyName?: string;
  /** Modo consolidado: nome da unidade (matriz/filial) dona de cada produto. */
  unitNameByProductId?: Record<string, string>;
  /** Rótulo do botão que abre o diálogo. */
  triggerLabel?: string;
}


const PRODUCT_COLUMNS = [
  // Identificação
  { key: "unidade", label: "Unidade (origem)" },
  { key: "name", label: "Nome interno" },
  { key: "nome_fiscal", label: "Nome fiscal" },
  { key: "codigo_fiscal", label: "Código fiscal" },
  { key: "sku", label: "SKU" },
  { key: "barcode", label: "Código de Barras / SN" },
  { key: "gtin", label: "GTIN" },
  { key: "description", label: "Descrição" },
  { key: "categoria", label: "Categoria" },
  { key: "cor", label: "Cor" },
  { key: "is_kit", label: "É composição" },
  { key: "unit", label: "Unid. medida" },
  { key: "localizacao", label: "Localização" },
  // Estoque (sempre incluídas no relatório)
  { key: "stock_quantity", label: "Qtd em unidade (un)" },
  { key: "in_kits", label: "Qtd em composição" },
  { key: "total_existente", label: "Total no sistema" },
  { key: "composicoes", label: "Composições que utilizam" },
  { key: "min_stock", label: "Estoque Mínimo" },
  { key: "qtd_serials", label: "Qtd de SNs" },


  // Preços
  { key: "price", label: "Preço de Venda" },
  { key: "cost", label: "Custo" },
  { key: "margem", label: "Margem (%)" },
  { key: "price_bronze", label: "Preço Bronze" },
  { key: "price_prata", label: "Preço Prata" },
  { key: "price_ouro", label: "Preço Ouro" },
  { key: "fixed_discount_percentage", label: "Desconto Fixo (%)" },
  { key: "stock_value", label: "Valor em Estoque (Custo)" },
  { key: "stock_sale_value", label: "Valor em Estoque (Venda)" },
  { key: "active", label: "Ativo" },
  // Logística
  { key: "peso_kg", label: "Peso (kg)" },
  { key: "peso_liquido", label: "Peso Líquido (kg)" },
  { key: "peso_bruto", label: "Peso Bruto (kg)" },
  { key: "largura_cm", label: "Largura (cm)" },
  { key: "altura_cm", label: "Altura (cm)" },
  { key: "profundidade_cm", label: "Profundidade (cm)" },
  { key: "cubagem_m3", label: "Cubagem (m³)" },
  { key: "lado", label: "Lado" },
  // Fiscal
  { key: "ncm", label: "NCM" },
  { key: "cfop", label: "CFOP" },
  { key: "cest", label: "CEST" },
  { key: "origem", label: "Origem" },
  { key: "cst_icms", label: "CST ICMS" },
  { key: "cst_pis", label: "CST PIS" },
  { key: "cst_cofins", label: "CST COFINS" },
  { key: "aliquota_icms", label: "Alíq. ICMS (%)" },
  { key: "reducao_bc_icms", label: "Red. BC ICMS (%)" },
  { key: "aliquota_pis", label: "Alíq. PIS (%)" },
  { key: "aliquota_cofins", label: "Alíq. COFINS (%)" },
  { key: "aliquota_ipi", label: "Alíq. IPI (%)" },
  { key: "cst_icms_st", label: "CST ICMS-ST" },
  { key: "aliquota_icms_st", label: "Alíq. ICMS-ST (%)" },
  { key: "mva_icms_st", label: "MVA ICMS-ST (%)" },
  { key: "reducao_bc_icms_st", label: "Red. BC ICMS-ST (%)" },
  { key: "percentual_fcp", label: "FCP (%)" },
  { key: "percentual_fcp_st", label: "FCP-ST (%)" },
  { key: "cst_ibs", label: "CST IBS" },
  { key: "aliquota_ibs", label: "Alíq. IBS (%)" },
  { key: "cst_cbs", label: "CST CBS" },
  { key: "aliquota_cbs", label: "Alíq. CBS (%)" },
  { key: "codigo_beneficio_fiscal", label: "Cód. Benefício Fiscal" },
  { key: "protocolo_inicial", label: "Protocolo Inicial" },
  { key: "protocolo_final", label: "Protocolo Final" },
  // IBPT
  { key: "ibpt_nacional", label: "IBPT Nacional (%)" },
  { key: "ibpt_importado", label: "IBPT Importado (%)" },
  { key: "ibpt_estadual", label: "IBPT Estadual (%)" },
  { key: "ibpt_municipal", label: "IBPT Municipal (%)" },
  { key: "ibpt_atualizado_em", label: "IBPT Atualizado em" },
] as const;

/** Colunas de quantidade sempre presentes na aba única de estoque. */
const ALWAYS_COLUMNS = ["stock_quantity", "in_kits", "total_existente", "composicoes"];

const PRESETS = {
  todos: ["name", "unit", "localizacao", "total_existente", "in_kits", "stock_quantity", "min_stock", "active"],
  basico: ["name", "sku", "unit", "localizacao", "total_existente", "in_kits", "stock_quantity", "min_stock"],
  financeiro: ["name", "unit", "total_existente", "in_kits", "stock_quantity", "price", "cost", "margem", "stock_value", "stock_sale_value"],
  fiscal: ["name", "nome_fiscal", "codigo_fiscal", "sku", "ncm", "cfop", "cest", "origem", "cst_icms", "cst_pis", "cst_cofins", "aliquota_icms", "aliquota_pis", "aliquota_cofins", "aliquota_ipi", "cst_icms_st", "aliquota_icms_st", "mva_icms_st", "percentual_fcp", "cst_ibs", "aliquota_ibs", "cst_cbs", "aliquota_cbs"],
  logistica: ["name", "sku", "unit", "localizacao", "total_existente", "peso_liquido", "peso_bruto", "largura_cm", "altura_cm", "profundidade_cm", "cubagem_m3", "qtd_serials"],
  ibpt: ["name", "ncm", "ibpt_nacional", "ibpt_importado", "ibpt_estadual", "ibpt_municipal", "ibpt_atualizado_em"],
  completo: PRODUCT_COLUMNS.map(c => c.key),
};


export default function StockReportDialog({ products, movements, productsInKits, productsWithSerials, serialAvailableCountByProduct, companyName, unitNameByProductId, triggerLabel }: StockReportDialogProps) {
  const { isDark, theme } = useClientThemeClasses();
  const isConsolidated = !!unitNameByProductId;
  /** Catálogo de colunas visível: "Unidade" só no modo consolidado. */
  const columnsCatalog = isConsolidated
    ? (PRODUCT_COLUMNS as readonly { key: string; label: string }[])
    : (PRODUCT_COLUMNS as readonly { key: string; label: string }[]).filter(c => c.key !== "unidade");
  const [open, setOpen] = useState(false);
  const [selectedColumns, setSelectedColumns] = useState<string[]>(PRESETS.basico);
  const [includeMovements, setIncludeMovements] = useState(false);
  const [includeSerials, setIncludeSerials] = useState(false);
  const [includeDamages, setIncludeDamages] = useState(false);

  const [onlyLowStock, setOnlyLowStock] = useState(false);
  const [hideZeroStock, setHideZeroStock] = useState(false);
  const [onlyActive, setOnlyActive] = useState(true);
  const [generating, setGenerating] = useState(false);
  const [priceMin, setPriceMin] = useState<string>("");
  const [priceMax, setPriceMax] = useState<string>("");
  const [priceExpensive, setPriceExpensive] = useState<string>("");
  const [priceCheap, setPriceCheap] = useState<string>("");
  const [limitQty, setLimitQty] = useState<string>("");
  const [sortBy, setSortBy] = usePersistentFilter<"none" | "expensive" | "cheap">("StockReportDialog:sortBy", "none");

  const toggleColumn = (key: string) => {
    setSelectedColumns(prev =>
      prev.includes(key) ? prev.filter(k => k !== key) : [...prev, key]
    );
  };

  const applyPreset = (preset: keyof typeof PRESETS) => {
    setSelectedColumns([...PRESETS[preset]]);
    if (preset === "todos") {
      setOnlyActive(false);
      setOnlyLowStock(false);
    }
  };

  const generateReport = async () => {
    if (!products || selectedColumns.length === 0) return;
    setGenerating(true);
    try {
      // Quantidades em composições: mesma fonte usada no painel de estoque
      // (kits montados + kits cadastrados como produto com saldo).
      const kitQty: Record<string, number> = { ...productsInKits };
      const inKits = (id: string) => kitQty[id] || 0;

      // Nomes das composições que utilizam cada produto + componentes ainda não
      // vinculados a um produto cadastrado (entram na mesma aba, sem planilha extra).
      const compNamesByProduct: Record<string, string[]> = {};
      interface UnlinkedRow { nome: string; sku: string; unit: string; emComposicao: number; kits: string[] }
      const unlinked = new Map<string, UnlinkedRow>();
      try {
        const { data: kitsBase } = await supabase
          .from("product_kits")
          .select("id, name, sku, product_kit_items(product_id, quantity, component_name, component_sku, component_unit)");
        const norm = (v: any) => String(v ?? "").trim().toUpperCase();
        const byKey = new Map<string, any>();
        const byId = new Map<string, any>((products || []).map(p => [p.id, p]));
        (products || []).forEach(p => {
          const anyP = p as any;
          [p.sku, anyP.codigo_fiscal, anyP.codigo, p.name].forEach(v => {
            const k = norm(v);
            if (k && !byKey.has(k)) byKey.set(k, p);
          });
        });
        (kitsBase || []).forEach((k: any) => {
          const kitProd = byKey.get(norm(k.sku)) || byKey.get(norm(k.name));
          const kitNome = kitProd?.name || k.name || "Composição";
          const qtdKits = Math.max(Number(kitProd?.stock_quantity) || 0, 0);
          const itens = k.product_kit_items || [];
          if (!itens.length) return;
          // considera apenas composições do conjunto de produtos da empresa atual
          if (!kitProd && !itens.some((it: any) => it.product_id && byId.has(it.product_id))) return;
          itens.forEach((it: any, idx: number) => {
            const qtdPorKit = Number(it.quantity) || 0;
            if (it.product_id && byId.has(it.product_id)) {
              const list = compNamesByProduct[it.product_id] || (compNamesByProduct[it.product_id] = []);
              if (!list.includes(kitNome)) list.push(kitNome);
              return;
            }
            const nome = it.component_name || "Componente";
            const sku = it.component_sku || "";
            const key = `${norm(sku) || norm(nome)}|${idx && !sku && !nome ? idx : ""}`;
            const row = unlinked.get(key) || {
              nome, sku, unit: it.component_unit || "un", emComposicao: 0, kits: [] as string[],
            };
            row.emComposicao += qtdPorKit * qtdKits;
            if (!row.kits.includes(kitNome)) row.kits.push(kitNome);
            unlinked.set(key, row);
          });
        });
      } catch { /* segue sem detalhes de composições */ }

      // Quantidade "em unidade" exatamente como no painel: produtos com SN usam a
      // contagem de SNs disponíveis; os demais usam o saldo do produto.
      const snIds = productsWithSerials instanceof Set
        ? productsWithSerials
        : new Set(productsWithSerials || []);
      const snCount = serialAvailableCountByProduct || {};
      const unitQty = (p: Product) =>
        snIds.has(p.id) ? Number(snCount[p.id] || 0) : Number(p.stock_quantity || 0);

      let filtered = [...products];
      if (onlyActive) filtered = filtered.filter(p => p.active);
      if (onlyLowStock) filtered = filtered.filter(p => unitQty(p) <= Number(p.min_stock));
      if (hideZeroStock) filtered = filtered.filter(p => (unitQty(p) + inKits(p.id)) > 0);


      const pMin = parseFloat(priceMin);
      const pMax = parseFloat(priceMax);
      const pExp = parseFloat(priceExpensive);
      const pChp = parseFloat(priceCheap);
      if (!isNaN(pMin)) filtered = filtered.filter(p => Number(p.price) >= pMin);
      if (!isNaN(pMax)) filtered = filtered.filter(p => Number(p.price) <= pMax);
      if (!isNaN(pExp)) filtered = filtered.filter(p => Number(p.price) >= pExp);
      if (!isNaN(pChp)) filtered = filtered.filter(p => Number(p.price) <= pChp);

      const unitName = (p: Product) => unitNameByProductId?.[p.id] || "";

      if (sortBy === "expensive") filtered.sort((a, b) => Number(b.price) - Number(a.price));
      else if (sortBy === "cheap") filtered.sort((a, b) => Number(a.price) - Number(b.price));
      else if (isConsolidated) {
        // Agrupa por unidade (matriz/filiais) e depois por nome do produto.
        filtered.sort(
          (a, b) =>
            unitName(a).localeCompare(unitName(b), "pt-BR") ||
            String(a.name || "").localeCompare(String(b.name || ""), "pt-BR"),
        );
      }

      const lim = parseInt(limitQty);
      if (!isNaN(lim) && lim > 0) filtered = filtered.slice(0, lim);

      // As colunas de quantidade são sempre exibidas, na ordem da definição.
      const activeKeys = new Set<string>([
        ...selectedColumns,
        ...ALWAYS_COLUMNS,
        ...(isConsolidated ? ["unidade"] : []),
      ]);
      const columnDefs = columnsCatalog.filter(c => activeKeys.has(c.key));
      const has = (k: string) => activeKeys.has(k);
      const productIds = filtered.map(p => p.id);


      // Fetch warehouse names if location column is selected
      const warehouseMap = new Map<string, string>();
      if (has("localizacao")) {
        const whIds = Array.from(new Set(filtered.map(p => p.warehouse_id).filter(Boolean))) as string[];
        if (whIds.length > 0) {
          const { data: whs } = await supabase.from("warehouses").select("id, nome").in("id", whIds);
          (whs || []).forEach((w: any) => warehouseMap.set(w.id, w.nome));
        }
      }

      // Categorias e cores
      const categoryMap = new Map<string, string>();
      if (has("categoria")) {
        const ids = Array.from(new Set(filtered.map(p => p.category_id).filter(Boolean))) as string[];
        if (ids.length > 0) {
          const { data } = await supabase.from("product_categories").select("id, name").in("id", ids);
          (data || []).forEach((c: any) => categoryMap.set(c.id, c.name));
        }
      }
      const colorMap = new Map<string, string>();
      if (has("cor")) {
        const ids = Array.from(new Set(filtered.map(p => p.color_id).filter(Boolean))) as string[];
        if (ids.length > 0) {
          const { data } = await supabase.from("product_colors").select("id, name").in("id", ids);
          (data || []).forEach((c: any) => colorMap.set(c.id, c.name));
        }
      }

      // Quantidade de números de série por produto
      const serialCount = new Map<string, number>();
      if (has("qtd_serials") && productIds.length > 0) {
        for (let i = 0; i < productIds.length; i += 200) {
          const slice = productIds.slice(i, i + 200);
          const { data } = await supabase
            .from("product_serial_numbers")
            .select("product_id")
            .in("product_id", slice);
          (data || []).forEach((s: any) => serialCount.set(s.product_id, (serialCount.get(s.product_id) || 0) + 1));
        }
      }

      // Dados IBPT (De Olho no Imposto)
      const ibptMap = new Map<string, any>();
      const wantsIbpt = ["ibpt_nacional", "ibpt_importado", "ibpt_estadual", "ibpt_municipal", "ibpt_atualizado_em"].some(has);
      if (wantsIbpt && productIds.length > 0) {
        for (let i = 0; i < productIds.length; i += 200) {
          const slice = productIds.slice(i, i + 200);
          const { data } = await supabase
            .from("product_ibpt_data")
            .select("product_id, nacional_percent, importado_percent, estadual_percent, municipal_percent, ultima_consulta_at")
            .in("product_id", slice);
          (data || []).forEach((d: any) => ibptMap.set(d.product_id, d));
        }
      }

      const buildLocation = (p: Product) => {
        const shelf = [p.corredor, p.zona, p.prateleira, p.nivel_prateleira, p.bloco_prateleira, p.lado]
          .filter((v) => v !== null && v !== undefined && String(v).trim() !== "")
          .join(", ");
        const wh = p.warehouse_id ? warehouseMap.get(p.warehouse_id) : null;
        return wh ? (shelf ? `${wh} — ${shelf}` : wh) : shelf;
      };

      const num = (v: any) => (v === null || v === undefined || v === "" ? "" : Number(v));

      const rows = filtered.map(p => {
        const row: Record<string, any> = {};
        const ibpt = ibptMap.get(p.id);
        for (const col of columnDefs) {
          switch (col.key) {
            case "unidade": row[col.label] = unitName(p); break;
            case "localizacao": row[col.label] = buildLocation(p); break;
            case "categoria": row[col.label] = p.category_id ? categoryMap.get(p.category_id) || "" : ""; break;
            case "cor": row[col.label] = p.color_id ? colorMap.get(p.color_id) || "" : ""; break;
            case "is_kit": row[col.label] = isBundleUnit(p.unit) ? "Sim" : "Não"; break;
            case "qtd_serials": row[col.label] = serialCount.get(p.id) || 0; break;
            case "stock_quantity": row[col.label] = unitQty(p); break;
            case "total_existente": row[col.label] = unitQty(p) + inKits(p.id); break;
            case "in_kits": row[col.label] = inKits(p.id); break;
            case "composicoes": row[col.label] = (compNamesByProduct[p.id] || []).join(", "); break;
            case "stock_value": row[col.label] = (unitQty(p) + inKits(p.id)) * Number(p.cost || 0); break;
            case "stock_sale_value": row[col.label] = (unitQty(p) + inKits(p.id)) * Number(p.price || 0); break;

            case "margem": {
              const price = Number(p.price || 0);
              const cost = Number(p.cost || 0);
              row[col.label] = price > 0 ? Number((((price - cost) / price) * 100).toFixed(2)) : "";
              break;
            }
            case "cubagem_m3": {
              const l = Number(p.largura_cm || 0), a = Number(p.altura_cm || 0), c = Number(p.profundidade_cm || 0);
              row[col.label] = l && a && c ? Number(((l * a * c) / 1_000_000).toFixed(4)) : "";
              break;
            }
            case "active": row[col.label] = p.active ? "Sim" : "Não"; break;
            case "ibpt_nacional": row[col.label] = num(ibpt?.nacional_percent); break;
            case "ibpt_importado": row[col.label] = num(ibpt?.importado_percent); break;
            case "ibpt_estadual": row[col.label] = num(ibpt?.estadual_percent); break;
            case "ibpt_municipal": row[col.label] = num(ibpt?.municipal_percent); break;
            case "ibpt_atualizado_em":
              row[col.label] = ibpt?.ultima_consulta_at ? new Date(ibpt.ultima_consulta_at).toLocaleDateString("pt-BR") : "";
              break;
            case "price": case "cost": case "price_bronze": case "price_prata": case "price_ouro":
            case "peso_kg": case "peso_liquido": case "peso_bruto":
            case "largura_cm": case "altura_cm": case "profundidade_cm":
            case "fixed_discount_percentage":
              row[col.label] = num((p as any)[col.key]);
              break;
            default: row[col.label] = (p as any)[col.key] ?? ""; break;
          }
        }
        return row;
      });

      // Componentes de composições ainda não vinculados a um produto cadastrado
      // entram na MESMA aba (antes viravam a planilha "Estoque Consolidado").
      const labelOf = (k: string) => PRODUCT_COLUMNS.find(c => c.key === k)?.label || k;
      const unlinkedRows = Array.from(unlinked.values())
        .filter(u => u.emComposicao > 0)
        .sort((a, b) => b.emComposicao - a.emComposicao)
        .map(u => {
          const row: Record<string, any> = {};
          for (const col of columnDefs) row[col.label] = "";
          if (has("name")) row[labelOf("name")] = `${u.nome} (não vinculado)`;
          if (has("sku")) row[labelOf("sku")] = u.sku;
          if (has("unit")) row[labelOf("unit")] = u.unit;
          if (has("is_kit")) row[labelOf("is_kit")] = "Não";
          row[labelOf("stock_quantity")] = 0;
          row[labelOf("in_kits")] = u.emComposicao;
          row[labelOf("total_existente")] = u.emComposicao;
          row[labelOf("composicoes")] = u.kits.join(", ");
          return row;
        });
      rows.push(...unlinkedRows);


      const wb = XLSX.utils.book_new();
      const ws = XLSX.utils.json_to_sheet(rows);


      // Auto-size columns
      const colWidths = columnDefs.map(col => ({
        wch: Math.max(col.label.length, ...rows.map(r => String(r[col.label] ?? "").length)) + 2,
      }));
      ws["!cols"] = colWidths;

      // Add totals row
      // Only sum aggregable quantities/values. Unit values (price, cost) must NOT be summed.
      const totalsRow: (string | number)[] = columnDefs.map(col => {
        const sumKeys = ["total_existente", "stock_quantity", "in_kits", "min_stock", "stock_value", "stock_sale_value", "qtd_serials"];
        if (sumKeys.includes(col.key)) {
          return rows.reduce((sum, r) => sum + (Number(r[col.label]) || 0), 0);
        }
        return col.key === "name" ? "TOTAL" : "";
      });
      XLSX.utils.sheet_add_aoa(ws, [totalsRow], { origin: -1 });

      XLSX.utils.book_append_sheet(wb, ws, "Estoque");

      if (includeSerials && filtered.length > 0) {
        const ids = filtered.map(p => p.id);
        const productMap = new Map(filtered.map(p => [p.id, p]));
        const snRows: Record<string, any>[] = [];
        const CHUNK = 200;
        for (let i = 0; i < ids.length; i += CHUNK) {
          const slice = ids.slice(i, i + CHUNK);
          const { data, error } = await supabase
            .from("product_serial_numbers")
            .select("product_id, serial_number, status, created_at")
            .in("product_id", slice)
            .order("product_id", { ascending: true })
            .order("serial_number", { ascending: true });
          if (error) throw error;
          (data || []).forEach((s: any) => {
            const p = productMap.get(s.product_id);
            if (!p) return;
            const statusLabel =
              s.status === "disponivel" ? "Disponível" :
              s.status === "em_kit" ? "Em Kit" :
              s.status === "vendido" ? "Vendido" :
              s.status === "avariado" ? "Avariado" :
              s.status === "uso_interno" ? "Uso Interno" :
              s.status === "emprestado" ? "Emprestado" :
              s.status || "";
            snRows.push({
              "Produto": p.name,
              "SKU": p.sku || "",
              "Serial Number": s.serial_number,
              "Status": statusLabel,
              "Cadastrado em": s.created_at ? new Date(s.created_at).toLocaleDateString("pt-BR") : "",
            });
          });
        }
        if (snRows.length > 0) {
          const wsSn = XLSX.utils.json_to_sheet(snRows);
          wsSn["!cols"] = [{ wch: 40 }, { wch: 18 }, { wch: 28 }, { wch: 14 }, { wch: 14 }];
          XLSX.utils.book_append_sheet(wb, wsSn, "SNs por Produto");
        } else {
          const wsSn = XLSX.utils.aoa_to_sheet([["Nenhum SN cadastrado para os produtos filtrados."]]);
          XLSX.utils.book_append_sheet(wb, wsSn, "SNs por Produto");
        }
      }

      if (includeDamages && filtered.length > 0) {
        const ids = filtered.map(p => p.id);
        const productMap = new Map(filtered.map(p => [p.id, p]));
        const dmgRows: Record<string, any>[] = [];
        const CHUNK = 200;
        for (let i = 0; i < ids.length; i += CHUNK) {
          const slice = ids.slice(i, i + CHUNK);
          const { data, error } = await supabase
            .from("product_damages")
            .select("product_id, motivo, descricao, status, quantidade, created_at, serial_number_id, product_serial_numbers(serial_number)")
            .in("product_id", slice)
            .order("created_at", { ascending: false });
          if (error) throw error;
          (data || []).forEach((d: any) => {
            const p = productMap.get(d.product_id);
            if (!p) return;
            const statusLabel =
              d.status === "pendente" ? "Pendente" :
              d.status === "em_analise" ? "Em Análise" :
              d.status === "reparado" ? "Reparado" :
              d.status === "descartado" ? "Descartado" :
              d.status === "substituido" ? "Substituído" :
              d.status || "";
            dmgRows.push({
              "Produto": p.name,
              "SKU": p.sku || "",
              "Serial Number": d.product_serial_numbers?.serial_number || "",
              "Quantidade": d.quantidade,
              "Motivo": d.motivo || "",
              "Descrição": d.descricao || "",
              "Status": statusLabel,
              "Registrado em": d.created_at ? new Date(d.created_at).toLocaleDateString("pt-BR") : "",
            });
          });
        }
        const wsDmg = dmgRows.length > 0
          ? XLSX.utils.json_to_sheet(dmgRows)
          : XLSX.utils.aoa_to_sheet([["Nenhuma avaria registrada para os produtos filtrados."]]);
        if (dmgRows.length > 0) {
          wsDmg["!cols"] = [{ wch: 40 }, { wch: 18 }, { wch: 28 }, { wch: 12 }, { wch: 24 }, { wch: 40 }, { wch: 14 }, { wch: 14 }];
        }
        XLSX.utils.book_append_sheet(wb, wsDmg, "Produtos com Avaria");
      }




      if (includeMovements && movements && movements.length > 0) {
        const movRows = movements.map(m => ({
          "Produto": m.products?.name || "",
          "Tipo": m.type === "entrada" ? "Entrada" : m.type === "saida" ? "Saída" : m.type === "compra" ? "Compra" : m.type === "venda" ? "Venda" : m.type === "emprestimo" ? "Empréstimo" : m.type === "devolucao_emprestimo" ? "Dev. Empréstimo" : m.type === "importacao" ? "Importação" : "Ajuste",
          "Quantidade": m.quantity,
          "Observações": m.notes || "",
          "Data": new Date(m.created_at).toLocaleDateString("pt-BR"),
        }));
        const wsMovs = XLSX.utils.json_to_sheet(movRows);
        wsMovs["!cols"] = [{ wch: 30 }, { wch: 12 }, { wch: 12 }, { wch: 40 }, { wch: 14 }];
        XLSX.utils.book_append_sheet(wb, wsMovs, "Movimentações");
      }

      const fileName = `relatorio-estoque-${new Date().toISOString().slice(0, 10)}.xlsx`;
      XLSX.writeFile(wb, fileName);
      setOpen(false);
    } catch (e: any) {
      console.error(e);
      toast.error("Erro ao gerar relatório: " + (e?.message || "desconhecido"));
    } finally {
      setGenerating(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="outline" size="sm" className={cn(isDark && "bg-[#111111] border-white/15 text-white hover:bg-[#1e3050]")}>
          <FileSpreadsheet className="h-4 w-4 mr-2" />
          {triggerLabel || "Relatório"}
        </Button>
      </DialogTrigger>
      <DialogContent className={cn("max-w-lg max-h-[85vh] overflow-y-auto", isDark && "bg-[#161b22] border-white/10")}>
        <DialogHeader>
          <DialogTitle className={theme.textPrimary}>Gerar Relatório de Estoque</DialogTitle>
        </DialogHeader>

        <div className="space-y-5">
          {/* Presets */}
          <div className="space-y-2">
            <Label className={cn("text-xs font-semibold uppercase tracking-wide", theme.textSecondary)}>Modelos</Label>
            <div className="flex flex-wrap gap-2">
              {([
                ["todos", "Todos"],
                ["basico", "Básico"],
                ["financeiro", "Financeiro"],
                ["fiscal", "Fiscal"],
                ["logistica", "Logística"],
                ["ibpt", "IBPT"],
                ["completo", "Completo"],

              ] as const).map(([key, label]) => (
                <Button
                  key={key}
                  variant="outline"
                  size="sm"
                  onClick={() => applyPreset(key)}
                  className={cn(
                    "text-xs",
                    isDark && "bg-[#111111] border-white/15 text-white hover:bg-[#1e3050]"
                  )}
                >
                  {label}
                </Button>
              ))}
            </div>
          </div>

          {/* Column selection */}
          <div className="space-y-2">
            <Label className={cn("text-xs font-semibold uppercase tracking-wide", theme.textSecondary)}>
              Colunas ({selectedColumns.length} selecionadas)
            </Label>
            <div className={cn("grid grid-cols-2 gap-x-4 gap-y-2 rounded-lg border p-3", isDark ? "border-white/10 bg-[#0d1520]" : "border-slate-200 bg-slate-50")}>
              {columnsCatalog.map(col => (
                <label key={col.key} className="flex items-center gap-2 cursor-pointer">
                  <Checkbox
                    checked={selectedColumns.includes(col.key)}
                    onCheckedChange={() => toggleColumn(col.key)}
                  />
                  <span className={cn("text-xs", theme.textPrimary)}>{col.label}</span>
                </label>
              ))}
            </div>
          </div>

          {/* Filters */}
          <div className="space-y-3">
            <Label className={cn("text-xs font-semibold uppercase tracking-wide", theme.textSecondary)}>Filtros</Label>
            <div className="flex items-center justify-between">
              <span className={cn("text-sm", theme.textPrimary)}>Apenas produtos ativos</span>
              <Switch checked={onlyActive} onCheckedChange={setOnlyActive} />
            </div>
            <div className="flex items-center justify-between">
              <span className={cn("text-sm", theme.textPrimary)}>Apenas estoque baixo</span>
              <Switch checked={onlyLowStock} onCheckedChange={setOnlyLowStock} />
            </div>
            <div className="flex items-center justify-between">
              <span className={cn("text-sm", theme.textPrimary)}>Não trazer produtos com estoque 0</span>
              <Switch checked={hideZeroStock} onCheckedChange={setHideZeroStock} />
            </div>

            <div className={cn("rounded-lg border p-3 space-y-2", isDark ? "border-white/10 bg-[#0d1520]" : "border-slate-200 bg-slate-50")}>
              <Label className={cn("text-xs font-semibold uppercase tracking-wide", theme.textSecondary)}>Filtros de preço e quantidade</Label>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <Label className={cn("text-xs", theme.textSecondary)}>Faixa mín. (R$)</Label>
                  <Input type="number" step="0.01" value={priceMin} onChange={(e) => setPriceMin(e.target.value)} placeholder="0,00" className="h-8 text-xs" />
                </div>
                <div>
                  <Label className={cn("text-xs", theme.textSecondary)}>Faixa máx. (R$)</Label>
                  <Input type="number" step="0.01" value={priceMax} onChange={(e) => setPriceMax(e.target.value)} placeholder="0,00" className="h-8 text-xs" />
                </div>
                <div>
                  <Label className={cn("text-xs", theme.textSecondary)}>Considero caro a partir de (R$)</Label>
                  <Input type="number" step="0.01" value={priceExpensive} onChange={(e) => setPriceExpensive(e.target.value)} placeholder="Ex: 500" className="h-8 text-xs" />
                </div>
                <div>
                  <Label className={cn("text-xs", theme.textSecondary)}>Considero barato até (R$)</Label>
                  <Input type="number" step="0.01" value={priceCheap} onChange={(e) => setPriceCheap(e.target.value)} placeholder="Ex: 50" className="h-8 text-xs" />
                </div>
                <div>
                  <Label className={cn("text-xs", theme.textSecondary)}>Qtd. de peças (limite)</Label>
                  <Input type="number" min="1" value={limitQty} onChange={(e) => setLimitQty(e.target.value)} placeholder="Ex: 20" className="h-8 text-xs" />
                </div>
                <div>
                  <Label className={cn("text-xs", theme.textSecondary)}>Ordenar por</Label>
                  <select
                    value={sortBy}
                    onChange={(e) => setSortBy(e.target.value as any)}
                    className={cn("w-full h-8 text-xs rounded-md border px-2", isDark ? "bg-[#111111] border-white/15 text-white" : "bg-white border-slate-300")}
                  >
                    <option value="none">Padrão</option>
                    <option value="expensive">Mais caros primeiro</option>
                    <option value="cheap">Mais baratos primeiro</option>
                  </select>
                </div>
              </div>
            </div>


            <div className="flex items-center justify-between">
              <span className={cn("text-sm", theme.textPrimary)}>Incluir aba de movimentações</span>
              <Switch checked={includeMovements} onCheckedChange={setIncludeMovements} />
            </div>
            <div className="flex items-center justify-between">
              <span className={cn("text-sm", theme.textPrimary)}>Incluir SNs por produto</span>
              <Switch checked={includeSerials} onCheckedChange={setIncludeSerials} />
            </div>
            <div className="flex items-center justify-between">
              <span className={cn("text-sm", theme.textPrimary)}>Incluir produtos com avaria</span>
              <Switch checked={includeDamages} onCheckedChange={setIncludeDamages} />
            </div>

          </div>

          <Button
            className={cn("w-full", theme.accentBg, "text-white hover:opacity-90")}
            onClick={generateReport}
            disabled={selectedColumns.length === 0 || generating}
          >
            <FileSpreadsheet className="h-4 w-4 mr-2" />
            {generating ? "Gerando..." : `Gerar Excel (${selectedColumns.length} colunas)`}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
