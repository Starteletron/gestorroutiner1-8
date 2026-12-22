import {
  Clock,
  CheckCircle2,
  FileText,
  Package,
  Truck,
  PackageCheck,
  XCircle,
  type LucideIcon,
} from "lucide-react";

export type KanbanStatus =
  | "pendente"
  | "confirmado"
  | "nf_emitida"
  | "em_preparacao"
  | "enviado"
  | "entregue"
  | "cancelado";

export interface KanbanOrderGroup {
  key: string;
  order_number: string | null;
  date: string;
  customer: any;
  customer_id: string | null;
  items: any[];
  totalPrice: number;
  status: KanbanStatus;
  forma_pagamento: string | null;
  forma_entrega: string | null;
  observacao: string | null;
  comprovante_url: string | null;
  nota_fiscal_url: string | null;
  vendedor?: any;
}

export interface KanbanColumnConfig {
  key: KanbanStatus;
  label: string;
  hint: string;
  icon: LucideIcon;
  color: string;
}

export const KANBAN_COLUMNS: KanbanColumnConfig[] = [
  { key: "pendente", label: "Pendentes", hint: "Aguardando confirmação/pagamento", icon: Clock, color: "#f59e0b" },
  { key: "confirmado", label: "Confirmados", hint: "Pagamento confirmado, pronto para faturamento", icon: CheckCircle2, color: "#3b82f6" },
  { key: "nf_emitida", label: "NF Emitida", hint: "Nota fiscal emitida", icon: FileText, color: "#10b981" },
  { key: "em_preparacao", label: "Em Preparação", hint: "Separação e embalagem no armazém", icon: Package, color: "#8b5cf6" },
  { key: "enviado", label: "Enviados / A Caminho", hint: "Em transporte ou pronto para retirada", icon: Truck, color: "#06b6d4" },
  { key: "entregue", label: "Entregues", hint: "Concluído", icon: PackageCheck, color: "#059669" },
  { key: "cancelado", label: "Cancelados", hint: "Pedidos cancelados", icon: XCircle, color: "#ef4444" },
];

export const getColumnConfig = (status: KanbanStatus): KanbanColumnConfig =>
  KANBAN_COLUMNS.find((c) => c.key === status) ?? KANBAN_COLUMNS[0];

const STATUS_PRIORITY: Record<KanbanStatus, number> = {
  pendente: 0,
  confirmado: 1,
  nf_emitida: 2,
  em_preparacao: 3,
  enviado: 4,
  entregue: 5,
  cancelado: 6,
};

export const normalizeStatus = (status?: string | null): KanbanStatus => {
  const s = String(status || "").toLowerCase();
  if (s === "nf_emitida" || s === "nf_emitida_manual") return "nf_emitida";
  if (s === "processando") return "em_preparacao";
  if (s === "nf_rejeitada") return "confirmado";
  if (s === "confirmado" || s === "em_preparacao" || s === "enviado" || s === "entregue" || s === "cancelado") {
    return s;
  }
  return "pendente";
};

export const NEXT_STATUS: Partial<Record<KanbanStatus, { status: KanbanStatus; label: string }>> = {
  pendente: { status: "confirmado", label: "Confirmar" },
  confirmado: { status: "em_preparacao", label: "Preparar" },
  nf_emitida: { status: "em_preparacao", label: "Preparar" },
  em_preparacao: { status: "enviado", label: "Enviar" },
  enviado: { status: "entregue", label: "Entregar" },
};

export const PAYMENT_LABELS: Record<string, string> = {
  pix: "PIX",
  dinheiro: "Dinheiro",
  cartao_credito: "Cartão de Crédito",
  cartao_debito: "Cartão de Débito",
  credito: "Cartão de Crédito",
  debito: "Cartão de Débito",
  boleto: "Boleto",
  transferencia: "Transferência",
  fiado: "Fiado",
  crediario: "Crediário",
  link_pagamento: "Link de Pagamento",
};

export const paymentLabel = (value?: string | null): string => {
  const key = String(value || "").toLowerCase();
  if (!key) return "—";
  return PAYMENT_LABELS[key] || String(value);
};

export const deliveryLabel = (value?: string | null): string => {
  const key = String(value || "").toLowerCase();
  if (key === "retirada") return "📦 Retirada";
  if (key === "entrega" || key === "envio" || key === "delivery") return "🚚 Envio";
  return "—";
};

export const formatBRL = (value: unknown): string => {
  const n = typeof value === "number" ? value : Number(value ?? 0);
  return (Number.isFinite(n) ? n : 0).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
};

export const normalizeText = (value?: string | null): string =>
  String(value || "")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .trim();

const toNumber = (value: unknown): number => {
  const n = typeof value === "number" ? value : Number(value ?? 0);
  return Number.isFinite(n) ? n : 0;
};

/**
 * Agrupa os itens de store_orders em pedidos (mesma janela de 5s + mesmo cliente),
 * exatamente como a listagem original de Pedidos.
 */
export const groupOrders = (orders: any[]): KanbanOrderGroup[] => {
  const sorted = [...orders].sort(
    (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime(),
  );
  const groups: KanbanOrderGroup[] = [];

  for (const order of sorted) {
    const orderTime = new Date(order.created_at).getTime();
    const lastGroup = groups[groups.length - 1];

    if (
      lastGroup &&
      Math.abs(orderTime - new Date(lastGroup.date).getTime()) < 5000 &&
      order.customer_id === lastGroup.customer_id
    ) {
      lastGroup.items.push(order);
      lastGroup.totalPrice += toNumber(order.preco_total);
      if (order.order_number && (!lastGroup.order_number || order.order_number < lastGroup.order_number)) {
        lastGroup.order_number = order.order_number;
      }
      const nextStatus = normalizeStatus(order.status);
      if (STATUS_PRIORITY[nextStatus] > STATUS_PRIORITY[lastGroup.status]) {
        lastGroup.status = nextStatus;
      }
      continue;
    }

    groups.push({
      key: order.order_number || order.id,
      order_number: order.order_number || null,
      date: order.created_at,
      customer: order.pdv_customers || null,
      customer_id: order.customer_id || null,
      items: [order],
      totalPrice: toNumber(order.preco_total),
      status: normalizeStatus(order.status),
      forma_pagamento: order.forma_pagamento || null,
      forma_entrega: order.forma_entrega || null,
      observacao: order.observacao || null,
      comprovante_url: order.comprovante_url || null,
      nota_fiscal_url: order.nota_fiscal_url || null,
      vendedor: null,
    });
  }

  return groups;
};

export const groupMatchesSearch = (group: KanbanOrderGroup, search: string): boolean => {
  const term = normalizeText(search);
  if (!term) return true;
  const haystack = [
    group.order_number,
    group.customer?.nome,
    group.customer?.telefone,
    group.customer?.email,
    ...group.items.map((item: any) => item.produto_nome),
  ]
    .map((v) => normalizeText(v))
    .join(" ");
  return haystack.includes(term);
};

export const groupItemCount = (group: KanbanOrderGroup): number =>
  group.items.reduce((sum, item: any) => sum + toNumber(item.quantidade || 1), 0);

export const groupPrimaryProduct = (group: KanbanOrderGroup): string => {
  const first = group.items[0];
  if (!first) return "Pedido";
  const name = first.produto_nome || "Produto";
  const totalQty = groupItemCount(group);
  if (group.items.length === 1) {
    return totalQty > 1 ? `${totalQty}x ${name}` : name;
  }
  return `${totalQty} ${totalQty === 1 ? "produto" : "produtos"}`;
};
