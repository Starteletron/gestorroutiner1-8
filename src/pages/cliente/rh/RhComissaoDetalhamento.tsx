import { useMemo, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useClient } from "@/contexts/ClientContext";
import { useClientThemeClasses } from "@/hooks/useClientThemeClasses";
import { usePersistentFilter } from "@/hooks/usePersistentFilter";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  ArrowLeft,
  Search,
  Loader2,
  ReceiptText,
  Droplets,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  X,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { formatOrderNumber, type LavaJatoOrder } from "@/hooks/useLavaJato";
import {
  employeeOrderCommission,
  employeeOrderItems,
  employeeParticipated,
} from "@/lib/payroll-activity";
import type { PayrollWeeklyRow } from "@/components/app/dp/payroll/types";

const money = (v: unknown) =>
  new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(Number(v) || 0);

const dateTime = (v?: string | null) =>
  v
    ? new Date(v).toLocaleString("pt-BR", {
        timeZone: "America/Sao_Paulo",
        day: "2-digit",
        month: "2-digit",
        hour: "2-digit",
        minute: "2-digit",
      })
    : "—";

const dateOnly = (v?: string | null) => (v ? v.split("-").reverse().join("/") : "—");

const normalize = (value: string) =>
  (value || "")
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase()
    .trim();

function nextMonthStart(ym: string) {
  const [y, m] = ym.split("-").map(Number);
  const year = m === 12 ? y + 1 : y;
  const month = m === 12 ? 1 : m + 1;
  return `${year}-${String(month).padStart(2, "0")}-01`;
}

function shiftMonth(ym: string, delta: number) {
  const [y, m] = ym.split("-").map(Number);
  const d = new Date(y, m - 1 + delta, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}

export default function RhComissaoDetalhamento() {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const { selectedCompany } = useClient();
  const { isDark } = useClientThemeClasses();
  const companyId = selectedCompany?.id || "";

  const employeeId = params.get("employeeId") || "";
  const monthParam = params.get("month") || "";
  const [month, setMonth] = useState(
    /^\d{4}-\d{2}$/.test(monthParam) ? monthParam : new Date().toISOString().substring(0, 7),
  );
  const [search, setSearch] = usePersistentFilter("RhComissaoDetalhamento:search", "");

  const { data: employee } = useQuery({
    queryKey: ["payroll-commission-employee", employeeId],
    enabled: !!employeeId,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("employees")
        .select("id, nome, cargo, departamento")
        .eq("id", employeeId)
        .maybeSingle();
      if (error) throw error;
      return data;
    },
  });

  const { data: entry } = useQuery({
    queryKey: ["payroll-commission-entry", companyId, employeeId, month],
    enabled: !!companyId && !!employeeId && !!month,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("payroll_entries")
        .select("id, comissao")
        .eq("company_id", companyId)
        .eq("employee_id", employeeId)
        .eq("ano_mes", month)
        .maybeSingle();
      if (error) throw error;
      return data;
    },
  });

  const query = useQuery({
    queryKey: ["payroll-commission-breakdown", companyId, employeeId, month],
    enabled: !!companyId && !!employeeId && !!month,
    retry: 1,
    queryFn: async () => {
      const next = nextMonthStart(month);
      const orders: LavaJatoOrder[] = [];
      for (let offset = 0; ; offset += 500) {
        const { data, error } = await (supabase as any)
          .from("lavajato_orders")
          .select("*, lavajato_order_items(*)")
          .eq("company_id", companyId)
          .in("status", ["aguardando_retirada", "finalizada"])
          .gte("fim_at", `${month}-01T00:00:00-03:00`)
          .lt("fim_at", `${next}T00:00:00-03:00`)
          .order("fim_at", { ascending: false })
          .order("id")
          .range(offset, offset + 499);
        if (error) throw error;
        orders.push(
          ...((data || []) as LavaJatoOrder[]).filter((o) => employeeParticipated(o, employeeId)),
        );
        if (!data || data.length < 500) break;
      }

      let weekly: PayrollWeeklyRow[] = [];
      try {
        const { data, error } = await (supabase as any)
          .from("rh_weekly_payments")
          .select(
            "id,week_start,week_end,diaria_days,diaria_amount,commission_amount,extra_amount,discount_amount,total_amount,status,paid_at,payment_method,notes",
          )
          .eq("company_id", companyId)
          .eq("employee_id", employeeId)
          .gte("week_start", `${month}-01`)
          .lt("week_start", next)
          .order("week_start", { ascending: false });
        if (error) throw error;
        weekly = ((data || []) as PayrollWeeklyRow[]).filter(
          (w) => Number(w.commission_amount) > 0,
        );
      } catch (err) {
        console.warn("[payroll-commission] falha ao carregar comissões semanais:", err);
      }

      return { orders, weekly };
    },
  });

  const orders = query.data?.orders || [];
  const weekly = query.data?.weekly || [];
  const entryCommission = Number(entry?.comissao) || 0;
  const ordersTotal = orders.reduce((sum, o) => sum + employeeOrderCommission(o, employeeId), 0);
  const weeklyTotal = weekly.reduce((sum, w) => sum + (Number(w.commission_amount) || 0), 0);
  const monthLabel = month.split("-").reverse().join("/");

  const term = normalize(search);

  const filteredOrders = useMemo(() => {
    if (!term) return orders;
    return orders.filter((order) => {
      const items = employeeOrderItems(order, employeeId);
      const haystack = normalize(
        [
          formatOrderNumber(order.numero),
          order.placa,
          order.cliente_nome,
          dateTime(order.fim_at),
          ...items.map((i) => i.nome || ""),
        ]
          .filter(Boolean)
          .join(" "),
      );
      return haystack.includes(term);
    });
  }, [orders, term, employeeId]);

  const filteredWeekly = useMemo(() => {
    if (!term) return weekly;
    return weekly.filter((w) => {
      const haystack = normalize(
        [
          `semana ${dateOnly(w.week_start)} a ${dateOnly(w.week_end)}`,
          w.status === "pago" ? "pago" : "pendente",
          w.notes || "",
          w.payment_method || "",
        ].join(" "),
      );
      return haystack.includes(term);
    });
  }, [weekly, term]);

  const labelCls = cn(
    "text-[10px] font-semibold uppercase tracking-wide",
    isDark ? "text-white/50" : "text-slate-500",
  );
  const cardCls = cn(
    "rounded-xl border p-3",
    isDark ? "border-white/10 bg-white/[0.03]" : "border-slate-200 bg-slate-50/70",
  );
  const rowCls = cn(
    "rounded-lg border px-3 py-2",
    isDark ? "border-white/10 bg-white/[0.02]" : "border-slate-200 bg-white",
  );
  const inputCls = cn(
    "h-10 rounded-lg",
    isDark && "bg-white/5 border-white/10 text-white",
  );

  const employeeName = employee?.nome || "Funcionário";
  const employeeSub = [employee?.cargo, employee?.departamento].filter(Boolean).join(" · ");

  return (
    <div className="space-y-4">
      {/* Cabeçalho */}
      <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
        <div className="flex items-start gap-3 min-w-0">
          <Button
            variant="outline"
            size="icon"
            className="h-10 w-10 rounded-lg shrink-0"
            onClick={() => navigate("/cliente/rh/salarios/folha")}
            title="Voltar para a Folha mensal"
          >
            <ArrowLeft className="h-4 w-4" />
          </Button>
          <div className="min-w-0">
            <h1
              className={cn(
                "text-lg md:text-xl font-bold flex items-center gap-2",
                isDark ? "text-white" : "text-slate-900",
              )}
            >
              <ReceiptText className="h-5 w-5 text-blue-600 shrink-0" />
              Detalhamento da comissão
            </h1>
            <p className={cn("text-sm truncate", isDark ? "text-white/60" : "text-slate-500")}>
              {employeeName}
              {employeeSub ? ` · ${employeeSub}` : ""} · {monthLabel}
            </p>
          </div>
        </div>
      </div>

      {!employeeId || !companyId ? (
        <div
          className={cn(
            "rounded-xl border border-dashed p-6 text-center text-sm",
            isDark ? "border-white/10 text-white/60" : "border-slate-200 text-slate-500",
          )}
        >
          Selecione um funcionário na Folha mensal para ver o detalhamento da comissão.
        </div>
      ) : (
        <>
          {/* Filtros */}
          <div className="flex flex-col gap-3 md:flex-row md:items-end">
            <div className="space-y-1 md:w-56">
              <label className={labelCls}>Mês de referência</label>
              <div className="flex items-center gap-1.5">
                <Button
                  variant="outline"
                  size="icon"
                  className="h-10 w-10 rounded-lg shrink-0"
                  onClick={() => setMonth((m) => shiftMonth(m, -1))}
                  title="Mês anterior"
                >
                  <ChevronLeft className="h-4 w-4" />
                </Button>
                <Input
                  type="month"
                  value={month}
                  onChange={(e) => {
                    if (e.target.value) setMonth(e.target.value);
                  }}
                  className={cn(inputCls, "flex-1")}
                />
                <Button
                  variant="outline"
                  size="icon"
                  className="h-10 w-10 rounded-lg shrink-0"
                  onClick={() => setMonth((m) => shiftMonth(m, 1))}
                  title="Próximo mês"
                >
                  <ChevronRight className="h-4 w-4" />
                </Button>
              </div>
            </div>
            <div className="space-y-1 flex-1 md:max-w-md">
              <label className={labelCls}>Pesquisar</label>
              <div className="relative">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                <Input
                  placeholder="Buscar por nº da lavagem, placa, cliente, item, semana..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  className={cn(inputCls, "pl-9 pr-9")}
                />
                {search && (
                  <button
                    type="button"
                    onClick={() => setSearch("")}
                    aria-label="Limpar pesquisa"
                    className="absolute right-2 top-1/2 -translate-y-1/2 p-1 rounded-md text-muted-foreground hover:text-foreground"
                  >
                    <X className="h-4 w-4" />
                  </button>
                )}
              </div>
            </div>
          </div>

          {/* Resumo */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 md:gap-3">
            <div
              className={cn(
                "rounded-xl border p-3",
                isDark ? "border-blue-500/20 bg-blue-500/10" : "border-blue-100 bg-blue-50",
              )}
            >
              <p className={labelCls}>Lançado na folha</p>
              <p
                className={cn(
                  "text-lg font-bold tabular-nums",
                  isDark ? "text-blue-400" : "text-blue-700",
                )}
              >
                {money(entryCommission)}
              </p>
            </div>
            <div className={cardCls}>
              <p className={labelCls}>Lavagens do mês</p>
              <p className={cn("text-lg font-bold tabular-nums", isDark ? "text-white" : "text-slate-800")}>
                {money(ordersTotal)}
              </p>
              <p className={cn("text-[11px]", isDark ? "text-white/45" : "text-slate-500")}>
                {orders.length} lavagem(ns)
              </p>
            </div>
            <div className={cardCls}>
              <p className={labelCls}>Comissões semanais</p>
              <p className={cn("text-lg font-bold tabular-nums", isDark ? "text-white" : "text-slate-800")}>
                {money(weeklyTotal)}
              </p>
              <p className={cn("text-[11px]", isDark ? "text-white/45" : "text-slate-500")}>
                {weekly.length} semana(s)
              </p>
            </div>
          </div>

          {query.isPending ? (
            <div className="flex items-center justify-center gap-2 py-12 text-sm text-muted-foreground">
              <Loader2 className="h-4 w-4 animate-spin" /> Carregando detalhamento...
            </div>
          ) : query.isError ? (
            <p className="text-sm text-destructive py-4">
              Não foi possível carregar o detalhamento da comissão. Tente novamente.
            </p>
          ) : (
            <Tabs defaultValue="lavagens" className="space-y-3">
              <TabsList className="h-auto p-1 rounded-xl">
                <TabsTrigger value="lavagens" className="rounded-lg gap-1.5 text-xs sm:text-sm">
                  <Droplets className="h-3.5 w-3.5" />
                  Por lavagem
                  <span className="ml-1 text-[11px] opacity-70">({filteredOrders.length})</span>
                </TabsTrigger>
                <TabsTrigger value="semanais" className="rounded-lg gap-1.5 text-xs sm:text-sm">
                  <CalendarDays className="h-3.5 w-3.5" />
                  Comissões semanais
                  <span className="ml-1 text-[11px] opacity-70">({filteredWeekly.length})</span>
                </TabsTrigger>
              </TabsList>

              <TabsContent value="lavagens" className="mt-0">
                {!filteredOrders.length ? (
                  <div
                    className={cn(
                      "rounded-xl border border-dashed p-6 text-center text-sm",
                      isDark ? "border-white/10 text-white/50" : "border-slate-200 text-slate-500",
                    )}
                  >
                    {orders.length
                      ? `Nenhuma lavagem encontrada para "${search}".`
                      : `Nenhuma lavagem concluída com participação deste funcionário em ${monthLabel}.`}
                  </div>
                ) : (
                  <div className="space-y-1.5">
                    {filteredOrders.map((order) => {
                      const items = employeeOrderItems(order, employeeId);
                      const commission = employeeOrderCommission(order, employeeId);
                      const isWasher = order.washer_employee_id === employeeId;
                      return (
                        <div key={order.id} className={rowCls}>
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <p
                                className={cn(
                                  "text-sm font-semibold truncate",
                                  isDark ? "text-white" : "text-slate-900",
                                )}
                              >
                                {formatOrderNumber(order.numero)} · {order.placa || "Sem placa"}
                              </p>
                              <p
                                className={cn(
                                  "text-[11px] truncate",
                                  isDark ? "text-white/45" : "text-slate-500",
                                )}
                              >
                                {order.cliente_nome || "Cliente não informado"} · {dateTime(order.fim_at)}
                              </p>
                            </div>
                            <div className="text-right shrink-0">
                              <p
                                className={cn(
                                  "text-sm font-bold tabular-nums",
                                  isDark ? "text-blue-400" : "text-blue-700",
                                )}
                              >
                                {money(commission)}
                              </p>
                              <Badge variant="secondary" className="text-[10px] px-1.5 py-0 mt-0.5">
                                {isWasher ? "Lavador" : "Adicional/etapa"}
                              </Badge>
                            </div>
                          </div>
                          {items.length > 0 && (
                            <ul
                              className={cn(
                                "mt-1.5 pt-1.5 border-t space-y-0.5",
                                isDark ? "border-white/10" : "border-slate-100",
                              )}
                            >
                              {items.map((i) => (
                                <li
                                  key={i.id}
                                  className={cn(
                                    "flex justify-between gap-2 text-[11px]",
                                    isDark ? "text-white/60" : "text-slate-600",
                                  )}
                                >
                                  <span className="truncate">
                                    {i.nome || "Item"} ({i.tipo === "adicional" ? "Adicional" : "Serviço"})
                                  </span>
                                  <span className="tabular-nums shrink-0">
                                    {money(i.executor_commission_amount)}
                                  </span>
                                </li>
                              ))}
                            </ul>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </TabsContent>

              <TabsContent value="semanais" className="mt-0">
                {!filteredWeekly.length ? (
                  <div
                    className={cn(
                      "rounded-xl border border-dashed p-6 text-center text-sm",
                      isDark ? "border-white/10 text-white/50" : "border-slate-200 text-slate-500",
                    )}
                  >
                    {weekly.length
                      ? `Nenhuma comissão semanal encontrada para "${search}".`
                      : `Nenhuma comissão semanal lançada em ${monthLabel}.`}
                  </div>
                ) : (
                  <div className="space-y-1.5">
                    {filteredWeekly.map((w) => (
                      <div key={w.id} className={cn(rowCls, "flex items-center justify-between gap-2")}>
                        <div className="min-w-0">
                          <p
                            className={cn(
                              "text-sm font-medium",
                              isDark ? "text-white" : "text-slate-900",
                            )}
                          >
                            Semana {dateOnly(w.week_start)} a {dateOnly(w.week_end)}
                          </p>
                          <p className={cn("text-[11px]", isDark ? "text-white/45" : "text-slate-500")}>
                            {w.status === "pago" ? "Pago" : "Pendente"}
                            {w.notes ? ` · ${w.notes}` : ""}
                          </p>
                        </div>
                        <span
                          className={cn(
                            "text-sm font-bold tabular-nums shrink-0",
                            isDark ? "text-blue-400" : "text-blue-700",
                          )}
                        >
                          {money(w.commission_amount)}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </TabsContent>
            </Tabs>
          )}
        </>
      )}
    </div>
  );
}
