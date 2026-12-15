import { describe, expect, it } from 'vitest';
import { salaryPaymentError, salaryPaymentSummary } from './payroll-payments';
describe('controle de pagamentos salariais', () => {
  it('soma apenas pagamentos pagos vinculados ao funcionário e mantém o saldo parcial', () => {
    expect(salaryPaymentSummary('a', 2258, [
      { payroll_entry_id: 'a', status: 'pago', valor: 902 },
      { payroll_entry_id: 'a', status: 'pendente', valor: 1356 },
      { payroll_entry_id: 'b', status: 'pago', valor: 408 },
    ])).toEqual({ paid: 902, balance: 1356, status: 'Parcial' });
  });
  it('identifica quitado após vários pagamentos e mantém centavos', () => {
    expect(salaryPaymentSummary('a', 70, [
      { payroll_entry_id: 'a', status: 'pago', valor: 20.1 },
      { payroll_entry_id: 'a', status: 'pago', valor: 49.9 },
    ])).toEqual({ paid: 70, balance: 0, status: 'Quitado' });
    expect(salaryPaymentSummary('a', 70, []).status).toBe('Pendente');
  });
  it('não permite pagamento superior ao saldo nem sem valor, data e forma', () => {
    expect(salaryPaymentError('71', 70, '2026-12-09', 'Dinheiro')).toContain('saldo');
    for (const value of ['0', '-1', 'abc', '1.123']) expect(salaryPaymentError(value, 70, '2026-12-09', 'Dinheiro')).not.toBeNull();
    expect(salaryPaymentError('70', 70, '', 'Dinheiro')).not.toBeNull();
    expect(salaryPaymentError('70', 70, '2026-12-09', '')).not.toBeNull();
    expect(salaryPaymentError('20.1', 70, '2026-12-09', 'Dinheiro')).toBeNull();
  });
});
