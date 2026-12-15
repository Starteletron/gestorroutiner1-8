/// <reference lib="deno.ns" />
import { createClient } from "npm:@supabase/supabase-js@2";
import { corsHeaders } from "npm:@supabase/supabase-js@2/cors";

interface IncomingOp {
  id: string;
  type: "sale" | "customer_upsert" | "stock_delta" | "cash_movement" | "cash_session_open" | "cash_session_close";
  payload: any;
  created_at_local: string;
  local_number: string | null;
  device_id: string | null;
  branch_id: string | null;
}

interface OpResult {
  id: string;
  status: "ok" | "conflict" | "error";
  server_id?: string | null;
  server_number?: string | number | null;
  reason?: string;
  details?: string;
  error?: string;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });

  try {
    const authHeader = req.headers.get("Authorization") ?? "";
    if (!authHeader.startsWith("Bearer ")) {
      return json({ error: "Não autenticado" }, 401);
    }

    const url = Deno.env.get("SUPABASE_URL")!;
    const anon = Deno.env.get("SUPABASE_ANON_KEY")!;
    const service = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;

    const userClient = createClient(url, anon, {
      global: { headers: { Authorization: authHeader } },
    });
    const { data: userData, error: userErr } = await userClient.auth.getUser();
    if (userErr || !userData?.user) return json({ error: "Sessão inválida" }, 401);
    const userId = userData.user.id;

    const body = await req.json();
    const companyId: string = body?.company_id;
    const operations: IncomingOp[] = Array.isArray(body?.operations) ? body.operations : [];
    if (!companyId) return json({ error: "company_id obrigatório" }, 400);
    if (operations.length === 0) return json({ results: [] });
    if (operations.length > 100) return json({ error: "Lote muito grande" }, 400);

    // Autorização: o usuário precisa ter acesso à empresa
    const { data: canAccess, error: accessErr } = await userClient.rpc("can_access_company", {
      _user_id: userId,
      _company_id: companyId,
    });
    if (accessErr || canAccess !== true) return json({ error: "Sem acesso a esta empresa" }, 403);

    const admin = createClient(url, service);
    const results: OpResult[] = [];

    for (const op of operations) {
      try {
        if (op.type === "sale") {
          results.push(await applySale(admin, companyId, userId, op));
        } else if (op.type === "customer_upsert") {
          results.push(await applyCustomer(admin, companyId, op));
        } else if (op.type === "stock_delta") {
          results.push(await applyStockDelta(admin, companyId, userId, op));
        } else if (op.type === "cash_session_open") {
          results.push(await applyCashOpen(admin, companyId, userId, op));
        } else if (op.type === "cash_session_close") {
          results.push(await applyCashClose(admin, companyId, userId, op));
        } else if (op.type === "cash_movement") {
          results.push(await applyCashMovement(admin, companyId, userId, op));
        } else {
          results.push({ id: op.id, status: "error", error: `Tipo não suportado: ${op.type}` });
        }
      } catch (e) {
        results.push({ id: op.id, status: "error", error: (e as Error).message });
      }
    }

    return json({ results });
  } catch (e) {
    return json({ error: (e as Error).message }, 500);
  }
});

function json(payload: unknown, status = 200) {
  return new Response(JSON.stringify(payload), {
    headers: { ...corsHeaders, "Content-Type": "application/json" },
    status,
  });
}

async function registerConflict(
  admin: any,
  companyId: string,
  op: IncomingOp,
  reason: string,
  details: string,
) {
  await admin.from("pdv_sync_conflicts").insert({
    company_id: companyId,
    branch_id: op.branch_id,
    device_id: op.device_id,
    operation_type: op.type,
    client_operation_id: op.id,
    reason,
    details,
    payload: op.payload ?? {},
    status: "aberto",
  });
}

async function applySale(admin: any, companyId: string, userId: string, op: IncomingOp): Promise<OpResult> {
  // Idempotência: já existe?
  const { data: existing } = await admin
    .from("sales")
    .select("id, sale_number")
    .eq("client_operation_id", op.id)
    .maybeSingle();
  if (existing) {
    return { id: op.id, status: "ok", server_id: existing.id, server_number: existing.sale_number };
  }

  const p = op.payload || {};
  const items: any[] = Array.isArray(p.items) ? p.items : [];
  if (items.length === 0) return { id: op.id, status: "error", error: "Venda sem itens" };

  // Checagem de estoque (gera conflito, mas não bloqueia a venda)
  const conflictLines: string[] = [];
  const productIds = items.map((i) => i.product_id).filter(Boolean);
  if (productIds.length > 0) {
    const { data: prods } = await admin
      .from("products")
      .select("id, name, stock_quantity, is_service")
      .in("id", productIds);
    for (const item of items) {
      const prod = (prods || []).find((x: any) => x.id === item.product_id);
      if (!prod) {
        conflictLines.push(`Produto removido na nuvem: ${item.product_name || item.product_id}`);
        continue;
      }
      if (!prod.is_service && Number(prod.stock_quantity || 0) < Number(item.quantity || 0)) {
        conflictLines.push(
          `Estoque insuficiente para ${prod.name}: disponível ${prod.stock_quantity}, vendido ${item.quantity}`,
        );
      }
    }
  }

  const salePayload: any = {
    company_id: companyId,
    customer_name: p.customer_name ?? null,
    customer_document: p.customer_document ?? null,
    subtotal: Number(p.subtotal || 0),
    discount: Number(p.discount || 0),
    total: Number(p.total || 0),
    payment_method: p.payment_method || "dinheiro",
    parcelas: Number(p.parcelas || 1),
    sold_by: userId,
    salesperson_id: p.salesperson_id ?? null,
    quote_id: p.quote_id ?? null,
    notes: p.notes ?? null,
    client_operation_id: op.id,
    nf_pendente: true,
    offline_created_at: op.created_at_local,
    created_at: op.created_at_local,
  };

  const { data: sale, error: saleErr } = await admin.from("sales").insert(salePayload).select().single();
  if (saleErr) return { id: op.id, status: "error", error: saleErr.message };

  const { error: itemsErr } = await admin.from("sale_items").insert(
    items.map((i) => ({
      sale_id: sale.id,
      product_id: i.product_id ?? null,
      product_name: i.product_name,
      quantity: Number(i.quantity || 0),
      unit_price: Number(i.unit_price || 0),
      total: Number(i.total || 0),
      serial_number: i.serial_number ?? null,
      kit_instance_id: i.kit_instance_id ?? null,
    })),
  );
  if (itemsErr) return { id: op.id, status: "error", error: itemsErr.message };

  const isDelivery = p.is_delivery === true;
  const { data: delivery } = await admin.from("pdv_deliveries").insert({
    company_id: companyId,
    sale_id: sale.id,
    endereco_rua: p.endereco_rua || "Retirada no local",
    status: "venda",
    taxa_entrega: 0,
    client_operation_id: op.id,
  }).select("id").single();

  // Venda balcão: baixa imediata, usando o mesmo padrão de notas do trigger
  // logístico (reference_id + "Item ID") para que ele nunca debite de novo.
  if (!isDelivery && delivery?.id) {
    const { data: savedItems } = await admin
      .from("sale_items").select("id, product_id, quantity").eq("sale_id", sale.id);
    for (const si of savedItems || []) {
      if (!si.product_id) continue;
      const { data: prod } = await admin.from("products").select("company_id, is_service").eq("id", si.product_id).maybeSingle();
      if (!prod || prod.is_service) continue;
      await admin.from("stock_movements").insert({
        company_id: prod.company_id || companyId,
        product_id: si.product_id,
        type: "saida",
        quantity: Number(si.quantity || 0),
        reference_id: delivery.id,
        created_by: userId,
        notes: `Saída automática - Venda balcão PDV #${sale.sale_number ?? sale.id} - Item ID: ${si.id}`,
      });
    }
  }

  // Números de série vendidos
  const serials = items.map((i) => i.serial_number).filter((s) => typeof s === "string" && s.trim());
  for (const sn of serials) {
    const { data: upd } = await admin.from("product_serial_numbers")
      .update({ status: "vendido", updated_at: new Date().toISOString() })
      .eq("company_id", companyId).eq("serial_number", sn.trim()).eq("status", "disponivel")
      .select("id");
    if (!upd || upd.length === 0) conflictLines.push(`SN indisponível ou inexistente: ${sn}`);
  }

  if (p.cash_session_id && (p.payment_method || "dinheiro") === "dinheiro") {
    await admin.from("pdv_cash_movements").upsert({
      company_id: companyId, session_id: p.cash_session_id, branch_id: op.branch_id, device_id: op.device_id,
      type: "venda", amount: Number(p.total || 0), payment_method: "dinheiro", sale_id: sale.id,
      created_by: userId, occurred_at: op.created_at_local, client_operation_id: `sale:${op.id}`,
    }, { onConflict: "client_operation_id", ignoreDuplicates: true });
  }

  if (conflictLines.length > 0) {
    await registerConflict(
      admin,
      companyId,
      op,
      "Divergência de estoque",
      conflictLines.join(" | "),
    );
    return {
      id: op.id,
      status: "conflict",
      server_id: sale.id,
      server_number: sale.sale_number,
      reason: "Divergência de estoque",
      details: conflictLines.join(" | "),
    };
  }

  return { id: op.id, status: "ok", server_id: sale.id, server_number: sale.sale_number };
}

async function applyCustomer(admin: any, companyId: string, op: IncomingOp): Promise<OpResult> {
  const { data: existing } = await admin
    .from("pdv_customers")
    .select("id")
    .eq("client_operation_id", op.id)
    .maybeSingle();
  if (existing) return { id: op.id, status: "ok", server_id: existing.id };

  const p = op.payload || {};
  if (p.id) {
    const { data, error } = await admin
      .from("pdv_customers")
      .update({ ...p.fields })
      .eq("id", p.id)
      .eq("company_id", companyId)
      .select("id")
      .maybeSingle();
    if (error) return { id: op.id, status: "error", error: error.message };
    if (!data) {
      await registerConflict(admin, companyId, op, "Cliente não encontrado", `ID ${p.id}`);
      return { id: op.id, status: "conflict", reason: "Cliente não encontrado" };
    }
    return { id: op.id, status: "ok", server_id: data.id };
  }

  const { data, error } = await admin
    .from("pdv_customers")
    .insert({ ...p.fields, company_id: companyId, client_operation_id: op.id })
    .select("id")
    .single();
  if (error) return { id: op.id, status: "error", error: error.message };
  return { id: op.id, status: "ok", server_id: data.id };
}

async function applyStockDelta(admin: any, companyId: string, userId: string, op: IncomingOp): Promise<OpResult> {
  const { data: existing } = await admin
    .from("stock_movements")
    .select("id")
    .eq("client_operation_id", op.id)
    .maybeSingle();
  if (existing) return { id: op.id, status: "ok", server_id: existing.id };

  const p = op.payload || {};
  const { data, error } = await admin
    .from("stock_movements")
    .insert({
      company_id: companyId,
      product_id: p.product_id,
      type: p.type || (Number(p.quantity) < 0 ? "saida" : "entrada"),
      quantity: Math.abs(Number(p.quantity || 0)),
      notes: p.notes || "Ajuste offline do PDV",
      created_by: userId,
      client_operation_id: op.id,
    })
    .select("id")
    .single();
  if (error) return { id: op.id, status: "error", error: error.message };
  return { id: op.id, status: "ok", server_id: data.id };
}

async function validBranch(admin: any, companyId: string, branchId: string | null) {
  if (!branchId) return true;
  const { data } = await admin.from("pdv_branches").select("id").eq("id", branchId).eq("company_id", companyId).maybeSingle();
  return !!data;
}

async function applyCashOpen(admin: any, companyId: string, userId: string, op: IncomingOp): Promise<OpResult> {
  const { data: existing } = await admin.from("pdv_cash_sessions").select("id").eq("client_operation_id", op.id).maybeSingle();
  if (existing) return { id: op.id, status: "ok", server_id: existing.id };
  if (!(await validBranch(admin, companyId, op.branch_id))) return { id: op.id, status: "error", error: "Filial não pertence à empresa" };
  const p = op.payload || {};
  const { data, error } = await admin.from("pdv_cash_sessions").insert({
    company_id: companyId, branch_id: op.branch_id, device_id: op.device_id, register_code: p.register_code ?? null,
    opened_by: userId, opened_at: op.created_at_local, opening_amount: Number(p.opening_amount || 0),
    notes: p.notes ?? null, client_operation_id: op.id, status: "aberto",
  }).select("id").single();
  if (error) return { id: op.id, status: "error", error: error.message };
  return { id: op.id, status: "ok", server_id: data.id };
}

async function resolveSession(admin: any, companyId: string, p: any) {
  if (p.session_id) {
    const { data } = await admin.from("pdv_cash_sessions").select("*").eq("id", p.session_id).eq("company_id", companyId).maybeSingle();
    return data;
  }
  if (p.session_operation_id) {
    const { data } = await admin.from("pdv_cash_sessions").select("*").eq("client_operation_id", p.session_operation_id).eq("company_id", companyId).maybeSingle();
    return data;
  }
  return null;
}

async function applyCashClose(admin: any, companyId: string, userId: string, op: IncomingOp): Promise<OpResult> {
  const { data: done } = await admin.from("pdv_cash_sessions").select("id").eq("close_operation_id", op.id).maybeSingle();
  if (done) return { id: op.id, status: "ok", server_id: done.id };
  const p = op.payload || {};
  const session = await resolveSession(admin, companyId, p);
  if (!session) return { id: op.id, status: "error", error: "Sessão de caixa não encontrada" };
  if (session.status === "fechado") {
    await registerConflict(admin, companyId, op, "Caixa já fechado", `Sessão ${session.id}`);
    return { id: op.id, status: "conflict", server_id: session.id, reason: "Caixa já fechado" };
  }
  const { data: movs } = await admin.from("pdv_cash_movements").select("type, amount").eq("session_id", session.id);
  let expected = Number(session.opening_amount || 0);
  for (const m of movs || []) {
    const v = Number(m.amount || 0);
    expected += m.type === "sangria" || m.type === "troco" ? -v : v;
  }
  const counted = p.counted_amount != null ? Number(p.counted_amount) : null;
  const { error } = await admin.from("pdv_cash_sessions").update({
    status: "fechado", closed_by: userId, closed_at: op.created_at_local, expected_amount: expected,
    counted_amount: counted, difference_amount: counted != null ? counted - expected : null,
    close_operation_id: op.id, notes: p.notes ?? session.notes,
  }).eq("id", session.id);
  if (error) return { id: op.id, status: "error", error: error.message };
  return { id: op.id, status: "ok", server_id: session.id };
}

async function applyCashMovement(admin: any, companyId: string, userId: string, op: IncomingOp): Promise<OpResult> {
  const { data: existing } = await admin.from("pdv_cash_movements").select("id").eq("client_operation_id", op.id).maybeSingle();
  if (existing) return { id: op.id, status: "ok", server_id: existing.id };
  const p = op.payload || {};
  if (!["sangria", "suprimento", "ajuste", "troco"].includes(p.type)) return { id: op.id, status: "error", error: "Tipo de movimento inválido" };
  const amount = Number(p.amount);
  if (!Number.isFinite(amount) || amount <= 0) return { id: op.id, status: "error", error: "Valor inválido" };
  const session = await resolveSession(admin, companyId, p);
  if (!session) return { id: op.id, status: "error", error: "Sessão de caixa não encontrada" };
  const { data, error } = await admin.from("pdv_cash_movements").insert({
    company_id: companyId, session_id: session.id, branch_id: op.branch_id ?? session.branch_id, device_id: op.device_id,
    type: p.type, amount, payment_method: "dinheiro", reason: p.reason ?? null, created_by: userId,
    occurred_at: op.created_at_local, client_operation_id: op.id,
  }).select("id").single();
  if (error) return { id: op.id, status: "error", error: error.message };
  if (session.status === "fechado") {
    await registerConflict(admin, companyId, op, "Movimento após fechamento", `Sessão ${session.id}`);
    return { id: op.id, status: "conflict", server_id: data.id, reason: "Movimento após fechamento" };
  }
  return { id: op.id, status: "ok", server_id: data.id };
}
