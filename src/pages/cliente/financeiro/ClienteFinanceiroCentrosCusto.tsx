import { useState } from "react";
import { BarChart3, Building2 } from "lucide-react";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import ClienteFinanceiroShell from "@/components/cliente/financeiro/ClienteFinanceiroShell";
import CentrosCustoClienteTab from "@/components/cliente/financeiro/CentrosCustoClienteTab";
import CentrosCustoAnaliseCliente from "@/components/cliente/financeiro/CentrosCustoAnaliseCliente";

/** Centros de Custo: análise por centro e cadastro dos centros da empresa. */
export default function ClienteFinanceiroCentrosCusto() {
  const [tab, setTab] = useState("analise");

  return (
    <ClienteFinanceiroShell title="Centros de Custo" subtitle="Análise e cadastro dos centros de custo" showCompetence={false}>
      {({ companyId }) => (
        <Tabs value={tab} onValueChange={setTab} className="space-y-4">
          <TabsList className="flex h-auto flex-wrap gap-1">
            <TabsTrigger value="analise" className="gap-2">
              <BarChart3 className="h-4 w-4" />
              Análise
            </TabsTrigger>
            <TabsTrigger value="cadastro" className="gap-2">
              <Building2 className="h-4 w-4" />
              Cadastro
            </TabsTrigger>
          </TabsList>
          <TabsContent value="analise" className="mt-0">
            <CentrosCustoAnaliseCliente companyId={companyId} />
          </TabsContent>
          <TabsContent value="cadastro" className="mt-0">
            <CentrosCustoClienteTab companyId={companyId} />
          </TabsContent>
        </Tabs>
      )}
    </ClienteFinanceiroShell>
  );
}
