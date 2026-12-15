import { useState } from "react";
import { format, parseISO } from "date-fns";
import { ptBR } from "date-fns/locale";
import { ChevronLeft, ChevronRight, CalendarIcon, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { Badge } from "@/components/ui/badge";

const MONTHS = [
  "Jan", "Fev", "Mar", "Abr", "Mai", "Jun",
  "Jul", "Ago", "Set", "Out", "Nov", "Dez",
];

interface MultiMonthYearPickerProps {
  selectedMonths: string[];
  onSelect: (value: string[]) => void;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  isDark?: boolean;
}

export function MultiMonthYearPicker({
  selectedMonths,
  onSelect,
  open,
  onOpenChange,
  isDark,
}: MultiMonthYearPickerProps) {
  const currentYear = new Date().getFullYear();
  const [viewYear, setViewYear] = useState(currentYear);

  const toggleMonth = (value: string) => {
    if (selectedMonths.includes(value)) {
      if (selectedMonths.length > 1) {
        onSelect(selectedMonths.filter((m) => m !== value));
      }
    } else {
      onSelect([...selectedMonths, value].sort());
    }
  };

  const getLabel = () => {
    if (selectedMonths.length === 0) return "Selecionar meses";
    if (selectedMonths.length === 1) {
      const [y, m] = selectedMonths[0].split("-").map(Number);
      return format(new Date(y, m - 1, 1), "MMMM yyyy", { locale: ptBR });
    }
    if (selectedMonths.length <= 2) {
      return selectedMonths
        .map((sm) => {
          const [y, m] = sm.split("-").map(Number);
          return format(new Date(y, m - 1, 1), "MMM/yy", { locale: ptBR });
        })
        .join(", ");
    }
    return `${selectedMonths.length} competências`;
  };

  return (
    <Popover open={open} onOpenChange={onOpenChange}>
      <PopoverTrigger asChild>
        <Button
          variant="ghost"
          className={cn(
            "w-auto justify-start text-left font-normal capitalize gap-2 px-3 h-10",
            isDark
              ? "text-gray-200 hover:bg-white/10"
              : "text-foreground hover:bg-accent"
          )}
        >
          <CalendarIcon className="h-4 w-4 shrink-0 opacity-60" />
          <span className="truncate max-w-[200px]">{getLabel()}</span>
        </Button>
      </PopoverTrigger>
      <PopoverContent
        className={cn(
          "w-[300px] p-4 pointer-events-auto z-[9999]",
          isDark
            ? "bg-[#1a1f2e] border-white/10 shadow-xl"
            : "bg-popover border-border shadow-lg"
        )}
        align="end"
        sideOffset={8}
      >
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

        <div className="grid grid-cols-3 gap-2 mb-4">
          {MONTHS.map((m, i) => {
            const monthNum = i + 1;
            const value = `${viewYear}-${String(monthNum).padStart(2, "0")}`;
            const isSelected = selectedMonths.includes(value);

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
                onClick={() => toggleMonth(value)}
              >
                {m}
              </button>
            );
          })}
        </div>

        <div className="border-t pt-3 mt-3 border-white/10">
          <div className="flex flex-wrap gap-1 max-h-[100px] overflow-y-auto mb-3">
            {selectedMonths.map((sm) => (
              <Badge 
                key={sm} 
                variant="secondary" 
                className={cn(
                  "gap-1 py-0 px-2 text-[10px]",
                  isDark && "bg-white/5 text-gray-400 border-white/10"
                )}
              >
                {sm}
                <X 
                  className="h-2 w-2 cursor-pointer" 
                  onClick={(e) => {
                    e.stopPropagation();
                    toggleMonth(sm);
                  }}
                />
              </Badge>
            ))}
          </div>
          <Button 
            className="w-full" 
            size="sm"
            onClick={() => onOpenChange(false)}
          >
            Aplicar Filtro
          </Button>
        </div>
      </PopoverContent>
    </Popover>
  );
}
