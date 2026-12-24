import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import { salaryPaymentSummary } from "@/lib/payroll-payments";
import type { PayrollEntryRow, PayrollPaymentRow, PayrollWeeklyRow } from "./types";
import type { PayrollBonusRow } from "./usePayrollEmployeeDetail";

const money = (v: number) =>
  new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(Number(v) || 0);
const monthLabel = (ym: string) => ym.split("-").reverse().join("/");
const dayLabel = (d: string | null) => (d ? d.split("-").reverse().join("/") : "—");

interface Props {
  entries: PayrollEntryRow[];
  payments: PayrollPaymentRow[];
  weekly: PayrollWeeklyRow[];
  bonuses: PayrollBonusRow[];
  theme: any;
  dayStart: string;
  dayEnd: string;
  daysValid: boolean;
}

interface TimelineItem {
  key: string;
  date: string;
  title: string;
  detail: string;
  value: number;
  tone: "neutral" | "paid" | "pending" | "discount";
}

export function PayrollHistoricoTab({
  entries,
  payments,
  weekly,
  bonuses,
  theme,
  dayStart,
  dayEnd,
  daysValid,
}: Props) {
  const inRange = (date: string | null) => {
    if (!daysValid) return true;
    if (!date) return false;
    if (dayStart && date < dayStart) return false;
    if (dayEnd && date > dayEnd) return false;
    return true;
  };

  const items: TimelineItem[] = [];

  entries.forEach((e) => {
    const s = salaryPaymentSummary(e.id, Number(e.total) || 0, payments);
    items.push({
      key: `entry-${e.id}`,
      date: `${e.ano_mes}-01`,
      title: `Folha ${monthLabel(e.ano_mes)}`,
      detail: `Salário ${money(e.salario_fixo)} · Comissão ${money(e.comissao)} · Diárias ${money(
        e.diaria_total,
      )} · Benefícios ${money((Number(e.vale_transporte) || 0) + (Number(e.vale_alimentacao) || 0))} · KPI ${money(
        e.kpi_valor,
      )} · Desconto ${money(e.desconto)}${e.desconto_descricao ? ` (${e.desconto_descricao})` : ""}`,
      value: Number(e.total) || 0,
      tone: s.status === "Quitado" ? "paid" : s.status === "Parcial" ? "pending" : "neutral",
    });
  });

  payments.forEach((p) => {
    if (!inRange(p.data_pagamento)) return;
    const entry = entries.find((e) => e.id === p.payroll_entry_id);
    items.push({
      key: `pay-${p.id}`,
      date: p.data_pagamento || "",
      title: `Pagamento${entry ? ` — folha ${monthLabel(entry.ano_mes)}` : ""}`,
      detail: `${p.forma_pagamento || "Forma não informada"}${p.observacao ? ` · ${p.observacao}` : ""}`,
      value: Number(p.valor) || 0,
      tone: "paid",
    });
  });

  bonuses.forEach((b) => {
    const date = b.competencia ? `${b.competencia}-01` : b.created_at?.slice(0, 10) || "";
    if (!inRange(date)) return;
    items.push({
      key: `bonus-${b.id}`,
      date,
      title: b.descricao || "Benefício / ajuste",
      detail: `${b.tipo || "Benefício"}${b.observacao ? ` · ${b.observacao}` : ""}`,
      value: Number(b.valor) || 0,
      tone: "neutral",
    });
  });

  weekly.forEach((w) => {
    if (!inRange(w.week_start)) return;
    items.push({
      key: `week-${w.id}`,
      date: w.week_start,
      title: `Semana ${dayLabel(w.week_start)} a ${dayLabel(w.week_end)}`,
      detail: `Diárias ${money(w.diaria_amount)} · Comissão ${money(w.commission_amount)} · Extra ${money(
        w.extra_amount,
      )} · Desconto ${money(w.discount_amount)}${w.notes ? ` · ${w.notes}` : ""}`,
      value: Number(w.total_amount) || 0,
      tone: w.status === "pago" ? "paid" : "pending",
    });
  });

  items.sort((a, b) => b.date.localeCompare(a.date));

  if (!items.length) {
    return (
      <p className={cn("text-sm", theme.textSecondary)}>
        Nenhum registro financeiro encontrado para o período selecionado.
      </p>
    );
  }

  return (
    <div className="space-y-2">
      <p className={cn("text-xs", theme.textSecondary)}>
        Histórico financeiro do funcionário: folhas, comissões, diárias, benefícios, descontos e
        pagamentos. Use as competências e as datas no Resumo para filtrar.
      </p>
      {items.map((item) => (
        <div
          key={item.key}
          className={cn("rounded-lg border p-3 space-y-1", theme.border, theme.cardBg)}
        >
          <div className="flex justify-between gap-2 text-sm">
            <span className="font-medium">{item.title}</span>
            <span
              className={cn(
                "tabular-nums font-semibold",
                item.tone === "discount" && "text-destructive",
              )}
            >
              {money(item.value)}
            </span>
          </div>
          <p className={cn("text-xs", theme.textSecondary)}>{item.detail}</p>
          <div className="flex items-center gap-2">
            <span className={cn("text-xs", theme.textSecondary)}>{dayLabel(item.date)}</span>
            {item.tone === "paid" && <Badge className={theme.badgePaid}>Pago</Badge>}
            {item.tone === "pending" && <Badge className={theme.badgePending}>Pendente</Badge>}
          </div>
        </div>
      ))}
    </div>
  );
}
