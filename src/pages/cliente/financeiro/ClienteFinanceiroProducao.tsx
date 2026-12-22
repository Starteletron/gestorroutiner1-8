import ClienteFinanceiroShell from "@/components/cliente/financeiro/ClienteFinanceiroShell";
import TransacoesTab from "@/components/app/financeiro/TransacoesTab";

/** Produção: lançamentos financeiros (receitas, despesas e prestação de contas). */
export default function ClienteFinanceiroProducao() {
  return (
    <ClienteFinanceiroShell title="Produção" subtitle="Lançamentos financeiros da empresa">
      {({ companyId, competencia, competences }) => (
        <TransacoesTab
          companyId={companyId}
          competencia={competencia}
          competencias={competences.map((c) => c.ano_mes)}
        />
      )}
    </ClienteFinanceiroShell>
  );
}
