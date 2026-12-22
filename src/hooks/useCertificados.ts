import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { fetchAllPages } from "@/hooks/useOfficeCompanies";

const db = supabase as any;

export interface CertCompanyRow {
  id: string;
  razao_social: string | null;
  nome_fantasia: string | null;
  cnpj: string | null;
  status: string | null;
  tenant_id: string | null;
  certificado_digital_tipo: string | null;
  certificado_digital_valor: number | null;
  certificado_digital_vencimento: string | null;
  certificate_status: string | null;
  certificate_type: string | null;
  certificate_valid_until: string | null;
  certificate_holder_name: string | null;
  certificate_uploaded_at: string | null;
  certificate_storage_path: string | null;
  certificate_environment: string | null;
  responsavel_interno: string | null;
}

export interface CertEnvRow {
  id: string;
  company_id: string;
  environment: string | null;
  certificate_status: string | null;
  certificate_type: string | null;
  certificate_valid_until: string | null;
  certificate_holder_name: string | null;
  certificate_uploaded_at: string | null;
  certificate_storage_path: string | null;
}

export interface CertResponsavelLink {
  company_id: string;
  principal: boolean | null;
  responsavel: { id: string; nome: string } | null;
}

export interface CertHistoryRow {
  id: string;
  company_id: string;
  action: string;
  certificate_type: string | null;
  certificate_valid_until: string | null;
  certificate_value: number | null;
  notes: string | null;
  changed_by_name: string | null;
  created_at: string;
}

const COMPANY_FIELDS =
  "id, razao_social, nome_fantasia, cnpj, status, tenant_id, certificado_digital_tipo, certificado_digital_valor, certificado_digital_vencimento, certificate_status, certificate_type, certificate_valid_until, certificate_holder_name, certificate_uploaded_at, certificate_storage_path, certificate_environment, responsavel_interno";

/** Empresas visíveis ao usuário (respeitando RLS e responsabilidade do colaborador). */
export function useCertCompanies() {
  const { user, profile, isAdmin, isSuperAdmin, roles } = useAuth();
  const fullAccess = isAdmin || isSuperAdmin || roles.includes("socio_admin");

  return useQuery({
    queryKey: ["cert-manager-companies", profile?.tenant_id, fullAccess, user?.id],
    queryFn: async (): Promise<CertCompanyRow[]> => {
      let allowedIds: string[] | null = null;
      if (!fullAccess) {
        if (!user?.id) return [];
        const { data: resp, error } = await db
          .from("company_responsibles")
          .select("company_id")
          .eq("user_id", user.id);
        if (error) throw error;
        allowedIds = [...new Set<string>((resp || []).map((r: { company_id: string }) => r.company_id))];
        if (allowedIds.length === 0) return [];
      }
      return fetchAllPages<CertCompanyRow>((from, to) => {
        let q = db.from("companies").select(COMPANY_FIELDS).order("razao_social").order("id").range(from, to);
        if (allowedIds) q = q.in("id", allowedIds);
        else if (profile?.tenant_id) q = q.eq("tenant_id", profile.tenant_id);
        return q;
      });
    },
  });
}

/** Certificados por ambiente (Produção/Homologação) de todas as empresas visíveis. */
export function useCertEnvRows() {
  return useQuery({
    queryKey: ["cert-manager-env-rows"],
    queryFn: () =>
      fetchAllPages<CertEnvRow>((from, to) =>
        db
          .from("company_certificates")
          .select("id, company_id, environment, certificate_status, certificate_type, certificate_valid_until, certificate_holder_name, certificate_uploaded_at, certificate_storage_path")
          .order("id")
          .range(from, to),
      ),
  });
}

/** Responsáveis técnicos vinculados às empresas (para filtro e coluna). */
export function useCertResponsaveis() {
  return useQuery({
    queryKey: ["cert-manager-responsaveis"],
    queryFn: () =>
      fetchAllPages<CertResponsavelLink>((from, to) =>
        db
          .from("company_responsaveis_tecnicos")
          .select("company_id, principal, responsavel:responsaveis_tecnicos(id, nome)")
          .order("id")
          .range(from, to),
      ),
  });
}

/** Histórico de alterações de certificados (tabela criada pela migration). */
export function useCertHistory() {
  return useQuery({
    queryKey: ["cert-manager-history"],
    queryFn: async (): Promise<CertHistoryRow[]> => {
      const { data, error } = await db
        .from("certificate_history")
        .select("id, company_id, action, certificate_type, certificate_valid_until, certificate_value, notes, changed_by_name, created_at")
        .order("created_at", { ascending: false })
        .limit(300);
      if (error) {
        if (/does not exist|schema cache/i.test(String(error.message))) return [];
        throw error;
      }
      return (data || []) as CertHistoryRow[];
    },
  });
}
