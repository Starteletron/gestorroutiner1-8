import type { LavaJatoOrder } from '@/hooks/useLavaJato';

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