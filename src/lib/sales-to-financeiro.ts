import { supabase } from "@/integrations/supabase/client";
import { resolveCodeAsync } from "@/lib/financial-codes";

const db = supabase as any;

export type ReceitaNatureza = "servico" | "mercadoria";

export const RECEITA_CATEGORY_SLUG: Record<ReceitaNatureza, string> = {
  servico: "receita_servico",
  mercadoria: "receita_venda",
};

export interface SaleReceitaInput {
  companyId: string;
  saleId: string;
  valor: number;
  descricao: string;
  /** Data (YYYY-MM-DD) de recebimento; para fiado, a data prevista */
  data: string;
  pago: boolean;
  /** Serviço → Receita de Serviço · Mercadoria → Receita de Venda */
  natureza?: ReceitaNatureza;
  comprovanteUrl?: string | null;
  observacao?: string | null;
}

const toDateOnly = (d: Date) => d.toISOString().slice(0, 10);

/**
 * Resolve a categoria padrão de receita: primeiro a versão da empresa
 * (que pode ter sido editada), depois a categoria global do sistema.
 */
export async function resolveReceitaCategoryId(
  companyId: string,
  natureza: ReceitaNatureza,
): Promise<string | null> {
  const slug = RECEITA_CATEGORY_SLUG[natureza];
  if (!slug) return null;

  const { data: own } = await db
    .from("financial_categories")
    .select("id")
    .eq("company_id", companyId)
    .eq("slug", slug)
    .maybeSingle();
  if (own?.id) return own.id as string;

  const { data: global } = await db
    .from("financial_categories")
    .select("id")
    .is("company_id", null)
    .eq("slug", slug)
    .maybeSingle();
  return (global?.id as string) || null;
}

/**
 * Cria (uma única vez) o lançamento de receita no financeiro a partir de uma venda.
 * Idempotente: se já existir lançamento com reference_id = saleId, não duplica.
 */
export async function createReceitaFromSale(input: SaleReceitaInput) {
  const {
    companyId, saleId, valor, descricao, data, pago,
    natureza = "mercadoria", comprovanteUrl, observacao,
  } = input;
  if (!companyId || !saleId) return null;

  const { data: sourceSale, error: sourceSaleError } = await db
    .from("sales")
    .select("company_id, payment_method")
    .eq("id", saleId)
    .single();
  if (sourceSaleError) throw sourceSaleError;
  if (sourceSale.company_id !== companyId) {
    throw new Error("A empresa selecionada não corresponde à empresa da venda.");
  }
  const sourceCompanyId = sourceSale.company_id as string;

  const { data: existing } = await db
    .from("company_financial_transactions")
    .select("id")
    .eq("company_id", sourceCompanyId)
    .eq("reference_type", "sale")
    .eq("reference_id", saleId)
    .maybeSingle();
  if (existing?.id) return existing.id as string;

  const dataRef = data || toDateOnly(new Date());
  const competencia = dataRef.slice(0, 7);
  const categoriaId = await resolveReceitaCategoryId(sourceCompanyId, natureza);
  const codigo = await resolveCodeAsync(sourceCompanyId, null, dataRef);

  const { data: created, error } = await db
    .from("company_financial_transactions")
    .insert({
      company_id: sourceCompanyId,
      tipo: "receita",
      origem: natureza === "servico" ? "venda_servico" : "venda",
      categoria_id: categoriaId,
      codigo_extrato: codigo,
      descricao,
      valor,
      data_vencimento: dataRef,
      data_pagamento: pago ? dataRef : null,
      competencia,
      status: pago ? "pago" : "pendente",
      reference_type: "sale",
      reference_id: saleId,
      comprovante_url: comprovanteUrl || null,
      observacao: observacao || null,
      natureza_contabil: "operacional",
      forma_pagamento: pago ? sourceSale.payment_method : null,
    })
    .select("id")
    .single();
  if (error) throw error;
  return created?.id as string;
}

export interface SalePaymentInput {
  companyId: string;
  saleId: string;
  /** id da baixa em sale_receivable_payments — garante idempotência */
  paymentId: string;
  valor: number;
  /** YYYY-MM-DD */
  data: string;
  descricao: string;
  formaLabel?: string | null;
  natureza?: ReceitaNatureza;
  comprovanteUrl?: string | null;
  /** Non-revenue settlements reduce the outstanding balance without a cash receipt. */
  geraReceita?: boolean;
}

/**
 * Registra no financeiro a baixa (total ou parcial) de uma venda fiada:
 * cria um lançamento PAGO com o valor recebido e reduz o lançamento
 * pendente da venda; quando o saldo zera o pendente é encerrado.
 */
export async function registerSalePayment(input: SalePaymentInput) {
  const {
    companyId, saleId, paymentId, valor, data, descricao,
    formaLabel, natureza = "servico", comprovanteUrl, geraReceita = true,
  } = input;
  if (!companyId || !saleId || !paymentId || !(valor > 0)) return null;

  const [{ data: sourceSale, error: sourceSaleError }, { data: sourcePayment, error: sourcePaymentError }] = await Promise.all([
    db.from("sales").select("company_id").eq("id", saleId).single(),
    db.from("sale_receivable_payments").select("company_id, sale_id, forma_pagamento").eq("id", paymentId).single(),
  ]);
  if (sourceSaleError) throw sourceSaleError;
  if (sourcePaymentError) throw sourcePaymentError;
  if (sourceSale.company_id !== companyId || sourcePayment.company_id !== sourceSale.company_id || sourcePayment.sale_id !== saleId) {
    throw new Error("A empresa do recebimento não corresponde à empresa da venda.");
  }
  const sourceCompanyId = sourceSale.company_id as string;

  const { data: already } = await db
    .from("company_financial_transactions")
    .select("id")
    .eq("company_id", sourceCompanyId)
    .eq("reference_type", "sale_payment")
    .eq("reference_id", paymentId)
    .maybeSingle();

  let createdId: string | null = already?.id || null;

  if (!createdId && geraReceita) {
    const dataRef = data || toDateOnly(new Date());
    const categoriaId = await resolveReceitaCategoryId(sourceCompanyId, natureza);
    const codigo = await resolveCodeAsync(sourceCompanyId, null, dataRef);
    const { data: created, error } = await db
      .from("company_financial_transactions")
      .insert({
        company_id: sourceCompanyId,
        tipo: "receita",
        origem: natureza === "servico" ? "venda_servico" : "venda",
        categoria_id: categoriaId,
        codigo_extrato: codigo,
        descricao,
        valor,
        data_vencimento: dataRef,
        data_pagamento: dataRef,
        competencia: dataRef.slice(0, 7),
        status: "pago",
        reference_type: "sale_payment",
        reference_id: paymentId,
        comprovante_url: comprovanteUrl || null,
        observacao: formaLabel ? `Recebimento em ${formaLabel}` : null,
        natureza_contabil: "operacional",
        forma_pagamento: sourcePayment.forma_pagamento || null,
      })
      .select("id")
      .single();
    if (error) throw error;
    createdId = created?.id as string;
  }

  // Atualiza o lançamento pendente da venda com o saldo restante
  const { data: sale } = await db.from("sales").select("total, amount_paid").eq("id", saleId).maybeSingle();
  const total = Number(sale?.total || 0);
  const pago = Number(sale?.amount_paid || 0);
  const saldo = Number((total - pago).toFixed(2));

  const { data: pendente } = await db
    .from("company_financial_transactions")
    .select("id")
    .eq("company_id", sourceCompanyId)
    .eq("reference_type", "sale")
    .eq("reference_id", saleId)
    .maybeSingle();

  if (pendente?.id) {
    if (saldo <= 0.009) {
      await db
        .from("company_financial_transactions")
        .delete()
        .eq("id", pendente.id);
    } else {
      await db
        .from("company_financial_transactions")
        .update({ valor: saldo, status: "pendente", data_pagamento: null })
        .eq("id", pendente.id);
    }
  }

  return { transactionId: createdId, saldo };
}
