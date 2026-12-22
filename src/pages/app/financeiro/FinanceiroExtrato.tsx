import React, { useState } from "react";
import FinanceiroShell from "@/components/app/financeiro/FinanceiroShell";

const ExtratoWorkspace = React.lazy(() => import("@/components/app/financeiro/ExtratoWorkspace"));

function ExtratoContent({
  companyId,
  companyName,
  competencia,
  competences,
  selectedCompetenceId,
  setSelectedCompetenceId,
}: {
  companyId: string;
  companyName: string;
  competencia: string;
  competences: { id: string; ano_mes: string; status: string }[];
  selectedCompetenceId: string;
  setSelectedCompetenceId: (id: string) => void;
}) {
  const [resetKey, setResetKey] = useState(0);

  return (
    <div className="flex h-[calc(100vh-220px)] min-h-[520px] overflow-hidden rounded-xl border border-border bg-background">
      <React.Suspense
        fallback={
          <div className="flex h-full w-full items-center justify-center text-sm text-muted-foreground">
            Carregando…
          </div>
        }
      >
        <ExtratoWorkspace
          key={`${companyId}-${selectedCompetenceId}-${resetKey}`}
          companyId={companyId}
          companyName={companyName}
          competencia={competencia}
          competences={competences}
          selectedCompetenceId={selectedCompetenceId}
          onCompetenceChange={setSelectedCompetenceId}
          onBack={() => setResetKey((k) => k + 1)}
        />
      </React.Suspense>
    </div>
  );
}

export default function FinanceiroExtrato() {
  return (
    <FinanceiroShell title="Extrato Bancário" subtitle="Importação, análise e conciliação do extrato">
      {(ctx) => (
        <ExtratoContent
          companyId={ctx.companyId}
          companyName={ctx.companyName}
          competencia={ctx.competencia}
          competences={ctx.competences}
          selectedCompetenceId={ctx.selectedCompetenceId}
          setSelectedCompetenceId={ctx.setSelectedCompetenceId}
        />
      )}
    </FinanceiroShell>
  );
}
