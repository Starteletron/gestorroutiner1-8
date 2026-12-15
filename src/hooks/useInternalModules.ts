import { useAuth } from "@/contexts/AuthContext";
import { useTenant } from "@/contexts/TenantContext";
import { INTERNAL_MODULES, InternalModule } from "@/lib/internal-modules";
import { useMemo } from "react";

export const useInternalModules = () => {
  const { profile, roles, isAdmin, isSuperAdmin, loading: authLoading } = useAuth();
  const { hasModule: hasTenantModule, loading: tenantLoading } = useTenant();

  const loading = authLoading || tenantLoading;

  const userModules = useMemo(() => {
    return ((profile as any)?.modulos_habilitados as string[] | null) || [];
  }, [profile]);

  const hasModule = (moduleId: string) => {
    // Sócio/Super Admin always has access to everything
    if (isSuperAdmin) {
      return true;
    }
    
    // Check if user has socio_admin role
    if (roles.includes('socio_admin')) return true;

    const moduleDef = INTERNAL_MODULES.find(m => m.id === moduleId);
    if (!moduleDef) return false;

    // "Início" and "Manual" are always visible if the user is authenticated
    if (moduleId === 'dashboard' || moduleId === 'manual') return true;

    // Check tenant module requirement first (only when the module maps to a tenant module)
    if (moduleDef.module && !hasTenantModule(moduleDef.module)) {
      return false;
    }

    // Submódulos herdam a permissão do módulo pai
    if (moduleDef.parent && userModules.includes(moduleDef.parent)) return true;

    // Admins usually see everything in the admin menu, 
    // but the new rule is restritive: user must have the module explicitly enabled.
    // However, for Socio/SuperAdmin we already returned true.
    // For other users (colaboradores OR basic admins), check the explicit list.
    return userModules.includes(moduleId);
  };

  const enabledModules = useMemo(() => {
    if (loading) return [];
    return INTERNAL_MODULES.filter(m => hasModule(m.id));
  }, [loading, userModules, profile, isSuperAdmin, hasTenantModule]);

  return {
    modules: enabledModules,
    hasModule,
    loading,
    allModules: INTERNAL_MODULES,
    userModules
  };
};
