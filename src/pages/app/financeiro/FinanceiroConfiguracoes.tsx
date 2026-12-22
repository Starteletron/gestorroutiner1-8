import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Landmark, Tag, ListChecks } from "lucide-react";
import FinanceiroShell from "@/components/app/financeiro/FinanceiroShell";
import ConfiguracoesContasTab from "@/components/app/financeiro/ConfiguracoesContasTab";
import CategoriasTab from "@/components/app/financeiro/CategoriasTab";
import ConfiguracoesLancamentosTab from "@/components/cliente/financeiro/ConfiguracoesLancamentosTab";

export default function FinanceiroConfiguracoes() {
  return (
    <FinanceiroShell
      title="Configurações"
      subtitle="Contas bancárias, categorias e regras dos lançamentos financeiros"
      showCompetence={false}
    >
      {({ companyId }) => (
        <Tabs defaultValue="contas" className="space-y-4">
          <TabsList className="flex h-auto flex-wrap gap-1">
            <TabsTrigger value="contas" className="gap-2">
              <Landmark className="h-4 w-4" />
              Contas bancárias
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
          <TabsContent value="categorias" className="mt-0">
            <CategoriasTab />
          </TabsContent>
          <TabsContent value="lancamentos" className="mt-0">
            <ConfiguracoesLancamentosTab companyId={companyId} />
          </TabsContent>
        </Tabs>
      )}
    </FinanceiroShell>
  );
}
