import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { buildAdvanceReceipts, type AdvanceReceipt } from "@/lib/advance-receipts";
import type { CustomerAdvance, CustomerAdvanceUsage } from "@/lib/customer-advances";

const db = supabase as any;

const USAGE_COLUMNS =
  "id, company_id, advance_id, operation_id, valor, data, referencia, descricao, status, estornado_em, created_by, created_at";
const ADVANCE_COLUMNS =
  "id, company_id, customer_id, customer_key, cliente_nome, cliente_doc, valor, data_recebimento, forma_pagamento, bank_account_id, observacao, comprovante_path, status, created_at";

/**
 * Utilizações de adiantamento no período (histórico de recebimentos do Contas a Receber).
 * Somente leitura: não cria lançamento de caixa/banco — o dinheiro já entrou quando o adiantamento foi recebido.
 */
export const useReceivableAdvanceUsages = (companyIds: string[], de: string, ate: string) =>
  useQuery({
    queryKey: ["receivable-advance-usages", companyIds.join(","), de, ate],
    enabled: companyIds.length > 0,
    queryFn: async (): Promise<AdvanceReceipt[]> => {
      let query = db
        .from("customer_advance_usages")
        .select(USAGE_COLUMNS)
        .in("company_id", companyIds);
      if (de) query = query.gte("data", de);
      if (ate) query = query.lte("data", ate);
      const { data: usages, error } = await query
        .order("data", { ascending: false })
        .order("created_at", { ascending: false });
      if (error) throw error;

      const list = (usages || []) as (CustomerAdvanceUsage & { created_by?: string | null })[];
      if (!list.length) return [];

      const advanceIds = [...new Set(list.map((u) => u.advance_id))];
      const [advancesRes, allUsagesRes] = await Promise.all([
        db.from("customer_advances").select(ADVANCE_COLUMNS).in("id", advanceIds),
        db.from("customer_advance_usages").select(USAGE_COLUMNS).in("advance_id", advanceIds),
      ]);
      if (advancesRes.error) throw advancesRes.error;
      if (allUsagesRes.error) throw allUsagesRes.error;

      const userIds = [...new Set(list.map((u) => u.created_by).filter(Boolean))] as string[];
      let profiles: { id: string; full_name: string | null }[] = [];
      if (userIds.length) {
        const { data: people } = await db.from("profiles").select("id, full_name").in("id", userIds);
        profiles = (people || []) as { id: string; full_name: string | null }[];
      }

      return buildAdvanceReceipts(
        list,
        (advancesRes.data || []) as CustomerAdvance[],
        (allUsagesRes.data || []) as CustomerAdvanceUsage[],
        profiles,
      );
    },
  });
