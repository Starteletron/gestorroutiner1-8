import { ReactNode } from "react";

interface OverviewChartCardProps {
  title: string;
  subtitle?: string;
  icon?: ReactNode;
  children: ReactNode;
  className?: string;
}

export function OverviewChartCard({
  title,
  subtitle,
  icon,
  children,
  className = "",
}: OverviewChartCardProps) {
  return (
    <div
      className={`bg-white dark:bg-[#1c1c1e] rounded-2xl border border-gray-100 dark:border-white/5 shadow-sm overflow-hidden ${className}`}
    >
      <div className="px-5 pt-5 pb-3">
        <div className="flex items-center gap-2 mb-1">
          {icon && (
            <div className="w-6 h-6 rounded-lg bg-gradient-to-br from-pink-500 to-rose-400 flex items-center justify-center text-white">
              {icon}
            </div>
          )}
          <h3 className="text-sm font-semibold text-gray-900 dark:text-white">
            {title}
          </h3>
        </div>
        {subtitle && (
          <p className="text-xs text-gray-500 dark:text-gray-400 ml-8">
            {subtitle}
          </p>
        )}
      </div>
      <div className="px-2 pb-4">{children}</div>
    </div>
  );
}
