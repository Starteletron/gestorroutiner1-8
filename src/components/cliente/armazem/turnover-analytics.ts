import { UF_MAP } from "@/lib/br-geo";

export interface StockTurnoverRow {
  key: string;
  sku: string;
  produto: string;
  modelo: string;
  marca: string;
  categoria: string;
  unidade: string;
  periodos: Record<string, number>;
  totalVendido: number;
  totalRetornado: number;
  
  estoqueAtual: number;
  estoqueMedio: number;
  giro: number | null;
  rotatividade: string;
}

export function buildTurnoverAnalysis(
  payload: any,
  dateFrom: string,
  dateTo: string,
  limA = 80,
  limB = 95
) {
  if (!payload || !payload.items) return { rows: [], totals: {} };

  const { expeditions, items, products, returns } = payload;
  const expMap: Record<string, any> = {};
  expeditions.forEach((e: any) => { expMap[e.id] = e; });

  const agg: Record<string, any> = {};

  // Map returns by product and period
  const returnAgg: Record<string, number> = {};
  if (returns) {
    returns.forEach((ret: any) => {
      const prodId = ret.product_id;
      if (!prodId) return;
      returnAgg[prodId] = (returnAgg[prodId] || 0) + Number(ret.quantity || 0);
    });
  }

  items.forEach((it: any) => {
    const exp = expMap[it.expedition_id];
    if (!exp) return;
    
    // Identificador principal é o SKU ou product_id
    const prod = it.product_id ? products[it.product_id] : null;
    const sku = (prod?.sku || it.sku || it.product_code || "SEM-SKU").trim();
    const key = sku;

    const qty = Number(it.quantity) || 0;
    const dateStr = exp.data_venda || exp.created_at;
    const dt = new Date(dateStr);
    const periodKey = !isNaN(dt.getTime()) 
      ? `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}`
      : "S/D";

    if (!agg[key]) {
      agg[key] = {
        key,
        sku,
        productId: it.product_id,
        produto: it.product_name || prod?.name || "Produto sem nome",
        modelo: (prod as any)?.modelo || "", 
        marca: (prod as any)?.marca || "",
        categoria: prod?.product_categories?.name || "Sem categoria",
        unidade: prod?.unit || it.unidade_medida || "un",
        periodos: {},
        totalVendido: 0,
        totalRetornado: 0,
        
        estoqueAtual: Number(prod?.stock_quantity) || 0,
        custoUnit: Number(prod?.cost) || 0,
      };
    }

    agg[key].periodos[periodKey] = (agg[key].periodos[periodKey] || 0) + qty;
    agg[key].totalVendido += qty;
  });

  // Subtract returns from totals
  Object.values(agg).forEach((row: any) => {
    if (row.productId && returnAgg[row.productId]) {
      row.totalRetornado = returnAgg[row.productId];
      row.totalVendido = Math.max(0, row.totalVendido - row.totalRetornado);
    }
  });

  const rows: StockTurnoverRow[] = Object.values(agg).map((row: any) => {
    // Para Giro: Vendas / Estoque Médio
    // Sem histórico de estoque inicial, usamos estoqueAtual como base
    const estoqueMedio = row.estoqueAtual || 1; 
    const giro = row.totalVendido / estoqueMedio;
    
    return {
      ...row,
      estoqueMedio,
      giro: row.totalVendido > 0 ? giro : null,
      rotatividade: "Baixa",
    };
  });

  // Ordenar por total vendido para classificar rotatividade
  rows.sort((a, b) => b.totalVendido - a.totalVendido);
  const totalGeralVendido = rows.reduce((acc, r) => acc + r.totalVendido, 0) || 1;
  let accPct = 0;
  
  rows.forEach(r => {
    const pct = (r.totalVendido / totalGeralVendido) * 100;
    accPct += pct;
    if (accPct <= limA) r.rotatividade = "Alta";
    else if (accPct <= limB) r.rotatividade = "Média";
    else if (r.totalVendido > 0) r.rotatividade = "Baixa";
    else r.rotatividade = "Sem movimentação";
  });

  return { rows, totalGeralVendido };
}
