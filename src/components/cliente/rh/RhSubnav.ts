import {
  LayoutDashboard,
  Users,
  Wallet,
  Target,
  HandCoins,
  FileSignature,
  FileText,
  type LucideIcon,
} from "lucide-react";

export interface RhSubItem {
  id: string;
  title: string;
  path: string;
  icon: LucideIcon;
  /** Módulo/permissão do RH que libera o submenu. */
  module: string;
}

export const RH_PATH = "/cliente/rh";

/** Submenus da área de RH (exibidos no menu lateral, no lugar das antigas abas). */
export const RH_SUBMENU: RhSubItem[] = [
  { id: "dashboard", title: "Dashboard", path: "/cliente/rh", icon: LayoutDashboard, module: "rh_dashboard" },
  { id: "lista", title: "Lista de Funcionários", path: "/cliente/rh/funcionarios", icon: Users, module: "rh_lista" },
  { id: "salarios", title: "Salários", path: "/cliente/rh/salarios", icon: Wallet, module: "rh_salarios" },
  { id: "metas", title: "Metas", path: "/cliente/rh/metas", icon: Target, module: "rh_metas" },
  { id: "adiantamentos", title: "Adiantamentos", path: "/cliente/rh/adiantamentos", icon: HandCoins, module: "rh_adiantamentos" },
  { id: "contratos", title: "Contratos", path: "/cliente/rh/contratos", icon: FileSignature, module: "rh_contratos" },
  { id: "folha-recibos", title: "Folha e Recibos", path: "/cliente/rh/folha-recibos", icon: FileText, module: "rh_folha_recibos" },
];

export const isRhPath = (p: string) => p === RH_PATH || p.startsWith(`${RH_PATH}/`);

export const isRhSubActive = (pathname: string, subPath: string) => {
  const clean = pathname.replace(/\/+$/, "");
  if (subPath === RH_PATH) return clean === RH_PATH;
  return clean === subPath || clean.startsWith(`${subPath}/`);
};

/** Filtra os submenus do RH conforme as permissões do usuário. */
export function filterRhSubmenu(memberModules: string[] | null, isRH: boolean): RhSubItem[] {
  if (isRH || memberModules === null) return RH_SUBMENU;
  const canAccess = (mod: string) => memberModules.includes(mod);
  const hasRhGroup = canAccess("rh") || canAccess("funcionarios");
  return RH_SUBMENU.filter((sub) => hasRhGroup || canAccess(sub.module));
}
