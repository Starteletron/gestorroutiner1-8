import { createContext, useContext, useState, useEffect, ReactNode, useMemo } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "./AuthContext";
import { Tables } from "@/integrations/supabase/types";
import { expandClientModuleAliases, getCargoById, getClientRoleDefaultModules, normalizeClientModules } from "@/lib/client-modules";
import { loadCompanyCache, saveCompanyCache } from "@/lib/offline/companyCache";

type Company = Tables<"companies">;

interface ModuleConfig {
  pdvEnabled: boolean;
  financeiroEnabled: boolean;
  solicitacaoNotasEnabled: boolean;
  siteEnabled: boolean;
  gestaoArmazemEnabled: boolean;
}

interface ClientContextType {
  companies: Company[];
  selectedCompany: Company | null;
  setSelectedCompany: (company: Company | null) => void;
  loading: boolean;
  permissionsLoading: boolean;
  isPdvOnly: boolean;
  moduleConfig: ModuleConfig;
  memberModules: string[] | null; // null = all access (admin)
  memberWriteModules: string[] | null; // null = full write access
}

export const ClientContext = createContext<ClientContextType | undefined>(undefined);

export const useClient = () => {
  const context = useContext(ClientContext);
  if (!context) {
    // Return safe defaults when used outside ClientProvider (e.g. internal modules)
    return {
      companies: [],
      selectedCompany: null,
      setSelectedCompany: () => {},
      loading: false,
      permissionsLoading: false,
      isPdvOnly: false,
      moduleConfig: { 
        pdvEnabled: false, 
        financeiroEnabled: false, 
        solicitacaoNotasEnabled: false, 
        siteEnabled: false,
        gestaoArmazemEnabled: false,
      },
      memberModules: null,
      memberWriteModules: null,
    } as ClientContextType;
  }
  return context;
};

export const ClientProvider = ({ children }: { children: ReactNode }) => {
  const { user, profile, roles } = useAuth();
  const [companies, setCompanies] = useState<Company[]>([]);
  const [selectedCompany, setSelectedCompany] = useState<Company | null>(null);
  const [loading, setLoading] = useState(true);
  const [permissionsLoading, setPermissionsLoading] = useState(true);
  const [memberModules, setMemberModules] = useState<string[] | null>(null);
  const [memberWriteModules, setMemberWriteModules] = useState<string[] | null>(null);

  const isPdvOnly = roles.includes("cliente_pdv") && !roles.includes("cliente_admin");
  const isMasterInternal = profile?.user_type === "internal" && roles.includes("super_admin");

  // Compatibilidade para telas antigas: as flags agora refletem exclusivamente
  // as permissões do usuário, nunca configurações duplicadas da empresa.
  const moduleConfig = useMemo<ModuleConfig>(() => {
    const has = (module: string, prefix?: string) =>
      memberModules === null || memberModules.includes(module) ||
      (!!prefix && memberModules.some((item) => item.startsWith(prefix)));

    return {
      pdvEnabled: has("pdv", "pdv_"),
      financeiroEnabled: has("financeiro", "financeiro_"),
      solicitacaoNotasEnabled: has("solicitacoes") || has("financeiro_solicitacoes_nfe"),
      siteEnabled: has("site"),
      gestaoArmazemEnabled: has("gestao_armazem", "armazem_"),
    };
  }, [memberModules]);

  useEffect(() => {
    let cancelled = false;

    const fetchCompanies = async () => {
      setLoading(true);

      // Sem internet: usa direto o espelho local (PDV offline)
      if (user && !navigator.onLine) {
        const cache = loadCompanyCache(user.id);
        if (cache) {
          setCompanies(cache.companies as Company[]);
          setSelectedCompany(
            (cache.companies as Company[]).find((c) => c.id === cache.selectedCompanyId) ??
              (cache.companies.length === 1 ? (cache.companies[0] as Company) : null),
          );
          setMemberModules(cache.memberModules);
          setMemberWriteModules(cache.memberWriteModules);
          setPermissionsLoading(false);
          setLoading(false);
          return;
        }
      }

      const safety = setTimeout(() => {
        if (!cancelled) setLoading(false);
      }, 8000);

      if (!user) {
        if (!cancelled) {
          setCompanies([]);
          setSelectedCompany(null);
          setMemberModules(null);
          setMemberWriteModules(null);
          setPermissionsLoading(false);
          clearTimeout(safety);
          setLoading(false);
        }
        return;
      }

      try {
        const companyIds = new Set<string>();

        if (isMasterInternal && profile?.tenant_id) {
          const { data: tenantCompanies, error: tenantCompaniesError } = await supabase
            .from("companies")
            .select("*")
            .eq("tenant_id", profile.tenant_id)
            .eq("status", "ativo")
            .order("razao_social");

          if (!cancelled) {
            if (!tenantCompaniesError && tenantCompanies && tenantCompanies.length > 0) {
              setCompanies(tenantCompanies);
              setSelectedCompany((prev) => {
                if (prev && tenantCompanies.some((c) => c.id === prev.id)) return prev;
                return tenantCompanies[0];
              });
            } else {
              setCompanies([]);
              setSelectedCompany(null);
            }
          }
          return;
        }

        // Always check company_members to get ALL companies the user belongs to
        const { data: memberships } = await supabase
          .from("company_members")
          .select("company_id")
          .eq("user_id", user.id)
          .eq("status", "ativo");

        memberships?.forEach((m) => {
          if (m.company_id) companyIds.add(m.company_id);
        });

        // Also add profile.company_id as fallback
        if (profile?.company_id) {
          companyIds.add(profile.company_id);
        }

        if (companyIds.size === 0) {
          if (!cancelled) {
            setCompanies([]);
            setSelectedCompany(null);
            setMemberModules(null);
            setMemberWriteModules(null);
            setPermissionsLoading(false);
            setLoading(false);
          }
          return;
        }

        const ids = Array.from(companyIds);
        const { data: companiesData, error } = await supabase
          .from("companies")
          .select("*")
          .in("id", ids);

        if (!cancelled) {
          if (!error && companiesData && companiesData.length > 0) {
            setCompanies(companiesData);
            setSelectedCompany((prev) => {
              if (prev && companiesData.some((c) => c.id === prev.id)) return prev;
              return companiesData.length === 1 ? companiesData[0] : null;
            });
          } else {
            setCompanies([]);
            setSelectedCompany(null);
          }
        }
      } catch (err) {
        console.error("fetchCompanies error:", err);
        // Offline / falha de rede: usa o espelho local para não travar o PDV
        const cache = loadCompanyCache(user.id);
        if (!cancelled && cache) {
          setCompanies(cache.companies as Company[]);
          setSelectedCompany(
            (cache.companies as Company[]).find((c) => c.id === cache.selectedCompanyId) ??
              (cache.companies.length === 1 ? (cache.companies[0] as Company) : null),
          );
          setMemberModules(cache.memberModules);
          setMemberWriteModules(cache.memberWriteModules);
          setPermissionsLoading(false);
        }
      } finally {
        if (!cancelled) {
          clearTimeout(safety);
          setLoading(false);
        }
      }
    };

    fetchCompanies();

    return () => {
      cancelled = true;
    };
  }, [user?.id, profile?.company_id, profile?.tenant_id, profile?.user_type, isMasterInternal]);

  // Fetch member modules for current user + selected company
  useEffect(() => {
    let cancelled = false;

    if (!user || !selectedCompany) {
      setMemberModules(null);
      setMemberWriteModules(null);
      setPermissionsLoading(false);
      return;
    }

    // Offline: mantém as permissões salvas no espelho local
    if (!navigator.onLine) {
      const cache = loadCompanyCache(user.id);
      setMemberModules(cache?.memberModules ?? null);
      setMemberWriteModules(cache?.memberWriteModules ?? null);
      setPermissionsLoading(false);
      return;
    }


    const fetchMemberModules = async () => {
      setPermissionsLoading(true);
      const safety = setTimeout(() => {
        if (!cancelled) setPermissionsLoading(false);
      }, 5000);

      try {
        const { data: memberData } = await supabase
          .from("company_members")
          .select("modulos_cliente, modulos_escrita, role_cliente, funcao")
          .eq("user_id", user.id)
          .eq("company_id", selectedCompany.id)
          .eq("status", "ativo")
          .maybeSingle();

        if (cancelled) return;

        if (!memberData) {
          setMemberModules(null);
          setMemberWriteModules(null);
          return;
        }

        const roleDefaultModules = getClientRoleDefaultModules(memberData.role_cliente, roles);

        // Admin client roles keep full access when no explicit module list was configured.
        if (roleDefaultModules === null && !memberData.modulos_cliente) {
          setMemberModules(null);
          setMemberWriteModules(null);
          return;
        }

        const fallbackModules = getCargoById(memberData.funcao || "")?.defaultModules ?? [];
        const rawModules = memberData.modulos_cliente;
        const rawWriteModules = (memberData as any)?.modulos_escrita as string[] | null;
        const normalizedModules = expandClientModuleAliases(
          normalizeClientModules(
            rawModules ?? (Array.isArray(rawWriteModules) && rawWriteModules.length > 0 ? rawWriteModules : roleDefaultModules ?? fallbackModules)
          )
        );
        const normalizedWriteModules = expandClientModuleAliases(normalizeClientModules(rawWriteModules));
        const shouldHydrateLegacyWriteModules = rawModules === null && rawWriteModules === null;

        setMemberModules(normalizedModules);
        setMemberWriteModules(shouldHydrateLegacyWriteModules ? expandClientModuleAliases(normalizeClientModules(roleDefaultModules ?? fallbackModules)) : normalizedWriteModules);
      } catch (err) {
        console.error("fetchMemberModules error:", err);
      } finally {
        if (!cancelled) {
          clearTimeout(safety);
          setPermissionsLoading(false);
        }
      }
    };

    fetchMemberModules();

    return () => {
      cancelled = true;
    };
  }, [user?.id, selectedCompany?.id, roles]);

  // Mantém um espelho local do contexto da empresa para o PDV funcionar offline
  useEffect(() => {
    if (!user?.id || companies.length === 0) return;
    saveCompanyCache({
      userId: user.id,
      companies,
      selectedCompanyId: selectedCompany?.id ?? null,
      memberModules,
      memberWriteModules,
    });
  }, [user?.id, companies, selectedCompany?.id, memberModules, memberWriteModules]);


  return (
    <ClientContext.Provider
      value={{
        companies,
        selectedCompany,
        setSelectedCompany,
        loading,
        permissionsLoading,
        isPdvOnly,
        moduleConfig,
        memberModules,
        memberWriteModules,
      }}
    >
      {children}
    </ClientContext.Provider>
  );
};