import { useMemo, useState } from "react";
import { Card, CardContent } from "@/components/ui/card";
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
  /** Começa expandido? Por padrão fica recolhido, mostrando só o resumo compacto. */
  defaultExpanded?: boolean;
}

const SEVERITY_STYLE: Record<IrregularitySeverity, { badge: string; icon: typeof AlertTriangle; ring: string; dot: string }> = {
  alta: {
    badge: "bg-red-500/15 text-red-600 border-red-500/30 dark:text-red-400",
    icon: AlertTriangle,
    ring: "border-l-red-500",
    dot: "text-red-500",
  },
  media: {
    badge: "bg-amber-500/15 text-amber-700 border-amber-500/30 dark:text-amber-400",
    icon: AlertCircle,
    ring: "border-l-amber-500",
    dot: "text-amber-500",
  },
  baixa: {
    badge: "bg-sky-500/15 text-sky-700 border-sky-500/30 dark:text-sky-400",
    icon: Info,
    ring: "border-l-sky-500",
    dot: "text-sky-500",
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
  defaultExpanded = false,
}: CustomerIrregularitiesPanelProps) {
  const [expanded, setExpanded] = useState(defaultExpanded);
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
    isDark ? "bg-[#161b22] border-white/10" : "bg-card border-border/70",
    "rounded-xl shadow-sm",
    className,
  );
  const mutedText = isDark ? "text-gray-400" : "text-muted-foreground";
  const primaryText = isDark ? "text-white" : "text-foreground";
  const hasIssues = irregularities.length > 0;

  const toggleExpanded = () => setExpanded((v) => !v);

  return (
    <Card className={cardClass}>
      <CardContent className="p-3 sm:p-4 space-y-3">
        {/* Cabeçalho compacto */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className={cn(
              "p-2 rounded-lg shrink-0",
              hasIssues
                ? (isDark ? "bg-amber-500/15" : "bg-amber-500/10")
                : (isDark ? "bg-emerald-500/15" : "bg-emerald-500/10"),
            )}>
              {hasIssues ? (
                <ShieldAlert className={cn("h-4 w-4", isDark ? "text-amber-400" : "text-amber-600")} />
              ) : (
                <CheckCircle2 className={cn("h-4 w-4", isDark ? "text-emerald-400" : "text-emerald-600")} />
              )}
            </div>
            <div className="min-w-0">
              <p className={cn("text-sm font-semibold flex items-center gap-2", primaryText)}>
                Avisos de irregularidades no cadastro
                {hasIssues && (
                  <Badge variant="outline" className={cn("text-[10px] px-1.5 py-0", isDark && "border-white/15 text-gray-300")}>
                    {irregularities.length}
                  </Badge>
                )}
              </p>
              <p className={cn("text-[11px] sm:text-xs truncate", mutedText)}>
                {isLoading
                  ? "Analisando cadastros..."
                  : hasIssues
                    ? "Números inválidos, cadastros incompletos e placas sem cliente vinculado."
                    : "Nenhuma irregularidade encontrada nos clientes, veículos e lavagens desta empresa."}
              </p>
            </div>
          </div>
          {hasIssues && (
            <Button
              variant="ghost"
              size="sm"
              onClick={toggleExpanded}
              className={cn("h-8 shrink-0", isDark && "text-gray-300 hover:bg-white/10")}
            >
              {expanded ? <ChevronUp className="h-4 w-4 mr-1" /> : <ChevronDown className="h-4 w-4 mr-1" />}
              {expanded ? "Recolher" : "Ver detalhes"}
            </Button>
          )}
        </div>

        {/* Resumo compacto (sempre visível quando há irregularidades) */}
        {hasIssues && (
          <div className="flex flex-wrap items-center gap-1.5">
            {(["alta", "media", "baixa"] as IrregularitySeverity[]).map((sev) => {
              const style = SEVERITY_STYLE[sev];
              const Icon = style.icon;
              const active = severityFilter === sev;
              return (
                <button
                  key={sev}
                  type="button"
                  onClick={() => {
                    setSeverityFilter(active ? "todas" : sev);
                    if (!expanded) setExpanded(true);
                  }}
                  className={cn(
                    "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs transition-colors",
                    active
                      ? (isDark ? "border-white/30 bg-white/10" : "border-foreground/30 bg-muted")
                      : (isDark ? "border-white/10 hover:bg-white/5" : "border-border hover:bg-muted/50"),
                  )}
                >
                  <Icon className={cn("h-3.5 w-3.5 shrink-0", style.dot)} />
                  <span className={cn("font-semibold", primaryText)}>{counts[sev]}</span>
                  <span className={mutedText}>{SEVERITY_LABEL[sev]}</span>
                </button>
              );
            })}
            <span className={cn("mx-1 h-4 w-px", isDark ? "bg-white/10" : "bg-border")} />
            {Array.from(typeCounts.entries()).map(([type, count]) => (
              <button
                key={type}
                type="button"
                onClick={() => {
                  setTypeFilter(typeFilter === type ? "todos" : type);
                  if (!expanded) setExpanded(true);
                }}
                className={cn(
                  "inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] transition-colors",
                  typeFilter === type
                    ? (isDark ? "bg-[#9b8a54] text-white border-transparent" : "bg-primary text-primary-foreground border-transparent")
                    : (isDark ? "border-white/10 text-gray-300 hover:bg-white/5" : "border-border text-muted-foreground hover:bg-muted"),
                )}
              >
                {IRREGULARITY_TYPE_LABEL[type]} ({count})
              </button>
            ))}
          </div>
        )}

        {/* Detalhes expansíveis */}
        {hasIssues && expanded && (
          <div className="space-y-3 pt-1 border-t border-border/60">
            <div className="flex flex-wrap gap-1.5 pt-2">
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
              {severityFilter !== "todas" && (
                <button
                  type="button"
                  onClick={() => setSeverityFilter("todas")}
                  className={cn(
                    "px-2.5 py-1 rounded-full text-xs border transition-colors",
                    isDark ? "border-white/10 text-gray-300 hover:bg-white/5" : "border-border text-muted-foreground hover:bg-muted",
                  )}
                >
                  Limpar prioridade ({SEVERITY_LABEL[severityFilter]})
                </button>
              )}
            </div>

            {isLoading ? (
              <p className={cn("text-sm py-4 text-center", mutedText)}>Analisando cadastros...</p>
            ) : visible.length === 0 ? (
              <p className={cn("text-sm py-4 text-center", mutedText)}>
                Nenhum aviso para os filtros selecionados.
              </p>
            ) : (
              <div className="space-y-2 max-h-[320px] overflow-y-auto pr-1">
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
          </div>
        )}
      </CardContent>
    </Card>
  );
}
