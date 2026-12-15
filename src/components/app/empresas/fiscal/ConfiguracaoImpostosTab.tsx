import { useState } from "react";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { FiscalScenarioList } from "./FiscalScenarioList";
import { FiscalScenarioEditor } from "./FiscalScenarioEditor";
import { ServiceFiscalScenariosTab } from "./ServiceFiscalScenariosTab";

interface Props {
  companyId: string;
  empresa: any;
}

export function ConfiguracaoImpostosTab({ companyId, empresa }: Props) {
  const [scenarioId, setScenarioId] = useState<string | null>(null);

  return (
    <div className="space-y-4">
      <div>
        <h2 className="text-lg font-semibold">Cenário de Impostos</h2>
        <p className="text-sm text-muted-foreground">
          Configure CFOP, ICMS, ICMS-ST, IPI, PIS, COFINS, DIFAL, FCP, IBS/CBS e IBPT por NCM, UF ou produto.
          Os NCMs são obtidos automaticamente dos produtos do estoque.
        </p>
      </div>

      <Tabs defaultValue="produtos" className="space-y-4">
        <TabsList>
          <TabsTrigger value="produtos">Produtos</TabsTrigger>
          <TabsTrigger value="servicos">Serviços</TabsTrigger>
        </TabsList>

        <TabsContent value="produtos">
          {scenarioId ? (
            <FiscalScenarioEditor
              companyId={companyId}
              empresa={empresa}
              scenarioId={scenarioId}
              onBack={() => setScenarioId(null)}
            />
          ) : (
            <FiscalScenarioList companyId={companyId} onOpen={setScenarioId} />
          )}
        </TabsContent>

        <TabsContent value="servicos">
          <ServiceFiscalScenariosTab companyId={companyId} />
        </TabsContent>
      </Tabs>
    </div>
  );
}

