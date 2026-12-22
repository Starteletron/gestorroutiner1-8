import FinanceiroShell from "@/components/app/financeiro/FinanceiroShell";
import PedidosSiteTab from "@/components/app/financeiro/PedidosSiteTab";

/** Pedidos dentro do Financeiro interno (reaproveita a tela existente de pedidos/emissão). */
export default function FinanceiroPedidos() {
  return (
    <FinanceiroShell
      title="Pedidos"
      subtitle="Pedidos, itens e emissão de notas fiscais"
    >
      {({ companyId, competencia, competences }) => (
        <PedidosSiteTab
          companyId={companyId}
          competencia={competencia}
          competencias={competences.map((c) => c.ano_mes)}
        />
      )}
    </FinanceiroShell>
  );
}
