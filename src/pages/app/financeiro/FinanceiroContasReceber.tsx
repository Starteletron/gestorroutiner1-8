import FinanceiroShell from "@/components/app/financeiro/FinanceiroShell";
import ContasAReceberTab from "@/components/app/financeiro/ContasAReceberTab";

export default function FinanceiroContasReceber() {
  return (
    <FinanceiroShell
      title="Contas a Receber"
      subtitle="Títulos em aberto, vencidos, parciais e recebidos"
      showCompetence={false}
    >
      {({ companyId }) => <ContasAReceberTab companyId={companyId} />}
    </FinanceiroShell>
  );
}
