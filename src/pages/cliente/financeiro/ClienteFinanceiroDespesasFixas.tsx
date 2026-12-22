import ClienteFinanceiroShell from "@/components/cliente/financeiro/ClienteFinanceiroShell";
import DespesasFixasTab from "@/components/app/financeiro/DespesasFixasTab";

/** Despesas Fixas dentro do Financeiro do cliente (reaproveita a tela existente). */
export default function ClienteFinanceiroDespesasFixas() {
  return (
    <ClienteFinanceiroShell
      title="Despesas Fixas"
      subtitle="Despesas recorrentes e custos fixos da empresa"
    >
      {({ companyId, competencia }) => (
        <DespesasFixasTab companyId={companyId} competencia={competencia} />
      )}
    </ClienteFinanceiroShell>
  );
}
