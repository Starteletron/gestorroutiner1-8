import { useClient } from "@/contexts/ClientContext";
import { RhPageHeader } from "@/components/cliente/rh/RhPageHeader";
import { ContractsTab } from "@/components/app/dp/ContractsTab";

export default function RhContratos() {
  const { selectedCompany } = useClient();
  if (!selectedCompany) return null;

  return (
    <div className="space-y-5">
      <RhPageHeader
        companyId={selectedCompany.id}
        section="Contratos"
        description="Contratos dos colaboradores"
      />
      <ContractsTab companyId={selectedCompany.id} />
    </div>
  );
}
