import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { buildTitlePayments, type TitlePayment, type TitlePaymentSource } from "@/lib/receivable-payments";
import { PARTIAL_SUFFIX, partialKey } from "@/lib/receivables";
import {
  advanceReceiptMatchesNote,
  buildAdvanceReceipts,
  type AdvanceMatchTarget,
  type AdvanceReceipt,
} from "@/lib/advance-receipts";
import type { CustomerAdvance, CustomerAdvanceUsage } from "@/lib/customer-advances";

const db = supabase as any;

const USAGE_COLUMNS =
  "id, company_id, advance_id, operation_id, valor, data, referencia, descricao, status, estornado_em, created_by, created_at";
const ADVANCE_COLUMNS =
  "id, company_id, customer_id, customer_key, cliente_nome, cliente_doc, valor, data_recebimento, forma_pagamento, bank_account_id, observacao, comprovante_path, status, created_at";

/**
 * Utilizações de adiantamento que pagaram um título específico (todas as datas, não só o período da tela).
 * Somente leitura: usa os registros originais de customer_advance_usages.
 */
export const useTitleAdvanceReceipts = (
  companyId: string,
  target: AdvanceMatchTarget | null,
  enabled: boolean,
) =>
  useQuery({
    queryKey: [
      "title-advance-receipts",
      companyId,
      target?.kind || "",
      target?.label || "",
      target?.cliente || "",
    ],
    enabled: enabled && !!companyId && !!target,
    queryFn: async (): Promise<AdvanceReceipt[]> => {
      if (!companyId || !target) return [];
      const { data: usages, error } = await db
        .from("customer_advance_usages")
        .select(USAGE_COLUMNS)
        .eq("company_id", companyId)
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
      ).filter((r) => advanceReceiptMatchesNote(r, target));
    },
  });

export interface SalePaymentLite {
  id: string;
  valor: number;
  data_pagamento: string | null;
  forma_pagamento: string | null;
  comprovante_url?: string | null;
  observacao?: string | null;
  created_by?: string | null;
}

export interface TitlePaymentQuery {
  kind: "sale" | "manual" | "nf";
  id: string;
  companyId: string;
  /** Pagamentos da venda a prazo já carregados na tela. */
  salePayments?: SalePaymentLite[];
  /** Dados do título manual para localizar os recebimentos parciais registrados no financeiro. */
  manual?: { descricao: string; data_vencimento: string | null; reference_type: string | null };
}

/**
 * Pagamentos de um título do Contas a Receber, a partir das tabelas originais:
 * sale_receivable_payments (venda a prazo), company_financial_transactions (título manual)
 * e warehouse_expedition_payments (nota de expedição). Somente leitura.
 */
export const useTitlePayments = (target: TitlePaymentQuery | null, advances: AdvanceReceipt[]) =>
  useQuery({
    queryKey: [
      "title-payments",
      target?.kind || "",
      target?.id || "",
      target?.companyId || "",
      advances.map((a) => a.id).join(","),
    ],
    enabled: !!target,
    queryFn: async (): Promise<TitlePayment[]> => {
      if (!target) return [];
      let sources: TitlePaymentSource[] = [];

      if (target.kind === "sale") {
        sources = (target.salePayments || []).map((p) => ({
          id: p.id,
          kind: "sale" as const,
          valor: Number(p.valor) || 0,
          data: p.data_pagamento,
          forma: p.forma_pagamento,
          comprovanteUrl: p.comprovante_url || null,
          observacao: p.observacao || null,
          createdBy: p.created_by || null,
        }));
      } else if (target.kind === "manual" && target.manual) {
        const base = target.manual.descricao;
        const { data, error } = await db
          .from("company_financial_transactions")
          .select(
            "id, company_id, reference_type, descricao, valor, data_pagamento, forma_pagamento, comprovante_url, observacao, created_by, created_at, data_vencimento",
          )
          .eq("company_id", target.companyId)
          .eq("tipo", "receita")
          .eq("status", "pago")
          .like("descricao", `%${PARTIAL_SUFFIX}`)
          .order("data_pagamento", { ascending: false });
        if (error) throw error;
        const key = partialKey({
          company_id: target.companyId,
          reference_type: target.manual.reference_type,
          descricao: base,
          data_vencimento: target.manual.data_vencimento,
        });
        sources = ((data || []) as any[])
          .filter((r) => partialKey(r) === key)
          .map((r) => ({
            id: r.id,
            kind: "manual" as const,
            valor: Number(r.valor) || 0,
            data: r.data_pagamento,
            forma: r.forma_pagamento,
            descricao: r.descricao,
            observacao: r.observacao,
            comprovanteUrl: r.comprovante_url || null,
            createdBy: r.created_by || null,
            createdAt: r.created_at || null,
          }));
      } else if (target.kind === "nf") {
        const { data, error } = await db
          .from("warehouse_expedition_payments")
          .select("id, valor, data_pagamento, forma_pagamento, descricao, pagador_nome, created_by, created_at")
          .eq("expedition_id", target.id)
          .order("data_pagamento", { ascending: false });
        if (error) throw error;
        sources = ((data || []) as any[]).map((r) => ({
          id: r.id,
          kind: "nf" as const,
          valor: Number(r.valor) || 0,
          data: r.data_pagamento,
          forma: r.forma_pagamento,
          descricao: r.descricao,
          observacao: r.pagador_nome ? `Pagador: ${r.pagador_nome}` : null,
          createdBy: r.created_by || null,
          createdAt: r.created_at || null,
        }));
      }

      const userIds = [...new Set(sources.map((s) => s.createdBy).filter(Boolean))] as string[];
      let profiles: { id: string; full_name: string | null }[] = [];
      if (userIds.length) {
        const { data: people } = await db.from("profiles").select("id, full_name").in("id", userIds);
        profiles = (people || []) as { id: string; full_name: string | null }[];
      }
      const nameById = new Map(profiles.map((p) => [p.id, p.full_name || null]));
      sources = sources.map((s) => ({
        ...s,
        responsavel: s.responsavel || (s.createdBy ? nameById.get(s.createdBy) || null : null),
      }));

      return buildTitlePayments(sources, advances);
    },
  });
