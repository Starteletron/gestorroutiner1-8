import ClienteFinanceiroShell from "@/components/cliente/financeiro/ClienteFinanceiroShell";
import CustomerAdvancesTab from "@/components/financeiro/CustomerAdvancesTab";

/**
 * Adiantamentos de clientes na área do cliente: saldos recebidos antecipadamente,
 * compensações em títulos/vendas e cadastro de novos recebimentos.
 */
export default function ClienteFinanceiroAdiantamentos() {
  return (
    <ClienteFinanceiroShell
      title="Adiantamentos de Clientes"
      subtitle="Saldos recebidos antecipadamente e compensações em títulos e vendas"
      showCompetence={false}
    >
      {({ companyId, companyName }) => (
        <CustomerAdvancesTab companyId={companyId} companyName={companyName} />
      )}
    </ClienteFinanceiroShell>
  );
}
