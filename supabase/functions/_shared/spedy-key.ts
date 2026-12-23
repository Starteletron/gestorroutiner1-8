import { createClient } from "https://esm.sh/@supabase/supabase-js@2.7.1";

export type SpedyKeyContext = {
  companyId: string;
  tenantId: string | null;
  companyCnpj: string | null;
  spedyCompanyId: string | null;
  environment: "production" | "sandbox";
  baseUrl: string;
  companyKey: string | null;
  masterApiKey: string | null;
  tenantKey: string | null;
  apiKey: string | null;
  /** Chaves da conta disponíveis, em ordem de preferência: da empresa, do escritório e legadas. */
  accountKeyCandidates: string[];
};

export type SpedyCompanyIdentityCheck = {
  ok: boolean;
  reason: "verified" | "mismatch" | "unverifiable" | "rejected";
  expectedCnpj: string | null;
  actualCnpj: string | null;
  evidence: string | null;
  message: string;
};

export type SpedyCertificateCheck = {
  ok: boolean;
  reason: "valid" | "missing" | "expired" | "cnpj_mismatch" | "unavailable" | "inactive";
  certificateCnpj: string | null;
  validUntil: string | null;
  message: string;
};

const isMaskedApiKey = (v?: string | null) => !!v && v.includes("*");
const normalizeKey = (value: unknown) => {
  const raw = value === null || value === undefined ? "" : String(value);
  const trimmed = raw.trim();
  return trimmed === "" ? null : trimmed;
};

export const resolveSpedyAuth = async (
  supabase: any,
  companyId: string,
  // Cliente com permissão de serviço para ler a chave do escritório quando o
  // chamador já conferiu o acesso do usuário à empresa.
  options?: { privilegedClient?: any },
): Promise<SpedyKeyContext> => {
  const { data: company, error: companyError } = await supabase
    .from("companies")
    .select("tenant_id, cnpj, spedy_environment, spedy_company_id")
    .eq("id", companyId)
    .single();

  if (companyError || !company) {
    throw new Error("Empresa não encontrada");
  }

  const { data: settings } = await supabase
    .from("fiscal_settings")
    .select("spedy_api_key, spedy_api_key_sandbox, spedy_api_key_production, environment")
    .eq("tenant_id", company.tenant_id)
    .maybeSingle();

  // O ambiente da empresa é autoritativo. O ambiente geral do escritório só é
  // fallback para cadastros legados que ainda não tenham ambiente próprio.
  const companyEnv = String(company.spedy_environment || "").toLowerCase();
  const tenantEnv = String(settings?.environment || "").toLowerCase();
  const effectiveEnv = companyEnv
    ? (companyEnv === "production" ? "production" : "sandbox")
    : (tenantEnv === "production" ? "production" : "sandbox");
  const baseUrl = effectiveEnv === "production"
    ? "https://api.spedy.com.br/v1"
    : "https://sandbox-api.spedy.com.br/v1";

  const { data: companyKeyRaw } = await supabase.rpc("get_company_spedy_company_api_key", { p_company_id: companyId });
  // Chave da conta (escritório): prefere a específica do ambiente; cai para a legada única
  const { data: masterKeyEnvRaw } = await supabase.rpc("get_company_spedy_api_key_env", { p_company_id: companyId, p_environment: effectiveEnv });
  const { data: masterKeyRaw } = masterKeyEnvRaw
    ? { data: masterKeyEnvRaw }
    : await supabase.rpc("get_company_spedy_api_key", { p_company_id: companyId });

  const companyKey = normalizeKey(companyKeyRaw) && !isMaskedApiKey(String(companyKeyRaw))
    ? String(companyKeyRaw)
    : null;
  const usableKey = (value: unknown) => {
    const key = normalizeKey(value);
    return key && !isMaskedApiKey(key) ? key : null;
  };
  const companyAccountKey = usableKey(masterKeyRaw);

  // Chave da conta guardada no cadastro do escritório (Integração Spedy), por ambiente.
  // É onde a chave é mantida hoje; as colunas da empresa são cadastros antigos.
  let officeKey: string | null = null;
  if (company.tenant_id) {
    const { data: officeKeyRaw } = await (options?.privilegedClient ?? supabase).rpc("get_office_spedy_api_key", {
      p_tenant_id: company.tenant_id,
      p_environment: effectiveEnv,
    });
    officeKey = usableKey(officeKeyRaw);
  }

  const tenantKey = normalizeKey(
    effectiveEnv === "production"
      ? settings?.spedy_api_key_production ?? settings?.spedy_api_key
      : settings?.spedy_api_key_sandbox ?? settings?.spedy_api_key
  );

  const accountKeyCandidates = [companyAccountKey, officeKey, usableKey(tenantKey)]
    .filter((key, index, all): key is string => !!key && all.indexOf(key) === index);
  const masterApiKey = accountKeyCandidates[0] ?? null;

  const apiKey = companyKey || masterApiKey || tenantKey || null;

  return {
    companyId,
    tenantId: company.tenant_id ?? null,
    companyCnpj: normalizeCnpj(company.cnpj),
    spedyCompanyId: company.spedy_company_id ?? null,
    environment: effectiveEnv,
    baseUrl,
    companyKey,
    masterApiKey,
    tenantKey,
    apiKey,
    accountKeyCandidates,
  };
};

export const isSpedyAuthError = (status: number, body: any) =>
  status === 401 || status === 403 ||
  /n[ãa]o autenticado|unauthorized|invalid api key|api key inv[áa]lida/i.test(JSON.stringify(body ?? ""));

/**
 * Extrai a mensagem de erro da Spedy cobrindo TODOS os formatos que a API usa:
 * - { processingDetail: { code, message } }
 * - { message } / { title } / { detail }
 * - { errors: [{ path, message }] }  (validação de payload — HTTP 400)
 * - { errors: { campo: ["msg"] } }   (ModelState do ASP.NET)
 * - { raw: "texto" }                 (resposta não-JSON)
 * Se nada for reconhecido, devolve o JSON bruto resumido, nunca `null` silencioso.
 */
export const extractSpedyErrorMessage = (body: any, status?: number): string | null => {
  if (body === null || body === undefined) return null;
  if (typeof body === "string") return body.trim() || null;

  const parts: string[] = [];
  const push = (v: unknown) => {
    const s = typeof v === "string" ? v.trim() : "";
    if (s && !parts.includes(s)) parts.push(s);
  };

  push(body?.processingDetail?.message);
  push(body?.message);
  push(body?.title);
  push(body?.detail);
  push(body?.error_description);
  push(typeof body?.error === "string" ? body.error : null);

  const errs = body?.errors;
  if (Array.isArray(errs)) {
    for (const e of errs) {
      if (typeof e === "string") push(e);
      else if (e && typeof e === "object") {
        const path = (e as any).path || (e as any).field || (e as any).property;
        const msg = (e as any).message || (e as any).error || JSON.stringify(e);
        push(path ? `${path}: ${msg}` : msg);
      }
    }
  } else if (errs && typeof errs === "object") {
    for (const [field, value] of Object.entries(errs)) {
      const msgs = Array.isArray(value) ? value.join("; ") : String(value);
      push(`${field}: ${msgs}`);
    }
  }

  push(body?.raw);

  if (parts.length === 0) {
    const raw = (() => { try { return JSON.stringify(body); } catch { return String(body); } })();
    if (raw && raw !== "{}" && raw !== "null") {
      return `${status ? `HTTP ${status} — ` : ""}Resposta da Spedy: ${raw.slice(0, 1500)}`;
    }
    return status ? `A Spedy retornou HTTP ${status} sem corpo de resposta.` : null;
  }

  return parts.join("\n");
};


export const refreshCompanySpedyApiKey = async (
  supabase: any,
  context: SpedyKeyContext,
): Promise<string | null> => {
  if (!context.masterApiKey || !context.spedyCompanyId) return null;

  try {
    const res = await fetch(`${context.baseUrl}/companies/${context.spedyCompanyId}`, {
      headers: { "X-Api-Key": context.masterApiKey, Accept: "application/json" },
    });
    const body = await res.json().catch(() => null);
    const freshKey: string | null = body?.apiCredentials?.apiKey ?? body?.data?.apiCredentials?.apiKey ?? null;
    if (res.ok && freshKey && !isMaskedApiKey(freshKey) && freshKey !== context.companyKey) {
      await supabase.rpc("set_company_spedy_company_api_key", {
        p_company_id: context.companyId,
        p_api_key: freshKey,
      });
      return freshKey;
    }
  } catch (error) {
    console.error("Falha ao renovar API Key da empresa na Spedy:", error);
  }
  return null;
};

type ResolveCompanyApiKeyResult = {
  apiKey: string | null;
  source: "spedy_company_api_key" | "spedy_company_api_key_autofetched" | "spedy_company_api_key_recreated" | "missing_master_or_spedy_company_id" | "company_id_mismatch" | "no_api_key_returned";
  spedyCompanyCnpj?: string | null;
  error?: string | null;
};

const normalizeCnpj = (value: unknown): string | null => {
  const digits = normalizeKey(value)?.replace(/\D/g, "");
  return digits && digits.length === 14 ? digits : null;
};

const extractCnpj = (...values: unknown[]) => {
  for (const value of values) {
    const direct = normalizeCnpj(value);
    if (direct) return direct;
    const match = String(value ?? "").match(/(?:\D|^)(\d{14})(?:\D|$)/);
    if (match?.[1]) return match[1];
  }
  return null;
};

const readSpedyBody = async (res: Response) => {
  const text = await res.text();
  try {
    return text ? JSON.parse(text) : null;
  } catch {
    return text ? { raw: text } : null;
  }
};

/**
 * Confere a identidade efetiva da X-Api-Key em endpoints de emissão. Consultar
 * /companies/{id} não basta: a chave titular consegue abrir empresas filhas,
 * mas POST /service-invoices sempre emite para a empresa dona da chave.
 */
export const validateSpedyCompanyKeyIdentity = async (
  context: SpedyKeyContext,
  apiKey: string,
  expectedCnpjInput?: string | null,
): Promise<SpedyCompanyIdentityCheck> => {
  const expectedCnpj = normalizeCnpj(expectedCnpjInput ?? context.companyCnpj);
  let lastStatus = 0;

  for (const resource of ["service-invoices", "product-invoices", "consumer-invoices"]) {
    try {
      const res = await fetch(`${context.baseUrl}/${resource}?page=1&pageSize=1`, {
        headers: { "X-Api-Key": apiKey, Accept: "application/json" },
      });
      lastStatus = res.status;
      const body = await readSpedyBody(res);
      if (!res.ok) {
        if (isSpedyAuthError(res.status, body)) {
          return { ok: false, reason: "rejected", expectedCnpj, actualCnpj: null, evidence: resource, message: `A Spedy recusou a chave desta empresa (HTTP ${res.status}).` };
        }
        continue;
      }

      const items = body?.items ?? body?.data?.items ?? body?.data ?? [];
      const first = Array.isArray(items) ? items[0] : null;
      const actualCnpj = extractCnpj(
        first?.company?.federalTaxNumber,
        first?.company?.cnpj,
        first?.issuer?.federalTaxNumber,
        first?.issuer?.cnpj,
      );
      if (!actualCnpj) continue;
      if (expectedCnpj && actualCnpj !== expectedCnpj) {
        return {
          ok: false,
          reason: "mismatch",
          expectedCnpj,
          actualCnpj,
          evidence: resource,
          message: `A chave salva autentica o CNPJ ${actualCnpj}, mas esta empresa é ${expectedCnpj}. Substitua pela X-Api-Key própria desta empresa.`,
        };
      }
      return { ok: true, reason: "verified", expectedCnpj, actualCnpj, evidence: resource, message: "Chave própria conferida pelo histórico de emissões da Spedy." };
    } catch {
      continue;
    }
  }

  return {
    ok: false,
    reason: "unverifiable",
    expectedCnpj,
    actualCnpj: null,
    evidence: null,
    message: `A chave foi aceita pela Spedy, mas não há emissão anterior que permita comprovar o CNPJ proprietário${lastStatus ? ` (último HTTP ${lastStatus})` : ""}.`,
  };
};

const unwrapCertificate = (raw: any) => {
  if (raw?.certificate) return raw.certificate;
  if (raw?.data?.certificate) return raw.data.certificate;
  if (Array.isArray(raw?.data)) return raw.data[0] ?? null;
  if (Array.isArray(raw)) return raw[0] ?? null;
  if (raw?.data && typeof raw.data === "object") return raw.data;
  return raw;
};

export const validateSpedyCertificate = async (
  context: SpedyKeyContext,
  expectedCnpjInput?: string | null,
): Promise<SpedyCertificateCheck> => {
  const expectedCnpj = normalizeCnpj(expectedCnpjInput ?? context.companyCnpj);
  if (!context.masterApiKey || !context.spedyCompanyId) {
    return { ok: false, reason: "unavailable", certificateCnpj: null, validUntil: null, message: "Não foi possível conferir o certificado: chave da conta ou vínculo da empresa ausente." };
  }

  let lastStatus = 0;
  for (const path of [`/companies/${context.spedyCompanyId}/certificate`, `/companies/${context.spedyCompanyId}/certificates`]) {
    const res = await fetch(`${context.baseUrl}${path}`, { headers: { "X-Api-Key": context.masterApiKey, Accept: "application/json" } });
    lastStatus = res.status;
    const body = await readSpedyBody(res);
    if (!res.ok) continue;
    const cert = unwrapCertificate(body);
    const validUntil = String(cert?.validUntil ?? cert?.expiresAt ?? cert?.expirationAt ?? cert?.expiration ?? cert?.expiresOn ?? "").trim() || null;
    const certificateCnpj = extractCnpj(cert?.document, cert?.federalTaxNumber, cert?.holderName, cert?.subject, cert?.holder);
    const hasCertificate = !!(cert?.holderName || cert?.subject || cert?.holder || cert?.document || cert?.federalTaxNumber || validUntil);
    const inactive = cert?.isActive === false || ["inactive", "disabled", "revoked", "invalid"].includes(String(cert?.status ?? "").toLowerCase());
    if (!hasCertificate) return { ok: false, reason: "missing", certificateCnpj: null, validUntil, message: "Nenhum certificado foi localizado na Spedy." };
    if (inactive) return { ok: false, reason: "inactive", certificateCnpj, validUntil, message: "O certificado existe na Spedy, mas não está ativo para emissão." };
    if (validUntil && new Date(validUntil).getTime() < Date.now()) return { ok: false, reason: "expired", certificateCnpj, validUntil, message: `O certificado localizado na Spedy venceu em ${validUntil}.` };
    if (certificateCnpj && expectedCnpj && certificateCnpj !== expectedCnpj) return { ok: false, reason: "cnpj_mismatch", certificateCnpj, validUntil, message: `O certificado na Spedy pertence ao CNPJ ${certificateCnpj}, diferente desta empresa (${expectedCnpj}).` };
    return { ok: true, reason: "valid", certificateCnpj, validUntil, message: "Certificado ativo conferido na Spedy." };
  }
  return { ok: false, reason: "unavailable", certificateCnpj: null, validUntil: null, message: `A Spedy não permitiu conferir o certificado no ambiente atual (HTTP ${lastStatus || "indisponível"}).` };
};

export const clearCompanyApiKey = async (supabase: any, companyId: string) => {
  await supabase.rpc("set_company_spedy_company_api_key", { p_company_id: companyId, p_api_key: null });
};

export const resolveCompanyApiKey = async (
  supabase: any,
  context: SpedyKeyContext,
  options?: { forceRefresh?: boolean; validateSpedyCompanyCnpj?: string | null },
): Promise<ResolveCompanyApiKeyResult> => {
  const forceRefresh = !!options?.forceRefresh;
  const expectedCnpj = normalizeCnpj(options?.validateSpedyCompanyCnpj);

  if (!forceRefresh && context.companyKey) {
    return { apiKey: context.companyKey, source: "spedy_company_api_key" };
  }

  // Em uma conferência forçada, primeiro prova que a chave já armazenada acessa
  // exatamente o cadastro/CNPJ esperado. A Spedy normalmente mascara apiCredentials
  // em consultas posteriores, então uma chave válida não deve depender de ser revelada novamente.
  if (forceRefresh && context.companyKey && context.spedyCompanyId) {
    try {
      const currentRes = await fetch(`${context.baseUrl}/companies/${context.spedyCompanyId}`, {
        headers: { "X-Api-Key": context.companyKey, Accept: "application/json" },
      });
      const currentBody = await currentRes.json().catch(() => null);
      const currentCnpj = normalizeCnpj(
        currentBody?.federalTaxNumber ?? currentBody?.cnpj ??
        currentBody?.data?.federalTaxNumber ?? currentBody?.data?.cnpj ?? null,
      );
      if (currentRes.ok && (!expectedCnpj || !currentCnpj || currentCnpj === expectedCnpj)) {
        return {
          apiKey: context.companyKey,
          source: "spedy_company_api_key",
          spedyCompanyCnpj: currentCnpj,
        };
      }
      if (currentRes.ok && expectedCnpj && currentCnpj && currentCnpj !== expectedCnpj) {
        return {
          apiKey: null,
          source: "company_id_mismatch",
          spedyCompanyCnpj: currentCnpj,
          error: `A chave própria armazenada pertence ao CNPJ ${currentCnpj}, diferente do emitente ${expectedCnpj}.`,
        };
      }
    } catch {
      // A consulta com a chave atual falhou; tenta recuperar pela chave da conta abaixo.
    }
  }

  if (!context.masterApiKey || !context.spedyCompanyId) {
    return {
      apiKey: null,
      source: "missing_master_or_spedy_company_id",
      error: "Chave master ou spedy_company_id não disponível para revalidação da chave da empresa.",
    };
  }

  try {
    const res = await fetch(`${context.baseUrl}/companies/${context.spedyCompanyId}`, {
      headers: { "X-Api-Key": context.masterApiKey, Accept: "application/json" },
    });
    const body = await res.json().catch(() => null);
    const spedyCnpj = normalizeCnpj(
      body?.federalTaxNumber ?? body?.cnpj ?? body?.data?.federalTaxNumber ?? body?.data?.cnpj ?? null,
    );
    if (expectedCnpj && spedyCnpj && expectedCnpj !== spedyCnpj) {
      return {
        apiKey: null,
        source: "company_id_mismatch",
        spedyCompanyCnpj: spedyCnpj,
        error: `A chave máster pertence a outra empresa na Spedy (CNPJ ${spedyCnpj}).`,
      };
    }

    const freshKey = normalizeKey(body?.apiCredentials?.apiKey ?? body?.data?.apiCredentials?.apiKey ?? null);
    if (!freshKey || isMaskedApiKey(freshKey)) {
      // A Spedy costuma mascarar a chave em consultas posteriores. Se o CNPJ do
      // cadastro confere, a chave já armazenada continua válida — não há divergência.
      if (context.companyKey && (!expectedCnpj || !spedyCnpj || spedyCnpj === expectedCnpj)) {
        return {
          apiKey: context.companyKey,
          source: "spedy_company_api_key",
          spedyCompanyCnpj: spedyCnpj,
        };
      }
      return {
        apiKey: null,
        source: "no_api_key_returned",
        spedyCompanyCnpj: spedyCnpj,
        error: freshKey
          ? "A chave própria da empresa retornada pela Spedy está mascarada."
          : "A Spedy não retornou a chave própria da empresa na consulta ao cadastro.",
      };
    }

    if (freshKey !== context.companyKey) {
      await supabase.rpc("set_company_spedy_company_api_key", {
        p_company_id: context.companyId,
        p_api_key: freshKey,
      });
    }

    return {
      apiKey: freshKey,
      source: "spedy_company_api_key_autofetched",
      spedyCompanyCnpj: spedyCnpj,
    };
  } catch (error) {
    return {
      apiKey: null,
      source: "no_api_key_returned",
      error: `Falha ao consultar a Spedy para revalidar a chave da empresa: ${(error as Error).message}`,
    };
  }
};

export const spedyFetch = async (
  supabase: any,
  context: SpedyKeyContext,
  path: string,
  method = "GET",
  body?: any,
): Promise<{ res: Response; payload: any; usedKey: string | null }> => {
  const buildUrl = (urlPath: string) => {
    if (String(urlPath).startsWith("http://") || String(urlPath).startsWith("https://")) {
      return urlPath;
    }
    return `${context.baseUrl}${urlPath}`;
  };

  const attemptRequest = async (apiKey: string | null) => {
    const headers: Record<string, string> = { "Content-Type": "application/json" };
    if (apiKey) headers["X-Api-Key"] = apiKey;
    const res = await fetch(buildUrl(path), {
      method,
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
    const text = await res.text();
    let payload: any = null;
    try { payload = text ? JSON.parse(text) : null; } catch { payload = { raw: text }; }
    return { res, payload };
  };

  let activeKey = context.apiKey;
  let attempt = await attemptRequest(activeKey);

  if (!attempt.res.ok && isSpedyAuthError(attempt.res.status, attempt.payload)) {
    const refreshedKey = await refreshCompanySpedyApiKey(supabase, context);
    if (refreshedKey && refreshedKey !== activeKey) {
      activeKey = refreshedKey;
      attempt = await attemptRequest(activeKey);
    }
    if (!attempt.res.ok && isSpedyAuthError(attempt.res.status, attempt.payload) && context.masterApiKey && context.masterApiKey !== activeKey) {
      activeKey = context.masterApiKey;
      attempt = await attemptRequest(activeKey);
    }
  }

  return { res: attempt.res, payload: attempt.payload, usedKey: activeKey };
};
