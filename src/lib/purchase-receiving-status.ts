/**
 * Regra única para saber se uma compra/nota ainda tem saldo pendente de recebimento.
 *
 * O status gravado em `purchases.status` pode ficar defasado (ex.: "parcialmente_recebido"
 * sem saldo, ou "pedido_feito" com itens já recebidos). Por isso a listagem de
 * Recebimentos Parciais usa os itens reais (`purchase_items.quantity` x `received_quantity`).
 */

export interface ReceivingItemLike {
  id?: string;
  quantity?: number | string | null;
  received_quantity?: number | string | null;
}

export interface PurchaseReceivingSummary {
  totalItems: number;
  pendingItems: number;
  fullyReceivedItems: number;
  partiallyReceivedItems: number;
  notReceivedItems: number;
  totalQty: number;
  receivedQty: number;
  pendingQty: number;
  /** true quando existe pelo menos um item com saldo pendente (> 0). */
  hasPending: boolean;
  /** true quando há algum recebimento registrado e ainda há saldo pendente. */
  isPartial: boolean;
  /** true quando todos os itens estão totalmente recebidos. */
  isFullyReceived: boolean;
  /** Status "parcialmente_recebido" gravado, mas sem saldo pendente (divergência). */
  statusDivergence: boolean;
}

const num = (v: unknown) => {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
};

export function summarizePurchaseReceiving(
  items: ReceivingItemLike[] | null | undefined,
  storedStatus?: string | null
): PurchaseReceivingSummary {
  const list = Array.isArray(items) ? items : [];
  let pendingItems = 0;
  let fullyReceivedItems = 0;
  let partiallyReceivedItems = 0;
  let notReceivedItems = 0;
  let totalQty = 0;
  let receivedQty = 0;
  let pendingQty = 0;

  for (const it of list) {
    const qty = num(it.quantity);
    const received = num(it.received_quantity);
    const remaining = Math.max(0, qty - received);
    totalQty += qty;
    receivedQty += Math.min(received, qty);
    pendingQty += remaining;

    if (remaining > 0) {
      pendingItems++;
      if (received > 0) partiallyReceivedItems++;
      else notReceivedItems++;
    } else {
      fullyReceivedItems++;
    }
  }

  const hasPending = pendingItems > 0;
  const isFullyReceived = list.length > 0 && !hasPending;
  const isPartial = hasPending && receivedQty > 0;
  const statusDivergence = storedStatus === "parcialmente_recebido" && !hasPending;

  return {
    totalItems: list.length,
    pendingItems,
    fullyReceivedItems,
    partiallyReceivedItems,
    notReceivedItems,
    totalQty,
    receivedQty,
    pendingQty,
    hasPending,
    isPartial,
    isFullyReceived,
    statusDivergence,
  };
}

/** Status que a compra deveria ter, considerando os itens reais. */
export function expectedPurchaseStatus(
  items: ReceivingItemLike[] | null | undefined,
  storedStatus?: string | null
): string {
  const s = summarizePurchaseReceiving(items, storedStatus);
  if (s.isFullyReceived) return "recebido";
  if (s.isPartial) return "parcialmente_recebido";
  return storedStatus || "pedido_feito";
}
