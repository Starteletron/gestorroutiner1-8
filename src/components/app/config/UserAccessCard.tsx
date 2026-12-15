import { useMemo } from "react";
import { format, subDays, eachDayOfInterval, startOfDay } from "date-fns";
import { ptBR } from "date-fns/locale";
import { Card, CardContent } from "@/components/ui/card";
import {
  Monitor,
  Smartphone,
  Tablet,
  TrendingUp,
  TrendingDown,
  Clock,
  Activity,
  Heart,
  Star,
  Zap,
} from "lucide-react";
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  LineChart,
  Line,
} from "recharts";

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

interface UserAccessCardProps {
  user: {
    user_id: string;
    email: string | null;
    user_name: string | null;
    company_name: string | null;
    count: number;
    logs: AccessLog[];
  };
  rank: number;
  totalUsers: number;
  maxAccesses: number;
}

// Paleta de cores vibrantes inspirada na referência
const COLOR_SCHEMES = [
  { primary: "#ec4899", secondary: "#f472b6", gradient: "from-pink-500 to-rose-400", bg: "bg-pink-500/10", text: "text-pink-500" },
  { primary: "#22d3ee", secondary: "#67e8f9", gradient: "from-cyan-400 to-teal-400", bg: "bg-cyan-500/10", text: "text-cyan-500" },
  { primary: "#a855f7", secondary: "#c084fc", gradient: "from-purple-500 to-violet-400", bg: "bg-purple-500/10", text: "text-purple-500" },
  { primary: "#3b82f6", secondary: "#60a5fa", gradient: "from-blue-500 to-indigo-400", bg: "bg-blue-500/10", text: "text-blue-500" },
  { primary: "#f97316", secondary: "#fb923c", gradient: "from-orange-500 to-amber-400", bg: "bg-orange-500/10", text: "text-orange-500" },
];

const RANK_ICONS = [Heart, Star, Zap, Activity, Clock];

const getDeviceType = (userAgent: string | null): "desktop" | "mobile" | "tablet" => {
  if (!userAgent) return "desktop";
  if (/tablet/i.test(userAgent)) return "tablet";
  if (/mobile/i.test(userAgent)) return "mobile";
  return "desktop";
};

export function UserAccessCard({ user, rank, totalUsers, maxAccesses }: UserAccessCardProps) {
  const colorScheme = COLOR_SCHEMES[(rank - 1) % COLOR_SCHEMES.length];
  const RankIcon = RANK_ICONS[(rank - 1) % RANK_ICONS.length];

  // Sparkline data - últimos 7 dias
  const sparklineData = useMemo(() => {
    const endDate = startOfDay(new Date());
    const startDate = subDays(endDate, 6);
    const days = eachDayOfInterval({ start: startDate, end: endDate });

    return days.map((day) => {
      const dayStr = format(day, "yyyy-MM-dd");
      const count = user.logs.filter(
        (log) => format(new Date(log.accessed_at), "yyyy-MM-dd") === dayStr
      ).length;
      return {
        date: format(day, "dd"),
        value: count,
      };
    });
  }, [user.logs]);

  // Estatísticas do usuário
  const stats = useMemo(() => {
    const devices = user.logs.reduce(
      (acc, log) => {
        const device = getDeviceType(log.user_agent);
        acc[device] = (acc[device] || 0) + 1;
        return acc;
      },
      {} as Record<string, number>
    );

    // Hora mais frequente
    const hourCounts = user.logs.reduce((acc, log) => {
      const hour = new Date(log.accessed_at).getHours();
      acc[hour] = (acc[hour] || 0) + 1;
      return acc;
    }, {} as Record<number, number>);

    const peakHour = Object.entries(hourCounts).sort((a, b) => b[1] - a[1])[0];

    // Último acesso
    const lastAccess = user.logs[0]
      ? new Date(user.logs[0].accessed_at)
      : null;

    // Média diária (últimos 7 dias)
    const avgDaily = sparklineData.reduce((sum, d) => sum + d.value, 0) / 7;

    // Tendência (comparar últimos 3 dias com 3 dias anteriores)
    const recent3 = sparklineData.slice(-3).reduce((sum, d) => sum + d.value, 0);
    const prev3 = sparklineData.slice(-6, -3).reduce((sum, d) => sum + d.value, 0);
    const trend = prev3 > 0 ? ((recent3 - prev3) / prev3) * 100 : recent3 > 0 ? 100 : 0;

    return {
      devices,
      peakHour: peakHour ? `${peakHour[0]}h` : "-",
      lastAccess,
      avgDaily: avgDaily.toFixed(1),
      trend,
      dominantDevice:
        Object.entries(devices).sort((a, b) => b[1] - a[1])[0]?.[0] || "desktop",
    };
  }, [user.logs, sparklineData]);

  // Percentual em relação ao máximo
  const accessPercentage = maxAccesses > 0 ? (user.count / maxAccesses) * 100 : 0;
  const circumference = 2 * Math.PI * 38;
  const strokeDashoffset = circumference - (accessPercentage / 100) * circumference;

  const getDeviceIcon = () => {
    switch (stats.dominantDevice) {
      case "mobile":
        return <Smartphone className="h-3.5 w-3.5" />;
      case "tablet":
        return <Tablet className="h-3.5 w-3.5" />;
      default:
        return <Monitor className="h-3.5 w-3.5" />;
    }
  };

  return (
    <Card className="bg-white dark:bg-[#1c1c1e] border-gray-100 dark:border-white/5 shadow-sm hover:shadow-md transition-shadow overflow-hidden">
      <CardContent className="p-5 space-y-4">
        {/* Header: Circular Progress + Info */}
        <div className="flex items-start gap-4">
          {/* Circular Progress Ring */}
          <div className="relative flex-shrink-0">
            <svg className="w-20 h-20 -rotate-90" viewBox="0 0 100 100">
              {/* Gradient definition */}
              <defs>
                <linearGradient id={`grad-${user.user_id}`} x1="0%" y1="0%" x2="100%" y2="100%">
                  <stop offset="0%" stopColor={colorScheme.primary} />
                  <stop offset="100%" stopColor={colorScheme.secondary} />
                </linearGradient>
              </defs>
              {/* Background circle */}
              <circle
                cx="50"
                cy="50"
                r="38"
                fill="none"
                stroke="#e5e7eb"
                className="dark:stroke-gray-700"
                strokeWidth="8"
              />
              {/* Progress circle */}
              <circle
                cx="50"
                cy="50"
                r="38"
                fill="none"
                stroke={`url(#grad-${user.user_id})`}
                strokeWidth="8"
                strokeLinecap="round"
                strokeDasharray={circumference}
                strokeDashoffset={strokeDashoffset}
                style={{ transition: "stroke-dashoffset 0.5s ease" }}
              />
            </svg>
            <div className="absolute inset-0 flex flex-col items-center justify-center">
              <span
                className="text-xl font-bold"
                style={{ color: colorScheme.primary }}
              >
                {user.count}
              </span>
              <span className="text-[10px] text-gray-400 uppercase">acessos</span>
            </div>
          </div>

          {/* User Info + Rank */}
          <div className="flex-1 min-w-0 pt-1">
            <div className="flex items-center gap-2 mb-1">
              <div
                className={`w-6 h-6 rounded-full flex items-center justify-center ${colorScheme.bg}`}
              >
                <RankIcon className={`h-3.5 w-3.5 ${colorScheme.text}`} />
              </div>
              <span className={`text-xs font-medium ${colorScheme.text}`}>
                #{rank} no ranking
              </span>
            </div>
            <p className="text-sm font-semibold text-gray-900 dark:text-white truncate">
              {user.user_name || user.email?.split("@")[0] || "Usuário"}
            </p>
            <p className="text-xs text-gray-500 dark:text-gray-400 truncate">
              {user.email}
            </p>
            {user.company_name && (
              <p className="text-xs text-gray-400 dark:text-gray-500 truncate mt-0.5">
                {user.company_name}
              </p>
            )}
          </div>
        </div>

        {/* Sparkline Chart */}
        <div className="h-16 -mx-2 mt-2">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={sparklineData}>
              <defs>
                <linearGradient id={`sparkArea-${user.user_id}`} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor={colorScheme.primary} stopOpacity={0.3} />
                  <stop offset="95%" stopColor={colorScheme.primary} stopOpacity={0} />
                </linearGradient>
              </defs>
              <Area
                type="monotone"
                dataKey="value"
                stroke={colorScheme.primary}
                strokeWidth={2.5}
                fill={`url(#sparkArea-${user.user_id})`}
              />
            </AreaChart>
          </ResponsiveContainer>
        </div>

        {/* Mini Stats Grid */}
        <div className="grid grid-cols-3 gap-2 pt-2">
          {/* Média */}
          <div className={`text-center p-2.5 rounded-xl ${colorScheme.bg}`}>
            <p className="text-[10px] uppercase tracking-wide text-gray-500 dark:text-gray-400 mb-0.5">
              Média/dia
            </p>
            <p className={`text-base font-bold ${colorScheme.text}`}>
              {stats.avgDaily}
            </p>
          </div>

          {/* Pico */}
          <div className="text-center p-2.5 rounded-xl bg-gray-50 dark:bg-white/5">
            <p className="text-[10px] uppercase tracking-wide text-gray-500 dark:text-gray-400 mb-0.5">
              Pico
            </p>
            <p className="text-base font-bold text-gray-900 dark:text-white">
              {stats.peakHour}
            </p>
          </div>

          {/* Device */}
          <div className="text-center p-2.5 rounded-xl bg-gray-50 dark:bg-white/5">
            <p className="text-[10px] uppercase tracking-wide text-gray-500 dark:text-gray-400 mb-0.5">
              Device
            </p>
            <div className="flex items-center justify-center gap-1 text-gray-900 dark:text-white">
              {getDeviceIcon()}
            </div>
          </div>
        </div>

        {/* Footer: Trend */}
        <div className="flex items-center justify-between text-xs pt-2 border-t border-gray-100 dark:border-white/5">
          <div className="flex items-center gap-1.5">
            {stats.trend >= 0 ? (
              <div className="flex items-center gap-1 px-2 py-1 rounded-full bg-emerald-50 dark:bg-emerald-500/10">
                <TrendingUp className="h-3.5 w-3.5 text-emerald-500" />
                <span className="text-emerald-600 dark:text-emerald-400 font-medium">
                  +{stats.trend.toFixed(0)}%
                </span>
              </div>
            ) : (
              <div className="flex items-center gap-1 px-2 py-1 rounded-full bg-rose-50 dark:bg-rose-500/10">
                <TrendingDown className="h-3.5 w-3.5 text-rose-500" />
                <span className="text-rose-600 dark:text-rose-400 font-medium">
                  {stats.trend.toFixed(0)}%
                </span>
              </div>
            )}
            <span className="text-gray-400">vs semana anterior</span>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
