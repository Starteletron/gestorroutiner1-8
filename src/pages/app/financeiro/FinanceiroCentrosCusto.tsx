import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Building2, BarChart3 } from "lucide-react";
import FinanceiroShell from "@/components/app/financeiro/FinanceiroShell";
import CentrosCustoClienteTab from "@/components/cliente/financeiro/CentrosCustoClienteTab";
import CentroCustoAnalisePanel from "@/components/app/financeiro/CentroCustoAnalisePanel";

export default function FinanceiroCentrosCusto() {
  return (
    <FinanceiroShell
      title="Centros de Custo"
      subtitle="Cadastro e análise dos centros de custo da empresa"
      showCompetence={false}
    >
      {({ companyId }) => (
        <Tabs defaultValue="cadastro" className="space-y-4">
          <TabsList className="flex h-auto flex-wrap gap-1">
            <TabsTrigger value="cadastro" className="gap-2">
              <Building2 className="h-4 w-4" />
              Cadastro
            </TabsTrigger>
            <TabsTrigger value="analise" className="gap-2">
              <BarChart3 className="h-4 w-4" />
              Análise
            </TabsTrigger>
          </TabsList>
          <TabsContent value="cadastro" className="mt-0">
            <CentrosCustoClienteTab companyId={companyId} />
          </TabsContent>
          <TabsContent value="analise" className="mt-0">
            <CentroCustoAnalisePanel companyIds={[companyId]} />
          </TabsContent>
        </Tabs>
      )}
    </FinanceiroShell>
  );
}
