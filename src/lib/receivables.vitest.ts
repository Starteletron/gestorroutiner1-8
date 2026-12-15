import { describe, expect, it } from 'vitest';
import {
  filterBySituation, filterReceivableScope, manualReceiptPlan, partialKey, receiptError,
  receivablePeriodError, receivableTotals, type ReceivableRow,
} from './receivables';

const row = (over: Partial<ReceivableRow>): ReceivableRow => ({
  id: 'x', kind: 'manual', cliente: 'Secretaria de Saúde', total: 100, pago: 0, saldo: 100,
  due: '2026-12-20', date: '2026-12-01', contractId: null, searchText: '', ...over,
});
const today = '2026-12-15';
const none = { de: '', ate: '', contrato: '', busca: '' };

describe('contas a receber', () => {
  const rows = [
    row({ id: 'a', saldo: 179.93, total: 179.93, due: '2026-09-29', contractId: 'c1', searchText: 'UJT2H43 S10' }),
    row({ id: 'b', saldo: 120, total: 120, due: '2027-01-13', cliente: 'Geovane', kind: 'sale' }),
    row({ id: 'c', saldo: 30, total: 100, pago: 70, due: '2026-12-15', cliente: 'Pedro' }),
    row({ id: 'd', saldo: 0, total: 50, pago: 50, due: '2026-10-01' }),
  ];

  it('vencido é só o título com saldo e vencimento anterior a hoje; quem vence hoje ainda está a vencer', () => {
    const open = filterReceivableScope(rows, none);
    expect(open.map((r) => r.id)).toEqual(['a', 'b', 'c']);
    expect(filterBySituation(open, 'vencidos', today).map((r) => r.id)).toEqual(['a']);
    expect(filterBySituation(open, 'a_vencer', today).map((r) => r.id)).toEqual(['b', 'c']);
    expect(filterBySituation(open, 'parciais', today).map((r) => r.id)).toEqual(['c']);
  });

  it('soma em aberto, vencido e a vencer sem perder centavos', () => {
    expect(receivableTotals(filterReceivableScope(rows, none), today)).toEqual({
      saldo: 329.93, vencido: 179.93, aVencer: 150, titulos: 3, parciais: 1,
    });
  });

  it('filtra por vencimento (dias inclusive), contrato e pesquisa sem acento', () => {
    expect(filterReceivableScope(rows, { ...none, de: '2026-12-15', ate: '2027-01-13' }).map((r) => r.id)).toEqual(['b', 'c']);
    expect(filterReceivableScope(rows, { ...none, contrato: 'c1' }).map((r) => r.id)).toEqual(['a']);
    expect(filterReceivableScope(rows, { ...none, busca: 'saude' }).map((r) => r.id)).toEqual(['a']);
    expect(filterReceivableScope(rows, { ...none, busca: 'ujt2h43' }).map((r) => r.id)).toEqual(['a']);
    expect(receivablePeriodError('2026-12-20', '2026-12-01')).not.toBeNull();
    expect(receivablePeriodError('', '2026-12-01')).toBeNull();
  });

  it('não aceita baixa acima do saldo, sem valor, sem data ou sem forma', () => {
    expect(receiptError('180', 179.93, '2026-12-15', 'pix')).toContain('saldo');
    for (const value of ['0', '-1', 'abc', '1.123', '']) expect(receiptError(value, 100, '2026-12-15', 'pix')).not.toBeNull();
    expect(receiptError('50', 100, '', 'pix')).not.toBeNull();
    expect(receiptError('50', 100, '2026-12-15', '')).not.toBeNull();
    expect(receiptError('179,93', 179.93, '2026-12-15', 'pix')).toBeNull();
  });

  it('baixa parcial mantém o restante em aberto e baixa total quita o título', () => {
    expect(manualReceiptPlan(179.93, 79.93)).toEqual({ full: false, remaining: 100 });
    expect(manualReceiptPlan(179.93, 179.93)).toEqual({ full: true, remaining: 0 });
  });

  it('liga o recebimento parcial ao título em aberto pela descrição e vencimento', () => {
    const open = { company_id: 'e', reference_type: 'conta_receber', descricao: 'UJT2H43 (1)', data_vencimento: '2026-09-29' };
    expect(partialKey({ ...open, descricao: 'UJT2H43 (1) (recebimento parcial)' })).toBe(partialKey(open));
    expect(partialKey({ ...open, data_vencimento: '2026-09-17' })).not.toBe(partialKey(open));
  });
});

describe("receivableGroupKey", () => {
  it("junta as lavagens de clientes diferentes no mesmo contrato e separa quem não tem contrato", async () => {
    const { receivableGroupKey } = await import("./receivables");
    expect(receivableGroupKey({ contractId: "c1", cliente: "Geovane" })).toBe(receivableGroupKey({ contractId: "c1", cliente: "Pedro" }));
    expect(receivableGroupKey({ contractId: null, cliente: "Geovane" })).not.toBe(receivableGroupKey({ contractId: null, cliente: "Pedro" }));
    expect(receivableGroupKey({ contractId: null, cliente: "Geovane" })).not.toBe(receivableGroupKey({ contractId: "c1", cliente: "Geovane" }));
  });
});
