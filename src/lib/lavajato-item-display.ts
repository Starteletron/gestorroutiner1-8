/**
 * Utilitários de exibição dos itens de uma lavagem no detalhamento de comissões.
 *
 * O banco grava o preço cobrado do serviço/adicional em `lavajato_order_items.total`
 * (e `preco_unitario × quantidade`). A comissão do lavador fica no cabeçalho da ordem
 * (`lavajato_orders.washer_commission_amount`) e a dos adicionais em
 * `lavajato_order_items.executor_commission_amount`.
 *
 * Estas funções garantem que cada item carregue, além dos campos originais, os campos
 * `valor`, `valor_servico`, `valor_total` (preço do serviço — nunca a comissão) e
 * `comissao` (valor da comissão do funcionário naquele item), para que nenhuma tela de
 * detalhamento exiba R$ 0,00 quando existe preço registrado.
 */

const round2 = (v: number) => Math.round(v * 100) / 100;

/** Preço efetivamente cobrado pelo item (serviço ou adicional). Nunca usa a comissão. */
export const itemServiceValue = (it: any): number => {
  const total = Number(it?.total ?? 0) || 0;
  if (total > 0) return round2(total);
  const unit = Number(it?.preco_unitario ?? 0) || 0;
  const qty = Number(it?.quantidade ?? 1) || 1;
  if (unit > 0) return round2(unit * qty);
  const alt = Number(it?.valor_servico ?? it?.valor_total ?? it?.valor ?? 0) || 0;
  return alt > 0 ? round2(alt) : 0;
};

/** Preenche os campos de valor do serviço e de comissão em cada item. */
export const decorateLavaJatoItems = (items: any[]): any[] =>
  (Array.isArray(items) ? items : []).map((it) => {
    const value = itemServiceValue(it);
    const commission = Number(it?.executor_commission_amount ?? 0) || 0;
    const qty = Number(it?.quantidade ?? 1) || 1;
    const unit = Number(it?.preco_unitario ?? 0) > 0 ? Number(it.preco_unitario) : round2(value / qty);
    return {
      ...it,
      total: value,
      subtotal: value,
      valor: value,
      preco: value,
      valor_item: value,
      valor_unitario: unit,
      preco_unitario: unit,
      valor_servico: value,
      valor_total: value,
      valor_servico_item: value,
      valor_cobrado: value,
      valor_bruto: value,
      valor_liquido: value,
      valorServico: value,
      valorTotal: value,
      valorItem: value,
      comissao: commission,
      valor_comissao: commission,
      comissao_valor: commission,
      comissaoValor: commission,
    };
  });

/**
 * Rateia a comissão do lavador (gravada no cabeçalho da ordem) entre os serviços executados
 * por ele que ainda estão com comissão zerada, para o detalhamento mostrar a comissão em cada
 * serviço em vez de R$ 0,00.
 */
export const distributeWasherCommissionToItems = (order: any, items: any[]): any[] => {
  const list = Array.isArray(items) ? items : [];
  const washerAmount = Number(order?.washer_commission_amount ?? 0) || 0;
  if (washerAmount <= 0 || !list.length) return list;
  const targets = list.filter(
    (it) =>
      it.tipo === "servico" &&
      (Number(it.executor_commission_amount ?? 0) || 0) <= 0 &&
      (!it.executor_employee_id || it.executor_employee_id === order.washer_employee_id),
  );
  if (!targets.length) return list;
  const totalService = targets.reduce((sum, it) => sum + Math.max(itemServiceValue(it), 0), 0);
  let remaining = washerAmount;
  const shares = new Map<string, number>();
  targets.forEach((it, index) => {
    const isLast = index === targets.length - 1;
    const share = isLast
      ? round2(remaining)
      : round2(
          totalService > 0
            ? (washerAmount * Math.max(itemServiceValue(it), 0)) / totalService
            : washerAmount / targets.length,
        );
    remaining = round2(remaining - share);
    shares.set(it.id, share);
  });
  return list.map((it) =>
    shares.has(it.id)
      ? {
          ...it,
          executor_employee_id: it.executor_employee_id || order.washer_employee_id || null,
          executor_name: it.executor_name || order.washer_name || null,
          executor_commission_percent:
            it.executor_commission_percent ?? order.washer_commission_percent ?? null,
          executor_commission_amount: shares.get(it.id),
          comissao: shares.get(it.id),
        }
      : it,
  );
};

/** Valor total da lavagem (faturamento em serviços): total da ordem, subtotal ou soma dos itens. */
export const orderDisplayValue = (order: any, items: any[]): number => {
  const total = Number(order?.total ?? 0) || 0;
  if (total > 0) return round2(total);
  const subtotal = Number(order?.subtotal ?? 0) || 0;
  if (subtotal > 0) return round2(subtotal);
  return round2((Array.isArray(items) ? items : []).reduce((s, it) => s + itemServiceValue(it), 0));
};
