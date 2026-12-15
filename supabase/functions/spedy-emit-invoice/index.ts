import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.7.1";
import { resolveSpedyAuth, refreshCompanySpedyApiKey, extractSpedyErrorMessage } from "../_shared/spedy-key.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

const cleanText = (v?: unknown) => String(v ?? "").trim();
const isMaskedApiKey = (v?: string | null) => !!v && v.includes("*");

function buildNfceSettingsPayload(company: Record<string, any>) {
  const tokenId = cleanText(company?.nfce_token_id);
  const csc = cleanText(company?.nfce_csc);
  const series = cleanText(company?.nfce_serie) || "1";
  // Spedy: production = produção, development = homologação. Sem isso a autorização fica como Ambiente:0.
  const environmentType = company?.spedy_environment === "production" ? "production" : "development";

  return {
    payload: {
      consumerInvoice: {
        environmentType,
        tokenId,
        csc,
        series,
      },
    },
    missing: [
      !tokenId ? "Id Token SEFAZ (cIdToken)" : null,
      !csc ? "CSC SEFAZ" : null,
    ].filter(Boolean) as string[],
  };
}

function spedyErrorMessage(body: any, fallback = "Erro na API Spedy") {
  return extractSpedyErrorMessage(body) || fallback;
}

function formatIssuedOnInSaoPaulo(date = new Date()) {
  const base = new Date(Math.floor(date.getTime() / 1000) * 1000);
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Sao_Paulo",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
  }).formatToParts(base).reduce<Record<string, string>>((acc, part) => {
    if (part.type !== "literal") acc[part.type] = part.value;
    return acc;
  }, {});

  const localAsUtc = Date.UTC(
    Number(parts.year),
    Number(parts.month) - 1,
    Number(parts.day),
    Number(parts.hour),
    Number(parts.minute),
    Number(parts.second),
  );
  const offsetMinutes = Math.round((localAsUtc - base.getTime()) / 60000);
  const sign = offsetMinutes >= 0 ? "+" : "-";
  const absOffset = Math.abs(offsetMinutes);
  const offsetHour = String(Math.floor(absOffset / 60)).padStart(2, "0");
  const offsetMinute = String(absOffset % 60).padStart(2, "0");

  return `${parts.year}-${parts.month}-${parts.day}T${parts.hour}:${parts.minute}:${parts.second}${sign}${offsetHour}:${offsetMinute}`;
}

interface EmitRequest {
  company_id: string;
  invoice_type: "productInvoice" | "consumerInvoice";
  payload: Record<string, unknown>;
  integration_id?: string;
  link_to_financial?: boolean;
}

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });

  try {
    const supabase = createClient(
      Deno.env.get("SUPABASE_URL") ?? "",
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? ""
    );

    const body = (await req.json()) as EmitRequest;
    const { company_id, invoice_type, payload, integration_id, link_to_financial } = body;

    if (!company_id || !invoice_type || !payload) {
      return new Response(JSON.stringify({ error: "company_id, invoice_type and payload are required" }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Empresa + configurações fiscais centralizadas na aba Fiscal da empresa.
    const { data: company } = await supabase
      .from("companies")
      .select("tenant_id, spedy_environment, spedy_api_url, spedy_company_id, nfce_token_id, nfce_csc, nfce_serie")
      .eq("id", company_id)
      .single();
    if (!company?.tenant_id) {
      return new Response(JSON.stringify({ error: "Company not found" }), {
        status: 404,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const context = await resolveSpedyAuth(supabase, company_id);
    if (!context.apiKey) {
      return new Response(JSON.stringify({ error: "Nenhuma API Key da Spedy disponível para esta empresa. Reabra a aba Fiscal e salve a API Key master + sincronize o cadastro na Spedy." }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }
    const isProd = context.environment === "production";
    const baseUrl = context.baseUrl;
    const apiKey = context.apiKey;
    const masterApiKey = context.masterApiKey;

    if (invoice_type === "consumerInvoice") {
      const { payload: nfceSettingsPayload, missing } = buildNfceSettingsPayload(company);
      if (missing.length) {
        return new Response(JSON.stringify({ error: `Configuração NFC-e incompleta: ${missing.join(", ")}` }), {
          status: 400,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
      if (!masterApiKey || !company.spedy_company_id) {
        return new Response(JSON.stringify({ error: "Não foi possível sincronizar o Token NFC-e na Spedy. Valide a API Key master e a empresa criada na aba Fiscal." }), {
          status: 400,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      const syncRes = await fetch(`${baseUrl}/companies/${company.spedy_company_id}/settings`, {
        method: "PUT",
        headers: { "Content-Type": "application/json", "X-Api-Key": masterApiKey },
        body: JSON.stringify(nfceSettingsPayload),
      });
      const syncBody = await syncRes.json().catch(() => ({}));
      if (!syncRes.ok) {
        return new Response(JSON.stringify({ error: spedyErrorMessage(syncBody, "Falha ao sincronizar o Token NFC-e na Spedy"), details: syncBody }), {
          status: 400,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
    }

    const path = invoice_type === "productInvoice" ? "/product-invoices" : "/consumer-invoices";
    // Spedy exige IntegrationId com no máximo 36 caracteres.
    const finalIntegrationId = (integration_id ?? crypto.randomUUID()).slice(0, 36);

    // Normalizações exigidas pela Spedy
    const rawInfo = (payload as any).additionalInformation;
    const normalizedInfo =
      rawInfo && typeof rawInfo === "object"
        ? [rawInfo.taxpayer, rawInfo.fisco].filter(Boolean).join(" | ")
        : rawInfo;
    const paymentMethodMap: Record<string, string> = { transfer: "bankTransfer", transferencia: "bankTransfer" };
    const normalizedPayments = Array.isArray((payload as any).payments)
      ? (payload as any).payments.map((p: any) => ({
          ...p,
          method: paymentMethodMap[String(p?.method ?? "")] ?? p?.method,
        }))
      : (payload as any).payments;

    // Normalização dos enums exigidos pela Spedy (swagger v1).
    const PRESENCE_VALUES = ["none", "presence", "internet", "telephone", "delivery", "othersNonPresenceOperation"];
    const FREIGHT_VALUES = ["byIssuer", "byReceiver", "byThirdParties", "free"];
    const PRESENCE_ALIASES: Record<string, string> = {
      "0": "none", "1": "presence", "2": "internet", "3": "telephone",
      "4": "delivery", "5": "othersNonPresenceOperation", "9": "othersNonPresenceOperation",
      notApplicable: "none", homeDelivery: "delivery",
      presenceOutside: "othersNonPresenceOperation", others: "othersNonPresenceOperation",
    };
    const FREIGHT_ALIASES: Record<string, string> = {
      "0": "byIssuer", "1": "byReceiver", "2": "byThirdParties", "3": "byIssuer",
      "4": "byReceiver", "9": "free",
      sender: "byIssuer", recipient: "byReceiver", thirdParty: "byThirdParties", noFreight: "free",
    };
    const normalizePresence = (v: unknown) => {
      const raw = v === undefined || v === null || v === "" ? "" : String(v);
      if (PRESENCE_VALUES.includes(raw)) return raw;
      return PRESENCE_ALIASES[raw] ?? "presence";
    };
    const normalizeFreight = (v: unknown) => {
      const raw = v === undefined || v === null || v === "" ? "" : String(v);
      if (FREIGHT_VALUES.includes(raw)) return raw;
      return FREIGHT_ALIASES[raw] ?? null;
    };
    const rawTransport = (payload as any).transport;
    const normalizedTransport = rawTransport && typeof rawTransport === "object"
      ? { ...rawTransport, freightModality: normalizeFreight(rawTransport.freightModality) ?? "free" }
      : rawTransport;

    const fullPayload = {
      ...payload,
      ...(normalizedInfo ? { additionalInformation: normalizedInfo } : normalizedInfo === undefined ? {} : { additionalInformation: undefined }),
      ...(normalizedPayments ? { payments: normalizedPayments } : {}),
      ...((payload as any).presenceType !== undefined
        ? { presenceType: normalizePresence((payload as any).presenceType) }
        : {}),
      ...(normalizedTransport ? { transport: normalizedTransport } : {}),
      integrationId: finalIntegrationId,
      ...(["productInvoice", "consumerInvoice"].includes(invoice_type)
        ? { issuedOn: formatIssuedOnInSaoPaulo() }
        : {}),
    };

    const postInvoice = async (key: string) => {
      const res = await fetch(`${baseUrl}${path}`, {
        method: "POST",
        headers: { "Content-Type": "application/json", "X-Api-Key": key },
        body: JSON.stringify(fullPayload),
      });
      const text = await res.text();
      let body: any = null;
      try {
        body = text ? JSON.parse(text) : null;
      } catch {
        body = { raw: text };
      }
      return { ok: res.ok, status: res.status, body };
    };

    const isAuthError = (status: number, body: any) =>
      status === 401 ||
      status === 403 ||
      /n[ãa]o autenticado|unauthorized|invalid api key|api key inv[áa]lida/i.test(JSON.stringify(body ?? ""));

    let attempt = await postInvoice(apiKey);

    // A chave própria da empresa pode estar desatualizada. Recupera a chave atual via API Key master e refaz.
    if (!attempt.ok && isAuthError(attempt.status, attempt.body) && context.masterApiKey && company.spedy_company_id) {
      const freshKey = await refreshCompanySpedyApiKey(supabase, context);
      if (freshKey && freshKey !== apiKey) {
        attempt = await postInvoice(freshKey);
      }
      if (!attempt.ok && isAuthError(attempt.status, attempt.body) && context.masterApiKey && context.masterApiKey !== apiKey) {
        const masterAttempt = await postInvoice(context.masterApiKey);
        if (masterAttempt.ok || !isAuthError(masterAttempt.status, masterAttempt.body)) {
          attempt = masterAttempt;
        }
      }
    }

    const spedyResult = attempt.body;
    const response = { ok: attempt.ok, status: attempt.status };

    if (!attempt.ok) {
      console.error("Spedy emit failed:", spedyResult);
      const spedyMsg = spedyErrorMessage(spedyResult, "A Spedy não retornou o detalhe do erro.");
      const authProblem = isAuthError(attempt.status, spedyResult);
      const authErrorMessage = `Erro de Autenticação (HTTP 401) na Spedy. A chave de API desta empresa é inválida no ambiente ${isProd ? "Produção" : "Homologação (Sandbox)"}. ` +
            `SOLUÇÃO: Vá em Contabilidade > Empresas > aba Fiscal, valide a chave Master e clique em "Sincronizar" para gerar uma nova chave para a empresa.`;
      
      return new Response(
        JSON.stringify({
          error: authProblem ? authErrorMessage : spedyMsg,
          details: spedyResult,
        }),
        { status: attempt.status || 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // Persist invoice
    const receiver = (fullPayload as any).receiver ?? {};
    const total = (fullPayload as any).total ?? {};
    const items = (fullPayload as any).items ?? [];
    const payments = (fullPayload as any).payments ?? [];
    const transport = (fullPayload as any).transport ?? null;
    const freightModality = (fullPayload as any).freightModality ?? transport?.freightModality ?? null;

    const { data: invoice, error: insertErr } = await supabase
      .from("fiscal_invoices")
      .insert({
        company_id,
        spedy_invoice_id: spedyResult.id,
        integration_id: finalIntegrationId,
        invoice_type,
        status: spedyResult.status ?? "enqueued",
        amount: spedyResult.amount ?? total.invoiceAmount ?? 0,
        receiver_name: receiver.name,
        receiver_document: receiver.federalTaxNumber,
        receiver_email: receiver.email,
        receiver_address: receiver.address ?? null,
        operation_type: (fullPayload as any).operationType ?? null,
        destination: (fullPayload as any).destination ?? null,
        presence_type: (fullPayload as any).presenceType ?? null,
        operation_nature: (fullPayload as any).operationNature ?? null,
        is_final_customer: (fullPayload as any).isFinalCustomer ?? true,
        cfop: items[0]?.cfop?.toString() ?? null,
        payment_method: payments[0]?.method ?? null,
        icms_amount: total.icmsAmount ?? null,
        pis_amount: total.pisAmount ?? null,
        cofins_amount: total.cofinsAmount ?? null,
        items,
        payments,
        transport,
        freight_modality: freightModality?.toString() ?? null,
        processing_status: spedyResult.processingDetail?.status ?? "processing",
        processing_message: spedyResult.processingDetail?.message ?? null,
        processing_code: spedyResult.processingDetail?.code ?? null,
      })
      .select("id")
      .single();

    if (insertErr) {
      console.error("Insert error:", insertErr);
      return new Response(JSON.stringify({ error: insertErr.message }), {
        status: 500,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    return new Response(
      JSON.stringify({
        id: invoice.id,
        spedy_invoice_id: spedyResult.id,
        status: spedyResult.status,
        integration_id: finalIntegrationId,
      }),
      { headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  } catch (err) {
    console.error(err);
    return new Response(JSON.stringify({ error: (err as Error).message }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
