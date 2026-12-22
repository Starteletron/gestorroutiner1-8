import {
  LayoutDashboard,
  FileSpreadsheet,
  Landmark,
  HandCoins,
  Receipt,
  Building2,
  Settings,
  type LucideIcon,
} from "lucide-react";

export interface ClienteFinanceiroSubItem {
  id: string;
  title: string;
  path: string;
  icon: LucideIcon;
}

export const CLIENTE_FINANCEIRO_PATH = "/cliente/financeiro";

/** Submenus do Financeiro na área do cliente (exibidos no menu lateral). */
export const CLIENTE_FINANCEIRO_SUBMENU: ClienteFinanceiroSubItem[] = [
  { id: "visao-geral", title: "Visão Geral", path: "/cliente/financeiro", icon: LayoutDashboard },
  { id: "producao", title: "Produção", path: "/cliente/financeiro/producao", icon: FileSpreadsheet },
  { id: "extrato", title: "Extrato Bancário", path: "/cliente/financeiro/extrato", icon: Landmark },
  { id: "contas-receber", title: "Contas a Receber", path: "/cliente/financeiro/contas-receber", icon: HandCoins },
  { id: "contas-pagar", title: "Contas a Pagar", path: "/cliente/financeiro/contas-pagar", icon: Receipt },
  { id: "centros-custo", title: "Centros de Custo", path: "/cliente/financeiro/centros-custo", icon: Building2 },
  { id: "configuracoes", title: "Configurações", path: "/cliente/financeiro/configuracoes", icon: Settings },
];

export const isClienteFinanceiroPath = (p: string) =>
  p === CLIENTE_FINANCEIRO_PATH || p.startsWith(`${CLIENTE_FINANCEIRO_PATH}/`);

export const isClienteFinanceiroSubActive = (pathname: string, subPath: string) => {
  const clean = pathname.replace(/\/+$/, "");
  if (subPath === CLIENTE_FINANCEIRO_PATH) return clean === CLIENTE_FINANCEIRO_PATH;
  return clean === subPath || clean.startsWith(`${subPath}/`);
};
