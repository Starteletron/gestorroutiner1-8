import { useLocation } from "react-router-dom";
import CustomerAdvancesByClient from "./CustomerAdvancesByClient";

interface Props {
  companyId: string;
  companyName?: string;
}

/**
 * Adiantamentos de clientes — listagem sempre agrupada por CLIENTE (uma linha por cliente),
 * com gaveta lateral de créditos ao clicar. Vale para a área do cliente e para o Financeiro.
 */
export default function CustomerAdvancesTab({ companyId, companyName }: Props) {
  const location = useLocation();
  const isOfficeArea = location.pathname.startsWith("/app/");

  if (isOfficeArea) {
    return <CustomerAdvancesByClient initialCompanyId={companyId || undefined} />;
  }
  return <CustomerAdvancesByClient companyId={companyId} companyName={companyName} />;
}
