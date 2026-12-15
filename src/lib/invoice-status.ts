/** Status que comprovam uma nota efetivamente autorizada ou anexada manualmente. */
const ISSUED_INVOICE_STATUSES = new Set([
  "authorized",
  "approved",
  "issued",
  "autorizada",
  "aprovada",
  "emitida",
  "concluida",
  "manual",
]);

export function isIssuedInvoiceStatus(status?: string | null): boolean {
  return ISSUED_INVOICE_STATUSES.has(String(status || "").trim().toLowerCase());
}

/** Número retornado pela Spedy só representa NF quando o status confirma a emissão. */
export function issuedSpedyInvoiceNumber(
  status?: string | null,
  number?: string | number | null,
): string | null {
  if (!isIssuedInvoiceStatus(status) || number === null || number === undefined) return null;
  const value = String(number).trim();
  return value || null;
}