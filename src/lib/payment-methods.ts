/** Formas de pagamento aceitas pelo financeiro (valores gravados em sales.payment_method) */
export interface PaymentMethodOption {
  value: string;
  label: string;
  ativo?: boolean;
  /** Existing configurations without this field continue to generate revenue. */
  gera_receita?: boolean;
}

export const PAYMENT_METHOD_CATALOG: PaymentMethodOption[] = [
  { value: "dinheiro", label: "Dinheiro" },
  { value: "pix", label: "PIX" },
  { value: "cartao_debito", label: "Cartão de débito" },
  { value: "cartao_credito", label: "Cartão de crédito" },
  { value: "transferencia", label: "Transferência bancária" },
  { value: "boleto", label: "Boleto" },
  { value: "cheque", label: "Cheque" },
  { value: "fiado", label: "Fiado" },
  { value: "crediario", label: "Crediário" },
  { value: "voucher", label: "Voucher / Vale" },
  { value: "carteira_digital", label: "Carteira digital" },
  { value: "financiamento", label: "Financiamento" },
  { value: "emprestimo", label: "Empréstimo" },
  { value: "outros", label: "Outros" },
];

export const DEFAULT_PAYMENT_METHODS: PaymentMethodOption[] = [
  { value: "dinheiro", label: "Dinheiro", ativo: true },
  { value: "pix", label: "PIX", ativo: true },
  { value: "cartao_debito", label: "Cartão de débito", ativo: true },
  { value: "cartao_credito", label: "Cartão de crédito", ativo: true },
  { value: "fiado", label: "Fiado", ativo: true },
];

const VALID = new Set(PAYMENT_METHOD_CATALOG.map((p) => p.value));

/** Normaliza qualquer rótulo antigo ("Cartão de débito") para o código aceito pelo banco */
export const normalizePaymentMethod = (input?: string | null): string => {
  const raw = String(input || "").trim();
  if (!raw) return "outros";
  if (VALID.has(raw)) return raw;
  const slug = raw
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_|_$/g, "");
  if (VALID.has(slug)) return slug;
  const map: Record<string, string> = {
    cartao_de_debito: "cartao_debito",
    debito: "cartao_debito",
    cartao_de_credito: "cartao_credito",
    credito: "cartao_credito",
    dinheiro_especie: "dinheiro",
    especie: "dinheiro",
    ted: "transferencia",
    doc: "transferencia",
    transferencia_bancaria: "transferencia",
    vale: "voucher",
    voucher_vale: "voucher",
  };
  return map[slug] || "outros";
};

export const paymentMethodLabel = (value?: string | null): string =>
  PAYMENT_METHOD_CATALOG.find((p) => p.value === normalizePaymentMethod(value))?.label || "Outros";

/** Lista salva na configuração -> apenas as ativas e válidas */
export const activePaymentMethods = (list?: any): PaymentMethodOption[] => {
  const arr = Array.isArray(list) && list.length ? list : DEFAULT_PAYMENT_METHODS;
  const out = arr
    .filter((p: any) => p && p.ativo !== false)
    .map((p: any) => ({
      value: String(p.value || "").startsWith("custom:")
        ? String(p.value)
        : normalizePaymentMethod(p.value ?? p.label),
      label: String(p.label || paymentMethodLabel(p.value)),
      ativo: true,
      gera_receita: p.gera_receita !== false,
    }));
  return out.length ? out : DEFAULT_PAYMENT_METHODS;
};

/** Prefixo usado nas formas de pagamento criadas pelo cliente */
export const CUSTOM_PREFIX = "custom:";

export const slugify = (s: string) =>
  String(s || "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_|_$/g, "");

export const isCustomMethod = (value?: string | null) => String(value || "").startsWith(CUSTOM_PREFIX);

/** Converte qualquer forma (inclusive personalizada) para o código aceito por sales.payment_method */
export const toDbPaymentMethod = (value?: string | null): string =>
  isCustomMethod(value) ? "outros" : normalizePaymentMethod(value);

/** Rótulo amigável considerando formas personalizadas salvas na configuração */
export const resolvePaymentLabel = (value?: string | null, list?: PaymentMethodOption[]): string => {
  const found = list?.find((p) => p.value === value);
  if (found?.label) return found.label;
  if (isCustomMethod(value)) return String(value).slice(CUSTOM_PREFIX.length).replace(/_/g, " ");
  return paymentMethodLabel(value);
};

/* ------------------------- Pagamento dividido ------------------------- */

export interface PaymentSplitValue {
  method: string;
  amount: number;
}

/** Confere um rateio de pagamento (duas ou mais formas) contra o valor total. Retorna a mensagem de erro ou null. */
export const validatePaymentSplits = (splits: PaymentSplitValue[], total: number): string | null => {
  if (!Array.isArray(splits) || splits.length < 2) return "Informe pelo menos duas formas de pagamento.";
  if (splits.length > 10) return "Use no máximo dez formas de pagamento.";
  if (splits.some((s) => !s.method || !Number.isFinite(s.amount) || s.amount <= 0)) {
    return "Informe valores válidos para todas as formas.";
  }
  if (new Set(splits.map((s) => s.method)).size !== splits.length) {
    return "Escolha formas de pagamento diferentes.";
  }
  const sum = splits.reduce((acc, s) => acc + s.amount, 0);
  if (Math.abs(sum - total) > 0.009) return "A soma das formas deve ser igual ao total do serviço.";
  return null;
};

/** Valor que ainda falta distribuir entre as formas (pode ser negativo quando excede o total). */
export const splitRemaining = (splits: PaymentSplitValue[], total: number) =>
  Number((total - splits.reduce((acc, s) => acc + (Number.isFinite(s.amount) ? s.amount : 0), 0)).toFixed(2));
