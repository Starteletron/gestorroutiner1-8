import { useMemo } from "react";
import { startOfMonth, endOfMonth } from "date-fns";
import { useClient } from "@/contexts/ClientContext";
import { RhPageHeader } from "@/components/cliente/rh/RhPageHeader";
import EmployeeAdvancesPanel from "@/components/cliente/EmployeeAdvancesPanel";

export default function RhAdiantamentos() {
  const { selectedCompany } = useClient();
  const periodStart = useMemo(() => startOfMonth(new Date()), []);
  const periodEnd = useMemo(() => endOfMonth(new Date()), []);
  if (!selectedCompany) return null;

  return (
    <div className="space-y-5">
      <RhPageHeader
        companyId={selectedCompany.id}
        section="Adiantamentos"
        description="Adiantamentos e despesas dos colaboradores"
      />
      <EmployeeAdvancesPanel
        companyId={selectedCompany.id}
        periodStart={periodStart}
        periodEnd={periodEnd}
      />
    </div>
  );
}
