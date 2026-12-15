import { usePersistentFilter } from "@/hooks/usePersistentFilter";
import { useState, useMemo, useEffect, ReactNode } from "react";
import { format, isToday, isYesterday, isThisWeek, isThisMonth, isSameDay, isSameMonth } from "date-fns";
import { ptBR } from "date-fns/locale";
import { cn } from "@/lib/utils";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Search, X, Activity, Clock, User, Bot, Calendar as CalendarIcon } from "lucide-react";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Calendar } from "@/components/ui/calendar";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { MonthYearPicker } from "@/components/cliente/MonthYearPicker";

interface Movement {
  id: string;
  product_id: string;
  type: string;
  quantity: number;
  notes: string | null;
  created_at: string;
  created_by: string | null;
  company_id?: string;
  products: { name: string } | null;
}

interface Props {
  movements: Movement[];
  movementUsersMap: Record<string, string>;
  movementAvatarsMap?: Record<string, string | null>;
  companyNameMap?: Record<string, string>;
  getMovementIcon: (type: string) => ReactNode;
  getMovementLabel: (type: string) => string;
  isDark: boolean;
  theme: any;
  onFilteredChange?: (filtered: Movement[]) => void;
}

const ACTIVITY_TYPES = ["edicao", "criacao", "exclusao"];

const StockActivityFeed = ({ movements, movementUsersMap, movementAvatarsMap = {}, companyNameMap = {}, getMovementIcon, getMovementLabel, isDark, theme, onFilteredChange }: Props) => {
  const [search, setSearch] = usePersistentFilter("StockActivityFeed:search", "");
  const [filterType, setFilterType] = useState("all");
  const [filterMode, setFilterMode] = useState<"periodo" | "dia" | "mes">("periodo");
  const [filterPeriod, setFilterPeriod] = useState("all");
  const [selectedDay, setSelectedDay] = useState<Date | undefined>(undefined);
  const [selectedMonth, setSelectedMonth] = useState(() => format(new Date(), "yyyy-MM"));
  const [dayPickerOpen, setDayPickerOpen] = useState(false);
  const [monthPickerOpen, setMonthPickerOpen] = useState(false);

  const filtered = useMemo(() => {
    return movements.filter((m) => {
      if (!ACTIVITY_TYPES.includes(m.type)) return false;
      if (filterType !== "all" && m.type !== filterType) return false;
      if (search) {
        const term = search.toLowerCase();
        const productName = m.products?.name?.toLowerCase() || "";
        const userName = m.created_by ? (movementUsersMap[m.created_by] || "").toLowerCase() : "";
        const notes = (m.notes || "").toLowerCase();
        if (!productName.includes(term) && !userName.includes(term) && !notes.includes(term)) return false;
      }
      const d = new Date(m.created_at);
      if (filterMode === "periodo" && filterPeriod !== "all") {
        if (filterPeriod === "hoje" && !isToday(d)) return false;
        if (filterPeriod === "ontem" && !isYesterday(d)) return false;
        if (filterPeriod === "semana" && !isThisWeek(d, { weekStartsOn: 1 })) return false;
        if (filterPeriod === "mes" && !isThisMonth(d)) return false;
      }
      if (filterMode === "dia" && selectedDay) {
        if (!isSameDay(d, selectedDay)) return false;
      }
      if (filterMode === "mes") {
        const [y, mo] = selectedMonth.split("-").map(Number);
        if (!isSameMonth(d, new Date(y, mo - 1, 1))) return false;
      }
      return true;
    });
  }, [movements, search, filterPeriod, filterType, filterMode, selectedDay, selectedMonth, movementUsersMap]);

  useEffect(() => {
    onFilteredChange?.(filtered);
  }, [filtered, onFilteredChange]);

  const getActivityColor = (type: string) => {
    if (type === "criacao") return isDark ? "border-emerald-500/40 bg-emerald-500/10" : "border-emerald-500/30 bg-emerald-50";
    if (type === "edicao") return isDark ? "border-blue-500/40 bg-blue-500/10" : "border-blue-500/30 bg-blue-50";
    if (type === "exclusao") return isDark ? "border-red-500/40 bg-red-500/10" : "border-red-500/30 bg-red-50";
    return isDark ? "border-slate-500/40 bg-slate-500/10" : "border-slate-500/30 bg-slate-50";
  };

  const hasActiveFilter = search || filterType !== "all" || (filterMode === "periodo" && filterPeriod !== "all") || filterMode === "dia" || filterMode === "mes";

  const clearFilters = () => {
    setSearch("");
    setFilterType("all");
    setFilterMode("periodo");
    setFilterPeriod("all");
    setSelectedDay(undefined);
  };

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="flex items-center gap-2">
        <Activity className={cn("h-5 w-5", isDark ? "text-[#5b9bd5]" : "text-[#1e3a5f]")} />
        <h3 className={cn("text-sm font-semibold", theme.textPrimary)}>Atividades</h3>
        <Badge variant="outline" className={cn("text-[10px]", isDark && "border-white/20 text-white/60")}>
          {filtered.length} registro{filtered.length !== 1 ? "s" : ""}
        </Badge>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap gap-2 items-end">
        <div className="flex-1 min-w-[150px] max-w-[250px]">
          <div className="relative">
            <Search className={cn("absolute left-2 top-1/2 -translate-y-1/2 h-3.5 w-3.5", theme.textSecondary)} />
            <Input
              placeholder="Buscar produto, usuário..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className={cn("h-8 pl-7 text-xs", theme.inputBg, theme.border, theme.textPrimary)}
            />
          </div>
        </div>

        <div className="min-w-[110px]">
          <Select value={filterMode} onValueChange={(v: any) => { setFilterMode(v); setFilterPeriod("all"); setSelectedDay(undefined); }}>
            <SelectTrigger className={cn("h-8 text-xs", theme.inputBg, theme.border, theme.textPrimary)}>
              <SelectValue />
            </SelectTrigger>
            <SelectContent className={cn(isDark && "bg-[#111111] border-white/10")}>
              <SelectItem value="periodo" className={cn(isDark && "text-white focus:bg-[#1e3a5f]")}>Período</SelectItem>
              <SelectItem value="dia" className={cn(isDark && "text-white focus:bg-[#1e3a5f]")}>Por dia</SelectItem>
              <SelectItem value="mes" className={cn(isDark && "text-white focus:bg-[#1e3a5f]")}>Por mês</SelectItem>
            </SelectContent>
          </Select>
        </div>

        {filterMode === "periodo" && (
          <div className="min-w-[120px]">
            <Select value={filterPeriod} onValueChange={setFilterPeriod}>
              <SelectTrigger className={cn("h-8 text-xs", theme.inputBg, theme.border, theme.textPrimary)}>
                <SelectValue />
              </SelectTrigger>
              <SelectContent className={cn(isDark && "bg-[#111111] border-white/10")}>
                <SelectItem value="all" className={cn(isDark && "text-white focus:bg-[#1e3a5f]")}>Todo período</SelectItem>
                <SelectItem value="hoje" className={cn(isDark && "text-white focus:bg-[#1e3a5f]")}>Hoje</SelectItem>
                <SelectItem value="ontem" className={cn(isDark && "text-white focus:bg-[#1e3a5f]")}>Ontem</SelectItem>
                <SelectItem value="semana" className={cn(isDark && "text-white focus:bg-[#1e3a5f]")}>Esta semana</SelectItem>
                <SelectItem value="mes" className={cn(isDark && "text-white focus:bg-[#1e3a5f]")}>Este mês</SelectItem>
              </SelectContent>
            </Select>
          </div>
        )}

        {filterMode === "dia" && (
          <Popover open={dayPickerOpen} onOpenChange={setDayPickerOpen}>
            <PopoverTrigger asChild>
              <Button variant="outline" className={cn("h-8 text-xs gap-1.5 min-w-[140px] justify-start", isDark ? "bg-white/5 border-white/10 text-gray-200 hover:bg-white/10" : "")}>
                <CalendarIcon className="h-3.5 w-3.5" />
                {selectedDay ? format(selectedDay, "dd/MM/yyyy") : "Selecionar dia"}
              </Button>
            </PopoverTrigger>
            <PopoverContent className={cn("w-auto p-0 pointer-events-auto z-[9999]", isDark && "bg-[#1a1f2e] border-white/10")} align="start">
              <Calendar
                mode="single"
                selected={selectedDay}
                onSelect={(d) => { setSelectedDay(d); setDayPickerOpen(false); }}
                className="p-3 pointer-events-auto"
              />
            </PopoverContent>
          </Popover>
        )}

        {filterMode === "mes" && (
          <MonthYearPicker
            selectedMonth={selectedMonth}
            onSelect={(v) => { setSelectedMonth(v); setMonthPickerOpen(false); }}
            open={monthPickerOpen}
            onOpenChange={setMonthPickerOpen}
            isDark={isDark}
            label={(() => {
              const [y, m] = selectedMonth.split("-").map(Number);
              return format(new Date(y, m - 1, 1), "MMMM yyyy", { locale: ptBR });
            })()}
          />
        )}

        <div className="min-w-[120px]">
          <Select value={filterType} onValueChange={setFilterType}>
            <SelectTrigger className={cn("h-8 text-xs", theme.inputBg, theme.border, theme.textPrimary)}>
              <SelectValue />
            </SelectTrigger>
            <SelectContent className={cn(isDark && "bg-[#111111] border-white/10")}>
              <SelectItem value="all" className={cn(isDark && "text-white focus:bg-[#1e3a5f]")}>Todas ações</SelectItem>
              <SelectItem value="criacao" className={cn(isDark && "text-white focus:bg-[#1e3a5f]")}>Criação</SelectItem>
              <SelectItem value="edicao" className={cn(isDark && "text-white focus:bg-[#1e3a5f]")}>Edição</SelectItem>
              <SelectItem value="exclusao" className={cn(isDark && "text-white focus:bg-[#1e3a5f]")}>Exclusão</SelectItem>
            </SelectContent>
          </Select>
        </div>

        {hasActiveFilter && (
          <Button variant="ghost" size="sm" className="h-8 text-xs text-destructive" onClick={clearFilters}>
            <X className="h-3 w-3 mr-1" /> Limpar
          </Button>
        )}
      </div>

      {/* Activity List */}
      {filtered.length > 0 ? (
        <div className="space-y-1.5">
          {filtered.slice(0, 50).map((mov, index) => (
            <div
              key={mov.id}
              className={cn(
                "flex items-start gap-2.5 p-2.5 rounded-md border transition-colors",
                getActivityColor(mov.type),
                isDark ? "hover:bg-white/5" : "hover:bg-slate-50/80"
              )}
            >
              <span className={cn("text-[10px] font-bold tabular-nums mt-1 w-5 shrink-0 text-center", theme.textSecondary)}>{index + 1}</span>
              <div className="mt-0.5 shrink-0">{getMovementIcon(mov.type)}</div>
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-1.5 flex-wrap">
                  <span className={cn("text-xs font-medium truncate", theme.textPrimary)}>{mov.products?.name || "Produto removido"}</span>
                  {mov.company_id && companyNameMap[mov.company_id] && (
                    <Badge variant="outline" className="text-[9px] h-4 border-white/10 opacity-70">
                      {companyNameMap[mov.company_id]}
                    </Badge>
                  )}
                  <Badge variant="outline" className={cn("text-[9px] h-4", isDark && "border-white/20 text-white/70")}>
                    {getMovementLabel(mov.type)}
                  </Badge>
                  <span className={cn(
                    "text-xs font-bold tabular-nums",
                    Number(mov.quantity) > 0 ? (isDark ? "text-green-400" : "text-green-600") : (isDark ? "text-red-400" : "text-red-600")
                  )}>
                    {Number(mov.quantity) > 0 ? "+" : ""}{Number(mov.quantity)} un
                  </span>
                </div>
                {mov.notes && (
                  <p className={cn("text-[10px] mt-0.5 whitespace-pre-wrap break-words", theme.textSecondary)}>{mov.notes}</p>
                )}
                <div className="flex items-center gap-3 mt-0.5">
                  {mov.created_by ? (
                    <span className={cn("text-[10px] flex items-center gap-1", theme.textSecondary)}>
                      <User className="h-2.5 w-2.5" />
                      {movementUsersMap[mov.created_by] || "Desconhecido"}
                    </span>
                  ) : (mov.notes || "").includes("pela IA") ? (
                    <span className={cn("text-[10px] flex items-center gap-1 font-medium", theme.textSecondary)}>
                      <Bot className="h-2.5 w-2.5" />
                      IA (Automação)
                    </span>
                  ) : null}

                  <span className={cn("text-[10px] flex items-center gap-1", theme.textSecondary)}>
                    <Clock className="h-2.5 w-2.5" />
                    {format(new Date(mov.created_at), "dd/MM/yyyy HH:mm", { locale: ptBR })}
                  </span>
                </div>
              </div>
            </div>
          ))}
          {filtered.length > 50 && (
            <p className={cn("text-center text-[10px] pt-1", theme.textSecondary)}>
              +{filtered.length - 50} atividades adicionais
            </p>
          )}
        </div>
      ) : (
        <p className={cn("text-center py-10 text-sm", theme.textSecondary)}>
          {movements.length > 0 ? "Nenhuma atividade encontrada com os filtros aplicados" : "Nenhuma atividade registrada"}
        </p>
      )}
    </div>
  );
};

export default StockActivityFeed;
