import { useId, useState } from "react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { salaryPaymentSummary } from "@/lib/payroll-payments";
import type { PayrollEntryRow, PayrollPaymentRow, PayrollWeeklyRow } from "./types";

const money = (v: number) =>
  new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(Number(v) || 0);

const MAX_INTERVAL_DAYS = 60;

/** Data de hoje em Brasília no formato YYYY-MM-DD. */
const todayYmd = () => new Date().toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo" });

/** Soma (ou subtrai) dias a uma data YYYY-MM-DD sem sofrer com fuso horário. */
const shiftYmd = (ymd: string, days: number) => {
  const [y, m, d] = ymd.split("-").map(Number);
  const date = new Date(Date.UTC(y, m - 1, d));
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
};

export interface PayrollFilters {
  start: string;
  end: string;
  dayStart: string;
  dayEnd: string;
  setFilter: (key: string, value: string) => void;
  clearDays: () => void;
}

interface Props {
  entries: PayrollEntryRow[];
  payments: PayrollPaymentRow[];
  weekly: PayrollWeeklyRow[];
  filters: PayrollFilters;
  valid: boolean;
  daysValid: boolean;
  theme: any;
  dirty: boolean;
}

export function PayrollSummaryTab({
  entries,
  payments,
  weekly,
  filters,
  valid,
  daysValid,
  theme,
  dirty,
}: Props) {
  const uid = useId();
  const [intervalDays, setIntervalDays] = useState("");
  const composition = entries.reduce(
    (acc, e) => {
      const s = salaryPaymentSummary(e.id, Number(e.total) || 0, payments);
      return {
        salario: acc.salario + (Number(e.salario_fixo) || 0),
        kpi: acc.kpi + (Number(e.kpi_valor) || 0),
        comissao: acc.comissao + (Number(e.comissao) || 0),
        diarias: acc.diarias + (Number(e.diaria_total) || 0),
        beneficios:
          acc.beneficios + (Number(e.vale_transporte) || 0) + (Number(e.vale_alimentacao) || 0),
        descontos: acc.descontos + (Number(e.desconto) || 0),
        total: acc.total + (Number(e.total) || 0),
        pago: acc.pago + s.paid,
        saldo: acc.saldo + s.balance,
      };
    },
    {
      salario: 0,
      kpi: 0,
      comissao: 0,
      diarias: 0,
      beneficios: 0,
      descontos: 0,
      total: 0,
      pago: 0,
      saldo: 0,
    },
  );
  const weeklyTotals = weekly.reduce(
    (acc, w) => ({
      diarias: acc.diarias + (Number(w.diaria_amount) || 0),
      comissao: acc.comissao + (Number(w.commission_amount) || 0),
      total: acc.total + (Number(w.total_amount) || 0),
      pendente: acc.pendente + (w.status === "pago" ? 0 : Number(w.total_amount) || 0),
    }),
    { diarias: 0, comissao: 0, total: 0, pendente: 0 },
  );
  const situacao =
    composition.total <= 0
      ? "Pendente"
      : composition.saldo <= 0
        ? "Quitado"
        : composition.pago > 0
          ? "Parcial"
          : "Pendente";

  const lines: Array<[string, number]> = [
    ["Salário fixo", composition.salario],
    ["Comissões das lavagens", composition.comissao],
    ["Diárias", composition.diarias],
    ["Benefícios", composition.beneficios],
    ["Descontos", -composition.descontos],
    ["KPI / Metas", composition.kpi],
  ];

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-2 gap-3">
        <div>
          <Label htmlFor={`${uid}-start`}>Competência inicial</Label>
          <Input
            id={`${uid}-start`}
            type="month"
            value={filters.start}
            onChange={(e) => filters.setFilter("salarios_inicio", e.target.value)}
            className={theme.selectClass}
          />
        </div>
        <div>
          <Label htmlFor={`${uid}-end`}>Competência final</Label>
          <Input
            id={`${uid}-end`}
            type="month"
            value={filters.end}
            onChange={(e) => filters.setFilter("salarios_fim", e.target.value)}
            className={theme.selectClass}
          />
        </div>
      </div>
      <p className={cn("text-xs", theme.textSecondary)}>
        As competências selecionam os meses da folha. Já pago e saldo consideram todos os pagamentos
        dessas folhas, para não ocultar valores já quitados.
      </p>
      <div className="grid grid-cols-2 gap-3">
        <div>
          <Label htmlFor={`${uid}-day-start`}>Data inicial</Label>
          <Input
            id={`${uid}-day-start`}
            type="date"
            value={filters.dayStart}
            onChange={(e) => {
              const value = e.target.value;
              filters.setFilter("salarios_dia_inicio", value);
              // Mantém o intervalo dentro do limite de 60 dias.
              if (value && filters.dayEnd && filters.dayEnd > shiftYmd(value, MAX_INTERVAL_DAYS - 1)) {
                filters.setFilter("salarios_dia_fim", shiftYmd(value, MAX_INTERVAL_DAYS - 1));
              }
            }}
            className={theme.selectClass}
          />
        </div>
        <div>
          <Label htmlFor={`${uid}-day-end`}>Data final</Label>
          <Input
            id={`${uid}-day-end`}
            type="date"
            value={filters.dayEnd}
            onChange={(e) => {
              const value = e.target.value;
              filters.setFilter("salarios_dia_fim", value);
              // Mantém o intervalo dentro do limite de 60 dias.
              if (value && filters.dayStart && filters.dayStart < shiftYmd(value, -(MAX_INTERVAL_DAYS - 1))) {
                filters.setFilter("salarios_dia_inicio", shiftYmd(value, -(MAX_INTERVAL_DAYS - 1)));
              }
            }}
            className={theme.selectClass}
          />
        </div>
      </div>
      <div className="space-y-2">
        <Label htmlFor={`${uid}-interval`}>Intervalo de dias (até {MAX_INTERVAL_DAYS} dias)</Label>
        <div className="flex flex-wrap items-center gap-2">
          <Input
            id={`${uid}-interval`}
            type="number"
            min={1}
            max={MAX_INTERVAL_DAYS}
            step={1}
            inputMode="numeric"
            placeholder="Ex.: 30"
            value={intervalDays}
            onChange={(e) => setIntervalDays(e.target.value)}
            className={cn("w-24", theme.selectClass)}
          />
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => {
              const n = Math.floor(Number(intervalDays) || 0);
              if (n < 1) return;
              const days = Math.min(MAX_INTERVAL_DAYS, n);
              setIntervalDays(String(days));
              const end = todayYmd();
              filters.setFilter("salarios_dia_inicio", shiftYmd(end, -(days - 1)));
              filters.setFilter("salarios_dia_fim", end);
            }}
          >
            Aplicar intervalo
          </Button>
          {[7, 15, 30, 60].map((d) => (
            <Button
              key={d}
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => {
                setIntervalDays(String(d));
                const end = todayYmd();
                filters.setFilter("salarios_dia_inicio", shiftYmd(end, -(d - 1)));
                filters.setFilter("salarios_dia_fim", end);
              }}
            >
              Últimos {d} dias
            </Button>
          ))}
        </div>
        {filters.dayStart && filters.dayEnd && filters.dayStart <= filters.dayEnd && (
          <p className={cn("text-xs", theme.textSecondary)}>
            Intervalo selecionado:{" "}
            {Math.round(
              (Date.parse(`${filters.dayEnd}T00:00:00Z`) - Date.parse(`${filters.dayStart}T00:00:00Z`)) /
                86400000,
            ) + 1}{" "}
            dia(s) — de {filters.dayStart.split("-").reverse().join("/")} a{" "}
            {filters.dayEnd.split("-").reverse().join("/")}.
          </p>
        )}
      </div>
      <p className={cn("text-xs", theme.textSecondary)}>
        As datas filtram o histórico pela data do pagamento e as lavagens pela conclusão em Brasília,
        incluindo o dia inicial e final. Para consultar um único dia, use a mesma data nos dois
        campos. O intervalo pode ter até {MAX_INTERVAL_DAYS} dias. Sem datas, aparecem todos os
        registros das competências escolhidas.
      </p>
      {(filters.dayStart || filters.dayEnd) && (
        <Button
          variant="ghost"
          size="sm"
          onClick={() => {
            setIntervalDays("");
            filters.clearDays();
          }}
        >
          Limpar filtro de dias
        </Button>
      )}
      {!daysValid && (
        <p role="alert" className="text-destructive">
          Informe datas válidas, com a data inicial anterior ou igual à final.
        </p>
      )}
      {!valid && (
        <p role="alert" className="text-destructive">
          Informe um período válido, com o início anterior ou igual ao fim.
        </p>
      )}
      {dirty && (
        <p className={cn("text-sm", theme.warningText)}>
          Há alterações não salvas. Salve a folha antes de registrar pagamentos; os valores aqui são
          os já salvos.
        </p>
      )}

      <section className="space-y-2">
        <h3 className="font-semibold">Composição da folha</h3>
        <div className={cn("rounded-lg border divide-y", theme.border, theme.cardBg)}>
          {lines.map(([label, value]) => (
            <div key={label} className={cn("flex justify-between px-3 py-2 text-sm", theme.border)}>
              <span className={theme.textSecondary}>{label}</span>
              <span className="font-medium tabular-nums">{money(value)}</span>
            </div>
          ))}
          <div className="flex justify-between px-3 py-2 text-sm font-semibold">
            <span>Total da folha</span>
            <span className="tabular-nums">{money(composition.total)}</span>
          </div>
        </div>
      </section>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
        {[
          ["Total calculado", composition.total],
          ["Total já pago", composition.pago],
          ["Saldo a pagar", composition.saldo],
        ].map(([label, value]) => (
          <div
            key={String(label)}
            className={cn("p-3 rounded-xl sm:rounded-lg border flex sm:block items-center justify-between", theme.border, theme.cardBg)}
          >
            <p className={cn("text-xs", theme.textSecondary)}>{label}</p>
            <p className="font-semibold text-sm sm:mt-1 tabular-nums" data-testid={`salary-${label}`}>
              {money(Number(value))}
            </p>
          </div>
        ))}
      </div>
      <div className="flex items-center gap-2">
        <span className={cn("text-sm", theme.textSecondary)}>Situação:</span>
        <Badge className={situacao === "Quitado" ? theme.badgePaid : theme.badgePending}>
          {situacao}
        </Badge>
      </div>

      {weekly.length > 0 && (
        <section className="space-y-2">
          <h3 className="font-semibold">Lançamentos semanais (RH)</h3>
          <p className={cn("text-xs", theme.textSecondary)}>
            Diárias e comissões registradas na aba Salários semanais, fora da folha mensal.
          </p>
          <div className={cn("rounded-lg border divide-y", theme.border, theme.cardBg)}>
            <div className="flex justify-between px-3 py-2 text-sm">
              <span className={theme.textSecondary}>Diárias</span>
              <span className="tabular-nums">{money(weeklyTotals.diarias)}</span>
            </div>
            <div className="flex justify-between px-3 py-2 text-sm">
              <span className={theme.textSecondary}>Comissões</span>
              <span className="tabular-nums">{money(weeklyTotals.comissao)}</span>
            </div>
            <div className="flex justify-between px-3 py-2 text-sm font-semibold">
              <span>Total semanal</span>
              <span className="tabular-nums">{money(weeklyTotals.total)}</span>
            </div>
            <div className="flex justify-between px-3 py-2 text-sm">
              <span className={theme.textSecondary}>Pendente de pagamento</span>
              <span className="tabular-nums">{money(weeklyTotals.pendente)}</span>
            </div>
          </div>
        </section>
      )}
    </div>
  );
}
