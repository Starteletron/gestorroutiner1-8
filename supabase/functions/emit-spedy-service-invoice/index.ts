// Emissão de NFS-e via Spedy (POST /v1/service-invoices) com integrationId idempotente,
// polling curto, download de PDF/XML e ações auxiliares (cities, check-status, resend-email,
// sync-settings do bloco serviceInvoice da empresa).
import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.7.1";
import {
  extractSpedyErrorMessage,
  resolveCompanyApiKey,
  resolveSpedyAuth,
  validateSpedyCertificate,
  validateSpedyCompanyKeyIdentity,
} from "../_shared/spedy-key.ts";
import {
  buildSpedySettingsCredentials,
  spedySettingsCredentialLabel,
  type SpedySettingsCredentialSource,
} from "../_shared/spedy-settings-auth.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });

const onlyDigits = (v?: string | null) => (v ?? "").replace(/\D/g, "");
const clean = (v?: unknown) => String(v ?? "").trim();
// TSTipoCST (Ambiente Nacional) exige CST de PIS/COFINS com 2 dígitos: "1" -> "01".
const normalizeCst = (v?: unknown) => {
  const digits = String(v ?? "").replace(/\D/g, "");
  if (!digits) return "";
  return digits.length === 1 ? `0${digits}` : digits.slice(-2);
};
const round2 = (n: number) => Math.round((Number(n) || 0) * 100) / 100;
const num = (v: unknown, fallback = 0) => {
  const n = Number(v);
  return Number.isFinite(n) ? n : fallback;
};
const nonEmpty = <T,>(v: T | null | undefined | ""): T | undefined =>
  v === null || v === undefined || v === "" ? undefined : (v as T);
/** Número sequencial válido (>= 1). O DPS nacional rejeita nDPS = 0. */
const positiveInt = (v: unknown, fallback = 1): number => {
  const n = typeof v === "string" ? parseInt(v, 10) : Number(v);
  return Number.isFinite(n) && Math.floor(n) >= 1 ? Math.floor(n) : fallback;
};

type SpedyCall = { res: Response; body: any; text: string };

async function callSpedy(
  baseUrl: string,
  apiKey: string,
  path: string,
  method = "GET",
  payload?: unknown,
): Promise<SpedyCall> {
  const res = await fetch(`${baseUrl}${path}`, {
    method,
    headers: {
      "X-Api-Key": apiKey,
      Accept: "application/json",
      ...(payload ? { "Content-Type": "application/json" } : {}),
    },
    ...(payload ? { body: JSON.stringify(payload) } : {}),
  });
  const text = await res.text();
  let body: any = null;
  try {
    body = text ? JSON.parse(text) : null;
  } catch {
    body = { raw: text };
  }
  return { res, body, text };
}

/** Lê o tipo de emissão e o ambiente de NFS-e vigentes no cadastro da empresa na Spedy. */
async function readSpedyIssueType(
  baseUrl: string,
  primaryKey: string,
  spedyCompanyId: string,
  fallbackKey?: string,
): Promise<{ issueType: string | null; environmentType: string | null; status: number }> {
  const tryKey = async (key: string) => {
    const { res, body } = await callSpedy(baseUrl, key, `/companies/${spedyCompanyId}`);
    const si = body?.settings?.serviceInvoice ?? body?.serviceInvoice ?? null;
    const issueType = si?.issueType ?? null;
    const environmentType = si?.environmentType ?? null;
    return {
      ok: res.ok,
      status: res.status,
      issueType: issueType ? String(issueType) : null,
      environmentType: environmentType ? String(environmentType) : null,
    };
  };
  let r = await tryKey(primaryKey);
  if ((!r.ok || !r.issueType) && fallbackKey && fallbackKey !== primaryKey) {
    const alt = await tryKey(fallbackKey);
    if (alt.ok && alt.issueType) r = alt;
  }
  return { issueType: r.issueType, environmentType: r.environmentType, status: r.status };
}

/** Ambiente esperado no bloco serviceInvoice da Spedy. */
function spedyEnvironmentType(environment: string): "production" | "development" {
  return environment === "production" ? "production" : "development";
}

/**
 * Traduz rejeições de schema ABRASF (RPS assinado) para uma orientação clara:
 * indica que a Spedy emitiu no layout municipal enquanto o sistema espera Padrão Nacional.
 */
function explainRejection(message: string | null | undefined, expectedIssueType: string): string | null {
  const text = clean(message);
  if (!text) return null;
  if (/ambiente\s+de?\s*0\b|Ambiente:\s*0\b/i.test(text)) {
    return `${text}\n\nO cadastro desta empresa na Spedy está sem o ambiente da NFS-e definido (Ambiente 0). ` +
      `Clique em "Sincronizar com a Spedy" nas configurações de NFS-e para enviar o ambiente (Produção/Homologação) e tente emitir novamente.`;
  }
  if (/infDPS|nDPS/i.test(text) && /serie/i.test(text)) {
    return `${text}\n\nO XML do Ambiente Nacional foi gerado sem a série da nota (campo "serie" do DPS). ` +
      `Preencha a "Série do RPS" nas configurações de NFS-e (ex.: 1), clique em "Sincronizar com a Spedy" e emita novamente.`;
  }
  if (/nDPS/i.test(text) && /TSNumDPS|Pattern constraint/i.test(text)) {
    return `${text}\n\nO número do DPS/RPS enviado era inválido (0 ou vazio). ` +
      `Confira o campo "Próximo RPS" nas configurações de NFS-e (mínimo 1), clique em "Sincronizar com a Spedy" e emita novamente.`;
  }
  if (/já existe em uma NFS-e|ja existe em uma NFS-e|Conjunto de S[ée]rie|duplicidade|duplicado/i.test(text)) {
    return `${text}\n\nEsse número de RPS/DPS já foi usado para esta série e CNPJ. ` +
      `A numeração local foi avançada automaticamente para o próximo número livre — basta emitir novamente. ` +
      `Se preferir controlar manualmente, ajuste "Série do RPS" e "Próximo RPS" nas configurações de NFS-e.`;
  }
  if (/opSimpNac|alíquota quando o prestador|aliquota quando o prestador/i.test(text)) {
    return `${text}\n\nO Ambiente Nacional só aceita alíquota de ISS informada quando o prestador é optante do Simples Nacional. ` +
      `Em Configurações de NFS-e, ajuste "Regime do prestador" para o regime correto da empresa — quando não for Simples Nacional, ` +
      `o sistema deixa de enviar a alíquota e o município aplica a alíquota devida. Depois emita novamente.`;
  }
  if (/cTribMun|TCCodTribMun/i.test(text)) {


    return `${text}\n\nA Spedy enviou um código com tamanho inválido no campo municipal (cTribMun), que aceita 3 dígitos no Ambiente Nacional. ` +
      `O código nacional de 6 dígitos deve ser enviado separadamente em cTribNac. Confira o serviço no Catálogo de Serviços e emita novamente.`;
  }
  const abrasf = /Assinatura|RazaoSocialPrestador|InfRps|'RPS'/i.test(text);
  if (abrasf && expectedIssueType === "annfs") {
    return `${text}\n\nA Spedy montou a nota no layout municipal (RPS assinado), mas esta empresa está configurada para o Ambiente Nacional da NFS-e. ` +
      `Clique em "Sincronizar com a Spedy" nas configurações de NFS-e e confirme, no painel da Spedy, que o tipo de emissão da empresa está como Ambiente Nacional (annfs).`;
  }
  if (abrasf) {
    return `${text}\n\nO município exige RPS assinado: confira o tipo de emissão, a série/número do RPS e o certificado digital vinculado a esta empresa na Spedy.`;
  }
  return text;
}




serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });

  const supabase = createClient(
    Deno.env.get("SUPABASE_URL") ?? "",
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "",
  );

  let body: any = {};
  try {
    body = await req.json();
  } catch {
    return json({ error: "Corpo da requisição inválido" }, 400);
  }

  const action: string = body.action || "emit";
  const companyId: string | undefined = body.company_id || body.companyId;

  if (!companyId) return json({ error: "company_id é obrigatório" }, 400);

  let context;
  try {
    context = await resolveSpedyAuth(supabase, companyId);
  } catch (err) {
    return json({ error: (err as Error).message }, 400);
  }
  if (!context.apiKey) {
    return json({
      error:
        "Nenhuma API Key da Spedy disponível para esta empresa. Configure a integração fiscal antes de emitir NFS-e.",
    }, 400);
  }
  const baseUrl = context.baseUrl;
  let apiKey = context.apiKey;

  const logCall = async (endpoint: string, method: string, status: number, request: unknown, response: unknown, error?: string) => {
    try {
      await supabase.from("company_fiscal_logs").insert({
        company_id: companyId,
        action: `${method} ${endpoint}`,
        status: error ? "error" : String(status),
        request_payload: request as any,
        response_payload: response as any,
        error_message: error ?? null,
      });
    } catch (_) { /* log é best-effort */ }
  };


  try {
    // ---------- Municípios suportados ----------
    if (action === "cities") {
      const qs = new URLSearchParams();
      if (body.filterText) qs.set("filterText", String(body.filterText));
      if (body.state) qs.set("state", String(body.state));
      if (body.code) qs.set("code", String(body.code));
      const { res, body: payload } = await callSpedy(baseUrl, apiKey, `/service-invoices/cities?${qs.toString()}`);
      if (!res.ok) return json({ error: extractSpedyErrorMessage(payload, res.status) }, res.status);
      return json({ success: true, data: payload });
    }

    // ---------- Sincroniza NFS-e emitidas na Spedy / Portal Nacional ----------
    if (action === "sync-invoices") {
      const competence = String(body.competence ?? "").slice(0, 7); // YYYY-MM
      if (!/^\d{4}-\d{2}$/.test(competence)) {
        return json({ error: "Competência inválida. Informe no formato AAAA-MM." }, 400);
      }
      const [y, m] = competence.split("-").map(Number);
      const startDate = new Date(Date.UTC(y, m - 1, 1));
      const endDate = new Date(Date.UTC(y, m, 0, 23, 59, 59));

      let page = 1;
      let updated = 0;
      let imported = 0;
      let pending = 0;
      let total = 0;
      const errors: string[] = [];

      while (page <= 20) {
        const qs = new URLSearchParams({
          effectiveDateStart: startDate.toISOString(),
          effectiveDateEnd: endDate.toISOString(),
          page: String(page),
          pageSize: "50",
        });
        const { res, body: payload } = await callSpedy(baseUrl, apiKey, `/service-invoices?${qs.toString()}`);
        if (!res.ok) {
          await logCall(`/service-invoices?${qs.toString()}`, "GET", res.status, null, payload, "sync-invoices");
          return json({ error: extractSpedyErrorMessage(payload, res.status) }, res.status);
        }
        const items: any[] = payload?.items ?? payload?.result?.items ?? [];
        for (const item of items) {
          total++;
          const spedyId = String(item?.id ?? "");
          if (!spedyId) continue;
          const status = String(item?.status ?? "");
          if (!["authorized", "canceled", "rejected", "denied"].includes(status)) pending++;

          const { data: existing } = await supabase
            .from("fiscal_invoices")
            .select("id, integration_id, pdf_url, xml_url")
            .eq("company_id", companyId)
            .or(`spedy_invoice_id.eq.${spedyId}${item?.integrationId ? `,integration_id.eq.${item.integrationId}` : ""}`)
            .maybeSingle();

          const integrationId = existing?.integration_id || item?.integrationId || spedyId;
          let files: { pdf_url: string | null; xml_url: string | null } = { pdf_url: null, xml_url: null };
          try {
            files = await downloadFiles(supabase, baseUrl, apiKey, companyId, integrationId, spedyId, status);
          } catch (_) { /* best-effort */ }

          const issuedOn = item?.issuedOn ?? item?.effectiveDate ?? new Date().toISOString();
          const common: Record<string, unknown> = {
            status: status || null,
            invoice_number: item?.number ? String(item.number) : null,
            rps_number: item?.rps?.number ?? null,
            rps_series: item?.rps?.series ?? null,
            series: item?.rps?.series ? String(item.rps.series) : null,
            amount: item?.amount ?? null,
            receiver_name: item?.receiver?.name ?? null,
            receiver_document: item?.receiver?.federalTaxNumber ?? null,
            receiver_email: item?.receiver?.email ?? null,
            description: item?.description ?? null,
            processing_status: item?.processingDetail?.status ?? null,
            processing_message: item?.processingDetail?.message ?? null,
            authorized_at: status === "authorized"
              ? (item?.authorization?.date ?? item?.authorizedOn ?? issuedOn)
              : null,
            canceled_at: status === "canceled" ? (item?.canceledOn ?? new Date().toISOString()) : null,
            rejection_reason: status === "rejected"
              ? (explainRejection(item?.processingDetail?.message, "annfs") ?? "Rejeitada pelo município")
              : null,
            updated_at: new Date().toISOString(),
            ...(files.pdf_url ? { pdf_url: files.pdf_url } : {}),
            ...(files.xml_url ? { xml_url: files.xml_url } : {}),
          };

          if (existing?.id) {
            const { error } = await supabase.from("fiscal_invoices").update(common).eq("id", existing.id);
            if (error) errors.push(error.message);
            else updated++;
          } else {
            const { error } = await supabase.from("fiscal_invoices").insert({
              company_id: companyId,
              invoice_type: "serviceInvoice",
              spedy_invoice_id: spedyId,
              integration_id: integrationId,
              issued_on: issuedOn,
              origin_type: "sincronizada",
              ...common,
            });
            if (error) errors.push(error.message);
            else imported++;
          }
        }

        if (!payload?.hasNext || items.length === 0) break;
        page++;
      }

      await logCall("/service-invoices", "GET", 200, { competence }, { total, updated, imported, pending });
      return json({ success: true, total, updated, imported, pending, errors: errors.slice(0, 5) });
    }


    // ---------- Sincroniza bloco serviceInvoice nas configurações da empresa ----------
    if (action === "sync-settings") {
      const { data: settings } = await supabase
        .from("service_invoice_settings")
        .select("*")
        .eq("company_id", companyId)
        .maybeSingle();

      if (!settings) return json({ error: "Configuração de NFS-e não encontrada para esta empresa." }, 400);
      if (!context.spedyCompanyId) return json({ error: "Empresa ainda não sincronizada na Spedy." }, 400);

      const { data: password } = await supabase.rpc("get_service_provider_password", { p_company_id: companyId });

      const serviceInvoice: Record<string, unknown> = {
        issueType: settings.issue_type || "annfs",
        // Sem environmentType a Spedy fica com "Ambiente: 0" e o município recusa a autorização.
        environmentType: spedyEnvironmentType(context.environment),
        userName: nonEmpty(clean(settings.provider_username)),
        password: nonEmpty(clean(password)),
        authNumber: nonEmpty(clean(settings.auth_number)),
        // Série é obrigatória no DPS do Ambiente Nacional; número deve ser >= 1.
        rpsSeries: nonEmpty(clean(settings.rps_series)) ?? "1",
        rpsNumber: positiveInt(settings.rps_next_number, 1),
      };
      Object.keys(serviceInvoice).forEach((k) => serviceInvoice[k] === undefined && delete serviceInvoice[k]);

      // Este endpoint pode ter permissões diferentes das consultas de cadastro.
      // Testa as credenciais realmente armazenadas, priorizando a chave própria,
      // sem descartar uma chave existente apenas porque a revalidação por GET falhou.
      const credentials = buildSpedySettingsCredentials(context);
      const attempts: Array<{ source: SpedySettingsCredentialSource; status: number; accepted: boolean }> = [];
      let selectedKey: string | null = null;
      let selectedSource: SpedySettingsCredentialSource | null = null;
      let result: SpedyCall | null = null;

      for (const credential of credentials) {
        result = await callSpedy(
          baseUrl,
          credential.apiKey,
          `/companies/${context.spedyCompanyId}/settings`,
          "PUT",
          { serviceInvoice },
        );
        attempts.push({ source: credential.source, status: result.res.status, accepted: result.res.ok });
        if (result.res.ok) {
          selectedKey = credential.apiKey;
          selectedSource = credential.source;
          break;
        }
        // Só troca de credencial quando houve recusa de autenticação/autorização.
        // Erros de payload devem ser devolvidos sem repetir a mesma requisição.
        if (result.res.status !== 401 && result.res.status !== 403) break;
      }

      if (!result) return json({ error: "Nenhuma credencial da Spedy está disponível para sincronizar a NFS-e." }, 400);
      const { res, body: payload } = result;
      await logCall("companies/settings", "PUT", res.status, {
        serviceInvoice: { ...serviceInvoice, password: "***" },
        environment: context.environment,
        spedy_company_id: context.spedyCompanyId,
        credential_attempts: attempts,
        credential_selected: selectedSource,
      }, payload, res.ok ? undefined : extractSpedyErrorMessage(payload, res.status) ?? undefined);
      if (!res.ok) {
        const base = extractSpedyErrorMessage(payload, res.status) ||
          `A Spedy retornou HTTP ${res.status} ao salvar as configurações de NFS-e desta empresa.`;
        const environmentLabel = context.environment === "production" ? "Produção" : "Homologação";
        const rejectedLabels = attempts
          .filter((attempt) => attempt.status === 401 || attempt.status === 403)
          .map((attempt) => spedySettingsCredentialLabel(attempt.source));
        const hint = (res.status === 401 || res.status === 403)
          ? context.companyKey
            ? ` A chave própria está cadastrada, mas a Spedy a recusou no ambiente ${environmentLabel}. ${
              rejectedLabels.length > 1
                ? `Também foram recusadas: ${rejectedLabels.slice(1).join(", ")}.`
                : ""
            } Confirme se a chave foi gerada no cadastro desta empresa em Produção na Spedy; não é necessário cadastrá-la novamente sem antes validar o ambiente.`
            : ` Não há chave própria cadastrada para esta empresa no ambiente ${environmentLabel}; as alternativas disponíveis também foram recusadas.`
          : "";
        // Não bloqueia a tela: devolve 200 com aviso detalhado para o frontend exibir.
        return json({
          success: false,
          warning: `${base}${hint}`,
          status: res.status,
          spedy_body: payload ?? null,
          credential_attempts: attempts.map((attempt) => ({
            type: spedySettingsCredentialLabel(attempt.source),
            status: attempt.status,
            accepted: attempt.accepted,
          })),
        });
      }

      // Confirma na Spedy que o tipo de emissão e o ambiente foram realmente aplicados.
      const keyForConfirmation = selectedKey ?? apiKey;
      const applied = await readSpedyIssueType(baseUrl, keyForConfirmation, context.spedyCompanyId, apiKey);
      const desired = String(serviceInvoice.issueType);
      const desiredEnv = String(serviceInvoice.environmentType);
      if (applied.issueType && applied.issueType !== desired) {
        return json({
          success: false,
          warning:
            `As configurações foram enviadas, mas a Spedy continua com o tipo de emissão "${applied.issueType}" ` +
            `enquanto o sistema está configurado como "${desired}". Verifique no painel da Spedy o cadastro desta empresa (Tipo de emissão da NFS-e).`,
          status: 200,
          spedy_issue_type: applied.issueType,
          spedy_environment_type: applied.environmentType,
        });
      }
      if (applied.environmentType && applied.environmentType.toLowerCase() !== desiredEnv) {
        return json({
          success: false,
          warning:
            `As configurações foram enviadas, mas a Spedy retornou o ambiente de NFS-e como "${applied.environmentType}" ` +
            `enquanto o sistema está em "${desiredEnv === "production" ? "Produção" : "Homologação"}". ` +
            `Ajuste o ambiente no cadastro desta empresa no painel da Spedy antes de emitir.`,
          status: 200,
          spedy_issue_type: applied.issueType ?? desired,
          spedy_environment_type: applied.environmentType,
        });
      }
      return json({
        success: true,
        spedy_issue_type: applied.issueType ?? desired,
        spedy_environment_type: applied.environmentType ?? desiredEnv,
        credential_type: selectedSource ? spedySettingsCredentialLabel(selectedSource) : null,
      });
    }



    // ---------- Ações sobre uma nota existente ----------
    if (["check-status", "resend-email", "refresh-files", "cancel", "inspect"].includes(action)) {
      const invoiceId = body.invoice_id;
      if (!invoiceId) return json({ error: "invoice_id é obrigatório" }, 400);

      const { data: invoice } = await supabase
        .from("fiscal_invoices")
        .select("id, company_id, spedy_invoice_id, integration_id, status")
        .eq("id", invoiceId)
        .maybeSingle();

      if (!invoice?.spedy_invoice_id) return json({ error: "Nota sem ID da Spedy." }, 400);

      // Conferência fiscal: devolve o retorno completo da Spedy e o XML da nota,
      // para verificar exatamente como os grupos (inclusive IBS/CBS) foram gravados.
      if (action === "inspect") {
        const { res, body: payload } = await callSpedy(baseUrl, apiKey, `/service-invoices/${invoice.spedy_invoice_id}`);
        if (!res.ok) return json({ error: extractSpedyErrorMessage(payload, res.status) }, res.status);
        let xml: string | null = null;
        try {
          const xmlRes = await fetch(`${baseUrl}/service-invoices/${invoice.spedy_invoice_id}/xml`, {
            headers: { "X-Api-Key": apiKey, Accept: "application/xml" },
          });
          if (xmlRes.ok) xml = await xmlRes.text();
        } catch { /* XML é opcional na conferência */ }

        const { data: logs } = await supabase
          .from("company_fiscal_logs")
          .select("action, status, request_payload, response_payload, created_at")
          .eq("company_id", invoice.company_id!)
          .ilike("action", "%service-invoices%")
          .order("created_at", { ascending: false })
          .limit(10);
        const sent = (logs ?? []).find((l: any) =>
          l?.request_payload?.integrationId && l.request_payload.integrationId === invoice.integration_id
        ) ?? null;

        const { data: settings } = await supabase
          .from("service_invoice_settings")
          .select("city_code")
          .eq("company_id", invoice.company_id!)
          .maybeSingle();
        let cityCapability: unknown = null;
        if (settings?.city_code) {
          const qs = new URLSearchParams({ code: String(settings.city_code) });
          const cityResult = await callSpedy(baseUrl, apiKey, `/service-invoices/cities?${qs.toString()}`);
          if (cityResult.res.ok) {
            const items = Array.isArray(cityResult.body?.items) ? cityResult.body.items : [];
            cityCapability = items.find((item: any) => String(item?.code) === String(settings.city_code)) ?? items[0] ?? null;
          }
        }

        const sentIbsCbs = sent?.request_payload?.ibsCbs ?? null;
        const returnedIbsCbs = payload?.ibsCbs ?? null;
        const xmlText = String(xml ?? "");
        // cClassTrib/indOp são próprios do grupo da reforma; totTrib representa
        // apenas tributos aproximados e não comprova que IBS/CBS foi materializado.
        const ibsCbsInXml = /<(?:\w+:)?(?:IBSCBS|gIBSCBS|cClassTrib|indOp)\b/i.test(xmlText);

        return json({
          success: true,
          spedy_invoice: payload,
          xml,
          sent_payload: sent?.request_payload ?? null,
          sent_at: sent?.created_at ?? null,
          city_capability: cityCapability,
          diagnostics: {
            ibs_cbs_sent: !!sentIbsCbs,
            ibs_cbs_returned_by_spedy: !!returnedIbsCbs,
            ibs_cbs_in_xml: ibsCbsInXml,
          },
        });
      }


      if (action === "resend-email") {
        const { res, body: payload } = await callSpedy(baseUrl, apiKey, `/service-invoices/${invoice.spedy_invoice_id}/resend-email`, "POST", {});
        if (!res.ok) return json({ error: extractSpedyErrorMessage(payload, res.status) }, res.status);
        return json({ success: true });
      }

      if (action === "cancel") {
        const reason = String(body.reason ?? "").trim();
        if (reason.length < 15) {
          return json({ error: "Informe uma justificativa de cancelamento com pelo menos 15 caracteres." }, 400);
        }
        if (invoice.status === "canceled") {
          return json({ error: "Esta nota já está cancelada." }, 400);
        }
        if (invoice.status !== "authorized") {
          return json({ error: "Somente notas autorizadas podem ser canceladas." }, 400);
        }
        const { res, body: payload } = await callSpedy(
          baseUrl,
          apiKey,
          `/service-invoices/${invoice.spedy_invoice_id}`,
          "DELETE",
          { reason },
        );
        if (!res.ok) return json({ error: extractSpedyErrorMessage(payload, res.status) }, res.status);

        const newStatus = payload?.result?.status ?? payload?.status ?? "canceled";
        await supabase.from("fiscal_invoices").update({
          status: newStatus,
          cancel_justification: reason,
          canceled_at: new Date().toISOString(),
          processing_status: payload?.result?.processingDetail?.status ?? payload?.processingDetail?.status ?? undefined,
          processing_message: payload?.result?.processingDetail?.message ?? payload?.processingDetail?.message ?? undefined,
          updated_at: new Date().toISOString(),
        }).eq("id", invoiceId);

        return json({ success: true, status: newStatus });
      }


      if (action === "check-status") {
        await callSpedy(baseUrl, apiKey, `/service-invoices/${invoice.spedy_invoice_id}/check-status`, "POST", {});
      }

      const { res, body: payload } = await callSpedy(baseUrl, apiKey, `/service-invoices/${invoice.spedy_invoice_id}`);
      if (!res.ok) return json({ error: extractSpedyErrorMessage(payload, res.status) }, res.status);

      const files = await downloadFiles(supabase, baseUrl, apiKey, invoice.company_id!, invoice.integration_id || invoice.id, invoice.spedy_invoice_id, payload?.status);
      await supabase.from("fiscal_invoices").update({
        status: payload?.status ?? undefined,
        invoice_number: payload?.number ? String(payload.number) : undefined,
        rps_number: payload?.rpsNumber ?? undefined,
        rps_series: payload?.rpsSeries ?? undefined,
        access_key: payload?.accessKey ?? undefined,
        processing_status: payload?.processingDetail?.status ?? undefined,
        processing_message: payload?.processingDetail?.message ?? undefined,
        rejection_reason: payload?.status === "rejected"
          ? (explainRejection(payload?.processingDetail?.message, "annfs") ?? "Rejeitada pelo município")

          : null,
        authorized_at: payload?.status === "authorized" ? (payload?.authorizedOn ?? new Date().toISOString()) : undefined,
        ...(files.pdf_url ? { pdf_url: files.pdf_url } : {}),
        ...(files.xml_url ? { xml_url: files.xml_url } : {}),
        updated_at: new Date().toISOString(),
      }).eq("id", invoiceId);

      return json({ success: true, status: payload?.status, invoice: payload, ...files });
    }

    // ---------- Emissão ----------
    if (action !== "emit") return json({ error: `Ação desconhecida: ${action}` }, 400);

    const { data: issuer } = await supabase
      .from("companies")
      .select("cnpj, razao_social, regime_tributario, certificate_status, certificate_environment, certificate_valid_until")
      .eq("id", companyId)
      .maybeSingle();
    const expectedCnpj = onlyDigits(issuer?.cnpj ?? context.companyCnpj);
    const activeEnvironment = context.environment;
    const certificateEnvironment = issuer?.certificate_environment === "production" ? "production" : "sandbox";
    const locallyExpired = issuer?.certificate_valid_until &&
      new Date(`${issuer.certificate_valid_until}T23:59:59`).getTime() < Date.now();

    const warnings: string[] = [];

    if (!expectedCnpj || expectedCnpj.length !== 14) {
      return json({ code: "ISSUER_CNPJ_INVALID", error: "O CNPJ do prestador está ausente ou inválido no cadastro da empresa." }, 400);
    }

    // Pré-checagens abaixo são apenas diagnósticas: quem decide se a chave e o
    // certificado podem emitir é a própria Spedy/município. Nada aqui bloqueia.
    if (issuer?.certificate_status !== "valido" || locallyExpired || certificateEnvironment !== activeEnvironment) {
      warnings.push(
        certificateEnvironment !== activeEnvironment
          ? `O certificado está registrado em ${certificateEnvironment === "production" ? "Produção" : "Homologação"}, mas a emissão está em ${activeEnvironment === "production" ? "Produção" : "Homologação"}.`
          : locallyExpired
          ? "O certificado digital A1 consta vencido no cadastro local."
          : "O certificado digital A1 não está marcado como válido no cadastro local.",
      );
    }

    const companyKey = await resolveCompanyApiKey(supabase, context, {
      forceRefresh: true,
      validateSpedyCompanyCnpj: expectedCnpj,
    });
    if (companyKey.apiKey) {
      apiKey = companyKey.apiKey;
    } else {
      warnings.push(
        `Não foi possível confirmar uma chave própria da Spedy para o CNPJ ${expectedCnpj}${
          companyKey.spedyCompanyCnpj ? ` (empresa vinculada retornou ${companyKey.spedyCompanyCnpj})` : ""
        }. A emissão seguiu com a chave disponível.`,
      );
      await logCall("service-invoices/preflight", "CHECK", 200, {
        expected_cnpj: expectedCnpj,
        environment: activeEnvironment,
        key_source: companyKey.source,
      }, { actual_cnpj: companyKey.spedyCompanyCnpj ?? null, detail: companyKey.error, blocking: false });
    }

    const identityCheck = await validateSpedyCompanyKeyIdentity(context, apiKey, expectedCnpj);
    if (!identityCheck.ok) {
      warnings.push(
        identityCheck.reason === "mismatch"
          ? `Atenção: o histórico da Spedy indica que esta chave autentica o CNPJ ${identityCheck.actualCnpj}, e o prestador selecionado é ${expectedCnpj}.`
          : identityCheck.message,
      );
      await logCall("service-invoices/key-identity", "CHECK", 200, {
        expected_cnpj: expectedCnpj,
        environment: activeEnvironment,
        key_source: companyKey.source,
      }, {
        actual_cnpj: identityCheck.actualCnpj,
        evidence: identityCheck.evidence,
        reason: identityCheck.reason,
        blocking: false,
      });
    }

    const certificateCheck = await validateSpedyCertificate(context, expectedCnpj);
    if (!certificateCheck.ok) warnings.push(certificateCheck.message);

    await logCall("service-invoices/preflight", "CHECK", 200, {
      expected_cnpj: expectedCnpj,
      environment: activeEnvironment,
      key_source: companyKey.source,
    }, {
      certificate_cnpj: certificateCheck.certificateCnpj,
      certificate_valid_until: certificateCheck.validUntil,
      warnings,
    });


    const input = body.invoice ?? {};
    const description = clean(input.description);
    const amount = round2(num(input.amount));

    if (!description) return json({ error: "A discriminação dos serviços é obrigatória." }, 400);
    if (amount <= 0) return json({ error: "O valor do serviço deve ser maior que zero." }, 400);
    if (!clean(input.receiver?.name)) return json({ error: "Informe o nome do tomador do serviço." }, 400);
    if (!onlyDigits(input.receiver?.document)) return json({ error: "Informe o CPF/CNPJ do tomador do serviço." }, 400);

    // Idempotência: reutiliza a nota já criada com o mesmo integrationId
    const integrationId = clean(input.integration_id) || `SRV-${companyId.substring(0, 8)}-${Date.now()}`;
    const { data: existing } = await supabase
      .from("fiscal_invoices")
      .select("id, spedy_invoice_id, status, pdf_url, xml_url")
      .eq("company_id", companyId)
      .eq("integration_id", integrationId)
      .maybeSingle();
    if (existing?.spedy_invoice_id) {
      return json({ success: true, reused: true, invoice_id: existing.id, status: existing.status, pdf_url: existing.pdf_url, xml_url: existing.xml_url });
    }

    const { data: settings } = await supabase
      .from("service_invoice_settings")
      .select("*")
      .eq("company_id", companyId)
      .maybeSingle();

    const desiredIssueType = String(settings?.issue_type || "annfs");

    // Quando a emissão identifica um serviço, os dados fiscais atuais do catálogo
    // são autoritativos. Isso evita que um diálogo aberto antes da edição envie
    // valores antigos mantidos no estado do navegador.
    let catalogService: any = null;
    if (input.service_catalog_id) {
      const { data, error } = await supabase
        .from("service_catalog")
        .select("id, company_id, name, federal_service_code, city_service_code, national_taxation_code, cnae_code, service_fiscal_scenario_id")
        .eq("id", input.service_catalog_id)
        .eq("company_id", companyId)
        .maybeSingle();
      if (error) return json({ error: `Não foi possível consultar o serviço selecionado: ${error.message}` }, 400);
      if (!data) return json({ error: "O serviço selecionado não pertence a esta empresa ou não está mais disponível." }, 400);
      catalogService = data;
    }

    // Cenário fiscal de serviço: quando vinculado ao serviço (ou definido como padrão da
    // empresa), ele é autoritativo para CST/base de PIS-COFINS, retenções e IBS/CBS.
    let scenario: any = null;
    {
      const scenarioId = clean(input.service_fiscal_scenario_id) || catalogService?.service_fiscal_scenario_id || null;
      if (scenarioId) {
        const { data } = await supabase
          .from("service_fiscal_scenarios")
          .select("*").eq("id", scenarioId).eq("company_id", companyId).maybeSingle();
        scenario = data ?? null;
      } else {
        const { data } = await supabase
          .from("service_fiscal_scenarios")
          .select("*").eq("company_id", companyId).eq("ativo", true).eq("is_default", true).maybeSingle();
        scenario = data ?? null;
      }
    }


    const fiscalSource = catalogService ? `serviço do catálogo “${catalogService.name}”` : "dados informados na emissão";
    const resolvedFederalCode = clean(
      catalogService
        ? (catalogService.federal_service_code ?? settings?.default_federal_service_code)
        : (input.federal_service_code ?? settings?.default_federal_service_code),
    );
    const resolvedCnaeCode = clean(
      catalogService
        ? (catalogService.cnae_code ?? settings?.default_cnae_code)
        : (input.cnae_code ?? settings?.default_cnae_code),
    );
    let resolvedCityCode = clean(
      catalogService
        ? (catalogService.city_service_code ?? settings?.default_city_service_code)
        : (input.city_service_code ?? settings?.default_city_service_code),
    );
    let resolvedNationalCode = clean(
      catalogService
        ? (catalogService.national_taxation_code ?? settings?.default_national_taxation_code)
        : (input.national_taxation_code ?? settings?.default_national_taxation_code),
    );

    if (desiredIssueType === "annfs") {
      // No DPS nacional, cTribNac possui 6 dígitos e cTribMun, quando informado,
      // possui 3. A interface antiga armazenava o código nacional no campo
      // city_service_code; preservamos esses cadastros movendo o valor, sem alterá-lo.
      if (!resolvedNationalCode && /^\d{6}$/.test(resolvedCityCode)) {
        resolvedNationalCode = resolvedCityCode;
        resolvedCityCode = "";
      }
      if (!/^\d{6}$/.test(resolvedNationalCode)) {
        return json({
          error: `O código de tributação nacional resolvido a partir de ${fiscalSource} é ` +
            `“${resolvedNationalCode || resolvedCityCode || "vazio"}”. No Ambiente Nacional ele deve ter exatamente 6 dígitos e será enviado em cTribNac. ` +
            `Corrija o serviço no Catálogo de Serviços ou o padrão da empresa e tente novamente.`,
          fiscal_code_source: catalogService ? "service_catalog" : "invoice_or_settings",
          resolved_national_taxation_code: resolvedNationalCode || null,
          resolved_city_service_code: resolvedCityCode || null,
          warnings,
        }, 400);
      }
      if (resolvedCityCode && !/^\d{3}$/.test(resolvedCityCode)) {
        return json({
          error: `O código municipal opcional resolvido a partir de ${fiscalSource} é “${resolvedCityCode}”. ` +
            `No Ambiente Nacional o cTribMun aceita exatamente 3 dígitos.`,
          fiscal_code_source: catalogService ? "service_catalog" : "invoice_or_settings",
          resolved_national_taxation_code: resolvedNationalCode,
          resolved_city_service_code: resolvedCityCode,
          warnings,
        }, 400);
      }
    }

    // Preflight: garante que o tipo de emissão e o ambiente na Spedy são os configurados aqui.
    const desiredEnvType = spedyEnvironmentType(activeEnvironment);
    if (context.spedyCompanyId) {
      const current = await readSpedyIssueType(baseUrl, apiKey, context.spedyCompanyId, companyKey.apiKey ?? undefined);
      const issueTypeWrong = !!current.issueType && current.issueType !== desiredIssueType;
      const envWrong = !current.environmentType ||
        current.environmentType.toLowerCase() !== desiredEnvType;
      if (issueTypeWrong || envWrong) {
        const syncKey = companyKey.apiKey || apiKey;
        const sync = await callSpedy(baseUrl, syncKey, `/companies/${context.spedyCompanyId}/settings`, "PUT", {
          serviceInvoice: { issueType: desiredIssueType, environmentType: desiredEnvType },
        });
        const after = sync.res.ok
          ? await readSpedyIssueType(baseUrl, apiKey, context.spedyCompanyId, companyKey.apiKey ?? undefined)
          : { issueType: current.issueType, environmentType: current.environmentType, status: sync.res.status };
        await logCall("companies/settings", "PUT", sync.res.status,
          {
            auto_sync_issue_type: desiredIssueType,
            auto_sync_environment_type: desiredEnvType,
            was: { issueType: current.issueType, environmentType: current.environmentType },
          }, sync.body,
          sync.res.ok ? undefined : extractSpedyErrorMessage(sync.body, sync.res.status) ?? undefined);
        if (issueTypeWrong && after.issueType !== desiredIssueType) {
          warnings.push(
            `O tipo de emissão na Spedy está como "${current.issueType}", mas o sistema está configurado como "${desiredIssueType}". ` +
              `A sincronização automática não conseguiu alterar. Ajuste o cadastro desta empresa no painel da Spedy antes de emitir.`,
          );
        }
        if (after.environmentType && after.environmentType.toLowerCase() !== desiredEnvType) {
          warnings.push(
            `O ambiente de NFS-e na Spedy está como "${after.environmentType}", mas a emissão está em ` +
              `"${desiredEnvType === "production" ? "Produção" : "Homologação"}". Ajuste o ambiente no painel da Spedy.`,
          );
        }
      }
    }


    const receiverDoc = onlyDigits(input.receiver?.document ?? "");
    const receiverIsCompany = receiverDoc.length === 14;
    const sIss = scenario?.iss ?? null;
    const sPc = scenario?.pis_cofins ?? null;
    const sRet = scenario?.retencoes ?? null;
    const sIbs = scenario?.ibs_cbs ?? null;
    // A lista oficial da Spedy informa se o adaptador do município materializa
    // o grupo da Reforma Tributária no XML/PDF. O cálculo e o envio são mantidos,
    // mas avisamos quando o provedor declara que ainda não oferece esse suporte.
    if (sIbs?.enabled && settings?.city_code) {
      try {
        const qs = new URLSearchParams({ code: String(settings.city_code) });
        const cityResult = await callSpedy(baseUrl, apiKey, `/service-invoices/cities?${qs.toString()}`);
        if (cityResult.res.ok) {
          const items = Array.isArray(cityResult.body?.items) ? cityResult.body.items : [];
          const city = items.find((item: any) => String(item?.code) === String(settings.city_code)) ?? items[0];
          if (city?.provider?.options?.supportsTaxReform === false) {
            warnings.push(
              `${city.name || settings.city_name || "O município"}/${city.state || settings.city_state || ""} · ` +
                `${city.provider?.name || "provedor municipal"}: a Spedy informa que IBS/CBS ainda não é suportado. ` +
                "Os valores serão calculados e enviados, mas podem aparecer somente como tributos aproximados e não no grupo IBS/CBS do XML/PDF.",
            );
          }
        }
      } catch { /* capacidade municipal é diagnóstico; não bloqueia a emissão */ }
    }
    const withheldByMode = (mode: unknown) =>
      mode === "always" || (mode === "pj" && receiverIsCompany);

    // O Ambiente Nacional só aceita alíquota de ISS informada quando o prestador é
    // optante do Simples Nacional (opSimpNac). Nos demais regimes o município aplica a alíquota.
    // Fonte única de verdade: basta uma das fontes indicar regime normal para não informar
    // a alíquota de ISS no Ambiente Nacional (configuração de NFS-e, cenário fiscal e cadastro).
    const settingsSaysSimples = (settings as any)?.simples_nacional_optante === true;
    const companyRegime = String((issuer as any)?.regime_tributario ?? "").toLowerCase();
    const companySaysNormal = !!companyRegime && !companyRegime.includes("simples") && !companyRegime.includes("mei");
    const scenarioRegime = String(scenario?.regime ?? "");
    const scenarioSaysNormal = !!scenarioRegime &&
      scenarioRegime !== "simples_nacional" && scenarioRegime !== "mei";
    const isSimplesOptante = settingsSaysSimples && !companySaysNormal && !scenarioSaysNormal;
    const omitIssRate = desiredIssueType === "annfs" && !isSimplesOptante;
    const issRate = omitIssRate ? 0 : num(input.iss_rate, num(sIss?.rate ?? settings?.default_iss_rate));
    const issBase = round2(num(input.iss_base, amount - num(input.deductions_amount) - num(input.discount_unconditioned)));
    const issAmount = omitIssRate ? 0 : round2(num(input.iss_amount, (issBase * issRate) / 100));


    const inputWithheld = input.withheld ?? {};
    const inputRates = input.rates ?? {};

    // A descrição das contribuições sociais declara quais tributos NÃO são retidos.
    // Informar valor de um tributo declarado como não retido faz o Ambiente Nacional
    // rejeitar a DPS (ex.: descrição "0" com vRetCSLL preenchido).
    const socialDescription = clean(sRet?.social_description ?? "0");
    const socialLocks = {
      csll: socialDescription === "0" || socialDescription === "3",
      pis: socialDescription === "0" || socialDescription === "2",
      cofins: socialDescription === "0" || socialDescription === "2",
    };

    // Mesma regra da prévia da tela: modo de retenção + valores mínimos de serviço e imposto.
    const scenarioRetention = (cfg: any, locked = false) => {
      const rate = num(cfg?.rate);
      const raw = round2((amount * rate) / 100);
      const eligible = !locked
        && withheldByMode(cfg?.withheld_mode)
        && amount >= num(cfg?.min_service_amount)
        && raw >= num(cfg?.min_tax_amount);
      return { rate: eligible ? rate : 0, withheld: eligible };
    };
    const retIr = scenarioRetention(sRet?.ir);
    const retCsll = scenarioRetention(sRet?.csll, socialLocks.csll);
    const retPis = scenarioRetention(sRet?.pis, socialLocks.pis);
    const retCofins = scenarioRetention(sRet?.cofins, socialLocks.cofins);
    const retInss = scenarioRetention(sRet?.inss);

    const withheld = scenario
      ? {
        iss: withheldByMode(sIss?.withheld_mode),
        ir: retIr.withheld,
        csll: retCsll.withheld,
        pis: retPis.withheld,
        cofins: retCofins.withheld,
        inss: retInss.withheld,
      }
      : inputWithheld;
    // Tributo não retido não pode levar alíquota nem valor de retenção para a nota.
    const rawRates = scenario
      ? { ir: retIr.rate, csll: retCsll.rate, pis: retPis.rate, cofins: retCofins.rate, inss: retInss.rate }
      : inputRates;
    const rates = {
      ir: withheld.ir ? num((rawRates as any).ir) : 0,
      csll: withheld.csll ? num((rawRates as any).csll) : 0,
      pis: withheld.pis ? num((rawRates as any).pis) : 0,
      cofins: withheld.cofins ? num((rawRates as any).cofins) : 0,
      inss: withheld.inss ? num((rawRates as any).inss) : 0,
    };
    const pisCofinsBase = (() => {
      const mode = sPc?.base_mode ?? "total";
      const net = amount - num(input.deductions_amount) - num(input.discount_unconditioned);
      if (mode === "net") return round2(net);
      if (mode === "percent") return round2((amount * num(sPc?.base_percent, 100)) / 100);
      return amount;
    })();

    // Destaque (débito de apuração própria) de PIS/COFINS vindo do bloco PIS/COFINS do cenário.
    const pisHighlightRate = scenario ? num(sPc?.pis_rate) : num((inputRates as any).pis);
    const cofinsHighlightRate = scenario ? num(sPc?.cofins_rate) : num((inputRates as any).cofins);
    const pisOutRate = withheld.pis ? num(rates.pis) : pisHighlightRate;
    const cofinsOutRate = withheld.cofins ? num(rates.cofins) : cofinsHighlightRate;
    const pisOutAmount = round2((pisCofinsBase * pisOutRate) / 100);
    const cofinsOutAmount = round2((pisCofinsBase * cofinsOutRate) / 100);

    // IBS/CBS (reforma tributária). A base segue a opção do cenário: valor total do serviço
    // ou valor líquido = serviço − deduções − descontos − tributos destacados (PIS/COFINS/ISS),
    // sempre descontado o reembolso/repasse.
    // Mesma fórmula usada na prévia da tela (src/lib/fiscal/serviceScenario.ts).
    const pisHighlighted = round2((pisCofinsBase * num(sPc?.pis_rate)) / 100);
    const cofinsHighlighted = round2((pisCofinsBase * num(sPc?.cofins_rate)) / 100);
    const netServiceAmount = round2(
      Math.max(
        amount - num(input.deductions_amount) - num(input.discount_unconditioned)
          - pisHighlighted - cofinsHighlighted - (omitIssRate ? 0 : issAmount),
        0,
      ),
    );
    const effectiveRate = (rate: unknown, reduction: unknown) =>
      Math.round(num(rate) * (1 - num(reduction) / 100) * 10000) / 10000;
    const ibsCbsCalc = (() => {
      if (!sIbs?.enabled) return null;
      const gross = (sIbs?.base_mode ?? "net") === "total" ? amount : netServiceAmount;
      const base = round2(Math.max(gross - num(sIbs?.reimbursement_amount), 0));
      const cbsRate = effectiveRate(sIbs?.cbs_rate, sIbs?.cbs_reduction);
      const ibsStateRate = effectiveRate(sIbs?.ibs_uf_rate, sIbs?.ibs_uf_reduction);
      const ibsCityRate = effectiveRate(sIbs?.ibs_mun_rate, sIbs?.ibs_mun_reduction);
      const cbsAmount = round2((base * cbsRate) / 100);
      const ibsStateAmount = round2((base * ibsStateRate) / 100);
      const ibsCityAmount = round2((base * ibsCityRate) / 100);
      return {
        base,
        totals: {
          ibsCbsBaseTax: base,
          cbsRate: num(sIbs?.cbs_rate),
          cbsRedRate: num(sIbs?.cbs_reduction),
          cbsAmount,
          ibsStateRate: num(sIbs?.ibs_uf_rate),
          ibsStateRedRate: num(sIbs?.ibs_uf_reduction),
          ibsStateAmount,
          ibsCityRate: num(sIbs?.ibs_mun_rate),
          ibsCityRedRate: num(sIbs?.ibs_mun_reduction),
          ibsCityAmount,
          ibsAmount: round2(ibsStateAmount + ibsCityAmount),
        },
        rates: { cbs: cbsRate, ibsState: ibsStateRate, ibsCity: ibsCityRate },
        amounts: { cbs: cbsAmount, ibsState: ibsStateAmount, ibsCity: ibsCityAmount },
        block: {
          // CST (3 dígitos) e cClassTrib (6 dígitos) são numéricos na API da Spedy;
          // "000"/"000001" viram 0/1 e a Spedy reaplica os zeros à esquerda no XML.
          cst: num(sIbs?.cst),
          classification: num(sIbs?.class_trib),
          operationIndicatorCode: nonEmpty(clean(sIbs?.operation_code)),
          // Sem este campo a Spedy assume "uso e consumo pessoal" (true) e o IBS/CBS
          // não é destacado como tributo devido na NFS-e.
          isPersonalUse: sIbs?.personal_use === true,
          ...(nonEmpty(clean(input.ibs_cbs?.operation_type) || clean(sIbs?.operation_type))
            ? { operationType: clean(input.ibs_cbs?.operation_type) || clean(sIbs?.operation_type) }
            : {}),
          ...(nonEmpty(clean(input.ibs_cbs?.government_entity_type) || clean(sIbs?.government_entity_type))
            ? {
              governmentEntityType: clean(input.ibs_cbs?.government_entity_type) ||
                clean(sIbs?.government_entity_type),
            }
            : {}),
          // Imóvel vinculado ao serviço (obras, locação, administração de imóveis).
          ...(clean(input.ibs_cbs?.property?.fiscal_property_tax_number) ||
              clean(input.ibs_cbs?.property?.cib_code)
            ? {
              property: {
                fiscalPropertyTaxNumber: nonEmpty(clean(input.ibs_cbs?.property?.fiscal_property_tax_number)),
                cibCode: nonEmpty(clean(input.ibs_cbs?.property?.cib_code)),
              },
            }
            : {}),
        },
      };
    })();




    const receiverAddress = input.receiver?.address ?? {};
    const hasAddress = !!clean(receiverAddress.street);

    // Numeração do RPS/DPS: o conjunto série + número + CNPJ não pode repetir.
    // Quando o contador local está vazio, deriva do maior número já usado nesta série.
    const rpsSeries = nonEmpty(clean(input.rps_series ?? settings?.rps_series)) ?? "1";
    let rpsNumber = positiveInt(input.rps_number ?? settings?.rps_next_number, 0);
    if (rpsNumber < 1) {
      const { data: lastInvoice } = await supabase
        .from("fiscal_invoices")
        .select("rps_number")
        .eq("company_id", companyId)
        .eq("rps_series", rpsSeries)
        .not("rps_number", "is", null)
        .order("rps_number", { ascending: false })
        .limit(1)
        .maybeSingle();
      rpsNumber = positiveInt(lastInvoice?.rps_number, 0) + 1;
    }


    const payload: Record<string, unknown> = {
      integrationId,
      effectiveDate: input.effective_date || new Date().toISOString(),
      issuedOn: nonEmpty(clean(input.issued_on)),
      batchNumber: nonEmpty(num(input.batch_number) || undefined),
      simplesNacionalAnnex: nonEmpty(clean(input.simples_nacional_annex)),
      issue: input.issue === false ? false : true,
      sendEmailToCustomer: input.send_email ?? settings?.send_email_to_customer ?? true,

      description,
      additionalInformation: nonEmpty(clean(input.additional_information)),
      federalServiceCode: nonEmpty(resolvedFederalCode),
      cityServiceCode: nonEmpty(resolvedCityCode),
      cnaeCode: nonEmpty(onlyDigits(resolvedCnaeCode)),
      nbsCode: nonEmpty(clean(input.nbs_code) || clean(sIbs?.nbs)),
      nationalTaxationCode: nonEmpty(resolvedNationalCode),
      taxationType: input.taxation_type || sIss?.taxation_type || settings?.default_taxation_type || "taxationInMunicipality",
      taxLocation: input.tax_location || sIss?.tax_location || settings?.default_tax_location || "companyMunicipality",
      // TSTipoCST do Ambiente Nacional exige 2 dígitos ("01"); "1" é rejeitado.
      cstPisCofins: nonEmpty(normalizeCst(clean(input.cst_pis_cofins) || clean(sPc?.cst))),

      // O layout nacional (DPS) exige 'serie' antes de 'nDPS'; sem série a Spedy gera XML inválido.
      rpsSeries,
      // nDPS deve ser >= 1 (TSNumDPS); 0 é rejeitado pelo Ambiente Nacional.
      rpsNumber,

      receiver: {
        name: clean(input.receiver?.name),
        federalTaxNumber: onlyDigits(input.receiver?.document),
        cityTaxNumber: nonEmpty(clean(input.receiver?.city_tax_number)),
        stateTaxNumber: nonEmpty(clean(input.receiver?.state_tax_number)),
        email: nonEmpty(clean(input.receiver?.email)),
        phoneNumber: nonEmpty(onlyDigits(input.receiver?.phone)),
        ...(hasAddress
          ? {
            address: {
              street: clean(receiverAddress.street),
              number: clean(receiverAddress.number) || "S/N",
              complement: nonEmpty(clean(receiverAddress.complement)),
              district: nonEmpty(clean(receiverAddress.district)),
              postalCode: onlyDigits(receiverAddress.postal_code),
              city: {
                code: nonEmpty(num(receiverAddress.city_code) || undefined),
                name: clean(receiverAddress.city_name),
                state: clean(receiverAddress.state).toUpperCase(),
              },
            },
          }
          : {}),
      },
      total: {
        invoiceAmount: amount,
        netAmount: round2(num(input.net_amount, amount - issAmount * (withheld.iss ? 1 : 0))),
        issBaseTax: issBase,
        // Não optante do Simples no Ambiente Nacional: a alíquota não pode ser informada.
        ...(omitIssRate ? {} : { issRate, issAmount }),

        deductionsAmount: round2(num(input.deductions_amount)),
        discountUnconditionedAmount: round2(num(input.discount_unconditioned)),
        discountConditionedAmount: round2(num(input.discount_conditioned)),
        othersAmount: round2(num(input.others_amount)),
        irRate: num(rates.ir),
        // PIS/COFINS: quando retido vale a alíquota de retenção; caso contrário, o débito
        // de apuração própria (destaque) do cenário. Sem isso o Portal Nacional mostra 0,00.
        pisCofinsBaseTax: pisCofinsBase,
        pisRate: pisOutRate,
        cofinsRate: cofinsOutRate,
        csllRate: num(rates.csll),
        inssRate: num(rates.inss),
        irAmount: round2((amount * num(rates.ir)) / 100),
        pisAmount: pisOutAmount,
        cofinsAmount: cofinsOutAmount,

        csllAmount: round2((amount * num(rates.csll)) / 100),
        inssAmount: round2((amount * num(rates.inss)) / 100),
        issWithheld: !!withheld.iss,
        irWithheld: !!withheld.ir,
        pisWithheld: !!withheld.pis,
        cofinsWithheld: !!withheld.cofins,
        csllWithheld: !!withheld.csll,
        inssWithheld: !!withheld.inss,
        ...(num(input.received_amount) > 0 ? { receivedAmount: round2(num(input.received_amount)) } : {}),
        ...(ibsCbsCalc ? ibsCbsCalc.totals : {}),
      },
      ...(ibsCbsCalc ? { ibsCbs: ibsCbsCalc.block } : {}),
      // A Spedy exibe o quadro "Total dos tributos" a partir de approximateTaxes,
      // separado dos valores fiscais do bloco IBS/CBS acima. Enviamos alíquotas
      // efetivas e também os valores, para o quadro não ficar zerado.
      ...(ibsCbsCalc
        ? {
          approximateTaxes: {
            federalRate: ibsCbsCalc.rates.cbs,
            federalAmount: ibsCbsCalc.amounts.cbs,
            stateRate: ibsCbsCalc.rates.ibsState,
            stateAmount: ibsCbsCalc.amounts.ibsState,
            municipalRate: ibsCbsCalc.rates.ibsCity,
            municipalAmount: ibsCbsCalc.amounts.ibsCity,
            rate: round2(ibsCbsCalc.rates.cbs + ibsCbsCalc.rates.ibsState + ibsCbsCalc.rates.ibsCity),
            amount: round2(
              ibsCbsCalc.amounts.cbs + ibsCbsCalc.amounts.ibsState + ibsCbsCalc.amounts.ibsCity,
            ),
            source: "Cenário fiscal IBS/CBS",
            mode: "detailed",
          },
        }
        : {}),
      // Intermediário do serviço (quando a operação é feita por marketplace/agenciador).
      ...(clean(input.intermediary?.name) && onlyDigits(input.intermediary?.document)
        ? {
          intermediary: {
            name: clean(input.intermediary?.name),
            federalTaxNumber: onlyDigits(input.intermediary?.document),
            stateTaxNumber: nonEmpty(clean(input.intermediary?.state_tax_number)),
            cityTaxNumber: nonEmpty(clean(input.intermediary?.city_tax_number)),
            email: nonEmpty(clean(input.intermediary?.email)),
            phoneNumber: nonEmpty(onlyDigits(input.intermediary?.phone)),
          },
        }
        : {}),
      // Informações nacionais: benefício municipal, obra e evento.
      ...((() => {
        const nat = input.national ?? {};
        const national: Record<string, unknown> = {};
        if (clean(nat.municipal_benefit_type)) {
          national.municipalBenefit = {
            type: clean(nat.municipal_benefit_type),
            identification: nonEmpty(clean(nat.municipal_benefit_identification)),
          };
        }
        if (clean(nat.construction_code) || clean(nat.construction_cib) || clean(nat.construction_tax_number)) {
          national.construction = {
            constructionCode: nonEmpty(clean(nat.construction_code)),
            cibCode: nonEmpty(clean(nat.construction_cib)),
            fiscalPropertyTaxNumber: nonEmpty(clean(nat.construction_tax_number)),
          };
        }
        if (clean(nat.event_name) || clean(nat.event_identifier)) {
          national.event = {
            name: nonEmpty(clean(nat.event_name)),
            identifier: nonEmpty(clean(nat.event_identifier)),
            ...(clean(nat.event_start) ? { startDate: clean(nat.event_start) } : {}),
            ...(clean(nat.event_end) ? { endDate: clean(nat.event_end) } : {}),
          };
        }
        return Object.keys(national).length ? { national } : {};
      })()),
      ...(input.location?.city_code
        ? {
          location: {
            code: num(input.location.city_code),
            name: clean(input.location.city_name),
            state: clean(input.location.state).toUpperCase(),
          },
        }
        : {}),

    };
    Object.keys(payload).forEach((k) => payload[k] === undefined && delete payload[k]);

    // Preflight: bloqueia antes de gastar número de DPS e devolve mensagem em português
    // em vez de uma rejeição técnica do Ambiente Nacional.
    const blockers: string[] = [];
    if (desiredIssueType === "annfs") {
      const nat = onlyDigits(resolvedNationalCode);
      if (nat.length !== 6) {
        blockers.push(
          `O código de tributação nacional do serviço deve ter 6 dígitos (ex.: 010101). Valor atual: "${resolvedNationalCode || "vazio"}" (origem: ${fiscalSource}).`,
        );
      }
      if (!omitIssRate && !isSimplesOptante) {
        blockers.push("A alíquota de ISS não pode ser informada para prestador não optante do Simples Nacional.");
      }
    }
    if (!rpsSeries) blockers.push("Informe a série do RPS/DPS nas configurações de NFS-e.");
    if (rpsNumber < 1) blockers.push("O número da DPS deve ser maior ou igual a 1.");
    // Alíquotas destacadas de PIS/COFINS (aba "PIS/COFINS" do cenário), não as de retenção.
    const pisRateOut = scenario ? num(sPc?.pis_rate) : num((inputRates as any).pis);
    const cofinsRateOut = scenario ? num(sPc?.cofins_rate) : num((inputRates as any).cofins);
    const cstOut = normalizeCst(clean(input.cst_pis_cofins) || clean(sPc?.cst));
    if ((pisRateOut > 0 || cofinsRateOut > 0) && !cstOut) {
      blockers.push("Informe o CST de PIS/COFINS no cenário fiscal do serviço: há alíquota de PIS/COFINS destacada.");
    }
    if ((cstOut === "01" || cstOut === "02") && pisRateOut <= 0 && cofinsRateOut <= 0) {
      blockers.push(`O CST de PIS/COFINS "${cstOut}" indica operação tributável, mas as alíquotas estão zeradas.`);
    }
    // Coerência com a descrição das contribuições sociais retidas.
    const socialConflicts = [
      socialLocks.csll && (withheld.csll || num(rates.csll) > 0) ? "CSLL" : null,
      socialLocks.pis && (withheld.pis || num(rates.pis) > 0) ? "PIS" : null,
      socialLocks.cofins && (withheld.cofins || num(rates.cofins) > 0) ? "COFINS" : null,
    ].filter(Boolean);
    if (socialConflicts.length) {
      blockers.push(
        `A descrição das contribuições sociais do cenário declara ${socialConflicts.join(", ")} como não retido(s), mas há valor de retenção informado. Ajuste em Empresa › Configuração de Impostos › Serviços.`,
      );
    }
    if (sIbs?.enabled) {
      if (!clean(sIbs?.cst)) blockers.push("IBS/CBS habilitado no cenário sem CST informado.");
      if (!clean(sIbs?.class_trib)) blockers.push("IBS/CBS habilitado no cenário sem código de classificação tributária (cClassTrib).");
      if (num(sIbs?.cbs_rate) <= 0 && num(sIbs?.ibs_uf_rate) <= 0 && num(sIbs?.ibs_mun_rate) <= 0) {
        blockers.push("IBS/CBS habilitado no cenário sem nenhuma alíquota (CBS, IBS Estadual ou IBS Municipal) informada.");
      }
    }
    if (receiverDoc.length !== 11 && receiverDoc.length !== 14) {
      blockers.push("O CPF/CNPJ do tomador é inválido.");
    }
    if (blockers.length) {
      return json({
        error: `Não foi possível emitir a NFS-e:\n- ${blockers.join("\n- ")}`,
        warnings,
      }, 400);
    }

    const { res, body: response } = await callSpedy(baseUrl, apiKey, "/service-invoices", "POST", payload);
    await logCall("service-invoices", "POST", res.status, payload, response,
      res.ok ? undefined : extractSpedyErrorMessage(response, res.status) ?? undefined);

    if (!res.ok) {
      const base = extractSpedyErrorMessage(response, res.status) || "Falha ao emitir a NFS-e na Spedy.";
      const authHint = (res.status === 401 || res.status === 403)
        ? ` A chave usada na emissão foi recusada no ambiente ${context.environment === "production" ? "Produção" : "Homologação"}. Tente o botão "Buscar na Spedy" em Empresa → Configurações → Finanças para obter a chave desta empresa automaticamente; se a Spedy não a expuser, gere uma nova credencial no painel da Spedy (empresa › Perfil › Minha empresa › Credenciais da API) e cole no campo "Chave desta empresa (emissão)".`
        : "";
      // Duplicidade de numeração: libera o próximo número para a nova tentativa.
      if (/já existe em uma NFS-e|ja existe em uma NFS-e|Conjunto de S[ée]rie|duplicidade|duplicado/i.test(base)) {
        await supabase
          .from("service_invoice_settings")
          .update({ rps_next_number: rpsNumber + 1, rps_series: rpsSeries })
          .eq("company_id", companyId);
      }
      return json({
        error: `${explainRejection(base, desiredIssueType) ?? base}${authHint}`,
        details: response,
        rps_series: rpsSeries,
        rps_number: rpsNumber,
        warnings,
      }, res.status);

    }


    const spedyId: string | null = response?.id ?? null;

    // Polling curto do status
    let current = response;
    if (spedyId) {
      for (let i = 0; i < 8; i++) {
        if (["authorized", "rejected", "canceled", "denied"].includes(String(current?.status))) break;
        await new Promise((r) => setTimeout(r, 3000));

        const poll = await callSpedy(baseUrl, apiKey, `/service-invoices/${spedyId}`);
        if (poll.res.ok) current = poll.body;
      }
    }

    const files = spedyId
      ? await downloadFiles(supabase, baseUrl, apiKey, companyId, integrationId, spedyId, current?.status)
      : { pdf_url: null, xml_url: null };

    const record = {
      company_id: companyId,
      spedy_invoice_id: spedyId,
      integration_id: integrationId,
      invoice_type: "serviceInvoice",
      status: current?.status ?? "created",
      invoice_number: current?.number ? String(current.number) : null,
      rps_number: current?.rpsNumber ?? (payload.rpsNumber as number | undefined) ?? null,
      rps_series: current?.rpsSeries ?? (payload.rpsSeries as string | undefined) ?? null,
      access_key: current?.accessKey ?? null,
      amount,
      net_amount: (payload.total as any).netAmount,
      description,
      operation_nature: nonEmpty(clean(input.operation_nature)) ?? null,
      receiver_name: clean(input.receiver?.name),
      receiver_document: onlyDigits(input.receiver?.document),
      receiver_email: nonEmpty(clean(input.receiver?.email)) ?? null,
      receiver_address: hasAddress ? receiverAddress : null,
      customer_id: input.customer_id ?? null,
      service_catalog_id: input.service_catalog_id ?? null,
      service_code: (payload.federalServiceCode as string | undefined) ?? null,
      city_service_code: (payload.cityServiceCode as string | undefined) ?? null,
      cnae_code: (payload.cnaeCode as string | undefined) ?? null,
      taxation_type: payload.taxationType as string,
      tax_location: payload.taxLocation as string,
      iss_rate: issRate,
      iss_base: issBase,
      iss_amount: issAmount,
      iss_withheld: !!withheld.iss,
      pis_amount: (payload.total as any).pisAmount,
      cofins_amount: (payload.total as any).cofinsAmount,
      ir_amount: (payload.total as any).irAmount,
      csll_amount: (payload.total as any).csllAmount,
      inss_amount: (payload.total as any).inssAmount,
      deductions_amount: (payload.total as any).deductionsAmount,
      withholdings: withheld,
      origin_type: nonEmpty(clean(input.origin_type)) ?? "avulsa",
      origin_id: input.origin_id ?? null,
      processing_status: current?.processingDetail?.status ?? null,
      processing_message: current?.processingDetail?.message ?? null,
      rejection_reason: current?.status === "rejected"
        ? (explainRejection(current?.processingDetail?.message, desiredIssueType) ?? "Rejeitada pelo município")

        : null,
      authorized_at: current?.status === "authorized" ? (current?.authorizedOn ?? new Date().toISOString()) : null,
      issued_on: new Date().toISOString(),
      pdf_url: files.pdf_url,
      xml_url: files.xml_url,
      items: input.items ?? null,
      last_error_payload: current?.status === "rejected" ? current : null,
    };

    const { data: saved, error: saveError } = await supabase
      .from("fiscal_invoices")
      .insert(record)
      .select("id")
      .single();

    if (saveError) {
      return json({
        error: `NFS-e enviada à Spedy, mas houve erro ao salvar no sistema: ${saveError.message}`,
        spedy_invoice_id: spedyId,
      }, 500);
    }

    // Avança sempre o número de RPS local: o conjunto série + número + CNPJ não pode
    // repetir, mesmo quando a nota anterior foi rejeitada.
    const isDuplicate = /já existe em uma NFS-e|ja existe em uma NFS-e|Conjunto de S[ée]rie|duplicidade|duplicado/i
      .test(clean(current?.processingDetail?.message));
    const nextRps = isDuplicate ? rpsNumber + 2 : rpsNumber + 1;
    await supabase
      .from("service_invoice_settings")
      .update({ rps_next_number: nextRps, rps_series: rpsSeries })
      .eq("company_id", companyId);


    return json({
      success: true,
      invoice_id: saved.id,
      spedy_invoice_id: spedyId,
      status: current?.status ?? "created",
      number: current?.number ?? null,
      rejection_reason: record.rejection_reason,
      warnings,
      ...files,

    });
  } catch (err) {
    const message = (err as Error).message;
    await logCall("service-invoices", "EXCEPTION", 500, body, null, message);
    return json({ error: message }, 500);
  }
});

async function downloadFiles(
  supabase: any,
  baseUrl: string,
  apiKey: string,
  companyId: string,
  integrationId: string,
  spedyId: string,
  status?: string,
): Promise<{ pdf_url: string | null; xml_url: string | null }> {
  if (status && !["authorized", "canceled"].includes(String(status))) {
    return { pdf_url: null, xml_url: null };
  }
  let pdf_url: string | null = null;
  let xml_url: string | null = null;

  try {
    const xmlRes = await fetch(`${baseUrl}/service-invoices/${spedyId}/xml`, { headers: { "X-Api-Key": apiKey } });
    if (xmlRes.ok) {
      const xml = await xmlRes.text();
      const path = `spedy/${companyId}/nfse-${integrationId}.xml`;
      const up = await supabase.storage.from("fiscal-documents")
        .upload(path, new Blob([xml], { type: "application/xml" }), { upsert: true, contentType: "application/xml" });
      if (!up.error) {
        const { data: signed } = await supabase.storage.from("fiscal-documents").createSignedUrl(path, 60 * 60 * 24 * 30);
        xml_url = signed?.signedUrl ?? null;
      }
    }
  } catch (_) { /* ignore */ }

  try {
    const pdfRes = await fetch(`${baseUrl}/service-invoices/${spedyId}/pdf`, { headers: { "X-Api-Key": apiKey } });
    if (pdfRes.ok) {
      const pdf = new Uint8Array(await pdfRes.arrayBuffer());
      const path = `spedy/${companyId}/nfse-${integrationId}.pdf`;
      const up = await supabase.storage.from("fiscal-documents")
        .upload(path, pdf, { upsert: true, contentType: "application/pdf" });
      if (!up.error) {
        const { data: signed } = await supabase.storage.from("fiscal-documents").createSignedUrl(path, 60 * 60 * 24 * 30);
        pdf_url = signed?.signedUrl ?? null;
      }
    }
  } catch (_) { /* ignore */ }

  return { pdf_url, xml_url };
}
