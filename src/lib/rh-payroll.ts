import { endOfWeek, format, startOfWeek } from "date-fns";

export type RhBeneficiaryType = "lavador" | "vendedor" | "outro";

export interface RhEmployee {
  id: string;
  nome: string;
  cargo?: string | null;
  departamento?: string | null;
  is_seller?: boolean | null;
  tem_diaria?: boolean | null;
  valor_diaria?: number | null;
  diaria_presenca_modo?: string | null;
  user_id?: string | null;
  status?: string | null;
}

export interface RhSalesperson {
  id: string;
  nome: string;
  comissao_percentual?: number | null;
  user_id?: string | null;
  ativo?: boolean | null;
}

export interface RhSale {
  id: string;
  total?: number | null;
  comissao_valor?: number | null;
  salesperson_id?: string | null;
  sold_by?: string | null;
  status?: string | null;
  created_at: string;
  customer_name?: string | null;
}

export interface RhLavaOrder {
  id: string;
  fim_at?: string | null;
  washer_employee_id?: string | null;
  washer_name?: string | null;
  washer_commission_amount?: number | null;
  lavajato_order_items?: Array<{
    tipo?: string | null;
    executor_employee_id?: string | null;
    executor_name?: string | null;
    executor_commission_amount?: number | null;
  }> | null;
}

export interface RhWeeklyPayment {
  id: string;
  company_id: string;
  employee_id: string | null;
  beneficiary_key: string;
  beneficiary_name: string;
  beneficiary_type: RhBeneficiaryType;
  week_start: string;
  week_end: string;
  commission_amount: number;
  diaria_days: number;
  diaria_amount: number;
  extra_amount: number;
  discount_amount: number;
  total_amount: number;
  status: "pendente" | "pago";
  paid_at?: string | null;
  payment_method?: string | null;
  notes?: string | null;
}

export interface RhPayrollRow {
  key: string;
  employeeId: string | null;
  name: string;
  type: RhBeneficiaryType;
  cargo?: string | null;
  commission: number;
  commissionDetail: string;
  salesCount: number;
  washesCount: number;
  diariaDays: number;
  diariaValue: number;
  diariaAmount: number;
  autoDiaria: boolean;
  extra: number;
  discount: number;
  total: number;
  status: "pendente" | "pago";
  paymentId?: string | null;
  paidAt?: string | null;
  paymentMethod?: string | null;
  notes?: string | null;
}

const round2 = (n: number) => Math.round(n * 100) / 100;
const num = (v: unknown) => Number(v) || 0;

const saoPauloDay = (iso: string) =>
  new Date(iso).toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo" });

/** Segunda a domingo da semana da data informada. */
export const weekRange = (date: Date) => {
  const start = startOfWeek(date, { weekStartsOn: 1 });
  const end = endOfWeek(date, { weekStartsOn: 1 });
  return {
    start,
    end,
    startKey: format(start, "yyyy-MM-dd"),
    endKey: format(end, "yyyy-MM-dd"),
  };
};

export const shiftWeek = (date: Date, weeks: number) => {
  const d = new Date(date);
  d.setDate(d.getDate() + weeks * 7);
  return d;
};

export const weekLabel = (start: Date, end: Date) =>
  `${format(start, "dd/MM")} a ${format(end, "dd/MM/yyyy")}`;

const isCanceledSale = (status?: string | null) => {
  const s = (status || "").toLowerCase();
  return s === "cancelado" || s === "cancelada" || s === "cancelled" || s === "canceled";
};

interface Accumulator {
  key: string;
  employeeId: string | null;
  name: string;
  type: RhBeneficiaryType;
  cargo?: string | null;
  commission: number;
  salesCount: number;
  washesCount: number;
  days: Set<string>;
  diariaValue: number;
  autoDiaria: boolean;
  employee?: RhEmployee;
}

/**
 * Monta a folha semanal de diárias e comissões:
 * - Lavadores: comissão das lavagens concluídas + adicionais executados (valores já calculados pelo banco).
 * - Vendedores: comissão das vendas (comissao_valor ou percentual do vendedor sobre o total).
 * - Diária: para quem tem diária no cadastro, conta os dias distintos com atividade na semana.
 */
export const buildWeeklyPayroll = (params: {
  employees: RhEmployee[];
  salespeople: RhSalesperson[];
  sales: RhSale[];
  lavaOrders: RhLavaOrder[];
  payments: RhWeeklyPayment[];
}): RhPayrollRow[] => {
  const { employees, salespeople, sales, lavaOrders, payments } = params;

  const empById = new Map<string, RhEmployee>();
  const empByUserId = new Map<string, RhEmployee>();
  employees.forEach((e) => {
    empById.set(e.id, e);
    if (e.user_id) empByUserId.set(e.user_id, e);
  });
  const spById = new Map<string, RhSalesperson>();
  salespeople.forEach((s) => spById.set(s.id, s));

  const map = new Map<string, Accumulator>();

  const ensureEmployee = (emp: RhEmployee, type: RhBeneficiaryType): Accumulator => {
    const key = `employee:${emp.id}`;
    let acc = map.get(key);
    if (!acc) {
      acc = {
        key,
        employeeId: emp.id,
        name: emp.nome,
        type,
        cargo: emp.cargo || emp.departamento || null,
        commission: 0,
        salesCount: 0,
        washesCount: 0,
        days: new Set<string>(),
        diariaValue: num(emp.valor_diaria),
        autoDiaria: !!emp.tem_diaria && emp.diaria_presenca_modo !== "manual",
        employee: emp,
      };
      map.set(key, acc);
    }
    return acc;
  };

  const ensureSalesperson = (sp: RhSalesperson): Accumulator => {
    const key = `salesperson:${sp.id}`;
    let acc = map.get(key);
    if (!acc) {
      const linkedEmp = sp.user_id ? empByUserId.get(sp.user_id) : undefined;
      acc = {
        key,
        employeeId: linkedEmp?.id || null,
        name: sp.nome,
        type: "vendedor",
        cargo: linkedEmp?.cargo || "Vendedor",
        commission: 0,
        salesCount: 0,
        washesCount: 0,
        days: new Set<string>(),
        diariaValue: num(linkedEmp?.valor_diaria),
        autoDiaria: !!linkedEmp?.tem_diaria && linkedEmp?.diaria_presenca_modo !== "manual",
        employee: linkedEmp,
      };
      map.set(key, acc);
    }
    return acc;
  };

  // Lavagens concluídas: comissão do lavador + adicionais executados
  lavaOrders.forEach((o) => {
    if (!o.fim_at) return;
    const day = saoPauloDay(o.fim_at);
    if (o.washer_employee_id) {
      const emp = empById.get(o.washer_employee_id);
      if (emp) {
        const acc = ensureEmployee(emp, "lavador");
        acc.commission = round2(acc.commission + num(o.washer_commission_amount));
        acc.washesCount += 1;
        acc.days.add(day);
      }
    }
    (o.lavajato_order_items || []).forEach((i) => {
      if (i.tipo !== "adicional" || !i.executor_employee_id) return;
      const emp = empById.get(i.executor_employee_id);
      if (!emp) return;
      const acc = ensureEmployee(emp, "lavador");
      acc.commission = round2(acc.commission + num(i.executor_commission_amount));
      acc.days.add(day);
    });
  });

  // Vendas: comissão do vendedor
  sales.forEach((s) => {
    if (isCanceledSale(s.status)) return;
    const day = saoPauloDay(s.created_at);
    let acc: Accumulator | null = null;
    if (s.salesperson_id && spById.has(s.salesperson_id)) {
      const sp = spById.get(s.salesperson_id)!;
      acc = ensureSalesperson(sp);
      const explicit = num(s.comissao_valor);
      const pct = num(sp.comissao_percentual);
      acc.commission = round2(acc.commission + (explicit > 0 ? explicit : (num(s.total) * pct) / 100));
    } else if (s.sold_by && empByUserId.has(s.sold_by)) {
      const emp = empByUserId.get(s.sold_by)!;
      acc = ensureEmployee(emp, "vendedor");
      acc.commission = round2(acc.commission + num(s.comissao_valor));
    }
    if (acc) {
      acc.salesCount += 1;
      acc.days.add(day);
    }
  });

  const paymentByKey = new Map<string, RhWeeklyPayment>();
  payments.forEach((p) => paymentByKey.set(p.beneficiary_key, p));

  const rows: RhPayrollRow[] = [];
  map.forEach((acc) => {
    const payment = paymentByKey.get(acc.key);
    const autoDays = acc.days.size;
    const diariaDays = payment ? Number(payment.diaria_days) || 0 : acc.autoDiaria ? autoDays : 0;
    const diariaAmount = payment
      ? num(payment.diaria_amount)
      : acc.autoDiaria
        ? round2(autoDays * acc.diariaValue)
        : 0;
    const extra = payment ? num(payment.extra_amount) : 0;
    const discount = payment ? num(payment.discount_amount) : 0;
    const commission = payment ? num(payment.commission_amount) : acc.commission;
    const total = round2(commission + diariaAmount + extra - discount);

    const detailParts: string[] = [];
    if (acc.washesCount > 0) detailParts.push(`${acc.washesCount} lavagem${acc.washesCount !== 1 ? "s" : ""}`);
    if (acc.salesCount > 0) detailParts.push(`${acc.salesCount} venda${acc.salesCount !== 1 ? "s" : ""}`);

    rows.push({
      key: acc.key,
      employeeId: acc.employeeId,
      name: acc.name,
      type: acc.type,
      cargo: acc.cargo,
      commission,
      commissionDetail: detailParts.join(" · ") || "Sem movimento",
      salesCount: acc.salesCount,
      washesCount: acc.washesCount,
      diariaDays,
      diariaValue: acc.diariaValue,
      diariaAmount,
      autoDiaria: acc.autoDiaria,
      extra,
      discount,
      total,
      status: payment?.status === "pago" ? "pago" : "pendente",
      paymentId: payment?.id || null,
      paidAt: payment?.paid_at || null,
      paymentMethod: payment?.payment_method || null,
      notes: payment?.notes || null,
    });
  });

  return rows.sort((a, b) => b.total - a.total || a.name.localeCompare(b.name));
};

export const summarizePayroll = (rows: RhPayrollRow[]) => {
  const totals = rows.reduce(
    (acc, r) => {
      acc.commission += r.commission;
      acc.diaria += r.diariaAmount;
      acc.extra += r.extra;
      acc.discount += r.discount;
      acc.total += r.total;
      if (r.status === "pago") acc.paid += r.total;
      else acc.pending += r.total;
      return acc;
    },
    { commission: 0, diaria: 0, extra: 0, discount: 0, total: 0, paid: 0, pending: 0 }
  );
  return {
    commission: round2(totals.commission),
    diaria: round2(totals.diaria),
    extra: round2(totals.extra),
    discount: round2(totals.discount),
    total: round2(totals.total),
    paid: round2(totals.paid),
    pending: round2(totals.pending),
  };
};

export const formatBRL = (value: number) =>
  new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(value || 0);
