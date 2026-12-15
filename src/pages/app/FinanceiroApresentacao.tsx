import { useSearchParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { format } from "date-fns";
import { ptBR } from "date-fns/locale";
import { DollarSign } from "lucide-react";
import FinanceiroDashboardComplete from "@/components/app/financeiro/FinanceiroDashboardComplete";

const formatCompetence = (anoMes: string) => {
  const [year, month] = anoMes.split("-");
  const date = new Date(parseInt(year), parseInt(month) - 1);
  return format(date, "MMMM 'de' yyyy", { locale: ptBR });
};

const FinanceiroApresentacao = () => {
  const [searchParams] = useSearchParams();
  const companyId = searchParams.get("company") || "";
  const competencia = searchParams.get("competencia") || format(new Date(), "yyyy-MM");

  // Buscar dados da empresa
  const { data: company, isLoading } = useQuery({
    queryKey: ["company-presentation", companyId],
    queryFn: async () => {
      if (!companyId) return null;
      const { data, error } = await supabase
        .from("companies")
        .select("id, razao_social, nome_fantasia, cnpj")
        .eq("id", companyId)
        .single();

      if (error) throw error;
      return data;
    },
    enabled: !!companyId
  });

  if (isLoading) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <p className="text-muted-foreground">Carregando...</p>
      </div>
    );
  }

  if (!companyId || !company) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <div className="text-center">
          <DollarSign className="h-16 w-16 text-muted-foreground/30 mx-auto mb-4" />
          <h1 className="text-xl font-semibold">Empresa não encontrada</h1>
          <p className="text-muted-foreground">Verifique os parâmetros da URL</p>
        </div>
      </div>
    );
  }

  const companyName = company.nome_fantasia || company.razao_social;

  return (
    <div className="min-h-screen bg-background">
      {/* Header */}
      <div className="bg-primary text-primary-foreground py-6 px-8 print:py-4">
        <div className="max-w-7xl mx-auto">
          <div className="flex items-center gap-4">
            <div className="p-3 bg-primary-foreground/10 rounded-lg">
              <DollarSign className="h-10 w-10" />
            </div>
            <div>
              <h1 className="text-2xl md:text-3xl font-bold">{companyName}</h1>
              <p className="text-primary-foreground/80 text-lg capitalize">
                Relatório Financeiro - {formatCompetence(competencia)}
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* Content */}
      <div className="max-w-7xl mx-auto p-6 md:p-8">
        <FinanceiroDashboardComplete
          companyId={companyId}
          companyName={companyName}
          competencia={competencia}
        />
      </div>

      {/* Footer */}
      <div className="bg-muted py-4 px-8 mt-8 print:mt-4">
        <div className="max-w-7xl mx-auto text-center text-sm text-muted-foreground">
          <p>Relatório gerado em {format(new Date(), "dd/MM/yyyy 'às' HH:mm", { locale: ptBR })}</p>
        </div>
      </div>
    </div>
  );
};

export default FinanceiroApresentacao;
