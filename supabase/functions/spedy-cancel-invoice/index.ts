// Cancel NF-e via Spedy — DELETE /v1/product-invoices/{id}
// Resolves API key per-company (spedy_company_api_key_encrypted) and logs
// every attempt to spedy_integration_logs (append-only audit trail).
import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.7.1";
import { resolveSpedyAuth } from "../_shared/spedy-key.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const isMasked = (k?: string | null) => !!k && k.includes("*");

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });

  const supabase = createClient(
    Deno.env.get("SUPABASE_URL") ?? "",
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "",
  );

  const authHeader = req.headers.get("Authorization") ?? "";
  const userClient = createClient(
    Deno.env.get("SUPABASE_URL") ?? "",
    Deno.env.get("SUPABASE_ANON_KEY") ?? "",
    { global: { headers: { Authorization: authHeader } } },
  );
  const { data: userData } = await userClient.auth.getUser();
  const userId: string | null = userData?.user?.id ?? null;

  let invoice_id = "";
  let justification = "";
  let companyIdForLog: string | null = null;

  const log = async (endpoint: string, method: string, status_code: number | null,
                     request: any, response: any, error?: string) => {
    if (!companyIdForLog) return;
    try {
      await supabase.from("spedy_integration_logs").insert({
        company_id: companyIdForLog,
        endpoint, method, status_code,
        request, response, error: error ?? null,
      });
    } catch { /* ignore */ }
  };

  try {
    const body = await req.json().catch(() => ({}));
    invoice_id = String(body?.invoice_id ?? "").trim();
    justification = String(body?.justification ?? "").trim();

    if (!invoice_id) {
      return new Response(JSON.stringify({ error: "invoice_id é obrigatório" }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } });
    }
    if (justification.length < 15 || justification.length > 255) {
      return new Response(JSON.stringify({ error: "Justificativa deve ter entre 15 e 255 caracteres" }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } });
    }

    // Load invoice + company
    const { data: invoice, error: invErr } = await supabase
      .from("fiscal_invoices")
      .select("id, company_id, spedy_invoice_id, invoice_type, status, invoice_number, series")
      .eq("id", invoice_id).single();
    if (invErr || !invoice) {
      return new Response(JSON.stringify({ error: "Nota fiscal não encontrada" }),
        { status: 404, headers: { ...corsHeaders, "Content-Type": "application/json" } });
    }
    companyIdForLog = invoice.company_id;

    const status = String(invoice.status || "").toLowerCase();
    if (["canceled", "cancelled"].includes(status)) {
      return new Response(JSON.stringify({ error: "Nota já cancelada" }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } });
    }
    if (!["authorized", "approved"].includes(status)) {
      return new Response(JSON.stringify({ error: `Somente notas autorizadas podem ser canceladas (status atual: ${status})` }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } });
    }
    if (!invoice.spedy_invoice_id) {
      return new Response(JSON.stringify({ error: "Nota sem ID Spedy — não é possível cancelar remotamente" }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } });
    }

    // Resolve company + API key via shared Spedy auth resolver.
    const context = await resolveSpedyAuth(supabase, invoice.company_id);
    if (!context.apiKey) {
      await log("cancel_invoice", "PRECHECK", 400, { invoice_id }, null, "API Key Spedy não configurada");
      return new Response(JSON.stringify({ error: "API Key da Spedy não configurada para esta empresa" }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } });
    }

    const baseUrl = context.baseUrl;
    const typeNorm = String(invoice.invoice_type || "").toLowerCase().replace(/[-_\s]/g, "");
    const pathSegment =
      ["consumerinvoice", "nfce", "nfcue"].includes(typeNorm) ? "consumer-invoices"
      : ["serviceinvoice", "nfse"].includes(typeNorm) ? "service-invoices"
      : "product-invoices";

    const qs = new URLSearchParams({ reason: justification, Reason: justification }).toString();
    const endpoint = `${baseUrl}/${pathSegment}/${invoice.spedy_invoice_id}?${qs}`;
    const requestBody = { reason: justification, Reason: justification, justification };

    const spedyRes = await fetch(endpoint, {
      method: "DELETE",
      headers: { "Content-Type": "application/json", "X-Api-Key": context.apiKey },
      body: JSON.stringify(requestBody),
    });
    const responseText = await spedyRes.text();
    let responseBody: any = null;
    try { responseBody = responseText ? JSON.parse(responseText) : null; } catch { responseBody = { raw: responseText }; }

    await log(`DELETE ${pathSegment}/${invoice.spedy_invoice_id}`, "DELETE", spedyRes.status,
      { justification, invoice_id, spedy_invoice_id: invoice.spedy_invoice_id },
      responseBody,
      spedyRes.ok ? undefined :
        (responseBody?.message || responseBody?.errors?.[0]?.message || `HTTP ${spedyRes.status}`));

    if (!spedyRes.ok) {
      return new Response(JSON.stringify({
        error: "Falha ao cancelar na Spedy",
        details: responseBody,
      }), { status: spedyRes.status, headers: { ...corsHeaders, "Content-Type": "application/json" } });
    }

    const protocol = responseBody?.cancelProtocol
      || responseBody?.protocol
      || responseBody?.cancelation?.protocol
      || responseBody?.cancellation?.protocol
      || null;

    // Persist cancellation
    await supabase.from("fiscal_invoices")
      .update({
        status: "canceled",
        canceled_at: new Date().toISOString(),
        canceled_by: userId,
        cancel_justification: justification,
        cancel_protocol: protocol,
        rejection_reason: null,
      })
      .eq("id", invoice_id);

    // Timeline event
    await supabase.from("fiscal_invoice_events").insert({
      fiscal_invoice_id: invoice_id,
      event_type: "canceled",
      payload: { justification, protocol, spedy_response: responseBody, user_id: userId },
    });

    return new Response(JSON.stringify({ success: true, protocol, response: responseBody }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (err) {
    const msg = (err as Error).message;
    await log("cancel_invoice", "EXCEPTION", 500, { invoice_id, justification }, null, msg);
    return new Response(JSON.stringify({ error: msg }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } });
  }
});
