import { createContext, useContext, useEffect, useState, ReactNode, useMemo } from "react";
import { useAuth } from "@/contexts/AuthContext";
import { supabase } from "@/integrations/supabase/client";

export type TenantModule = 
  | 'dashboard'
  | 'agenda' 
  | 'conversas' 
  | 'processual' 
  | 'dp' 
  | 'fiscal' 
  | 'contabil' 
  | 'financeiro' 
  | 'certificados' 
  | 'gestao_financeira'
  | 'gestao_armazem'
  | 'gestao_pedidos'
  | 'clientes';

export const ALL_MODULES: { id: TenantModule; label: string }[] = [
  { id: 'dashboard', label: 'Início' },
  { id: 'agenda', label: 'Agenda' },
  { id: 'conversas', label: 'Conversas' },
  { id: 'processual', label: 'Processual' },
  { id: 'dp', label: 'Departamento Pessoal' },
  { id: 'fiscal', label: 'Fiscal' },
  { id: 'contabil', label: 'Contábil' },
  { id: 'financeiro', label: 'Financeiro' },
  { id: 'certificados', label: 'Certificados Digitais' },
  { id: 'gestao_financeira', label: 'Gestão Financeira' },
  { id: 'gestao_armazem', label: 'Gestão de Armazém' },
  { id: 'gestao_pedidos', label: 'Gestão de Pedidos' },
  { id: 'clientes', label: 'Clientes' },
];

export interface Tenant {
  id: string;
  nome: string;
  cnpj: string | null;
  email: string | null;
  telefone: string | null;
  logo_url: string | null;
  plano: string;
  valor_mensal: number;
  dia_vencimento: number;
  status: 'ativo' | 'suspenso' | 'cancelado';
  limite_empresas: number;
  limite_usuarios: number;
  modulos_habilitados: TenantModule[];
  created_at: string;
}

interface TenantContextType {
  tenant: Tenant | null;
  loading: boolean;
  hasModule: (module: TenantModule) => boolean;
  refreshTenant: () => Promise<void>;
}

const TenantContext = createContext<TenantContextType | undefined>(undefined);

export const useTenant = () => {
  const context = useContext(TenantContext);
  if (!context) {
    throw new Error("useTenant must be used within a TenantProvider");
  }
  return context;
};

export const TenantProvider = ({ children }: { children: ReactNode }) => {
  const { user, profile, loading: authLoading, isSuperAdmin } = useAuth();
  const [tenant, setTenant] = useState<Tenant | null>(null);
  const [loading, setLoading] = useState(true);

  const fetchTenant = async () => {
    if (!user || !(profile as any)?.tenant_id) {
      setTenant(null);
      setLoading(false);
      return;
    }

    const safety = setTimeout(() => {
      setLoading(false);
    }, 5000);

    try {
      const { data, error } = await (supabase
        .from("tenants" as any)
        .select("*")
        .eq("id", (profile as any).tenant_id)
        .single() as any);

      if (error) {
        console.error("Error fetching tenant:", error);
        setTenant(null);
      } else {
        setTenant(data as Tenant);
      }
    } catch (err) {
      console.error("Error fetching tenant:", err);
      setTenant(null);
    } finally {
      clearTimeout(safety);
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!authLoading) {
      fetchTenant();
    }
  }, [user, (profile as any)?.tenant_id, authLoading]);

  const hasModule = useMemo(() => {
    return (module: TenantModule): boolean => {
      // Master office users have global access regardless of tenant module flags
      if (isSuperAdmin) return true;
      // Se não há tenant, não permite acesso (aguardando carregamento)
      if (!tenant) return false;
      // Se o tenant está inativo, sem acesso
      if (tenant.status !== 'ativo') return false;
      // Verifica se o módulo está habilitado
      if (!tenant.modulos_habilitados || !Array.isArray(tenant.modulos_habilitados)) {
        return false;
      }
      return tenant.modulos_habilitados.includes(module);
    };
  }, [tenant, isSuperAdmin]);

  const refreshTenant = async () => {
    await fetchTenant();
  };

  return (
    <TenantContext.Provider
      value={{
        tenant,
        loading,
        hasModule,
        refreshTenant,
      }}
    >
      {children}
    </TenantContext.Provider>
  );
};