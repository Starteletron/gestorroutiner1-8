import { useState } from "react";
import { format } from "date-fns";
import { ptBR } from "date-fns/locale";
import { ChevronLeft, ChevronRight, CalendarIcon } from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";

const MONTHS = [
  "Jan", "Fev", "Mar", "Abr", "Mai", "Jun",
  "Jul", "Ago", "Set", "Out", "Nov", "Dez",
];

interface MonthYearPickerProps {
  selectedMonth: string;
  onSelect: (value: string) => void;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  isDark?: boolean;
  label: string;
}

export function MonthYearPicker({
  selectedMonth,
  onSelect,
  open,
  onOpenChange,
  isDark,
  label,
}: MonthYearPickerProps) {
  const [selYear, selMonth] = selectedMonth.split("-").map(Number);
  const [viewYear, setViewYear] = useState(selYear);

  return (
    <Popover open={open} onOpenChange={(v) => { onOpenChange(v); if (v) setViewYear(selYear); }}>
      <PopoverTrigger asChild>
        <Button
          variant="ghost"
          className={cn(
            "w-auto justify-start text-left font-normal capitalize gap-2 px-3",
            isDark
              ? "text-gray-200 hover:bg-white/10"
              : "text-foreground hover:bg-accent"
          )}
        >
          <CalendarIcon className="h-4 w-4 shrink-0 opacity-60" />
          {label}
        </Button>
      </PopoverTrigger>
      <PopoverContent
        className={cn(
          "w-[280px] p-4 pointer-events-auto z-[9999]",
          isDark
            ? "bg-[#1a1f2e] border-white/10 shadow-xl"
            : "bg-popover border-border shadow-lg"
        )}
        align="end"
        sideOffset={8}
      >
        {/* Year navigation */}
        <div className="flex items-center justify-between mb-4">
          <Button
            variant="ghost"
            size="icon"
            className={cn("h-8 w-8", isDark && "text-gray-300 hover:bg-white/10 hover:text-white")}
            onClick={() => setViewYear((y) => y - 1)}
          >
            <ChevronLeft className="h-4 w-4" />
          </Button>
          <span className={cn("text-base font-bold", isDark ? "text-white" : "text-foreground")}>
            {viewYear}
          </span>
          <Button
            variant="ghost"
            size="icon"
            className={cn("h-8 w-8", isDark && "text-gray-300 hover:bg-white/10 hover:text-white")}
            onClick={() => setViewYear((y) => y + 1)}
          >
            <ChevronRight className="h-4 w-4" />
          </Button>
        </div>

        {/* Month grid */}
        <div className="grid grid-cols-3 gap-2">
          {MONTHS.map((m, i) => {
            const monthNum = i + 1;
            const value = `${viewYear}-${String(monthNum).padStart(2, "0")}`;
            const isSelected = viewYear === selYear && monthNum === selMonth;

            return (
              <button
                key={m}
                type="button"
                className={cn(
                  "h-9 rounded-md text-sm font-medium transition-colors",
                  isSelected
                    ? "bg-primary text-primary-foreground"
                    : isDark
                      ? "text-gray-300 hover:bg-white/10 hover:text-white"
                      : "text-foreground hover:bg-accent hover:text-accent-foreground"
                )}
                onClick={() => onSelect(value)}
              >
                {m}
              </button>
            );
          })}
        </div>
      </PopoverContent>
    </Popover>
  );
}
