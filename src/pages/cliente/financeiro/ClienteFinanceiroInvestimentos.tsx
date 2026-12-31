import ClienteFinanceiroShell from "@/components/cliente/financeiro/ClienteFinanceiroShell";
import InvestmentControlTab from "@/components/cliente/InvestmentControlTab";

export default function ClienteFinanceiroInvestimentos() {
  return (
    <ClienteFinanceiroShell
      title="Investimentos"
      subtitle="Controle de investimentos, aportes, resgates e rendimentos"
      showCompetence={false}
    >
      {() => <InvestmentControlTab />}
    </ClienteFinanceiroShell>
  );
}
