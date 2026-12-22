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

export interface FinanceiroSubItem {
  id: string;
  label: string;
  path: string;
  icon: LucideIcon;
}

/** Submenus do módulo Financeiro (usados no menu lateral principal). */
export const FINANCEIRO_SUBNAV: FinanceiroSubItem[] = [
  { id: "visao-geral", label: "Visão Geral", path: "/app/financeiro", icon: LayoutDashboard },
  { id: "producao", label: "Produção", path: "/app/financeiro/producao", icon: FileSpreadsheet },
  { id: "extrato", label: "Extrato Bancário", path: "/app/financeiro/extrato", icon: Landmark },
  { id: "contas-receber", label: "Contas a Receber", path: "/app/financeiro/contas-receber", icon: HandCoins },
  { id: "contas-pagar", label: "Contas a Pagar", path: "/app/financeiro/contas-pagar", icon: Receipt },
  { id: "centros-custo", label: "Centros de Custo", path: "/app/financeiro/centros-custo", icon: Building2 },
  { id: "configuracoes", label: "Configurações", path: "/app/financeiro/configuracoes", icon: Settings },
];

/** Subaba ativa para o caminho atual (Visão Geral só quando exatamente /app/financeiro). */
export function activeFinanceiroSub(pathname: string): FinanceiroSubItem | undefined {
  const clean = pathname.replace(/\/+$/, "");
  if (clean === "/app/financeiro") return FINANCEIRO_SUBNAV[0];
  return FINANCEIRO_SUBNAV.find(
    (s) => s.id !== "visao-geral" && (clean === s.path || clean.startsWith(`${s.path}/`)),
  );
}

export default FINANCEIRO_SUBNAV;
