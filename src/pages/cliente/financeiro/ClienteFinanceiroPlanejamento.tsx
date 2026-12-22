import ClienteFinanceiroShell from "@/components/cliente/financeiro/ClienteFinanceiroShell";
import PlanejamentoEstrategicoTab from "@/components/app/financeiro/PlanejamentoEstrategicoTab";

/** Planejamento Estratégico dentro do Financeiro do cliente (reaproveita a tela existente). */
export default function ClienteFinanceiroPlanejamento() {
  return (
    <ClienteFinanceiroShell
      title="Planejamento Estratégico"
      subtitle="Metas financeiras e plano de ação"
    >
      {({ companyId }) => <PlanejamentoEstrategicoTab companyId={companyId} />}
    </ClienteFinanceiroShell>
  );
}
