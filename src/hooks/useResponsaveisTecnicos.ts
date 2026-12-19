import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useTenant } from "@/contexts/TenantContext";
import type {
  CompanyResponsavelLink,
  ResponsavelTecnico,
  ResponsavelTecnicoInput,
} from "@/lib/responsaveis-tecnicos";

const db = supabase as any;

export const RESPONSAVEIS_KEY = "responsaveis-tecnicos";
export const COMPANY_RESPONSAVEIS_KEY = "company-responsaveis-tecnicos";

/** Resolve o tenant do usuário logado: usa o contexto e, se necessário, o perfil no banco. */
async function resolveTenantId(tenantId?: string | null): Promise<string | null> {
  if (tenantId) return tenantId;
  const { data: authData } = await supabase.auth.getUser();
  const userId = authData?.user?.id;
  if (!userId) return null;
  const { data: profile } = await db
    .from("profiles")
    .select("tenant_id")
    .eq("id", userId)
    .maybeSingle();
  return (profile as any)?.tenant_id || null;
}

/** Traduz erros técnicos do PostgREST/Supabase em mensagens claras para o usuário. */
export function friendlyResponsavelError(err: any): string {
  const msg = String(err?.message || err?.details || err || "");
  if (/schema cache|does not exist|relation .* does not exist/i.test(msg)) {
    return "A estrutura de Responsáveis Técnicos ainda não está disponível no banco. Aguarde alguns instantes e recarregue a página.";
  }
  if (msg.includes("uq_responsaveis_tecnicos_tenant_cpf")) {
    return "Já existe um responsável técnico cadastrado com este CPF.";
  }
  if (msg.includes("uq_responsaveis_tecnicos_tenant_crc")) {
    return "Já existe um responsável técnico cadastrado com este CRC/UF.";
  }
  if (/inativos não podem ser vinculados/i.test(msg)) {
    return "Responsáveis técnicos inativos não podem ser vinculados a empresas.";
  }
  if (/outro escritório/i.test(msg)) {
    return "O responsável técnico pertence a outro escritório.";
  }
  if (/row-level security|permission denied/i.test(msg)) {
    return "Sem permissão para esta operação. Verifique se o seu usuário é administrador do escritório.";
  }
  return msg || "Erro ao salvar responsável técnico.";
}

export interface ResponsavelComVinculos extends ResponsavelTecnico {
  empresas_vinculadas: number;
}

/** Tenant efetivo do usuário: contexto do escritório com fallback para o perfil no banco. */
export function useResolvedTenantId() {
  const { tenant } = useTenant();
  const contextTenantId = tenant?.id || null;

  return useQuery({
    queryKey: ["resolved-tenant-id", contextTenantId],
    enabled: !contextTenantId,
    staleTime: 5 * 60 * 1000,
    queryFn: () => resolveTenantId(null),
  });
}

/** Lista os responsáveis técnicos do escritório (tenant) com a contagem de empresas vinculadas. */
export function useResponsaveisTecnicos() {
  const { tenant } = useTenant();
  const { data: fallbackTenantId } = useResolvedTenantId();
  const tenantId = tenant?.id || fallbackTenantId || null;

  return useQuery({
    queryKey: [RESPONSAVEIS_KEY, tenantId],
    enabled: !!tenantId,
    queryFn: async (): Promise<ResponsavelComVinculos[]> => {
      const { data, error } = await db
        .from("responsaveis_tecnicos")
        .select("*")
        .eq("tenant_id", tenantId)
        .order("nome", { ascending: true });
      if (error) throw error;

      const { data: links, error: linksError } = await db
        .from("company_responsaveis_tecnicos")
        .select("responsavel_id, company_id");
      if (linksError) throw linksError;

      const counts = new Map<string, number>();
      (links || []).forEach((l: any) => {
        counts.set(l.responsavel_id, (counts.get(l.responsavel_id) || 0) + 1);
      });

      return (data || []).map((r: any) => ({
        ...r,
        empresas_vinculadas: counts.get(r.id) || 0,
      }));
    },
  });
}

/** Vínculos de responsáveis técnicos de uma empresa, com os dados completos do contador. */
export function useCompanyResponsaveisTecnicos(companyId: string | null | undefined) {
  return useQuery({
    queryKey: [COMPANY_RESPONSAVEIS_KEY, companyId],
    enabled: !!companyId,
    queryFn: async (): Promise<CompanyResponsavelLink[]> => {
      const { data, error } = await db
        .from("company_responsaveis_tecnicos")
        .select("id, company_id, responsavel_id, principal, funcao, created_at, responsavel:responsaveis_tecnicos(*)")
        .eq("company_id", companyId)
        .order("principal", { ascending: false });
      if (error) throw error;
      return (data || []) as CompanyResponsavelLink[];
    },
  });
}

export function useSaveResponsavelTecnico() {
  const { tenant } = useTenant();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, input }: { id?: string; input: ResponsavelTecnicoInput }) => {
      if (id) {
        const { data, error } = await db
          .from("responsaveis_tecnicos")
          .update(input)
          .eq("id", id)
          .select("*")
          .single();
        if (error) throw error;
        return data as ResponsavelTecnico;
      }
      const tenantId = await resolveTenantId(tenant?.id);
      if (!tenantId) throw new Error("Escritório não identificado. Faça login novamente ou contate o administrador.");
      const { data, error } = await db
        .from("responsaveis_tecnicos")
        .insert({ ...input, tenant_id: tenantId })
        .select("*")
        .single();
      if (error) throw error;
      return data as ResponsavelTecnico;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: [RESPONSAVEIS_KEY] });
      qc.invalidateQueries({ queryKey: [COMPANY_RESPONSAVEIS_KEY] });
    },
  });
}

export function useToggleResponsavelAtivo() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, ativo }: { id: string; ativo: boolean }) => {
      const { error } = await db.from("responsaveis_tecnicos").update({ ativo }).eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: [RESPONSAVEIS_KEY] });
      qc.invalidateQueries({ queryKey: [COMPANY_RESPONSAVEIS_KEY] });
    },
  });
}

export function useDeleteResponsavelTecnico() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await db.from("responsaveis_tecnicos").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: [RESPONSAVEIS_KEY] });
      qc.invalidateQueries({ queryKey: [COMPANY_RESPONSAVEIS_KEY] });
    },
  });
}

export interface ResponsavelCompanyLink {
  id: string;
  company_id: string;
  responsavel_id: string;
  principal: boolean;
  funcao: string | null;
}

/** Empresas às quais um responsável técnico está vinculado. */
export function useResponsavelCompanyLinks(responsavelId: string | null | undefined) {
  return useQuery({
    queryKey: ["responsavel-company-links", responsavelId],
    enabled: !!responsavelId,
    queryFn: async (): Promise<ResponsavelCompanyLink[]> => {
      const { data, error } = await db
        .from("company_responsaveis_tecnicos")
        .select("id, company_id, responsavel_id, principal, funcao")
        .eq("responsavel_id", responsavelId);
      if (error) throw error;
      return (data || []) as ResponsavelCompanyLink[];
    },
  });
}

/** Substitui as empresas vinculadas a um responsável técnico (mantém principal/função). */
export function useSaveResponsavelCompanies() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({
      responsavelId,
      vinculos,
    }: {
      responsavelId: string;
      vinculos: { company_id: string; principal: boolean; funcao: string | null }[];
    }) => {
      const { data: existing, error: exErr } = await db
        .from("company_responsaveis_tecnicos")
        .select("id, company_id")
        .eq("responsavel_id", responsavelId);
      if (exErr) throw exErr;

      const existingMap = new Map<string, string>();
      (existing || []).forEach((e: any) => existingMap.set(e.company_id, e.id));

      const desiredIds = new Set(vinculos.map((v) => v.company_id));

      // Remove vínculos de empresas que não estão mais selecionadas
      for (const e of (existing || []) as any[]) {
        if (!desiredIds.has(e.company_id)) {
          const { error } = await db.from("company_responsaveis_tecnicos").delete().eq("id", e.id);
          if (error) throw error;
        }
      }

      // Garante um único principal por empresa: zera o principal dos demais responsáveis
      for (const v of vinculos) {
        if (!v.principal) continue;
        const { error } = await db
          .from("company_responsaveis_tecnicos")
          .update({ principal: false })
          .eq("company_id", v.company_id)
          .neq("responsavel_id", responsavelId);
        if (error) throw error;
      }

      for (const v of vinculos) {
        const existingId = existingMap.get(v.company_id);
        if (existingId) {
          const { error } = await db
            .from("company_responsaveis_tecnicos")
            .update({ principal: v.principal, funcao: v.funcao })
            .eq("id", existingId);
          if (error) throw error;
        } else {
          const { error } = await db.from("company_responsaveis_tecnicos").insert({
            company_id: v.company_id,
            responsavel_id: responsavelId,
            principal: v.principal,
            funcao: v.funcao,
          });
          if (error) throw error;
        }
      }
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: [RESPONSAVEIS_KEY] });
      qc.invalidateQueries({ queryKey: [COMPANY_RESPONSAVEIS_KEY] });
      qc.invalidateQueries({ queryKey: ["responsavel-company-links"] });
    },
  });
}

/** Substitui os vínculos de uma empresa pelos informados (mantém principal/função). */
export function useSaveCompanyResponsaveis() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({
      companyId,
      vinculos,
    }: {
      companyId: string;
      vinculos: { responsavel_id: string; principal: boolean; funcao: string | null }[];
    }) => {
      const { data: existing, error: exErr } = await db
        .from("company_responsaveis_tecnicos")
        .select("id, responsavel_id")
        .eq("company_id", companyId);
      if (exErr) throw exErr;

      const existingMap = new Map<string, string>();
      (existing || []).forEach((e: any) => existingMap.set(e.responsavel_id, e.id));

      const desiredIds = new Set(vinculos.map((v) => v.responsavel_id));

      // Remove vínculos que não estão mais selecionados
      const toRemove = (existing || []).filter((e: any) => !desiredIds.has(e.responsavel_id));
      for (const r of toRemove) {
        const { error } = await db.from("company_responsaveis_tecnicos").delete().eq("id", r.id);
        if (error) throw error;
      }

      // Primeiro zera "principal" dos existentes para evitar conflito no índice único
      if (vinculos.some((v) => v.principal)) {
        const { error } = await db
          .from("company_responsaveis_tecnicos")
          .update({ principal: false })
          .eq("company_id", companyId);
        if (error) throw error;
      }

      for (const v of vinculos) {
        const existingId = existingMap.get(v.responsavel_id);
        if (existingId) {
          const { error } = await db
            .from("company_responsaveis_tecnicos")
            .update({ principal: v.principal, funcao: v.funcao })
            .eq("id", existingId);
          if (error) throw error;
        } else {
          const { error } = await db.from("company_responsaveis_tecnicos").insert({
            company_id: companyId,
            responsavel_id: v.responsavel_id,
            principal: v.principal,
            funcao: v.funcao,
          });
          if (error) throw error;
        }
      }
    },
    onSuccess: (_d, vars) => {
      qc.invalidateQueries({ queryKey: [COMPANY_RESPONSAVEIS_KEY, vars.companyId] });
      qc.invalidateQueries({ queryKey: [RESPONSAVEIS_KEY] });
    },
  });
}
