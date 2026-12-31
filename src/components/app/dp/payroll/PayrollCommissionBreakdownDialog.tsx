import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Badge } from "@/components/ui/badge";
import { Loader2, ReceiptText, Droplets, CalendarDays } from "lucide-react";
import { cn } from "@/lib/utils";
import { formatOrderNumber, type LavaJatoOrder } from "@/hooks/useLavaJato";
import {
  employeeOrderCommission,
  employeeOrderItems,
  employeeParticipated,
} from "@/lib/payroll-activity";
import type { PayrollTableEmployee, PayrollWeeklyRow } from "./types";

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

const dateOnly = (v?: string | null) =>
  v ? v.split("-").reverse().join("/") : "—";

function nextMonthStart(ym: string) {
  const [y, m] = ym.split("-").map(Number);
  const year = m === 12 ? y + 1 : y;
  const month = m === 12 ? 1 : m + 1;
  return `${year}-${String(month).padStart(2, "0")}-01`;
}

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  companyId: string;
  employee: PayrollTableEmployee;
  month: string;
  entryCommission: number;
  isDark: boolean;
}

export function PayrollCommissionBreakdownDialog({
  open,
  onOpenChange,
  companyId,
  employee,
  month,
  entryCommission,
  isDark,
}: Props) {
  const query = useQuery({
    queryKey: ["payroll-commission-breakdown", companyId, employee.id, month],
    enabled: open && !!companyId && !!employee.id && !!month,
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
          ...((data || []) as LavaJatoOrder[]).filter((o) => employeeParticipated(o, employee.id)),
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
          .eq("employee_id", employee.id)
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
  const ordersTotal = orders.reduce((sum, o) => sum + employeeOrderCommission(o, employee.id), 0);
  const weeklyTotal = weekly.reduce((sum, w) => sum + (Number(w.commission_amount) || 0), 0);
  const monthLabel = month.split("-").reverse().join("/");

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

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        className={cn(
          "max-w-2xl max-h-[85vh] overflow-y-auto",
          isDark && "bg-[#0a0a0a] border-white/10 text-white",
        )}
      >
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-base">
            <ReceiptText className="h-4 w-4 text-blue-600" />
            Detalhamento da comissão
          </DialogTitle>
          <DialogDescription className={isDark ? "text-white/60" : undefined}>
            {employee.nome} · {monthLabel}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          {/* Resumo */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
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
            <div className="flex items-center justify-center gap-2 py-8 text-sm text-muted-foreground">
              <Loader2 className="h-4 w-4 animate-spin" /> Carregando detalhamento...
            </div>
          ) : query.isError ? (
            <p className="text-sm text-destructive py-4">
              Não foi possível carregar o detalhamento da comissão. Tente novamente.
            </p>
          ) : (
            <>
              {/* Lavagens */}
              <div className="space-y-2">
                <p
                  className={cn(
                    "text-[11px] font-semibold uppercase tracking-wide flex items-center gap-1.5",
                    isDark ? "text-blue-400" : "text-primary",
                  )}
                >
                  <Droplets className="h-3.5 w-3.5" />
                  Comissão por lavagem
                </p>
                {!orders.length ? (
                  <p className={cn("text-sm", isDark ? "text-white/50" : "text-slate-500")}>
                    Nenhuma lavagem concluída com participação deste funcionário em {monthLabel}.
                  </p>
                ) : (
                  <div className="space-y-1.5">
                    {orders.map((order) => {
                      const items = employeeOrderItems(order, employee.id);
                      const commission = employeeOrderCommission(order, employee.id);
                      const isWasher = order.washer_employee_id === employee.id;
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
                              <Badge
                                variant="secondary"
                                className="text-[10px] px-1.5 py-0 mt-0.5"
                              >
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
              </div>

              {/* Comissões semanais */}
              {weekly.length > 0 && (
                <div className="space-y-2">
                  <p
                    className={cn(
                      "text-[11px] font-semibold uppercase tracking-wide flex items-center gap-1.5",
                      isDark ? "text-blue-400" : "text-primary",
                    )}
                  >
                    <CalendarDays className="h-3.5 w-3.5" />
                    Comissões semanais (Diárias e comissões)
                  </p>
                  <div className="space-y-1.5">
                    {weekly.map((w) => (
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
                </div>
              )}
            </>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
