import { ReactNode } from "react";
import { TrendingUp, TrendingDown } from "lucide-react";

interface OverviewKPICardProps {
  title: string;
  value: string | number;
  subtitle?: string;
  icon: ReactNode;
  trend?: number;
  trendLabel?: string;
  colorScheme: "pink" | "cyan" | "purple" | "blue" | "orange" | "green";
}

const COLOR_SCHEMES = {
  pink: {
    primary: "#ec4899",
    secondary: "#f472b6",
    bg: "bg-pink-500/10",
    iconBg: "bg-gradient-to-br from-pink-500 to-rose-400",
  },
  cyan: {
    primary: "#22d3ee",
    secondary: "#67e8f9",
    bg: "bg-cyan-500/10",
    iconBg: "bg-gradient-to-br from-cyan-400 to-teal-400",
  },
  purple: {
    primary: "#a855f7",
    secondary: "#c084fc",
    bg: "bg-purple-500/10",
    iconBg: "bg-gradient-to-br from-purple-500 to-violet-400",
  },
  blue: {
    primary: "#3b82f6",
    secondary: "#60a5fa",
    bg: "bg-blue-500/10",
    iconBg: "bg-gradient-to-br from-blue-500 to-indigo-400",
  },
  orange: {
    primary: "#f97316",
    secondary: "#fb923c",
    bg: "bg-orange-500/10",
    iconBg: "bg-gradient-to-br from-orange-500 to-amber-400",
  },
  green: {
    primary: "#22c55e",
    secondary: "#4ade80",
    bg: "bg-emerald-500/10",
    iconBg: "bg-gradient-to-br from-emerald-500 to-green-400",
  },
};

export function OverviewKPICard({
  title,
  value,
  subtitle,
  icon,
  trend,
  trendLabel,
  colorScheme,
}: OverviewKPICardProps) {
  const colors = COLOR_SCHEMES[colorScheme];

  return (
    <div className="bg-white dark:bg-[#1c1c1e] rounded-2xl p-5 border border-gray-100 dark:border-white/5 shadow-sm hover:shadow-md transition-all">
      <div className="flex items-start justify-between">
        <div className="flex-1">
          <p className="text-[11px] uppercase tracking-wider text-gray-500 dark:text-gray-400 font-medium mb-2">
            {title}
          </p>
          <p
            className="text-3xl font-bold mb-1"
            style={{ color: colors.primary }}
          >
            {value}
          </p>
          {subtitle && (
            <p className="text-xs text-gray-500 dark:text-gray-400">{subtitle}</p>
          )}
          {trend !== undefined && (
            <div className="flex items-center gap-1.5 mt-2">
              {trend >= 0 ? (
                <div className="flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-50 dark:bg-emerald-500/10">
                  <TrendingUp className="h-3 w-3 text-emerald-500" />
                  <span className="text-[11px] text-emerald-600 dark:text-emerald-400 font-medium">
                    +{trend.toFixed(0)}%
                  </span>
                </div>
              ) : (
                <div className="flex items-center gap-1 px-2 py-0.5 rounded-full bg-rose-50 dark:bg-rose-500/10">
                  <TrendingDown className="h-3 w-3 text-rose-500" />
                  <span className="text-[11px] text-rose-600 dark:text-rose-400 font-medium">
                    {trend.toFixed(0)}%
                  </span>
                </div>
              )}
              {trendLabel && (
                <span className="text-[10px] text-gray-400">{trendLabel}</span>
              )}
            </div>
          )}
        </div>
        <div
          className={`w-12 h-12 rounded-xl flex items-center justify-center ${colors.iconBg} text-white shadow-lg`}
        >
          {icon}
        </div>
      </div>
    </div>
  );
}
