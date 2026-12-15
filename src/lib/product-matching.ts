/**
 * Regras de vinculação automática de itens de NF-e a produtos do estoque.
 *
 * Lógica (na ordem, sempre determinística — nunca "parecida por acaso"):
 *  1) descrição exata                            → products.nome_fiscal ou products.name
 *  2) descrição com as MESMAS palavras em qualquer ordem (permutação)
 *  3) descrição contida (todas as palavras do item existem no produto, ou
 *     todas as palavras do produto existem no item) — só se for único
 *  4) EAN / código de barras                     → products.barcode
 *  5) SKU                                        → products.sku
 *  6) código fiscal do produto (cProd da NF-e)   → products.codigo_fiscal  (ÚLTIMO)
 *
 * Garantias importantes:
 *  - chaves vazias/placeholder ("", "0", "-", "SEM GTIN") NUNCA casam;
 *  - se mais de um produto do estoque compartilha a mesma chave, o vínculo é
 *    considerado AMBÍGUO e não é sugerido automaticamente;
 *  - um mesmo produto não é sugerido para dois itens diferentes da mesma nota
 *    (evita "produtos repetidos"), exceto quando os itens têm exatamente o
 *    mesmo código na nota.
 */

export type MatchBy = "codigo_fiscal" | "sku" | "barcode" | "nome" | "nome_palavras" | "manual";


export interface MatchableProduct {
  id: string;
  name: string;
  sku?: string | null;
  barcode?: string | null;
  codigo_fiscal?: string | null;
  nome_fiscal?: string | null;
  [k: string]: any;
}

export interface MatchableItem {
  codigo?: string | null;
  descricao?: string | null;
  ean?: string | null;
}

export interface MatchResult {
  product: MatchableProduct | null;
  matchBy: MatchBy | null;
  /** true quando havia mais de um candidato para a mesma chave */
  ambiguous: boolean;
}

const PLACEHOLDERS = new Set([
  "",
  "0",
  "00",
  "000",
  "-",
  "--",
  "n/a",
  "na",
  "sem gtin",
  "semgtin",
  "sem ean",
  "null",
  "undefined",
]);

export const normKey = (v?: string | null) =>
  (v ?? "")
    .toString()
    .trim()
    .toLowerCase()
    .replace(/\s+/g, " ");

const isUsable = (v: string) => v.length >= 2 && !PLACEHOLDERS.has(v);

type Index = Map<string, MatchableProduct[]>;

export interface ProductIndex {
  codigo_fiscal: Index;
  sku: Index;
  barcode: Index;
  nome: Index;
  /** palavras ordenadas (permutação) → produtos */
  palavras: Index;
  /** lista para comparação por continência de palavras */
  tokenList: Array<{ product: MatchableProduct; tokens: Set<string> }>;
}

const push = (idx: Index, key: string, p: MatchableProduct) => {
  if (!isUsable(key)) return;
  const arr = idx.get(key);
  if (arr) {
    if (!arr.some((x) => x.id === p.id)) arr.push(p);
  } else {
    idx.set(key, [p]);
  }
};

/** Palavras significativas de uma descrição (sem pontuação, sem duplicadas). */
export const tokenize = (v?: string | null): string[] => {
  const base = normKey(v)
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
  if (!base) return [];
  return Array.from(new Set(base.split(" ").filter((t) => t.length >= 2)));
};

const tokenKey = (tokens: string[]) => [...tokens].sort().join(" ");

const isSubset = (a: Set<string>, b: Set<string>) => {
  for (const t of a) if (!b.has(t)) return false;
  return true;
};

export function buildProductIndex(products: MatchableProduct[]): ProductIndex {
  const index: ProductIndex = {
    codigo_fiscal: new Map(),
    sku: new Map(),
    barcode: new Map(),
    nome: new Map(),
    palavras: new Map(),
    tokenList: [],
  };
  for (const p of products) {
    push(index.codigo_fiscal, normKey(p.codigo_fiscal), p);
    push(index.sku, normKey(p.sku), p);
    push(index.barcode, normKey(p.barcode), p);
    push(index.nome, normKey(p.nome_fiscal), p);
    push(index.nome, normKey(p.name), p);

    const all = new Set<string>();
    for (const src of [p.nome_fiscal, p.name]) {
      const tk = tokenize(src);
      if (tk.length === 0) continue;
      tk.forEach((t) => all.add(t));
      push(index.palavras, tokenKey(tk), p);
    }
    if (all.size > 0) index.tokenList.push({ product: p, tokens: all });
  }
  return index;
}

function lookup(idx: Index, key: string): { product: MatchableProduct | null; ambiguous: boolean } {
  if (!isUsable(key)) return { product: null, ambiguous: false };
  const found = idx.get(key);
  if (!found || found.length === 0) return { product: null, ambiguous: false };
  if (found.length > 1) return { product: null, ambiguous: true };
  return { product: found[0], ambiguous: false };
}

/** Busca por continência de palavras (item ⊆ produto ou produto ⊆ item). */
function lookupByTokens(
  index: ProductIndex,
  tokens: string[],
): { product: MatchableProduct | null; ambiguous: boolean } {
  if (tokens.length < 2) return { product: null, ambiguous: false };
  const set = new Set(tokens);
  const candidates = index.tokenList.filter(
    (e) => isSubset(set, e.tokens) || isSubset(e.tokens, set),
  );
  if (candidates.length === 0) return { product: null, ambiguous: false };
  if (candidates.length > 1) {
    // desempate: menor diferença de tamanho de vocabulário
    const scored = candidates
      .map((c) => ({ c, diff: Math.abs(c.tokens.size - set.size) }))
      .sort((a, b) => a.diff - b.diff);
    if (scored[0].diff === scored[1].diff) return { product: null, ambiguous: true };
    return { product: scored[0].c.product, ambiguous: false };
  }
  return { product: candidates[0].product, ambiguous: false };
}

/** Casa UM item contra o índice, sem considerar os demais itens da nota. */
export function matchItem(item: MatchableItem, index: ProductIndex): MatchResult {
  const cod = normKey(item.codigo);
  const ean = normKey(item.ean);
  const desc = normKey(item.descricao);
  const descTokens = tokenize(item.descricao);

  let ambiguous = false;

  // 1) descrição exata
  const exact = lookup(index.nome, desc);
  if (exact.product) return { product: exact.product, matchBy: "nome", ambiguous: false };
  if (exact.ambiguous) ambiguous = true;

  // 2) mesmas palavras em qualquer ordem
  if (descTokens.length > 0) {
    const perm = lookup(index.palavras, tokenKey(descTokens));
    if (perm.product) return { product: perm.product, matchBy: "nome_palavras", ambiguous: false };
    if (perm.ambiguous) ambiguous = true;

    // 3) continência de palavras
    const contained = lookupByTokens(index, descTokens);
    if (contained.product)
      return { product: contained.product, matchBy: "nome_palavras", ambiguous: false };
    if (contained.ambiguous) ambiguous = true;
  }

  // 4..6) por último, os códigos: EAN → SKU → código fiscal
  const steps: Array<[MatchBy, Index, string]> = [
    ["barcode", index.barcode, ean || cod],
    ["sku", index.sku, cod],
    ["codigo_fiscal", index.codigo_fiscal, cod],
  ];
  for (const [matchBy, idx, key] of steps) {
    const r = lookup(idx, key);
    if (r.product) return { product: r.product, matchBy, ambiguous: false };
    if (r.ambiguous) ambiguous = true;
  }

  return { product: null, matchBy: null, ambiguous };
}


/**
 * Casa uma lista de itens (uma nota) garantindo que um mesmo produto do estoque
 * não seja sugerido para itens distintos.
 */
export function matchItems<T extends MatchableItem>(items: T[], index: ProductIndex): MatchResult[] {
  const results = items.map((it) => matchItem(it, index));
  const usedBy = new Map<string, number>(); // productId -> índice do item que ficou com ele

  results.forEach((res, i) => {
    if (!res.product) return;
    const prev = usedBy.get(res.product.id);
    if (prev === undefined) {
      usedBy.set(res.product.id, i);
      return;
    }
    // mesmo produto sugerido duas vezes: só é aceitável se os itens forem
    // realmente o mesmo produto na nota (mesmo código ou mesma descrição)
    const a = items[prev];
    const b = items[i];
    const sameCode = isUsable(normKey(a.codigo)) && normKey(a.codigo) === normKey(b.codigo);
    const sameDesc = isUsable(normKey(a.descricao)) && normKey(a.descricao) === normKey(b.descricao);
    if (!sameCode && !sameDesc) {
      results[i] = { product: null, matchBy: null, ambiguous: true };
    }
  });

  return results;
}

/** Carrega TODOS os produtos (contorna o limite de 1000 linhas do PostgREST). */
export async function fetchAllProducts(
  supabase: any,
  companyIds: string[],
  columns = "id, name, sku, barcode, ncm, company_id, codigo_fiscal, nome_fiscal",
): Promise<MatchableProduct[]> {
  const out: MatchableProduct[] = [];
  const pageSize = 1000;
  for (let from = 0; ; from += pageSize) {
    const { data, error } = await supabase
      .from("products")
      .select(columns)
      .in("company_id", companyIds)
      .eq("active", true)
      .order("name")
      .range(from, from + pageSize - 1);
    if (error) throw error;
    const rows = (data || []) as MatchableProduct[];
    out.push(...rows);
    if (rows.length < pageSize) break;
  }
  return out;
}
