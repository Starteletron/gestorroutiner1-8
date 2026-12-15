import { useId, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { Tables } from '@/integrations/supabase/types';
import { supabase } from '@/integrations/supabase/client';
import { useClient } from '@/contexts/ClientContext';
import { useClientThemeClasses } from '@/hooks/useClientThemeClasses';
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetDescription } from '@/components/ui/sheet';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Loader2, Wallet } from 'lucide-react';
import { toast } from 'sonner';
import { cn } from '@/lib/utils';
import { salaryPaymentSummary, salaryPaymentError } from '@/lib/payroll-payments';
import { resolveStorageUrl } from '@/lib/storage-urls';
import { PayrollEmployeeActivity } from './PayrollEmployeeActivity';
import { inDailyRange, validDailyRange } from '@/lib/payroll-activity';

const currency = (value: number) => new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(value);
const dayLabel = (value: string | null) => value ? value.split('-').reverse().join('/') : 'Data não informada';
type Payment = Pick<Tables<'company_financial_transactions'>, 'id' | 'payroll_entry_id' | 'valor' | 'status' | 'data_pagamento' | 'forma_pagamento' | 'observacao' | 'comprovante_url'>;

export function PayrollPaymentSheet({ companyId, employee, month, dirty, onClose }: {
  companyId: string; employee: { id: string; nome: string }; month: string; dirty: boolean; onClose: () => void;
}) {
  const uid = useId();
  const { isDark, theme } = useClientThemeClasses();
  const { memberWriteModules, permissionsLoading } = useClient();
  const canPay = !permissionsLoading && (memberWriteModules === null || memberWriteModules.some(m => ['rh_salarios', 'financeiro_contas_a_pagar'].includes(m)));
  const [params, setParams] = useSearchParams();
  const start = params.get('salarios_inicio') || month;
  const end = params.get('salarios_fim') || month;
  const dayStart = params.get('salarios_dia_inicio') || '';
  const dayEnd = params.get('salarios_dia_fim') || '';
  const daysValid = validDailyRange(dayStart, dayEnd);
  const valid = /^\d{4}-(0[1-9]|1[0-2])$/.test(start) && /^\d{4}-(0[1-9]|1[0-2])$/.test(end) && start <= end;
  const filter = (key: string, value: string) => setParams(prev => { const next = new URLSearchParams(prev); next.set(key, value); return next; });
  const client = useQueryClient();
  const [entryId, setEntryId] = useState('');
  const [amount, setAmount] = useState('');
  const [date, setDate] = useState(new Date().toLocaleDateString('en-CA'));
  const [method, setMethod] = useState('');
  const [note, setNote] = useState('');
  const operation = useRef<{ signature: string; id: string } | null>(null);
  const query = useQuery({
    queryKey: ['payroll-payment-detail', companyId, employee.id, start, end], enabled: valid,
    queryFn: async () => {
      const entries: Tables<'payroll_entries'>[] = [];
      for (let offset = 0; ; offset += 500) {
        const { data, error } = await supabase.from('payroll_entries').select('*').eq('company_id', companyId).eq('employee_id', employee.id).gte('ano_mes', start).lte('ano_mes', end).order('ano_mes', { ascending: false }).order('id').range(offset, offset + 499);
        if (error) throw error;
        entries.push(...data);
        if (data.length < 500) break;
      }
      const payments: Payment[] = [];
      for (let i = 0; i < entries.length; i += 100) {
        for (let offset = 0; ; offset += 500) {
          const { data, error } = await supabase.from('company_financial_transactions').select('id,payroll_entry_id,valor,status,data_pagamento,forma_pagamento,observacao,comprovante_url').eq('company_id', companyId).in('payroll_entry_id', entries.slice(i, i + 100).map(e => e.id)).eq('status', 'pago').order('data_pagamento', { ascending: false }).order('id').range(offset, offset + 499);
          if (error) throw error;
          payments.push(...data);
          if (data.length < 500) break;
        }
      }
      payments.sort((a, b) => (b.data_pagamento || '').localeCompare(a.data_pagamento || '') || a.id.localeCompare(b.id));
      return { entries, payments };
    },
  });
  const { entries = [], payments = [] } = query.data || {};
  const visiblePayments = daysValid ? payments.filter(p => inDailyRange(p.data_pagamento, dayStart, dayEnd)) : [];
  const selected = entries.find(e => e.id === entryId);
  const balance = selected ? salaryPaymentSummary(selected.id, selected.total, payments).balance : 0;
  const payment = useMutation({
    mutationFn: async () => {
      if (!canPay || dirty) throw new Error('Salve as alterações da folha e confira suas permissões antes de pagar.');
      if (!selected) throw new Error('Escolha uma folha salva.');
      const errorMessage = salaryPaymentError(amount, balance, date, method);
      if (errorMessage) throw new Error(errorMessage);
      const signature = JSON.stringify([entryId, amount, date, method, note]);
      if (operation.current?.signature !== signature) operation.current = { signature, id: crypto.randomUUID() };
      const { error } = await supabase.rpc('record_payroll_payment', { p_entry_id: entryId, p_amount: Number(amount), p_date: date, p_method: method, p_note: note, p_operation_id: operation.current.id });
      if (error) throw error;
    },
    onSuccess: async () => {
      operation.current = null;
      setEntryId(''); setAmount(''); setNote('');
      await client.invalidateQueries({ predicate: q => ['payroll-payment-detail', 'payroll-entries'].includes(String(q.queryKey[0])) || /financ|transact|payable|contas.*pagar|advances/.test(String(q.queryKey[0])) });
      toast.success('Pagamento registrado com sucesso!');
    },
    onError: (error: Error) => toast.error(error.message),
  });
  const totals = entries.reduce((acc, e) => { const s = salaryPaymentSummary(e.id, e.total, payments); return { total: acc.total + Number(e.total), paid: acc.paid + s.paid, balance: acc.balance + s.balance }; }, { total: 0, paid: 0, balance: 0 });
  const viewReceipt = async (path: string) => {
    const url = await resolveStorageUrl(path, 'company-documents');
    if (!/^https?:\/\//i.test(url)) { toast.error('Não foi possível abrir o comprovante.'); return; }
    window.open(url, '_blank', 'noopener,noreferrer');
  };
  return <Sheet open onOpenChange={open => { if (!open && !payment.isPending) onClose(); }}>
    <SheetContent className={cn('w-full sm:max-w-xl overflow-y-auto', isDark && 'dark', theme.pageBg, theme.textPrimary)}>
      <SheetHeader className="pr-6 text-left">
        <SheetTitle className={cn('flex items-center gap-2', theme.textPrimary)}><Wallet className="h-5 w-5" />{employee.nome}</SheetTitle>
        <SheetDescription>Controle de pagamentos salariais</SheetDescription>
      </SheetHeader>
      <div className="mt-6 space-y-5">
        <div className="grid grid-cols-2 gap-3">
          <div><Label htmlFor={`${uid}-start`}>Competência inicial</Label><Input id={`${uid}-start`} type="month" value={start} onChange={e => filter('salarios_inicio', e.target.value)} className={theme.selectClass} /></div>
          <div><Label htmlFor={`${uid}-end`}>Competência final</Label><Input id={`${uid}-end`} type="month" value={end} onChange={e => filter('salarios_fim', e.target.value)} className={theme.selectClass} /></div>
        </div>
        <p className={cn('text-xs', theme.textSecondary)}>As competências selecionam os meses da folha. Já pago e saldo consideram todos os pagamentos dessas folhas, para não ocultar valores já quitados.</p>
        <div className="grid grid-cols-2 gap-3">
          <div><Label htmlFor={`${uid}-day-start`}>Data inicial</Label><Input id={`${uid}-day-start`} type="date" value={dayStart} onChange={e => filter('salarios_dia_inicio', e.target.value)} className={theme.selectClass} /></div>
          <div><Label htmlFor={`${uid}-day-end`}>Data final</Label><Input id={`${uid}-day-end`} type="date" value={dayEnd} onChange={e => filter('salarios_dia_fim', e.target.value)} className={theme.selectClass} /></div>
        </div>
        <p className={cn('text-xs', theme.textSecondary)}>As datas filtram o histórico pela data do pagamento e as lavagens pela conclusão em Brasília, incluindo o dia inicial e final. Para consultar um único dia, use a mesma data nos dois campos. Sem datas, aparecem todos os registros das competências escolhidas.</p>
        {(dayStart || dayEnd) && <Button variant="ghost" size="sm" onClick={() => setParams(prev => { const next = new URLSearchParams(prev); next.delete('salarios_dia_inicio'); next.delete('salarios_dia_fim'); return next; })}>Limpar filtro de dias</Button>}
        {!daysValid && <p role="alert" className="text-destructive">Informe datas válidas, com a data inicial anterior ou igual à final.</p>}
        {!valid ? <p role="alert" className="text-destructive">Informe um período válido, com o início anterior ou igual ao fim.</p> : query.isPending ? <p role="status" className="flex gap-2"><Loader2 className="h-4 w-4 animate-spin" />Carregando pagamentos...</p> : query.isError ? <div role="alert"><p>Não foi possível carregar os pagamentos.</p><Button variant="outline" onClick={() => query.refetch()}>Tentar novamente</Button></div> : <>
          <div className="grid grid-cols-3 gap-2">{[['Total da folha', totals.total], ['Já pago', totals.paid], ['Saldo a pagar', totals.balance]].map(([label, value]) => <div key={label} className={cn('p-3 rounded-lg border', theme.border, theme.cardBg)}><p className={cn('text-xs', theme.textSecondary)}>{label}</p><p className="font-semibold text-sm mt-1" data-testid={`salary-${label}`}>{currency(Number(value))}</p></div>)}</div>
          {dirty && <p className={cn('text-sm', theme.warningText)}>Há alterações não salvas. Salve a folha antes de registrar pagamentos; os valores aqui são os já salvos.</p>}
          <h3 className="font-semibold">Folhas do período</h3>
          {!entries.length && <p className={theme.textSecondary}>Nenhuma folha salva neste período. Salve em Salários para registrar pagamentos.</p>}
          {entries.map(e => { const s = salaryPaymentSummary(e.id, e.total, payments); return <div key={e.id} className={cn('rounded-lg border p-4 space-y-3', theme.border, theme.cardBg)}>
            <div className="flex justify-between items-center"><strong>{e.ano_mes.split('-').reverse().join('/')}</strong><Badge className={s.status === 'Quitado' ? theme.badgePaid : theme.badgePending}>{s.status}</Badge></div>
            <p className={cn('text-xs', theme.textSecondary)}>Salário {currency(e.salario_fixo)} · Comissão {currency(e.comissao)} · Diárias {currency(e.diaria_total)} · Benefícios {currency(Number(e.vale_transporte) + Number(e.vale_alimentacao))} · KPI {currency(e.kpi_valor)} · Desconto {currency(e.desconto)}</p>
            <p className="text-sm">Total {currency(e.total)} · Pago {currency(s.paid)} · Saldo {currency(s.balance)}</p>
            {s.balance > 0 && canPay && <Button size="sm" variant="outline" disabled={dirty || payment.isPending} onClick={() => { setEntryId(e.id); setAmount(s.balance.toFixed(2)); }} aria-label={`Registrar pagamento de ${e.ano_mes}`}>Registrar pagamento</Button>}
          </div>; })}
          {selected && canPay && !dirty && <form className={cn('border rounded-lg p-4 space-y-3', theme.border)} onSubmit={e => { e.preventDefault(); if (!payment.isPending) payment.mutate(); }}>
            <h3 className="font-semibold">Novo pagamento — {selected.ano_mes}</h3>
            <p className="text-sm">Saldo disponível: {currency(balance)}</p>
            <div className="grid grid-cols-2 gap-3"><div><Label htmlFor={`${uid}-amount`}>Valor do pagamento (R$)</Label><Input id={`${uid}-amount`} type="number" min="0.01" max={balance} step="0.01" required value={amount} onChange={e => setAmount(e.target.value)} className={theme.selectClass} /></div><div><Label htmlFor={`${uid}-date`}>Data do pagamento</Label><Input id={`${uid}-date`} type="date" required value={date} onChange={e => setDate(e.target.value)} className={theme.selectClass} /></div></div>
            <div><Label htmlFor={`${uid}-method`}>Forma de pagamento</Label><select id={`${uid}-method`} required value={method} onChange={e => setMethod(e.target.value)} className={cn('flex h-10 w-full border rounded-md px-3 text-sm', theme.selectClass)}><option value="">Selecione</option>{['PIX', 'Dinheiro', 'Transferência', 'Depósito', 'Cheque', 'Outros'].map(m => <option key={m}>{m}</option>)}</select></div>
            <div><Label htmlFor={`${uid}-note`}>Observação</Label><Input id={`${uid}-note`} value={note} onChange={e => setNote(e.target.value)} className={theme.selectClass} /></div>
            <div className="flex gap-2"><Button type="submit" disabled={payment.isPending || balance <= 0}>{payment.isPending ? 'Registrando...' : 'Confirmar pagamento'}</Button><Button type="button" variant="ghost" disabled={payment.isPending} onClick={() => setEntryId('')}>Cancelar</Button></div>
          </form>}
          <h3 className="font-semibold">Histórico de pagamentos</h3>
          {daysValid && <p className="text-sm">Pago nas datas filtradas: <strong data-testid="salary-paid-filtered">{currency(visiblePayments.reduce((sum, p) => sum + Number(p.valor), 0))}</strong></p>}
          {daysValid && !visiblePayments.length && <p className={theme.textSecondary}>Nenhum pagamento registrado neste período.</p>}
          {visiblePayments.map(p => <div key={p.id} className={cn('border rounded-lg p-3', theme.border)}><div className="flex justify-between gap-2 text-sm"><span>{dayLabel(p.data_pagamento)}</span><strong>{currency(p.valor)}</strong></div><p className={cn('text-xs mt-1', theme.textSecondary)}>Competência {entries.find(e => e.id === p.payroll_entry_id)?.ano_mes} · {p.forma_pagamento || 'Forma não informada'}</p>{p.observacao && <p className="text-sm mt-2">{p.observacao}</p>}{p.comprovante_url && <Button variant="link" size="sm" onClick={() => viewReceipt(p.comprovante_url)}>Ver comprovante</Button>}</div>)}
        </>}
        {valid && daysValid && <PayrollEmployeeActivity key={`${employee.id}-${start}-${end}`} companyId={companyId} employeeId={employee.id} start={start} end={end} dayStart={dayStart} dayEnd={dayEnd} />}
      </div>
    </SheetContent>
  </Sheet>;
}
