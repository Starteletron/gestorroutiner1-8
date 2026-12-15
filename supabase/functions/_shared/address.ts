/**
 * Sanitização de campos de endereço para os limites exigidos pela Spedy/SEFAZ.
 *
 * Motivo: importações antigas gravaram o telefone no campo "número" do endereço,
 * o que faz a Spedy recusar a nota com
 * "Receiver.Address.Number: The field Number must be a string with a maximum length of 10".
 */

const clean = (v: unknown) => String(v ?? "").trim();

/** Detecta valores que na verdade são telefone: "(99) 98187-1515", "99981871515", etc. */
export function looksLikePhone(value: unknown): boolean {
  const raw = clean(value);
  if (!raw) return false;
  const digits = raw.replace(/\D/g, "");
  if (digits.length >= 10) return true;
  return /^\(\d{2}\)/.test(raw);
}

export function truncate(value: unknown, max: number): string {
  return clean(value).slice(0, max);
}

/**
 * Retorna o número do endereço válido (<= 10 chars) e, quando o valor original
 * era um telefone, devolve-o em `phone` para reaproveitamento.
 */
export function sanitizeAddressNumber(value: unknown): { number: string; phone?: string } {
  const raw = clean(value);
  if (!raw) return { number: "S/N" };
  if (looksLikePhone(raw)) return { number: "S/N", phone: raw.replace(/\D/g, "") };
  const truncated = raw.slice(0, 10);
  return { number: truncated || "S/N" };
}

/** Limites máximos aceitos pela Spedy nos demais campos de endereço. */
export const ADDRESS_LIMITS = {
  street: 60,
  district: 60,
  complement: 60,
  cityName: 60,
} as const;
