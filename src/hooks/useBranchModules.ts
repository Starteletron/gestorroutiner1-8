import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useClient } from "@/contexts/ClientContext";

interface BranchWithModules {
  branchId: string;
  branchName: string;
  cnpj: string;
  enabledModules: string[];
}

/**
 * Hook that fetches all branches of the current company and their enabled modules.
 * Returns branches that have at least one enabled module matching the given moduleKeys.
 */
export function useBranchModules(moduleKeys?: string[]) {
  const { selectedCompany } = useClient();

  const { data: branches = [] } = useQuery({
    queryKey: ["branch-list", selectedCompany?.id],
    queryFn: async () => {
      if (!selectedCompany?.id) return [];
      const { data, error } = await supabase
        .rpc("get_company_branches", { p_company_id: selectedCompany.id });
      if (error) throw error;
      return (data || []) as Array<{
        id: string;
        razao_social: string;
        nome_fantasia: string | null;
        cnpj: string;
      }>;
    },
    enabled: !!selectedCompany?.id,
  });

  const branchIds = useMemo(() => branches.map((b) => b.id), [branches]);

  const { data: allModules = [] } = useQuery({
    queryKey: ["all-branch-modules", selectedCompany?.id, branchIds],
    queryFn: async () => {
      if (branchIds.length === 0) return [];
      const { data, error } = await (supabase as any)
        .from("branch_modules")
        .select("branch_id, module_key, enabled")
        .eq("company_id", selectedCompany!.id)
        .eq("enabled", true);
      if (error) throw error;
      return data as Array<{ branch_id: string; module_key: string; enabled: boolean }>;
    },
    enabled: branchIds.length > 0 && !!selectedCompany?.id,
  });

  const branchesWithModules: BranchWithModules[] = useMemo(() => 
    branches
      .map((branch) => {
        const enabledModules = allModules
          .filter((m) => m.branch_id === branch.id)
          .map((m) => m.module_key);

        return {
          branchId: branch.id,
          branchName: branch.nome_fantasia || branch.razao_social,
          cnpj: branch.cnpj,
          enabledModules,
        };
      })
      .filter((b) => b.enabledModules.length > 0),
    [branches, allModules]
  );

  // Filter by specific module keys if provided
  const moduleKeysKey = moduleKeys ? moduleKeys.join(",") : "";
  const filteredBranches = useMemo(() => 
    moduleKeys
      ? branchesWithModules.filter((b) =>
          moduleKeys.some((key) => b.enabledModules.includes(key))
        )
      : branchesWithModules,
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [branchesWithModules, moduleKeysKey]
  );

  return useMemo(() => ({
    branches: filteredBranches,
    allBranches: branchesWithModules,
    hasBranchModules: filteredBranches.length > 0,
  }), [filteredBranches, branchesWithModules]);
}
