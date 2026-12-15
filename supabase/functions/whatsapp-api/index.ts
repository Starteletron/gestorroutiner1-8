import { corsHeaders } from "npm:@supabase/supabase-js@2/cors";
import { createClient } from "npm:@supabase/supabase-js@2";
import { z } from "npm:zod@3";
import { adminClient, HttpError, WhatsAppService } from "../_shared/whatsapp/service.ts";

const Body = z.object({
  action: z.enum(["status", "connect", "refresh", "disconnect", "send", "send_client"]),
  scope: z.enum(["TENANT", "COMPANY"]),
  company_id: z.string().uuid().nullish(),
  connection_id: z.string().uuid().nullish(),
  phone: z.string().max(20).optional(),
  to: z.string().min(8).max(20).optional(),
  text: z.string().max(4000).optional(),
  file_url: z.string().url().max(2000).optional(),
  file_name: z.string().max(200).optional(),
  document_ref: z.string().max(300).optional(),
  source_type: z.enum(["tax", "installment"]).optional(),
  source_id: z.string().uuid().optional(),
});

const json = (b: unknown, status = 200) =>
  new Response(JSON.stringify(b), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  try {
    const auth = req.headers.get("Authorization");
    if (!auth?.startsWith("Bearer ")) return json({ error: "Não autenticado" }, 401);
    const userClient = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_ANON_KEY")!, {
      global: { headers: { Authorization: auth } },
    });
    const { data: u, error: ue } = await userClient.auth.getUser(auth.slice(7));
    if (ue || !u?.user) return json({ error: "Não autenticado" }, 401);

    const parsed = Body.safeParse(await req.json().catch(() => ({})));
    if (!parsed.success) return json({ error: parsed.error.flatten().fieldErrors }, 400);
    const b = parsed.data;

    const svc = new WhatsAppService(adminClient(), null);
    const owner = await svc.resolveOwner(u.user.id, b.scope, b.company_id);

    switch (b.action) {
      case "status": {
        const c = await svc.getDefault(owner);
        svc.assertConnectionId(c, b.connection_id);
        return json({ connection: svc.sanitize(c) });
      }
      case "connect": return json(await svc.connect(owner, u.user.id, b.connection_id, b.phone));
      case "refresh": return json(await svc.refresh(owner, b.connection_id));
      case "disconnect": return json(await svc.disconnect(owner, b.connection_id));
      case "send_client": {
        if (!b.company_id || !b.text) return json({ error: "Informe empresa e mensagem" }, 400);
        return json(await svc.sendToCompany(owner, u.user.id, b.company_id, {
          text: b.text, documentRef: b.document_ref,
          source: b.source_type && b.source_id ? { type: b.source_type, id: b.source_id } : undefined,
        }));
      }
      case "send": {
        if (!b.to || (!b.text && !b.file_url)) return json({ error: "Informe destinatário e mensagem" }, 400);
        return json(await svc.send(owner, u.user.id, {
          requestedId: b.connection_id, to: b.to, text: b.text, fileUrl: b.file_url, fileName: b.file_name, documentRef: b.document_ref,
        }));
      }
    }
  } catch (e) {
    const status = e instanceof HttpError ? e.status : 500;
    const msg = e instanceof Error ? e.message : "Erro interno";
    console.error("whatsapp-api error", status, msg);
    return json({ error: msg }, status);
  }
});
