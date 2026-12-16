// Regras do aviso de movimentação de notas fiscais da empresa na competência (tela do Fiscal).

export type MovementKind = "compras" | "vendas" | "servicos_prestados" | "servicos_tomados" | "outras";

export const MOVEMENT_KINDS: { kind: MovementKind; label: string }[] = [
  { kind: "compras", label: "Compras" },
  { kind: "vendas", label: "Vendas (comércio)" },
  { kind: "servicos_prestados", label: "Serviços prestados" },
  { kind: "servicos_tomados", label: "Serviços tomados" },
  { kind: "outras", label: "Sem classificação" },
];

export interface MovementNote { key?: string | null; kind: MovementKind; value?: number | string | null }

/** Nota capturada na SEFAZ: entrada é compra, saída é venda de comércio. */
export const sefazKind = (operation?: string | null): MovementKind =>
  operation === "ENTRADA" ? "compras" : operation === "SAIDA" ? "vendas" : "outras";

/** Nota anexada pelo escritório, classificada no próprio anexo. */
export function manualKind(tipoFiscal?: string | null, tipoOperacao?: string | null): MovementKind {
  if (tipoFiscal === "comercio") return tipoOperacao === "entrada" ? "compras" : tipoOperacao === "saida" ? "vendas" : "outras";
  if (tipoFiscal === "servico") return tipoOperacao === "entrada" ? "servicos_tomados" : tipoOperacao === "saida" ? "servicos_prestados" : "outras";
  return "outras";
}

/** Nota emitida pelo sistema: NFS-e é serviço prestado; NF-e e NFC-e são vendas. */
export const issuedKind = (invoiceType?: string | null): MovementKind =>
  invoiceType === "serviceInvoice" ? "servicos_prestados" : "vendas";

/** Canceladas, rejeitadas, denegadas e inutilizadas não contam como movimentação. */
export const countsAsMovement = (status?: string | null) => !/cancel|rejei|reject|deneg|inutiliz/i.test(status ?? "");

/** Primeiro e último instante do mês (AAAA-MM) em Brasília, para datas gravadas em UTC. */
export function monthBounds(anoMes: string) {
  const [y, m] = anoMes.split("-").map(Number);
  const next = m === 12 ? `${y + 1}-01` : `${y}-${String(m + 1).padStart(2, "0")}`;
  return { start: `${anoMes}-01T00:00:00-03:00`, end: `${next}-01T00:00:00-03:00` };
}

export type MovementSummary = { total: number; value: number; byKind: Record<MovementKind, { count: number; value: number }> };

/** Conta as notas por tipo; a mesma chave de acesso vinda de duas fontes conta uma vez só. */
export function movementSummary(notes: MovementNote[]): MovementSummary {
  const byKind = Object.fromEntries(MOVEMENT_KINDS.map((k) => [k.kind, { count: 0, value: 0 }])) as MovementSummary["byKind"];
  const seen = new Set<string>();
  let total = 0, value = 0;
  for (const n of notes) {
    const key = (n.key ?? "").replace(/\D/g, "");
    if (key.length === 44) {
      if (seen.has(key)) continue;
      seen.add(key);
    }
    const v = Number(n.value ?? 0) || 0;
    byKind[n.kind].count++;
    byKind[n.kind].value += v;
    total++;
    value += v;
  }
  return { total, value, byKind };
}
