import ClienteFinanceiroShell from "@/components/cliente/financeiro/ClienteFinanceiroShell";
import ConfiguracoesFinanceiroTabs from "@/components/cliente/financeiro/ConfiguracoesFinanceiroTabs";

/** Configurações financeiras: contas bancárias, centros de custo, categorias e lançamentos. */
export default function ClienteFinanceiroConfiguracoes() {
  return (
    <ClienteFinanceiroShell title="Configurações" subtitle="Contas, categorias e preferências financeiras" showCompetence={false}>
      {({ companyId }) => <ConfiguracoesFinanceiroTabs companyId={companyId} />}
    </ClienteFinanceiroShell>
  );
}
