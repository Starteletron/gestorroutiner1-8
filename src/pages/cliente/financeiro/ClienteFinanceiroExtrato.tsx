import ClienteFinanceiroShell from "@/components/cliente/financeiro/ClienteFinanceiroShell";
import ClienteExtratoTab from "@/components/cliente/financeiro/ClienteExtratoTab";

/** Extrato Bancário: importação e análise do extrato da conta. */
export default function ClienteFinanceiroExtrato() {
  return (
    <ClienteFinanceiroShell title="Extrato Bancário" subtitle="Importação e conciliação do extrato">
      {({ companyId, companyName, competencia }) => (
        <ClienteExtratoTab companyId={companyId} companyName={companyName} competencia={competencia} />
      )}
    </ClienteFinanceiroShell>
  );
}
