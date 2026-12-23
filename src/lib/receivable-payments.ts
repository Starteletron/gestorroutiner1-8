/** Histórico de pagamentos de um título do Contas a Receber (somente leitura, a partir dos registros originais). */
import { resolvePaymentLabel } from "@/lib/payment-methods";
import { ADVANCE_PAYMENT_LABEL, type AdvanceReceipt } from "@/lib/advance-receipts";
import { plainText } from "@/lib/receivables";

export type TitlePaymentKind = "sale" | "manual" | "nf" | "advance";

export interface TitlePayment {
  id: string;
  kind: TitlePaymentKind;
  /** Data do pagamento (AAAA-MM-DD). */
  data: string;
  createdAt: string | null;
  valor: number;
  forma: string | null;
  formaLabel: string;
  descricao: string | null;
  observacao: string | null;
  comprovanteUrl: string | null;
  responsavel: string | null;
  estornado: boolean;
  /** Rastreabilidade quando o pagamento foi feito com Utilização de Adiantamento. */
  advance: AdvanceReceipt | null;
}

/** Linha original de pagamento (venda a prazo, título manual ou nota de expedição). */
export interface TitlePaymentSource {
  id: string;
  kind: "sale" | "manual" | "nf";
  valor: number;
  data: string | null;
  forma: string | null;
  descricao?: string | null;
  observacao?: string | null;
  comprovanteUrl?: string | null;
  responsavel?: string | null;
  createdBy?: string | null;
  createdAt?: string | null;
  estornado?: boolean;
}

const round2 = (v: number) => Math.round((Number(v) || 0) * 100) / 100;
const day = (v?: string | null) => String(v || "").slice(0, 10);

/** Forma de pagamento registrada como utilização de adiantamento. */
export const isAdvanceForma = (forma?: string | null) => {
  const key = String(forma || "").trim().toLowerCase();
  return key === "adiantamento" || key.includes("adiantamento");
};

export const paymentFormaLabel = (forma?: string | null) =>
  isAdvanceForma(forma) ? ADVANCE_PAYMENT_LABEL : forma ? resolvePaymentLabel(forma) : "Não informada";

/**
 * Monta o histórico de pagamentos do título: cada linha é uma operação efetivamente registrada.
 * As utilizações de adiantamento já registradas como forma de pagamento são enriquecidas com a
 * rastreabilidade do crédito de origem; as que ainda não têm linha própria entram como linha "advance".
 */
export const buildTitlePayments = (
  sources: TitlePaymentSource[],
  advances: AdvanceReceipt[],
): TitlePayment[] => {
  const used = new Set<string>();
  const rows: TitlePayment[] = sources.map((s) => {
    let advance: AdvanceReceipt | null = null;
    if (isAdvanceForma(s.forma)) {
      const match = advances.find(
        (a) =>
          !used.has(a.id) &&
          Math.abs(round2(a.valor) - round2(s.valor)) < 0.01 &&
          day(a.data) === day(s.data),
      );
      if (match) {
        used.add(match.id);
        advance = match;
      }
    }
    return {
      id: s.id,
      kind: s.kind,
      data: day(s.data),
      createdAt: s.createdAt || null,
      valor: round2(s.valor),
      forma: s.forma,
      formaLabel: paymentFormaLabel(s.forma),
      descricao: s.descricao || null,
      observacao: s.observacao || null,
      comprovanteUrl: s.comprovanteUrl || null,
      responsavel: s.responsavel || null,
      estornado: !!s.estornado,
      advance,
    };
  });

  advances.forEach((a) => {
    if (used.has(a.id)) return;
    rows.push({
      id: a.id,
      kind: "advance",
      data: day(a.data),
      createdAt: null,
      valor: round2(a.valor),
      forma: a.forma,
      formaLabel: ADVANCE_PAYMENT_LABEL,
      descricao: a.descricao || null,
      observacao: a.observacao || null,
      comprovanteUrl: null,
      responsavel: a.userName || null,
      estornado: a.status !== "ativo",
      advance: a,
    });
  });

  return rows.sort((a, b) => {
    const d = String(b.data).localeCompare(String(a.data));
    if (d !== 0) return d;
    return String(b.createdAt || "").localeCompare(String(a.createdAt || ""));
  });
};

export interface TitlePaymentSummary {
  original: number;
  recebido: number;
  recebidoConvencional: number;
  recebidoAdiantamento: number;
  saldo: number;
  quantidade: number;
  quantidadeAdiantamento: number;
}

export const summarizeTitlePayments = (
  payments: TitlePayment[],
  original: number,
  saldo: number,
): TitlePaymentSummary => {
  let convencional = 0;
  let adiantamento = 0;
  let quantidade = 0;
  let quantidadeAdiantamento = 0;
  payments.forEach((p) => {
    if (p.estornado) return;
    quantidade += 1;
    if (p.kind === "advance" || isAdvanceForma(p.forma)) {
      adiantamento += round2(p.valor);
      quantidadeAdiantamento += 1;
    } else {
      convencional += round2(p.valor);
    }
  });
  return {
    original: round2(original),
    recebido: round2(convencional + adiantamento),
    recebidoConvencional: round2(convencional),
    recebidoAdiantamento: round2(adiantamento),
    saldo: round2(saldo),
    quantidade,
    quantidadeAdiantamento,
  };
};

/** Pesquisa e período dentro do histórico de pagamentos do título. */
export const filterTitlePayments = (
  payments: TitlePayment[],
  query: string,
  de: string,
  ate: string,
): TitlePayment[] => {
  const q = plainText(query);
  const terms = q.split(/\s+/).filter(Boolean);
  return payments.filter((p) => {
    if (de && p.data < de) return false;
    if (ate && p.data > ate) return false;
    if (!terms.length) return true;
    const hay = plainText(
      [
        p.formaLabel,
        p.descricao,
        p.observacao,
        p.responsavel,
        p.data,
        p.valor.toFixed(2),
        p.advance?.advanceLabel,
        p.advance?.referencia,
        p.advance?.cliente,
      ]
        .filter(Boolean)
        .join(" "),
    );
    return terms.every((t) => hay.includes(t));
  });
};
