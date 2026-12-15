import { useState } from "react";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Landmark, Building2, Tag, BarChart3, ListChecks } from "lucide-react";
import ConfiguracoesContasTab from "@/components/app/financeiro/ConfiguracoesContasTab";
import CentrosCustoClienteTab from "./CentrosCustoClienteTab";
import CategoriasFinanceirasTab from "./CategoriasFinanceirasTab";
import CentroCustoAnalisePanel from "@/components/app/financeiro/CentroCustoAnalisePanel";
import ConfiguracoesLancamentosTab from "./ConfiguracoesLancamentosTab";

interface Props {
  companyId: string;
}

export default function ConfiguracoesFinanceiroTabs({ companyId }: Props) {
  const [tab, setTab] = useState("contas");

  return (
    <Tabs value={tab} onValueChange={setTab} className="space-y-4">
      <TabsList className="flex flex-wrap h-auto gap-1">
        <TabsTrigger value="contas" className="gap-2">
          <Landmark className="h-4 w-4" />
          Contas bancárias
        </TabsTrigger>
        <TabsTrigger value="centros" className="gap-2">
          <Building2 className="h-4 w-4" />
          Centros de custo
        </TabsTrigger>
        <TabsTrigger value="analise" className="gap-2">
          <BarChart3 className="h-4 w-4" />
          Análise por centro
        </TabsTrigger>
        <TabsTrigger value="categorias" className="gap-2">
          <Tag className="h-4 w-4" />
          Categorias
        </TabsTrigger>
        <TabsTrigger value="lancamentos" className="gap-2">
          <ListChecks className="h-4 w-4" />
          Lançamentos
        </TabsTrigger>
      </TabsList>

      <TabsContent value="contas" className="mt-0">
        <ConfiguracoesContasTab companyId={companyId} />
      </TabsContent>
      <TabsContent value="centros" className="mt-0">
        <CentrosCustoClienteTab companyId={companyId} />
      </TabsContent>
      <TabsContent value="analise" className="mt-0">
        <CentroCustoAnalisePanel companyIds={[companyId]} />
      </TabsContent>
      <TabsContent value="categorias" className="mt-0">
        <CategoriasFinanceirasTab companyId={companyId} />
      </TabsContent>
      <TabsContent value="lancamentos" className="mt-0">
        <ConfiguracoesLancamentosTab companyId={companyId} />
      </TabsContent>
    </Tabs>
  );
}
