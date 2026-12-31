import { Building2, Loader2 } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { useClient } from "@/contexts/ClientContext";
import { RhPageHeader } from "@/components/cliente/rh/RhPageHeader";
import { RhWeeklyPayrollTab } from "@/components/cliente/RhWeeklyPayrollTab";

/**
 * Submenu "Diárias e comissões semanais" da área de RH (antiga aba da tela de Salários).
 */
export default function RhSalariosDiarias() {
  const { selectedCompany, loading } = useClient();

  if (loading) {
    return (
      <div className="flex items-center justify-center py-16">
        <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
      </div>
    );
  }

  if (!selectedCompany) {
    return (
      <Card className="border-border/70">
        <CardContent className="flex flex-col items-center justify-center gap-2 py-12 text-center">
          <Building2 className="h-8 w-8 text-muted-foreground" />
          <p className="text-sm font-medium text-foreground">Selecione uma empresa</p>
          <p className="text-xs text-muted-foreground">
            Escolha a filial no menu lateral para visualizar as diárias e comissões semanais.
          </p>
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="space-y-4">
      <RhPageHeader
        companyId={selectedCompany.id}
        section="Salários, folha mensal, diárias e comissões."
      />
      <RhWeeklyPayrollTab companyId={selectedCompany.id} />
    </div>
  );
}
