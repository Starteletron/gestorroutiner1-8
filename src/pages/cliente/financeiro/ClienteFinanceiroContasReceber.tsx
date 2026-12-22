import ClienteFinanceiroShell from "@/components/cliente/financeiro/ClienteFinanceiroShell";
import ContasAReceberTab from "@/components/app/financeiro/ContasAReceberTab";

/** Contas a Receber: títulos em aberto, vencidos, a vencer e recebidos. */
export default function ClienteFinanceiroContasReceber() {
  return (
    <ClienteFinanceiroShell title="Contas a Receber" subtitle="Títulos, recebimentos e baixas" showCompetence={false}>
      {({ companyId }) => <ContasAReceberTab companyId={companyId} />}
    </ClienteFinanceiroShell>
  );
}
