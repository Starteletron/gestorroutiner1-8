import { useLocation } from "react-router-dom";
import { TomadoresList } from "@/components/cliente/TomadoresList";
import ClienteLifecycleDashboard from "@/components/cliente/ClienteLifecycleDashboard";
import ClienteWhatsAppTemplates from "@/components/cliente/ClienteWhatsAppTemplates";
import ClienteDisparoMassa from "@/components/cliente/ClienteDisparoMassa";

/**
 * Módulo Clientes — as quatro subabas ficam no menu lateral (ClientLayout):
 *  - /cliente/clientes                      → Gestão de Clientes
 *  - /cliente/clientes/ciclo-de-vida        → Ciclo de Vida & Retenção
 *  - /cliente/clientes/templates-whatsapp   → Templates WhatsApp
 *  - /cliente/clientes/disparo-em-massa     → Disparo em Massa
 * As rotas antigas (/cliente/pdv/clientes) continuam abrindo a Gestão de Clientes.
 */
export default function ClienteClientes() {
  const { pathname } = useLocation();

  if (pathname.endsWith("/ciclo-de-vida")) return <ClienteLifecycleDashboard />;
  if (pathname.endsWith("/templates-whatsapp")) return <ClienteWhatsAppTemplates />;
  if (pathname.endsWith("/disparo-em-massa")) return <ClienteDisparoMassa />;

  return <TomadoresList />;
}
