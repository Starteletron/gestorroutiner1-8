/**
 * Ponte entre a aba "Pedidos" do Armazém e as abas de
 * "Separar Mercadoria" / "Expedição de NF".
 *
 * O pedido dispara um evento com os dados já resolvidos; a página do
 * armazém troca de aba e a aba de destino consome a solicitação.
 */

export interface WarehouseSeparationRequestItem {
  product_id: string;
  product_name: string;
  product_sku?: string | null;
  quantity: number;
  /** Item do pedido (warehouse_order_items) que originou esta linha. */
  order_item_id?: string | null;
  /** Empresa de origem do item (matriz ou filial). */
  source_company_id?: string | null;
  source_company_name?: string | null;
}

export interface WarehouseSeparationRequest {
  orderId: string;
  orderNumber?: string | null;
  customerName?: string | null;
  notes?: string | null;
  items: WarehouseSeparationRequestItem[];
}

export interface WarehouseExpeditionRequest {
  orderId: string;
  orderNumber?: string | null;
  separationId: string;
  numeroNota?: string | null;
  valorNota?: number | null;
  notaFiscalUrl?: string | null;
  customerName?: string | null;
}

export const WAREHOUSE_SEPARATION_EVENT = "warehouse-flow:separar";
export const WAREHOUSE_EXPEDITION_EVENT = "warehouse-flow:expedir";

let pendingSeparation: WarehouseSeparationRequest | null = null;
let pendingExpedition: WarehouseExpeditionRequest | null = null;

export function requestSeparationFromOrder(req: WarehouseSeparationRequest) {
  pendingSeparation = req;
  window.dispatchEvent(new CustomEvent(WAREHOUSE_SEPARATION_EVENT));
}

export function consumeSeparationRequest(): WarehouseSeparationRequest | null {
  const req = pendingSeparation;
  pendingSeparation = null;
  return req;
}

export function requestExpeditionFromOrder(req: WarehouseExpeditionRequest) {
  pendingExpedition = req;
  window.dispatchEvent(new CustomEvent(WAREHOUSE_EXPEDITION_EVENT));
}

export function consumeExpeditionRequest(): WarehouseExpeditionRequest | null {
  const req = pendingExpedition;
  pendingExpedition = null;
  return req;
}
