import { useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { format, subMonths, parse, lastDayOfMonth } from "date-fns";

interface CreateFinancialTransactionParams {
  companyId: string;
  competenceAnoMes: string; // The competence being worked on in fiscal (e.g., "2026-01")
  tipo: "receita" | "despesa";
  origem: "fiscal_nfe" | "fiscal_nfce" | "fiscal_extrato" | "fiscal_nfe_imobilizado" | "fiscal_nfe_comercializacao";
  descricao: string;
  valor: number;
  referenceId?: string;
  referenceType?: string;
}

/**
 * Hook to create financial transactions from fiscal data
 * 
 * IMPORTANT: In the fiscal workflow, data analyzed refers to the PREVIOUS month.
 * So when working on competence 2026-01, the actual transactions are from 2025-12.
 */
export function useFiscalToFinanceiro() {
  const queryClient = useQueryClient();

  /**
   * Get the actual transaction competence (previous month)
   * Fiscal works on month X but the data is from month X-1
   */
  const getTransactionCompetence = (fiscalCompetence: string): string => {
    const date = parse(fiscalCompetence, "yyyy-MM", new Date());
    const previousMonth = subMonths(date, 1);
    return format(previousMonth, "yyyy-MM");
  };

  /**
   * Get the last day of the transaction month for vencimento
   */
  const getVencimentoDate = (competence: string): string => {
    const date = parse(competence, "yyyy-MM", new Date());
    const lastDay = lastDayOfMonth(date);
    return format(lastDay, "yyyy-MM-dd");
  };

  const createTransactionMutation = useMutation({
    mutationFn: async (params: CreateFinancialTransactionParams) => {
      const transactionCompetence = getTransactionCompetence(params.competenceAnoMes);
      const vencimentoDate = getVencimentoDate(transactionCompetence);

      // Check if transaction already exists for this reference
      if (params.referenceId && params.referenceType) {
        const { data: existing } = await supabase
          .from("company_financial_transactions")
          .select("id")
          .eq("company_id", params.companyId)
          .eq("reference_id", params.referenceId)
          .eq("reference_type", params.referenceType)
          .single();

        if (existing) {
          // Update existing transaction
          const { error } = await supabase
            .from("company_financial_transactions")
            .update({
              valor: params.valor,
              descricao: params.descricao,
              updated_at: new Date().toISOString(),
            })
            .eq("id", existing.id);

          if (error) throw error;
          return { action: "updated", id: existing.id };
        }
      }

      // Create new transaction
      const { data, error } = await supabase
        .from("company_financial_transactions")
        .insert({
          company_id: params.companyId,
          tipo: params.tipo,
          origem: params.origem,
          descricao: params.descricao,
          valor: params.valor,
          competencia: transactionCompetence,
          data_vencimento: vencimentoDate,
          status: "pago", // Fiscal data is historical, so mark as paid
          data_pagamento: vencimentoDate,
          reference_id: params.referenceId,
          reference_type: params.referenceType,
        })
        .select("id")
        .single();

      if (error) throw error;
      return { action: "created", id: data.id };
    },
    onSuccess: (result, params) => {
      const transactionCompetence = getTransactionCompetence(params.competenceAnoMes);
      queryClient.invalidateQueries({
        queryKey: ["client-financial-transactions", params.companyId],
      });
      queryClient.invalidateQueries({
        queryKey: ["financial-transactions", params.companyId],
      });
    },
  });

  const deleteTransactionMutation = useMutation({
    mutationFn: async ({
      companyId,
      referenceId,
      referenceType,
    }: {
      companyId: string;
      referenceId: string;
      referenceType: string;
    }) => {
      const { error } = await supabase
        .from("company_financial_transactions")
        .delete()
        .eq("company_id", companyId)
        .eq("reference_id", referenceId)
        .eq("reference_type", referenceType);

      if (error) throw error;
    },
    onSuccess: (_, params) => {
      queryClient.invalidateQueries({
        queryKey: ["client-financial-transactions", params.companyId],
      });
      queryClient.invalidateQueries({
        queryKey: ["financial-transactions", params.companyId],
      });
    },
  });

  /**
   * Create transactions from NFe data
   * - Comercialização -> Compra de Produtos (receita negativa / entrada de estoque)
   * - Imobilizado -> Ativo Imobilizado
   * - Vendas (saídas) -> Receita
   */
  const syncNfeTransactions = async (
    companyId: string,
    competenceAnoMes: string,
    executionId: string,
    valorEntradas: number | null,
    valorSaidas: number | null,
    valorImobilizado: number | null,
    valorComercializacao: number | null,
    descricaoCompras: string | null
  ) => {
    const promises: Promise<any>[] = [];
    const transactionCompetence = getTransactionCompetence(competenceAnoMes);

    // Imobilizado = Compra de ativo fixo (despesa de investimento)
    if (valorImobilizado && valorImobilizado > 0) {
      promises.push(
        createTransactionMutation.mutateAsync({
          companyId,
          competenceAnoMes,
          tipo: "despesa",
          origem: "fiscal_nfe_imobilizado",
          descricao: `Imobilizado NFe - ${transactionCompetence}${descricaoCompras ? ` (${descricaoCompras})` : ''}`,
          valor: valorImobilizado,
          referenceId: executionId,
          referenceType: "fiscal_nfe_imobilizado",
        })
      );
    }

    // Comercialização = Compra de produtos para revenda (custo de mercadoria)
    if (valorComercializacao && valorComercializacao > 0) {
      promises.push(
        createTransactionMutation.mutateAsync({
          companyId,
          competenceAnoMes,
          tipo: "despesa",
          origem: "fiscal_nfe_comercializacao",
          descricao: `Compra Produtos NFe - ${transactionCompetence}${descricaoCompras ? ` (${descricaoCompras})` : ''}`,
          valor: valorComercializacao,
          referenceId: executionId,
          referenceType: "fiscal_nfe_comercializacao",
        })
      );
    }

    // Saídas = Vendas (receita)
    if (valorSaidas && valorSaidas > 0) {
      promises.push(
        createTransactionMutation.mutateAsync({
          companyId,
          competenceAnoMes,
          tipo: "receita",
          origem: "fiscal_nfe",
          descricao: `Vendas NFe - ${transactionCompetence}`,
          valor: valorSaidas,
          referenceId: executionId,
          referenceType: "fiscal_nfe_saidas",
        })
      );
    }

    await Promise.all(promises);
  };

  /**
   * Create transactions from NFCe data (only vendas - saídas)
   */
  const syncNfceTransactions = async (
    companyId: string,
    competenceAnoMes: string,
    executionId: string,
    valorSaidas: number | null
  ) => {
    if (valorSaidas && valorSaidas > 0) {
      await createTransactionMutation.mutateAsync({
        companyId,
        competenceAnoMes,
        tipo: "receita",
        origem: "fiscal_nfce",
        descricao: `Vendas NFCe - ${getTransactionCompetence(competenceAnoMes)}`,
        valor: valorSaidas,
        referenceId: executionId,
        referenceType: "fiscal_nfce_saidas",
      });
    }
  };

  /**
   * Create transaction from extrato faturamento
   */
  const syncExtratoTransaction = async (
    companyId: string,
    competenceAnoMes: string,
    executionId: string,
    faturamento: number | null
  ) => {
    if (faturamento && faturamento > 0) {
      await createTransactionMutation.mutateAsync({
        companyId,
        competenceAnoMes,
        tipo: "receita",
        origem: "fiscal_extrato",
        descricao: `Faturamento Extrato - ${getTransactionCompetence(competenceAnoMes)}`,
        valor: faturamento,
        referenceId: executionId,
        referenceType: "fiscal_extrato_faturamento",
      });
    }
  };

  /**
   * Remove transactions when fiscal execution is undone
   */
  const removeTransactions = async (
    companyId: string,
    executionId: string,
    referenceTypes: string[]
  ) => {
    for (const referenceType of referenceTypes) {
      await deleteTransactionMutation.mutateAsync({
        companyId,
        referenceId: executionId,
        referenceType,
      });
    }
  };

  return {
    syncNfeTransactions,
    syncNfceTransactions,
    syncExtratoTransaction,
    removeTransactions,
    isLoading: createTransactionMutation.isPending || deleteTransactionMutation.isPending,
  };
}
