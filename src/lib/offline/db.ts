import Dexie, { type Table } from "dexie";

/**
 * Banco local do PDV (offline-first).
 *
 * Fase 1: IndexedDB (Dexie). Fase 2 (Electron): a mesma interface pode ser
 * apontada para SQLite via IPC — por isso todo acesso passa por este módulo.
 */

export type OutboxStatus = "pendente" | "enviando" | "enviado" | "erro" | "conflito";

export interface LocalProduct {
  id: string;
  company_id: string;
  name: string;
  sku: string | null;
  barcode: string | null;
  price: number;
  price_bronze: number | null;
  price_prata: number | null;
  price_ouro: number | null;
  stock_quantity: number;
  reserved_quantity: number | null;
  unit: string | null;
  is_service: boolean | null;
  active: boolean | null;
  tipo_item: string | null;
  updated_at: string | null;
  raw: any;
}

export interface LocalCustomer {
  id: string;
  company_id: string;
  nome: string;
  cpf_cnpj: string | null;
  telefone: string | null;
  email: string | null;
  trust_level: string | null;
  updated_at: string | null;
  raw: any;
}

export interface LocalSalesperson {
  id: string;
  company_id: string;
  nome: string;
  updated_at: string | null;
}

export interface OutboxOperation {
  /** UUID gerado no cliente — chave de idempotência no servidor */
  id: string;
  company_id: string;
  branch_id: string | null;
  device_id: string;
  type: "sale" | "customer_upsert" | "stock_delta" | "cash_movement";
  payload: any;
  status: OutboxStatus;
  attempts: number;
  last_error: string | null;
  created_at_local: string;
  synced_at: string | null;
  /** Número provisório mostrado no cupom offline */
  local_number: string | null;
  /** Número definitivo devolvido pelo servidor */
  server_number: string | null;
  server_id: string | null;
}

export interface SyncMeta {
  key: string;
  value: any;
}

export interface LocalConflict {
  id: string;
  operation_id: string;
  reason: string;
  details: string | null;
  created_at: string;
}

class PdvOfflineDB extends Dexie {
  products!: Table<LocalProduct, string>;
  customers!: Table<LocalCustomer, string>;
  salespeople!: Table<LocalSalesperson, string>;
  outbox!: Table<OutboxOperation, string>;
  meta!: Table<SyncMeta, string>;
  conflicts!: Table<LocalConflict, string>;

  constructor() {
    super("pdv_offline");
    this.version(1).stores({
      products: "id, company_id, sku, barcode, name, updated_at",
      customers: "id, company_id, cpf_cnpj, nome, updated_at",
      salespeople: "id, company_id",
      outbox: "id, company_id, status, created_at_local, type",
      meta: "key",
      conflicts: "id, operation_id, created_at",
    });
  }
}

export const localDB = new PdvOfflineDB();

/* ---------- meta helpers ---------- */

export async function getMeta<T = any>(key: string, fallback: T): Promise<T> {
  const row = await localDB.meta.get(key);
  return (row?.value ?? fallback) as T;
}

export async function setMeta(key: string, value: any) {
  await localDB.meta.put({ key, value });
}

export const metaKeys = {
  productsWatermark: (companyId: string) => `products_watermark_${companyId}`,
  customersWatermark: (companyId: string) => `customers_watermark_${companyId}`,
  lastFullSync: (companyId: string) => `last_full_sync_${companyId}`,
  localSequence: (companyId: string) => `local_sequence_${companyId}`,
  deviceId: "device_id",
};

/** Identificador estável desta máquina/caixa. */
export async function getDeviceId(): Promise<string> {
  let id = await getMeta<string | null>(metaKeys.deviceId, null);
  if (!id) {
    id = `CX-${crypto.randomUUID().slice(0, 8).toUpperCase()}`;
    await setMeta(metaKeys.deviceId, id);
  }
  return id;
}

/** Numeração provisória: OFF-<caixa>-<sequencial> */
export async function nextLocalNumber(companyId: string): Promise<string> {
  const device = await getDeviceId();
  const current = await getMeta<number>(metaKeys.localSequence(companyId), 0);
  const next = current + 1;
  await setMeta(metaKeys.localSequence(companyId), next);
  return `OFF-${device}-${String(next).padStart(4, "0")}`;
}

/* ---------- outbox helpers ---------- */

export async function enqueueOperation(
  op: Omit<OutboxOperation, "status" | "attempts" | "last_error" | "created_at_local" | "synced_at" | "server_number" | "server_id">
): Promise<OutboxOperation> {
  const record: OutboxOperation = {
    ...op,
    status: "pendente",
    attempts: 0,
    last_error: null,
    created_at_local: new Date().toISOString(),
    synced_at: null,
    server_number: null,
    server_id: null,
  };
  await localDB.outbox.put(record);
  return record;
}

export async function pendingOperations(companyId: string) {
  const rows = await localDB.outbox.where("company_id").equals(companyId).toArray();
  return rows
    .filter((r) => r.status === "pendente" || r.status === "erro")
    .sort((a, b) => a.created_at_local.localeCompare(b.created_at_local));
}

export async function countPending(companyId: string) {
  return (await pendingOperations(companyId)).length;
}

/** Aplica um delta de estoque no cache local para refletir a venda offline na tela. */
export async function applyLocalStockDelta(productId: string, delta: number) {
  const p = await localDB.products.get(productId);
  if (!p) return;
  await localDB.products.update(productId, {
    stock_quantity: Number(p.stock_quantity || 0) + delta,
  });
}
