import type { CommissionOrder } from "@/lib/lavajato-rules";

const round2 = (n: number) => Math.round(n * 100) / 100;
const num = (v: unknown) => Number(v) || 0;

export interface PayrollOrder extends CommissionOrder {
  fim_at?: string | null;
}

export interface LavaJatoPay {
  /** Comissão do mês: lavagens como lavador + adicionais que executou. */
  comissao: number;
  /** Comissão ganha em cada dia trabalhado (data de Brasília da conclusão). */
  porDia: Record<string, number>;
}

const saoPauloDay = (iso: string) => new Date(iso).toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo" });

/**
 * Resume, por funcionário, as comissões já calculadas pelo banco nas lavagens concluídas.
 * Um dia conta como trabalhado quando o funcionário foi o lavador ou fez um adicional numa lavagem concluída nele.
 */
export const lavaJatoPayByEmployee = (orders: PayrollOrder[]): Map<string, LavaJatoPay> => {
  const map = new Map<string, LavaJatoPay>();
  const add = (employeeId: string, day: string, amount: number) => {
    const pay = map.get(employeeId) || { comissao: 0, porDia: {} };
    pay.comissao = round2(pay.comissao + amount);
    pay.porDia[day] = round2((pay.porDia[day] || 0) + amount);
    map.set(employeeId, pay);
  };
  orders.forEach((o) => {
    if (!o.fim_at) return;
    const day = saoPauloDay(o.fim_at);
    if (o.washer_employee_id) add(o.washer_employee_id, day, num(o.washer_commission_amount));
    (o.lavajato_order_items || []).forEach((i) => {
      if (i.tipo === "adicional" && i.executor_employee_id) add(i.executor_employee_id, day, num(i.executor_commission_amount));
    });
  });
  return map;
};

/** Dias que pagam diária no modo "atividade": todo dia com lavagem ou adicional do funcionário, com ou sem comissão. */
export const diariaDays = (porDia: Record<string, number> = {}) => Object.keys(porDia).length;

export const diariaTotal = (dias: unknown, valorDiaria: unknown) => round2(Math.max(0, num(dias)) * Math.max(0, num(valorDiaria)));

export interface PayrollValues {
  salario_fixo?: unknown;
  kpi_porcentagem_alvo?: unknown;
  kpi_alcancado?: unknown;
  comissao?: unknown;
  desconto?: unknown;
  vale_transporte?: unknown;
  vale_alimentacao?: unknown;
  diaria_total?: unknown;
}

export const kpiValue = (e: PayrollValues) => round2(num(e.salario_fixo) * (num(e.kpi_porcentagem_alvo) / 100) * (num(e.kpi_alcancado) / 100));

/** Total da folha: salário + KPI + comissão + diárias + benefícios − desconto. */
export const payrollTotal = (e: PayrollValues) =>
  round2(num(e.salario_fixo) + kpiValue(e) + num(e.comissao) + num(e.diaria_total) + num(e.vale_transporte) + num(e.vale_alimentacao) - num(e.desconto));
