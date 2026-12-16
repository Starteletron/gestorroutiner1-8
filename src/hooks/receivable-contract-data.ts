import { supabase } from "@/integrations/supabase/client";
import { confirmedContractServices } from "@/lib/receivable-contracts";

/** Company-scoped, paginated catalog for display-only recovery of missing links. */
export async function readReceivableContracts(companyIds: string[]) {
  const contracts: any[] = [];
  const items: any[] = [];
  for (const [table, columns, target] of [
    ["company_commercial_contracts", "*", contracts],
    ["company_commercial_contract_items", "id, contract_id, service_catalog_id", items],
  ] as const) {
    for (let from = 0; ; from += 500) {
      const { data, error } = await (supabase as any).from(table).select(columns)
        .in("company_id", companyIds).order("id").range(from, from + 499);
      if (error) throw error;
      target.push(...(data || []));
      if (!data || data.length < 500) break;
    }
  }
  return { contracts, items: [...items, ...confirmedContractServices(contracts)] };
}