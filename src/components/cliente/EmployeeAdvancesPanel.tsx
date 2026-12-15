import { usePersistentFilter } from "@/hooks/usePersistentFilter";
import { useState, useMemo, useEffect } from "react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useClientThemeClasses } from "@/hooks/useClientThemeClasses";
import { useLanguage } from "@/contexts/LanguageContext";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { Users, Wallet, TrendingDown, AlertTriangle, ChevronDown, ChevronUp, Receipt, ArrowUpRight, ExternalLink } from "lucide-react";
import { format, startOfMonth, endOfMonth, subMonths } from "date-fns";

interface EmployeeAdvancesPanelProps {
  companyId: string;
  periodStart: Date;
  periodEnd: Date;
  initialFilter?: "all" | "advances" | "expenses" | "history";
}

const formatCurrency = (value: number) =>
  new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(value);

interface MemberAdvance {
  id: string;
  member_id: string;
  valor: number;
  descricao: string;
  data_vencimento: string;
}

interface MemberExpense {
  id: string;
  member_id: string;
  valor: number;
  descricao: string;
  data_despesa: string;
  status: string;
  observacao: string | null;
}

interface MemberInfo {
  id: string;
  nome: string;
  funcao: string | null;
}

interface MemberDataItem extends MemberInfo {
  totalAdiantado: number;
  totalGasto: number;
  saldo: number;
  percentUsed: number;
  avgAdvance3Months: number;
  maxAdvanceMonth: number;
  memberAdvances: MemberAdvance[];
  memberExpenses: MemberExpense[];
  historyAdvances: { valor: number; competencia: string }[];
}

const formatDate = (d: string) => {
  try {
    return format(new Date(d.includes("T") ? d : d + "T12:00:00"), "dd/MM/yyyy");
  } catch { return d; }
};

function AdvanceDetailSheet({ member, open, onOpenChange, initialFilter = "all" }: { member: MemberDataItem | null; open: boolean; onOpenChange: (o: boolean) => void; initialFilter?: "all" | "advances" | "expenses" | "history" }) {
  const { isDark, theme } = useClientThemeClasses();
  const [filter, setFilter] = useState<"all" | "advances" | "expenses" | "history">("all");

  // Sync filter when initialFilter changes (e.g. when opening from different clicks)
  useEffect(() => {
    if (open) {
      setFilter(initialFilter);
    }
  }, [open, initialFilter]);

  const allMovements = member ? [
    ...member.memberAdvances.map(a => ({ type: "advance" as const, date: a.data_vencimento, ...a })),
    ...member.memberExpenses.map(e => ({ type: "expense" as const, date: e.data_despesa, ...e })),
  ].sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime()) : [];

  const filteredMovements = useMemo(() => {
    if (filter === "history") return [];
    if (filter === "advances") return allMovements.filter(m => m.type === "advance");
    if (filter === "expenses") return allMovements.filter(m => m.type === "expense");
    return allMovements;
  }, [filter, allMovements]);

  if (!member) return null;

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent className={cn("w-full sm:max-w-lg p-0", isDark ? "bg-slate-900 border-white/10" : "")}>
        <SheetHeader className={cn("p-4 pb-3 border-b", isDark ? "border-white/10" : "")}>
          <SheetTitle className={cn("flex items-center gap-2", isDark ? "text-white" : "")}>
            <Users className="h-5 w-5 text-primary" />
            {member.nome}
          </SheetTitle>
          {member.funcao && (
            <p className={cn("text-sm", isDark ? "text-slate-400" : "text-muted-foreground")}>{member.funcao}</p>
          )}
        </SheetHeader>

        <ScrollArea className="h-[calc(100vh-80px)]">
          <div className="p-4 space-y-5">
            {/* Summary cards - clickable as filters */}
            <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
              <div
                onClick={() => setFilter(filter === "advances" ? "all" : "advances")}
                className={cn(
                  "p-3 rounded-lg text-center cursor-pointer transition-all border-2",
                  isDark ? "bg-blue-500/10" : "bg-blue-50",
                  filter === "advances"
                    ? (isDark ? "border-blue-400 ring-1 ring-blue-400/30" : "border-blue-500 ring-1 ring-blue-500/30")
                    : "border-transparent"
                )}
              >
                <p className={cn("text-[10px] mb-1", theme.textSecondary)}>Adiantado</p>
                <p className={cn("text-sm font-bold", isDark ? "text-blue-400" : "text-blue-600")}>
                  {formatCurrency(member.totalAdiantado)}
                </p>
              </div>
              <div
                onClick={() => setFilter(filter === "history" ? "all" : "history")}
                className={cn(
                  "p-3 rounded-lg text-center cursor-pointer transition-all border-2",
                  isDark ? "bg-orange-500/10" : "bg-orange-50",
                  filter === "history"
                    ? (isDark ? "border-orange-400 ring-1 ring-orange-400/30" : "border-orange-500 ring-1 ring-orange-500/30")
                    : "border-transparent"
                )}
              >
                <p className={cn("text-[10px] mb-1", theme.textSecondary)}>Média (3m)</p>
                <p className={cn("text-sm font-bold", isDark ? "text-orange-400" : "text-orange-600")}>
                  {formatCurrency(member.avgAdvance3Months)}
                </p>
              </div>
              <div
                onClick={() => setFilter(filter === "expenses" ? "all" : "expenses")}
                className={cn(
                  "p-3 rounded-lg text-center cursor-pointer transition-all border-2",
                  isDark ? "bg-red-500/10" : "bg-red-50",
                  filter === "expenses"
                    ? (isDark ? "border-red-400 ring-1 ring-red-400/30" : "border-red-500 ring-1 ring-red-500/30")
                    : "border-transparent"
                )}
              >
                <p className={cn("text-[10px] mb-1", theme.textSecondary)}>Gasto</p>
                <p className={cn("text-sm font-bold", isDark ? "text-red-400" : "text-red-600")}>
                  {formatCurrency(member.totalGasto)}
                </p>
              </div>
              <div
                onClick={() => setFilter("all")}
                className={cn(
                  "p-3 rounded-lg text-center cursor-pointer transition-all border-2",
                  member.saldo >= 0 ? (isDark ? "bg-green-500/10" : "bg-green-50") : (isDark ? "bg-red-500/10" : "bg-red-50"),
                  filter === "all"
                    ? (isDark ? "border-white/30 ring-1 ring-white/10" : "border-gray-400 ring-1 ring-gray-400/30")
                    : "border-transparent"
                )}
              >
                <p className={cn("text-[10px] mb-1", theme.textSecondary)}>Saldo</p>
                <p className={cn("text-sm font-bold", member.saldo >= 0 ? (isDark ? "text-green-400" : "text-green-600") : (isDark ? "text-red-400" : "text-red-600"))}>
                  {formatCurrency(member.saldo)}
                </p>
              </div>
            </div>

            {/* Progress */}
            <div>
              <div className="flex justify-between text-xs mb-1">
                <span className={theme.textSecondary}>Utilização</span>
                <span className={theme.textSecondary}>{Math.round(member.percentUsed)}%</span>
              </div>
              <Progress value={member.percentUsed} className={cn("h-2.5", isDark ? "bg-white/10" : "")} />
            </div>

            {/* Filtered movements */}
            <div>
              <p className={cn("text-sm font-semibold mb-3", theme.textPrimary)}>
                {filter === "advances" ? "Adiantamentos" : filter === "expenses" ? "Despesas" : filter === "history" ? "Histórico de Adiantamentos (3m)" : "Movimentações"} ({filter === "history" ? member.historyAdvances.length : filteredMovements.length})
              </p>
              <div className="space-y-2">
                {filter === "history" ? (
                  (() => {
                    const historyByMonth = member.historyAdvances.reduce((acc, a) => {
                      acc[a.competencia] = (acc[a.competencia] || 0) + Number(a.valor);
                      return acc;
                    }, {} as Record<string, number>);

                    return Object.entries(historyByMonth)
                      .sort(([a], [b]) => b.localeCompare(a))
                      .map(([month, total], idx) => (
                        <div
                          key={`hist-${idx}`}
                          className={cn(
                            "p-3 rounded-lg border",
                            isDark ? "border-white/10 bg-blue-500/5" : "border-border bg-blue-50/50"
                          )}
                        >
                          <div className="flex items-start justify-between">
                            <div className="flex items-start gap-2.5 flex-1 min-w-0">
                              <div className={cn(
                                "p-1.5 rounded-md mt-0.5 shrink-0",
                                isDark ? "bg-blue-500/20" : "bg-blue-100"
                              )}>
                                <ArrowUpRight className={cn("h-3.5 w-3.5", isDark ? "text-blue-400" : "text-blue-600")} />
                              </div>
                              <div className="min-w-0 flex-1">
                                <p className={cn("text-sm font-medium", theme.textPrimary)}>
                                  Total de Adiantamentos
                                </p>
                                <p className={cn("text-xs", theme.textSecondary)}>
                                  Competência: {month}
                                </p>
                              </div>
                            </div>
                            <span className={cn("text-sm font-bold shrink-0 ml-2", isDark ? "text-blue-400" : "text-blue-600")}>
                              +{formatCurrency(total)}
                            </span>
                          </div>
                        </div>
                      ));
                  })()
                ) : (
                  filteredMovements.map((mov) => {

                  const isAdvance = mov.type === "advance";
                  return (
                    <div
                      key={mov.id}
                      className={cn(
                        "p-3 rounded-lg border",
                        isDark ? "border-white/10" : "border-border",
                        isAdvance
                          ? (isDark ? "bg-blue-500/5" : "bg-blue-50/50")
                          : (isDark ? "bg-red-500/5" : "bg-red-50/50")
                      )}
                    >
                      <div className="flex items-start justify-between">
                        <div className="flex items-start gap-2.5 flex-1 min-w-0">
                          <div className={cn(
                            "p-1.5 rounded-md mt-0.5 shrink-0",
                            isAdvance
                              ? (isDark ? "bg-blue-500/20" : "bg-blue-100")
                              : (isDark ? "bg-red-500/20" : "bg-red-100")
                          )}>
                            {isAdvance
                              ? <ArrowUpRight className={cn("h-3.5 w-3.5", isDark ? "text-blue-400" : "text-blue-600")} />
                              : <Receipt className={cn("h-3.5 w-3.5", isDark ? "text-red-400" : "text-red-600")} />
                            }
                          </div>
                          <div className="min-w-0 flex-1">
                            <p className={cn("text-sm font-medium", theme.textPrimary)}>
                              {mov.descricao || (isAdvance ? "Adiantamento" : "Despesa")}
                            </p>
                            <div className="flex items-center gap-2 mt-0.5">
                              <p className={cn("text-xs", theme.textSecondary)}>
                                {formatDate(mov.date)}
                              </p>
                              <Badge variant={isAdvance ? "secondary" : "outline"} className="text-[9px] h-4">
                                {isAdvance ? "Adiantamento" : (
                                  (mov as MemberExpense).status === "aprovado" ? "Aprovado"
                                  : (mov as MemberExpense).status === "rejeitado" ? "Rejeitado"
                                  : "Pendente"
                                )}
                              </Badge>
                            </div>
                            {!isAdvance && (mov as MemberExpense).observacao && (
                              <p className={cn("text-[11px] mt-1", theme.textSecondary)}>
                                {(mov as MemberExpense).observacao}
                              </p>
                            )}
                          </div>
                        </div>
                        <span className={cn(
                          "text-sm font-bold shrink-0 ml-2",
                          isAdvance
                            ? (isDark ? "text-blue-400" : "text-blue-600")
                            : (isDark ? "text-red-400" : "text-red-600")
                        )}>
                          {isAdvance ? "+" : "-"}{formatCurrency(Number(mov.valor))}
                        </span>
                      </div>
                    </div>
                  );
                })
                )}
                {filteredMovements.length === 0 && (
                  <p className={cn("text-sm text-center py-6", theme.textSecondary)}>
                    Nenhuma movimentação encontrada
                  </p>
                )}
              </div>
            </div>
          </div>
        </ScrollArea>
      </SheetContent>
    </Sheet>
  );
}

export default function EmployeeAdvancesPanel({ companyId, periodStart, periodEnd }: EmployeeAdvancesPanelProps) {
  const { isDark, theme } = useClientThemeClasses();
  const { t } = useLanguage();
  const [expandedMemberId, setExpandedMemberId] = useState<string | null>(null);
  const [sheetMember, setSheetMember] = useState<MemberDataItem | null>(null);
  const [activeFilter, setActiveFilter] = usePersistentFilter<"all" | "advances" | "expenses" | "history">("EmployeeAdvancesPanel:activeFilter", "all");
  const competencia = format(periodStart, "yyyy-MM");
  const last3Months = useMemo(() => {
    return [
      subMonths(periodStart, 1),
      subMonths(periodStart, 2),
      subMonths(periodStart, 3),
    ].map(d => format(d, "yyyy-MM"));
  }, [periodStart]);

  const startDate = format(startOfMonth(periodStart), "yyyy-MM-dd");
  const endDate = format(endOfMonth(periodEnd), "yyyy-MM-dd");

  const { data: members = [] } = useQuery({
    queryKey: ["employee-advances-members", companyId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("company_members")
        .select("id, nome, funcao")
        .eq("company_id", companyId)
        .eq("status", "ativo");
      if (error) throw error;
      return (data || []) as MemberInfo[];
    },
  });

  const { data: advances = [] } = useQuery({
    queryKey: ["employee-advances-transactions", companyId, competencia],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("company_financial_transactions")
        .select("id, member_id, valor, descricao, data_vencimento")
        .eq("company_id", companyId)
        .eq("competencia", competencia)
        .not("member_id", "is", null);
      if (error) throw error;
      return (data || []) as MemberAdvance[];
    },
  });

  const { data: historyAdvances = [] } = useQuery({
    queryKey: ["employee-advances-history", companyId, last3Months, competencia],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("company_financial_transactions")
        .select("member_id, valor, competencia")
        .eq("company_id", companyId)
        .in("competencia", [...last3Months, competencia])
        .not("member_id", "is", null);
      if (error) throw error;
      return data || [];
    },
  });

  const { data: expenses = [] } = useQuery({
    queryKey: ["employee-advances-expenses", companyId, startDate, endDate],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("employee_expenses")
        .select("id, member_id, valor, descricao, data_despesa, status, observacao")
        .eq("company_id", companyId)
        .gte("data_despesa", startDate)
        .lte("data_despesa", endDate);
      if (error) throw error;
      return (data || []) as MemberExpense[];
    },
  });

  const memberData: MemberDataItem[] = members.map((m) => {
    const memberAdvances = advances.filter((a) => a.member_id === m.id);
    const memberExpenses = expenses.filter((e) => e.member_id === m.id);
    const totalAdiantado = memberAdvances.reduce((sum, a) => sum + Number(a.valor), 0);
    const totalGasto = memberExpenses.reduce((sum, e) => sum + Number(e.valor), 0);
    const saldo = totalAdiantado - totalGasto;
    const percentUsed = totalAdiantado > 0 ? Math.min((totalGasto / totalAdiantado) * 100, 100) : 0;
    
    // Calculate 3-month average + current month (total 4)
    const memberHistory = historyAdvances.filter(a => a.member_id === m.id);
    
    // Group history by month to find the maximum monthly total
    const historyByMonth = memberHistory.reduce((acc, a) => {
      acc[a.competencia] = (acc[a.competencia] || 0) + Number(a.valor);
      return acc;
    }, {} as Record<string, number>);
    
    const monthlyValues = Object.values(historyByMonth);
    const totalHistory = memberHistory.reduce((sum, a) => sum + Number(a.valor), 0);
    const avgAdvance4Months = totalHistory / 4;
    const maxAdvanceMonth = monthlyValues.length > 0 ? Math.max(...monthlyValues) : 0;

    return { 
      ...m, 
      totalAdiantado, 
      totalGasto, 
      saldo, 
      percentUsed, 
      avgAdvance3Months: avgAdvance4Months, 
      maxAdvanceMonth,
      memberAdvances, 
      memberExpenses, 
      historyAdvances: memberHistory 
    };
  }).filter((m) => m.totalAdiantado > 0 || m.totalGasto > 0);

  const totalAdiantado = memberData.reduce((s, m) => s + m.totalAdiantado, 0);
  const totalGasto = memberData.reduce((s, m) => s + m.totalGasto, 0);
  const totalSaldo = totalAdiantado - totalGasto;

  if (memberData.length === 0) return null;

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-3">
        <div className={cn("p-2 rounded-lg", isDark ? "bg-orange-500/20" : "bg-orange-50")}>
          <Users className={cn("h-4 w-4", isDark ? "text-orange-400" : "text-orange-600")} />
        </div>
        <p className={cn("text-base font-semibold", theme.textPrimary)}>
          {t.employeeAdvances}
        </p>
      </div>

      {/* Summary cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <Card className={cn(theme.cardClass)}>
          <CardContent className="p-3 text-center">
            <Wallet className={cn("h-4 w-4 mx-auto mb-1", isDark ? "text-blue-400" : "text-blue-600")} />
            <p className={cn("text-[10px]", theme.textSecondary)}>{t.advanced}</p>
            <p className={cn("text-sm font-bold", isDark ? "text-blue-400" : "text-blue-600")}>
              {formatCurrency(totalAdiantado)}
            </p>
          </CardContent>
        </Card>
        <Card className={cn(theme.cardClass)}>
          <CardContent className="p-3 text-center">
            <TrendingDown className={cn("h-4 w-4 mx-auto mb-1", isDark ? "text-red-400" : "text-red-600")} />
            <p className={cn("text-[10px]", theme.textSecondary)}>{t.spent}</p>
            <p className={cn("text-sm font-bold", isDark ? "text-red-400" : "text-red-600")}>
              {formatCurrency(totalGasto)}
            </p>
          </CardContent>
        </Card>
        <Card className={cn(theme.cardClass)}>
          <CardContent className="p-3 text-center">
            {totalSaldo < 0 ? (
              <AlertTriangle className={cn("h-4 w-4 mx-auto mb-1", isDark ? "text-amber-400" : "text-amber-600")} />
            ) : (
              <Wallet className={cn("h-4 w-4 mx-auto mb-1", isDark ? "text-green-400" : "text-green-600")} />
            )}
            <p className={cn("text-[10px]", theme.textSecondary)}>{t.balance}</p>
            <p className={cn(
              "text-sm font-bold",
              totalSaldo >= 0
                ? isDark ? "text-green-400" : "text-green-600"
                : isDark ? "text-red-400" : "text-red-600"
            )}>
              {formatCurrency(totalSaldo)}
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Per-employee breakdown */}
      <div className="space-y-2">
        {memberData.map((m) => {
          const isExpanded = expandedMemberId === m.id;
          return (
            <div
              key={m.id}
              className={cn(
                "rounded-lg border transition-all",
                isDark ? "bg-white/5 border-white/10" : "bg-muted/30 border-border"
              )}
            >
              <div
                className="p-3 cursor-pointer"
                onClick={() => setExpandedMemberId(isExpanded ? null : m.id)}
              >
                <div className="flex items-center justify-between mb-2">
                  <div>
                    <p className={cn("text-sm font-medium", theme.textPrimary)}>{m.nome}</p>
                    {m.funcao && (
                      <p className={cn("text-[10px]", theme.textSecondary)}>{m.funcao}</p>
                    )}
                  </div>
                  <div className="flex items-center gap-2">
                    <Button
                      variant="outline"
                      size="sm"
                      className={cn(
                        "h-6 px-2 text-[10px] font-semibold",
                        isDark
                          ? "bg-blue-600 hover:bg-blue-500 text-white border-blue-500"
                          : "bg-primary text-primary-foreground hover:bg-primary/90 border-primary"
                      )}
                      onClick={(e) => {
                        e.stopPropagation();
                        setSheetMember(m);
                      }}
                    >
                      <ExternalLink className="h-3 w-3 mr-1" />
                      Detalhes
                    </Button>
                    <Badge
                      variant={m.saldo < 0 ? "destructive" : "secondary"}
                      className="text-[10px]"
                    >
                      {m.saldo < 0 ? t.exceeded : t.withinLimit}
                    </Badge>
                    {isExpanded ? (
                      <ChevronUp className={cn("h-4 w-4", theme.textSecondary)} />
                    ) : (
                      <ChevronDown className={cn("h-4 w-4", theme.textSecondary)} />
                    )}
                  </div>
                </div>

                <Progress
                  value={m.percentUsed}
                  className={cn("h-2 mb-2", isDark ? "bg-white/10" : "")}
                />

                <div className="grid grid-cols-2 md:grid-cols-5 gap-y-2 text-[11px]">
                  <span className={theme.textSecondary}>
                    {t.advanced}: <span className={cn("font-semibold", isDark ? "text-blue-400" : "text-blue-600")}>
                      {formatCurrency(m.totalAdiantado)}
                    </span>
                  </span>
                  <span 
                    className={cn(theme.textSecondary, "cursor-pointer hover:underline")}
                    onClick={(e) => {
                      e.stopPropagation();
                      setSheetMember(m);
                      setActiveFilter("history");
                    }}
                  >
                    Média (3m): <span className={cn("font-semibold", isDark ? "text-orange-400" : "text-orange-600")}>
                      {formatCurrency(m.avgAdvance3Months)}
                    </span>
                  </span>
                  <span className={theme.textSecondary}>
                    Maior Valor: <span className={cn("font-semibold", isDark ? "text-emerald-400" : "text-emerald-600")}>
                      {formatCurrency(m.maxAdvanceMonth)}
                    </span>
                  </span>
                  <span className={theme.textSecondary}>
                    {t.spent}: <span className={cn("font-semibold", isDark ? "text-red-400" : "text-red-600")}>
                      {formatCurrency(m.totalGasto)}
                    </span>
                  </span>
                  <span className={theme.textSecondary}>
                    {t.balance}: <span className={cn(
                      "font-semibold",
                      m.saldo >= 0
                        ? isDark ? "text-green-400" : "text-green-600"
                        : isDark ? "text-red-400" : "text-red-600"
                    )}>
                      {formatCurrency(m.saldo)}
                    </span>
                  </span>
                </div>
              </div>

              {/* Expanded detail */}
              {isExpanded && (
                <div className={cn(
                  "px-3 pb-3 space-y-3 border-t",
                  isDark ? "border-white/10" : "border-border"
                )}>
                  {m.memberAdvances.length > 0 && (
                    <div className="pt-3">
                      <p className={cn("text-xs font-semibold mb-2 flex items-center gap-1.5", isDark ? "text-blue-400" : "text-blue-600")}>
                        <ArrowUpRight className="h-3.5 w-3.5" />
                        Adiantamentos ({m.memberAdvances.length})
                      </p>
                      <div className="space-y-1.5">
                        {m.memberAdvances.map((adv) => (
                          <div
                            key={adv.id}
                            className={cn(
                              "flex items-center justify-between p-2 rounded-md text-xs",
                              isDark ? "bg-blue-500/10" : "bg-blue-50"
                            )}
                          >
                            <div className="flex-1 min-w-0">
                              <p className={cn("font-medium truncate", theme.textPrimary)}>
                                {adv.descricao || "Adiantamento"}
                              </p>
                              <p className={cn("text-[10px]", theme.textSecondary)}>
                                {formatDate(adv.data_vencimento)}
                              </p>
                            </div>
                            <span className={cn("font-bold shrink-0 ml-2", isDark ? "text-blue-400" : "text-blue-600")}>
                              {formatCurrency(Number(adv.valor))}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {m.memberExpenses.length > 0 && (
                    <div>
                      <p className={cn("text-xs font-semibold mb-2 flex items-center gap-1.5", isDark ? "text-red-400" : "text-red-600")}>
                        <Receipt className="h-3.5 w-3.5" />
                        Despesas Lançadas ({m.memberExpenses.length})
                      </p>
                      <div className="space-y-1.5">
                        {m.memberExpenses.map((exp) => (
                          <div
                            key={exp.id}
                            className={cn(
                              "flex items-center justify-between p-2 rounded-md text-xs",
                              isDark ? "bg-red-500/10" : "bg-red-50"
                            )}
                          >
                            <div className="flex-1 min-w-0">
                              <p className={cn("font-medium truncate", theme.textPrimary)}>
                                {exp.descricao}
                              </p>
                              <div className="flex items-center gap-2">
                                <p className={cn("text-[10px]", theme.textSecondary)}>
                                  {formatDate(exp.data_despesa)}
                                </p>
                                <Badge variant="outline" className="text-[9px] h-4">
                                  {exp.status === "aprovado" ? "Aprovado" : exp.status === "rejeitado" ? "Rejeitado" : "Pendente"}
                                </Badge>
                              </div>
                            </div>
                            <span className={cn("font-bold shrink-0 ml-2", isDark ? "text-red-400" : "text-red-600")}>
                              -{formatCurrency(Number(exp.valor))}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {m.memberAdvances.length === 0 && m.memberExpenses.length === 0 && (
                    <p className={cn("text-xs text-center py-2", theme.textSecondary)}>
                      Nenhuma movimentação encontrada
                    </p>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Detail Sheet */}
      <AdvanceDetailSheet
        member={sheetMember}
        open={!!sheetMember}
        onOpenChange={(open) => { if (!open) setSheetMember(null); }}
      />
    </div>
  );
}
