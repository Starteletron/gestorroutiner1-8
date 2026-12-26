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

/**
 * Serviços previstos no contrato (company_commercial_contract_items.service_catalog_id).
 * Usado para limitar a troca de lavagem aos serviços do contrato vinculado à ordem.
 */
export const useLavaJatoContractServiceIds = (companyId?: string, contractId?: string | null) =>
  useQuery({
    queryKey: ["lavajato-contract-service-ids", companyId, contractId],
    enabled: !!companyId && !!contractId,
    queryFn: async () => {
      const { data, error } = await db
        .from("company_commercial_contract_items")
        .select("service_catalog_id")
        .eq("company_id", companyId)
        .eq("contract_id", contractId);
      if (error) throw error;
      return new Set<string>(((data || []) as any[]).map((i) => i.service_catalog_id).filter(Boolean));
    },
  });

export interface LavaJatoContractInfo {
  id: string;
  contract_number: string | null;
  title: string | null;
  counterparty_name: string | null;
  counterparty_document: string | null;
  status: string | null;
  start_date: string | null;
  end_date: string | null;
  /** Rótulo pronto "número · título". */
  name: string;
}

/**
 * Dados completos dos contratos da empresa (número, título, contratante, documento e situação).
 * Usado no detalhamento da lavagem contratual. Inclui contratos já encerrados, para preservar
 * a identificação das lavagens realizadas durante a vigência.
 */
export const useLavaJatoContractDetails = (companyId?: string, enabled = true) =>
  useQuery({
    queryKey: ["lavajato-contract-details", companyId],
    enabled: !!companyId && enabled,
    queryFn: async () => {
      const { data, error } = await db
        .from("company_commercial_contracts")
        .select("id, contract_number, title, counterparty_name, counterparty_document, status, start_date, end_date")
        .eq("company_id", companyId);
      if (error) throw error;
      return Object.fromEntries(
        ((data || []) as any[]).map((c) => [
          c.id,
          {
            id: c.id,
            contract_number: c.contract_number ?? null,
            title: c.title ?? null,
            counterparty_name: c.counterparty_name ?? null,
            counterparty_document: c.counterparty_document ?? null,
            status: c.status ?? null,
            start_date: c.start_date ?? null,
            end_date: c.end_date ?? null,
            name: [c.contract_number, c.title].filter(Boolean).join(" · ") || "Contrato vinculado",
          } as LavaJatoContractInfo,
        ]),
      ) as Record<string, LavaJatoContractInfo>;
    },
  });
