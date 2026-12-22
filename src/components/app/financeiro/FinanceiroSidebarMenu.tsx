import { Link, useLocation } from "react-router-dom";
import { cn } from "@/lib/utils";
import { FINANCEIRO_SUBNAV } from "./FinanceiroSubnav";

interface Props {
  /** Sidebar recolhida (desktop): mostra apenas ícones com tooltip nativo. */
  collapsed?: boolean;
  /** Chamado ao clicar em uma subaba (fecha a gaveta no celular). */
  onNavigate?: () => void;
}

/** Submenu do Financeiro exibido no menu lateral principal. */
export default function FinanceiroSidebarMenu({ collapsed = false, onNavigate }: Props) {
  const location = useLocation();
  const clean = location.pathname.replace(/\/+$/, "");

  return (
    <div
      className={cn(
        "mt-1 space-y-0.5",
        collapsed ? "flex flex-col items-center" : "ml-4 border-l border-sidebar-border/60 pl-2",
      )}
    >
      {FINANCEIRO_SUBNAV.map((sub) => {
        const Icon = sub.icon;
        const isActive =
          sub.id === "visao-geral"
            ? clean === "/app/financeiro"
            : clean === sub.path || clean.startsWith(`${sub.path}/`);

        return (
          <Link
            key={sub.id}
            to={sub.path}
            onClick={onNavigate}
            title={collapsed ? sub.label : undefined}
            aria-current={isActive ? "page" : undefined}
            className={cn(
              "flex items-center rounded-lg transition-colors",
              collapsed ? "justify-center p-2" : "gap-2 px-2 py-1.5",
              isActive
                ? "bg-sidebar-primary/15 text-sidebar-primary font-medium"
                : "text-sidebar-foreground/60 hover:bg-sidebar-accent/50 hover:text-sidebar-foreground",
            )}
          >
            <Icon className={cn("h-4 w-4 shrink-0", isActive && "text-sidebar-primary")} />
            {!collapsed && <span className="truncate text-[13px]">{sub.label}</span>}
          </Link>
        );
      })}
    </div>
  );
}
