import { supabase } from "@/integrations/supabase/client";
import type { Json } from "@/integrations/supabase/types";

export interface EmployeeExpenseForFinanceiro {
  id: string;
  company_id: string;
  member_id: string;
  categoria_id: string | null;
  descricao: string;
  valor: number;
  data_despesa: string;
  comprovante_url: string | null;
  foto_url: string | null;
  observacao: string | null;
  forma_pagamento: string | null;
  forma_pagamento_detalhe?: Json | null;
  status: string;
  created_by: string;
}

export async function createFinanceiroFromEmployeeExpense(
  expense: EmployeeExpenseForFinanceiro,
  options: { createIfMissing?: boolean } = {},
) {
  const { createIfMissing = true } = options;
  const { data: existing, error: existingError } = await supabase
    .from("company_financial_transactions")
    .select("id")
    .eq("company_id", expense.company_id)
    .eq("reference_type", "employee_expense")
    .eq("reference_id", expense.id)
    .maybeSingle();

  if (existingError) throw existingError;
  if (existing?.id) {
    const { error: updateError } = await supabase
      .from("company_financial_transactions")
      .update({
        categoria_id: expense.categoria_id,
        descricao: expense.descricao,
        valor: Number(expense.valor),
        data_vencimento: expense.data_despesa,
        competencia: expense.data_despesa.slice(0, 7),
        comprovante_url: expense.comprovante_url || expense.foto_url || null,
        observacao: expense.observacao,
        forma_pagamento: expense.forma_pagamento,
        forma_pagamento_detalhe: expense.forma_pagamento_detalhe ?? null,
      })
      .eq("id", existing.id)
      .eq("company_id", expense.company_id)
      .eq("reference_type", "employee_expense")
      .eq("reference_id", expense.id);

    if (updateError) throw updateError;
    return { id: existing.id, created: false, updated: true };
  }

  if (!createIfMissing) return { id: null, created: false, updated: false };

  const isPaid = expense.status === "aprovada";
  const { data: created, error } = await (supabase as any)
    .from("company_financial_transactions")
    .insert({
      company_id: expense.company_id,
      tipo: "despesa",
      origem: "despesa_funcionario",
      categoria_id: expense.categoria_id,
      descricao: expense.descricao,
      valor: Number(expense.valor),
      data_vencimento: expense.data_despesa,
      data_pagamento: isPaid ? expense.data_despesa : null,
      competencia: expense.data_despesa.slice(0, 7),
      status: isPaid ? "pago" : "pendente",
      reference_id: expense.id,
      reference_type: "employee_expense",
      comprovante_url: expense.comprovante_url || expense.foto_url || null,
      observacao: expense.observacao,
      forma_pagamento: expense.forma_pagamento,
      forma_pagamento_detalhe: expense.forma_pagamento_detalhe ?? null,
      created_by: expense.created_by,
      member_id: expense.member_id,
      natureza_contabil: "operacional",
    })
    .select("id")
    .single();

  if (error?.code === "23505") {
    const { data: duplicate, error: duplicateError } = await supabase
      .from("company_financial_transactions")
      .select("id")
      .eq("company_id", expense.company_id)
      .eq("reference_type", "employee_expense")
      .eq("reference_id", expense.id)
      .single();
    if (duplicateError) throw duplicateError;
    return { id: duplicate.id, created: false, updated: false };
  }

  if (error) throw error;
  return { id: created.id, created: true, updated: false };
}