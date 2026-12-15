import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.7.1";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });

  const supabase = createClient(
    Deno.env.get("SUPABASE_URL") ?? "",
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "",
  );

  try {
    const { sale_id } = await req.json();
    if (!sale_id) {
      return json({ error: "sale_id is required" }, 400);
    }

    // Load sale + items + company
    const { data: sale, error: saleErr } = await supabase
      .from("sales").select("*").eq("id", sale_id).single();
    if (saleErr || !sale) return json({ error: "Sale not found" }, 404);

    const { data: items } = await supabase
      .from("sale_items").select("*").eq("sale_id", sale_id);

    const { data: company } = await supabase
      .from("companies").select("id, tenant_id, razao_social, cnpj")
      .eq("id", sale.company_id).single();
    if (!company?.tenant_id) return json({ error: "Company/tenant not found" }, 404);

    const { data: settings } = await supabase
      .from("fiscal_settings")
      .select("spedy_api_key, spedy_api_key_sandbox, spedy_api_key_production, environment")
      .eq("tenant_id", company.tenant_id).maybeSingle();
    const isProd = settings?.environment === "production";
    const apiKey = (isProd ? settings?.spedy_api_key_production : settings?.spedy_api_key_sandbox) || settings?.spedy_api_key;
    if (!apiKey) {
      return json({ error: `Spedy API key (${isProd ? "produção" : "sandbox"}) não configurada` }, 400);
    }

    let customer: any = null;
    if (sale.customer_id) {
      const { data: c } = await supabase
        .from("pdv_customers").select("*").eq("id", sale.customer_id).maybeSingle();
      customer = c;
    }

    const baseUrl = isProd
      ? "https://api.spedy.com.br/v1"
      : "https://sandbox-api.spedy.com.br/v1";


    const payload = {
      transactionId: sale.id,
      date: sale.created_at,
      amount: Number(sale.total),
      status: "approved",
      autoIssueMode: "immediately",
      paymentMethod: mapPayment(sale.payment_method),
      customer: customer ? {
        name: customer.nome || sale.customer_name || "Consumidor",
        email: customer.email || undefined,
        document: (customer.cpf || customer.cnpj || sale.customer_document || "").replace(/\D/g, "") || undefined,
        phone: customer.telefone || undefined,
        address: customer.endereco_rua ? {
          street: customer.endereco_rua,
          number: customer.endereco_numero || "S/N",
          neighborhood: customer.endereco_bairro || undefined,
          city: customer.endereco_cidade || undefined,
          state: customer.endereco_uf || undefined,
          zipCode: (customer.endereco_cep || "").replace(/\D/g, "") || undefined,
        } : undefined,
      } : { name: sale.customer_name || "Consumidor" },
      items: (items || []).map((it: any) => {
        const qty = Number(it.quantity) || 0;
        const price = Number(it.unit_price) || 0;
        const total = Number(it.total) || qty * price;
        return {
          product: {
            code: it.product_id || it.id,
            name: it.product_name,
          },
          price,
          quantity: qty,
          unitPrice: price,
          amount: total,
        };
      }),
    };

    const endpoint = `${baseUrl}/orders`;
    const resp = await fetch(endpoint, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Api-Key": apiKey,
      },
      body: JSON.stringify(payload),
    });

    const body = await resp.text();
    let parsed: any = null;
    try { parsed = JSON.parse(body); } catch { parsed = { raw: body }; }

    await supabase.from("spedy_integration_logs").insert({
      company_id: sale.company_id,
      sale_id: sale.id,
      endpoint: "/v1/orders",
      method: "POST",
      status_code: resp.status,
      request: payload,
      response: parsed,
      error: resp.ok ? null : (parsed?.message || parsed?.error || `HTTP ${resp.status}`),
    });

    if (!resp.ok) {
      return json({ error: "Spedy request failed", details: parsed }, resp.status);
    }

    const invoice = parsed?.invoice || parsed?.invoices?.[0] || {};
    await supabase.from("sales").update({
      spedy_order_id: parsed?.id || parsed?.orderId || null,
      spedy_invoice_id: invoice?.id || null,
      spedy_invoice_status: invoice?.status || null,
      spedy_invoice_model: invoice?.model || invoice?.type || null,
      spedy_invoice_number: invoice?.number || null,
      spedy_invoice_xml_url: invoice?.xmlUrl || invoice?.xml_url || null,
      spedy_invoice_pdf_url: invoice?.pdfUrl || invoice?.pdf_url || null,
    }).eq("id", sale.id);

    return json({ success: true, data: parsed }, 200);
  } catch (e: any) {
    return json({ error: e.message }, 500);
  }
});

function json(data: any, status: number) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

function mapPayment(method: string): string {
  const m = (method || "").toLowerCase();
  if (m.includes("pix")) return "pix";
  if (m.includes("cred")) return "creditCard";
  if (m.includes("deb")) return "debitCard";
  if (m.includes("bole")) return "bankSlip";
  if (m.includes("dinh") || m.includes("cash")) return "cash";
  if (m.includes("transf")) return "bankTransfer";
  return "other";
}
