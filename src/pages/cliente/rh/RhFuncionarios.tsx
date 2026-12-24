import { useClient } from "@/contexts/ClientContext";
import { RhPageHeader } from "@/components/cliente/rh/RhPageHeader";
import { EmployeesList } from "@/components/app/dp/EmployeesList";

export default function RhFuncionarios() {
  const { selectedCompany } = useClient();
  if (!selectedCompany) return null;

  return (
    <div className="space-y-5">
      <RhPageHeader
        companyId={selectedCompany.id}
        section="Lista de Funcionários"
        description="Cadastro completo dos colaboradores"
      />
      <EmployeesList
        companyId={selectedCompany.id}
        companyName={selectedCompany.nome_fantasia || selectedCompany.razao_social}
      />
    </div>
  );
}
