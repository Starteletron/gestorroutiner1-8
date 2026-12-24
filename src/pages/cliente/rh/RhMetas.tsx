import { useClient } from "@/contexts/ClientContext";
import { RhPageHeader } from "@/components/cliente/rh/RhPageHeader";
import EmployeeGoalsTab from "@/components/cliente/EmployeeGoalsTab";

export default function RhMetas() {
  const { selectedCompany } = useClient();
  if (!selectedCompany) return null;

  return (
    <div className="space-y-5">
      <RhPageHeader
        companyId={selectedCompany.id}
        section="Metas"
        description="Desempenho e metas dos colaboradores"
      />
      <EmployeeGoalsTab />
    </div>
  );
}
