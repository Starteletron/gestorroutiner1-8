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
  {
    id: "salarios-folha",
    title: "Folha mensal",
    path: "/cliente/rh/salarios/folha",
    icon: Wallet,
    module: "rh_salarios",
  },
  {
    id: "salarios-diarias",
    title: "Diárias e comissões semanais",
    path: "/cliente/rh/salarios/diarias",
    icon: HandCoins,
    module: "rh_salarios",
  },
  { id: "metas", title: "Metas", path: "/cliente/rh/metas", icon: Target, module: "rh_metas" },
  { id: "adiantamentos", title: "Adiantamentos", path: "/cliente/rh/adiantamentos", icon: HandCoins, module: "rh_adiantamentos" },
  { id: "contratos", title: "Contratos", path: "/cliente/rh/contratos", icon: FileSignature, module: "rh_contratos" },
  { id: "folha-recibos", title: "Folha e Recibos", path: "/cliente/rh/folha-recibos", icon: FileText, module: "rh_folha_recibos" },
];

export const isRhPath = (p: string) => p === RH_PATH || p.startsWith(`${RH_PATH}/`);

export const isRhSubActive = (pathname: string, subPath: string) => {
  const clean = pathname.replace(/\/+$/, "");
  if (subPath === RH_PATH) return clean === RH_PATH;
  // "Salários" é o item pai dos submenus Folha mensal / Diárias e comissões semanais:
  // só fica ativo quando a rota é exatamente /cliente/rh/salarios.
  if (subPath === `${RH_PATH}/salarios`) return clean === subPath;
  return clean === subPath || clean.startsWith(`${subPath}/`);
};

/** Filtra os submenus do RH conforme as permissões do usuário. */
export function filterRhSubmenu(memberModules: string[] | null, isRH: boolean): RhSubItem[] {
  if (isRH || memberModules === null) return RH_SUBMENU;
  const canAccess = (mod: string) => memberModules.includes(mod);
  const hasRhGroup = canAccess("rh") || canAccess("funcionarios");
  return RH_SUBMENU.filter((sub) => hasRhGroup || canAccess(sub.module));
}
