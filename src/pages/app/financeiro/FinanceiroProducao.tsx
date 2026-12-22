import FinanceiroShell from "@/components/app/financeiro/FinanceiroShell";
import TransacoesTab from "@/components/app/financeiro/TransacoesTab";

export default function FinanceiroProducao() {
  return (
    <FinanceiroShell title="Produção" subtitle="Lançamentos financeiros da competência">
      {({ companyId, competencia, competences }) => (
        <TransacoesTab
          companyId={companyId}
          competencia={competencia}
          competencias={competences.map((c) => c.ano_mes)}
        />
      )}
    </FinanceiroShell>
  );
}
