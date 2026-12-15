import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.7.1";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

const onlyDigits = (value?: unknown) => String(value ?? "").replace(/\D/g, "");

const accessKeyIssuerCnpj = (accessKey?: unknown) => {
  const digits = onlyDigits(accessKey);
  // NF-e/NFC-e key: cUF(2) + AAMM(4) + CNPJ(14) + ...
  return digits.length >= 20 ? digits.slice(6, 20) : "";
};

const formatCnpj = (digits: string) =>
  digits.length === 14
    ? `${digits.slice(0, 2)}.${digits.slice(2, 5)}.${digits.slice(5, 8)}/${digits.slice(8, 12)}-${digits.slice(12)}`
    : digits;

const firstIssuerCnpj = (data: any) => {
  const issuer = data?.issuer ?? data?.company ?? data?.emitter ?? {};
  return [
    issuer.federalTaxNumber,
    issuer.cnpj,
    issuer.document,
    data?.companyFederalTaxNumber,
    data?.issuerFederalTaxNumber,
    accessKeyIssuerCnpj(data?.accessKey),
  ].map(onlyDigits).find((doc) => doc.length === 14) ?? "";
};

async function downloadAndStoreAsset(
  supabase: any,
  baseUrl: string,
  pathSegment: string,
  spedyId: string,
  invoiceId: string,
  kind: "pdf" | "xml"
): Promise<string | null> {
  try {
    const res = await fetch(`${baseUrl}/${pathSegment}/${spedyId}/${kind}`);
    if (!res.ok) return null;
    const blob = await res.arrayBuffer();
    const ext = kind === "pdf" ? "pdf" : "xml";
    const contentType = kind === "pdf" ? "application/pdf" : "application/xml";
    const objectPath = `${invoiceId}/${spedyId}.${ext}`;
    const { error } = await supabase.storage
      .from("fiscal-documents")
      .upload(objectPath, new Uint8Array(blob), { contentType, upsert: true });
    if (error) {
      console.error("Storage upload error:", error);
      return null;
    }
    const { data, error: signErr } = await supabase.storage
      .from("fiscal-documents")
      .createSignedUrl(objectPath, 60 * 60 * 24 * 365);
    if (signErr) {
      console.error("Signed URL error:", signErr);
      return null;
    }
    return data?.signedUrl ?? null;
  } catch (e) {
    console.error("Download error:", e);
    return null;
  }
}

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });

  try {
    const supabase = createClient(
      Deno.env.get("SUPABASE_URL") ?? "",
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? ""
    );

    const payload = await req.json();
    console.log("Spedy Webhook received:", JSON.stringify(payload));

    const { event, data } = payload;
    if (!data?.id) {
      return new Response(JSON.stringify({ success: true, skipped: "no data.id" }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // ---- Notas recebidas (NF-e emitidas contra o CNPJ da empresa) ----
    if (typeof event === "string" && event.startsWith("inbound_invoice.")) {
      const inboundAccessKey = data.accessKey ?? data.chave ?? null;
      const destCnpj = onlyDigits(
        data?.recipient?.federalTaxNumber ?? data?.receiver?.federalTaxNumber ?? data?.company?.federalTaxNumber,
      );
      let companyId: string | null = null;
      if (destCnpj) {
        const { data: companies } = await supabase.from("companies").select("id, cnpj");
        companyId = (companies ?? []).find((c: any) => onlyDigits(c.cnpj) === destCnpj)?.id ?? null;
      }
      if (!companyId || !inboundAccessKey) {
        return new Response(JSON.stringify({ success: true, skipped: "inbound company/accessKey not resolved" }), {
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
      await supabase.from("inbound_invoices").upsert({
        company_id: companyId,
        spedy_id: String(data.id),
        access_key: String(inboundAccessKey),
        numero: data.number ? String(data.number) : null,
        serie: data.series ? String(data.series) : null,
        emitente_nome: data?.issuer?.name ?? data?.issuer?.corporateName ?? null,
        emitente_cnpj: data?.issuer?.federalTaxNumber ?? null,
        emissao: data.issueDate ?? data.issuedAt ?? null,
        valor_total: Number(data.totalAmount ?? data.amount ?? 0) || 0,
        status: data.status ?? null,
        manifestation_status: data.manifestationStatus ?? data?.manifestation?.status ?? null,
        is_complete: !!data.isComplete,
        payload: data,
        eventos: Array.isArray(data.events) ? data.events : [],
        synced_at: new Date().toISOString(),
      }, { onConflict: "company_id,access_key" });

      return new Response(JSON.stringify({ success: true, inbound: true }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }


    const spedyId = data.id;
    const status = data.status;
    const number = data.number;
    const series = data.series;
    const accessKey = data.accessKey;
    const authorizedAt = data.authorization?.date;
    const authorizedProtocol = data.authorization?.protocol;
    const message = data.processingDetail?.message;
    const code = data.processingDetail?.code;
    const model = data.model;

    const { data: invoice } = await supabase
      .from("fiscal_invoices")
      .select("id, company_id, invoice_type, companies!inner(tenant_id, cnpj)")
      .eq("spedy_invoice_id", spedyId)
      .maybeSingle();

    if (!invoice) {
      console.warn(`Invoice with Spedy ID ${spedyId} not found.`);
      return new Response(JSON.stringify({ success: true, skipped: "invoice not found" }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    let targetInvoiceCompanyId = invoice.company_id;
    const issuerCnpj = firstIssuerCnpj(data);
    const currentCompanyCnpj = onlyDigits((invoice as any).companies?.cnpj);

    if (issuerCnpj && currentCompanyCnpj && issuerCnpj !== currentCompanyCnpj) {
      const issuerName = String(data?.company?.name ?? data?.issuer?.name ?? "").trim().toLowerCase();
      const { data: matchingCompanies } = await supabase
        .from("companies")
        .select("id, nome_fantasia, razao_social")
        .eq("tenant_id", (invoice as any).companies?.tenant_id)
        .in("cnpj", [issuerCnpj, formatCnpj(issuerCnpj)])
        .limit(10);

      const exactNameMatch = (matchingCompanies || []).find((company: any) =>
        issuerName && [company.nome_fantasia, company.razao_social]
          .some((name) => String(name ?? "").trim().toLowerCase() === issuerName)
      );
      targetInvoiceCompanyId = exactNameMatch?.id ?? matchingCompanies?.[0]?.id ?? targetInvoiceCompanyId;
    }

    const update: Record<string, unknown> = {
      company_id: targetInvoiceCompanyId,
      status,
      invoice_number: number ? String(number) : null,
      series: series ?? null,
      access_key: accessKey ?? null,
      authorized_at: authorizedAt ?? null,
      authorized_protocol: authorizedProtocol ?? null,
      processing_message: message ?? null,
      processing_code: code ?? null,
      updated_at: new Date().toISOString(),
    };

    if (status === "rejected") {
      update.rejection_reason = message ?? null;
    }
    if (status === "canceled") {
      update.canceled_at = new Date().toISOString();
    }

    // On authorize, download PDF/XML
    if (status === "authorized") {
      const { data: company } = await supabase.from("companies").select("tenant_id").eq("id", targetInvoiceCompanyId).single();
      const { data: settings } = await supabase.from("fiscal_settings").select("environment").eq("tenant_id", company!.tenant_id).single();
      const baseUrl = settings?.environment === "production"
        ? "https://api.spedy.com.br/v1" : "https://sandbox-api.spedy.com.br/v1";

      const pathSegment =
        (model ?? invoice.invoice_type) === "productInvoice" ? "product-invoices"
        : (model ?? invoice.invoice_type) === "consumerInvoice" ? "consumer-invoices"
        : "service-invoices";

      const pdfUrl = await downloadAndStoreAsset(supabase, baseUrl, pathSegment, spedyId, invoice.id, "pdf");
      const xmlUrl = await downloadAndStoreAsset(supabase, baseUrl, pathSegment, spedyId, invoice.id, "xml");
      if (pdfUrl) update.pdf_url = pdfUrl;
      if (xmlUrl) update.xml_url = xmlUrl;
    }

    await supabase.from("fiscal_invoices").update(update).eq("id", invoice.id);
    await supabase.from("fiscal_invoice_events").insert({
      fiscal_invoice_id: invoice.id,
      spedy_event_id: payload.id,
      event_type: event,
      payload,
    });

    return new Response(JSON.stringify({ success: true }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (error) {
    console.error("Webhook error:", error);
    return new Response(JSON.stringify({ error: (error as Error).message }), {
      status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
