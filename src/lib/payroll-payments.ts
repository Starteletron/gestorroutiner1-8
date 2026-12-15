export interface SalaryPayment {
  payroll_entry_id: string | null;
  status: string;
  valor: number;
}
export function salaryPaymentSummary(entryId: string, total: number, payments: SalaryPayment[]) {
  const paid = Math.round(payments.filter(p => p.payroll_entry_id === entryId && p.status === 'pago').reduce((sum, p) => sum + Number(p.valor), 0) * 100) / 100;
  const balance = Math.round((Number(total) - paid) * 100) / 100;
  return { paid, balance, status: balance <= 0 ? 'Quitado' : paid > 0 ? 'Parcial' : 'Pendente' };
}
export function salaryPaymentError(amount: string, balance: number, date: string, method: string) {
  const value = Number(amount);
  if (!Number.isFinite(value) || value <= 0 || Math.abs(value * 100 - Math.round(value * 100)) > 0.000001) return 'Informe um valor positivo com até duas casas decimais.';
  if (value > balance) return 'O pagamento não pode exceder o saldo restante.';
  if (!date || !method.trim()) return 'Informe data e forma de pagamento.';
  return null;
}
