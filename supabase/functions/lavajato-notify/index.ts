import { corsHeaders } from "npm:@supabase/supabase-js@2/cors";
import { createClient } from "npm:@supabase/supabase-js@2";
import { z } from "npm:zod@3";
import { adminClient, HttpError, WhatsAppService } from "../_shared/whatsapp/service.ts";

const STATUSES = ["aguardando", "em_lavagem", "pausada", "aguardando_retirada"] as const;
const Body = z.object({ order_id: z.string().uuid(), status: z.enum(STATUSES) });

export const DEFAULT_TEMPLATES: Record<string, string> = {
  aguardando: "Olá {{cliente}}! Recebemos seu veículo {{veiculo}} ({{placa}}). Ordem {{numero}} na fila de lavagem. — {{empresa}}",
  em_lavagem: "Olá {{cliente}}! A lavagem do seu veículo {{placa}} começou. Serviços: {{servicos}}. — {{empresa}}",
  pausada: "Olá {{cliente}}, a lavagem do veículo {{placa}} foi pausada momentaneamente. Avisaremos assim que retomar. — {{empresa}}",
  aguardando_retirada: "Olá {{cliente}}! Seu veículo {{placa}} está pronto para retirada. Total: {{valor}}. — {{empresa}}",
};

const json = (b: unknown, status = 200) =>
  new Response(JSON.stringify(b), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });

function normalizePhone(raw?: string | null): string | null {
  if (!raw) return null;
  let d = raw.replace(/\D/g, "").replace(/^0+/, "");
  if (d.length === 10 || d.length === 11) d = "55" + d;
  if (!d.startsWith("55") || (d.length !== 12 && d.length !== 13)) return null;
  return d;
}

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
    const { order_id, status } = parsed.data;

    // Load the order through the user's own client so RLS proves access.
    const { data: order } = await userClient.from("lavajato_orders")
      .select("id, company_id, numero, customer_id, vehicle_id, driver_id, cliente_nome, placa, total, status, lavajato_order_items(nome)")
      .eq("id", order_id).maybeSingle();
    if (!order) return json({ error: "Ordem não encontrada" }, 404);

    const db = adminClient();
    const { data: settings } = await db.from("lavajato_settings")
      .select("notificacoes_whatsapp").eq("company_id", order.company_id).maybeSingle();
    const cfg = (settings?.notificacoes_whatsapp as any)?.[status];
    if (!cfg?.ativo) return json({ skipped: "desativado" });

    const [cust, veh, drv, comp] = await Promise.all([
      order.customer_id ? db.from("pdv_customers").select("nome, telefone").eq("id", order.customer_id).maybeSingle() : { data: null },
      order.vehicle_id ? db.from("lavajato_vehicles").select("marca, modelo, telefone, responsavel").eq("id", order.vehicle_id).maybeSingle() : { data: null },
      order.driver_id ? db.from("lavajato_drivers").select("telefone").eq("id", order.driver_id).maybeSingle() : { data: null },
      db.from("companies").select("nome_fantasia, razao_social").eq("id", order.company_id).maybeSingle(),
    ]) as any[];

    // Recipient comes only from the customer record.
    const phone = normalizePhone(cust.data?.telefone);
    const log = (desc: string) => db.from("lavajato_order_events").insert({
      company_id: order.company_id, order_id, tipo: "whatsapp", descricao: desc, user_id: u.user.id,
    });
    if (!phone) { await log("Mensagem de WhatsApp não enviada: cliente sem telefone válido"); return json({ skipped: "sem_telefone" }); }

    const vars: Record<string, string> = {
      cliente: order.cliente_nome || cust.data?.nome || veh.data?.responsavel || "cliente",
      placa: order.placa || "",
      veiculo: [veh.data?.marca, veh.data?.modelo].filter(Boolean).join(" ") || order.placa || "",
      numero: `LAV-${String(order.numero ?? "").padStart(6, "0")}`,
      servicos: (order.lavajato_order_items || []).map((i: any) => i.nome).join(", "),
      valor: Number(order.total || 0).toLocaleString("pt-BR", { style: "currency", currency: "BRL" }),
      empresa: comp.data?.nome_fantasia || comp.data?.razao_social || "",
    };
    const tpl = (cfg.mensagem as string)?.trim() || DEFAULT_TEMPLATES[status];
    const text = tpl.replace(/\{\{\s*(\w+)\s*\}\}/g, (_, k) => vars[k] ?? "").slice(0, 4000);

    const svc = new WhatsAppService(db, null);
    try {
      const owner = await svc.resolveOwner(u.user.id, "COMPANY", order.company_id);
      const r = await svc.send(owner, u.user.id, { to: phone, text, documentRef: `lavajato:${order_id}:${status}` });
      await log(`Mensagem de WhatsApp enviada (${status})`);
      return json(r);
    } catch (e) {
      const m = e instanceof Error ? e.message : "Erro";
      await log(`Falha ao enviar WhatsApp (${status}): ${m}`.slice(0, 500));
      return json({ error: m }, e instanceof HttpError ? e.status : 500);
    }
  } catch (e) {
    const msg = e instanceof Error ? e.message : "Erro interno";
    console.error("lavajato-notify", msg);
    return json({ error: msg }, 500);
  }
});
