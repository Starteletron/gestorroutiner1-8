import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { ContractForOrder, isContractAvailable } from "@/lib/lavajato-rules";

const db = supabase as any;

/** Contratos comerciais que o cliente pode usar hoje numa lavagem, com valores e desconto combinados. */
export const useLavaJatoCustomerContracts = (companyId?: string, customerId?: string | null) =>
  useQuery({
    queryKey: ["lavajato-open-contracts", companyId, customerId],
    enabled: !!companyId && !!customerId,
    queryFn: async () => {
      const { data, error } = await db
        .from("company_commercial_contract_customers")
        .select("contract:company_commercial_contracts!inner(id,contract_number,title,status,contract_type,start_date,end_date,payment_term_days,payment_condition,service_discount_type,service_discount_value,items:company_commercial_contract_items(service_catalog_id,unit_price))")
        .eq("company_id", companyId)
        .eq("customer_id", customerId);
      if (error) throw error;
      const today = new Date().toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo" });
      return ((data || []).map((row: any) => row.contract) as ContractForOrder[]).filter((c) => isContractAvailable(c, today));
    },
  });

/** Nome dos contratos da empresa, para identificar a lavagem na fila e no histórico. */
export const useLavaJatoContractNames = (companyId?: string, enabled = true) =>
  useQuery({
    queryKey: ["lavajato-contract-names", companyId],
    enabled: !!companyId && enabled,
    queryFn: async () => {
      const { data, error } = await db
        .from("company_commercial_contracts")
        .select("id, contract_number, title")
        .eq("company_id", companyId);
      if (error) throw error;
      return Object.fromEntries((data || []).map((c: any) => [c.id, `${c.contract_number} · ${c.title}`])) as Record<string, string>;
    },
  });
