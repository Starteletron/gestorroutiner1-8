import { describe, expect, it } from 'vitest';
import type { LavaJatoOrder } from '@/hooks/useLavaJato';
import { employeeOrderItems, employeeParticipated, employeeOrderCommission } from './payroll-activity';

const order = { washer_employee_id: 'a', washer_commission_amount: 20, lavajato_order_items: [
  { id: 'wash', tipo: 'servico', nome: 'Lavagem' },
  { id: 'stage', tipo: 'servico', executor_employee_id: 'b' },
  { id: 'addon', tipo: 'adicional', executor_employee_id: 'b', executor_commission_amount: 10 },
  { id: 'addon2', tipo: 'adicional', executor_employee_id: 'a', executor_commission_amount: 5 },
] } as LavaJatoOrder;

describe('serviços executados por funcionário', () => {
  it('lista apenas os serviços dele, respeitando o responsável da etapa', () => {
    expect(employeeOrderItems(order, 'a').map(i => i.id)).toEqual(['wash', 'addon2']);
    expect(employeeOrderItems(order, 'b').map(i => i.id)).toEqual(['stage', 'addon']);
  });
  it('inclui funcionário de adicional ou etapa mesmo sem ser lavador e sem comissão', () => {
    expect(employeeParticipated({ ...order, lavajato_order_items: [{ tipo: 'adicional', executor_employee_id: 'b', executor_commission_amount: 0 }] }, 'b')).toBe(true);
    expect(employeeParticipated(order, 'b')).toBe(true);
    expect(employeeParticipated(order, 'c')).toBe(false);
  });
  it('não atribui a comissão de outros funcionários nem duplica a da lavagem', () => {
    expect(employeeOrderCommission(order, 'a')).toBe(25);
    expect(employeeOrderCommission(order, 'b')).toBe(10);
    expect(employeeOrderCommission(order, 'c')).toBe(0);
  });
});