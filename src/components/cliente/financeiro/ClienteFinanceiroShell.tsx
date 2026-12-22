import type { ReactNode } from "react";
import { Building2, Loader2 } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { CompetenceNavigator } from "@/components/app/CompetenceNavigator";
import { useClient } from "@/contexts/ClientContext";
import { useCompetenceSelector } from "@/hooks/useCompetenceSelector";

interface ClienteFinanceiroShellProps {
  title: string;
  subtitle?: string;
  /** Mostra o seletor de competência no cabeçalho (padrão: true). */
  showCompetence?: boolean;
  children: (ctx: {
    companyId: string;
    companyName: string;
    competencia: string;
    competences: { id: string; ano_mes: string; status: string }[];
    selectedCompetenceId: string;
    setSelectedCompetenceId: (id: string) => void;
  }) => ReactNode;
}

/**
 * Estrutura comum das telas do Financeiro na área do cliente:
 * cabeçalho com o nome da empresa + navegador de competência.
 */
export default function ClienteFinanceiroShell({
  title,
  subtitle,
  showCompetence = true,
  children,
}: ClienteFinanceiroShellProps) {
  const { selectedCompany, loading } = useClient();
  const {
    competences,
    selectedId: selectedCompetenceId,
    setSelectedId: setSelectedCompetenceId,
    selectedAnoMes,
    goPrev,
    goNext,
    isChanging,
  } = useCompetenceSelector("ClienteFinanceiro:competence");

  const competencia = selectedAnoMes || new Date().toISOString().slice(0, 7);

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
            Escolha a filial no menu lateral para visualizar o financeiro.
          </p>
        </CardContent>
      </Card>
    );
  }

  const companyId = selectedCompany.id;
  const companyName = selectedCompany.nome_fantasia || selectedCompany.razao_social || "";

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="min-w-0">
          <h1 className="text-xl font-bold tracking-tight text-foreground sm:text-2xl">{title}</h1>
          <p className="truncate text-sm text-muted-foreground">{subtitle || companyName}</p>
        </div>
        {showCompetence && (
          <div className="w-full overflow-x-auto lg:w-auto">
            <CompetenceNavigator
              competences={competences}
              selectedId={selectedCompetenceId}
              onSelect={setSelectedCompetenceId}
              onPrev={goPrev}
              onNext={goNext}
              isChanging={isChanging}
            />
          </div>
        )}
      </div>

      {children({
        companyId,
        companyName,
        competencia,
        competences,
        selectedCompetenceId,
        setSelectedCompetenceId,
      })}
    </div>
  );
}
