import { useMemo, useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import {
  AlertTriangle,
  AlertCircle,
  Info,
  ShieldAlert,
  ChevronDown,
  ChevronUp,
  Pencil,
  Car,
  Phone,
  FileText,
  Mail,
  MapPin,
  Copy,
  CheckCircle2,
} from "lucide-react";
import {
  IRREGULARITY_TYPE_LABEL,
  SEVERITY_LABEL,
  countBySeverity,
  type CustomerIrregularity,
  type IrregularitySeverity,
  type IrregularityType,
} from "@/lib/customer-irregularities";

interface CustomerIrregularitiesPanelProps {
  irregularities: CustomerIrregularity[];
  isLoading?: boolean;
  isDark?: boolean;
  onOpenCustomer?: (customerId: string) => void;
  className?: string;
}

const SEVERITY_STYLE: Record<IrregularitySeverity, { badge: string; icon: typeof AlertTriangle; ring: string }> = {
  alta: {
    badge: "bg-red-500/15 text-red-600 border-red-500/30 dark:text-red-400",
    icon: AlertTriangle,
    ring: "border-l-red-500",
  },
  media: {
    badge: "bg-amber-500/15 text-amber-700 border-amber-500/30 dark:text-amber-400",
    icon: AlertCircle,
    ring: "border-l-amber-500",
  },
  baixa: {
    badge: "bg-sky-500/15 text-sky-700 border-sky-500/30 dark:text-sky-400",
    icon: Info,
    ring: "border-l-sky-500",
  },
};

const TYPE_ICON: Record<IrregularityType, typeof AlertTriangle> = {
  placa_sem_cliente: Car,
  placa_cliente_invalido: Car,
  lavagem_cliente_desconhecido: ShieldAlert,
  telefone: Phone,
  documento: FileText,
  email: Mail,
  endereco: MapPin,
  duplicado: Copy,
};

export function CustomerIrregularitiesPanel({
  irregularities,
  isLoading,
  isDark,
  onOpenCustomer,
  className,
}: CustomerIrregularitiesPanelProps) {
  const [expanded, setExpanded] = useState(true);
  const [severityFilter, setSeverityFilter] = useState<IrregularitySeverity | "todas">("todas");
  const [typeFilter, setTypeFilter] = useState<IrregularityType | "todos">("todos");

  const counts = useMemo(() => countBySeverity(irregularities), [irregularities]);

  const typeCounts = useMemo(() => {
    const map = new Map<IrregularityType, number>();
    irregularities.forEach((i) => map.set(i.type, (map.get(i.type) || 0) + 1));
    return map;
  }, [irregularities]);

  const visible = useMemo(
    () =>
      irregularities.filter(
        (i) =>
          (severityFilter === "todas" || i.severity === severityFilter) &&
          (typeFilter === "todos" || i.type === typeFilter),
      ),
    [irregularities, severityFilter, typeFilter],
  );

  const cardClass = cn(
    isDark ? "bg-[#161b22] border-white/10" : "bg-card",
    className,
  );
  const mutedText = isDark ? "text-gray-400" : "text-muted-foreground";
  const primaryText = isDark ? "text-white" : "text-foreground";

  return (
    <Card className={cardClass}>
      <CardHeader className="pb-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <div className={cn(
              "p-2 rounded-lg",
              irregularities.length > 0
                ? (isDark ? "bg-amber-500/15" : "bg-amber-500/10")
                : (isDark ? "bg-emerald-500/15" : "bg-emerald-500/10"),
            )}>
              {irregularities.length > 0 ? (
                <ShieldAlert className={cn("h-5 w-5", isDark ? "text-amber-400" : "text-amber-600")} />
              ) : (
                <CheckCircle2 className={cn("h-5 w-5", isDark ? "text-emerald-400" : "text-emerald-600")} />
              )}
            </div>
            <div>
              <CardTitle className={cn("text-base flex items-center gap-2", primaryText)}>
                Avisos de irregularidades no cadastro
                {irregularities.length > 0 && (
                  <Badge variant="outline" className={cn("text-xs", isDark && "border-white/15 text-gray-300")}>
                    {irregularities.length}
                  </Badge>
                )}
              </CardTitle>
              <p className={cn("text-xs mt-0.5", mutedText)}>
                {irregularities.length > 0
                  ? "Números inválidos, cadastros incompletos e placas sem cliente vinculado (que aparecem como “cliente desconhecido” no Lava-Jato)."
                  : "Nenhuma irregularidade encontrada nos clientes, veículos e lavagens desta empresa."}
              </p>
            </div>
          </div>
          {irregularities.length > 0 && (
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setExpanded((v) => !v)}
              className={cn(isDark && "text-gray-300 hover:bg-white/10")}
            >
              {expanded ? <ChevronUp className="h-4 w-4 mr-1" /> : <ChevronDown className="h-4 w-4 mr-1" />}
              {expanded ? "Recolher" : "Ver avisos"}
            </Button>
          )}
        </div>
      </CardHeader>

      {irregularities.length > 0 && expanded && (
        <CardContent className="space-y-4">
          {/* Resumo por gravidade */}
          <div className="grid grid-cols-3 gap-2">
            {(["alta", "media", "baixa"] as IrregularitySeverity[]).map((sev) => {
              const style = SEVERITY_STYLE[sev];
              const Icon = style.icon;
              const active = severityFilter === sev;
              return (
                <button
                  key={sev}
                  type="button"
                  onClick={() => setSeverityFilter(active ? "todas" : sev)}
                  className={cn(
                    "flex items-center gap-2 rounded-lg border px-3 py-2 text-left transition-colors",
                    active
                      ? (isDark ? "border-white/30 bg-white/10" : "border-foreground/30 bg-muted")
                      : (isDark ? "border-white/10 hover:bg-white/5" : "border-border hover:bg-muted/50"),
                  )}
                >
                  <Icon className={cn("h-4 w-4 shrink-0", sev === "alta" ? "text-red-500" : sev === "media" ? "text-amber-500" : "text-sky-500")} />
                  <div className="min-w-0">
                    <p className={cn("text-lg font-semibold leading-none", primaryText)}>{counts[sev]}</p>
                    <p className={cn("text-[11px] truncate", mutedText)}>{SEVERITY_LABEL[sev]}</p>
                  </div>
                </button>
              );
            })}
          </div>

          {/* Filtro por tipo */}
          <div className="flex flex-wrap gap-1.5">
            <button
              type="button"
              onClick={() => setTypeFilter("todos")}
              className={cn(
                "px-2.5 py-1 rounded-full text-xs border transition-colors",
                typeFilter === "todos"
                  ? (isDark ? "bg-[#9b8a54] text-white border-transparent" : "bg-primary text-primary-foreground border-transparent")
                  : (isDark ? "border-white/10 text-gray-300 hover:bg-white/5" : "border-border text-muted-foreground hover:bg-muted"),
              )}
            >
              Todos ({irregularities.length})
            </button>
            {Array.from(typeCounts.entries()).map(([type, count]) => (
              <button
                key={type}
                type="button"
                onClick={() => setTypeFilter(typeFilter === type ? "todos" : type)}
                className={cn(
                  "px-2.5 py-1 rounded-full text-xs border transition-colors",
                  typeFilter === type
                    ? (isDark ? "bg-[#9b8a54] text-white border-transparent" : "bg-primary text-primary-foreground border-transparent")
                    : (isDark ? "border-white/10 text-gray-300 hover:bg-white/5" : "border-border text-muted-foreground hover:bg-muted"),
                )}
              >
                {IRREGULARITY_TYPE_LABEL[type]} ({count})
              </button>
            ))}
          </div>

          {/* Lista */}
          {isLoading ? (
            <p className={cn("text-sm py-4 text-center", mutedText)}>Analisando cadastros...</p>
          ) : visible.length === 0 ? (
            <p className={cn("text-sm py-4 text-center", mutedText)}>
              Nenhum aviso para os filtros selecionados.
            </p>
          ) : (
            <div className="space-y-2 max-h-[360px] overflow-y-auto pr-1">
              {visible.map((issue) => {
                const style = SEVERITY_STYLE[issue.severity];
                const Icon = TYPE_ICON[issue.type] || AlertTriangle;
                return (
                  <div
                    key={issue.id}
                    className={cn(
                      "flex items-start gap-3 rounded-lg border border-l-4 p-3",
                      style.ring,
                      isDark ? "bg-[#0d1117] border-white/10" : "bg-muted/30 border-border",
                    )}
                  >
                    <Icon className={cn("h-4 w-4 mt-0.5 shrink-0", isDark ? "text-gray-300" : "text-muted-foreground")} />
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className={cn("text-sm font-medium", primaryText)}>{issue.title}</p>
                        <Badge variant="outline" className={cn("text-[10px] px-1.5 py-0", style.badge)}>
                          {SEVERITY_LABEL[issue.severity]}
                        </Badge>
                        <Badge variant="secondary" className={cn("text-[10px] px-1.5 py-0", isDark && "bg-white/10 text-gray-300")}>
                          {IRREGULARITY_TYPE_LABEL[issue.type]}
                        </Badge>
                      </div>
                      <p className={cn("text-xs mt-1", mutedText)}>{issue.description}</p>
                    </div>
                    {issue.customerId && onOpenCustomer && (
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => onOpenCustomer(issue.customerId as string)}
                        className={cn("shrink-0 h-8", isDark && "bg-transparent border-white/15 text-white hover:bg-white/10")}
                      >
                        <Pencil className="h-3.5 w-3.5 mr-1" />
                        Corrigir
                      </Button>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </CardContent>
      )}
    </Card>
  );
}
