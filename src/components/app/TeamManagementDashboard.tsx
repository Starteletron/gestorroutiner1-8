import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { useTenant } from "@/contexts/TenantContext";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Progress } from "@/components/ui/progress";
import { Badge } from "@/components/ui/badge";
import { 
  RefreshCw, 
  TrendingUp, 
  CheckCircle2, 
  Clock, 
  Trophy, 
  Star,
  Target,
  Timer
} from "lucide-react";
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
} from "recharts";

const TEAM_COLORS = [
  { bg: "bg-gradient-to-br from-rose-400 to-rose-500", text: "text-white" },
  { bg: "bg-gradient-to-br from-amber-400 to-orange-500", text: "text-white" },
  { bg: "bg-gradient-to-br from-sky-400 to-blue-500", text: "text-white" },
  { bg: "bg-gradient-to-br from-emerald-400 to-teal-500", text: "text-white" },
  { bg: "bg-gradient-to-br from-violet-400 to-purple-500", text: "text-white" },
  { bg: "bg-gradient-to-br from-pink-400 to-rose-500", text: "text-white" },
];

const PIE_COLORS = ["#10b981", "#f59e0b", "#ef4444"];

interface PerformanceMetric {
  user_id: string;
  full_name: string | null;
  avatar_url: string | null;
  tenant_id: string | null;
  total_completed: number;
  on_time_count: number;
  on_time_percentage: number | null;
  avg_hours_to_complete: number | null;
  completed_this_month: number;
  on_time_this_month: number;
}

export function TeamManagementDashboard() {
  const { isSuperAdmin } = useAuth();
  const { tenant } = useTenant();

  // Fetch performance metrics from the view
  const { data: performanceMetrics = [], isLoading: loadingMetrics } = useQuery({
    queryKey: ["team-performance-metrics", tenant?.id, isSuperAdmin],
    queryFn: async () => {
      const { data, error } = await supabase
        .rpc("get_team_performance_metrics" as never) as { data: PerformanceMetric[] | null; error: any };
      
      if (error) {
        // Fallback: query directly if function doesn't exist
        let query = supabase
          .from("profiles")
          .select("id, full_name, avatar_url, tenant_id")
          .eq("user_type", "internal");
        
        // Filter by tenant for non-super-admins
        if (isSuperAdmin) {
          query = query.is("tenant_id", null);
        } else if (tenant?.id) {
          query = query.eq("tenant_id", tenant.id);
        }
        
        const { data: viewData, error: viewError } = await query;
        
        if (viewError) throw viewError;
        
        // Return basic metrics without completion data
        return (viewData || []).map(p => ({
          user_id: p.id,
          full_name: p.full_name,
          avatar_url: p.avatar_url,
          tenant_id: p.tenant_id,
          total_completed: 0,
          on_time_count: 0,
          on_time_percentage: null,
          avg_hours_to_complete: null,
          completed_this_month: 0,
          on_time_this_month: 0,
        })) as PerformanceMetric[];
      }
      
      // Filter results by tenant for non-super-admins
      let filteredData = data || [];
      if (!isSuperAdmin && tenant?.id) {
        filteredData = filteredData.filter(m => m.tenant_id === tenant.id);
      } else if (isSuperAdmin) {
        filteredData = filteredData.filter(m => m.tenant_id === null);
      }
      
      return filteredData as PerformanceMetric[];
    },
  });

  // Fetch internal team members for display
  const { data: teamMembers = [] } = useQuery({
    queryKey: ["team-members-dashboard", tenant?.id, isSuperAdmin],
    queryFn: async () => {
      let query = supabase
        .from("profiles")
        .select("id, full_name, email, avatar_url, user_type")
        .eq("user_type", "internal");
      
      // Filter by tenant for non-super-admins
      if (isSuperAdmin) {
        query = query.is("tenant_id", null);
      } else if (tenant?.id) {
        query = query.eq("tenant_id", tenant.id);
      }
      
      const { data, error } = await query.limit(6);
      if (error) throw error;
      return data;
    },
  });

  // Fetch task statistics
  const { data: taskStats } = useQuery({
    queryKey: ["task-statistics"],
    queryFn: async () => {
      const [calendarRes, competenceRes] = await Promise.all([
        supabase
          .from("calendar_events")
          .select("status", { count: "exact" })
          .in("status", ["pendente", "concluido", "agendado"]),
        supabase
          .from("competence_tasks")
          .select("status", { count: "exact" })
          .in("status", ["pendente", "concluido", "aguardando"])
      ]);

      // Count by status from both tables
      const allTasks = [
        ...(calendarRes.data || []),
        ...(competenceRes.data || [])
      ];

      const completed = allTasks.filter(t => t.status === "concluido").length;
      const pending = allTasks.filter(t => ["pendente", "aguardando"].includes(t.status)).length;
      const scheduled = allTasks.filter(t => ["agendado"].includes(t.status)).length;
      const total = allTasks.length || 1;

      return {
        total,
        completed,
        pending,
        scheduled,
        completedPercent: Math.round((completed / total) * 100),
        pendingPercent: Math.round((pending / total) * 100),
        scheduledPercent: Math.round((scheduled / total) * 100),
      };
    },
  });

  // Calculate employee of the month
  const employeeOfTheMonth = useMemo(() => {
    if (performanceMetrics.length === 0) return null;
    
    // Sort by tasks completed this month, then by avg time (faster is better)
    const sorted = [...performanceMetrics]
      .filter(m => m.completed_this_month > 0)
      .sort((a, b) => {
        if (b.completed_this_month !== a.completed_this_month) {
          return b.completed_this_month - a.completed_this_month;
        }
        // If same count, prefer faster avg time
        const avgA = a.avg_hours_to_complete || Infinity;
        const avgB = b.avg_hours_to_complete || Infinity;
        return avgA - avgB;
      });
    
    return sorted[0] || null;
  }, [performanceMetrics]);

  // Team totals
  const teamTotals = useMemo(() => {
    const totalCompleted = performanceMetrics.reduce((sum, m) => sum + m.completed_this_month, 0);
    const totalOnTime = performanceMetrics.reduce((sum, m) => sum + m.on_time_this_month, 0);
    const avgOnTimeRate = performanceMetrics.length > 0
      ? performanceMetrics.reduce((sum, m) => sum + (m.on_time_percentage || 0), 0) / performanceMetrics.length
      : 0;
    
    return { totalCompleted, totalOnTime, avgOnTimeRate: Math.round(avgOnTimeRate) };
  }, [performanceMetrics]);

  // Task progress pie data
  const taskProgressData = useMemo(() => {
    if (!taskStats) return [];
    return [
      { name: "Concluído", value: taskStats.completed, color: PIE_COLORS[0] },
      { name: "Pendente", value: taskStats.pending, color: PIE_COLORS[1] },
      { name: "Agendado", value: taskStats.scheduled, color: PIE_COLORS[2] },
    ].filter((d) => d.value > 0);
  }, [taskStats]);

  // Top performers bar chart data
  const topPerformersData = useMemo(() => {
    return performanceMetrics
      .filter(m => m.completed_this_month > 0)
      .slice(0, 5)
      .map(m => ({
        name: m.full_name?.split(" ")[0] || "Usuário",
        tarefas: m.completed_this_month,
        noPrazo: m.on_time_this_month,
      }));
  }, [performanceMetrics]);

  const getInitials = (name: string) => {
    return name
      .split(" ")
      .map((n) => n[0])
      .join("")
      .slice(0, 2)
      .toUpperCase();
  };

  const getMetricForMember = (memberId: string) => {
    return performanceMetrics.find(m => m.user_id === memberId);
  };

  return (
    <div className="space-y-6">
      {/* Employee of the Month Card */}
      {employeeOfTheMonth && (
        <Card className="bg-gradient-to-r from-amber-400 via-yellow-400 to-amber-500 border-0 shadow-xl overflow-hidden">
          <CardContent className="p-6">
            <div className="flex items-center gap-6">
              <div className="relative">
                <Avatar className="h-20 w-20 border-4 border-white/50 shadow-lg">
                  <AvatarImage src={employeeOfTheMonth.avatar_url || ""} />
                  <AvatarFallback className="bg-white/30 text-white text-xl font-bold">
                    {getInitials(employeeOfTheMonth.full_name || "U")}
                  </AvatarFallback>
                </Avatar>
                <div className="absolute -top-2 -right-2 bg-white rounded-full p-1.5 shadow-md">
                  <Trophy className="h-5 w-5 text-amber-500" />
                </div>
              </div>
              
              <div className="flex-1">
                <div className="flex items-center gap-2 mb-1">
                  <Star className="h-5 w-5 text-white" />
                  <span className="text-white/90 text-sm font-medium uppercase tracking-wide">
                    Funcionário do Mês
                  </span>
                </div>
                <h3 className="text-2xl font-bold text-white mb-2">
                  {employeeOfTheMonth.full_name || "Colaborador"}
                </h3>
                <div className="flex flex-wrap gap-3">
                  <Badge variant="secondary" className="bg-white/20 text-white border-0">
                    <CheckCircle2 className="h-3 w-3 mr-1" />
                    {employeeOfTheMonth.completed_this_month} tarefas
                  </Badge>
                  <Badge variant="secondary" className="bg-white/20 text-white border-0">
                    <Target className="h-3 w-3 mr-1" />
                    {employeeOfTheMonth.on_time_percentage?.toFixed(0) || 0}% no prazo
                  </Badge>
                  {employeeOfTheMonth.avg_hours_to_complete && (
                    <Badge variant="secondary" className="bg-white/20 text-white border-0">
                      <Timer className="h-3 w-3 mr-1" />
                      ~{employeeOfTheMonth.avg_hours_to_complete.toFixed(0)}h média
                    </Badge>
                  )}
                </div>
              </div>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Team KPIs Row */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <Card className="shadow-md">
          <CardContent className="p-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs text-muted-foreground uppercase tracking-wide">Tarefas do Mês</p>
                <p className="text-2xl font-bold text-foreground">{teamTotals.totalCompleted}</p>
              </div>
              <div className="h-10 w-10 rounded-full bg-emerald-100 flex items-center justify-center">
                <CheckCircle2 className="h-5 w-5 text-emerald-600" />
              </div>
            </div>
          </CardContent>
        </Card>
        
        <Card className="shadow-md">
          <CardContent className="p-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs text-muted-foreground uppercase tracking-wide">No Prazo</p>
                <p className="text-2xl font-bold text-foreground">{teamTotals.totalOnTime}</p>
              </div>
              <div className="h-10 w-10 rounded-full bg-blue-100 flex items-center justify-center">
                <Clock className="h-5 w-5 text-blue-600" />
              </div>
            </div>
          </CardContent>
        </Card>
        
        <Card className="shadow-md">
          <CardContent className="p-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs text-muted-foreground uppercase tracking-wide">Taxa de Prazo</p>
                <p className="text-2xl font-bold text-foreground">{teamTotals.avgOnTimeRate}%</p>
              </div>
              <div className="h-10 w-10 rounded-full bg-amber-100 flex items-center justify-center">
                <Target className="h-5 w-5 text-amber-600" />
              </div>
            </div>
          </CardContent>
        </Card>
        
        <Card className="shadow-md">
          <CardContent className="p-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs text-muted-foreground uppercase tracking-wide">Membros</p>
                <p className="text-2xl font-bold text-foreground">{teamMembers.length}</p>
              </div>
              <div className="h-10 w-10 rounded-full bg-violet-100 flex items-center justify-center">
                <TrendingUp className="h-5 w-5 text-violet-600" />
              </div>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Team Member Cards with Individual Metrics */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
        {teamMembers.slice(0, 6).map((member, index) => {
          const colorScheme = TEAM_COLORS[index % TEAM_COLORS.length];
          const metric = getMetricForMember(member.id);
          
          return (
            <Card
              key={member.id}
              className={`${colorScheme.bg} border-0 shadow-lg overflow-hidden`}
            >
              <CardContent className="p-4 flex flex-col items-center text-center">
                <Avatar className="h-14 w-14 border-2 border-white/30 shadow-md">
                  <AvatarImage src={member.avatar_url || ""} />
                  <AvatarFallback className="bg-white/20 text-white font-semibold">
                    {getInitials(member.full_name || "U")}
                  </AvatarFallback>
                </Avatar>
                <p className={`mt-2 text-sm font-semibold ${colorScheme.text} truncate w-full`}>
                  {member.full_name?.split(" ")[0] || "Membro"}
                </p>
                <p className="text-xs text-white/70 truncate w-full">
                  {member.full_name?.split(" ").slice(1).join(" ") || "Equipe"}
                </p>
                <div className="mt-2 bg-white/20 rounded-lg px-2 py-1 w-full">
                  <div className="flex items-center justify-center gap-1">
                    <CheckCircle2 className="h-3 w-3 text-white/80" />
                    <span className="text-xs font-bold text-white">
                      {metric?.completed_this_month || 0}
                    </span>
                  </div>
                  <span className="text-[10px] text-white/70">este mês</span>
                </div>
              </CardContent>
            </Card>
          );
        })}
      </div>

      {/* Charts Row */}
      <div className="grid lg:grid-cols-2 gap-4">
        {/* Top Performers Bar Chart */}
        <Card className="shadow-lg">
          <CardHeader className="pb-2">
            <div className="flex items-center justify-between">
              <CardTitle className="text-sm font-semibold uppercase tracking-wide">
                Top Performers do Mês
              </CardTitle>
              <RefreshCw className="h-4 w-4 text-muted-foreground" />
            </div>
            <div className="flex flex-wrap gap-3 mt-2">
              <div className="flex items-center gap-1.5 text-xs">
                <div className="w-2.5 h-2.5 rounded-sm bg-emerald-500" />
                <span className="text-muted-foreground">Concluídas</span>
              </div>
              <div className="flex items-center gap-1.5 text-xs">
                <div className="w-2.5 h-2.5 rounded-sm bg-blue-500" />
                <span className="text-muted-foreground">No Prazo</span>
              </div>
            </div>
          </CardHeader>
          <CardContent>
            <div className="h-[200px]">
              {topPerformersData.length > 0 ? (
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={topPerformersData}>
                    <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--muted))" opacity={0.3} vertical={false} />
                    <XAxis dataKey="name" tick={{ fontSize: 11 }} stroke="hsl(var(--muted-foreground))" />
                    <YAxis tick={{ fontSize: 11 }} stroke="hsl(var(--muted-foreground))" />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: "hsl(var(--popover))",
                        border: "1px solid hsl(var(--border))",
                        borderRadius: "8px",
                      }}
                    />
                    <Bar dataKey="tarefas" fill="#10b981" radius={[4, 4, 0, 0]} name="Concluídas" />
                    <Bar dataKey="noPrazo" fill="#3b82f6" radius={[4, 4, 0, 0]} name="No Prazo" />
                  </BarChart>
                </ResponsiveContainer>
              ) : (
                <div className="flex items-center justify-center h-full text-muted-foreground">
                  <p className="text-sm">Nenhuma tarefa concluída este mês</p>
                </div>
              )}
            </div>
          </CardContent>
        </Card>

        {/* Task Progress Donut Chart */}
        <Card className="shadow-lg">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-semibold uppercase tracking-wide">
              Progresso de Tarefas
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="h-[200px] flex items-center justify-center relative">
              {taskProgressData.length > 0 ? (
                <>
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={taskProgressData}
                        cx="50%"
                        cy="50%"
                        innerRadius={55}
                        outerRadius={85}
                        paddingAngle={3}
                        dataKey="value"
                      >
                        {taskProgressData.map((entry, index) => (
                          <Cell key={`cell-${index}`} fill={entry.color} />
                        ))}
                      </Pie>
                      <Tooltip
                        formatter={(value: number) => [`${value} tarefas`, ""]}
                        contentStyle={{
                          backgroundColor: "hsl(var(--popover))",
                          border: "1px solid hsl(var(--border))",
                          borderRadius: "8px",
                        }}
                      />
                    </PieChart>
                  </ResponsiveContainer>
                  <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
                    <span className="text-2xl font-bold text-foreground">{taskStats?.total || 0}</span>
                    <span className="text-xs text-muted-foreground">Tarefas</span>
                  </div>
                </>
              ) : (
                <div className="text-muted-foreground text-sm">Sem dados</div>
              )}
            </div>
            {/* Legend */}
            <div className="flex justify-center gap-4 mt-2">
              {taskProgressData.map((item) => (
                <div key={item.name} className="flex items-center gap-1.5">
                  <div className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: item.color }} />
                  <span className="text-xs text-muted-foreground">{item.name}</span>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Individual Performance Table */}
      <Card className="shadow-lg">
        <CardHeader className="pb-2">
          <CardTitle className="text-sm font-semibold uppercase tracking-wide">
            Métricas por Colaborador
          </CardTitle>
        </CardHeader>
        <CardContent>
          {performanceMetrics.length > 0 ? (
            <div className="space-y-3">
              {performanceMetrics.slice(0, 6).map((metric, index) => {
                const onTimeRate = metric.on_time_percentage || 0;
                const colors = ["bg-blue-500", "bg-amber-500", "bg-emerald-500", "bg-purple-500", "bg-rose-500", "bg-cyan-500"];
                
                return (
                  <div key={metric.user_id} className="flex items-center gap-4">
                    <div className="flex items-center gap-3 w-40 flex-shrink-0">
                      <Avatar className="h-8 w-8">
                        <AvatarImage src={metric.avatar_url || ""} />
                        <AvatarFallback className={`${colors[index % colors.length]} text-white text-xs`}>
                          {getInitials(metric.full_name || "U")}
                        </AvatarFallback>
                      </Avatar>
                      <span className="text-sm font-medium truncate">
                        {metric.full_name?.split(" ")[0] || "Usuário"}
                      </span>
                    </div>
                    
                    <div className="flex-1 space-y-1">
                      <div className="flex items-center justify-between text-xs">
                        <span className="text-muted-foreground">Taxa no prazo</span>
                        <span className="font-semibold">{onTimeRate.toFixed(0)}%</span>
                      </div>
                      <Progress value={onTimeRate} className="h-2" />
                    </div>
                    
                    <div className="flex items-center gap-4 text-xs flex-shrink-0">
                      <div className="text-center">
                        <p className="font-bold text-foreground">{metric.completed_this_month}</p>
                        <p className="text-muted-foreground">mês</p>
                      </div>
                      <div className="text-center">
                        <p className="font-bold text-foreground">{metric.total_completed}</p>
                        <p className="text-muted-foreground">total</p>
                      </div>
                      {metric.avg_hours_to_complete && (
                        <div className="text-center">
                          <p className="font-bold text-foreground">{metric.avg_hours_to_complete.toFixed(0)}h</p>
                          <p className="text-muted-foreground">média</p>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="flex flex-col items-center justify-center py-8 text-muted-foreground">
              <TrendingUp className="h-8 w-8 mb-2 opacity-50" />
              <p className="text-sm">Nenhum dado de desempenho ainda</p>
              <p className="text-xs mt-1">As métricas aparecerão quando tarefas forem concluídas</p>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
