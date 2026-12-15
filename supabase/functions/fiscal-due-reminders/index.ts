// Daily (and on-demand) fiscal due-date reminders: D-7/D-3/D-1/D-0.
// Cron and the manual button share the same eligibility rules and idempotency key,
// so a guide reminder is never sent twice for the same rule.
import { corsHeaders } from "npm:@supabase/supabase-js@2/cors";
import { createClient } from "npm:@supabase/supabase-js@2";
import { adminClient, HttpError, Owner, WhatsAppService } from "../_shared/whatsapp/service.ts";
import { FiscalSourceType, loadFiscalDoc } from "../_shared/whatsapp/fiscal-docs.ts";

const json = (b: unknown, status = 200) =>
  new Response(JSON.stringify(b), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });

const SETTINGS_KEY = "fiscal_reminders";
const ALLOWED_RULES = [7, 3, 1, 0];
const DEFAULT_SETTINGS = {
  enabled: false,
  rules: [7, 3, 1, 0],
  interval_min_seconds: 20,
  interval_max_seconds: 60,
  template_before: "Olá {{empresa}}! Lembrete: a guia {{guia}} no valor de {{valor}} vence em {{vencimento}} (faltam {{dias}} dia(s)). Segue o PDF para pagamento.",
  template_today: "Olá {{empresa}}! A guia {{guia}} no valor de {{valor}} vence hoje ({{vencimento}}). Segue o PDF para pagamento.",
};

function todaySP(): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(new Date());
}
function addDays(iso: string, n: number) {
  const d = new Date(iso + "T12:00:00Z"); d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}
const brDate = (iso: string) => iso.split("-").reverse().join("/");
const brl = (v: number | null) => v == null ? "a definir" : new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(v);
const fill = (t: string, vars: Record<string, string>) => t.replace(/\{\{(\w+)\}\}/g, (_, k) => vars[k] ?? "");

interface Result {
  company: string; guia: string; vencimento: string; regra: string; whatsapp: string; pdf: string;
  resultado: string; detalhe?: string; wa_link?: string;
}

async function loadSettings(db: any, tenantId: string) {
  const { data } = await db.from("office_settings").select("value").eq("tenant_id", tenantId).eq("key", SETTINGS_KEY).maybeSingle();
  let parsed: any = {};
  try { parsed = data?.value ? JSON.parse(data.value) : {}; } catch { parsed = {}; }
  const s = { ...DEFAULT_SETTINGS, ...parsed };
  s.rules = (Array.isArray(s.rules) ? s.rules : []).map(Number).filter((n: number) => ALLOWED_RULES.includes(n));
  s.interval_min_seconds = Math.max(5, Math.min(600, Number(s.interval_min_seconds) || 20));
  s.interval_max_seconds = Math.max(s.interval_min_seconds, Math.min(600, Number(s.interval_max_seconds) || s.interval_min_seconds));
  return s;
}

// Edge runtime has a wall-clock limit: stop before it and continue in a new invocation.
const TIME_BUDGET_MS = 110_000;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
class BudgetExceeded extends Error {}

async function continueLater(db: any, tenantId: string) {
  const { data: sec } = await db.from("fiscal_reminder_cron_secrets").select("token").limit(1).maybeSingle();
  if (!sec?.token) return;
  const p = fetch(`${Deno.env.get("SUPABASE_URL")}/functions/v1/fiscal-due-reminders`, {
    method: "POST", headers: { "Content-Type": "application/json", "x-cron-token": sec.token },
    body: JSON.stringify({ mode: "continue", tenant_id: tenantId }),
  }).catch((e) => console.error("continuation failed", e));
  // deno-lint-ignore no-explicit-any
  (globalThis as any).EdgeRuntime?.waitUntil?.(p);
}

async function processTenant(db: any, tenantId: string, trigger: "cron" | "manual", userId: string | null, startedAt = Date.now()): Promise<{ results: Result[]; pending: boolean }> {
  const settings = await loadSettings(db, tenantId);
  if (!settings.enabled || settings.rules.length === 0) return { results: [], pending: false };
  const { data: companies } = await db.from("companies").select("id, razao_social, nome_fantasia").eq("tenant_id", tenantId);
  const byId = new Map<string, any>((companies || []).map((c: any) => [c.id, c]));
  if (byId.size === 0) return { results: [], pending: false };
  const ids = [...byId.keys()];
  const today = todaySP();
  const svc = new WhatsAppService(db, null);
  const owner: Owner = { scope: "TENANT", tenantId, companyId: null, ownerId: tenantId };
  const conn = await svc.getDefault(owner);
  const connected = conn?.status === "CONNECTED";
  const results: Result[] = [];
  let sentBefore = false;
  try {

  for (const rule of settings.rules as number[]) {
    const due = addDays(today, rule);
    const candidates: { type: FiscalSourceType; id: string }[] = [];
    for (let i = 0; i < ids.length; i += 200) {
      const chunk = ids.slice(i, i + 200);
      const { data: taxes } = await db.from("company_tax_documents").select("id")
        .in("company_id", chunk).eq("data_vencimento", due).eq("pago", false);
      (taxes || []).forEach((t: any) => candidates.push({ type: "tax", id: t.id }));
      const { data: insts } = await db.from("company_installments").select("id").in("company_id", chunk).in("status", ["ativo", "em_atraso"]);
      const instIds = (insts || []).map((x: any) => x.id);
      if (instIds.length) {
        const { data: idocs } = await db.from("installment_documents").select("id")
          .in("installment_id", instIds).eq("data_vencimento", due).eq("pago", false);
        (idocs || []).forEach((d: any) => candidates.push({ type: "installment", id: d.id }));
      }
    }

    for (const c of candidates) {
      // Re-validate right before sending: still open, has PDF, belongs to this tenant.
      const doc = await loadFiscalDoc(db, c.type, c.id);
      if (!doc || !byId.has(doc.companyId) || !doc.dueDate) continue;
      const company = byId.get(doc.companyId);
      const nome = company.nome_fantasia || company.razao_social || "cliente";
      const base: Result = {
        company: nome, guia: doc.label, vencimento: brDate(doc.dueDate), regra: rule === 0 ? "D-0" : `D-${rule}`,
        whatsapp: connected ? "conectado" : "desconectado", pdf: doc.filePath ? "encontrado" : "não encontrado", resultado: "",
      };
      if (!doc.open) { results.push({ ...base, resultado: "ignorado", detalhe: doc.closedReason || "Guia não está em aberto" }); continue; }

      // Anti-ban pacing: random wait between real sends, within the time budget.
      if (sentBefore && connected) {
        const min = settings.interval_min_seconds * 1000, max = settings.interval_max_seconds * 1000;
        const wait = Math.round(min + Math.random() * (max - min));
        if (Date.now() - startedAt + wait > TIME_BUDGET_MS) throw new BudgetExceeded();
        await sleep(wait);
      }

      const key = `reminder:${doc.companyId}:${c.type}:${c.id}:${doc.competenceId ?? "-"}:${doc.dueDate}:D${rule}:whatsapp`;
      const { data: claim } = await db.from("fiscal_reminder_log").upsert({
        idempotency_key: key, tenant_id: tenantId, company_id: doc.companyId, source_type: c.type, source_id: c.id,
        due_date: doc.dueDate, rule_days: rule, channel: "whatsapp", status: "processing", trigger_source: trigger, created_by: userId,
      }, { onConflict: "idempotency_key", ignoreDuplicates: true }).select("id");
      if (!claim || claim.length === 0) { results.push({ ...base, resultado: "já enviado anteriormente" }); continue; }
      const logId = claim[0].id;

      const text = fill(rule === 0 ? settings.template_today : settings.template_before, {
        empresa: nome, guia: doc.label, vencimento: brDate(doc.dueDate), valor: brl(doc.valor), dias: String(rule),
      });
      try {
        const r: any = await svc.deliverToCompany(owner, userId, doc.companyId, { text, source: { type: c.type, id: c.id } });
        if (r.status === "sent") sentBefore = true;
        await db.from("fiscal_reminder_log").update({
          status: r.status, pdf_attached: !!r.pdf_attached, whatsapp_message_id: r.message_id ?? null, updated_at: new Date().toISOString(),
        }).eq("id", logId);
        results.push({
          ...base,
          resultado: r.status === "sent" ? "enviado" : "pendente manual",
          detalhe: r.status === "sent" ? undefined : "WhatsApp desconectado: anexe o PDF manualmente",
          wa_link: r.status === "manual_pending" ? `https://wa.me/${r.to}?text=${encodeURIComponent(text)}` : undefined,
        });
      } catch (e) {
        const m = e instanceof Error ? e.message : String(e);
        // Free the idempotency key so a later run can retry after the problem is fixed.
        await db.from("fiscal_reminder_log").update({
          status: "failed", detail: m.slice(0, 500), idempotency_key: `${key}:failed:${crypto.randomUUID()}`, updated_at: new Date().toISOString(),
        }).eq("id", logId);
        results.push({ ...base, resultado: "falhou", detalhe: m });
      }
    }
  }
  } catch (e) {
    if (e instanceof BudgetExceeded) return { results, pending: true };
    throw e;
  }
  return { results, pending: false };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  try {
    const db = adminClient();
    const cronToken = req.headers.get("x-cron-token");
    if (cronToken) {
      const { data: sec } = await db.from("fiscal_reminder_cron_secrets").select("token").limit(1).maybeSingle();
      if (!sec?.token || sec.token !== cronToken) return json({ error: "Não autorizado" }, 401);
      const body = await req.json().catch(() => ({}));
      let tenants: string[];
      if (typeof body?.tenant_id === "string" && /^[0-9a-f-]{36}$/i.test(body.tenant_id)) tenants = [body.tenant_id];
      else {
        const { data: rows } = await db.from("office_settings").select("tenant_id").eq("key", SETTINGS_KEY);
        tenants = [...new Set((rows || []).map((r: any) => r.tenant_id).filter(Boolean))] as string[];
      }
      // One tenant per invocation keeps pacing within the time limit; the rest chain onward.
      const [first, ...rest] = tenants;
      for (const t of rest) await continueLater(db, t);
      if (!first) return json({ ok: true, tenants: 0 });
      const r = await processTenant(db, first, "cron", null);
      if (r.pending) await continueLater(db, first);
      return json({ ok: true, tenant: first, processed: r.results.length, continuing: r.pending });
    }

    const auth = req.headers.get("Authorization");
    if (!auth?.startsWith("Bearer ")) return json({ error: "Não autenticado" }, 401);
    const userClient = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_ANON_KEY")!, {
      global: { headers: { Authorization: auth } },
    });
    const { data: u, error: ue } = await userClient.auth.getUser(auth.slice(7));
    if (ue || !u?.user) return json({ error: "Não autenticado" }, 401);
    const { data: isMaster } = await db.rpc("is_super_admin", { _user_id: u.user.id });
    const { data: profile } = await db.from("profiles").select("tenant_id, user_type").eq("id", u.user.id).maybeSingle();
    if (!profile?.tenant_id || (!isMaster && profile.user_type !== "internal")) return json({ error: "Somente usuários do escritório" }, 403);

    const settings = await loadSettings(db, profile.tenant_id);
    if (!settings.enabled) return json({ error: "Avisos de vencimento estão desativados. Ative e salve antes de executar." }, 409);
    const r = await processTenant(db, profile.tenant_id, "manual", u.user.id);
    if (r.pending) await continueLater(db, profile.tenant_id);
    return json({ ok: true, date: todaySP(), results: r.results, continuing: r.pending });
  } catch (e) {
    const status = e instanceof HttpError ? e.status : 500;
    const msg = e instanceof Error ? e.message : "Erro interno";
    console.error("fiscal-due-reminders error", status, msg);
    return json({ error: msg }, status);
  }
});
