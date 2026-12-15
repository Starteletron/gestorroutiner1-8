import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useClient } from "@/contexts/ClientContext";
import { useClientTheme } from "@/contexts/ClientThemeContext";
import { cn } from "@/lib/utils";
import ExpeditionAbcReportDialog from "@/components/cliente/armazem/ExpeditionAbcReportDialog";
import GiroMovimentacaoTab from "@/components/cliente/armazem/GiroMovimentacaoTab";
import EstoqueConsolidadoTab from "@/components/cliente/armazem/EstoqueConsolidadoTab";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

/**
 * Módulo próprio "Relatório Gerencial" (antes era um botão dentro de Expedição).
 * Renderiza o relatório de Curva ABC em modo página (embedded).
 */
const ClienteRelatorioGerencial = () => {
  const { selectedCompany } = useClient();
  const { isDark } = useClientTheme();
  const companyId = selectedCompany?.id;
  const isMatriz = !(selectedCompany as any)?.matriz_id;

  const { data: branches = [] } = useQuery({
    queryKey: ["company-branches-relatorio", companyId, isMatriz],
    queryFn: async () => {
      if (!isMatriz || !companyId) return [];
      const { data, error } = await (supabase as any).rpc("get_company_branches", { p_company_id: companyId });
      if (error) throw error;
      return data || [];
    },
    enabled: !!companyId && isMatriz,
  });

  const scopedCompanyIds = useMemo(() => {
    if (!companyId) return [];
    if (!isMatriz) return [companyId];
    return [companyId, ...branches.map((b: any) => b.id)];
  }, [companyId, isMatriz, branches]);

  const companyNameMap = useMemo(() => {
    const map: Record<string, string> = {};
    if (selectedCompany) {
      map[selectedCompany.id] =
        selectedCompany.nome_fantasia || selectedCompany.razao_social || "Matriz";
    }
    branches.forEach((b: any) => {
      map[b.id] = b.nome_fantasia || b.razao_social || "Filial";
    });
    return map;
  }, [selectedCompany, branches]);

  if (!companyId) {
    return (
      <div className={cn(isDark && "dark", "p-6 text-sm text-muted-foreground bg-background")}>
        Selecione uma empresa para visualizar o relatório gerencial.
      </div>
    );
  }

  return (
    <div className={cn(isDark && "dark", "min-h-screen w-full bg-background text-foreground transition-colors duration-300")}>
      <div className="container mx-auto py-6 pb-20">
        <h1 className="text-2xl font-bold mb-6">Relatórios Gerenciais</h1>
        <div className="tabs">
          <Tabs defaultValue="abc" className="w-full">
            <TabsList className="mb-4">
              <TabsTrigger value="abc">Curva ABC</TabsTrigger>
              <TabsTrigger value="giro">Giro e Movimentação</TabsTrigger>
              <TabsTrigger value="estoque">Estoque</TabsTrigger>
            </TabsList>
            <TabsContent value="abc">
              <ExpeditionAbcReportDialog
                embedded
                scopedCompanyIds={scopedCompanyIds}
                companyNameMap={companyNameMap}
              />
            </TabsContent>
            <TabsContent value="giro">
              <GiroMovimentacaoTab
                scopedCompanyIds={scopedCompanyIds}
                companyNameMap={companyNameMap}
              />
            </TabsContent>
            <TabsContent value="estoque">
              <EstoqueConsolidadoTab
                scopedCompanyIds={scopedCompanyIds}
                companyNameMap={companyNameMap}
              />
            </TabsContent>
          </Tabs>
        </div>
      </div>
    </div>
  );
};

export default ClienteRelatorioGerencial;
