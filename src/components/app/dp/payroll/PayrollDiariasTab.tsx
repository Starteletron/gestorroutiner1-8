import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import type { PayrollEntryRow, PayrollWeeklyRow } from "./types";

const money = (v: number) =>
  new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(Number(v) || 0);

const monthLabel = (ym: string) => ym.split("-").reverse().join("/");
const dayLabel = (d: string) => (d ? d.split("-").reverse().join("/") : "—");

interface Props {
  entries: PayrollEntryRow[];
  weekly: PayrollWeeklyRow[];
  theme: any;
}

export function PayrollDiariasTab({ entries, weekly, theme }: Props) {
  const monthly = entries.filter((e) => (Number(e.diaria_dias) || 0) > 0 || (Number(e.diaria_total) || 0) > 0);
  // Lançamentos semanais que têm comissão (salvos em rh_weekly_payments ou calculados pelas lavagens).
  const weeklyCommissions = weekly.filter((w) => (Number(w.commission_amount) || 0) > 0);
  const totalDias = monthly.reduce((s, e) => s + (Number(e.diaria_dias) || 0), 0);
  const totalValor =
    monthly.reduce((s, e) => s + (Number(e.diaria_total) || 0), 0) +
    weekly.reduce((s, w) => s + (Number(w.diaria_amount) || 0), 0);

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-2">
        <div className={cn("p-3 rounded-lg border", theme.border, theme.cardBg)}>
          <p className={cn("text-xs", theme.textSecondary)}>Diárias na folha mensal</p>
          <p className="font-semibold text-sm mt-1 tabular-nums">{totalDias} dia(s)</p>
        </div>
        <div className={cn("p-3 rounded-lg border", theme.border, theme.cardBg)}>
          <p className={cn("text-xs", theme.textSecondary)}>Valor total de diárias</p>
          <p className="font-semibold text-sm mt-1 tabular-nums">{money(totalValor)}</p>
        </div>
      </div>

      <section className="space-y-2">
        <h3 className="font-semibold">Diárias da folha mensal</h3>
        {!monthly.length ? (
          <p className={cn("text-sm", theme.textSecondary)}>
            Nenhuma diária lançada na folha mensal neste período.
          </p>
        ) : (
          <div className={cn("rounded-lg border overflow-x-auto", theme.border)}>
            <table className="w-full text-sm">
              <thead className={cn("text-xs uppercase", theme.textSecondary)}>
                <tr className={cn("border-b", theme.border)}>
                  <th className="text-left px-3 py-2">Competência</th>
                  <th className="text-left px-3 py-2">Descrição</th>
                  <th className="text-right px-3 py-2">Qtd.</th>
                  <th className="text-right px-3 py-2">Valor unit.</th>
                  <th className="text-right px-3 py-2">Valor total</th>
                </tr>
              </thead>
              <tbody>
                {monthly.map((e) => {
                  const dias = Number(e.diaria_dias) || 0;
                  const total = Number(e.diaria_total) || 0;
                  return (
                    <tr key={e.id} className={cn("border-b last:border-0", theme.border)}>
                      <td className="px-3 py-2 whitespace-nowrap">{monthLabel(e.ano_mes)}</td>
                      <td className="px-3 py-2">Diária por presença</td>
                      <td className="px-3 py-2 text-right tabular-nums">{dias}</td>
                      <td className="px-3 py-2 text-right tabular-nums">
                        {money(dias > 0 ? total / dias : 0)}
                      </td>
                      <td className="px-3 py-2 text-right tabular-nums font-medium">{money(total)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="space-y-2">
        <h3 className="font-semibold">Diárias semanais (RH)</h3>
        {!weekly.length ? (
          <p className={cn("text-sm", theme.textSecondary)}>
            Nenhuma diária semanal registrada neste período.
          </p>
        ) : (
          <div className="space-y-2">
            {weekly.map((w) => (
              <div
                key={w.id}
                className={cn("rounded-lg border p-3 flex items-start justify-between gap-3", theme.border, theme.cardBg)}
              >
                <div className="min-w-0">
                  <p className="text-sm font-medium">
                    Semana {dayLabel(w.week_start)} a {dayLabel(w.week_end)}
                  </p>
                  <p className={cn("text-xs", theme.textSecondary)}>
                    {w.diaria_days} diária(s) · {money(w.diaria_amount)}
                    {w.notes ? ` · ${w.notes}` : ""}
                  </p>
                </div>
                <div className="text-right shrink-0">
                  <p className="text-sm font-semibold tabular-nums">{money(w.diaria_amount)}</p>
                  <Badge className={w.status === "pago" ? theme.badgePaid : theme.badgePending}>
                    {w.status === "pago" ? "Pago" : "Pendente"}
                  </Badge>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      <section className="space-y-2">
        <h3 className="font-semibold">Comissões semanais</h3>
        {!weeklyCommissions.length ? (
          <p className={cn("text-sm", theme.textSecondary)}>
            Nenhuma comissão semanal lançada neste período.
          </p>
        ) : (
          <div className="space-y-2">
            {weeklyCommissions.map((w) => (
              <div
                key={`com-${w.id}`}
                className={cn("rounded-lg border p-3 space-y-1", theme.border, theme.cardBg)}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-sm font-medium">
                      Semana {dayLabel(w.week_start)} a {dayLabel(w.week_end)}
                    </p>
                    <p className={cn("text-xs", theme.textSecondary)}>
                      {w.orders_count != null ? `${w.orders_count} lavagem(ns)` : "Lavagens do período"}
                      {w.services_total != null ? ` · Serviços ${money(w.services_total)}` : ""}
                    </p>
                  </div>
                  <div className="text-right shrink-0">
                    <p className="text-sm font-semibold tabular-nums">{money(w.commission_amount)}</p>
                    <Badge className={w.status === "pago" ? theme.badgePaid : theme.badgePending}>
                      {w.status === "pago" ? "Pago" : "Pendente"}
                    </Badge>
                  </div>
                </div>
                {w.notes ? <p className={cn("text-xs", theme.textSecondary)}>{w.notes}</p> : null}
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
