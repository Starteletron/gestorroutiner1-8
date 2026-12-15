import type { LavaJatoOrder } from '@/hooks/useLavaJato';

const validDate = (value: string) => /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(`${value}T12:00:00Z`)) && new Date(`${value}T12:00:00Z`).toISOString().slice(0, 10) === value;
export const validDailyRange = (start: string, end: string) =>
  (!start || validDate(start)) && (!end || validDate(end)) && (!start || !end || start <= end);

/** Date-only payments keep their date; washing timestamps use Brasília. Both limits are inclusive. */
export const inDailyRange = (value: string | null | undefined, start: string, end: string) => {
  if (!start && !end) return true;
  if (!value) return false;
  const day = /^\d{4}-\d{2}-\d{2}$/.test(value) ? value :
    Number.isNaN(Date.parse(value)) ? '' : new Date(value).toLocaleDateString('en-CA', { timeZone: 'America/Sao_Paulo' });
  return !!day && (!start || day >= start) && (!end || day <= end);
};

/** An explicit stage executor takes precedence over the order's washer. */
export const employeeOrderItems = (order: LavaJatoOrder, employeeId: string) =>
  (order.lavajato_order_items || []).filter(i =>
    i.executor_employee_id ? i.executor_employee_id === employeeId : i.tipo === 'servico' && order.washer_employee_id === employeeId);

export const employeeParticipated = (order: LavaJatoOrder, employeeId: string) =>
  order.washer_employee_id === employeeId || employeeOrderItems(order, employeeId).length > 0;

/** Match payroll: stored washing commission plus this employee's additional commissions only. */
export const employeeOrderCommission = (order: LavaJatoOrder, employeeId: string) =>
  Math.round(((order.washer_employee_id === employeeId ? Number(order.washer_commission_amount) || 0 : 0) +
    employeeOrderItems(order, employeeId).filter(i => i.tipo === 'adicional').reduce((sum, i) => sum + (Number(i.executor_commission_amount) || 0), 0)) * 100) / 100;