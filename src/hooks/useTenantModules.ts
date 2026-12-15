import { useTenant, TenantModule } from "@/contexts/TenantContext";
import { useAuth } from "@/contexts/AuthContext";

export const useTenantModules = () => {
  const { tenant, hasModule, loading } = useTenant();
  const { isSuperAdmin } = useAuth();

  // Super admin sempre tem acesso a todos os módulos
  const checkModule = (module: TenantModule): boolean => {
    if (isSuperAdmin) return true;
    return hasModule(module);
  };

  return {
    tenant,
    loading,
    hasModule: checkModule,
    isTenantActive: tenant?.status === 'ativo',
    modulosHabilitados: tenant?.modulos_habilitados || [],
  };
};
