/**
 * Valor real do serviço em cada item de lavagem.
 *
 * O banco grava o preço cobrado em `lavajato_order_items.total` (e `preco_unitario`).
 * Quando um desses campos vem vazio/zero, o preço é recuperado pela origem:
 *   1) `preco_unitario × quantidade`;
 *   2) preço cadastrado do serviço em `lavajato_services.preco` (via `service_id`);
 *   3) preço do adicional em `lavajato_addons.preco` (via `addon_id`).
 * O resultado é exposto também como `valor_servico` / `valor_total` / `valor` para que
 * qualquer tela de detalhamento leia o faturamento do serviço — nunca a comissão.
 */

const round2 = (v: number) => Math.round(v * 100) / 100;

export interface LavaJatoItemLike {
  id?: string;
  tipo?: string | null;
  nome?: string | null;
  quantidade?: number | string | null;
  preco_unitario?: number | string | null;
  total?: number | string | null;
  service_id?: string | null;
  addon_id?: string | null;
  [key: string]: any;
}

export type PriceLookup = Record<string, number>;

export const normalizeLavaJatoItems = <T extends LavaJatoItemLike>(
  items: T[] | null | undefined,
  servicePrices: PriceLookup = {},
  addonPrices: PriceLookup = {},
): Array<T & { quantidade: number; preco_unitario: number; total: number; valor_servico: number; valor_total: number; valor: number }> => {
  const list = Array.isArray(items) ? items : [];
  return list.map((it) => {
    const quantidade = Number(it.quantidade ?? 1) || 1;
    let precoUnitario = Number(it.preco_unitario ?? 0) || 0;
    const totalInformado = Number(it.total ?? 0) || 0;

    let total = totalInformado;
    if (total <= 0 && precoUnitario > 0) total = round2(precoUnitario * quantidade);
    if (total <= 0 && it.service_id && Number(servicePrices[it.service_id] ?? 0) > 0) {
      precoUnitario = Number(servicePrices[it.service_id]);
      total = round2(precoUnitario * quantidade);
    }
    if (total <= 0 && it.addon_id && Number(addonPrices[it.addon_id] ?? 0) > 0) {
      precoUnitario = Number(addonPrices[it.addon_id]);
      total = round2(precoUnitario * quantidade);
    }
    if (total <= 0) total = 0;

    return {
      ...it,
      quantidade,
      preco_unitario: precoUnitario,
      total,
      valor_servico: total,
      valor_total: total,
      valor: total,
    };
  });
};

/** Valor do serviço da lavagem inteira: total da ordem, subtotal ou soma dos itens. */
export const orderServiceValue = (order: any, items?: LavaJatoItemLike[]): number => {
  const total = Number(order?.total ?? 0) || 0;
  if (total > 0) return round2(total);
  const subtotal = Number(order?.subtotal ?? 0) || 0;
  if (subtotal > 0) return round2(subtotal);
  const list = items ?? (Array.isArray(order?.lavajato_order_items) ? order.lavajato_order_items : []);
  return round2(list.reduce((sum: number, it: LavaJatoItemLike) => sum + (Number(it.total ?? 0) || 0), 0));
};

/** Busca os preços cadastrados dos serviços/adicionais usados nos itens. */
export const fetchItemPriceLookups = async (
  supabaseClient: any,
  items: LavaJatoItemLike[],
): Promise<{ servicePrices: PriceLookup; addonPrices: PriceLookup }> => {
  const serviceIds = Array.from(new Set(items.map((i) => i.service_id).filter(Boolean))) as string[];
  const addonIds = Array.from(new Set(items.map((i) => i.addon_id).filter(Boolean))) as string[];
  const servicePrices: PriceLookup = {};
  const addonPrices: PriceLookup = {};

  if (serviceIds.length) {
    const { data } = await supabaseClient.from("lavajato_services").select("id, preco").in("id", serviceIds);
    (data || []).forEach((s: any) => {
      const price = Number(s.preco ?? 0) || 0;
      if (price > 0) servicePrices[String(s.id)] = price;
    });
  }
  if (addonIds.length) {
    const { data } = await supabaseClient.from("lavajato_addons").select("id, preco").in("id", addonIds);
    (data || []).forEach((a: any) => {
      const price = Number(a.preco ?? 0) || 0;
      if (price > 0) addonPrices[String(a.id)] = price;
    });
  }
  return { servicePrices, addonPrices };
};
