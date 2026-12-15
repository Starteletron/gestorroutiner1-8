import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.7.1";
import { resolveSpedyAuth, spedyFetch, extractSpedyErrorMessage } from "../_shared/spedy-key.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });

const isCertificateRequiredError = (message: string | null) =>
  /certificado digital.*obrigat[oó]rio|certificado.*necess[aá]rio/i.test(message ?? "");

const pick = (obj: any, ...paths: string[]) => {
  for (const p of paths) {
    const value = p.split(".").reduce<any>((acc, key) => (acc == null ? acc : acc[key]), obj);
    if (value !== undefined && value !== null && value !== "") return value;
  }
  return null;
};

/** Converte bytes em base64 sem estourar a pilha (spread grande => call stack). */
const toBase64 = (bytes: Uint8Array) => {
  const CHUNK = 0x2000;
  let binary = "";
  for (let i = 0; i < bytes.length; i += CHUNK) {
    binary += String.fromCharCode(...bytes.subarray(i, i + CHUNK));
  }
  return btoa(binary);
};

/** Extrai número e série a partir da chave de acesso da NF-e (44 dígitos). */
const fromAccessKey = (accessKey: string) => {
  const k = String(accessKey ?? "").replace(/\D/g, "");
  if (k.length !== 44) return { numero: null as string | null, serie: null as string | null };
  return {
    serie: String(Number(k.slice(22, 25))),
    numero: String(Number(k.slice(25, 34))),
  };
};

/** Normaliza a nota recebida da Spedy para as colunas da tabela local. */
const mapInvoice = (companyId: string, inv: any) => {
  const accessKey = pick(inv, "accessKey", "chave", "accesskey", "key");
  if (!accessKey) return null;
  const derived = fromAccessKey(String(accessKey));
  return {
    company_id: companyId,
    spedy_id: pick(inv, "id") ? String(pick(inv, "id")) : null,
    access_key: String(accessKey),
    numero: pick(inv, "number", "invoiceNumber", "numero")?.toString() ?? derived.numero,
    serie: pick(inv, "series", "serie")?.toString() ?? derived.serie,
    emitente_nome: pick(inv, "issuer.name", "issuer.corporateName", "issuer.legalName", "issuerName", "emitente.nome"),
    emitente_cnpj: pick(inv, "issuer.federalTaxNumber", "issuer.cnpj", "issuerFederalTaxNumber"),
    emissao: pick(inv, "issuedOn", "issueDate", "issuedAt", "emissionDate", "creationTime", "createdAt"),
    valor_total: Number(pick(inv, "amount", "totalAmount", "total", "value") ?? 0) || 0,
    status: pick(inv, "status", "situation"),
    manifestation_status: pick(inv, "manifestation.status", "manifestationStatus"),
    nsu: pick(inv, "nsu")?.toString() ?? null,
    operation_type: pick(inv, "operationType"),
    environment_type: pick(inv, "environmentType"),
    is_complete: Boolean(inv?.isComplete),
    payload: inv,
    eventos: Array.isArray(inv?.events) ? inv.events : [],
    synced_at: new Date().toISOString(),
  };
};


serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });

  try {
    const supabase = createClient(
      Deno.env.get("SUPABASE_URL") ?? "",
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "",
    );

    const { action, companyId, invoiceId, filters, manifestation, inbound } = await req.json();
    if (!companyId) return json({ error: "companyId é obrigatório" }, 400);
    if (!action) return json({ error: "action é obrigatória" }, 400);

    const context = await resolveSpedyAuth(supabase, companyId);
    if (!context.apiKey) {
      return json({ error: "Nenhuma API Key da Spedy configurada para esta empresa." }, 400);
    }

    const fail = (payload: any, status: number) =>
      json({ error: extractSpedyErrorMessage(payload, status) ?? "Erro na Spedy", status, payload }, status);

    if (action === "list") {
      // Percorre todas as páginas (cursor) e sincroniza o cache local.
      const params = new URLSearchParams();
      if (filters?.initialDate) params.set("initialDate", filters.initialDate);
      if (filters?.endDate) params.set("endDate", filters.endDate);
      if (filters?.status) params.set("status", filters.status);
      if (filters?.manifestationStatus) params.set("manifestationStatus", filters.manifestationStatus);
      if (filters?.accessKey) params.set("accessKey", filters.accessKey);

      let cursor: string | null = filters?.cursor ?? null;
      const collected: any[] = [];
      let pages = 0;
      do {
        const qs = new URLSearchParams(params);
        if (cursor) qs.set("cursor", cursor);
        const path = `/inbound-product-invoices${qs.toString() ? `?${qs}` : ""}`;
        const { res, payload } = await spedyFetch(supabase, context, path);
        if (!res.ok) return fail(payload, res.status);
        const items = payload?.data ?? payload?.items ?? payload?.results ?? [];
        collected.push(...(Array.isArray(items) ? items : []));
        cursor = payload?.nextCursor ?? payload?.pagination?.nextCursor ?? null;
        pages++;
      } while (cursor && pages < 20);

      const rows = collected.map((inv) => mapInvoice(companyId, inv)).filter(Boolean) as any[];
      if (rows.length > 0) {
        const { error } = await supabase
          .from("inbound_invoices")
          .upsert(rows, { onConflict: "company_id,access_key" });
        if (error) console.error("Falha ao gravar notas recebidas:", error.message);
      }
      return json({ count: rows.length });
    }

    if (action === "get") {
      if (!invoiceId) return json({ error: "invoiceId é obrigatório" }, 400);
      const { res, payload } = await spedyFetch(supabase, context, `/inbound-product-invoices/${invoiceId}`);
      if (!res.ok) return fail(payload, res.status);
      const row = mapInvoice(companyId, payload?.data ?? payload);
      if (row) {
        await supabase.from("inbound_invoices").upsert(row, { onConflict: "company_id,access_key" });
      }
      return json(payload?.data ?? payload);
    }

    if (action === "sync") {
      const { res, payload } = await spedyFetch(supabase, context, "/inbound-product-invoices/sync", "POST", {});
      if (res.status === 429) {
        return json({
          error: "A SEFAZ limita a frequência de consultas. Aguarde para sincronizar novamente.",
          retryAfterSeconds: payload?.retryAfterSeconds ?? Number(res.headers.get("Retry-After") ?? 0),
          nextAllowedSyncAt: payload?.nextAllowedSyncAt ?? null,
        }, 429);
      }
      if (!res.ok) {
        const message = extractSpedyErrorMessage(payload, res.status) ?? "Erro na Spedy";
        // Certificado ausente é uma pendência de configuração, não uma falha
        // inesperada da aplicação. HTTP 200 permite que o frontend apresente a
        // orientação sem acionar o overlay global de erros das Edge Functions.
        if (isCertificateRequiredError(message)) {
          return json({ ok: false, error: message, status: res.status, code: "CERTIFICATE_REQUIRED", payload });
        }
        return fail(payload, res.status);
      }
      return json({ accepted: true, ...(payload ?? {}) });
    }

    if (action === "sync-status") {
      const { res, payload } = await spedyFetch(supabase, context, "/inbound-product-invoices/sync-status");
      if (!res.ok) return fail(payload, res.status);
      return json(payload?.data ?? payload);
    }

    if (action === "manifest") {
      if (!invoiceId) return json({ error: "invoiceId é obrigatório" }, 400);
      const type = manifestation?.type;
      const justification = (manifestation?.justification ?? "").trim();
      if (!type) return json({ error: "Selecione o tipo de manifestação." }, 400);
      if (["unknownOperation", "operationNotPerformed"].includes(type) && (justification.length < 15 || justification.length > 255)) {
        return json({ error: "A justificativa deve ter entre 15 e 255 caracteres." }, 400);
      }
      const body: Record<string, unknown> = { type };
      if (justification) body.justification = justification;
      const { res, payload } = await spedyFetch(
        supabase, context, `/inbound-product-invoices/${invoiceId}/manifest`, "POST", body,
      );
      if (!res.ok) return fail(payload, res.status);

      // Recarrega a nota para atualizar manifestação/isComplete
      const { res: getRes, payload: getPayload } = await spedyFetch(
        supabase, context, `/inbound-product-invoices/${invoiceId}`,
      );
      if (getRes.ok) {
        const row = mapInvoice(companyId, getPayload?.data ?? getPayload);
        if (row) await supabase.from("inbound_invoices").upsert(row, { onConflict: "company_id,access_key" });
      }
      return json({ ok: true, ...(payload ?? {}) });
    }

    if (action === "xml" || action === "pdf") {
      if (!invoiceId) return json({ error: "invoiceId é obrigatório" }, 400);
      const url = `${context.baseUrl}/inbound-product-invoices/${invoiceId}/${action}`;
      const res = await fetch(url, { headers: { "X-Api-Key": context.apiKey! } });
      if (!res.ok) {
        const text = await res.text();
        let parsed: any = null;
        try { parsed = JSON.parse(text); } catch { parsed = { raw: text }; }
        return fail(parsed, res.status);
      }
      const buffer = new Uint8Array(await res.arrayBuffer());
      const base64 = toBase64(buffer);
      return json({
        content: base64,
        contentType: res.headers.get("Content-Type") ?? (action === "pdf" ? "application/pdf" : "text/xml"),
      });
    }

    if (action === "settings") {
      // Liga/desliga a importação automática de notas recebidas na Spedy.
      if (!context.spedyCompanyId) return json({ error: "Empresa ainda não sincronizada na Spedy." }, 400);
      const body = {
        productInvoice: {
          inbound: {
            enabled: !!inbound?.enabled,
            ...(inbound?.startDate ? { startDate: inbound.startDate } : {}),
          },
        },
      };
      const { res, payload } = await spedyFetch(
        supabase, context, `/companies/${context.spedyCompanyId}/settings`, "PUT", body,
      );
      if (!res.ok) return fail(payload, res.status);
      return json({ ok: true });
    }

    return json({ error: `Ação desconhecida: ${action}` }, 400);
  } catch (error) {
    return json({ error: (error as Error).message }, 500);
  }
});
