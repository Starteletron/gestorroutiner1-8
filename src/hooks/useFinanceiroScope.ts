import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { format } from "date-fns";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { usePersistentFilter } from "@/hooks/usePersistentFilter";
import { useCompetenceSelector } from "@/hooks/useCompetenceSelector";
import { isClienteAtivoNaCompetencia } from "@/lib/cliente-desde";

export interface FinanceiroCompany {
  id: string;
  razao_social: string;
  nome_fantasia: string | null;
  cnpj: string;
  regime_tributario: string | null;
  configuracoes: Record<string, boolean> | null;
}

/**
 * Escopo compartilhado das telas do Financeiro (contabilidade):
 * empresas visíveis ao usuário + competência selecionada (memorizada na sessão).
 */
export function useFinanceiroScope() {
  const { user, isAdmin } = useAuth();
  const [companyId, setCompanyId] = usePersistentFilter<string>("Financeiro:companyId", "");
  const {
    competences,
    selectedId: selectedCompetenceId,
    setSelectedId: setSelectedCompetenceId,
    selectedCompetence,
    goPrev,
    goNext,
    isChanging,
  } = useCompetenceSelector("Financeiro:competence");

  const competencia = selectedCompetence?.ano_mes || format(new Date(), "yyyy-MM");

  const { data: companies = [], isLoading } = useQuery({
    queryKey: ["companies-financeiro", user?.id, isAdmin],
    queryFn: async () => {
      let companyIds: string[] = [];
      if (!isAdmin && user?.id) {
        const { data: responsibles, error } = await supabase
          .from("company_responsibles")
          .select("company_id")
          .eq("user_id", user.id);
        if (error) throw error;
        if (!responsibles?.length) return [];
        companyIds = [...new Set(responsibles.map((r) => r.company_id))];
      }

      let query = supabase
        .from("companies")
        .select("id, razao_social, nome_fantasia, cnpj, regime_tributario, configuracoes, cliente_desde")
        .eq("status", "ativo")
        .order("razao_social");

      if (!isAdmin) query = query.in("id", companyIds);

      const { data, error } = await query;
      if (error) throw error;
      return (data as any[]).filter((c) => (c.configuracoes as any)?.financeiro_habilitado !== false) as FinanceiroCompany[];
    },
    enabled: !!user?.id,
  });

  const visibleCompanies = useMemo(
    () => companies.filter((c: any) => isClienteAtivoNaCompetencia(c.cliente_desde, competencia)),
    [companies, competencia],
  );

  const company = useMemo(
    () => visibleCompanies.find((c) => c.id === companyId) || null,
    [visibleCompanies, companyId],
  );

  return {
    companies: visibleCompanies,
    loadingCompanies: isLoading,
    companyId: company?.id || "",
    company,
    companyName: company ? company.nome_fantasia || company.razao_social : "",
    setCompanyId,
    competences,
    selectedCompetenceId,
    setSelectedCompetenceId,
    competencia,
    goPrev,
    goNext,
    isChanging,
  };
}

export type FinanceiroScope = ReturnType<typeof useFinanceiroScope>;
