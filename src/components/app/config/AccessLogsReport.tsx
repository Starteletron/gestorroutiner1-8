import { usePersistentFilter } from "@/hooks/usePersistentFilter";
import { useState, useMemo } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { format, subDays, startOfDay, endOfDay } from "date-fns";
import { ptBR } from "date-fns/locale";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { 
  Loader2, Search, Users, Calendar, TrendingUp, RefreshCw, Trash2, 
  Monitor, Smartphone, Tablet, Activity, Clock, Building2, UserCheck,
  ArrowUpRight, ArrowDownRight, LayoutGrid, List
} from "lucide-react";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from "@/components/ui/alert-dialog";
import { toast } from "@/hooks/use-toast";
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  PieChart,
  Pie,
  Cell,
  Legend,
  AreaChart,
  Area,
} from "recharts";
import { UserAccessCard } from "./UserAccessCard";
import { OverviewKPICard } from "./OverviewKPICard";
import { OverviewChartCard } from "./OverviewChartCard";

interface AccessLog {
  id: string;
  user_id: string;
  email: string | null;
  user_name: string | null;
  company_id: string | null;
  company_name: string | null;
  user_agent: string | null;
  accessed_at: string;
}

// Vibrant color palette matching the reference design
const VIBRANT_COLORS = {
  pink: "#ec4899",
  cyan: "#22d3ee",
  purple: "#a855f7",
  blue: "#3b82f6",
  orange: "#f97316",
  green: "#22c55e",
};

const PIE_COLORS = [
  VIBRANT_COLORS.pink,
  VIBRANT_COLORS.cyan,
  VIBRANT_COLORS.purple,
  VIBRANT_COLORS.blue,
  VIBRANT_COLORS.orange,
];

export function AccessLogsReport({ companyId }: { companyId?: string }) {
  const [searchTerm, setSearchTerm] = usePersistentFilter("AccessLogsReport:searchTerm", "");
  const [dateRange, setDateRange] = useState("7");
  const [viewMode, setViewMode] = useState<"overview" | "users">("overview");
  const queryClient = useQueryClient();

  const clearLogsMutation = useMutation({
    mutationFn: async () => {
      const { error } = await supabase
        .from("user_access_logs")
        .delete()
        .gte("id", "00000000-0000-0000-0000-000000000000");
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["access-logs"] });
      toast({
        title: "Registros removidos",
        description: "Todos os registros de acesso foram removidos com sucesso.",
      });
    },
    onError: () => {
      toast({
        title: "Erro ao remover",
        description: "Não foi possível remover os registros.",
        variant: "destructive",
      });
    },
  });

  const startDate = startOfDay(subDays(new Date(), parseInt(dateRange)));
  const endDate = endOfDay(new Date());

  const { data: logs = [], isLoading, refetch } = useQuery({
    queryKey: ["access-logs", dateRange, companyId],
    queryFn: async () => {
      let query = supabase
        .from("user_access_logs")
        .select("*")
        .gte("accessed_at", startDate.toISOString())
        .lte("accessed_at", endDate.toISOString());

      if (companyId) {
        query = query.eq("company_id", companyId);
      }

      const { data, error } = await query
        .order("accessed_at", { ascending: false })
        .limit(1000);

      if (error) throw error;
      return data as AccessLog[];
    },
  });

  // Device detection helper
  const getDeviceType = (userAgent: string | null): "desktop" | "mobile" | "tablet" => {
    if (!userAgent) return "desktop";
    if (/tablet/i.test(userAgent)) return "tablet";
    if (/mobile/i.test(userAgent)) return "mobile";
    return "desktop";
  };

  // Computed statistics
  const stats = useMemo(() => {
    const uniqueUsers = new Set(logs.map((l) => l.user_id)).size;
    const uniqueCompanies = new Set(logs.filter((l) => l.company_id).map((l) => l.company_id)).size;
    const today = new Date().toDateString();
    const todayLogs = logs.filter((l) => new Date(l.accessed_at).toDateString() === today).length;
    const yesterday = new Date(Date.now() - 86400000).toDateString();
    const yesterdayLogs = logs.filter((l) => new Date(l.accessed_at).toDateString() === yesterday).length;
    
    const growthRate = yesterdayLogs > 0 
      ? ((todayLogs - yesterdayLogs) / yesterdayLogs) * 100 
      : todayLogs > 0 ? 100 : 0;

    // Device breakdown
    const deviceBreakdown = logs.reduce((acc, log) => {
      const device = getDeviceType(log.user_agent);
      acc[device] = (acc[device] || 0) + 1;
      return acc;
    }, {} as Record<string, number>);

    // Hourly distribution
    const hourlyDistribution = logs.reduce((acc, log) => {
      const hour = new Date(log.accessed_at).getHours();
      acc[hour] = (acc[hour] || 0) + 1;
      return acc;
    }, {} as Record<number, number>);

    // Daily distribution for the chart
    const dailyDistribution: Record<string, { date: string; acessos: number; usuarios: number }> = {};
    logs.forEach((log) => {
      const date = format(new Date(log.accessed_at), "dd/MM");
      if (!dailyDistribution[date]) {
        dailyDistribution[date] = { date, acessos: 0, usuarios: 0 };
      }
      dailyDistribution[date].acessos++;
    });
    // Count unique users per day
    const usersByDay: Record<string, Set<string>> = {};
    logs.forEach((log) => {
      const date = format(new Date(log.accessed_at), "dd/MM");
      if (!usersByDay[date]) usersByDay[date] = new Set();
      usersByDay[date].add(log.user_id);
    });
    Object.keys(dailyDistribution).forEach((date) => {
      dailyDistribution[date].usuarios = usersByDay[date]?.size || 0;
    });

    return {
      uniqueUsers,
      uniqueCompanies,
      todayLogs,
      yesterdayLogs,
      growthRate,
      totalLogs: logs.length,
      deviceBreakdown,
      hourlyDistribution,
      dailyDistribution: Object.values(dailyDistribution).reverse(),
    };
  }, [logs]);

  // User frequency data
  const userFrequency = useMemo(() => {
    const freq = logs.reduce((acc, log) => {
      const key = log.email || log.user_id;
      if (!acc[key]) {
        acc[key] = {
          email: log.email,
          user_name: log.user_name,
          company_name: log.company_name,
          count: 0,
          lastAccess: log.accessed_at,
        };
      }
      acc[key].count++;
      return acc;
    }, {} as Record<string, { email: string | null; user_name: string | null; company_name: string | null; count: number; lastAccess: string }>);

    return Object.values(freq).sort((a, b) => b.count - a.count);
  }, [logs]);

  // Device pie chart data
  const deviceChartData = useMemo(() => {
    const devices = [
      { name: "Desktop", value: stats.deviceBreakdown.desktop || 0 },
      { name: "Mobile", value: stats.deviceBreakdown.mobile || 0 },
      { name: "Tablet", value: stats.deviceBreakdown.tablet || 0 },
    ];
    return devices.filter((d) => d.value > 0);
  }, [stats.deviceBreakdown]);

  // Peak hours data
  const peakHoursData = useMemo(() => {
    return Array.from({ length: 24 }, (_, hour) => ({
      hora: `${hour}h`,
      acessos: stats.hourlyDistribution[hour] || 0,
    }));
  }, [stats.hourlyDistribution]);

  // User ranking bar chart data - top 10 users by access count
  const userRankingData = useMemo(() => {
    return userFrequency.slice(0, 10).map((user, idx) => ({
      name: user.user_name || user.email?.split("@")[0] || "Usuário",
      acessos: user.count,
      fill: PIE_COLORS[idx % PIE_COLORS.length],
    }));
  }, [userFrequency]);

  // User dashboard data - agrupa logs por usuário com todos os dados
  const userDashboardData = useMemo(() => {
    const grouped = logs.reduce((acc, log) => {
      const key = log.user_id;
      if (!acc[key]) {
        acc[key] = {
          user_id: log.user_id,
          email: log.email,
          user_name: log.user_name,
          company_name: log.company_name,
          count: 0,
          logs: [],
        };
      }
      acc[key].count++;
      acc[key].logs.push(log);
      return acc;
    }, {} as Record<string, { user_id: string; email: string | null; user_name: string | null; company_name: string | null; count: number; logs: typeof logs }>);

    return Object.values(grouped).sort((a, b) => b.count - a.count);
  }, [logs]);

  // Filter logs
  const filteredLogs = logs.filter((log) => {
    const search = searchTerm.toLowerCase();
    return (
      log.email?.toLowerCase().includes(search) ||
      log.user_name?.toLowerCase().includes(search) ||
      log.company_name?.toLowerCase().includes(search)
    );
  });

  const getDeviceIcon = (userAgent: string | null) => {
    const device = getDeviceType(userAgent);
    if (device === "mobile") return <Smartphone className="h-4 w-4" />;
    if (device === "tablet") return <Tablet className="h-4 w-4" />;
    return <Monitor className="h-4 w-4" />;
  };

  if (isLoading) {
    return (
      <div className="flex items-center justify-center py-12">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header with actions */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-semibold">Controle de Acessos</h2>
          <p className="text-sm text-muted-foreground">
            Monitoramento de acessos ao sistema
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Select value={dateRange} onValueChange={setDateRange}>
            <SelectTrigger className="w-[160px]">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="1">Hoje</SelectItem>
              <SelectItem value="7">Últimos 7 dias</SelectItem>
              <SelectItem value="30">Últimos 30 dias</SelectItem>
              <SelectItem value="90">Últimos 90 dias</SelectItem>
            </SelectContent>
          </Select>
          <Button variant="outline" size="icon" onClick={() => refetch()}>
            <RefreshCw className="h-4 w-4" />
          </Button>
          <AlertDialog>
            <AlertDialogTrigger asChild>
              <Button variant="destructive" size="icon" title="Esvaziar registros">
                <Trash2 className="h-4 w-4" />
              </Button>
            </AlertDialogTrigger>
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>Esvaziar registros de acesso?</AlertDialogTitle>
                <AlertDialogDescription>
                  Esta ação não pode ser desfeita. Todos os registros de acesso serão permanentemente removidos.
                </AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel>Cancelar</AlertDialogCancel>
                <AlertDialogAction
                  onClick={() => clearLogsMutation.mutate()}
                  disabled={clearLogsMutation.isPending}
                  className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
                >
                  {clearLogsMutation.isPending && <Loader2 className="h-4 w-4 animate-spin mr-2" />}
                  Esvaziar
                </AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        </div>
      </div>

      {/* View Mode Tabs */}
      <div className="flex items-center gap-2">
        <Button
          variant={viewMode === "overview" ? "secondary" : "ghost"}
          size="sm"
          onClick={() => setViewMode("overview")}
          className="gap-2"
        >
          <List className="h-4 w-4" />
          Visão Geral
        </Button>
        <Button
          variant={viewMode === "users" ? "secondary" : "ghost"}
          size="sm"
          onClick={() => setViewMode("users")}
          className="gap-2"
        >
          <LayoutGrid className="h-4 w-4" />
          Por Usuário
        </Button>
      </div>

      {viewMode === "users" ? (
        /* User Dashboard Grid */
        <div className="space-y-6">
          <div>
            <h3 className="text-lg font-semibold text-white mb-1">Dashboard por Usuário</h3>
            <p className="text-sm text-muted-foreground">
              Análise individual de acessos • {userDashboardData.length} usuários no período
            </p>
          </div>
          
          {userDashboardData.length === 0 ? (
            <Card className="bg-gradient-to-br from-[#1a1f2e] to-[#161b22] border-white/5">
              <CardContent className="py-12 text-center text-muted-foreground">
                Nenhum acesso registrado no período selecionado
              </CardContent>
            </Card>
          ) : (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
              {userDashboardData.map((user, idx) => (
                <UserAccessCard
                  key={user.user_id}
                  user={user}
                  rank={idx + 1}
                  totalUsers={userDashboardData.length}
                  maxAccesses={userDashboardData[0]?.count || 1}
                />
              ))}
            </div>
          )}
        </div>
      ) : (
        <>
          {/* KPI Cards - Modern Style */}
          <div className="grid gap-4 grid-cols-2 lg:grid-cols-4">
            <OverviewKPICard
              title="Total de Acessos"
              value={stats.totalLogs}
              trend={stats.growthRate}
              trendLabel="vs ontem"
              icon={<Activity className="h-5 w-5" />}
              colorScheme="pink"
            />
            <OverviewKPICard
              title="Usuários Únicos"
              value={stats.uniqueUsers}
              subtitle="no período"
              icon={<Users className="h-5 w-5" />}
              colorScheme="cyan"
            />
            <OverviewKPICard
              title="Acessos Hoje"
              value={stats.todayLogs}
              subtitle={`${stats.yesterdayLogs} ontem`}
              icon={<Calendar className="h-5 w-5" />}
              colorScheme="purple"
            />
            <OverviewKPICard
              title="Empresas Ativas"
              value={stats.uniqueCompanies}
              subtitle="com acessos"
              icon={<Building2 className="h-5 w-5" />}
              colorScheme="blue"
            />
          </div>

      {/* User Ranking Horizontal Bar Chart */}
      <OverviewChartCard
        title="Ranking de Acessos por Usuário"
        subtitle="Top 10 usuários mais ativos (ordem decrescente)"
        icon={<Users className="h-3 w-3" />}
      >
        <div className="h-[320px]">
          {userRankingData.length > 0 ? (
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={userRankingData}
                layout="vertical"
                margin={{ top: 5, right: 30, left: 20, bottom: 5 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" className="dark:stroke-gray-700" horizontal={false} />
                <XAxis type="number" tick={{ fill: "#6b7280", fontSize: 12 }} />
                <YAxis 
                  type="category" 
                  dataKey="name" 
                  tick={{ fill: "#6b7280", fontSize: 11 }} 
                  width={100}
                  tickLine={false}
                />
                <Tooltip
                  contentStyle={{
                    backgroundColor: "#fff",
                    border: "1px solid #e5e7eb",
                    borderRadius: "12px",
                    boxShadow: "0 4px 12px rgba(0,0,0,0.1)",
                  }}
                  formatter={(value: number) => [`${value} acessos`, "Total"]}
                />
                <Bar 
                  dataKey="acessos" 
                  radius={[0, 8, 8, 0]}
                  name="Acessos"
                >
                  {userRankingData.map((entry, index) => (
                    <Cell key={`cell-${index}`} fill={entry.fill} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          ) : (
            <div className="flex items-center justify-center h-full text-gray-400">
              Nenhum acesso registrado
            </div>
          )}
        </div>
      </OverviewChartCard>

      {/* Charts Row */}
      <div className="grid gap-4 lg:grid-cols-3">
        {/* Daily Access Chart */}
        <OverviewChartCard
          title="Evolução de Acessos"
          subtitle="Acessos e usuários únicos por dia"
          icon={<TrendingUp className="h-3 w-3" />}
          className="lg:col-span-2"
        >
          <div className="h-[280px]">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={stats.dailyDistribution}>
                <defs>
                  <linearGradient id="colorAcessos" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor={VIBRANT_COLORS.pink} stopOpacity={0.4} />
                    <stop offset="95%" stopColor={VIBRANT_COLORS.pink} stopOpacity={0} />
                  </linearGradient>
                  <linearGradient id="colorUsuarios" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor={VIBRANT_COLORS.cyan} stopOpacity={0.4} />
                    <stop offset="95%" stopColor={VIBRANT_COLORS.cyan} stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" className="dark:stroke-gray-700" />
                <XAxis dataKey="date" tick={{ fill: "#6b7280", fontSize: 12 }} />
                <YAxis tick={{ fill: "#6b7280", fontSize: 12 }} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: "#fff",
                    border: "1px solid #e5e7eb",
                    borderRadius: "12px",
                    boxShadow: "0 4px 12px rgba(0,0,0,0.1)",
                  }}
                  labelStyle={{ color: "#111" }}
                />
                <Area
                  type="monotone"
                  dataKey="acessos"
                  stroke={VIBRANT_COLORS.pink}
                  strokeWidth={2.5}
                  fillOpacity={1}
                  fill="url(#colorAcessos)"
                  name="Acessos"
                />
                <Area
                  type="monotone"
                  dataKey="usuarios"
                  stroke={VIBRANT_COLORS.cyan}
                  strokeWidth={2.5}
                  fillOpacity={1}
                  fill="url(#colorUsuarios)"
                  name="Usuários"
                />
                <Legend />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </OverviewChartCard>

        {/* Device Distribution */}
        <OverviewChartCard
          title="Dispositivos"
          subtitle="Distribuição por tipo"
          icon={<Monitor className="h-3 w-3" />}
        >
          <div className="h-[280px]">
            {deviceChartData.length > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={deviceChartData}
                    cx="50%"
                    cy="50%"
                    innerRadius={55}
                    outerRadius={85}
                    paddingAngle={4}
                    dataKey="value"
                    strokeWidth={0}
                  >
                    {deviceChartData.map((_, index) => (
                      <Cell key={`cell-${index}`} fill={PIE_COLORS[index % PIE_COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip
                    contentStyle={{
                      backgroundColor: "#fff",
                      border: "1px solid #e5e7eb",
                      borderRadius: "12px",
                      boxShadow: "0 4px 12px rgba(0,0,0,0.1)",
                    }}
                  />
                  <Legend
                    formatter={(value) => <span className="text-gray-600 dark:text-gray-300">{value}</span>}
                  />
                </PieChart>
              </ResponsiveContainer>
            ) : (
              <div className="flex items-center justify-center h-full text-gray-400">
                Sem dados
              </div>
            )}
          </div>
        </OverviewChartCard>
      </div>

      {/* Peak Hours Chart */}
      <OverviewChartCard
        title="Horários de Pico"
        subtitle="Distribuição de acessos por hora do dia"
        icon={<Clock className="h-3 w-3" />}
      >
        <div className="h-[200px]">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={peakHoursData}>
              <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" className="dark:stroke-gray-700" />
              <XAxis dataKey="hora" tick={{ fill: "#6b7280", fontSize: 10 }} interval={1} />
              <YAxis tick={{ fill: "#6b7280", fontSize: 12 }} />
              <Tooltip
                contentStyle={{
                  backgroundColor: "#fff",
                  border: "1px solid #e5e7eb",
                  borderRadius: "12px",
                  boxShadow: "0 4px 12px rgba(0,0,0,0.1)",
                }}
              />
              <Bar 
                dataKey="acessos" 
                fill={VIBRANT_COLORS.purple} 
                radius={[6, 6, 0, 0]} 
                name="Acessos" 
              />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </OverviewChartCard>

      {/* Top Users Table */}
      <div className="bg-white dark:bg-[#1c1c1e] rounded-2xl border border-gray-100 dark:border-white/5 shadow-sm overflow-hidden">
        <div className="px-5 pt-5 pb-3">
          <div className="flex items-center gap-2 mb-1">
            <div className="w-6 h-6 rounded-lg bg-gradient-to-br from-orange-500 to-amber-400 flex items-center justify-center text-white">
              <UserCheck className="h-3 w-3" />
            </div>
            <h3 className="text-sm font-semibold text-gray-900 dark:text-white">
              Usuários Mais Ativos
            </h3>
          </div>
          <p className="text-xs text-gray-500 dark:text-gray-400 ml-8">
            Ranking por quantidade de acessos
          </p>
        </div>
        <div className="px-4 pb-4">
          {userFrequency.length === 0 ? (
            <p className="text-center text-gray-400 py-8">
              Nenhum acesso registrado no período
            </p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow className="border-gray-100 dark:border-white/10 hover:bg-transparent">
                  <TableHead className="text-gray-500 dark:text-gray-400">#</TableHead>
                  <TableHead className="text-gray-500 dark:text-gray-400">Usuário</TableHead>
                  <TableHead className="text-gray-500 dark:text-gray-400">Empresa</TableHead>
                  <TableHead className="text-center text-gray-500 dark:text-gray-400">Acessos</TableHead>
                  <TableHead className="text-gray-500 dark:text-gray-400">Último Acesso</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {userFrequency.slice(0, 10).map((user, idx) => (
                  <TableRow key={idx} className="border-gray-50 dark:border-white/5 hover:bg-gray-50 dark:hover:bg-white/5">
                    <TableCell className="text-gray-500 font-medium">
                      {idx + 1}
                    </TableCell>
                    <TableCell>
                      <div>
                        <p className="font-medium text-gray-900 dark:text-white">{user.user_name || "—"}</p>
                        <p className="text-sm text-gray-500 dark:text-gray-400">{user.email}</p>
                      </div>
                    </TableCell>
                    <TableCell className="text-gray-600 dark:text-gray-300">{user.company_name || "—"}</TableCell>
                    <TableCell className="text-center">
                      <Badge 
                        variant="secondary" 
                        className={
                          idx === 0 
                            ? "bg-pink-500/10 text-pink-600 dark:text-pink-400 border-pink-500/20" 
                            : idx === 1
                            ? "bg-cyan-500/10 text-cyan-600 dark:text-cyan-400 border-cyan-500/20"
                            : idx === 2
                            ? "bg-purple-500/10 text-purple-600 dark:text-purple-400 border-purple-500/20"
                            : "bg-gray-100 dark:bg-white/10 text-gray-600 dark:text-gray-300"
                        }
                      >
                        {user.count}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-gray-500 dark:text-gray-400">
                      {format(new Date(user.lastAccess), "dd/MM/yyyy HH:mm", { locale: ptBR })}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </div>
      </div>

        </>
      )}
    </div>
  );
}