import { supabase } from "@/integrations/supabase/client";

/**
 * Utilitários de código de lançamento financeiro (`codigo_extrato`).
 *
 * Regras (atuais):
 * - Todo lançamento tem um CÓDIGO DE LANÇAMENTO. Ele não representa mais o
 *   código do extrato bancário.
 * - Quando não informado, o sistema gera um código ALEATÓRIO no formato
 *   `LC-XXXXXXXX` (sem caracteres ambíguos).
 * - O código é único POR EMPRESA (índice único no banco). Códigos informados
 *   manualmente que já existam recebem sufixo " (1)", " (2)", ...
 */

/** Alfabeto sem caracteres ambíguos (0/O, 1/I/L). */
const ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";

export function monthKeyFromISO(dateISO: string): string {
  const d = (dateISO || "").slice(0, 10);
  return d.slice(0, 7).replace("-", ""); // AAAAMM
}

export function monthBoundsFromISO(dateISO: string): { start: string; end: string } {
  const d = (dateISO || "").slice(0, 10);
  const [y, m] = d.split("-").map((v) => parseInt(v, 10));
  const year = Number.isFinite(y) ? y : new Date().getFullYear();
  const month = Number.isFinite(m) ? m : new Date().getMonth() + 1;
  const start = `${year}-${String(month).padStart(2, "0")}-01`;
  const lastDay = new Date(year, month, 0).getDate();
  const end = `${year}-${String(month).padStart(2, "0")}-${String(lastDay).padStart(2, "0")}`;
  return { start, end };
}

/** Gera um código aleatório `LC-XXXXXXXX`. */
export function randomLaunchCode(length = 8): string {
  const bytes = new Uint32Array(length);
  if (typeof crypto !== "undefined" && crypto.getRandomValues) {
    crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < length; i++) bytes[i] = Math.floor(Math.random() * 0xffffffff);
  }
  let out = "";
  for (let i = 0; i < length; i++) out += ALPHABET[bytes[i] % ALPHABET.length];
  return `LC-${out}`;
}

/**
 * Busca os códigos de lançamento já usados pela empresa.
 * (Mantém o nome antigo por compatibilidade; a data é ignorada porque a
 * unicidade passou a ser por empresa.)
 */
export async function fetchMonthCodes(companyId: string, _dateISO?: string): Promise<Set<string>> {
  const set = new Set<string>();
  if (!companyId) return set;

  const pageSize = 1000;
  for (let from = 0; ; from += pageSize) {
    const { data, error } = await supabase
      .from("company_financial_transactions")
      .select("codigo_extrato")
      .eq("company_id", companyId)
      .not("codigo_extrato", "is", null)
      .range(from, from + pageSize - 1);
    if (error) break;
    for (const row of data || []) {
      const code = (row as any).codigo_extrato;
      if (code) set.add(String(code));
    }
    if (!data || data.length < pageSize) break;
  }
  return set;
}

/** Alias mais explícito. */
export const fetchCompanyCodes = fetchMonthCodes;

/** Garante que o código informado seja único, adicionando (1), (2)... */
export function makeUniqueInMonth(code: string, taken: Set<string>): string {
  const base = (code || "").trim();
  if (!base) return base;
  if (!taken.has(base)) {
    taken.add(base);
    return base;
  }
  let counter = 1;
  let candidate = `${base} (${counter})`;
  while (taken.has(candidate)) {
    counter++;
    candidate = `${base} (${counter})`;
  }
  taken.add(candidate);
  return candidate;
}

/** Gera o próximo código automático (aleatório) ainda não utilizado. */
export function nextAutoCode(_dateISO: string, taken: Set<string>): string {
  let candidate = randomLaunchCode();
  let guard = 0;
  while (taken.has(candidate) && guard < 50) {
    candidate = randomLaunchCode();
    guard++;
  }
  if (taken.has(candidate)) candidate = randomLaunchCode(10);
  taken.add(candidate);
  return candidate;
}

/**
 * Resolve o código final de um lançamento: usa o informado (deduplicado)
 * ou gera um aleatório. O Set `taken` é mutado para refletir o uso.
 */
export function resolveCodeForMonth(
  rawCode: string | null | undefined,
  dateISO: string,
  taken: Set<string>
): string {
  const base = (rawCode || "").trim();
  if (base) return makeUniqueInMonth(base, taken);
  return nextAutoCode(dateISO, taken);
}

/** Versão assíncrona conveniente para um único lançamento. */
export async function resolveCodeAsync(
  companyId: string,
  rawCode: string | null | undefined,
  dateISO: string,
  excludeCode?: string | null
): Promise<string> {
  const taken = await fetchMonthCodes(companyId, dateISO);
  if (excludeCode) taken.delete(excludeCode);
  return resolveCodeForMonth(rawCode, dateISO, taken);
}
