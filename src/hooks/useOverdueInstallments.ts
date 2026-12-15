import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { parseISO, format } from "date-fns";
import {
  installmentDocumentCompetence,
  resolveInstallmentPaymentStatus,
} from "@/lib/installment-status";

interface Installment {
  id: string;
  company_id: string;
  descricao: string;
  orgao: string;
  tipo: string;
  total_parcelas: number;
  parcelas_pagas: number | null;
  valor_parcela: number;
  valor_total: number;
  dia_vencimento: number;
  data_inicio: string;
  status: string;
  numero_processo: string | null;
  observacao: string | null;
}

export interface OverdueInstallmentItem {
  installment: Installment;
  parcelaNum: number;
  competenceAnoMes: string;
}

/**
 * Calculate all overdue installment payments (parcelas) for previous months
 * based on parcelas_pagas count vs elapsed months
 */
export function useOverdueInstallments(
  companyId: string,
  currentAnoMes: string | undefined
) {
  return useQuery({
    queryKey: ["overdue-installments", companyId, currentAnoMes],
    queryFn: async (): Promise<OverdueInstallmentItem[]> => {
      if (!currentAnoMes) return [];

      // Fetch all active/overdue installments for this company
      const { data: installments, error: instError } = await supabase
        .from("company_installments")
        .select("*")
        .eq("company_id", companyId)
        .in("status", ["ativo", "em_atraso"]);

      if (instError) throw instError;
      if (!installments || installments.length === 0) return [];

      const installmentIds = installments.map((installment) => installment.id);
      const [{ data: documents, error: documentsError }, { data: payments, error: paymentsError }] = await Promise.all([
        supabase
          .from("installment_documents")
          .select("installment_id, pago, client_informed_payment, competencia_ref, data_vencimento, competence:competences(ano_mes)")
          .in("installment_id", installmentIds),
        supabase
          .from("installment_payments")
          .select("installment_id, numero_parcela, status")
          .in("installment_id", installmentIds),
      ]);
      if (documentsError) throw documentsError;
      if (paymentsError) throw paymentsError;

      const overdueItems: OverdueInstallmentItem[] = [];
      
      // Parse current competence for comparison
      const [currentYear, currentMonth] = currentAnoMes.split("-").map(Number);

      for (const inst of installments as Installment[]) {
        const startDate = parseISO(inst.data_inicio);
        const startYear = startDate.getFullYear();
        const startMonth = startDate.getMonth(); // 0-indexed
        
        const paidCount = inst.parcelas_pagas || 0;

        // Calculate how many months have passed from start until current competence (exclusive)
        // Current competence is NOT overdue, only previous ones are
        const monthsUntilCurrent = 
          (currentYear - startYear) * 12 + (currentMonth - 1 - startMonth);
        
        // For each month from start until (but not including) current month
        for (let monthOffset = 0; monthOffset < monthsUntilCurrent; monthOffset++) {
          const parcelaNum = monthOffset + 1;
          
          // Stop if we've exceeded total parcelas
          if (parcelaNum > inst.total_parcelas) break;
          
          // Check if this parcela should be paid
          // If parcelaNum > paidCount, it's unpaid
          const parcelaDate = new Date(startYear, startMonth + monthOffset, 1);
          const parcelaAnoMes = format(parcelaDate, "yyyy-MM");
          const document = (documents as any[] | null)?.find(
            (doc) => doc.installment_id === inst.id && installmentDocumentCompetence(doc) === parcelaAnoMes,
          );
          const payment = payments?.find(
            (item) => item.installment_id === inst.id && item.numero_parcela === parcelaNum,
          );
          const { pago, informado } = resolveInstallmentPaymentStatus({
            document,
            payment,
            paidByCounter: !document && !payment && parcelaNum <= paidCount,
          });

          if (!pago && !informado) {
            // Calculate the ano_mes for this parcela
            overdueItems.push({
              installment: inst,
              parcelaNum,
              competenceAnoMes: parcelaAnoMes,
            });
          }
        }
      }

      // Sort by date (oldest first)
      overdueItems.sort((a, b) => a.competenceAnoMes.localeCompare(b.competenceAnoMes));

      return overdueItems;
    },
    enabled: !!currentAnoMes,
  });
}
