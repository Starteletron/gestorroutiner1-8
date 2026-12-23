import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import type { CustomerAdvance, CustomerAdvanceUsage } from "@/lib/customer-advances";

export interface BankAccountOption {
  id: string;
  banco: string;
  agencia: string | null;
  conta: string;
  tipo_conta: string | null;
}

export interface PdvCustomerOption {
  id: string;
  nome: string;
  cpf_cnpj: string | null;
}

/** Adiantamentos e utilizações da empresa (inclui cancelados para o histórico). */
export function useCustomerAdvances(companyId: string) {
  const advancesQuery = useQuery({
    queryKey: ["customer-advances", companyId],
    queryFn: async () => {
      const { data, error } = await (supabase as any)
        .from("customer_advances")
        .select(
          "id, company_id, customer_id, customer_key, cliente_nome, cliente_doc, valor, data_recebimento, forma_pagamento, bank_account_id, observacao, comprovante_path, status, created_at",
        )
        .eq("company_id", companyId)
        .order("data_recebimento", { ascending: false })
        .order("created_at", { ascending: false });
      if (error) throw error;
      return (data || []) as CustomerAdvance[];
    },
    enabled: !!companyId,
  });

  const usagesQuery = useQuery({
    queryKey: ["customer-advance-usages", companyId],
    queryFn: async () => {
      const { data, error } = await (supabase as any)
        .from("customer_advance_usages")
        .select("id, company_id, advance_id, operation_id, valor, data, referencia, descricao, status, estornado_em, created_by, created_at")
        .eq("company_id", companyId)
        .order("data", { ascending: false })
        .order("created_at", { ascending: false });
      if (error) throw error;
      return (data || []) as CustomerAdvanceUsage[];
    },
    enabled: !!companyId,
  });

  return {
    advances: advancesQuery.data || [],
    usages: usagesQuery.data || [],
    isLoading: advancesQuery.isLoading || usagesQuery.isLoading,
    isError: advancesQuery.isError || usagesQuery.isError,
    error: advancesQuery.error || usagesQuery.error,
    refetch: () => {
      void advancesQuery.refetch();
      void usagesQuery.refetch();
    },
  };
}

/** Adiantamentos e utilizações de várias empresas de uma vez (visão por empresa do escritório). */
export function useCustomerAdvancesMulti(companyIds: string[]) {
  const ids = [...companyIds].sort();
  const enabled = ids.length > 0;

  const advancesQuery = useQuery({
    queryKey: ["customer-advances-multi", ids],
    queryFn: async () => {
      const { data, error } = await (supabase as any)
        .from("customer_advances")
        .select(
          "id, company_id, customer_id, customer_key, cliente_nome, cliente_doc, valor, data_recebimento, forma_pagamento, bank_account_id, observacao, comprovante_path, status, created_at",
        )
        .in("company_id", ids)
        .order("data_recebimento", { ascending: false })
        .order("created_at", { ascending: false });
      if (error) throw error;
      return (data || []) as CustomerAdvance[];
    },
    enabled,
  });

  const usagesQuery = useQuery({
    queryKey: ["customer-advance-usages-multi", ids],
    queryFn: async () => {
      const { data, error } = await (supabase as any)
        .from("customer_advance_usages")
        .select("id, company_id, advance_id, operation_id, valor, data, referencia, descricao, status, estornado_em, created_by, created_at")
        .in("company_id", ids)
        .order("data", { ascending: false })
        .order("created_at", { ascending: false });
      if (error) throw error;
      return (data || []) as CustomerAdvanceUsage[];
    },
    enabled,
  });

  return {
    advances: advancesQuery.data || [],
    usages: usagesQuery.data || [],
    isLoading: enabled && (advancesQuery.isLoading || usagesQuery.isLoading),
    isError: advancesQuery.isError || usagesQuery.isError,
    error: advancesQuery.error || usagesQuery.error,
  };
}

/** Contas bancárias ativas da empresa para o campo "Conta Bancária". */
export function useBankAccounts(companyId: string) {
  return useQuery({
    queryKey: ["customer-advances-bank-accounts", companyId],
    queryFn: async () => {
      const { data, error } = await (supabase as any)
        .from("company_bank_accounts")
        .select("id, banco, agencia, conta, tipo_conta")
        .eq("company_id", companyId)
        .eq("ativo", true)
        .order("banco");
      if (error) throw error;
      return (data || []) as BankAccountOption[];
    },
    enabled: !!companyId,
  });
}

/** Contas bancárias ativas de várias empresas (visão por empresa do escritório). */
export function useBankAccountsMulti(companyIds: string[]) {
  const ids = [...companyIds].sort();
  return useQuery({
    queryKey: ["customer-advances-bank-accounts-multi", ids],
    queryFn: async () => {
      const { data, error } = await (supabase as any)
        .from("company_bank_accounts")
        .select("id, company_id, banco, agencia, conta, tipo_conta")
        .in("company_id", ids)
        .eq("ativo", true)
        .order("banco");
      if (error) throw error;
      return (data || []) as (BankAccountOption & { company_id: string })[];
    },
    enabled: ids.length > 0,
  });
}

/** Clientes cadastrados no PDV da empresa (combobox do novo adiantamento). */
export function usePdvCustomers(companyId: string) {
  return useQuery({
    queryKey: ["customer-advances-pdv-customers", companyId],
    queryFn: async () => {
      const { data, error } = await (supabase as any)
        .from("pdv_customers")
        .select("id, nome, cpf_cnpj")
        .eq("company_id", companyId)
        .order("nome")
        .limit(2000);
      if (error) throw error;
      return (data || []) as PdvCustomerOption[];
    },
    enabled: !!companyId,
  });
}

export interface NewAdvancePayload {
  company_id: string;
  customer_id: string | null;
  customer_key: string;
  cliente_nome: string;
  cliente_doc: string | null;
  valor: number;
  data_recebimento: string;
  forma_pagamento: string | null;
  bank_account_id: string | null;
  observacao: string | null;
  status: "ativo";
}

export function useCreateCustomerAdvance() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (payload: NewAdvancePayload) => {
      const { data, error } = await (supabase as any)
        .from("customer_advances")
        .insert(payload)
        .select("id")
        .single();
      if (error) throw error;
      return data as { id: string };
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["customer-advances"] });
      void qc.invalidateQueries({ queryKey: ["customer-advance-usages"] });
    },
  });
}

export function useCancelCustomerAdvance() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (advanceId: string) => {
      const { data, error } = await (supabase as any).rpc("cancel_customer_advance", {
        p_advance_id: advanceId,
      });
      if (error) throw error;
      return data;
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["customer-advances"] });
      void qc.invalidateQueries({ queryKey: ["customer-advance-usages"] });
    },
  });
}
