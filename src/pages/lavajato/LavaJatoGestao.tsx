import { useState } from "react";
import { BarChart3, Droplets, History } from "lucide-react";
import { useClient } from "@/contexts/ClientContext";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import LavaJatoDashboardAnalytics from "@/components/lavajato/LavaJatoDashboardAnalytics";
import LavaJatoHistoricoTable from "@/components/lavajato/LavaJatoHistoricoTable";

/**
 * Central de gestão do Lava-Jato: Dashboard Analítico (BI) + Histórico paginado.
 * Reaproveita os hooks e dados já existentes do Lava-Jato (sem financeiro paralelo).
 */
export default function LavaJatoGestao() {
  const { selectedCompany } = useClient();
  const companyId = selectedCompany?.id;
  const [tab, setTab] = useState("dashboard");

  return (
    <div className="mx-auto w-full max-w-[1400px] space-y-4 p-3 sm:p-5">
      <div className="flex items-center gap-3">
        <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-primary/10 text-primary">
          <Droplets className="h-6 w-6" />
        </div>
        <div>
          <h1 className="text-xl font-bold tracking-tight sm:text-2xl">Gestão do Lava-Jato</h1>
          <p className="text-xs text-muted-foreground sm:text-sm">
            {selectedCompany?.nome_fantasia || selectedCompany?.razao_social ? `${selectedCompany.nome_fantasia || selectedCompany.razao_social} · ` : ""}Inteligência de clientes, equipe, veículos e operação
          </p>
        </div>
      </div>

      <Tabs value={tab} onValueChange={setTab}>
        <TabsList className="h-auto w-full justify-start gap-1 bg-muted/60 p-1 sm:w-auto">
          <TabsTrigger value="dashboard" className="gap-1.5">
            <BarChart3 className="h-4 w-4" /> Dashboard Analítico
          </TabsTrigger>
          <TabsTrigger value="historico" className="gap-1.5">
            <History className="h-4 w-4" /> Histórico
          </TabsTrigger>
        </TabsList>

        <TabsContent value="dashboard" className="mt-4">
          <LavaJatoDashboardAnalytics companyId={companyId} />
        </TabsContent>
        <TabsContent value="historico" className="mt-4">
          <LavaJatoHistoricoTable companyId={companyId} />
        </TabsContent>
      </Tabs>
    </div>
  );
}
