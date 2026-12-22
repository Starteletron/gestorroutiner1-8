import ClienteFinanceiroShell from "@/components/cliente/financeiro/ClienteFinanceiroShell";
import ComprasTab from "@/components/app/financeiro/ComprasTab";

/** Compras dentro do Financeiro do cliente (reaproveita a tela existente). */
export default function ClienteFinanceiroCompras() {
  return (
    <ClienteFinanceiroShell
      title="Compras"
      subtitle="Pedidos de compra, recebimento e pagamentos"
    >
      {({ companyId, competencia }) => (
        <ComprasTab companyId={companyId} competencia={competencia} />
      )}
    </ClienteFinanceiroShell>
  );
}
