import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useClient } from "@/contexts/ClientContext";
import { useClientThemeClasses } from "@/hooks/useClientThemeClasses";
import { useLanguage } from "@/contexts/LanguageContext";
import { Card, CardContent } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import {
  Target,
  CheckCircle2,
  Clock,
  AlertTriangle,
  TrendingUp,
  Users,
  Loader2,
  BarChart3,
} from "lucide-react";

interface EmployeeDemandStats {
  memberId: string;
  memberName: string;
  total: number;
  concluido: number;
  em_andamento: number;
  pendente: number;
  atrasado: number;
  completionRate: number;
}

const EmployeeGoalsTab = () => {
  const { selectedCompany } = useClient();
  const { isDark, theme } = useClientThemeClasses();
  const { t } = useLanguage();

  const { data: stats = [], isLoading } = useQuery({
    queryKey: ["employee-goals", selectedCompany?.id],
    queryFn: async () => {
      // Get all members of this company
      const { data: members, error: membersErr } = await supabase
        .from("company_members")
        .select("id, nome, user_id")
        .eq("company_id", selectedCompany!.id)
        .eq("status", "ativo");
      if (membersErr) throw membersErr;

      // Get all demands for this company
      const { data: demands, error: demandsErr } = await supabase
        .from("company_demands")
        .select("id, status, prazo, responsavel_id")
        .eq("company_id", selectedCompany!.id);
      if (demandsErr) throw demandsErr;

      const now = new Date();

      const result: EmployeeDemandStats[] = (members || []).map((m) => {
        const memberDemands = (demands || []).filter(
          (d) => d.responsavel_id === m.id
        );
        const total = memberDemands.length;
        const concluido = memberDemands.filter((d) => d.status === "concluido").length;
        const em_andamento = memberDemands.filter((d) => d.status === "em_andamento").length;
        const pendente = memberDemands.filter((d) => d.status === "pendente").length;
        const atrasado = memberDemands.filter(
          (d) =>
            d.status !== "concluido" &&
            d.prazo &&
            new Date(d.prazo) < now
        ).length;

        return {
          memberId: m.id,
          memberName: m.nome || "Sem nome",
          total,
          concluido,
          em_andamento,
          pendente,
          atrasado,
          completionRate: total > 0 ? Math.round((concluido / total) * 100) : 0,
        };
      });

      return result.filter((e) => e.total > 0).sort((a, b) => b.total - a.total);
    },
    enabled: !!selectedCompany?.id,
  });

  // Global KPIs
  const globalTotal = stats.reduce((s, e) => s + e.total, 0);
  const globalDone = stats.reduce((s, e) => s + e.concluido, 0);
  const globalOverdue = stats.reduce((s, e) => s + e.atrasado, 0);
  const globalRate = globalTotal > 0 ? Math.round((globalDone / globalTotal) * 100) : 0;

  if (isLoading) {
    return (
      <div className="flex items-center justify-center py-16">
        <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
      </div>
    );
  }

  const getCompletionColor = (rate: number) => {
    if (rate >= 80) return "text-emerald-500";
    if (rate >= 50) return "text-amber-500";
    return "text-red-400";
  };

  const getProgressColor = (rate: number) => {
    if (rate >= 80) return "bg-emerald-500";
    if (rate >= 50) return "bg-amber-500";
    return "bg-red-400";
  };

  return (
    <div className="space-y-6">
      {/* Global KPI Cards */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <Card className={cn(isDark && "bg-white/[0.04] border-white/10")}>
          <CardContent className="p-4 flex flex-col items-center gap-1">
            <BarChart3 className="h-5 w-5 text-primary" />
            <span className={cn("text-2xl font-bold", isDark ? "text-white" : "text-foreground")}>
              {globalTotal}
            </span>
            <span className={cn("text-xs", theme.textSecondary)}>{t.metasTotalDemands}</span>
          </CardContent>
        </Card>
        <Card className={cn(isDark && "bg-white/[0.04] border-white/10")}>
          <CardContent className="p-4 flex flex-col items-center gap-1">
            <CheckCircle2 className="h-5 w-5 text-emerald-500" />
            <span className={cn("text-2xl font-bold text-emerald-500")}>{globalDone}</span>
            <span className={cn("text-xs", theme.textSecondary)}>{t.metasCompleted}</span>
          </CardContent>
        </Card>
        <Card className={cn(isDark && "bg-white/[0.04] border-white/10")}>
          <CardContent className="p-4 flex flex-col items-center gap-1">
            <AlertTriangle className="h-5 w-5 text-red-400" />
            <span className="text-2xl font-bold text-red-400">{globalOverdue}</span>
            <span className={cn("text-xs", theme.textSecondary)}>{t.metasOverdue}</span>
          </CardContent>
        </Card>
        <Card className={cn(isDark && "bg-white/[0.04] border-white/10")}>
          <CardContent className="p-4 flex flex-col items-center gap-1">
            <TrendingUp className={cn("h-5 w-5", getCompletionColor(globalRate))} />
            <span className={cn("text-2xl font-bold", getCompletionColor(globalRate))}>
              {globalRate}%
            </span>
            <span className={cn("text-xs", theme.textSecondary)}>{t.metasCompletionRate}</span>
          </CardContent>
        </Card>
      </div>

      {/* Per-employee cards */}
      {stats.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-16 text-muted-foreground">
          <Users className="h-10 w-10 mb-3 opacity-40" />
          <p className="text-sm">{t.metasNoMembers}</p>
        </div>
      ) : (
        <div className="grid gap-3">
          {stats.map((emp) => (
            <Card
              key={emp.memberId}
              className={cn(
                "transition-all",
                isDark
                  ? "bg-white/[0.04] border-white/10"
                  : "border-border"
              )}
            >
              <CardContent className="p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <div
                      className={cn(
                        "h-10 w-10 rounded-full flex items-center justify-center text-xs font-bold shrink-0",
                        isDark
                          ? "bg-primary/20 text-primary"
                          : "bg-primary/10 text-primary"
                      )}
                    >
                      {emp.memberName
                        .split(" ")
                        .slice(0, 2)
                        .map((n) => n.charAt(0))
                        .join("")
                        .toUpperCase()}
                    </div>
                    <div>
                      <h3 className={cn("font-semibold text-sm", isDark ? "text-white" : "text-foreground")}>
                        {emp.memberName}
                      </h3>
                      <p className={cn("text-xs", theme.textSecondary)}>
                        {emp.total} {emp.total === 1 ? t.metasDemandSingular : t.metasDemandPlural}
                      </p>
                    </div>
                  </div>
                  <span className={cn("text-xl font-bold", getCompletionColor(emp.completionRate))}>
                    {emp.completionRate}%
                  </span>
                </div>

                {/* Progress bar */}
                <div className="relative h-2 w-full overflow-hidden rounded-full bg-secondary">
                  <div
                    className={cn("h-full transition-all rounded-full", getProgressColor(emp.completionRate))}
                    style={{ width: `${emp.completionRate}%` }}
                  />
                </div>

                {/* Status badges */}
                <div className="flex flex-wrap gap-2">
                  {emp.concluido > 0 && (
                    <Badge variant="outline" className="text-[11px] border-emerald-500/30 text-emerald-500 bg-emerald-500/10 gap-1">
                      <CheckCircle2 className="h-3 w-3" />
                      {emp.concluido} {t.metasDone}
                    </Badge>
                  )}
                  {emp.em_andamento > 0 && (
                    <Badge variant="outline" className="text-[11px] border-blue-500/30 text-blue-500 bg-blue-500/10 gap-1">
                      <Clock className="h-3 w-3" />
                      {emp.em_andamento} {t.metasInProgress}
                    </Badge>
                  )}
                  {emp.pendente > 0 && (
                    <Badge variant="outline" className="text-[11px] border-amber-500/30 text-amber-500 bg-amber-500/10 gap-1">
                      <Target className="h-3 w-3" />
                      {emp.pendente} {t.metasPending}
                    </Badge>
                  )}
                  {emp.atrasado > 0 && (
                    <Badge variant="outline" className="text-[11px] border-red-500/30 text-red-400 bg-red-500/10 gap-1">
                      <AlertTriangle className="h-3 w-3" />
                      {emp.atrasado} {t.metasOverdueBadge}
                    </Badge>
                  )}
                  {emp.total === 0 && (
                    <span className={cn("text-xs italic", theme.textSecondary)}>{t.metasNoDemands}</span>
                  )}
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
};

export default EmployeeGoalsTab;
