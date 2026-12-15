export type ScopeRecord = Record<string, unknown>;

export type ScopeItem = {
  id?: string | number | null;
  quantity?: string | number | null;
  total?: string | number | null;
  discount?: string | number | null;
  source_company_id?: string | number | null;
  product?: ScopeRecord | null;
  [key: string]: unknown;
};

export type ScopeSelectionResult =
  | { ok: true; items: ScopeItem[]; suffix: string; scoped: boolean }
  | { ok: false; error: string };

const numberValue = (value: unknown) => {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
};

const money = (value: number) => Math.round(value * 100) / 100;

export const itemCompanyId = (item: ScopeItem, fallbackCompanyId: string) =>
  String(item.source_company_id ?? item.product?.company_id ?? fallbackCompanyId);

export function selectProductInvoiceItems(params: {
  items: ScopeItem[];
  scope: ScopeRecord[];
  issuerCompanyId: string;
  orderCompanyId: string;
}): ScopeSelectionResult {
  const { items, scope, issuerCompanyId, orderCompanyId } = params;
  if (items.length === 0) return { ok: false, error: "O pedido não possui itens para faturar." };

  const origins = new Set(items.map((item) => itemCompanyId(item, orderCompanyId)));
  if (scope.length === 0) {
    if (origins.size > 1) {
      return { ok: false, error: "Este pedido possui itens de empresas diferentes. Escolha a empresa emitente e os itens antes de emitir." };
    }
    const wrongCompany = items.find((item) => itemCompanyId(item, orderCompanyId) !== issuerCompanyId);
    if (wrongCompany) {
      return { ok: false, error: "Os itens selecionados não pertencem à empresa emitente escolhida." };
    }
    return { ok: true, items, suffix: "", scoped: false };
  }

  const wanted = new Map<string, number>();
  for (const entry of scope) {
    const id = String(entry.item_id ?? entry.id ?? "");
    const quantity = numberValue(entry.quantity);
    if (!id) return { ok: false, error: "A seleção contém um item sem identificação." };
    if (wanted.has(id)) return { ok: false, error: "A seleção contém o mesmo item mais de uma vez." };
    if (!(quantity > 0)) return { ok: false, error: "A quantidade selecionada deve ser maior que zero." };
    wanted.set(id, quantity);
  }

  const byId = new Map(items.map((item) => [String(item.id ?? ""), item]));
  for (const id of wanted.keys()) {
    if (!byId.has(id)) return { ok: false, error: "Um dos itens selecionados não pertence a este pedido." };
  }

  const selected: ScopeItem[] = [];
  for (const [id, quantity] of wanted) {
    const item = byId.get(id);
    if (!item) continue;
    const available = numberValue(item.quantity);
    if (!(available > 0) || quantity > available + 0.0001) {
      return { ok: false, error: `A quantidade selecionada para ${String(item.product_name ?? "o item")} excede o saldo do pedido.` };
    }
    if (itemCompanyId(item, orderCompanyId) !== issuerCompanyId) {
      return { ok: false, error: `${String(item.product_name ?? "O item")} pertence a outra empresa e não pode entrar nesta nota.` };
    }
    if (quantity >= available) {
      selected.push(item);
      continue;
    }
    const ratio = quantity / available;
    selected.push({
      ...item,
      quantity,
      total: money(numberValue(item.total) * ratio),
      discount: money(numberValue(item.discount) * ratio),
    });
  }

  if (selected.length === 0) return { ok: false, error: "Nenhum item foi selecionado para a nota." };
  const signature = [...wanted.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([id, quantity]) => `${id}:${quantity}`).join("|");
  let hash = 0;
  for (let index = 0; index < signature.length; index += 1) hash = (hash * 31 + signature.charCodeAt(index)) >>> 0;
  return { ok: true, items: selected, suffix: `-P${hash.toString(36).toUpperCase().slice(0, 6)}`, scoped: true };
}