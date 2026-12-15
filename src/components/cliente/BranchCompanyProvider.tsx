import React, { useMemo } from "react";
import { ClientContext, useClient } from "@/contexts/ClientContext";

interface BranchCompanyProviderProps {
  branchId: string;
  branchName: string;
  children: React.ReactNode;
}

/**
 * Wraps children with a ClientContext override where selectedCompany
 * points to the branch instead of the parent company.
 * This allows reusing existing module pages (PDVEstoque, PDVCompras, etc.)
 * for branch-specific data without modifying them.
 */
export const BranchCompanyProvider = ({ branchId, branchName, children }: BranchCompanyProviderProps) => {
  const parentContext = useClient();

  const overriddenContext = useMemo(() => ({
    ...parentContext,
    selectedCompany: parentContext.selectedCompany
      ? {
          ...parentContext.selectedCompany,
          id: branchId,
          nome_fantasia: branchName,
          razao_social: branchName,
          matriz_id: parentContext.selectedCompany.matriz_id || parentContext.selectedCompany.id,
        }
      : null,
  }), [parentContext, branchId, branchName]);

  return (
    <ClientContext.Provider value={overriddenContext}>
      {children}
    </ClientContext.Provider>
  );
};
