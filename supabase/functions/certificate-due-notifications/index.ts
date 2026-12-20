// Notificações automáticas de vencimento de certificados digitais (e-mail via Resend + WhatsApp via whatsapp-api/UAZAPI).
// Executada pelo cron horário (x-cron-token) e manualmente pelo painel (JWT do usuário).
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SERVICE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const RESEND_API_KEY = Deno.env.get("RESEND_API_KEY") || "";
const FROM_EMAIL = Deno.env.get("CERT_NOTIFY_FROM") || "Gestor Routiner <noreply@gestorroutiner.com>";

const admin = createClient(SUPABASE_URL, SERVICE_KEY, { auth: { persistSession: false } });

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-cron-token",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const STAGES = [20, 10, 5, 4, 3, 2, 1, 0, -1];

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { ...CORS, "Content-Type": "application/json" } });
}

function todayInTz(tz: string): { ymd: string; hour: number } {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: tz || "America/Sao_Paulo",
    year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", hour12: false,
  }).formatToParts(new Date());
  const get = (t: string) => parts.find((p) => p.type === t)?.value || "";
  return { ymd: `${get("year")}-${get("month")}-${get("day")}`, hour: Number(get("hour")) };
}

function daysBetween(fromYmd: string, toYmd: string): number {
  const a = Date.UTC(Number(fromYmd.slice(0, 4)), Number(fromYmd.slice(5, 7)) - 1, Number(fromYmd.slice(8, 10)));
  const b = Date.UTC(Number(toYmd.slice(0, 4)), Number(toYmd.slice(5, 7)) - 1, Number(toYmd.slice(8, 10)));
  return Math.round((b - a) / 86400000);
}

function fmtDate(ymd: string): string {
  if (!ymd) return "—";
  return `${ymd.slice(8, 10)}/${ymd.slice(5, 7)}/${ymd.slice(0, 4)}`;
}

function fmtCnpj(v?: string | null): string {
  const d = String(v || "").replace(/\D/g, "");
  if (d.length !== 14) return v || "—";
  return `${d.slice(0, 2)}.${d.slice(2, 5)}.${d.slice(5, 8)}/${d.slice(8, 12)}-${d.slice(12)}`;
}

function typeLabel(t?: string | null): string {
  if (!t) return "Não informado";
  const map: Record<string, string> = {
    A1_PJ: "A1 Pessoa Jurídica", A1_PF: "A1 Pessoa Física",
    A3_PJ: "A3 Pessoa Jurídica", A3_PF: "A3 Pessoa Física",
    A1: "A1", A3: "A3", OUTRO: "Outro tipo",
  };
  return map[t] || t;
}

function normalizePhone(raw?: string | null): string | null {
  const d = String(raw || "").replace(/\D/g, "");
  if (d.length < 10) return null;
  return d.startsWith("55") && d.length >= 12 ? d : `55${d}`;
}

function defaultTemplate(stage: number): { subject: string; body: string } {
  const subjectBase = "Certificado digital de {empresa}";
  if (stage === 0) {
    return {
      subject: `[ALERTA] ${subjectBase} vence hoje ({data})`,
      body: "ALERTA DE VENCIMENTO!\n\nO certificado digital da empresa {empresa}, CNPJ {cnpj}, vence hoje ({data}).\n\nTipo de certificado: {tipo}.\n\nÉ importante providenciar a renovação imediatamente para evitar problemas nas operações fiscais.",
    };
  }
  if (stage < 0) {
    return {
      subject: `[URGENTE] ${subjectBase} venceu em {data}`,
      body: "ALERTA: CERTIFICADO VENCIDO!\n\nO certificado digital da empresa {empresa}, CNPJ {cnpj}, venceu ontem, em {data}.\n\nTipo de certificado: {tipo}.\n\nSolicitamos prioridade na regularização para restabelecer as operações que dependem do certificado.",
    };
  }
  if (stage <= 2) {
    return {
      subject: `[URGENTE] ${subjectBase} vence em {dias} dia(s)`,
      body: "ALERTA URGENTE!\n\nO certificado digital da empresa {empresa}, CNPJ {cnpj}, vence em {dias} dia(s), no dia {data}.\n\nTipo de certificado: {tipo}.\n\nProvidencie a renovação com urgência para não interromper as operações fiscais e contábeis.",
    };
  }
  if (stage <= 5) {
    return {
      subject: `${subjectBase} vence em {dias} dias`,
      body: "Olá! O certificado digital da empresa {empresa}, CNPJ {cnpj}, vence em {dias} dias, no dia {data}.\n\nTipo de certificado: {tipo}.\n\nEstamos próximos do vencimento: recomendamos iniciar a renovação o quanto antes para evitar interrupções nos serviços fiscais e contábeis.",
    };
  }
  return {
    subject: `${subjectBase} vence em {dias} dias`,
    body: "Olá! Informamos que o certificado digital da empresa {empresa}, CNPJ {cnpj}, vencerá em {dias} dias, no dia {data}.\n\nTipo de certificado: {tipo}.\n\nSolicitamos que seja providenciada a renovação com antecedência para evitar interrupções nos serviços fiscais e contábeis.",
  };
}

function fill(text: string, vars: Record<string, string>): string {
  return String(text || "").replace(/\{(\w+)\}/g, (m, k: string) => (vars[k] !== undefined ? vars[k] : m));
}

function emailHtml(body: string, vars: Record<string, string>): string {
  const paragraphs = body.split(/\n{2,}/).map((p) =>
    `<p style="margin:0 0 14px;line-height:1.6;color:#1e293b">${p.replace(/\n/g, "<br/>")}</p>`
  ).join("");
  return `<!doctype html><html><body style="margin:0;background:#f1f5f9;padding:24px;font-family:Arial,Helvetica,sans-serif">
  <div style="max-width:600px;margin:0 auto;background:#ffffff;border-radius:12px;overflow:hidden;border:1px solid #e2e8f0">
    <div style="background:#0f172a;color:#ffffff;padding:18px 24px">
      <div style="font-size:16px;font-weight:700">${vars.escritorio}</div>
      <div style="font-size:12px;opacity:.8;margin-top:2px">Alerta de vencimento de certificado digital</div>
    </div>
    <div style="padding:24px;font-size:14px">${paragraphs}
      <table style="width:100%;border-collapse:collapse;margin-top:8px;font-size:13px">
        <tr><td style="padding:6px 0;color:#64748b">Empresa</td><td style="padding:6px 0;color:#0f172a;font-weight:600">${vars.empresa}</td></tr>
        <tr><td style="padding:6px 0;color:#64748b">CNPJ</td><td style="padding:6px 0;color:#0f172a">${vars.cnpj}</td></tr>
        <tr><td style="padding:6px 0;color:#64748b">Tipo</td><td style="padding:6px 0;color:#0f172a">${vars.tipo}</td></tr>
        <tr><td style="padding:6px 0;color:#64748b">Vencimento</td><td style="padding:6px 0;color:#0f172a">${vars.data}</td></tr>
        <tr><td style="padding:6px 0;color:#64748b">Responsável técnico</td><td style="padding:6px 0;color:#0f172a">${vars.responsavel}</td></tr>
      </table>
    </div>
    <div style="padding:14px 24px;background:#f8fafc;color:#64748b;font-size:11px">Mensagem automática enviada por ${vars.escritorio}.</div>
  </div></body></html>`;
}

async function sendEmail(to: string, subject: string, html: string): Promise<{ ok: boolean; id?: string; error?: string }> {
  if (!RESEND_API_KEY) return { ok: false, error: "RESEND_API_KEY não configurada no projeto" };
  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${RESEND_API_KEY}`, "Content-Type": "application/json" },
    body: JSON.stringify({ from: FROM_EMAIL, to: [to], subject, html }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) return { ok: false, error: data?.message || `Resend HTTP ${res.status}` };
  return { ok: true, id: data?.id };
}

async function sendWhatsApp(tenantId: string, to: string, text: string): Promise<{ ok: boolean; id?: string; error?: string }> {
  const { data: conn } = await admin
    .from("whatsapp_connections")
    .select("id, status")
    .eq("tenant_id", tenantId)
    .eq("owner_type", "TENANT")
    .order("is_default", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (!conn) return { ok: false, error: "Nenhuma conexão de WhatsApp do escritório cadastrada" };
  if (conn.status !== "CONNECTED") return { ok: false, error: `WhatsApp do escritório desconectado (${conn.status})` };
  const res = await fetch(`${SUPABASE_URL}/functions/v1/whatsapp-api`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${SERVICE_KEY}`,
      apikey: SERVICE_KEY,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ action: "send", scope: "TENANT", connection_id: conn.id, to, text }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) return { ok: false, error: data?.error || `whatsapp-api HTTP ${res.status}` };
  if (data?.status === "sent" || data?.status === "delivered") return { ok: true, id: data?.message_id || data?.id };
  return { ok: false, error: data?.error || `Status do provedor: ${data?.status || "desconhecido"}` };
}

interface Recipient { kind: string; name: string; email?: string | null; phone?: string | null; channels: string[] }

async function resolveRecipients(tenantId: string, companyId: string, settings: any): Promise<Recipient[]> {
  const out: Recipient[] = [];
  const seen = new Set<string>();
  const push = (r: Recipient) => {
    const key = `${r.kind}|${(r.email || "").toLowerCase()}|${r.phone || ""}`;
    if (seen.has(key)) return;
    if (!r.email && !r.phone) return;
    seen.add(key);
    out.push(r);
  };

  // Responsáveis técnicos (principal e secundários)
  const { data: links } = await admin
    .from("company_responsaveis_tecnicos")
    .select("principal, responsavel:responsaveis_tecnicos(id, nome, email, celular, telefone, ativo)")
    .eq("company_id", companyId);
  for (const l of links || []) {
    const r: any = (l as any).responsavel;
    if (!r || r.ativo === false) continue;
    const isPrincipal = !!(l as any).principal;
    if (isPrincipal && !settings.notify_rt_principal) continue;
    if (!isPrincipal && !settings.notify_rt_secundarios) continue;
    push({
      kind: isPrincipal ? "rt_principal" : "rt_secundario",
      name: r.nome,
      email: r.email,
      phone: normalizePhone(r.celular || r.telefone),
      channels: ["email", "whatsapp"],
    });
  }

  // Colaborador responsável pelo atendimento da empresa
  if (settings.notify_colaborador) {
    const { data: resp } = await admin
      .from("company_responsibles")
      .select("user_id")
      .eq("company_id", companyId);
    const userIds = [...new Set((resp || []).map((r: any) => r.user_id).filter(Boolean))];
    if (userIds.length) {
      const { data: profs } = await admin
        .from("profiles")
        .select("full_name, email")
        .in("id", userIds);
      for (const p of profs || []) {
        if (!p.email) continue;
        push({ kind: "colaborador", name: p.full_name || p.email, email: p.email, phone: null, channels: ["email"] });
      }
    }
  }

  // Administrador do escritório (usuários internos com papel socio_admin do mesmo escritório)
  if (settings.notify_admin) {
    const { data: adminRoles } = await admin
      .from("user_roles")
      .select("user_id")
      .eq("role", "socio_admin");
    const adminIds = [...new Set((adminRoles || []).map((r: any) => r.user_id).filter(Boolean))];
    if (adminIds.length) {
      const { data: profs } = await admin
        .from("profiles")
        .select("full_name, email")
        .eq("tenant_id", tenantId)
        .in("id", adminIds);
      for (const p of profs || []) {
        if (!p.email) continue;
        push({ kind: "admin", name: p.full_name || p.email, email: p.email, phone: null, channels: ["email"] });
      }
    }
  }

  // Outros contatos cadastrados (por empresa ou gerais do escritório)
  if (settings.notify_outros) {
    const { data: extras } = await admin
      .from("certificate_notification_recipients")
      .select("name, email, phone, channels, company_id, active")
      .eq("tenant_id", tenantId)
      .eq("active", true)
      .or(`company_id.eq.${companyId},company_id.is.null`);
    for (const e of extras || []) {
      push({
        kind: "outro",
        name: e.name,
        email: e.email,
        phone: normalizePhone(e.phone),
        channels: Array.isArray(e.channels) && e.channels.length ? e.channels : ["email", "whatsapp"],
      });
    }
  }

  return out;
}

async function processTenant(tenantId: string, settings: any, mode: string) {
  const tz = settings.timezone || "America/Sao_Paulo";
  const { ymd: today } = todayInTz(tz);
  const stages: number[] = Array.isArray(settings.stages) && settings.stages.length ? settings.stages : STAGES;

  const { data: tenant } = await admin.from("tenants").select("nome").eq("id", tenantId).maybeSingle();
  const escritorio = tenant?.nome || "Gestor Routiner";

  const { data: companies } = await admin
    .from("companies")
    .select("id, razao_social, nome_fantasia, cnpj, tenant_id, certificado_digital_tipo, certificado_digital_vencimento, certificate_type, certificate_valid_until, certificate_status")
    .eq("tenant_id", tenantId);

  const { data: companySettings } = await admin
    .from("certificate_notification_company_settings")
    .select("company_id, alerts_enabled, email_enabled, whatsapp_enabled")
    .eq("tenant_id", tenantId);
  const csMap = new Map<string, any>((companySettings || []).map((c: any) => [c.company_id, c]));

  const results: any[] = [];
  let sent = 0, failed = 0, skipped = 0;

  for (const c of companies || []) {
    const validUntilRaw = (c as any).certificado_digital_vencimento || (c as any).certificate_valid_until;
    if (!validUntilRaw) continue;
    const validUntil = String(validUntilRaw).slice(0, 10);
    const days = daysBetween(today, validUntil);
    if (!stages.includes(days)) continue;

    const cs = csMap.get(c.id);
    if (cs && cs.alerts_enabled === false) { skipped++; continue; }
    const emailOn = settings.email_enabled !== false && (!cs || cs.email_enabled !== false);
    const waOn = settings.whatsapp_enabled !== false && (!cs || cs.whatsapp_enabled !== false);
    if (!emailOn && !waOn) { skipped++; continue; }

    const tipo = (c as any).certificado_digital_tipo || (c as any).certificate_type || null;
    const recipients = await resolveRecipients(tenantId, c.id, settings);
    if (recipients.length === 0) { skipped++; continue; }

    const tpl = (settings.templates && (settings.templates[String(days)] || settings.templates[days])) || defaultTemplate(days);
    const rtPrincipal = recipients.find((r) => r.kind === "rt_principal")?.name || "—";
    const vars: Record<string, string> = {
      empresa: (c as any).razao_social || (c as any).nome_fantasia || "Empresa",
      cnpj: fmtCnpj((c as any).cnpj),
      tipo: typeLabel(tipo),
      data: fmtDate(validUntil),
      dias: String(Math.max(days, 0)),
      atraso: String(Math.max(-days, 0)),
      responsavel: rtPrincipal,
      escritorio,
    };
    const subject = fill(tpl.subject || defaultTemplate(days).subject, vars);
    const body = fill(tpl.body || defaultTemplate(days).body, vars);

    for (const r of recipients) {
      const channels: string[] = [];
      if (emailOn && r.email && r.channels.includes("email")) channels.push("email");
      if (waOn && r.phone && r.channels.includes("whatsapp")) channels.push("whatsapp");

      for (const channel of channels) {
        const recipientKey = channel === "email" ? String(r.email).toLowerCase() : String(r.phone);
        const key = [c.id, validUntil, days, channel, recipientKey].join("|");

        // Idempotência: insere o registro; se já existir, não reenvia.
        const { data: inserted, error: insErr } = await admin
          .from("certificate_notification_log")
          .insert({
            tenant_id: tenantId,
            company_id: c.id,
            certificate_valid_until: validUntil,
            certificate_type: tipo,
            stage_days: days,
            channel,
            recipient_kind: r.kind,
            recipient_name: r.name,
            recipient_email: channel === "email" ? r.email : null,
            recipient_phone: channel === "whatsapp" ? r.phone : null,
            status: "pending",
            idempotency_key: key,
            trigger_source: mode,
          })
          .select("id")
          .maybeSingle();
        if (insErr) {
          if (/duplicate key|unique/i.test(String(insErr.message))) { skipped++; continue; }
          failed++;
          results.push({ company: vars.empresa, stage: String(days), channel, recipient: r.name, status: "failed", detail: insErr.message });
          continue;
        }
        const logId = inserted?.id;

        let res: { ok: boolean; id?: string; error?: string };
        if (channel === "email") {
          res = await sendEmail(String(r.email), subject, emailHtml(body, vars));
        } else {
          res = await sendWhatsApp(tenantId, String(r.phone), body);
        }

        await admin
          .from("certificate_notification_log")
          .update({
            status: res.ok ? "sent" : "failed",
            provider_message_id: res.id || null,
            error: res.ok ? null : (res.error || "Falha no envio"),
          })
          .eq("id", logId);

        if (res.ok) sent++; else failed++;
        results.push({
          company: vars.empresa, stage: String(days), channel, recipient: r.name,
          status: res.ok ? "sent" : "failed", detail: res.ok ? undefined : res.error,
        });
      }
    }
  }

  await admin
    .from("certificate_notification_settings")
    .update({ last_run_at: new Date().toISOString() })
    .eq("tenant_id", tenantId);

  return { processed: results.length, sent, failed, skipped, results };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  try {
    const body = await req.json().catch(() => ({}));
    const mode = body?.mode || "cron";

    // Autorização: cron token ou usuário autenticado
    const cronToken = req.headers.get("x-cron-token");
    let authorized = false;
    if (cronToken) {
      const { data: secret } = await admin.from("fiscal_reminder_cron_secrets").select("token").limit(1).maybeSingle();
      authorized = !!secret?.token && secret.token === cronToken;
    }
    if (!authorized) {
      const authHeader = req.headers.get("Authorization") || "";
      const token = authHeader.replace(/^Bearer\s+/i, "");
      if (!token) return json({ error: "Não autorizado" }, 401);
      const { data: userData, error: userErr } = await admin.auth.getUser(token);
      if (userErr || !userData?.user) return json({ error: "Não autorizado" }, 401);
      authorized = true;
    }

    // Modo teste: envia uma mensagem de teste para o endereço informado
    if (mode === "test") {
      const channel = body.channel === "whatsapp" ? "whatsapp" : "email";
      const text = String(body.text || "Teste de notificação de vencimento de certificado digital do Gestor Routiner.");
      if (channel === "email") {
        const to = String(body.email || "").trim();
        if (!to) return json({ error: "Informe o e-mail de teste" }, 400);
        const res = await sendEmail(to, "Teste — Alertas de certificado digital", emailHtml(text, {
          empresa: "Empresa de teste", cnpj: "00.000.000/0000-00", tipo: "A1 Pessoa Jurídica",
          data: fmtDate(todayInTz("America/Sao_Paulo").ymd), responsavel: "Responsável técnico",
          escritorio: "Gestor Routiner",
        }));
        return json({ ok: res.ok, error: res.error, id: res.id }, res.ok ? 200 : 502);
      }
      const phone = normalizePhone(body.phone);
      if (!phone) return json({ error: "Informe um telefone válido com DDD" }, 400);
      const { data: prof } = await admin.from("profiles").select("tenant_id").eq("id", (await admin.auth.getUser((req.headers.get("Authorization") || "").replace(/^Bearer\s+/i, ""))).data.user?.id || "").maybeSingle();
      const tenantId = prof?.tenant_id;
      if (!tenantId) return json({ error: "Escritório não identificado" }, 400);
      const res = await sendWhatsApp(tenantId, phone, text);
      return json({ ok: res.ok, error: res.error, id: res.id }, res.ok ? 200 : 502);
    }

    const { data: settingsRows } = await admin.from("certificate_notification_settings").select("*");
    const nowHourByTz = new Map<string, number>();
    let totals = { processed: 0, sent: 0, failed: 0, skipped: 0, results: [] as any[] };

    for (const s of settingsRows || []) {
      if (s.enabled === false) continue;
      const tz = s.timezone || "America/Sao_Paulo";
      if (!nowHourByTz.has(tz)) nowHourByTz.set(tz, todayInTz(tz).hour);
      const hour = nowHourByTz.get(tz)!;
      if (mode === "cron" && Number(s.send_hour ?? 8) !== hour) continue;
      const r = await processTenant(s.tenant_id, s, mode);
      totals = {
        processed: totals.processed + r.processed,
        sent: totals.sent + r.sent,
        failed: totals.failed + r.failed,
        skipped: totals.skipped + r.skipped,
        results: [...totals.results, ...r.results],
      };
    }

    return json(totals);
  } catch (e) {
    return json({ error: (e as Error).message || "Erro inesperado" }, 500);
  }
});
