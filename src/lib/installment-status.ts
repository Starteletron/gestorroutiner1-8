import { addMonths, format, getDaysInMonth, parseISO, setDate } from "date-fns";
import type { QueryClient } from "@tanstack/react-query";

export type InstallmentStatusDocument = {
  id?: string;
  pago?: boolean | null;
  client_informed_payment?: boolean | null;
  competencia_ref?: string | null;
  data_vencimento?: string | null;
  data_pagamento?: string | null;
  valor?: number | null;
  comprovante_url?: string | null;
  competence?: { ano_mes?: string | null } | null;
};

export type InstallmentStatusPayment = {
  id?: string;
  numero_parcela: number;
  status?: string | null;
  data_vencimento?: string | null;
  data_pagamento?: string | null;
  valor?: number | null;
  comprovante_url?: string | null;
};

export function installmentCompetenceForNumber(dataInicio: string | null | undefined, numeroParcela: number) {
  if (!dataInicio || numeroParcela < 1) return "";
  return format(addMonths(parseISO(dataInicio), numeroParcela - 1), "yyyy-MM");
}

export function installmentNumberForCompetence(dataInicio: string | null | undefined, anoMes: string | null | undefined) {
  if (!dataInicio || !anoMes) return null;
  const [startYear, startMonth] = dataInicio.split("-").map(Number);
  const [year, month] = anoMes.split("-").map(Number);
  if (!startYear || !startMonth || !year || !month) return null;
  return (year - startYear) * 12 + (month - startMonth) + 1;
}

export function installmentDocumentCompetence(document: InstallmentStatusDocument) {
  return (
    // Parcelamentos: referência = mês do vencimento (diferente dos impostos).
    document.data_vencimento?.slice(0, 7) ||
    document.competencia_ref ||
    document.competence?.ano_mes ||
    ""
  );
}

export function installmentDueDate(
  dataInicio: string | null | undefined,
  numeroParcela: number,
  diaVencimento: number | null | undefined,
) {
  const base = dataInicio ? addMonths(parseISO(dataInicio), numeroParcela - 1) : new Date();
  // Evita transbordo de mês: dia 30 em fevereiro passaria para março e
  // deslocaria a referência de todas as parcelas seguintes.
  const lastDay = getDaysInMonth(base);
  return setDate(base, Math.min(diaVencimento || 20, lastDay));
}


export function resolveInstallmentPaymentStatus({
  document,
  payment,
  paidByCounter = false,
}: {
  document?: InstallmentStatusDocument | null;
  payment?: InstallmentStatusPayment | null;
  paidByCounter?: boolean;
}) {
  // Um registro específico da parcela sempre prevalece sobre o contador geral.
  // Isso impede que uma parcela reaberta volte a aparecer como paga no Cliente.
  if (payment) {
    const normalizedStatus = (payment.status || "").toLowerCase();
    return {
      pago: normalizedStatus === "pago" || normalizedStatus === "paga",
      informado: normalizedStatus === "informado",
    };
  }

  if (document) {
    return {
      pago: document.pago === true,
      informado: document.pago !== true && document.client_informed_payment === true,
    };
  }

  return { pago: paidByCounter, informado: false };
}

/**
 * Quando a data de início de um parcelamento muda, os pagamentos já registrados
 * precisam continuar no mesmo mês de vencimento. Renumera cada registro com base
 * no mês do seu vencimento (referência = mês do vencimento para parcelamentos).
 */
export async function realignInstallmentPayments(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  client: any,
  installmentId: string,
  newDataInicio: string,
  totalParcelas: number,
) {
  const { data: payments, error } = await client
    .from("installment_payments")
    .select("id, numero_parcela, data_vencimento")
    .eq("installment_id", installmentId);
  if (error) throw error;
  const changes = (payments || [])
    .map((p: { id: string; numero_parcela: number; data_vencimento: string | null }) => {
      if (!p.data_vencimento) return null;
      const n = installmentNumberForCompetence(newDataInicio, p.data_vencimento.slice(0, 7));
      if (!n || n < 1 || n > totalParcelas || n === p.numero_parcela) return null;
      return { id: p.id, from: p.numero_parcela, to: n };
    })
    .filter(Boolean) as { id: string; from: number; to: number }[];
  if (!changes.length) return;
  // Passo 1: números temporários para não colidir com a chave única.
  for (const c of changes) {
    const { error: e } = await client
      .from("installment_payments")
      .update({ numero_parcela: -100000 - c.from })
      .eq("id", c.id);
    if (e) throw e;
  }
  for (const c of changes) {
    const { error: e } = await client
      .from("installment_payments")
      .update({ numero_parcela: c.to })
      .eq("id", c.id);
    if (e) throw e;
  }
}

export function invalidateInstallmentQueries(queryClient: QueryClient) {
  const keys = [
    "company-installments-full",
    "installment-documents-competence",
    "installment-documents-all",
    "installment-payments-all",
    "overdue-installments",
    "client-installments",
    "client-installment-documents",
    "client-installment-payments",
    "client-installment-payments-all",
    "fiscal-overview-installments",
    "fiscal-overview-installment-payments",
    "fiscal-overview-installment-docs",
  ];
  return Promise.all(keys.map((key) => queryClient.invalidateQueries({ queryKey: [key] })));
}