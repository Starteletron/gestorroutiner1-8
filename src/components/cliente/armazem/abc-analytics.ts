import { UF_MAP } from "@/lib/br-geo";

export interface GeoRow {
  key: string;
  nome: string;
  uf: string;
  municipio?: string;
  regiao: string;
  lat?: number;
  lng?: number;
  valor: number;
  qtd: number;
  notas: number;
  clientes: number;
  ticket: number;
  part: number;
  acc: number;
  classe: "A" | "B" | "C";
}

const num = (v: any) => Number(v) || 0;

const clientOf = (exp: any): string =>
  exp?.nfe_details?.destinatario?.nome ||
  exp?.cliente_nome ||
  (exp?.observacao?.match(/Ref:\s*Separação\s+(.+)/i)?.[1] || "").trim() ||
  "Não informado";

export const ufOf = (exp: any): string => {
  const uf = String(exp?.nfe_details?.destinatario?.uf || exp?.cliente_uf || "").trim().toUpperCase();
  return uf && UF_MAP[uf] ? uf : "ND";
};

export const munOf = (exp: any): string =>
  String(exp?.nfe_details?.destinatario?.municipio || exp?.cliente_municipio || "").trim() ||
  "Não informado";


/** Soma dos itens por expedição (fallback para o valor da nota). */
export function valueByExpedition(payload: any) {
  const val: Record<string, number> = {};
  const qty: Record<string, number> = {};
  (payload?.items || []).forEach((it: any) => {
    const q = num(it.quantity);
    val[it.expedition_id] = (val[it.expedition_id] || 0) + q * num(it.valor_unitario);
    qty[it.expedition_id] = (qty[it.expedition_id] || 0) + q;
  });
  return { val, qty };
}

function classify<T extends { valor: number }>(
  list: T[],
  limA: number,
  limB: number
): (T & { part: number; acc: number; classe: "A" | "B" | "C" })[] {
  const sorted = [...list].sort((a, b) => b.valor - a.valor);
  const total = sorted.reduce((s, r) => s + Math.max(r.valor, 0), 0) || 1;
  let acc = 0;
  return sorted.map((r) => {
    const part = (Math.max(r.valor, 0) / total) * 100;
    acc += part;
    const classe: "A" | "B" | "C" = acc <= limA ? "A" : acc <= limB ? "B" : "C";
    return { ...r, part, acc, classe };
  });
}

export function buildGeoAnalysis(payload: any, limA = 80, limB = 95) {
  if (!payload) return { ufs: [] as GeoRow[], municipios: [] as GeoRow[], regioes: [] as GeoRow[], total: 0 };
  const { val, qty } = valueByExpedition(payload);

  const ufAgg: Record<string, any> = {};
  const munAgg: Record<string, any> = {};
  const regAgg: Record<string, any> = {};

  (payload.expeditions || []).forEach((exp: any) => {
    const uf = ufOf(exp);
    const info = UF_MAP[uf];
    const mun = munOf(exp);
    const cliente = clientOf(exp);
    const valor = val[exp.id] ?? num(exp?.nfe_details?.totais?.valorNF) ?? 0;
    const v = valor || num(exp.valor_nota) || num(exp.valor_venda);
    const q = qty[exp.id] || 0;
    const regiao = info?.regiao || "Não informado";

    const u = (ufAgg[uf] ||= {
      key: uf, nome: info?.nome || "Não informado", uf, regiao,
      lat: info?.lat, lng: info?.lng,
      valor: 0, qtd: 0, notasSet: new Set<string>(), clientesSet: new Set<string>(),
    });
    u.valor += v; u.qtd += q; u.notasSet.add(exp.id); u.clientesSet.add(cliente);

    const mk = `${uf}|${mun}`;
    const m = (munAgg[mk] ||= {
      key: mk, nome: mun, municipio: mun, uf, regiao,
      lat: info?.lat, lng: info?.lng,
      valor: 0, qtd: 0, notasSet: new Set<string>(), clientesSet: new Set<string>(),
    });
    m.valor += v; m.qtd += q; m.notasSet.add(exp.id); m.clientesSet.add(cliente);

    const r = (regAgg[regiao] ||= {
      key: regiao, nome: regiao, uf: "", regiao,
      valor: 0, qtd: 0, notasSet: new Set<string>(), clientesSet: new Set<string>(),
    });
    r.valor += v; r.qtd += q; r.notasSet.add(exp.id); r.clientesSet.add(cliente);
  });

  const finish = (agg: Record<string, any>): GeoRow[] =>
    classify(
      Object.values(agg).map((a: any) => ({
        ...a,
        notas: a.notasSet.size,
        clientes: a.clientesSet.size,
        ticket: a.notasSet.size ? a.valor / a.notasSet.size : 0,
      })),
      limA,
      limB
    ) as GeoRow[];

  const ufs = finish(ufAgg);
  return {
    ufs,
    municipios: finish(munAgg),
    regioes: finish(regAgg),
    total: ufs.reduce((s, r) => s + r.valor, 0),
  };
}

export interface TaxTotals {
  produtos: number;
  frete: number;
  seguro: number;
  desconto: number;
  outros: number;
  baseIcms: number;
  icms: number;
  st: number;
  ipi: number;
  pis: number;
  cofins: number;
  totalImpostos: number;
  valorNF: number;
  cargaPct: number;
  notasComXml: number;
}

export interface TaxUfRow extends TaxTotals {
  uf: string;
  nome: string;
  notas: number;
}

const emptyTax = (): TaxTotals => ({
  produtos: 0, frete: 0, seguro: 0, desconto: 0, outros: 0, baseIcms: 0,
  icms: 0, st: 0, ipi: 0, pis: 0, cofins: 0, totalImpostos: 0,
  valorNF: 0, cargaPct: 0, notasComXml: 0,
});

const addTotais = (acc: TaxTotals, t: any, fallbackNF: number) => {
  acc.produtos += num(t?.valorProdutos);
  acc.frete += num(t?.valorFrete);
  acc.seguro += num(t?.valorSeguro);
  acc.desconto += num(t?.valorDesconto);
  acc.outros += num(t?.valorOutros);
  acc.baseIcms += num(t?.baseICMS);
  acc.icms += num(t?.valorICMS);
  acc.st += num(t?.valorST ?? t?.valorICMSST);
  acc.ipi += num(t?.valorIPI);
  acc.pis += num(t?.valorPIS);
  acc.cofins += num(t?.valorCOFINS);
  acc.valorNF += num(t?.valorNF) || fallbackNF;
  if (t) acc.notasComXml += 1;
};

const finalizeTax = (acc: TaxTotals): TaxTotals => {
  acc.totalImpostos = acc.icms + acc.st + acc.ipi + acc.pis + acc.cofins;
  acc.cargaPct = acc.valorNF > 0 ? (acc.totalImpostos / acc.valorNF) * 100 : 0;
  return acc;
};

export function buildTaxAnalysis(payload: any) {
  const totals = emptyTax();
  const byUf: Record<string, any> = {};
  const byMes: Record<string, any> = {};
  if (!payload) return { totals, byUf: [] as TaxUfRow[], byMes: [] as any[] };

  const { val } = valueByExpedition(payload);

  (payload.expeditions || []).forEach((exp: any) => {
    const t = exp?.nfe_details?.totais;
    const fallback = num(exp.valor_nota) || val[exp.id] || 0;
    addTotais(totals, t, fallback);

    const uf = ufOf(exp);
    const u = (byUf[uf] ||= { uf, nome: UF_MAP[uf]?.nome || "Não informado", notas: 0, ...emptyTax() });
    u.notas += 1;
    addTotais(u, t, fallback);

    const d = exp?.nfe_details?.data_emissao || exp.data_venda || exp.created_at;
    const dt = d ? new Date(d) : null;
    const mk = dt && !isNaN(dt.getTime())
      ? `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, "0")}`
      : "sem-data";
    const m = (byMes[mk] ||= { mes: mk, ...emptyTax() });
    addTotais(m, t, fallback);
  });

  finalizeTax(totals);
  const ufRows = Object.values(byUf).map((u: any) => finalizeTax(u) as TaxUfRow)
    .sort((a, b) => b.totalImpostos - a.totalImpostos);
  const mesRows = Object.values(byMes).map((m: any) => finalizeTax(m))
    .sort((a: any, b: any) => String(a.mes).localeCompare(String(b.mes)));

  return { totals, byUf: ufRows, byMes: mesRows as any[] };
}
