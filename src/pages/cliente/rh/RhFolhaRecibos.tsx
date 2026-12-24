import { useClient } from "@/contexts/ClientContext";
import { RhPageHeader } from "@/components/cliente/rh/RhPageHeader";
import { PayrollReceiptsTab } from "@/components/cliente/PayrollReceiptsTab";

export default function RhFolhaRecibos() {
  const { selectedCompany } = useClient();
  if (!selectedCompany) return null;

  return (
    <div className="space-y-5">
      <RhPageHeader
        companyId={selectedCompany.id}
        section="Folha e Recibos"
        description="Documentos da folha, recibos e relatórios de FGTS e INSS"
      />
      <PayrollReceiptsTab companyId={selectedCompany.id} />
    </div>
  );
}
