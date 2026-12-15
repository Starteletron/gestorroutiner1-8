// Sync product invoices from Spedy (GET /v1/product-invoices) into fiscal_invoices.
import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.7.1";
import { resolveSpedyAuth, spedyFetch, isSpedyAuthError } from "../_shared/spedy-key.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

interface SyncReq {
  company_id: string;
  start_date?: string; // yyyy-mm-dd
  end_date?: string;   // yyyy-mm-dd
  status?: string;
  access_key?: string;
  customer?: string;
}

const onlyDigits = (value?: unknown) => String(value ?? "").replace(/\D/g, "");

const accessKeyIssuerCnpj = (accessKey?: unknown) => {
  const digits = onlyDigits(accessKey);
  // NF-e/NFC-e key: cUF(2) + AAMM(4) + CNPJ(14) + ...
  return digits.length >= 20 ? digits.slice(6, 20) : "";
};

const extractIssuerCnpjs = (inv: any) => {
  const issuer = inv.issuer ?? inv.company ?? inv.emitter ?? {};
  return [
    issuer.federalTaxNumber,
    issuer.cnpj,
    issuer.document,
    inv.companyFederalTaxNumber,
    inv.issuerFederalTaxNumber,
    accessKeyIssuerCnpj(inv.accessKey),
  ]
    .map(onlyDigits)
    .filter((doc) => doc.length === 14);
};

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });

  const supabase = createClient(
    Deno.env.get("SUPABASE_URL") ?? "",
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "",
  );

  try {
    const body = (await req.json()) as SyncReq;
    if (!body.company_id) {
      return new Response(JSON.stringify({ error: "company_id required" }), {
        status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const { data: company, error: companyError } = await supabase
      .from("companies")
      .select("tenant_id, cnpj, spedy_company_id, spedy_environment, spedy_api_url")
      .eq("id", body.company_id).single();

    if (companyError || !company) {
      return new Response(JSON.stringify({ error: "Empresa não encontrada" }), {
        status: 404, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const context = await resolveSpedyAuth(supabase, body.company_id);
    if (!context.apiKey) {
      return new Response(JSON.stringify({ error: `Spedy API key (${context.environment === "production" ? "produção" : "sandbox"}) não configurada. Configure a integração na aba Fiscal da empresa.` }), {
        status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }
    const apiKey = context.apiKey;
    const baseUrl = context.baseUrl;
    const masterKey = context.masterApiKey;

    // Spedy accounts are per-tenant and can hold multiple companies (matriz/filiais).
    // Without filtering by the current company we'd import invoices from OTHER
    // companies into the currently selected company_id.
    const companyCnpjDigits = onlyDigits(company?.cnpj);
    const spedyCompanyId = company?.spedy_company_id ?? context.spedyCompanyId ?? null;

    const baseParams = new URLSearchParams();
    if (body.start_date) baseParams.set("startDate", body.start_date);
    if (body.end_date) baseParams.set("endDate", body.end_date);
    if (body.status) baseParams.set("status", body.status);
    if (body.access_key) baseParams.set("accessKey", body.access_key);
    if (body.customer) baseParams.set("receiverName", body.customer);
    if (spedyCompanyId) baseParams.set("companyId", String(spedyCompanyId));
    baseParams.set("pageSize", "100");

    const invoices: any[] = [];
    let page = 1;
    let lastStatus = 200;
    let lastPayload: any = null;
    let activeKey = apiKey;

    const isAuthError = (status: number, payload: any) =>
      status === 401 || status === 403 ||
      /n[ãa]o autenticado|unauthorized|invalid api key|api key inv[áa]lida/i.test(JSON.stringify(payload ?? ""));

    // A chave da empresa pode estar desatualizada. Busca a chave atual na Spedy usando a master.
    const refreshCompanyKey = async (): Promise<string | null> => {
      if (!masterKey || !spedyCompanyId) return null;
      try {
        const res = await fetch(`${baseUrl}/companies/${spedyCompanyId}`, {
          headers: { "X-Api-Key": masterKey, Accept: "application/json" },
        });
        const b = await res.json().catch(() => null);
        const fresh: string | null = b?.apiCredentials?.apiKey ?? b?.data?.apiCredentials?.apiKey ?? null;
        if (res.ok && fresh && !isMasked(fresh)) {
          await supabase.rpc("set_company_spedy_company_api_key", {
            p_company_id: body.company_id, p_api_key: fresh,
          });
          return fresh;
        }
      } catch (e) {
        console.error("Falha ao renovar API Key da empresa na Spedy:", e);
      }
      return null;
    };

    while (true) {
      const params = new URLSearchParams(baseParams);
      params.set("page", String(page));
      const url = `${baseUrl}/product-invoices?${params.toString()}`;

      const doFetch = async (key: string) => {
        const resp = await fetch(url, {
          headers: { "X-Api-Key": key, "Content-Type": "application/json" },
        });
        const text = await resp.text();
        let payload: any = {};
        try { payload = JSON.parse(text); } catch { payload = { raw: text }; }
        return { resp, text, payload };
      };

      let { resp, text, payload } = await doFetch(activeKey);

      // Fallbacks de autenticação: chave renovada via master e, por fim, a própria master.
      if (!resp.ok && isAuthError(resp.status, payload)) {
        const fresh = await refreshCompanyKey();
        if (fresh && fresh !== activeKey) {
          const retry = await doFetch(fresh);
          if (retry.resp.ok || !isAuthError(retry.resp.status, retry.payload)) {
            activeKey = fresh;
            ({ resp, text, payload } = retry);
          }
        }
        if (!resp.ok && isAuthError(resp.status, payload) && masterKey && masterKey !== activeKey) {
          const retry = await doFetch(masterKey);
          if (retry.resp.ok || !isAuthError(retry.resp.status, retry.payload)) {
            activeKey = masterKey;
            ({ resp, text, payload } = retry);
          }
        }
      }

      lastStatus = resp.status;
      lastPayload = payload;

      await supabase.from("spedy_integration_logs").insert({
        company_id: body.company_id, sale_id: null,
        endpoint: "/product-invoices", method: "GET",
        status_code: resp.status, request: { params: Object.fromEntries(params) },
        response: payload,
        error: resp.ok ? null : (payload?.message || text.slice(0, 500)),
      });

      if (!resp.ok) {
        const authProblem = isAuthError(resp.status, payload);
        const spedyMsg = payload?.message || payload?.errors?.[0]?.message || "Spedy API error";
        return new Response(JSON.stringify({
          error: authProblem
            ? "API Key da Spedy inválida ou expirada para esta empresa. Reabra a aba Fiscal da empresa e sincronize/valide o cadastro na Spedy para gerar uma nova chave."
            : spedyMsg,
          details: payload,
        }), {
          status: resp.status, headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      const pageInvoices: any[] = payload?.data ?? payload?.items ?? (Array.isArray(payload) ? payload : []);
      invoices.push(...pageInvoices);
      if (pageInvoices.length < 100) break;
      page++;
      if (page > 100) break; // safety cap
    }

    let upserted = 0;
    let skipped = 0;


    for (const inv of invoices) {
      const spedyId = String(inv.id ?? inv.invoiceId ?? "");
      if (!spedyId) continue;

      // Safety filter: Spedy API keys can list multiple companies in the same tenant.
      // Only import when the invoice has a positive ownership signal for this company.
      const issuer = inv.issuer ?? inv.company ?? inv.emitter ?? {};
      const issuerCnpjs = extractIssuerCnpjs(inv);
      const invSpedyCompanyId = inv.companyId ?? inv.company?.id ?? issuer.id ?? null;
      const issuerMatches = !!companyCnpjDigits && issuerCnpjs.includes(companyCnpjDigits);
      const spedyCompanyMatches = !!spedyCompanyId && !!invSpedyCompanyId && String(invSpedyCompanyId) === String(spedyCompanyId);
      if (issuerCnpjs.length > 0 && !issuerMatches) { skipped++; continue; }
      if (spedyCompanyId && invSpedyCompanyId && !spedyCompanyMatches) { skipped++; continue; }
      if (!issuerMatches && !spedyCompanyMatches) { skipped++; continue; }

      const receiver = inv.receiver ?? {};
      const newStatus = (inv.status ?? "created").toString().toLowerCase();
      const rejectionCode =
        inv.rejectionCode ?? inv.processing?.code ?? inv.statusCode ?? null;
      const rejectionMsg =
        inv.rejectionReason ?? inv.processing?.message ?? inv.statusMessage ?? null;

      const row = {
        company_id: body.company_id,
        spedy_invoice_id: spedyId,
        integration_id: inv.integrationId ?? null,
        invoice_type: "NF-e",
        status: newStatus,
        amount: Number(inv.totalAmount ?? inv.amount ?? 0),
        net_amount: Number(inv.netAmount ?? inv.totalAmount ?? 0),
        invoice_number: inv.number ? String(inv.number) : null,
        series: inv.series ? String(inv.series) : null,
        access_key: inv.accessKey ?? null,
        pdf_url: inv.pdfUrl ?? inv.danfeUrl ?? null,
        xml_url: inv.xmlUrl ?? null,
        receiver_name: receiver.name ?? null,
        receiver_document: receiver.federalTaxNumber ?? null,
        receiver_email: receiver.email ?? null,
        receiver_address: receiver.address ?? null,
        operation_nature: inv.operationNature ?? null,
        cfop: inv.items?.[0]?.cfop ?? null,
        icms_amount: Number(inv.totals?.icmsAmount ?? 0) || null,
        pis_amount: Number(inv.totals?.pisAmount ?? 0) || null,
        cofins_amount: Number(inv.totals?.cofinsAmount ?? 0) || null,
        items: inv.items ?? null,
        payments: inv.payments ?? null,
        authorized_protocol: inv.protocol ?? null,
        rejection_reason: rejectionMsg,
        processing_code: rejectionCode ? String(rejectionCode) : null,
        processing_message: rejectionMsg,
        processing_status: newStatus,
        last_error_payload: ["rejected", "failed", "error"].includes(newStatus) ? inv : null,
        issued_on: inv.issuedOn ?? inv.createdAt ?? null,
        authorized_at: inv.authorizedAt ?? null,
        canceled_at: inv.canceledAt ?? null,
        updated_at: new Date().toISOString(),
      };

      // Upsert
      const { data: existing } = await supabase
        .from("fiscal_invoices").select("id, status")
        .eq("spedy_invoice_id", spedyId).maybeSingle();

      let invoiceRowId: string | null = existing?.id ?? null;
      if (existing?.id) {
        await supabase.from("fiscal_invoices").update(row).eq("id", existing.id);
      } else {
        const { data: inserted } = await supabase
          .from("fiscal_invoices").insert(row).select("id").single();
        invoiceRowId = inserted?.id ?? null;
      }

      // Timeline event: record on first insert OR on status change
      if (invoiceRowId && (!existing || existing.status !== newStatus)) {
        await supabase.from("fiscal_invoice_events").insert({
          fiscal_invoice_id: invoiceRowId,
          spedy_event_id: spedyId,
          event_type: newStatus,
          payload: {
            source: "sync",
            status: newStatus,
            rejection_code: rejectionCode,
            rejection_message: rejectionMsg,
            invoice_number: inv.number ?? null,
            protocol: inv.protocol ?? null,
            snapshot: inv,
          },
        });
      }
      upserted++;
    }


    return new Response(JSON.stringify({ ok: true, count: invoices.length, upserted, skipped }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (e) {
    return new Response(JSON.stringify({ error: String(e) }), {
      status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
