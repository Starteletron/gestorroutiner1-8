import { supabase } from "@/integrations/supabase/client";
import {
  localDB,
  getMeta,
  setMeta,
  metaKeys,
  pendingOperations,
  type LocalProduct,
  type LocalCustomer,
} from "./db";

const PAGE = 1000;

/* ============ PULL (nuvem -> local) ============ */

export async function pullCatalog(companyId: string): Promise<{ products: number; customers: number }> {
  const productsCount = await pullProducts(companyId);
  const customersCount = await pullCustomers(companyId);
  await pullSalespeople(companyId);
  await setMeta(metaKeys.lastFullSync(companyId), new Date().toISOString());
  return { products: productsCount, customers: customersCount };
}

async function pullProducts(companyId: string): Promise<number> {
  const watermark = await getMeta<string | null>(metaKeys.productsWatermark(companyId), null);
  let from = 0;
  let total = 0;
  let maxUpdated = watermark;

  while (true) {
    let query = supabase
      .from("products")
      .select("*")
      .eq("company_id", companyId)
      .order("updated_at", { ascending: true })
      .range(from, from + PAGE - 1);
    if (watermark) query = query.gt("updated_at", watermark);

    const { data, error } = await query;
    if (error) throw error;
    if (!data || data.length === 0) break;

    const rows: LocalProduct[] = data.map((p: any) => ({
      id: p.id,
      company_id: p.company_id,
      name: p.name,
      sku: p.sku ?? null,
      barcode: p.barcode ?? null,
      price: Number(p.price || 0),
      price_bronze: p.price_bronze ?? null,
      price_prata: p.price_prata ?? null,
      price_ouro: p.price_ouro ?? null,
      stock_quantity: Number(p.stock_quantity || 0),
      reserved_quantity: p.reserved_quantity ?? 0,
      unit: p.unit ?? null,
      is_service: p.is_service ?? false,
      active: p.active ?? true,
      tipo_item: p.tipo_item ?? null,
      updated_at: p.updated_at ?? null,
      raw: p,
    }));

    await localDB.products.bulkPut(rows);
    total += rows.length;
    for (const r of rows) {
      if (r.updated_at && (!maxUpdated || r.updated_at > maxUpdated)) maxUpdated = r.updated_at;
    }
    if (data.length < PAGE) break;
    from += PAGE;
  }

  if (maxUpdated) await setMeta(metaKeys.productsWatermark(companyId), maxUpdated);
  total += await pullServices(companyId);
  return total;
}

/**
 * Espelha no cache local os SERVIÇOS do catálogo (`service_catalog`) ativos e
 * habilitados para o módulo "vendas" (Vendas / PDV). Eles entram na mesma
 * tabela local de produtos com `is_service = true` e `raw.service_catalog_id`,
 * para que a busca do PDV offline também encontre serviços.
 */
async function pullServices(companyId: string): Promise<number> {
  const { data, error } = await supabase
    .from("service_catalog" as any)
    .select("id, company_id, code, name, default_description, category, unit, default_price, suggested_amount, unit_cost, active, modules, updated_at")
    .eq("company_id", companyId)
    .eq("active", true);
  if (error) return 0;

  // Serviços já espelhados em `products` (coluna service_catalog_id) chegam pelo
  // pull de produtos — evita duplicar o mesmo serviço no cache local.
  let mirrored = new Set<string>();
  try {
    const { data: mirroredRows } = await supabase
      .from("products")
      .select("service_catalog_id")
      .eq("company_id", companyId)
      .not("service_catalog_id", "is", null);
    mirrored = new Set(
      ((mirroredRows || []) as any[]).map((r) => r.service_catalog_id).filter(Boolean),
    );
  } catch {
    /* coluna pode não existir em bases antigas */
  }

  const rows: LocalProduct[] = ((data || []) as any[])
    .filter((s) => !mirrored.has(s.id))
    .filter((s) => {
      const mods = Array.isArray(s.modules) ? s.modules : [];
      if (mods.length === 0) return true;
      return mods.some((m: string) => ["vendas", "pdv", "cotacoes", "area_cliente", "cliente"].includes(String(m)));
    })
    .map((s) => ({
      id: s.id,
      company_id: s.company_id,
      name: s.name,
      sku: s.code ?? null,
      barcode: null,
      price: Number(s.default_price ?? s.suggested_amount ?? 0) || 0,
      price_bronze: null,
      price_prata: null,
      price_ouro: null,
      stock_quantity: 999999,
      reserved_quantity: 0,
      unit: s.unit ?? null,
      is_service: true,
      active: true,
      tipo_item: "servico",
      updated_at: s.updated_at ?? null,
      raw: { ...s, service_catalog_id: s.id, is_service: true },
    }));
  if (rows.length) await localDB.products.bulkPut(rows);
  return rows.length;
}

async function pullCustomers(companyId: string): Promise<number> {
  const watermark = await getMeta<string | null>(metaKeys.customersWatermark(companyId), null);
  let from = 0;
  let total = 0;
  let maxUpdated = watermark;

  while (true) {
    let query = supabase
      .from("pdv_customers")
      .select("*")
      .eq("company_id", companyId)
      .order("updated_at", { ascending: true })
      .range(from, from + PAGE - 1);
    if (watermark) query = query.gt("updated_at", watermark);

    const { data, error } = await query;
    if (error) throw error;
    if (!data || data.length === 0) break;

    const rows: LocalCustomer[] = data.map((c: any) => ({
      id: c.id,
      company_id: c.company_id,
      nome: c.nome,
      cpf_cnpj: c.cpf_cnpj ?? null,
      telefone: c.telefone ?? null,
      email: c.email ?? null,
      trust_level: c.trust_level ?? null,
      updated_at: c.updated_at ?? null,
      raw: c,
    }));

    await localDB.customers.bulkPut(rows);
    total += rows.length;
    for (const r of rows) {
      if (r.updated_at && (!maxUpdated || r.updated_at > maxUpdated)) maxUpdated = r.updated_at;
    }
    if (data.length < PAGE) break;
    from += PAGE;
  }

  if (maxUpdated) await setMeta(metaKeys.customersWatermark(companyId), maxUpdated);
  return total;
}

async function pullSalespeople(companyId: string) {
  const { data } = await supabase
    .from("company_salespeople")
    .select("id, company_id, nome, updated_at")
    .eq("company_id", companyId);
  if (!data) return;
  await localDB.salespeople.bulkPut(
    data.map((s: any) => ({
      id: s.id,
      company_id: s.company_id,
      nome: s.nome,
      updated_at: s.updated_at ?? null,
    }))
  );
}

/* ============ PUSH (local -> nuvem) ============ */

export interface PushResult {
  sent: number;
  conflicts: number;
  errors: number;
}

export async function pushOutbox(companyId: string): Promise<PushResult> {
  const ops = await pendingOperations(companyId);
  if (ops.length === 0) return { sent: 0, conflicts: 0, errors: 0 };

  const result: PushResult = { sent: 0, conflicts: 0, errors: 0 };

  // Envia em lotes de 20, sequencialmente (ordem importa para o estoque)
  for (let i = 0; i < ops.length; i += 20) {
    const batch = ops.slice(i, i + 20);
    await localDB.outbox.bulkPut(batch.map((o) => ({ ...o, status: "enviando" as const })));

    const { data, error } = await supabase.functions.invoke("pdv-sync", {
      body: {
        company_id: companyId,
        operations: batch.map((o) => ({
          id: o.id,
          type: o.type,
          payload: o.payload,
          created_at_local: o.created_at_local,
          local_number: o.local_number,
          device_id: o.device_id,
          branch_id: o.branch_id,
        })),
      },
    });

    if (error) {
      await localDB.outbox.bulkPut(
        batch.map((o) => ({
          ...o,
          status: "erro" as const,
          attempts: o.attempts + 1,
          last_error: error.message,
        }))
      );
      result.errors += batch.length;
      break; // rede caiu de novo — tenta na próxima rodada
    }

    const results: any[] = (data as any)?.results || [];
    for (const op of batch) {
      const r = results.find((x) => x.id === op.id);
      if (!r) {
        await localDB.outbox.update(op.id, { status: "erro", attempts: op.attempts + 1, last_error: "Sem resposta do servidor" });
        result.errors++;
        continue;
      }
      if (r.status === "ok") {
        await localDB.outbox.update(op.id, {
          status: "enviado",
          synced_at: new Date().toISOString(),
          server_id: r.server_id ?? null,
          server_number: r.server_number ? String(r.server_number) : null,
          last_error: null,
        });
        result.sent++;
      } else if (r.status === "conflict") {
        await localDB.outbox.update(op.id, {
          status: "conflito",
          synced_at: new Date().toISOString(),
          server_id: r.server_id ?? null,
          server_number: r.server_number ? String(r.server_number) : null,
          last_error: r.reason || "Conflito",
        });
        await localDB.conflicts.put({
          id: crypto.randomUUID(),
          operation_id: op.id,
          reason: r.reason || "Conflito",
          details: r.details ?? null,
          created_at: new Date().toISOString(),
        });
        result.conflicts++;
      } else {
        await localDB.outbox.update(op.id, {
          status: "erro",
          attempts: op.attempts + 1,
          last_error: r.error || "Erro desconhecido",
        });
        result.errors++;
      }
    }
  }

  return result;
}

export async function fullSync(companyId: string) {
  const push = await pushOutbox(companyId);
  const pull = await pullCatalog(companyId);
  return { push, pull };
}

/** Espelha uma lista de produtos já carregada da nuvem no banco local. */
export async function cacheProductsLocally(companyId: string, products: any[]) {
  if (!products?.length) return;
  const rows: LocalProduct[] = products.map((p: any) => ({
    id: p.id,
    company_id: p.company_id ?? companyId,
    name: p.name,
    sku: p.sku ?? null,
    barcode: p.barcode ?? null,
    price: Number(p.price || 0),
    price_bronze: p.price_bronze ?? null,
    price_prata: p.price_prata ?? null,
    price_ouro: p.price_ouro ?? null,
    stock_quantity: Number(p.stock_quantity || 0),
    reserved_quantity: p.reserved_quantity ?? 0,
    unit: p.unit ?? null,
    is_service: p.is_service ?? false,
    active: p.active ?? true,
    tipo_item: p.tipo_item ?? null,
    updated_at: p.updated_at ?? null,
    raw: p,
  }));
  await localDB.products.bulkPut(rows);
}

/** Espelha clientes já carregados da nuvem no banco local. */
export async function cacheCustomersLocally(companyId: string, customers: any[]) {
  if (!customers?.length) return;
  const rows: LocalCustomer[] = customers.map((c: any) => ({
    id: c.id,
    company_id: c.company_id ?? companyId,
    nome: c.nome,
    cpf_cnpj: c.cpf_cnpj ?? null,
    telefone: c.telefone ?? null,
    email: c.email ?? null,
    trust_level: c.trust_level ?? null,
    updated_at: c.updated_at ?? null,
    raw: c,
  }));
  await localDB.customers.bulkPut(rows);
}
