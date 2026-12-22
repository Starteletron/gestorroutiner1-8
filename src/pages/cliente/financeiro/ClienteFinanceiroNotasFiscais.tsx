import ClienteFinanceiroShell from "@/components/cliente/financeiro/ClienteFinanceiroShell";
import NotasFiscaisTab from "@/components/app/financeiro/NotasFiscaisTab";

/** Notas Fiscais dentro do Financeiro do cliente (reaproveita a tela existente). */
export default function ClienteFinanceiroNotasFiscais() {
  return (
    <ClienteFinanceiroShell
      title="Notas Fiscais"
      subtitle="Emissão, consulta e status das notas fiscais"
    >
      {({ companyId, competencia }) => (
        <NotasFiscaisTab companyId={companyId} competencia={competencia} />
      )}
    </ClienteFinanceiroShell>
  );
}
