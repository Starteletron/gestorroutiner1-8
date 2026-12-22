import { Navigate, useSearchParams } from "react-router-dom";
import ClienteFinanceiroShell from "@/components/cliente/financeiro/ClienteFinanceiroShell";
import FinanceiroResumoEnxuto from "@/components/app/financeiro/FinanceiroResumoEnxuto";
import NotasFiscaisTab from "@/components/app/financeiro/NotasFiscaisTab";
import { ClientNotasEmitidasView } from "@/components/cliente/ClientNotasEmitidasView";
import InvestmentControlTab from "@/components/cliente/InvestmentControlTab";

/**
 * Visão Geral do Financeiro (área do cliente).
 * Mantém compatibilidade com os atalhos antigos:
 * - ?tab=notas-fiscais → tela de Notas Fiscais
 * - ?tab=producao → redireciona para a rota própria de Produção
 */
export default function ClienteFinanceiroVisaoGeral() {
  const [params] = useSearchParams();
  const tab = params.get("tab");

  if (tab === "producao") return <Navigate to="/cliente/financeiro/producao" replace />;

  if (tab === "notas-fiscais") {
    return (
      <ClienteFinanceiroShell title="Notas Fiscais" subtitle="Documentos fiscais emitidos e recebidos">
        {({ companyId, competencia }) => (
          <NotasFiscaisTab companyId={companyId} competencia={competencia} />
        )}
      </ClienteFinanceiroShell>
    );
  }

  return (
    <ClienteFinanceiroShell title="Visão Geral" subtitle="Resumo financeiro da empresa">
      {({ companyId, competencia }) => (
        <div className="space-y-6">
          <FinanceiroResumoEnxuto companyId={companyId} competencia={competencia} />

          <section className="space-y-3">
            <div>
              <h2 className="text-base font-semibold text-foreground">Notas Emitidas</h2>
              <p className="text-xs text-muted-foreground">Documentos fiscais emitidos na competência</p>
            </div>
            <ClientNotasEmitidasView competencia={competencia} />
          </section>

          <section className="space-y-3">
            <div>
              <h2 className="text-base font-semibold text-foreground">Investimentos</h2>
              <p className="text-xs text-muted-foreground">Controle de investimentos e conciliação</p>
            </div>
            <InvestmentControlTab />
          </section>
        </div>
      )}
    </ClienteFinanceiroShell>
  );
}
