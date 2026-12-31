import { PAYMENT_METHOD_CATALOG, toDbPaymentMethod, validatePaymentSplits } from "@/lib/payment-methods";

/** Uma parte do pagamento de uma despesa: forma escolhida + valor pago nela. */
export type ExpensePaymentSplit = {
  method: string;
  amount: number;
};

/** Valida o JSON retornado pelo banco sem recalcular os valores registrados. */
export const readExpensePaymentSplits = (value: unknown): ExpensePaymentSplit[] | null => {
  if (!Array.isArray(value)) return null;
  return value.filter((part): part is ExpensePaymentSplit =>
    part !== null && typeof part === "object" &&
    typeof part.method === "string" && typeof part.amount === "number" &&
    Number.isFinite(part.amount)
  );
};

export const brl = (v: number) =>
  (Number(v) || 0).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

/** Formas de pagamento disponíveis para despesas (sem "fiado", que é venda a prazo). */
export const EXPENSE_PAYMENT_METHODS: { value: string; label: string }[] = (PAYMENT_METHOD_CATALOG as any[])
  .filter((m) => m && m.value && toDbPaymentMethod(String(m.value)) !== "fiado")
  .map((m) => ({ value: String(m.value), label: String(m.label || m.value) }));

export const expensePaymentMethodLabel = (value: string) =>
  EXPENSE_PAYMENT_METHODS.find((m) => m.value === value)?.label || value;

/** Mantém apenas partes válidas; com uma única forma, o valor dela é sempre o total da despesa. */
export const normalizeExpenseSplits = (
  splits: ExpensePaymentSplit[] | null | undefined,
  total: number,
): ExpensePaymentSplit[] => {
  const list = (splits || [])
    .filter((s) => s && s.method && Number(s.amount) > 0)
    .map((s) => ({ method: String(s.method), amount: Number(s.amount) }));
  if (list.length === 1) return [{ method: list[0].method, amount: Number(total) || 0 }];
  return list;
};

/** Retorna a mensagem de erro (ou null quando está tudo certo). */
export const validateExpenseSplits = (
  splits: ExpensePaymentSplit[] | null | undefined,
  total: number,
): string | null => {
  const list = normalizeExpenseSplits(splits, total);
  if (!list.length) return null;
  if (!(Number(total) > 0)) return "Informe primeiro o valor da despesa.";
  if (list.length === 1) {
    if (Math.abs(list[0].amount - Number(total)) > 0.009) {
      return "O valor da forma de pagamento precisa ser igual ao total da despesa.";
    }
    return null;
  }
  return validatePaymentSplits(list, Number(total));
};

/** Texto amigável: "Dinheiro R$ 50,00 + PIX R$ 30,00". */
export const formatExpenseSplits = (splits: ExpensePaymentSplit[] | null | undefined): string => {
  if (!Array.isArray(splits) || !splits.length) return "";
  return splits
    .filter((s) => s && s.method)
    .map((s) => `${expensePaymentMethodLabel(String(s.method))} ${brl(Number(s.amount) || 0)}`)
    .join(" + ");
};

/** Linha editável do formulário (valor como texto digitado). */
export interface ExpensePaymentRow {
  method: string;
  amount: string;
}

/** Converte as linhas digitadas no formulário em partes numéricas. */
export const parseExpensePaymentRows = (
  rows: ExpensePaymentRow[] | null | undefined,
  total: number,
): ExpensePaymentSplit[] => {
  const list = (rows || [])
    .filter((r) => r && r.method)
    .map((r) => ({ method: String(r.method), amount: Number(String(r.amount).replace(",", ".")) || 0 }));
  return normalizeExpenseSplits(list, total);
};

/** Converte o valor gravado no banco de volta para linhas do formulário. */
export const expenseSplitsToRows = (
  splits: ExpensePaymentSplit[] | null | undefined,
  fallbackMethod?: string | null,
): ExpensePaymentRow[] => {
  if (Array.isArray(splits) && splits.length) {
    return splits.map((s) => ({ method: String(s.method), amount: String(Number(s.amount) || 0) }));
  }
  return [{ method: fallbackMethod || "", amount: "" }];
};

/** Campos prontos para gravar em employee_expenses / company_financial_transactions. */
export const expensePaymentPayload = (
  splits: ExpensePaymentSplit[] | null | undefined,
  total: number,
): { forma_pagamento: string | null; forma_pagamento_detalhe: ExpensePaymentSplit[] | null } => {
  const list = normalizeExpenseSplits(splits, total);
  if (!list.length) return { forma_pagamento: null, forma_pagamento_detalhe: null };
  return {
    forma_pagamento: list[0].method,
    forma_pagamento_detalhe: list.length > 1 ? list : null,
  };
};
