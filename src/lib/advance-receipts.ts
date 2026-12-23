/** Identificação de pagamentos feitos com "Utilização de Adiantamento" no histórico de recebimentos. */
import { resolvePaymentLabel } from "@/lib/payment-methods";
import {
  formatBRL,
  formatDateBr,
  paymentLabel,
  type CustomerAdvance,
  type CustomerAdvanceUsage,
} from "@/lib/customer-advances";

export const ADVANCE_PAYMENT_CODE = "adiantamento";
export const ADVANCE_PAYMENT_LABEL = "Utilização de Adiantamento";

/** Linha do histórico de recebimentos originada do consumo de um adiantamento do cliente. */
export interface AdvanceReceipt {
  id: string;
  kind: "advance";
  company_id: string;
  /** Cliente ao qual o crédito (adiantamento) pertence. */
  cliente: string;
  cliente_doc: string | null;
  descricao: string;
  referencia: string | null;
  valor: number;
  /** Data da utilização. */
  data: string;
  forma: string;
  status: string;
  estornado_em: string | null;
  observacao: string | null;
  comprovante_url: null;
  contractId: null;
  /** Rastreabilidade até o adiantamento de origem. */
  advanceId: string;
  advanceLabel: string;
  advanceReceivedAt: string;
  advanceOriginalValue: number;
  advancePaymentMethod: string | null;
  /** Saldo do adiantamento antes da utilização. */
  previousBalance: number | null;
  /** Saldo restante após a utilização. */
  remainingBalance: number | null;
  /** Usuário responsável pela operação, quando registrado. */
  userName: string | null;
}

export const isAdvanceReceipt = (r: { kind?: string } | null | undefined): r is AdvanceReceipt =>
  r?.kind === "advance";

/** Rótulo da forma de recebimento, reconhecendo a utilização de adiantamento. */
export const receiptPaymentLabel = (forma?: string | null) => {
  const key = String(forma || "").trim().toLowerCase();
  if (key === ADVANCE_PAYMENT_CODE || key.includes("adiantamento")) return ADVANCE_PAYMENT_LABEL;
  return resolvePaymentLabel(forma);
};

const round2 = (v: number) => Math.round((Number(v) || 0) * 100) / 100;

/** Identificação legível do adiantamento de origem (data, valor, forma e referência curta). */
export const advanceOriginLabel = (
  advance: Pick<CustomerAdvance, "id" | "data_recebimento" | "valor" | "forma_pagamento">,
) =>
  `Adiantamento de ${formatDateBr(advance.data_recebimento)} · ${formatBRL(advance.valor)}` +
  `${advance.forma_pagamento ? ` · ${paymentLabel(advance.forma_pagamento)}` : ""} · ref. ${String(advance.id).slice(0, 8)}`;

/**
 * Monta as linhas de "Utilização de Adiantamento" com saldo anterior e saldo restante.
 * `allUsages` deve conter todas as utilizações dos adiantamentos envolvidos (não só as do período),
 * para que o saldo anterior/restante reflita a ordem cronológica real de consumo.
 */
export const buildAdvanceReceipts = (
  usages: (CustomerAdvanceUsage & { created_by?: string | null })[],
  advances: CustomerAdvance[],
  allUsages: CustomerAdvanceUsage[],
  profiles: { id: string; full_name: string | null }[] = [],
): AdvanceReceipt[] => {
  const advanceById = new Map(advances.map((a) => [a.id, a]));
  const profileById = new Map(profiles.map((p) => [p.id, p.full_name || null]));

  // Todas as utilizações por adiantamento (inclui as do período, mesmo que não venham em allUsages).
  const byAdvance = new Map<string, CustomerAdvanceUsage[]>();
  const seen = new Set<string>();
  const push = (u: CustomerAdvanceUsage) => {
    if (seen.has(u.id)) return;
    seen.add(u.id);
    const arr = byAdvance.get(u.advance_id) || [];
    arr.push(u);
    byAdvance.set(u.advance_id, arr);
  };
  allUsages.forEach(push);
  usages.forEach(push);

  // Saldo anterior/restante em ordem cronológica de consumo.
  const balanceById = new Map<string, { previous: number; remaining: number }>();
  byAdvance.forEach((list, advanceId) => {
    const advance = advanceById.get(advanceId);
    if (!advance) return;
    const ordered = list.slice().sort((a, b) => {
      const d = String(a.data).localeCompare(String(b.data));
      if (d !== 0) return d;
      const c = String(a.created_at || "").localeCompare(String(b.created_at || ""));
      if (c !== 0) return c;
      return String(a.id).localeCompare(String(b.id));
    });
    let running = round2(advance.valor);
    ordered.forEach((u) => {
      const previous = running;
      if (u.status === "ativo") running = round2(running - (Number(u.valor) || 0));
      balanceById.set(u.id, { previous, remaining: running });
    });
  });

  return usages
    .filter((u) => advanceById.has(u.advance_id))
    .map((u) => {
      const advance = advanceById.get(u.advance_id)!;
      const bal = balanceById.get(u.id);
      const referencia = (u.referencia || "").trim() || null;
      const descricao = (u.descricao || "").trim() || referencia || ADVANCE_PAYMENT_LABEL;
      return {
        id: u.id,
        kind: "advance" as const,
        company_id: u.company_id,
        cliente: advance.cliente_nome || "Sem cliente identificado",
        cliente_doc: advance.cliente_doc || null,
        descricao,
        referencia,
        valor: round2(u.valor),
        data: u.data,
        forma: ADVANCE_PAYMENT_CODE,
        status: u.status || "ativo",
        estornado_em: u.estornado_em || null,
        observacao: u.descricao || null,
        comprovante_url: null,
        contractId: null,
        advanceId: advance.id,
        advanceLabel: advanceOriginLabel(advance),
        advanceReceivedAt: advance.data_recebimento,
        advanceOriginalValue: round2(advance.valor),
        advancePaymentMethod: advance.forma_pagamento || null,
        previousBalance: bal ? bal.previous : null,
        remainingBalance: bal ? bal.remaining : null,
        userName: u.created_by ? profileById.get(u.created_by) || null : null,
      };
    })
    .sort((a, b) => String(b.data).localeCompare(String(a.data)));
};

const norm = (v?: string | null) =>
  String(v || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();
const digits = (v?: string | null) => String(v || "").replace(/\D/g, "");
const hasNumber = (text: string, num: string) =>
  !!num && new RegExp(`(^|\\D)${num}(\\D|$)`).test(text);

export interface AdvanceMatchTarget {
  kind: string;
  cliente: string;
  label: string;
  sale?: { sale_number?: number | null; order_numero?: number | null; customer_document?: string | null } | null;
  title?: { numero_nota?: string | null; descricao?: string | null; customer_document?: string | null } | null;
}

/** Liga uma utilização de adiantamento ao título/pedido correspondente (referência, descrição e cliente). */
export const advanceReceiptMatchesNote = (r: AdvanceReceipt, note: AdvanceMatchTarget): boolean => {
  const ref = norm(r.referencia);
  const refDigits = digits(r.referencia);
  const desc = norm(r.descricao);
  const label = norm(note.label);
  const client = norm(note.cliente);
  const creditClient = norm(r.cliente);
  const doc = digits(note.sale?.customer_document || note.title?.customer_document || "");
  const creditDoc = digits(r.cliente_doc);
  const clientOk =
    !creditClient ||
    !client ||
    client.includes(creditClient) ||
    creditClient.includes(client) ||
    (!!doc && !!creditDoc && doc === creditDoc);
  if (!clientOk) return false;

  let refMatch = false;
  if (note.kind === "nf") {
    const nf = digits(note.label);
    refMatch = !!nf && (refDigits === nf || hasNumber(ref, nf));
  } else if (note.kind === "sale") {
    const nums = [note.sale?.sale_number, note.sale?.order_numero]
      .filter((v) => v !== null && v !== undefined && String(v) !== "")
      .map((v) => String(v));
    refMatch = nums.some((n) => refDigits === n || hasNumber(ref, n));
  } else {
    const nota = digits(note.title?.numero_nota);
    refMatch = !!nota && (refDigits === nota || hasNumber(ref, nota));
  }
  const descMatch = !!desc && label.length >= 4 && (desc.includes(label) || label.includes(desc));
  return refMatch || descMatch;
};

/** Texto usado na pesquisa do histórico de recebimentos. */
export const advanceReceiptHaystack = (r: AdvanceReceipt) =>
  [r.cliente, r.cliente_doc, r.descricao, r.referencia, r.advanceLabel, r.userName, ADVANCE_PAYMENT_LABEL]
    .filter(Boolean)
    .join(" ");

/** Resumo textual da utilização (usado em exportações e observações). */
export const advanceReceiptSummary = (r: AdvanceReceipt) =>
  [
    ADVANCE_PAYMENT_LABEL,
    r.advanceLabel,
    `Crédito de ${r.cliente}`,
    r.previousBalance !== null ? `saldo anterior ${formatBRL(r.previousBalance)}` : null,
    r.remainingBalance !== null ? `saldo restante ${formatBRL(r.remainingBalance)}` : null,
    r.userName ? `responsável ${r.userName}` : null,
    r.status !== "ativo" ? "estornado" : null,
  ]
    .filter(Boolean)
    .join(" · ");
