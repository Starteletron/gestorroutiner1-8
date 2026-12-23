import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";

export type SpedyEnv = "sandbox" | "production";

export interface OfficeSpedyCredentialStatus {
  environment: SpedyEnv;
  configured: boolean;
  updated_at: string | null;
}

/**
 * Status das chaves da conta Spedy (escritório) por ambiente.
 * As chaves ficam criptografadas em public.office_spedy_credentials e nunca são
 * devolvidas ao navegador — só o indicador "configurada / não configurada".
 */
export function useOfficeSpedyCredentialsStatus(tenantId?: string | null) {
  return useQuery({
    queryKey: ["office-spedy-credentials", tenantId],
    enabled: !!tenantId,
    queryFn: async (): Promise<OfficeSpedyCredentialStatus[]> => {
      const { data, error } = await (supabase as any).rpc("get_office_spedy_credentials_status", {
        p_tenant_id: tenantId,
      });
      if (error) throw error;
      const rows = (data ?? []) as Array<{ environment: string; configured: boolean; updated_at: string | null }>;
      return (["production", "sandbox"] as SpedyEnv[]).map((env) => {
        const row = rows.find((r) => r.environment === env);
        return { environment: env, configured: !!row?.configured, updated_at: row?.updated_at ?? null };
      });
    },
  });
}

/** Salva (ou substitui) a chave da conta Spedy do escritório no ambiente informado. */
export async function saveOfficeSpedyKey(tenantId: string, environment: SpedyEnv, apiKey: string) {
  const value = apiKey.trim();
  if (!value) throw new Error("Informe a chave da conta Spedy.");
  if (value.includes("*")) {
    throw new Error("A chave está mascarada. Cole a chave completa gerada no painel da Spedy.");
  }
  const { error } = await (supabase as any).rpc("set_office_spedy_api_key", {
    p_tenant_id: tenantId,
    p_environment: environment,
    p_api_key: value,
  });
  if (error) throw error;
  // Mantém fiscal_settings em sincronia (é de onde a validação/sincronização lê a chave da conta).
  await (supabase as any).rpc("sync_office_spedy_key_to_fiscal_settings", { p_tenant_id: tenantId });
}

/** Remove a chave da conta Spedy do escritório no ambiente informado. */
export async function removeOfficeSpedyKey(tenantId: string, environment: SpedyEnv) {
  const { error } = await (supabase as any).rpc("set_office_spedy_api_key", {
    p_tenant_id: tenantId,
    p_environment: environment,
    p_api_key: "",
  });
  if (error) throw error;
  await (supabase as any).rpc("sync_office_spedy_key_to_fiscal_settings", { p_tenant_id: tenantId });
}

/**
 * Garante que a chave da conta salva no cofre do escritório esteja também em
 * fiscal_settings antes de validar/sincronizar a empresa na Spedy.
 */
export async function syncOfficeSpedyKeyToFiscalSettings(tenantId?: string | null) {
  // Sem tenant informado, o banco resolve pelo tenant do usuário logado.
  const { error } = await (supabase as any).rpc("sync_office_spedy_key_to_fiscal_settings", {
    p_tenant_id: tenantId ?? null,
  });
  if (error) {
    throw new Error(error.message || "Falha ao sincronizar a chave da conta Spedy com as configurações fiscais.");
  }
}

/** Invalida os caches que dependem da chave do escritório. */
export function useInvalidateOfficeSpedyCredentials() {
  const qc = useQueryClient();
  return (tenantId?: string | null) => {
    qc.invalidateQueries({ queryKey: ["office-spedy-credentials", tenantId] });
    qc.invalidateQueries({ queryKey: ["fiscal-company"] });
    qc.invalidateQueries({ queryKey: ["spedy-integration-companies", tenantId] });
  };
}
