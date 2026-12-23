import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import type { CustomerAdvanceUsage } from "@/lib/customer-advances";

const db = supabase as any;

/** Título financeiro (lançamento de receita) que recebeu a compensação do adiantamento. */
export interface UsageTitleInfo {
  id: string;
  descricao: string | null;
  numero_nota: string | null;
  data_pagamento: string | null;
  status: string | null;
  contract_id: string | null;
  reference_type: string | null;
  reference_id: string | null;
  forma_pagamento: string | null;
}

export interface AdvanceUsageContext {
  /** created_by -> nome do usuário responsável. */
  profiles: Record<string, string>;
  /** usage.id -> título financeiro compensado. */
  titles: Record<string, UsageTitleInfo>;
  /** contract_id -> identificação do contrato. */
  contracts: Record<string, string>;
}

const digits = (v?: string | null) => String(v || "").replace(/\D/g, "");

const refNumber = (u: CustomerAdvanceUsage) => {
  const m = String(u.referencia || "").match(/(\d{1,12})/);
  return m ? m[1] : "";
};

const day = (v?: string | null) => String(v || "").slice(0, 10);

/**
 * Liga cada utilização ao lançamento financeiro original (company_financial_transactions)
 * pela empresa + número do documento/NF + valor + data. Somente leitura: não cria histórico paralelo.
 */
const pickTitle = (u: CustomerAdvanceUsage, txs: any[]): UsageTitleInfo | null => {
  const sameCompany = txs.filter((t) => t.company_id === u.company_id);
  const valor = Number(u.valor) || 0;
  const byValor = sameCompany.filter((t) => Math.abs((Number(t.valor) || 0) - valor) < 0.01);
  const num = refNumber(u);
  if (num) {
    const byNum = byValor.filter((t) => digits(t.numero_nota) === num);
    if (byNum.length) return byNum[0] as UsageTitleInfo;
  }
  const sameDate = byValor.filter((t) => day(t.data_pagamento) === day(u.data));
  if (sameDate.length) return sameDate[0] as UsageTitleInfo;
  if (byValor.length === 1) return byValor[0] as UsageTitleInfo;
  if (num) {
    const byNumOnly = sameCompany.filter((t) => digits(t.numero_nota) === num);
    if (byNumOnly.length === 1) return byNumOnly[0] as UsageTitleInfo;
  }
  return null;
};

/** Contexto das compensações: título financeiro, contrato relacionado e usuário responsável. */
export function useAdvanceUsageContext(usages: CustomerAdvanceUsage[]) {
  const usageIds = usages.map((u) => u.id).sort();
  const companyIds = [...new Set(usages.map((u) => u.company_id))].sort();
  const userIds = [...new Set(usages.map((u) => u.created_by).filter(Boolean))].sort() as string[];

  return useQuery({
    queryKey: ["advance-usage-context", usageIds.join(","), userIds.join(",")],
    enabled: usages.length > 0,
    queryFn: async (): Promise<AdvanceUsageContext> => {
      const [profilesRes, txsRes] = await Promise.all([
        userIds.length
          ? db.from("profiles").select("id, full_name, display_name, email").in("id", userIds)
          : Promise.resolve({ data: [], error: null }),
        db
          .from("company_financial_transactions")
          .select(
            "id, company_id, descricao, numero_nota, valor, data_pagamento, status, contract_id, reference_type, reference_id, forma_pagamento",
          )
          .in("company_id", companyIds)
          .eq("tipo", "receita")
          .in("forma_pagamento", ["Adiantamento", "custom:Adiantamento"])
          .order("data_pagamento", { ascending: false })
          .limit(3000),
      ]);
      if (txsRes.error) throw txsRes.error;

      const profiles: Record<string, string> = {};
      ((profilesRes.data || []) as any[]).forEach((p) => {
        profiles[p.id] = p.display_name || p.full_name || p.email || "Usuário";
      });

      const txs = (txsRes.data || []) as any[];
      const titles: Record<string, UsageTitleInfo> = {};
      const contractIds = new Set<string>();
      usages.forEach((u) => {
        const t = pickTitle(u, txs);
        if (!t) return;
        titles[u.id] = t;
        if (t.contract_id) contractIds.add(t.contract_id);
      });

      const contracts: Record<string, string> = {};
      if (contractIds.size) {
        const { data } = await db
          .from("company_commercial_contracts")
          .select("id, contract_number, title")
          .in("id", [...contractIds]);
        ((data || []) as any[]).forEach((c) => {
          const label = [c.contract_number ? `Contrato ${c.contract_number}` : null, c.title].filter(Boolean).join(" · ");
          contracts[c.id] = label || "Contrato";
        });
      }

      return { profiles, titles, contracts };
    },
  });
}
