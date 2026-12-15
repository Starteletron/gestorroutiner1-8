import { usePersistentFilter } from "@/hooks/usePersistentFilter";
import { useState, useMemo } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useClient } from "@/contexts/ClientContext";
import { useAuth } from "@/contexts/AuthContext";
import { useClientThemeClasses } from "@/hooks/useClientThemeClasses";
import { useLanguage } from "@/contexts/LanguageContext";
import { cn } from "@/lib/utils";
import { toast } from "sonner";
import {
  Plus,
  ClipboardList,
  Clock,
  PlayCircle,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  LayoutGrid,
  List,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { Progress } from "@/components/ui/progress";
import DemandFormDialog from "@/components/cliente/demandas/DemandFormDialog";
import DemandCard from "@/components/cliente/demandas/DemandCard";
import DemandDetailSheet from "@/components/cliente/demandas/DemandDetailSheet";
import DemandListClickup from "@/components/cliente/demandas/DemandListClickup";
import { ReorderableTabsList } from "@/components/ui/reorderable-tabs-list";

export default function ClienteDemandas() {
  const { selectedCompany } = useClient();
  const { user, roles } = useAuth();
  const { isDark, theme } = useClientThemeClasses();
  const { t } = useLanguage();
  const queryClient = useQueryClient();

  const [formOpen, setFormOpen] = useState(false);
  const [selectedDemand, setSelectedDemand] = useState<any>(null);
  const [detailOpen, setDetailOpen] = useState(false);
  const [editingDemand, setEditingDemand] = useState<any>(null);
  const [statusFilter, setStatusFilter] = usePersistentFilter("ClienteDemandas:statusFilter", "all");
  const [viewMode, setViewMode] = useState<"list" | "kanban">("list");

  const isAdmin = roles.includes("cliente_admin") || roles.includes("socio_admin") || roles.includes("super_admin");

  const { data: members = [] } = useQuery({
    queryKey: ["demand-members", selectedCompany?.id],
    queryFn: async () => {
      if (!selectedCompany?.id) return [];
      const { data, error } = await supabase
        .from("company_members")
        .select("id, nome, funcao")
        .eq("company_id", selectedCompany.id)
        .eq("status", "ativo");
      if (error) throw error;
      return data || [];
    },
    enabled: !!selectedCompany?.id,
  });

  const { data: demands = [], isLoading } = useQuery({
    queryKey: ["company-demands", selectedCompany?.id],
    queryFn: async () => {
      if (!selectedCompany?.id) return [];
      const { data, error } = await supabase
        .from("company_demands")
        .select("*, company_members!company_demands_responsavel_id_fkey(id, nome, funcao)")
        .eq("company_id", selectedCompany.id)
        .order("created_at", { ascending: false });
      if (error) throw error;
      return data || [];
    },
    enabled: !!selectedCompany?.id,
  });

  const updateStatus = useMutation({
    mutationFn: async ({ id, status }: { id: string; status: string }) => {
      const updateData: any = { status };
      if (status === "concluido") updateData.concluido_em = new Date().toISOString();
      else updateData.concluido_em = null;
      const { error } = await supabase.from("company_demands").update(updateData).eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["company-demands"] });
      toast.success(t.demandStatusUpdated);
    },
  });

  const deleteDemand = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("company_demands").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["company-demands"] });
      toast.success(t.demandDeleted);
    },
  });

  const counts = useMemo(() => ({
    all: demands.length,
    pendente: demands.filter((d: any) => d.status === "pendente").length,
    em_andamento: demands.filter((d: any) => d.status === "em_andamento").length,
    concluido: demands.filter((d: any) => d.status === "concluido").length,
    cancelado: demands.filter((d: any) => d.status === "cancelado").length,
    overdue: demands.filter((d: any) => d.prazo && new Date(d.prazo) < new Date() && d.status !== "concluido" && d.status !== "cancelado").length,
    highPriority: demands.filter((d: any) => d.prioridade === "alta" && d.status !== "concluido" && d.status !== "cancelado").length,
  }), [demands]);

  const completionRate = counts.all > 0 ? Math.round((counts.concluido / counts.all) * 100) : 0;

  const filteredDemands = statusFilter === "all"
    ? demands
    : demands.filter((d: any) => d.status === statusFilter);

  const kanbanColumns = [
    { key: "pendente", label: t.demandPending, icon: Clock, color: isDark ? "text-amber-400" : "text-amber-600", bgAccent: isDark ? "border-amber-500/30" : "border-amber-300" },
    { key: "em_andamento", label: t.demandInProgress, icon: PlayCircle, color: isDark ? "text-blue-400" : "text-blue-600", bgAccent: isDark ? "border-blue-500/30" : "border-blue-300" },
    { key: "concluido", label: t.demandCompleted, icon: CheckCircle2, color: isDark ? "text-green-400" : "text-green-600", bgAccent: isDark ? "border-green-500/30" : "border-green-300" },
  ];

  const kpiCards = [
    {
      icon: ClipboardList,
      label: t.all,
      value: counts.all,
      color: isDark ? "text-slate-300" : "text-slate-700",
      bg: isDark ? "bg-white/5" : "bg-slate-50",
    },
    {
      icon: Clock,
      label: t.demandPending,
      value: counts.pendente,
      color: isDark ? "text-amber-400" : "text-amber-600",
      bg: isDark ? "bg-amber-500/10" : "bg-amber-50",
    },
    {
      icon: PlayCircle,
      label: t.demandInProgress,
      value: counts.em_andamento,
      color: isDark ? "text-blue-400" : "text-blue-600",
      bg: isDark ? "bg-blue-500/10" : "bg-blue-50",
    },
    {
      icon: CheckCircle2,
      label: t.demandCompleted,
      value: counts.concluido,
      color: isDark ? "text-green-400" : "text-green-600",
      bg: isDark ? "bg-green-500/10" : "bg-green-50",
    },
  ];

  const [activeTab, setActiveTab] = useState<"dashboard" | "demandas">("demandas");

  return (
    <div className={cn("space-y-6 -m-4 sm:-m-6 p-4 sm:p-6 min-h-screen", isDark ? "bg-[#050505]" : "")}>
      {/* Header */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div className="flex items-center gap-3">
          <div className={cn("p-2.5", isDark ? "bg-white/5" : "bg-muted")}>
            <ClipboardList className={cn("h-6 w-6", isDark ? "text-slate-300" : "text-slate-700")} />
          </div>
          <div>
            <h1 className={cn("text-2xl font-bold tracking-tight", theme.textPrimary)}>{t.demands}</h1>
            <p className={cn("text-sm", theme.textSecondary)}>{t.demandsDescription}</p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          {activeTab === "demandas" && (
            <div className={cn("flex border p-0.5", isDark ? "border-white/10 bg-white/5" : "border-border bg-muted/30")}>
              <button
                onClick={() => setViewMode("kanban")}
                className={cn("p-2 transition-all", viewMode === "kanban" ? (isDark ? "bg-white/10 text-white" : "bg-white text-slate-900") : (isDark ? "text-slate-400" : "text-slate-500"))}
              >
                <LayoutGrid className="h-4 w-4" />
              </button>
              <button
                onClick={() => setViewMode("list")}
                className={cn("p-2 transition-all", viewMode === "list" ? (isDark ? "bg-white/10 text-white" : "bg-white text-slate-900") : (isDark ? "text-slate-400" : "text-slate-500"))}
              >
                <List className="h-4 w-4" />
              </button>
            </div>
          )}
          {isAdmin && (
            <Button
              onClick={() => { setEditingDemand(null); setFormOpen(true); }}
              className={cn("gap-2 rounded-none", isDark ? "bg-white/10 hover:bg-white/15 text-white border border-white/10" : "bg-foreground hover:bg-foreground/90 text-background")}
            >
              <Plus className="h-4 w-4" />
              {t.newDemand}
            </Button>
          )}
        </div>
      </div>

      {/* Tabs */}
      <Tabs value={activeTab} onValueChange={(v) => setActiveTab(v as any)}>
        <ReorderableTabsList groupKey="ClienteDemandas" className={cn("rounded-none border-b w-full justify-start h-auto p-0 bg-transparent gap-0", isDark ? "border-white/10" : "border-border")}>
          <TabsTrigger
            value="dashboard"
            className={cn(
              "rounded-none border-b-2 border-transparent px-4 py-2.5 data-[state=active]:shadow-none bg-transparent",
              isDark
                ? "text-slate-400 data-[state=active]:text-white data-[state=active]:border-white data-[state=active]:bg-transparent"
                : "text-slate-500 data-[state=active]:text-foreground data-[state=active]:border-foreground data-[state=active]:bg-transparent"
            )}
          >
            Dashboard
          </TabsTrigger>
          <TabsTrigger
            value="demandas"
            className={cn(
              "rounded-none border-b-2 border-transparent px-4 py-2.5 data-[state=active]:shadow-none bg-transparent",
              isDark
                ? "text-slate-400 data-[state=active]:text-white data-[state=active]:border-white data-[state=active]:bg-transparent"
                : "text-slate-500 data-[state=active]:text-foreground data-[state=active]:border-foreground data-[state=active]:bg-transparent"
            )}
          >
            Demandas ({counts.all})
          </TabsTrigger>
        </ReorderableTabsList>

        {/* DASHBOARD TAB */}
        <TabsContent value="dashboard" className="mt-6 space-y-6">
          {/* KPIs */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-px bg-border">
            {kpiCards.map((kpi) => (
              <div key={kpi.label} className={cn("p-4 flex items-center gap-3", isDark ? "bg-[#050505]" : "bg-background")}>
                <div className={cn("p-2", isDark ? "bg-white/5" : "bg-muted")}>
                  <kpi.icon className={cn("h-5 w-5", kpi.color)} />
                </div>
                <div>
                  <p className={cn("text-2xl font-bold", kpi.color)}>{kpi.value}</p>
                  <p className={cn("text-[11px]", theme.textSecondary)}>{kpi.label}</p>
                </div>
              </div>
            ))}
          </div>

          {/* Progress + Alerts */}
          <div className="flex flex-col sm:flex-row gap-4 items-stretch">
            <div className={cn("flex-1 p-4 border", isDark ? "bg-transparent border-white/10" : "bg-background border-border")}>
              <div className="flex items-center justify-between mb-2">
                <span className={cn("text-xs font-medium", theme.textSecondary)}>{t.demandCompleted}</span>
                <span className={cn("text-sm font-bold", isDark ? "text-green-400" : "text-green-600")}>{completionRate}%</span>
              </div>
              <Progress value={completionRate} className={cn("h-2.5", isDark ? "bg-white/10" : "")} />
              <p className={cn("text-[10px] mt-1.5", theme.textSecondary)}>
                {counts.concluido}/{counts.all}
              </p>
            </div>

            {counts.overdue > 0 && (
              <div className={cn("flex items-center gap-3 p-4 border", isDark ? "bg-red-500/5 border-red-500/20" : "bg-red-50 border-red-200")}>
                <AlertTriangle className={cn("h-5 w-5 shrink-0", isDark ? "text-red-400" : "text-red-600")} />
                <div>
                  <p className={cn("text-sm font-semibold", isDark ? "text-red-400" : "text-red-600")}>
                    {counts.overdue} {t.overdue}
                  </p>
                  <p className={cn("text-[11px]", theme.textSecondary)}>{t.demandPending}</p>
                </div>
              </div>
            )}

            {counts.highPriority > 0 && (
              <div className={cn("flex items-center gap-3 p-4 border", isDark ? "bg-amber-500/5 border-amber-500/20" : "bg-amber-50 border-amber-200")}>
                <AlertTriangle className={cn("h-5 w-5 shrink-0", isDark ? "text-amber-400" : "text-amber-600")} />
                <div>
                  <p className={cn("text-sm font-semibold", isDark ? "text-amber-400" : "text-amber-600")}>
                    {counts.highPriority} {t.priorityHigh}
                  </p>
                  <p className={cn("text-[11px]", theme.textSecondary)}>{t.demandPending}</p>
                </div>
              </div>
            )}
          </div>

          {/* Status breakdown */}
          <div className={cn("border", isDark ? "border-white/10" : "border-border")}>
            <div className={cn("px-4 py-2.5 border-b text-xs font-semibold uppercase tracking-wider", isDark ? "border-white/10 text-slate-400" : "border-border text-slate-600")}>
              Distribuição por status
            </div>
            <div className="divide-y divide-border/50">
              {kanbanColumns.map((col) => {
                const cnt = demands.filter((d: any) => d.status === col.key).length;
                const pct = counts.all > 0 ? Math.round((cnt / counts.all) * 100) : 0;
                return (
                  <div key={col.key} className="px-4 py-3 flex items-center gap-4">
                    <col.icon className={cn("h-4 w-4 shrink-0", col.color)} />
                    <span className={cn("text-sm font-medium w-32 shrink-0", theme.textPrimary)}>{col.label}</span>
                    <div className="flex-1 h-1.5 bg-border/50 overflow-hidden">
                      <div className={cn("h-full", col.color.replace("text-", "bg-"))} style={{ width: `${pct}%` }} />
                    </div>
                    <span className={cn("text-xs font-bold w-16 text-right", theme.textPrimary)}>{cnt} ({pct}%)</span>
                  </div>
                );
              })}
            </div>
          </div>
        </TabsContent>

        {/* DEMANDAS TAB */}
        <TabsContent value="demandas" className="mt-6 space-y-4">
          {isLoading ? (
            <div className={cn("text-center py-16", theme.textSecondary)}>
              <div className="animate-pulse">{t.loading}</div>
            </div>
          ) : demands.length === 0 ? (
            <div className={cn("text-center py-20 border-2 border-dashed", isDark ? "border-white/10" : "border-border")}>
              <ClipboardList className={cn("h-12 w-12 mx-auto mb-4", isDark ? "text-slate-600" : "text-slate-300")} />
              <p className={cn("font-semibold text-lg", theme.textPrimary)}>{t.noDemandsFound}</p>
              <p className={cn("text-sm mt-1 mb-4", theme.textSecondary)}>{t.demandsDescription}</p>
              {isAdmin && (
                <Button
                  onClick={() => { setEditingDemand(null); setFormOpen(true); }}
                  className={cn("rounded-none", isDark ? "bg-white/10 hover:bg-white/15 text-white" : "bg-foreground hover:bg-foreground/90 text-background")}
                >
                  <Plus className="h-4 w-4 mr-2" />
                  {t.newDemand}
                </Button>
              )}
            </div>
          ) : viewMode === "kanban" ? (
            /* Kanban View */
            <div className="grid grid-cols-1 md:grid-cols-3 gap-px bg-border">
              {kanbanColumns.map((col) => {
                const colDemands = demands.filter((d: any) => d.status === col.key);
                return (
                  <div key={col.key} className={cn("border-t-2 min-h-[200px]", col.bgAccent, isDark ? "bg-[#050505]" : "bg-background")}>
                    <div className="p-3 flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <col.icon className={cn("h-4 w-4", col.color)} />
                        <span className={cn("text-sm font-semibold", theme.textPrimary)}>{col.label}</span>
                      </div>
                      <span className={cn(
                        "text-xs font-bold px-2 py-0.5",
                        isDark ? "bg-white/10 text-slate-300" : "bg-slate-100 text-slate-600"
                      )}>
                        {colDemands.length}
                      </span>
                    </div>
                    <div className="p-2 space-y-2">
                      {colDemands.length === 0 ? (
                        <div className={cn("text-center py-8 text-xs", theme.textSecondary)}>
                          {t.noDemandsFound}
                        </div>
                      ) : (
                        colDemands.map((demand: any) => (
                          <DemandCard
                            key={demand.id}
                            demand={demand}
                            isAdmin={isAdmin}
                            compact
                            onView={() => { setSelectedDemand(demand); setDetailOpen(true); }}
                            onEdit={() => { setEditingDemand(demand); setFormOpen(true); }}
                            onStatusChange={(status) => updateStatus.mutate({ id: demand.id, status })}
                            onDelete={() => deleteDemand.mutate(demand.id)}
                          />
                        ))
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <DemandListClickup
              demands={filteredDemands}
              isAdmin={isAdmin}
              onView={(d) => { setSelectedDemand(d); setDetailOpen(true); }}
              onEdit={(d) => { setEditingDemand(d); setFormOpen(true); }}
              onStatusChange={(id, status) => updateStatus.mutate({ id, status })}
              onDelete={(id) => deleteDemand.mutate(id)}
              onNew={() => { setEditingDemand(null); setFormOpen(true); }}
            />
          )}
        </TabsContent>
      </Tabs>


      <DemandFormDialog
        open={formOpen}
        onOpenChange={setFormOpen}
        companyId={selectedCompany?.id || ""}
        members={members}
        demand={editingDemand}
      />

      {selectedDemand && (
        <DemandDetailSheet
          open={detailOpen}
          onOpenChange={setDetailOpen}
          demand={selectedDemand}
          isAdmin={isAdmin}
          members={members}
          onStatusChange={(status) => updateStatus.mutate({ id: selectedDemand.id, status })}
        />
      )}
    </div>
  );
}
