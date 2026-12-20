import { useMemo, useState } from "react";
import { Calculator, Table2, Percent, FlaskConical, SlidersHorizontal, History } from "lucide-react";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Badge } from "@/components/ui/badge";
import { TaxRatesConfig } from "@/components/app/empresas/TaxRatesConfig";
import { useSimuladorReceitas } from "@/hooks/useSimuladorReceitas";
import { regimeDaEmpresa, REGIME_LABEL } from "@/lib/simulador/tabelas";
import { round2, type ReceitaMes } from "@/lib/simulador/calculo";
import { SimuladorApuracaoTab } from "./SimuladorApuracaoTab";
import { SimuladorRbt12Tab } from "./SimuladorRbt12Tab";
import { SimuladorFatorRTab } from "./SimuladorFatorRTab";
import { SimuladorCenariosTab } from "./SimuladorCenariosTab";
import { SimuladorParametrosTab } from "./SimuladorParametrosTab";

interface Props {
  companyId: string;
  companyName: string;
  regimeTributario?: string | null;
  competenceAnoMes: string;
}

export function SimuladorImpostos({ companyId, companyName, regimeTributario, competenceAnoMes }: Props) {
  const regime = regimeDaEmpresa(regimeTributario);
  const { data, isLoading, error } = useSimuladorReceitas(companyId, competenceAnoMes);
  const [tab, setTab] = useState("apuracao");
  const [folha12, setFolha12] = useState(0);

  const receitas: ReceitaMes[] = useMemo(
    () => (data?.meses ?? []).map((m) => ({ month: m.month, comercio: m.comercio, servicos: m.servicos, outras: m.outras, origem: "notas" as const })),
    [data],
  );

  const rbt12 = useMemo(() => round2(receitas.reduce((a, r) => a + r.comercio + r.servicos + r.outras, 0)), [receitas]);
  const mesAtual = useMemo(() => receitas.find((r) => r.month === competenceAnoMes), [receitas, competenceAnoMes]);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Calculator className="h-5 w-5 text-muted-foreground" />
          <div>
            <p className="text-sm font-medium">Simulador de Impostos — {companyName}</p>
            <p className="text-xs text-muted-foreground">
              Apuração com base nas notas fiscais registradas no GestorRoutine
            </p>
          </div>
        </div>
        <Badge variant="outline">Regime: {REGIME_LABEL[regime]}</Badge>
      </div>

      <Tabs value={tab} onValueChange={setTab} className="space-y-4">
        <TabsList className="h-auto flex-wrap justify-start">
          <TabsTrigger value="apuracao" className="gap-2"><Calculator className="h-4 w-4" />Apuração</TabsTrigger>
          <TabsTrigger value="rbt12" className="gap-2"><Table2 className="h-4 w-4" />Configuração RBT12</TabsTrigger>
          <TabsTrigger value="fator-r" className="gap-2"><Percent className="h-4 w-4" />Fator R</TabsTrigger>
          <TabsTrigger value="cenarios" className="gap-2"><FlaskConical className="h-4 w-4" />Cenários</TabsTrigger>
          <TabsTrigger value="parametros" className="gap-2"><SlidersHorizontal className="h-4 w-4" />Parâmetros</TabsTrigger>
          <TabsTrigger value="aliquotas" className="gap-2"><History className="h-4 w-4" />Alíquotas manuais</TabsTrigger>
        </TabsList>

        <TabsContent value="apuracao">
          <SimuladorApuracaoTab
            companyId={companyId}
            competenceAnoMes={competenceAnoMes}
            regime={regime}
            isLoading={isLoading}
            error={error as Error | null}
            receitas={receitas}
            rbt12={rbt12}
            folha12={folha12}
            mesAtual={mesAtual}
            notas={data?.notas ?? []}
          />
        </TabsContent>

        <TabsContent value="rbt12">
          <SimuladorRbt12Tab
            companyId={companyId}
            competenceAnoMes={competenceAnoMes}
            receitas={receitas}
            rbt12={rbt12}
            isLoading={isLoading}
          />
        </TabsContent>

        <TabsContent value="fator-r">
          <SimuladorFatorRTab companyId={companyId} competenceAnoMes={competenceAnoMes} rbt12={rbt12} folha12={folha12} onFolhaChange={setFolha12} />
        </TabsContent>

        <TabsContent value="cenarios">
          <SimuladorCenariosTab
            competenceAnoMes={competenceAnoMes}
            receitaComercio={mesAtual?.comercio ?? 0}
            receitaServicos={mesAtual?.servicos ?? 0}
            rbt12={rbt12}
            folha12={folha12}
          />
        </TabsContent>

        <TabsContent value="parametros">
          <SimuladorParametrosTab competenceAnoMes={competenceAnoMes} />
        </TabsContent>

        <TabsContent value="aliquotas">
          <TaxRatesConfig companyId={companyId} />
        </TabsContent>
      </Tabs>
    </div>
  );
}
