import FinanceiroShell from "@/components/app/financeiro/FinanceiroShell";
import ContasAPagarTab from "@/components/app/financeiro/ContasAPagarTab";

export default function FinanceiroContasPagar() {
  return (
    <FinanceiroShell title="Contas a Pagar" subtitle="Despesas, parcelamentos e obrigações da competência">
      {({ companyId, competencia }) => <ContasAPagarTab companyId={companyId} competencia={competencia} />}
    </FinanceiroShell>
  );
}
