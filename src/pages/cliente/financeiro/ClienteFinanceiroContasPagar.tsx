import ClienteFinanceiroShell from "@/components/cliente/financeiro/ClienteFinanceiroShell";
import ContasAPagarTab from "@/components/app/financeiro/ContasAPagarTab";

/** Contas a Pagar: despesas, despesas fixas e pendências do período. */
export default function ClienteFinanceiroContasPagar() {
  return (
    <ClienteFinanceiroShell title="Contas a Pagar" subtitle="Despesas e obrigações do período">
      {({ companyId, competencia }) => (
        <ContasAPagarTab companyId={companyId} competencia={competencia} />
      )}
    </ClienteFinanceiroShell>
  );
}
