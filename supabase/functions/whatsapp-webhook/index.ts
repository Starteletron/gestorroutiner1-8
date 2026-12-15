import { corsHeaders } from "npm:@supabase/supabase-js@2/cors";
import { adminClient } from "../_shared/whatsapp/service.ts";
import { UazapiProvider } from "../_shared/whatsapp/uazapi.provider.ts";

function safeEq(a: string, b: string) {
  if (a.length !== b.length) return false;
  let r = 0;
  for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return r === 0;
}

const ok = () => new Response("ok", { headers: corsHeaders });

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return ok();
  if (req.method !== "POST") return new Response("method", { status: 405, headers: corsHeaders });
  const url = new URL(req.url);
  const cid = url.searchParams.get("c") ?? "";
  const s = url.searchParams.get("s") ?? "";
  if (!/^[0-9a-f-]{36}$/i.test(cid) || !s) return new Response("forbidden", { status: 403, headers: corsHeaders });

  const db = adminClient();
  const { data: sec } = await db.from("whatsapp_connection_secrets").select("instance_token, webhook_secret").eq("connection_id", cid).maybeSingle();
  if (!sec || !safeEq(sec.webhook_secret, s)) return new Response("forbidden", { status: 403, headers: corsHeaders });

  const payload = await req.json().catch(() => null);
  if (!payload) return ok();
  // Parser only; no admin token needed to parse.
  const ev = new UazapiProvider("http://unused", "").parseWebhook(payload);
  if (ev.instanceToken && sec.instance_token && !safeEq(ev.instanceToken, sec.instance_token)) {
    return new Response("forbidden", { status: 403, headers: corsHeaders });
  }
  if (ev.kind === "other") return ok();

  const key = ev.eventKey ?? `${cid}:${await crypto.subtle.digest("SHA-256", new TextEncoder().encode(JSON.stringify(payload))).then((h) => Array.from(new Uint8Array(h)).map((x) => x.toString(16).padStart(2, "0")).join(""))}`;
  // Log WITHOUT token (payload stripped of sensitive fields)
  const { token: _t, BaseUrl: _b, ...clean } = payload as Record<string, unknown>;
  const { error: dup } = await db.from("whatsapp_events_log").insert({ connection_id: cid, event_key: key, event_type: ev.kind, payload: clean });
  if (dup) return ok(); // duplicate -> idempotent

  if (ev.kind === "connection" && ev.status) {
    const patch: Record<string, unknown> = { status: ev.status, last_status_at: new Date().toISOString() };
    if (ev.phoneNumber) patch.phone_number = ev.phoneNumber;
    await db.from("whatsapp_connections").update(patch).eq("id", cid);
  } else if (ev.kind === "message_status" && ev.messageIds?.length) {
    // Only provider-confirmed transitions; never invent or downgrade status.
    const raw = String(ev.messageState ?? "").toLowerCase();
    const st = raw.includes("read") || raw.includes("played") ? "read"
      : raw.includes("deliver") ? "delivered"
      : raw.includes("fail") || raw.includes("error") ? "failed" : null;
    if (st) {
      const allowedFrom = st === "read" ? ["pending", "sent", "delivered"] : st === "delivered" ? ["pending", "sent"] : ["pending", "sent"];
      await db.from("whatsapp_messages").update({ status: st, updated_at: new Date().toISOString() })
        .eq("connection_id", cid).in("external_message_id", ev.messageIds).in("status", allowedFrom);
    }
  }
  return ok();
});
