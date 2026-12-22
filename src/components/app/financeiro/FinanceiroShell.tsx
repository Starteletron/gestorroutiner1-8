import type { ReactNode } from "react";
import { Building2, Loader2 } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { CompanyPicker } from "@/components/app/central/CompanyPicker";
import { CompetenceNavigator } from "@/components/app/CompetenceNavigator";
import { useFinanceiroScope } from "@/hooks/useFinanceiroScope";
import { cn } from "@/lib/utils";

interface FinanceiroShellProps {
  title: string;
  subtitle?: string;
  /** Quando true (padrão), exige uma empresa selecionada antes de mostrar o conteúdo. */
  requireCompany?: boolean;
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
 * Estrutura comum das telas do Financeiro: cabeçalho com empresa + competência
 * e seleção de empresa em cartões quando ainda não há uma escolhida.
 */
export default function FinanceiroShell({
  title,
  subtitle,
  requireCompany = true,
  showCompetence = true,
  children,
}: FinanceiroShellProps) {
  const scope = useFinanceiroScope();
  const {
    companies,
    loadingCompanies,
    companyId,
    companyName,
    setCompanyId,
    competences,
    selectedCompetenceId,
    setSelectedCompetenceId,
    competencia,
    goPrev,
    goNext,
    isChanging,
  } = scope;

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="min-w-0">
          <h1 className="text-xl font-bold tracking-tight text-foreground sm:text-2xl">{title}</h1>
          {subtitle && <p className="text-sm text-muted-foreground">{subtitle}</p>}
        </div>
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
          <div className="w-full sm:w-64">
            <CompanyPicker
              companies={companies}
              value={companyId}
              onChange={setCompanyId}
              placeholder="Selecione a empresa"
            />
          </div>
          {showCompetence && (
            <CompetenceNavigator
              competences={competences}
              selectedId={selectedCompetenceId}
              onSelect={setSelectedCompetenceId}
              onPrev={goPrev}
              onNext={goNext}
              isChanging={isChanging}
              className="shrink-0"
            />
          )}
        </div>
      </div>

      {loadingCompanies ? (
        <div className="flex items-center justify-center py-16">
          <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
        </div>
      ) : requireCompany && !companyId ? (
        <div className="space-y-3">
          <p className="text-sm text-muted-foreground">Selecione a empresa para abrir o Financeiro.</p>
          {companies.length === 0 ? (
            <div className="rounded-xl border border-dashed border-border bg-card p-8 text-center text-sm text-muted-foreground">
              Nenhuma empresa disponível para o seu usuário.
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
              {companies.map((c) => (
                <Card
                  key={c.id}
                  className={cn(
                    "cursor-pointer border-border/70 transition-all hover:border-primary/50 hover:shadow-md",
                    c.id === companyId && "border-primary ring-1 ring-primary/30",
                  )}
                  onClick={() => setCompanyId(c.id)}
                >
                  <CardContent className="flex items-start gap-3 p-4">
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
                      <Building2 className="h-5 w-5" />
                    </div>
                    <div className="min-w-0">
                      <p className="truncate font-semibold text-foreground">{c.nome_fantasia || c.razao_social}</p>
                      <p className="mt-0.5 text-xs text-muted-foreground">{c.cnpj}</p>
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>
          )}
        </div>
      ) : (
        children({
          companyId,
          companyName,
          competencia,
          competences,
          selectedCompetenceId,
          setSelectedCompetenceId,
        })
      )}
    </div>
  );
}
