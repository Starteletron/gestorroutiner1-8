import { useClient } from "@/contexts/ClientContext";

/**
 * Hook to check if the current user can write (create/edit/delete) in a given module.
 * 
 * Rules:
 * - memberModules === null AND memberWriteModules === null → full write access (legacy/no granular config)
 * - memberModules is set BUT memberWriteModules === null → NO write access (granular config without explicit write perms)
 * - memberWriteModules includes the module key → write allowed
 * - otherwise → read-only
 */
export function useModuleWriteAccess() {
  const { memberModules, memberWriteModules } = useClient();

  const canWrite = (moduleKey: string): boolean => {
    // Legacy: no granular config at all → full access
    if (memberModules === null && memberWriteModules === null) return true;
    // Granular modules configured but write modules not set → no write access
    if (memberWriteModules === null) return false;
    return memberWriteModules.includes(moduleKey);
  };

  return { canWrite, memberWriteModules };
}
