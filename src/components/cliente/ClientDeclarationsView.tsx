import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Button } from "@/components/ui/button";
import { FileText, Check, Clock, Calendar, AlertCircle, ExternalLink } from "lucide-react";
import { format, startOfMonth, endOfMonth } from "date-fns";
import { getDateLocale } from "@/lib/date-locale";
import { useClientThemeClasses } from "@/hooks/useClientThemeClasses";
import { useLanguage } from "@/contexts/LanguageContext";
import { useMediaViewer } from "@/components/ui/MediaViewer";
import { cn } from "@/lib/utils";

interface ClientDeclarationsViewProps {
  companyId: string;
}

interface Obligation {
  id: string;
  codigo: string;
  nome: string;
  descricao: string | null;
  periodicidade: string;
  vencimento_padrao: number | null;
  departamento: string;
}

interface CompetenceTask {
  id: string;
  titulo: string;
  descricao: string | null;
  status: string;
  prazo: string | null;
  concluido_em: string | null;
  departamento: string;
  obligation_id: string | null;
  obligation_catalog: Obligation | null;
  competence: {
    ano_mes: string;
  };
}

export function ClientDeclarationsView({ companyId }: ClientDeclarationsViewProps) {
  const { isDark, theme } = useClientThemeClasses();
  const { t, language } = useLanguage();
  const { openMedia } = useMediaViewer();
  const currentDate = new Date();
  const currentMonthStart = startOfMonth(currentDate);
  const currentMonthEnd = endOfMonth(currentDate);
  const currentMonth = format(currentDate, "yyyy-MM");

  const { data: competence, isLoading: isLoadingCompetence } = useQuery({
    queryKey: ["client-current-competence", currentMonth],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("competences")
        .select("id, ano_mes")
        .eq("ano_mes", currentMonth)
        .maybeSingle();
      if (error) throw error;
      return data;
    },
  });

  const { data: completedDeclarations, isLoading: isLoadingDeclarations } = useQuery({
    queryKey: ["client-declarations", companyId, competence?.id],
    queryFn: async () => {
      if (!competence?.id) return [];
      const { data, error } = await supabase
        .from("competence_tasks")
        .select(`
          id, titulo, descricao, status, prazo, concluido_em, departamento, obligation_id,
          obligation_catalog (id, codigo, nome, descricao, periodicidade, vencimento_padrao, departamento)
        `)
        .eq("company_id", companyId)
        .eq("competence_id", competence.id)
        .in("departamento", ["fiscal", "contabil"])
        .order("concluido_em", { ascending: false, nullsFirst: false });
      if (error) throw error;
      return data as unknown as CompetenceTask[];
    },
    enabled: !!competence?.id,
  });

  const { data: workflowExecutions } = useQuery({
    queryKey: ["client-workflow-obligations", companyId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("fiscal_workflow_executions")
        .select(`
          id, obligation_id, status, concluido_em, observacao, arquivo_url, arquivo_nome,
          competence:competences(ano_mes),
          obligation:obligation_catalog(id, codigo, nome, descricao, periodicidade, departamento)
        `)
        .eq("company_id", companyId)
        .not("obligation_id", "is", null)
        .eq("status", "concluido")
        .order("concluido_em", { ascending: false });
      if (error) throw error;
      return data || [];
    },
  });

  const { data: companyObligations } = useQuery({
    queryKey: ["client-company-obligations", companyId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("company_obligations")
        .select(`
          id, habilitada,
          obligation:obligation_catalog (id, codigo, nome, descricao, periodicidade, vencimento_padrao, departamento)
        `)
        .eq("company_id", companyId)
        .eq("habilitada", true);
      if (error) throw error;
      return data || [];
    },
  });

  const isLoading = isLoadingCompetence || isLoadingDeclarations;

  const completedObligations = workflowExecutions?.map(exec => {
    const obligation = exec.obligation as unknown as Obligation | null;
    const competenceData = exec.competence as unknown as { ano_mes: string } | null;
    return {
      id: exec.id,
      titulo: obligation?.nome || "Obrigação",
      codigo: obligation?.codigo || "",
      descricao: obligation?.descricao || null,
      concluido_em: exec.concluido_em,
      departamento: obligation?.departamento || "fiscal",
      periodicidade: obligation?.periodicidade || null,
      arquivo_url: exec.arquivo_url,
      arquivo_nome: exec.arquivo_nome,
      competencia: competenceData?.ano_mes || "",
    };
  }) || [];

  const allDeclarations = [
    ...(completedDeclarations?.filter(d => d.status === "concluido").map(d => ({
      id: d.id,
      titulo: d.titulo || (d.obligation_catalog as any)?.nome || "Declaração",
      codigo: (d.obligation_catalog as any)?.codigo || "",
      descricao: d.descricao || (d.obligation_catalog as any)?.descricao,
      concluido_em: d.concluido_em,
      departamento: d.departamento,
      periodicidade: (d.obligation_catalog as any)?.periodicidade,
      arquivo_url: null as string | null,
      arquivo_nome: null as string | null,
      competencia: d.competence?.ano_mes || "",
    })) || []),
    ...completedObligations,
  ];

  const uniqueDeclarations = allDeclarations.reduce((acc, curr) => {
    if (!acc.find(d => d.id === curr.id)) acc.push(curr);
    return acc;
  }, [] as typeof allDeclarations);

  const currentMonthDeclarations = uniqueDeclarations.filter(d => d.competencia === currentMonth);
  const otherDeclarations = uniqueDeclarations.filter(d => d.competencia !== currentMonth);
  const pendingDeclarations2 = completedDeclarations?.filter(d => d.status !== "concluido") || [];

  const getDepartmentLabel = (dep: string) => {
    const labels: Record<string, string> = {
      fiscal: t.deptFiscal,
      contabil: t.deptContabil,
      dp: t.deptDP,
    };
    return labels[dep] || dep;
  };

  const getDepartmentColor = (dep: string) => {
    if (isDark) {
      const colors: Record<string, string> = {
        fiscal: "bg-blue-500/20 text-blue-400 border-blue-500/30",
        contabil: "bg-purple-500/20 text-purple-400 border-purple-500/30",
        dp: "bg-orange-500/20 text-orange-400 border-orange-500/30",
      };
      return colors[dep] || "";
    }
    const colors: Record<string, string> = {
      fiscal: "bg-blue-500/10 text-blue-700 border-blue-500/30",
      contabil: "bg-purple-500/10 text-purple-700 border-purple-500/30",
      dp: "bg-orange-500/10 text-orange-700 border-orange-500/30",
    };
    return colors[dep] || "";
  };

  const DeclarationItem = ({ dec, showCompetencia = false }: { dec: typeof uniqueDeclarations[0]; showCompetencia?: boolean }) => (
    <div
      className={cn(
        "flex flex-col sm:flex-row sm:items-center justify-between p-4 rounded-lg gap-3",
        isDark ? "bg-green-500/10 border border-green-500/20" : "bg-green-500/5 border border-green-500/20"
      )}
    >
      <div className="flex items-center gap-3">
        <div className={cn("p-2 rounded-full", isDark ? "bg-green-500/20" : "bg-green-600")}>
          <Check className={cn("h-4 w-4", isDark ? "text-green-400" : "text-white")} />
        </div>
        <div>
          <div className="flex items-center gap-2 flex-wrap">
            <span className={cn("font-medium", theme.textPrimary)}>{dec.titulo}</span>
            {dec.codigo && (
              <Badge variant="outline" className={cn("text-xs", isDark ? "border-white/20 text-gray-300" : "")}>
                {dec.codigo}
              </Badge>
            )}
            {showCompetencia && dec.competencia && (
              <Badge variant="secondary" className={cn("text-xs", isDark ? "bg-[#21262d] text-gray-300 border-white/10" : "")}>
                {format(new Date(dec.competencia + "-01"), "MMM/yyyy", { locale: getDateLocale(language) })}
              </Badge>
            )}
          </div>
          {dec.descricao && <p className={cn("text-sm", theme.textSecondary)}>{dec.descricao}</p>}
        </div>
      </div>
      <div className="flex items-center gap-2 text-sm flex-wrap">
        <Badge className={getDepartmentColor(dec.departamento)}>
          {getDepartmentLabel(dec.departamento)}
        </Badge>
        {dec.concluido_em && (
          <span className={theme.textSecondary}>
            {format(new Date(dec.concluido_em), "dd/MM/yyyy", { locale: getDateLocale(language) })}
          </span>
        )}
        {dec.arquivo_url && (
          <Button
            size="sm"
            variant="outline"
            className={cn("gap-1.5", isDark ? "border-white/20 text-gray-300 hover:bg-white/10" : "")}
            onClick={() => openMedia(dec.arquivo_url!, dec.titulo)}
          >
            <ExternalLink className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">{t.access}</span>
          </Button>
        )}
      </div>
    </div>
  );

  if (isLoading) {
    return (
      <div className="space-y-4">
        {[1, 2, 3].map((i) => (
          <Skeleton key={i} className={cn("h-24 w-full", isDark ? "bg-[#21262d]" : "")} />
        ))}
      </div>
    );
  }

  const currentMonthLabel = format(currentDate, "MMMM 'de' yyyy", { locale: getDateLocale(language) });

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <Card className={theme.cardClass}>
          <CardContent className="pt-6">
            <div className="flex items-center gap-3">
              <div className={cn("p-3 rounded-full", isDark ? "bg-green-500/20" : "bg-green-500/10")}>
                <Check className={cn("h-5 w-5", isDark ? "text-green-400" : "text-green-600")} />
              </div>
              <div>
                <p className={cn("text-sm", theme.textSecondary)}>{t.sent}</p>
                <p className={cn("text-2xl font-bold", theme.textPrimary)}>{uniqueDeclarations.length}</p>
              </div>
            </div>
          </CardContent>
        </Card>

        <Card className={theme.cardClass}>
          <CardContent className="pt-6">
            <div className="flex items-center gap-3">
              <div className={cn("p-3 rounded-full", isDark ? "bg-amber-500/20" : "bg-amber-500/10")}>
                <Clock className={cn("h-5 w-5", isDark ? "text-amber-400" : "text-amber-600")} />
              </div>
              <div>
                <p className={cn("text-sm", theme.textSecondary)}>{t.pendingDeclarations}</p>
                <p className={cn("text-2xl font-bold", theme.textPrimary)}>{pendingDeclarations2.length}</p>
              </div>
            </div>
          </CardContent>
        </Card>

        <Card className={theme.cardClass}>
          <CardContent className="pt-6">
            <div className="flex items-center gap-3">
              <div className={cn("p-3 rounded-full", isDark ? "bg-[#9b8a54]/20" : "bg-blue-500/10")}>
                <Calendar className={cn("h-5 w-5", isDark ? "text-[#9b8a54]" : "text-blue-600")} />
              </div>
              <div>
                <p className={cn("text-sm", theme.textSecondary)}>{t.currentCompetence}</p>
                <p className={cn("text-lg font-semibold capitalize", theme.textPrimary)}>{currentMonthLabel}</p>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>

      {currentMonthDeclarations.length > 0 && (
        <div className="space-y-3">
          <h3 className={cn("text-sm font-semibold uppercase tracking-wider", theme.textSecondary)}>
            {t.sent} {currentMonthLabel}
          </h3>
          <div className="grid gap-3">
            {currentMonthDeclarations.map(dec => (
              <DeclarationItem key={dec.id} dec={dec} />
            ))}
          </div>
        </div>
      )}

      {pendingDeclarations2.length > 0 && (
        <div className="space-y-3">
          <h3 className={cn("text-sm font-semibold uppercase tracking-wider text-amber-600 dark:text-amber-400")}>
            {t.pendingDeclarations}
          </h3>
          <div className="grid gap-3">
            {pendingDeclarations2.map(task => (
              <div
                key={task.id}
                className={cn(
                  "flex flex-col sm:flex-row sm:items-center justify-between p-4 rounded-lg gap-3",
                  isDark ? "bg-amber-500/10 border border-amber-500/20" : "bg-amber-500/5 border border-amber-500/20"
                )}
              >
                <div className="flex items-center gap-3">
                  <div className={cn("p-2 rounded-full", isDark ? "bg-amber-500/20" : "bg-amber-100")}>
                    <Clock className={cn("h-4 w-4", isDark ? "text-amber-400" : "text-amber-600")} />
                  </div>
                  <div>
                    <span className={cn("font-medium", theme.textPrimary)}>{task.titulo}</span>
                    {task.prazo && (
                      <p className="text-xs text-amber-600 dark:text-amber-400 font-medium">
                        Prazo: {format(new Date(task.prazo), "dd/MM/yyyy")}
                      </p>
                    )}
                  </div>
                </div>
                <Badge className={getDepartmentColor(task.departamento)}>
                  {getDepartmentLabel(task.departamento)}
                </Badge>
              </div>
            ))}
          </div>
        </div>
      )}

      {otherDeclarations.length > 0 && (
        <div className="space-y-3 pt-4 border-t border-border">
          <h3 className={cn("text-sm font-semibold uppercase tracking-wider", theme.textSecondary)}>
            Histórico Anterior
          </h3>
          <div className="grid gap-3">
            {otherDeclarations.map(dec => (
              <DeclarationItem key={dec.id} dec={dec} showCompetencia />
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
