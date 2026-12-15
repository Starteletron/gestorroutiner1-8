import { useClientThemeClasses } from "@/hooks/useClientThemeClasses";
import { useLanguage } from "@/contexts/LanguageContext";
import { cn } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Clock, Eye, Edit, Trash2, MoreVertical, ArrowUp, ArrowRight, ArrowDown, User, Calendar, CheckCircle2, PlayCircle } from "lucide-react";
import { format } from "date-fns";
import { getDateLocale } from "@/lib/date-locale";

interface DemandCardProps {
  demand: any;
  isAdmin: boolean;
  compact?: boolean;
  notification?: { color: "yellow" | "green" | "red"; title?: string } | null;
  onView: () => void;
  onEdit: () => void;
  onStatusChange: (status: string) => void;
  onDelete: () => void;
}

export default function DemandCard({ demand, isAdmin, compact, notification, onView, onEdit, onStatusChange, onDelete }: DemandCardProps) {

  const { isDark, theme } = useClientThemeClasses();
  const { t, language } = useLanguage();

  const priorityConfig: Record<string, { icon: typeof ArrowUp; color: string; bg: string; label: string }> = {
    alta: {
      icon: ArrowUp,
      color: isDark ? "text-red-400" : "text-red-600",
      bg: isDark ? "bg-red-500/15 border-red-500/20" : "bg-red-50 border-red-200",
      label: t.priorityHigh,
    },
    media: {
      icon: ArrowRight,
      color: isDark ? "text-amber-400" : "text-amber-600",
      bg: isDark ? "bg-amber-500/15 border-amber-500/20" : "bg-amber-50 border-amber-200",
      label: t.priorityMedium,
    },
    baixa: {
      icon: ArrowDown,
      color: isDark ? "text-green-400" : "text-green-600",
      bg: isDark ? "bg-green-500/15 border-green-500/20" : "bg-green-50 border-green-200",
      label: t.priorityLow,
    },
  };

  const statusConfig: Record<string, { bg: string; label: string }> = {
    pendente: { bg: isDark ? "bg-amber-500/20 text-amber-300 border-amber-500/30" : "bg-amber-100 text-amber-700 border-amber-200", label: t.demandPending },
    em_andamento: { bg: isDark ? "bg-blue-500/20 text-blue-300 border-blue-500/30" : "bg-blue-100 text-blue-700 border-blue-200", label: t.demandInProgress },
    concluido: { bg: isDark ? "bg-green-500/20 text-green-300 border-green-500/30" : "bg-green-100 text-green-700 border-green-200", label: t.demandCompleted },
    cancelado: { bg: isDark ? "bg-red-500/20 text-red-300 border-red-500/30" : "bg-red-100 text-red-700 border-red-200", label: t.demandCancelled },
  };

  const priority = priorityConfig[demand.prioridade] || priorityConfig.media;
  const status = statusConfig[demand.status] || statusConfig.pendente;
  const PriorityIcon = priority.icon;
  const isOverdue = demand.prazo && new Date(demand.prazo) < new Date() && demand.status !== "concluido" && demand.status !== "cancelado";
  const memberName = demand.company_members?.nome || t.notAssigned;
  const memberInitials = memberName.split(" ").map((n: string) => n[0]).slice(0, 2).join("").toUpperCase();

  const notifColor =
    notification?.color === "yellow"
      ? "bg-amber-400 shadow-[0_0_8px_rgba(251,191,36,0.8)]"
      : notification?.color === "green"
      ? "bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.8)]"
      : notification?.color === "red"
      ? "bg-red-500 shadow-[0_0_8px_rgba(239,68,68,0.8)]"
      : "";

  if (compact) {
    return (
      <div
        className={cn(
          "relative p-3 rounded-lg border cursor-pointer transition-all group",
          isDark ? "bg-white/[0.03] border-white/5 hover:bg-white/[0.06] hover:border-white/10" : "bg-white border-border/50 hover:shadow-md hover:border-border",
          isOverdue && (isDark ? "ring-1 ring-red-500/20" : "ring-1 ring-red-300/50")
        )}
        onClick={onView}
      >
        {notification && (
          <span
            title={notification.title || "Atualização"}
            className={cn("absolute top-2 right-2 h-2.5 w-2.5 rounded-full animate-pulse z-10", notifColor)}
          />
        )}
        <div className="flex items-start justify-between gap-2 mb-2">

          <h4 className={cn("text-sm font-medium leading-tight line-clamp-2", theme.textPrimary)}>{demand.titulo}</h4>
          <div className={cn("shrink-0 p-1 rounded", priority.bg)}>
            <PriorityIcon className={cn("h-3 w-3", priority.color)} />
          </div>
        </div>

        {demand.descricao && (
          <p className={cn("text-[11px] line-clamp-1 mb-2", theme.textSecondary)}>{demand.descricao}</p>
        )}

        <div className="flex items-center justify-between">
          <div className="flex items-center gap-1.5">
            <div className={cn(
              "h-5 w-5 rounded-full flex items-center justify-center text-[8px] font-bold",
              isDark ? "bg-[#1e3a5f]/40 text-[#5b9bd5]" : "bg-[#1e3a5f]/10 text-[#1e3a5f]"
            )}>
              {memberInitials}
            </div>
            <span className={cn("text-[10px] truncate max-w-[100px]", theme.textSecondary)}>{memberName}</span>
          </div>
          {demand.prazo && (
            <span className={cn(
              "text-[10px] flex items-center gap-0.5",
              isOverdue ? (isDark ? "text-red-400" : "text-red-600") : theme.textSecondary
            )}>
              <Calendar className="h-2.5 w-2.5" />
              {format(new Date(demand.prazo), "dd/MM")}
            </span>
          )}
        </div>

        {/* Quick actions on hover */}
        <div className="flex gap-1 mt-2 opacity-0 group-hover:opacity-100 transition-opacity" onClick={(e) => e.stopPropagation()}>
          {demand.status === "pendente" && (
            <button
              onClick={() => onStatusChange("em_andamento")}
              className={cn("flex-1 text-[10px] py-1 rounded flex items-center justify-center gap-1 transition-colors", isDark ? "bg-blue-500/15 text-blue-300 hover:bg-blue-500/25" : "bg-blue-50 text-blue-600 hover:bg-blue-100")}
            >
              <PlayCircle className="h-3 w-3" /> {t.demandStartWork}
            </button>
          )}
          {demand.status === "em_andamento" && (
            <button
              onClick={() => onStatusChange("concluido")}
              className={cn("flex-1 text-[10px] py-1 rounded flex items-center justify-center gap-1 transition-colors", isDark ? "bg-green-500/15 text-green-300 hover:bg-green-500/25" : "bg-green-50 text-green-600 hover:bg-green-100")}
            >
              <CheckCircle2 className="h-3 w-3" /> {t.demandMarkComplete}
            </button>
          )}
        </div>
      </div>
    );
  }

  // Full list card
  return (
    <div
      className={cn(
        "relative p-4 rounded-xl border cursor-pointer transition-all group",
        isDark ? "bg-white/[0.03] border-white/10 hover:bg-white/[0.06]" : "bg-white border-border hover:shadow-lg",
        isOverdue && (isDark ? "border-l-2 border-l-red-500/60" : "border-l-2 border-l-red-400")
      )}
      onClick={onView}
    >
      {notification && (
        <span
          title={notification.title || "Atualização"}
          className={cn("absolute top-2 right-2 h-2.5 w-2.5 rounded-full animate-pulse z-10", notifColor)}
        />
      )}
      <div className="flex items-start justify-between gap-3">

        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 mb-1.5 flex-wrap">
            <h3 className={cn("font-semibold text-sm", theme.textPrimary)}>{demand.titulo}</h3>
            <Badge className={cn("text-[10px] border", status.bg)}>{status.label}</Badge>
            <div className={cn("flex items-center gap-0.5 text-[10px] px-1.5 py-0.5 rounded-full border", priority.bg)}>
              <PriorityIcon className={cn("h-3 w-3", priority.color)} />
              <span className={priority.color}>{priority.label}</span>
            </div>
            {demand.categoria && (
              <Badge variant="outline" className="text-[10px]">{demand.categoria}</Badge>
            )}
          </div>

          {demand.descricao && (
            <p className={cn("text-xs line-clamp-2 mb-2.5", theme.textSecondary)}>{demand.descricao}</p>
          )}

          <div className="flex items-center gap-4 text-[11px] flex-wrap">
            <span className={cn("flex items-center gap-1.5", theme.textSecondary)}>
              <div className={cn(
                "h-5 w-5 rounded-full flex items-center justify-center text-[8px] font-bold",
                isDark ? "bg-[#1e3a5f]/40 text-[#5b9bd5]" : "bg-[#1e3a5f]/10 text-[#1e3a5f]"
              )}>
                {memberInitials}
              </div>
              {memberName}
            </span>
            {demand.prazo && (
              <span className={cn("flex items-center gap-1", isOverdue ? (isDark ? "text-red-400 font-medium" : "text-red-600 font-medium") : theme.textSecondary)}>
                <Calendar className="h-3 w-3" />
                {format(new Date(demand.prazo), "dd MMM yyyy", { locale: getDateLocale(language) })}
                {isOverdue && ` • ${t.overdue}`}
              </span>
            )}
          </div>
        </div>

        <div onClick={(e) => e.stopPropagation()}>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="ghost" size="icon" className={cn("h-8 w-8", isDark ? "hover:bg-white/10" : "")}>
                <MoreVertical className="h-4 w-4" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className={isDark ? "bg-[#1a2d47] border-white/10" : ""}>
              <DropdownMenuItem onClick={onView}>
                <Eye className="h-4 w-4 mr-2" /> {t.view}
              </DropdownMenuItem>
              {isAdmin && (
                <DropdownMenuItem onClick={onEdit}>
                  <Edit className="h-4 w-4 mr-2" /> {t.edit}
                </DropdownMenuItem>
              )}
              <DropdownMenuSeparator />
              {demand.status === "pendente" && (
                <DropdownMenuItem onClick={() => onStatusChange("em_andamento")}>
                  <PlayCircle className="h-4 w-4 mr-2" /> {t.demandStartWork}
                </DropdownMenuItem>
              )}
              {demand.status === "em_andamento" && (
                <DropdownMenuItem onClick={() => onStatusChange("concluido")}>
                  <CheckCircle2 className="h-4 w-4 mr-2" /> {t.demandMarkComplete}
                </DropdownMenuItem>
              )}
              {isAdmin && (
                <>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem onClick={onDelete} className="text-red-500">
                    <Trash2 className="h-4 w-4 mr-2" /> {t.delete}
                  </DropdownMenuItem>
                </>
              )}
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>
    </div>
  );
}
