// Brazilian phone validation shared by the customer form and customer list.
const VALID_DDDS = new Set([
  11,12,13,14,15,16,17,18,19,21,22,24,27,28,31,32,33,34,35,37,38,41,42,43,44,45,46,47,48,49,
  51,53,54,55,61,62,63,64,65,66,67,68,69,71,73,74,75,77,79,81,82,83,84,85,86,87,88,89,
  91,92,93,94,95,96,97,98,99,
]);

/** Returns national digits (DDD + number) or null when invalid. */
export function normalizeBrPhone(raw?: string | null): string | null {
  if (!raw) return null;
  let d = raw.replace(/\D/g, "").replace(/^0+/, "");
  if ((d.length === 12 || d.length === 13) && d.startsWith("55")) d = d.slice(2);
  if (d.length !== 10 && d.length !== 11) return null;
  if (/^(\d)\1+$/.test(d)) return null;
  if (!VALID_DDDS.has(Number(d.slice(0, 2)))) return null;
  const n = d.slice(2);
  if (d.length === 11 && n[0] !== "9") return null;
  if (d.length === 10 && !/^[2-5]/.test(n)) return null;
  return d;
}

export const isValidBrPhone = (raw?: string | null) => normalizeBrPhone(raw) !== null;

export function formatBrPhone(raw?: string | null): string {
  const d = normalizeBrPhone(raw);
  if (!d) return raw || "";
  return d.length === 11
    ? `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}`
    : `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}`;
}

export const PHONE_ERROR = "Telefone inválido. Use DDD + número, ex: (98) 98888-7777";
