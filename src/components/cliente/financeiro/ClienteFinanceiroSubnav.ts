import {
  LayoutDashboard,
  FileSpreadsheet,
  ClipboardList,
  FileText,
  Landmark,
  HandCoins,
  Coins,
  Receipt,
  Wallet,
  ShoppingBag,
  Building2,
  Target,
  TrendingUp,
  Settings,
  type LucideIcon,
} from "lucide-react";

export interface ClienteFinanceiroSubItem {
  id: string;
  title: string;
  path: string;
  icon: LucideIcon;
  /** Módulo/permissão necessária para exibir o submenu (ausente = sempre visível). */
  module?: "financeiro" | "gestao_pedidos" | "notas_fiscais";
}

export const CLIENTE_FINANCEIRO_PATH = "/cliente/financeiro";

/** Submenus do Financeiro na área do cliente (exibidos no menu lateral). */
export const CLIENTE_FINANCEIRO_SUBMENU: ClienteFinanceiroSubItem[] = [
  { id: "visao-geral", title: "Visão Geral", path: "/cliente/financeiro", icon: LayoutDashboard, module: "financeiro" },
  { id: "producao", title: "Produção", path: "/cliente/financeiro/producao", icon: FileSpreadsheet, module: "financeiro" },
  { id: "pedidos", title: "Pedidos", path: "/cliente/financeiro/pedidos", icon: ClipboardList, module: "gestao_pedidos" },
  { id: "notas-fiscais", title: "Notas Fiscais", path: "/cliente/financeiro/notas-fiscais", icon: FileText, module: "notas_fiscais" },
  { id: "extrato", title: "Extrato Bancário", path: "/cliente/financeiro/extrato", icon: Landmark, module: "financeiro" },
  { id: "contas-receber", title: "Contas a Receber", path: "/cliente/financeiro/contas-receber", icon: HandCoins, module: "financeiro" },
  { id: "adiantamentos", title: "Adiantamentos", path: "/cliente/financeiro/adiantamentos", icon: Coins, module: "financeiro" },
  { id: "contas-pagar", title: "Contas a Pagar", path: "/cliente/financeiro/contas-pagar", icon: Receipt, module: "financeiro" },
  { id: "despesas-fixas", title: "Despesas Fixas", path: "/cliente/financeiro/despesas-fixas", icon: Wallet, module: "financeiro" },
  { id: "compras", title: "Compras", path: "/cliente/financeiro/compras", icon: ShoppingBag, module: "financeiro" },
  { id: "centros-custo", title: "Centros de Custo", path: "/cliente/financeiro/centros-custo", icon: Building2, module: "financeiro" },
  { id: "planejamento", title: "Planejamento Estratégico", path: "/cliente/financeiro/planejamento", icon: Target, module: "financeiro" },
  { id: "investimentos", title: "Investimentos", path: "/cliente/financeiro/investimentos", icon: TrendingUp, module: "financeiro" },
  { id: "configuracoes", title: "Configurações", path: "/cliente/financeiro/configuracoes", icon: Settings, module: "financeiro" },
];

export const isClienteFinanceiroPath = (p: string) =>
  p === CLIENTE_FINANCEIRO_PATH ||
  p.startsWith(`${CLIENTE_FINANCEIRO_PATH}/`) ||
  p === "/cliente/pedidos" ||
  p.startsWith("/cliente/pedidos/");

export const isClienteFinanceiroSubActive = (pathname: string, subPath: string) => {
  const clean = pathname.replace(/\/+$/, "");
  if (subPath === CLIENTE_FINANCEIRO_PATH) return clean === CLIENTE_FINANCEIRO_PATH;
  return clean === subPath || clean.startsWith(`${subPath}/`);
};

/** Filtra os submenus do Financeiro conforme os módulos liberados para o usuário. */
export function filterClienteFinanceiroSubmenu(
  memberModules: string[] | null,
  financeiroEnabled: boolean,
): ClienteFinanceiroSubItem[] {
  const canAccess = (mod: string) => memberModules === null || memberModules.includes(mod);
  const hasExplicitFinanceiro =
    memberModules !== null && memberModules.some((m) => m === "financeiro" || m.startsWith("financeiro_"));
  const canFinanceiro =
    (memberModules === null ||
      memberModules.includes("financeiro") ||
      memberModules.some((m) => m.startsWith("financeiro_"))) &&
    (financeiroEnabled || hasExplicitFinanceiro);

  return CLIENTE_FINANCEIRO_SUBMENU.filter((sub) => {
    if (!sub.module) return true;
    if (sub.module === "financeiro") return canFinanceiro;
    // Pedidos e Notas Fiscais fazem parte do ambiente Financeiro: quem tem acesso
    // ao Financeiro sempre enxerga esses submenus (mesma regra das rotas em
    // ClientLayout.currentRouteAllowed), além de quem tem o módulo específico.
    if (sub.module === "gestao_pedidos") return canFinanceiro || canAccess("gestao_pedidos");
    if (sub.module === "notas_fiscais")
      return canFinanceiro || canAccess("notas_fiscais") || canAccess("solicitacoes");
    return canAccess(sub.module);
  });
}
