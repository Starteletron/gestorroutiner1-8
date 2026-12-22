import FinanceiroShell from "@/components/app/financeiro/FinanceiroShell";
import CustomerAdvancesTab from "@/components/financeiro/CustomerAdvancesTab";

/**
 * Adiantamentos de clientes no Financeiro do escritório: mesma gestão da área do
 * cliente, com seleção de empresa pelo cabeçalho padrão do Financeiro.
 */
export default function FinanceiroAdiantamentos() {
  return (
    <FinanceiroShell
      title="Adiantamentos de Clientes"
      subtitle="Saldos recebidos antecipadamente e compensações em títulos e vendas"
      showCompetence={false}
    >
      {({ companyId, companyName }) => (
        <CustomerAdvancesTab companyId={companyId} companyName={companyName} />
      )}
    </FinanceiroShell>
  );
}
