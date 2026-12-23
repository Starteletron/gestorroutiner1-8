// Spedy company configuration edge function.
// Actions: validate_connection | create_company | upload_certificate | validate_certificate | test_config | sync_company
import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.7.1";
import {
  resolveSpedyAuth,
  validateSpedyCertificate,
  validateSpedyCompanyKeyIdentity,
} from "../_shared/spedy-key.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const SANDBOX_URL = "https://sandbox-api.spedy.com.br/v1";
const PROD_URL = "https://api.spedy.com.br/v1";

const onlyDigits = (v?: string | null) => (v ?? "").replace(/\D/g, "");
const cleanText = (v?: unknown) => String(v ?? "").trim();
const isMaskedApiKey = (v?: string | null) => !!v && v.includes("*");
const firstText = (...values: unknown[]) => {
  for (const value of values) {
    const cleaned = cleanText(value);
    if (cleaned) return cleaned;
  }
  return "";
};

// Spedy TaxRegime enum (docs): simplesNacional | simplesNacionalExcessoSublimite | simplesNacionalMEI | regimeNormal
function mapTaxRegime(v?: string | null): string | null {
  if (!v) return null;
  const k = String(v).toLowerCase().replace(/[\s_-]/g, "");
  const map: Record<string, string> = {
    simplesnacional: "simplesNacional",
    simples: "simplesNacional",
    simplesnacionalexcessosublimite: "simplesNacionalExcessoSublimite",
    simplesexcessosublimite: "simplesNacionalExcessoSublimite",
    excessosublimite: "simplesNacionalExcessoSublimite",
    mei: "simplesNacionalMEI",
    simplesnacionalmei: "simplesNacionalMEI",
    microempreendedorindividual: "simplesNacionalMEI",
    // Lucro Presumido e Lucro Real -> regimeNormal (Spedy unifica)
    lucropresumido: "regimeNormal",
    presumido: "regimeNormal",
    lucroreal: "regimeNormal",
    real: "regimeNormal",
    regimenormal: "regimeNormal",
    normal: "regimeNormal",
  };
  const mapped = map[k] ?? null;
  console.log("[mapTaxRegime]", { input: v, normalized: k, mapped });
  return mapped;
}

function nonEmpty<T>(v: T | null | undefined | ""): T | undefined {
  if (v === null || v === undefined || v === "") return undefined;
  return v as T;
}

type BuildResult = { payload: Record<string, unknown>; missing: string[] };

async function lookupIbgeCode(cidade?: string | null, uf?: string | null): Promise<string | null> {
  const state = cleanText(uf).toUpperCase();
  const city = cleanText(cidade);
  if (!city || !state) return null;
  try {
    const res = await fetch(
      `https://servicodados.ibge.gov.br/api/v1/localidades/estados/${encodeURIComponent(state)}/municipios`,
    );
    if (!res.ok) return null;
    const list = (await res.json()) as Array<{ id: number; nome: string }>;
    const norm = (s: string) =>
      cleanText(s).normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
    const target = norm(city);
    const hit = list.find((m) => norm(m.nome) === target) ||
      list.find((m) => norm(m.nome).startsWith(target) || target.startsWith(norm(m.nome)));
    return hit ? String(hit.id) : null;
  } catch {
    return null;
  }
}

async function lookupIbgeCodeByCep(cep?: string | null): Promise<string | null> {
  const postalCode = onlyDigits(cep);
  if (postalCode.length !== 8) return null;
  try {
    const res = await fetch(`https://viacep.com.br/ws/${postalCode}/json/`);
    if (!res.ok) return null;
    const json = await res.json();
    return onlyDigits(json?.ibge) || null;
  } catch {
    return null;
  }
}

async function buildCompanyPayload(company: Record<string, any>): Promise<BuildResult> {
  const legalName = firstText(company.razao_social, company.nome_fantasia);
  const name = firstText(company.nome_fantasia, legalName);
  const cnpj = onlyDigits(company.cnpj);
  const cep = onlyDigits(company.endereco_cep);
  const phone = onlyDigits(company.telefone);
  const ie = onlyDigits(company.inscricao_estadual);
  const im = cleanText(company.inscricao_municipal);
  const cnae = onlyDigits(company.cnae_principal || company.cnae);
  const street = firstText(company.endereco_rua, company.endereco_logradouro, company.endereco);
  const number = firstText(company.endereco_numero);
  const district = firstText(company.endereco_bairro);
  const cityName = firstText(company.endereco_cidade);
  const uf = firstText(company.endereco_uf).toUpperCase();
  let cityCode = onlyDigits(company.endereco_codigo_ibge || company.codigo_ibge || company.ibge_municipio);
  if (!cityCode) {
    const viaCepCode = await lookupIbgeCodeByCep(cep);
    if (viaCepCode) cityCode = viaCepCode;
  }
  if (!cityCode) {
    const looked = await lookupIbgeCode(cityName, uf);
    if (looked) cityCode = looked;
  }
  const taxRegime = mapTaxRegime(company.regime_tributario);

  const missing: string[] = [];
  if (!name) missing.push("nome_fantasia");
  if (!legalName) missing.push("razao_social");
  if (!cnpj || cnpj.length !== 14) missing.push("cnpj (14 dígitos)");
  if (!cleanText(company.email)) missing.push("email");
  if (!phone) missing.push("telefone");
  if (!cep || cep.length !== 8) missing.push("endereco_cep (8 dígitos)");
  if (!street) missing.push("endereco_rua");
  if (!number) missing.push("endereco_numero");
  if (!district) missing.push("endereco_bairro");
  if (!cityName) missing.push("endereco_cidade");
  if (!uf) missing.push("endereco_uf");
  if (!cityCode) missing.push("codigo_ibge_municipio (não encontrado pelo CEP/cidade/UF)");
  if (!taxRegime) missing.push("regime_tributario");
  if (!cnae) missing.push("cnae_principal");

  const payload: Record<string, unknown> = {
    name,
    legalName,
    federalTaxNumber: cnpj,
    email: cleanText(company.email) || undefined,
    phone: phone || undefined,
    taxRegime,
    address: {
      street: street || undefined,
      number: number || undefined,
      district: district || undefined,
      postalCode: cep || undefined,
      additionalInformation: nonEmpty(cleanText(company.endereco_complemento)),
      city: {
        code: cityCode || undefined,
        name: cityName || undefined,
        state: uf || undefined,
      },
    },
    economicActivities: cnae ? [{ code: cnae, isMain: true }] : undefined,
  };
  if (ie) (payload as any).stateTaxNumber = ie;
  if (im) (payload as any).municipalTaxNumber = im;

  return { payload, missing };
}

function buildErrorResponse(opts: {
  stage: string;
  endpoint: string;
  method: string;
  status: number;
  payload?: unknown;
  spedyBody: unknown;
}) {
  const errs = (opts.spedyBody as any)?.errors || (opts.spedyBody as any)?.details?.errors;
  const firstMsg = Array.isArray(errs) && errs.length ? errs[0]?.message : null;
  const firstField = Array.isArray(errs) && errs.length ? errs[0]?.path : null;
  const message = firstMsg || (opts.spedyBody as any)?.message || `HTTP ${opts.status}`;
  return {
    ok: false,
    stage: opts.stage,
    error: `Erro em ${opts.stage}`,
    endpoint: opts.endpoint,
    method: opts.method,
    status: opts.status,
    field: firstField,
    message,
    payload: opts.payload,
    spedy_response: opts.spedyBody,
  };
}

function maskPayload(p: unknown): unknown {
  try { return JSON.parse(JSON.stringify(p)); } catch { return p; }
}

interface ReqBody {
  action:
    | "validate_connection"
    | "validate_company_data"
    | "create_company"
    | "upload_certificate"
    | "validate_certificate"
    | "sync_nfce_settings"
    | "test_config"
    | "delete_company"
    | "fetch_company_key"
    | "sync_company";
  company_id: string;
  // upload_certificate:
  certificate_base64?: string;
  certificate_filename?: string;
  certificate_password?: string;
}

async function logAction(
  admin: any,
  company_id: string,
  action: string,
  status: string,
  created_by: string | null,
  request_payload?: unknown,
  response_payload?: unknown,
  error_message?: string,
) {
  await admin.from("company_fiscal_logs").insert({
    company_id,
    action,
    status,
    request_payload: request_payload ?? null,
    response_payload: response_payload ?? null,
    error_message: error_message ?? null,
    created_by,
  });
}

function apiUrl(env: string) {
  return env === "production" ? PROD_URL : SANDBOX_URL;
}

function buildNfceSettingsPayload(company: any) {
  const tokenId = cleanText(company?.nfce_token_id);
  const csc = cleanText(company?.nfce_csc);
  const series = cleanText(company?.nfce_serie) || "1";
  // Spedy exige environmentType nas settings do ConsumerInvoice.
  // production = Produção, development = Homologação. Sem isso a autorização fica como Ambiente:0.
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
    safePayload: {
      consumerInvoice: {
        environmentType,
        tokenId,
        csc: csc ? "[REDACTED]" : "",
        series,
      },
    },
    missing: [
      !company?.spedy_company_id ? "Empresa não criada na Spedy" : null,
      !tokenId ? "Id Token SEFAZ (cIdToken)" : null,
      !csc ? "CSC SEFAZ" : null,
    ].filter(Boolean) as string[],
  };
}


async function spedyFetch(baseUrl: string, apiKey: string, path: string, init?: RequestInit) {
  const res = await fetch(`${baseUrl}${path}`, {
    ...init,
    headers: {
      "X-Api-Key": apiKey,
      "Content-Type": "application/json",
      Accept: "application/json",
      ...(init?.headers ?? {}),
    },
  });
  const text = await res.text();
  let json: any = null;
  try {
    json = text ? JSON.parse(text) : null;
  } catch {
    json = { raw: text };
  }
  return { ok: res.ok, status: res.status, body: json };
}

// Busca uma empresa já existente na Spedy pelo CNPJ (usada quando a Spedy responde
// "O CNPJ já possui uma conta vinculada.")
async function findSpedyCompanyByCnpj(baseUrl: string, apiKey: string, cnpj: string) {
  const digits = String(cnpj || "").replace(/\D/g, "");
  if (!digits) return null;
  const paths = [
    `/companies?federalTaxNumber=${digits}&page=1&pageSize=50`,
    `/companies?page=1&pageSize=200`,
  ];
  for (const path of paths) {
    const r = await spedyFetch(baseUrl, apiKey, path);
    if (!r.ok) continue;
    const list: any[] = r.body?.data ?? r.body?.items ?? (Array.isArray(r.body) ? r.body : []);
    const found = list.find(
      (c) => String(c?.federalTaxNumber ?? c?.cnpj ?? "").replace(/\D/g, "") === digits,
    );
    if (found?.id) return found;
  }
  return null;
}


// ---- Conferência ao vivo na Spedy (mesma lógica usada no preflight da emissão) ----
const extractCnpj = (...values: unknown[]) => {
  for (const value of values) {
    const match = String(value ?? "").match(/(?:\D|^)(\d{14})(?:\D|$)/);
    if (match?.[1]) return match[1];
    const digits = onlyDigits(String(value ?? ""));
    if (digits.length === 14) return digits;
  }
  return null;
};

const unwrapCertificate = (raw: any) => {
  if (raw?.certificate) return raw.certificate;
  if (raw?.data?.certificate) return raw.data.certificate;
  if (Array.isArray(raw?.data)) return raw.data[0] ?? null;
  if (Array.isArray(raw)) return raw[0] ?? null;
  if (raw?.data && typeof raw.data === "object") return raw.data;
  return raw;
};

type LiveCheck = {
  companyKeyOk: boolean;
  companyKeyCode: "ok" | "missing" | "masked" | "rejected" | "cnpj_mismatch" | "no_company_id";
  companyKeyCnpj: string | null;
  companyKeyMessage: string;
  certificateOk: boolean;
  certificateCode: "valid" | "missing" | "expired" | "cnpj_mismatch" | "unavailable" | "skipped";
  certificateCnpj: string | null;
  certificateValidUntil: string | null;
  certificateMessage: string;
};

async function runLiveSpedyChecks(
  baseUrl: string,
  masterKey: string | null,
  companyKey: string | null,
  spedyCompanyId: string | null,
  expectedCnpj: string,
): Promise<LiveCheck> {
  const out: LiveCheck = {
    companyKeyOk: false,
    companyKeyCode: "missing",
    companyKeyCnpj: null,
    companyKeyMessage: "A chave desta empresa (emissão) não está salva. Cole a chave completa gerada pela Spedy para este CNPJ.",
    certificateOk: false,
    certificateCode: "skipped",
    certificateCnpj: null,
    certificateValidUntil: null,
    certificateMessage: "Certificado não conferido na Spedy.",
  };

  if (!spedyCompanyId) {
    out.companyKeyCode = "no_company_id";
    out.companyKeyMessage = "A empresa ainda não foi criada/vinculada na Spedy.";
    out.certificateCode = "unavailable";
    out.certificateMessage = "Sem vínculo com a Spedy não é possível conferir o certificado.";
    return out;
  }

  // 1) Chave desta empresa precisa abrir o cadastro do CNPJ correto
  if (companyKey) {
    if (isMaskedApiKey(companyKey)) {
      out.companyKeyCode = "masked";
      out.companyKeyMessage = "A chave desta empresa está mascarada (com asteriscos) e não funciona para emitir.";
    } else {
      const r = await spedyFetch(baseUrl, companyKey, `/companies/${spedyCompanyId}`);
      const cnpj = extractCnpj(
        r.body?.federalTaxNumber, r.body?.cnpj, r.body?.data?.federalTaxNumber, r.body?.data?.cnpj,
      );
      out.companyKeyCnpj = cnpj;
      if (!r.ok) {
        out.companyKeyCode = "rejected";
        out.companyKeyMessage = `A Spedy recusou a chave desta empresa no ambiente atual (HTTP ${r.status}).`;
      } else if (cnpj && expectedCnpj && cnpj !== expectedCnpj) {
        out.companyKeyCode = "cnpj_mismatch";
        out.companyKeyMessage = `A chave salva pertence ao CNPJ ${cnpj}, mas esta empresa é ${expectedCnpj}.`;
      } else {
        out.companyKeyOk = true;
        out.companyKeyCode = "ok";
        out.companyKeyMessage = "Chave desta empresa conferida na Spedy.";
      }
    }
  }

  // 2) Certificado precisa existir na conta/ambiente, estar no prazo e ser do mesmo CNPJ
  const certKey = masterKey || companyKey;
  if (!certKey) {
    out.certificateCode = "unavailable";
    out.certificateMessage = "Sem chave válida para consultar o certificado na Spedy.";
    return out;
  }

  let lastStatus = 0;
  for (const path of [`/companies/${spedyCompanyId}/certificate`, `/companies/${spedyCompanyId}/certificates`]) {
    const r = await spedyFetch(baseUrl, certKey, path);
    lastStatus = r.status;
    if (!r.ok) continue;
    const cert = unwrapCertificate(r.body);
    const validUntil = cleanText(
      cert?.validUntil ?? cert?.expiresAt ?? cert?.expirationAt ?? cert?.expiration ?? cert?.expiresOn,
    ) || null;
    const certCnpj = extractCnpj(cert?.document, cert?.federalTaxNumber, cert?.holderName, cert?.subject, cert?.holder);
    const hasCertificate = !!(cert?.holderName || cert?.subject || cert?.holder || cert?.document || cert?.federalTaxNumber || validUntil);
    out.certificateCnpj = certCnpj;
    out.certificateValidUntil = validUntil;
    if (!hasCertificate) {
      out.certificateCode = "missing";
      out.certificateMessage = "Nenhum certificado A1 foi localizado na Spedy neste ambiente.";
    } else if (validUntil && new Date(validUntil).getTime() < Date.now()) {
      out.certificateCode = "expired";
      out.certificateMessage = `O certificado enviado à Spedy venceu em ${validUntil}.`;
    } else if (certCnpj && expectedCnpj && certCnpj !== expectedCnpj) {
      out.certificateCode = "cnpj_mismatch";
      out.certificateMessage = `O certificado na Spedy pertence ao CNPJ ${certCnpj}, diferente desta empresa (${expectedCnpj}).`;
    } else {
      out.certificateOk = true;
      out.certificateCode = "valid";
      out.certificateMessage = "Certificado conferido na Spedy.";
    }
    return out;
  }

  out.certificateCode = "unavailable";
  out.certificateMessage = `A Spedy não permitiu conferir o certificado no ambiente atual (HTTP ${lastStatus || "indisponível"}).`;
  return out;
}


// O certificado vive dentro de UMA conta da Spedy (Homologação e Produção são
// contas separadas). Um certificado enviado em Homologação não vale em Produção.
function certificateEnvironmentMatches(row: any) {
  const env = row?.spedy_environment === "production" ? "production" : "sandbox";
  const certEnv = row?.certificate_environment;
  if (!certEnv) return true; // legado: sem registro de ambiente, não bloqueia
  return (certEnv === "production" ? "production" : "sandbox") === env;
}

function computeReady(row: any, companyApiKeyUsable?: boolean, accountKeyPresent?: boolean) {
  const certOk =
    row?.certificate_status === "valido" &&
    certificateEnvironmentMatches(row) &&
    (!row?.certificate_valid_until || new Date(row.certificate_valid_until) > new Date());
  const hasUsableCompanyKey = companyApiKeyUsable ?? !!row?.spedy_company_api_key_encrypted;
  return Boolean(
    (accountKeyPresent ?? !!row?.spedy_api_key_encrypted) &&
      hasUsableCompanyKey &&
      row?.spedy_company_id &&
      row?.spedy_connected &&
      certOk &&
      row?.spedy_environment,
  );
}

function buildStatusChecks(row: any, apiOk: boolean, companyApiKeyUsable?: boolean, accountKeyPresent?: boolean) {
  const envMatches = certificateEnvironmentMatches(row);
  const certUploaded = (!!row?.certificate_uploaded_at || row?.certificate_status === "valido") && envMatches;
  const certValid =
    row?.certificate_status === "valido" &&
    envMatches &&
    (!row?.certificate_valid_until || new Date(row.certificate_valid_until) > new Date());
  const hasUsableCompanyKey = companyApiKeyUsable ?? !!row?.spedy_company_api_key_encrypted;
  const checks = {
    // A chave da conta pode estar no cadastro do escritório, não só na empresa.
    api_key: accountKeyPresent ?? !!row?.spedy_api_key_encrypted,
    company_api_key: hasUsableCompanyKey,
    spedy_company: !!row?.spedy_company_id,
    company_id: !!row?.spedy_company_id,
    certificate_uploaded: certUploaded,
    certificate_valid: certValid,
    environment: !!row?.spedy_environment,
    api_connection: apiOk,
  };
  const ready = Object.values(checks).every(Boolean);
  let reason = "Empresa pronta para emitir";
  if (!checks.api_key) reason = "API Key pendente";
  else if (!checks.company_api_key) reason = "API Key própria da empresa pendente ou mascarada (necessária para emissão)";
  else if (!checks.api_connection) reason = "Falha na conexão com a Spedy";
  else if (!checks.spedy_company) reason = "Empresa não criada na Spedy";
  else if (!envMatches)
    reason = `Certificado foi enviado em ${row?.certificate_environment === "production" ? "Produção" : "Homologação"} — reenvie no ambiente atual`;
  else if (!checks.certificate_uploaded) reason = "Certificado não enviado";
  else if (!checks.certificate_valid) reason = "Certificado inválido ou vencido";
  else if (!checks.environment) reason = "Ambiente não configurado";
  return { checks, ready, reason };
}



serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });

  try {
    const authHeader = req.headers.get("Authorization") ?? "";
    const jwt = authHeader.replace(/^Bearer\s+/i, "");
    if (!jwt) return new Response(JSON.stringify({ error: "Not authenticated" }), { status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" } });

    const admin = createClient(
      Deno.env.get("SUPABASE_URL") ?? "",
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "",
    );
    const userClient = createClient(
      Deno.env.get("SUPABASE_URL") ?? "",
      Deno.env.get("SUPABASE_ANON_KEY") ?? "",
      { global: { headers: { Authorization: `Bearer ${jwt}` } } },
    );

    let { data: userData, error: userErr } = await admin.auth.getUser(jwt);
    let user = userData?.user;
    if (!user) {
      // Fallback: validate through the anon client (works with new signing keys / rotated JWKS)
      const fallback = await userClient.auth.getUser();
      user = fallback.data?.user ?? undefined;
      userErr = user ? null : (fallback.error ?? userErr);
    }
    if (!user) return new Response(JSON.stringify({ error: "Sessão expirada ou inválida. Recarregue a página (Ctrl+Shift+R) e faça login novamente.", details: userErr?.message }), { status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" } });


    const body = (await req.json()) as ReqBody;
    const { action, company_id } = body;
    if (!action || !company_id) {
      return new Response(JSON.stringify({ error: "action and company_id required" }), { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } });
    }

    // Authorization check
    const { data: canManage } = await admin.rpc("can_manage_company_fiscal", {
      _user_id: user.id,
      _company_id: company_id,
    });
    if (!canManage) {
      return new Response(JSON.stringify({ error: "Access denied" }), { status: 403, headers: { ...corsHeaders, "Content-Type": "application/json" } });
    }

    // Load company row
    const { data: company, error: companyErr } = await admin
      .from("companies")
      .select("*")
      .eq("id", company_id)
      .maybeSingle();
    if (companyErr || !company) throw new Error("Empresa não encontrada");

    // O acesso do usuário à empresa já foi conferido acima; a chave do escritório é lida pelo servidor.
    const authContext = await resolveSpedyAuth(userClient, company_id, { privilegedClient: admin });
    const env = authContext.environment;
    const baseUrl = authContext.baseUrl;
    let apiKey = authContext.masterApiKey;
    // Com mais de uma chave da conta guardada (cadastro antigo na empresa e chave do
    // escritório), usa a que a Spedy aceita, para uma chave antiga não esconder a atual.
    if (authContext.accountKeyCandidates.length > 1 && action !== "validate_company_data") {
      const probes = [
        company.spedy_company_id ? `/companies/${company.spedy_company_id}` : null,
        "/companies?page=1&pageSize=1",
      ].filter(Boolean) as string[];
      let accepted: string | null = null;
      for (const probe of probes) {
        for (const candidate of authContext.accountKeyCandidates) {
          const r = await spedyFetch(baseUrl, candidate, probe).catch(() => null);
          if (r?.ok) { accepted = candidate; break; }
        }
        if (accepted) break;
      }
      if (accepted) {
        apiKey = accepted;
        authContext.masterApiKey = accepted;
        authContext.apiKey = authContext.companyKey || accepted;
      }
    }
    let companyApiKey = authContext.companyKey;
    if (isMaskedApiKey(companyApiKey as string | null)) {
      await admin.from("companies").update({ spedy_company_api_key_encrypted: null }).eq("id", company_id);
      await logAction(
        admin,
        company_id,
        "company_api_key_check",
        "warning",
        user.id,
        {},
        { masked: true, sample: String(companyApiKey).slice(0, 6) + "…" },
        "API Key própria da empresa estava mascarada e foi removida",
      );
      companyApiKey = null;
    }

    // ---------- validate_company_data (offline, sem chamar Spedy) ----------
    if (action === "validate_company_data") {
      const { payload, missing } = await buildCompanyPayload(company);
      return new Response(
        JSON.stringify({
          ok: missing.length === 0,
          stage: "validation",
          missing,
          payload: maskPayload(payload),
          message: missing.length === 0
            ? "Todos os campos obrigatórios estão preenchidos"
            : `Campos ausentes ou inválidos: ${missing.join(", ")}`,
        }),
        { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } },
      );
    }

    // ---------- validate_connection ----------
    if (action === "validate_connection") {
      if (!apiKey && !companyApiKey) throw new Error("Nenhuma chave da Spedy foi configurada");

      const masterResult = apiKey
        ? await spedyFetch(baseUrl, apiKey as string, "/companies?page=1&pageSize=1")
        : null;
      const companyResult = companyApiKey
        ? await spedyFetch(baseUrl, companyApiKey as string, "/product-invoices?page=1&pageSize=1")
        : null;
      const masterOk = masterResult?.ok ?? false;
      const companyOk = companyResult?.ok ?? false;
      const ok = companyApiKey ? companyOk : masterOk;

      // Validação cruzada: se a chave foi recusada com 401/403, testa o outro ambiente
      // para orientar o usuário (chave de Homologação não funciona em Produção e vice-versa).
      const otherEnv = env === "production" ? "sandbox" : "production";
      const otherBaseUrl = env === "production"
        ? "https://sandbox-api.spedy.com.br/v1"
        : "https://api.spedy.com.br/v1";
      const otherEnvLabel = otherEnv === "production" ? "Produção" : "Homologação";
      const envLabel = env === "production" ? "Produção" : "Homologação";

      const masterOtherOk = apiKey && masterResult && !masterOk && [401, 403].includes(masterResult.status)
        ? (await spedyFetch(otherBaseUrl, apiKey as string, "/companies?page=1&pageSize=1")).ok
        : false;
      const companyOtherOk = companyApiKey && companyResult && !companyOk && [401, 403].includes(companyResult.status)
        ? (await spedyFetch(otherBaseUrl, companyApiKey as string, "/product-invoices?page=1&pageSize=1")).ok
        : false;

      const failures = [
        masterResult && !masterOk
          ? masterOtherOk
            ? `A chave da conta é de ${otherEnvLabel}, mas a empresa está em ${envLabel}. Salve-a no campo "Chave da conta — ${otherEnvLabel}" ou ajuste o ambiente.`
            : `Chave da conta recusada em ${envLabel} (HTTP ${masterResult.status}). Confira se a chave está completa ou gere uma nova no painel Spedy (Perfil → Credenciais da API).`
          : null,
        companyResult && !companyOk
          ? companyOtherOk
            ? `A chave desta empresa é de ${otherEnvLabel}, mas a empresa está em ${envLabel}. Ajuste o ambiente da empresa para ${otherEnvLabel} ou cole a chave de ${envLabel}.`
            : `Chave desta empresa recusada em ${envLabel} (HTTP ${companyResult.status}). Gere uma nova credencial no painel Spedy (empresa › Perfil › Minha empresa › Credenciais da API) e cole no campo "Chave desta empresa (emissão)".`
          : null,
      ].filter(Boolean);
      const responseBody = {
        ok,
        environment: env,
        status: companyResult?.status ?? masterResult?.status ?? 400,
        checks: {
          account_key: apiKey ? masterOk : null,
          company_key: companyApiKey ? companyOk : null,
          account_key_other_env: apiKey ? masterOtherOk : null,
          company_key_other_env: companyApiKey ? companyOtherOk : null,
        },
        message: ok
          ? "Chave de emissão validada no ambiente selecionado."
          : failures.join(" • ") || "A Spedy recusou a chave informada.",
        body: companyResult?.body ?? masterResult?.body ?? null,
      };
      await admin.from("companies").update({ spedy_connected: ok, spedy_api_url: baseUrl, spedy_last_sync_at: new Date().toISOString() }).eq("id", company_id);
      await logAction(admin, company_id, action, ok ? "success" : "error", user.id, { env }, responseBody, ok ? undefined : responseBody.message);
      return new Response(JSON.stringify(responseBody), { headers: { ...corsHeaders, "Content-Type": "application/json" }, status: 200 });
    }


    // ---------- create_company ----------
    if (action === "create_company") {
      if (!apiKey) {
        return new Response(JSON.stringify({ ok: false, stage: "api_key", error: "API Key da Spedy não configurada" }), { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } });
      }
      const { payload, missing } = await buildCompanyPayload(company);
      if (missing.length) {
        const err = { ok: false, stage: "validation", error: "Dados obrigatórios ausentes no cadastro da empresa", missing, payload: maskPayload(payload) };
        await logAction(admin, company_id, action, "error", user.id, payload, null, `Campos ausentes: ${missing.join(", ")}`);
        return new Response(JSON.stringify(err), { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } });
      }
      const endpoint = "/companies";
      const r = await spedyFetch(baseUrl, apiKey as string, endpoint, { method: "POST", body: JSON.stringify(payload) });
      const spedyId = r.body?.id || r.body?.data?.id || r.body?.companyId || null;
      const spedyCompanyKey = r.body?.apiCredentials?.apiKey || r.body?.data?.apiCredentials?.apiKey || null;
      if (r.ok && spedyId) {
        await admin.from("companies").update({
          spedy_company_id: String(spedyId),
          spedy_connected: true,
          spedy_api_url: baseUrl,
          spedy_last_sync_at: new Date().toISOString(),
        }).eq("id", company_id);
        // Persist per-company API Key returned by Spedy (used for invoice emission)
        if (spedyCompanyKey && !isMaskedApiKey(spedyCompanyKey)) {
          const { error: setKeyErr } = await admin.rpc("set_company_spedy_company_api_key", {
            p_company_id: company_id,
            p_api_key: spedyCompanyKey,
          });
          if (setKeyErr) {
            await logAction(admin, company_id, action, "warning", user.id, { note: "company created but per-company api key not saved" }, { error: setKeyErr.message });
          } else {
            companyApiKey = spedyCompanyKey;
          }
        } else if (spedyCompanyKey) {
          await logAction(admin, company_id, action, "warning", user.id, { note: "company created but returned key is masked" }, { masked: true, sample: String(spedyCompanyKey).slice(0, 6) + "…" }, "API Key própria da empresa retornou mascarada");
        }
        await logAction(admin, company_id, action, "success", user.id, payload, r.body);
        return new Response(JSON.stringify({ ok: true, status: r.status, body: r.body, spedy_company_id: spedyId, spedy_company_api_key_saved: !!spedyCompanyKey && !isMaskedApiKey(spedyCompanyKey) }), { headers: { ...corsHeaders, "Content-Type": "application/json" } });
      }

      // CNPJ já cadastrado na Spedy: reaproveita o cadastro existente em vez de falhar
      const dupMsg = JSON.stringify(r.body ?? "");
      if (/j[áa] possui uma conta vinculada|j[áa] cadastrad/i.test(dupMsg)) {
        const existing = await findSpedyCompanyByCnpj(baseUrl, apiKey as string, payload.federalTaxNumber);
        if (existing?.id) {
          await admin.from("companies").update({
            spedy_company_id: String(existing.id),
            spedy_connected: true,
            spedy_api_url: baseUrl,
            spedy_last_sync_at: new Date().toISOString(),
          }).eq("id", company_id);
          await logAction(admin, company_id, action, "success", user.id, payload, { reused: true, id: existing.id });
          return new Response(JSON.stringify({ ok: true, reused: true, status: 200, body: existing, spedy_company_id: existing.id, message: "Empresa já cadastrada na Spedy — cadastro existente vinculado." }), { headers: { ...corsHeaders, "Content-Type": "application/json" } });
        }
      }

      const errBody = buildErrorResponse({ stage: "create_company", endpoint, method: "POST", status: r.status, payload: maskPayload(payload), spedyBody: r.body });

      await logAction(admin, company_id, action, "error", user.id, payload, r.body, `HTTP ${r.status}: ${errBody.message}`);
      return new Response(JSON.stringify(errBody), { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } });
    }

    // ---------- delete_company ----------
    if (action === "delete_company") {
      if (!apiKey) {
        return new Response(JSON.stringify({ ok: false, stage: "api_key", error: "API Key da Spedy não configurada" }), { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } });
      }
      const spedyId = company.spedy_company_id;
      if (!spedyId) {
        return new Response(JSON.stringify({ ok: false, stage: "validation", error: "Empresa não possui cadastro na Spedy" }), { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } });
      }

      // Spedy expõe a exclusão do cadastro em /customers/{id} (o /companies/{id} também aceita DELETE em algumas contas)
      const endpoints = [`/customers/${spedyId}`, `/companies/${spedyId}`];
      let last: { ok: boolean; status: number; body: any; endpoint: string } | null = null;
      for (const endpoint of endpoints) {
        const r = await spedyFetch(baseUrl, apiKey as string, endpoint, { method: "DELETE" });
        last = { ...r, endpoint };
        if (r.ok || r.status === 404) break;
      }

      if (last && (last.ok || last.status === 404)) {
        await admin.from("companies").update({
          spedy_company_id: null,
          spedy_company_api_key_encrypted: null,
          spedy_connected: false,
          fiscal_ready_to_issue: false,
          spedy_last_sync_at: new Date().toISOString(),
        }).eq("id", company_id);
        await logAction(admin, company_id, action, "success", user.id, { spedy_company_id: spedyId, endpoint: last.endpoint }, last.body);
        return new Response(JSON.stringify({ ok: true, status: last.status, body: last.body }), { headers: { ...corsHeaders, "Content-Type": "application/json" } });
      }

      const errBody = buildErrorResponse({ stage: "delete_company", endpoint: last?.endpoint ?? endpoints[0], method: "DELETE", status: last?.status ?? 500, payload: { spedy_company_id: spedyId }, spedyBody: last?.body });
      await logAction(admin, company_id, action, "error", user.id, { spedy_company_id: spedyId }, last?.body, `HTTP ${last?.status}: ${errBody.message}`);
      return new Response(JSON.stringify(errBody), { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } });
    }

    // ---------- upload_certificate ----------
    if (action === "upload_certificate") {
      if (!apiKey) {
        return new Response(JSON.stringify({ ok: false, stage: "api_key", error: "API Key da Spedy não configurada" }), { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } });
      }
      if (!body.certificate_base64 || !body.certificate_password || !body.certificate_filename) {
        return new Response(JSON.stringify({ ok: false, stage: "validation", error: "certificate_base64, certificate_filename e certificate_password são obrigatórios" }), { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } });
      }

      // 1) Ensure company exists on Spedy
      let spedyId = company.spedy_company_id;
      if (!spedyId) {
        const { payload: autoPayload, missing } = await buildCompanyPayload(company);
        if (missing.length) {
          const err = { ok: false, stage: "validation", error: "Dados obrigatórios ausentes no cadastro da empresa antes de criar na Spedy", missing };
          await logAction(admin, company_id, "create_company", "error", user.id, autoPayload, null, `Campos ausentes: ${missing.join(", ")}`);
          return new Response(JSON.stringify(err), { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } });
        }
        const endpoint = "/companies";
        const createRes = await spedyFetch(baseUrl, apiKey as string, endpoint, { method: "POST", body: JSON.stringify(autoPayload) });
        spedyId = createRes.body?.id || createRes.body?.data?.id || createRes.body?.companyId || null;
        if (!spedyId) {
          const existing = await findSpedyCompanyByCnpj(baseUrl, apiKey as string, autoPayload.federalTaxNumber);
          if (existing?.id) spedyId = String(existing.id);
        }
        if (!spedyId) {
          const errBody = buildErrorResponse({ stage: "create_company", endpoint, method: "POST", status: createRes.status, payload: maskPayload(autoPayload), spedyBody: createRes.body });
          await logAction(admin, company_id, "create_company", "error", user.id, autoPayload, createRes.body, `HTTP ${createRes.status}: ${errBody.message}`);
          return new Response(JSON.stringify(errBody), { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } });
        }

        await admin.from("companies").update({ spedy_company_id: String(spedyId), spedy_connected: true, spedy_api_url: baseUrl }).eq("id", company_id);
        const createdCompanyKey = createRes.body?.apiCredentials?.apiKey || createRes.body?.data?.apiCredentials?.apiKey || null;
        if (createdCompanyKey && !isMaskedApiKey(createdCompanyKey)) {
          const { error: setKeyErr } = await admin.rpc("set_company_spedy_company_api_key", {
            p_company_id: company_id,
            p_api_key: createdCompanyKey,
          });
          if (setKeyErr) {
            await logAction(admin, company_id, "create_company", "warning", user.id, { note: "company auto-created during certificate upload but per-company api key not saved" }, { error: setKeyErr.message });
          } else {
            companyApiKey = createdCompanyKey;
          }
        } else if (createdCompanyKey) {
          await logAction(admin, company_id, "create_company", "warning", user.id, { note: "company auto-created during certificate upload but returned key is masked" }, { masked: true, sample: String(createdCompanyKey).slice(0, 6) + "…" }, "API Key própria da empresa retornou mascarada");
        }
      }

      // 2) Store PFX in private bucket
      const bin = Uint8Array.from(atob(body.certificate_base64), (c) => c.charCodeAt(0));
      const path = `${company_id}/${Date.now()}-${body.certificate_filename}`;
      const up = await admin.storage.from("company-certificates").upload(path, bin, { contentType: "application/x-pkcs12", upsert: true });
      if (up.error) throw new Error(`Storage: ${up.error.message}`);

      // 3) Save encrypted password
      const { error: pwdErr } = await userClient.rpc("set_company_certificate_password", { p_company_id: company_id, p_password: body.certificate_password });
      if (pwdErr) throw new Error(pwdErr.message);

      // 4) Upload to Spedy — use the exact production OpenAPI contract.
      //    This endpoint is managed by the account key and accepts only the lowercase
      //    multipart fields `certificateFile` and `password`.
      const certEndpoint = `/companies/${spedyId}/certificates`;
      if (bin.length < 32 || bin[0] !== 0x30) {
        const message = "O arquivo selecionado não parece ser um certificado A1 válido no formato .PFX/.P12.";
        await logAction(admin, company_id, action, "error", user.id, { filename: body.certificate_filename, environment: env }, null, message);
        return new Response(JSON.stringify({ ok: false, error: message, message, status: 400 }), { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } });
      }

      let certText = "";
      let certJson: any = null;
      const attempts: any[] = [];
      let rateLimited = false;
      let retryAfterSeconds = 0;
      const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

      const safeName = String(body.certificate_filename)
        .normalize("NFD").replace(/[\u0300-\u036f]/g, "")
        .replace(/[^A-Za-z0-9._-]/g, "_")
        .replace(/\.(p12|PFX|P12)$/, ".pfx");
      const finalName = /\.pfx$/i.test(safeName) ? safeName : `${safeName}.pfx`;

      const doPost = async (key: string) => {
        const form = new FormData();
        const blob = new Blob([bin], { type: "application/x-pkcs12" });
        form.append("certificateFile", blob, finalName);
        form.append("password", body.certificate_password);
        return await fetch(`${baseUrl}${certEndpoint}`, {
          method: "POST",
          headers: { "X-Api-Key": key, Accept: "application/json" },
          body: form,
        });
      };

      // Prefer the per-company key; the account (office) key is the documented owner
      // of this endpoint, so fall back to it when Spedy answers 401/403/5xx.
      const keyPlan: Array<{ label: string; key: string }> = [];
      if (companyApiKey) keyPlan.push({ label: "chave da empresa", key: companyApiKey as string });
      if (apiKey && apiKey !== companyApiKey) keyPlan.push({ label: "chave da conta", key: apiKey as string });

      let certRes: Response | null = null;
      let usedLabel = keyPlan[0]?.label ?? "chave da conta";

      for (const plan of keyPlan) {
        usedLabel = plan.label;
        let res = await doPost(plan.key);
        if (res.status === 429) {
          const ra = Number(res.headers.get("retry-after") || "0");
          const waitSec = Math.min(Math.max(Number.isFinite(ra) && ra > 0 ? ra : 5, 3), 20);
          attempts.push({ key: plan.label, field: "certificateFile", status: 429, message: `aguardando ${waitSec}s (rate limit)` });
          await sleep(waitSec * 1000);
          res = await doPost(plan.key);
        }

        certText = await res.text();
        try { certJson = certText ? JSON.parse(certText) : null; } catch { certJson = { raw: certText }; }
        attempts.push({ key: plan.label, field: "certificateFile", status: res.status, message: certJson?.errors?.[0]?.message || certJson?.message || null });
        certRes = res;

        if (res.ok) break;
        if (res.status === 429) {
          rateLimited = true;
          const ra = Number(res.headers.get("retry-after") || "0");
          retryAfterSeconds = Number.isFinite(ra) && ra > 0 ? ra : 60;
          break;
        }
        // Only try the next key on auth/server errors
        if (![401, 403, 500, 502, 503].includes(res.status)) break;
        await sleep(1500);
      }

      if (!certRes) {
        const message = "Não há chave da Spedy configurada para enviar o certificado.";
        return new Response(JSON.stringify({ ok: false, error: message, message, status: 400 }), { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } });
      }


      // A Spedy responde 400 "Esse certificado já está cadastrado." quando o mesmo
      // arquivo já foi enviado antes: isso é sucesso, seguimos para a validação.
      const spedyRawMsg = String(certJson?.errors?.[0]?.message || certJson?.message || certText || "");
      const alreadyRegistered = certRes.status === 400 && /j[áa]\s+est[áa]\s+cadastrado/i.test(spedyRawMsg);

      if (!certRes.ok && !alreadyRegistered) {
        const spedyMsg = certJson?.errors?.[0]?.message || certJson?.message || certJson?.title || certText?.slice(0, 300) || "sem detalhes";
        const status = certRes?.status ?? 0;
        const friendly = rateLimited
          ? `A Spedy bloqueou temporariamente por excesso de requisições (HTTP 429). Aguarde ${retryAfterSeconds} segundos e envie o certificado novamente.`
          : status >= 500
          ? `A Spedy não conseguiu abrir o certificado (HTTP ${status}). O formato de envio está correto; confira a senha e se o arquivo é um A1 .PFX/.P12 válido para esta empresa no ambiente ${env === "production" ? "Produção" : "Homologação"}. Detalhe da Spedy: ${spedyMsg}`
          : `HTTP ${status}: ${spedyMsg}`;

        await admin.from("companies").update({
          certificate_status: "erro",
          certificate_message: friendly,
          certificate_last_validation_at: new Date().toISOString(),
          certificate_storage_path: path,
        }).eq("id", company_id);
        await logAction(admin, company_id, action, "error", user.id, { filename: body.certificate_filename, environment: env, attempts }, certJson, friendly);
        return new Response(JSON.stringify({ ok: false, error: friendly, message: friendly, status, rateLimited, retryAfterSeconds: rateLimited ? retryAfterSeconds : undefined, attempts, payload: certJson }), { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } });
      }


      let validUntil = alreadyRegistered ? null : (certJson?.validUntil || certJson?.expiresAt || certJson?.expirationAt || certJson?.expiration || certJson?.expiresOn || null);
      let holder = alreadyRegistered ? null : (certJson?.holderName || certJson?.subject || certJson?.holder || null);
      let document = alreadyRegistered ? null : (certJson?.document || certJson?.federalTaxNumber || null);

      // Enrich by GETting the certificate details when POST didn't return them
      if (!validUntil || !document || !holder) {
        for (const p of [`/companies/${spedyId}/certificate`, `/companies/${spedyId}/certificates`, `/companies/${spedyId}`]) {
          const g = await spedyFetch(baseUrl, apiKey as string, p);
          if (!g.ok) continue;
          const raw: any = g.body;
          const c: any = raw?.certificate || (Array.isArray(raw) ? raw[0] : null) || raw?.data?.certificate || (Array.isArray(raw?.data) ? raw.data[0] : null) || raw?.data || raw;
          validUntil = validUntil || c?.validUntil || c?.expiresAt || c?.expirationAt || c?.expiration || c?.expiresOn || null;
          holder = holder || c?.holderName || c?.subject || c?.holder || null;
          document = document || c?.document || c?.federalTaxNumber || null;
          if (validUntil || document || holder) break;
        }
      }

      await admin.from("companies").update({
        certificate_status: "valido",
        certificate_type: "A1",
        certificate_environment: env,
        certificate_valid_until: validUntil,
        certificate_holder_name: holder,
        certificate_document: document,
        certificate_uploaded_at: new Date().toISOString(),
        certificate_last_validation_at: new Date().toISOString(),
        certificate_message: `Certificado enviado com sucesso (${env === "production" ? "Produção" : "Homologação"})`,
        certificate_storage_path: path,
      }).eq("id", company_id);


      await logAction(admin, company_id, action, "success", user.id, { filename: body.certificate_filename, path }, certJson);

      const { data: refreshed } = await admin.from("companies").select("*").eq("id", company_id).maybeSingle();
      await admin.from("companies").update({ fiscal_ready_to_issue: computeReady(refreshed, !!companyApiKey, !!apiKey) }).eq("id", company_id);

      return new Response(JSON.stringify({ ok: true, status: certRes.status, body: certJson }), { headers: { ...corsHeaders, "Content-Type": "application/json" } });
    }


    // ---------- validate_certificate ----------
    if (action === "validate_certificate") {
      if (!apiKey || !company.spedy_company_id) throw new Error("Empresa não sincronizada com a Spedy");
      const endpoints = [
        `/companies/${company.spedy_company_id}/certificate`,
        `/companies/${company.spedy_company_id}/certificates`,
        `/companies/${company.spedy_company_id}`,
      ];
      let r: Awaited<ReturnType<typeof spedyFetch>> | null = null;
      for (const path of endpoints) {
        r = await spedyFetch(baseUrl, apiKey as string, path);
        if (r.ok) break;
      }
      if (!r) throw new Error("Falha ao consultar Spedy");

      const raw: any = r.body;
      const cert: any =
        raw?.certificate ||
        (Array.isArray(raw) ? raw[0] : null) ||
        raw?.data?.certificate ||
        (Array.isArray(raw?.data) ? raw.data[0] : null) ||
        raw?.data ||
        raw;
      const validUntil = cert?.validUntil || cert?.expiresAt || cert?.expirationAt || cert?.expiration || cert?.expiresOn || null;
      const expired = validUntil ? new Date(validUntil) < new Date() : false;
      const hasCert = !!(cert?.holderName || cert?.subject || cert?.document || validUntil);
      const status = !r.ok ? "erro" : !hasCert ? "nao_enviado" : expired ? "vencido" : "valido";
      const message = !r.ok
        ? `Erro HTTP ${r.status}: ${raw?.errors?.[0]?.message || raw?.message || "consulta falhou"}`
        : !hasCert ? "Nenhum certificado localizado na Spedy"
        : expired ? "Certificado vencido" : "Certificado válido";

      await admin.from("companies").update({
        certificate_status: status,
        certificate_environment: hasCert ? env : company.certificate_environment,
        certificate_valid_until: validUntil,
        certificate_holder_name: cert?.holderName || cert?.subject || company.certificate_holder_name,
        certificate_document: cert?.document || company.certificate_document,
        certificate_last_validation_at: new Date().toISOString(),
        certificate_message: hasCert
          ? message
          : `${message} (ambiente ${env === "production" ? "Produção" : "Homologação"})`,
      }).eq("id", company_id);
      await logAction(admin, company_id, action, r.ok && hasCert ? "success" : "warning", user.id, { environment: env }, raw, r.ok ? undefined : message);

      const { data: refreshed } = await admin.from("companies").select("*").eq("id", company_id).maybeSingle();
      await admin.from("companies").update({ fiscal_ready_to_issue: computeReady(refreshed, !!companyApiKey, !!apiKey) }).eq("id", company_id);

      return new Response(JSON.stringify({ ok: true, cert_status: status, environment: env, found: hasCert, message, body: raw }), { headers: { ...corsHeaders, "Content-Type": "application/json" } });

    }

    // ---------- sync_nfce_settings ----------
    if (action === "sync_nfce_settings") {
      if (!apiKey) throw new Error("API Key da Spedy não configurada");
      const { payload, safePayload, missing } = buildNfceSettingsPayload(company);
      if (missing.length) {
        await logAction(admin, company_id, action, "error", user.id, safePayload, null, `Campos ausentes: ${missing.join(", ")}`);
        return new Response(JSON.stringify({ ok: false, error: "Configuração NFC-e incompleta", missing }), { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } });
      }

      const endpoint = `/companies/${company.spedy_company_id}/settings`;
      const r = await spedyFetch(baseUrl, apiKey as string, endpoint, { method: "PUT", body: JSON.stringify(payload) });
      await logAction(admin, company_id, action, r.ok ? "success" : "error", user.id, safePayload, r.body, r.ok ? undefined : `HTTP ${r.status}: ${r.body?.message || r.body?.errors?.[0]?.message || "falha ao sincronizar NFC-e"}`);
      if (!r.ok) {
        const errBody = buildErrorResponse({ stage: "sync_nfce_settings", endpoint, method: "PUT", status: r.status, payload: safePayload, spedyBody: r.body });
        return new Response(JSON.stringify(errBody), { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } });
      }
      return new Response(JSON.stringify({ ok: true, message: "Token NFC-e sincronizado na Spedy", body: r.body }), { headers: { ...corsHeaders, "Content-Type": "application/json" } });
    }

    // ---------- fetch_company_key ----------
    // Tenta obter a "Chave desta empresa (emissão)" diretamente da API da Spedy.
    // A Spedy só expõe a chave aberta no ato da criação da empresa; depois disso
    // retorna mascarada. Quando isso acontece, orientamos o usuário a gerar uma
    // nova credencial no painel.
    if (action === "fetch_company_key") {
      const envLabel = env === "production" ? "Produção" : "Homologação";

      if (companyApiKey && company.spedy_company_id) {
        const r = await spedyFetch(baseUrl, companyApiKey as string, `/companies/${company.spedy_company_id}`);
        if (r.ok) {
          const cnpj = extractCnpj(r.body?.federalTaxNumber, r.body?.cnpj, r.body?.data?.federalTaxNumber, r.body?.data?.cnpj);
          const expected = onlyDigits(company.cnpj);
          if (!cnpj || !expected || cnpj === expected) {
            await logAction(admin, company_id, action, "success", user.id, {}, { reused: true, cnpj });
            return new Response(JSON.stringify({
              ok: true,
              source: "existing",
              message: "A chave desta empresa já está salva e foi aceita pela Spedy. Nada a fazer.",
            }), { headers: { ...corsHeaders, "Content-Type": "application/json" } });
          }
        }
      }

      if (!apiKey) {
        return new Response(JSON.stringify({
          ok: false,
          error: `Para buscar a chave automaticamente é preciso configurar a "Chave da conta (escritório)" do ambiente ${envLabel}.`,
        }), { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } });
      }
      if (!company.spedy_company_id) {
        return new Response(JSON.stringify({
          ok: false,
          error: 'A empresa ainda não foi criada/vinculada na Spedy. Use "Criar/Sincronizar empresa" primeiro — ao criar, a chave desta empresa já é salva automaticamente.',
        }), { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } });
      }

      const r = await spedyFetch(baseUrl, apiKey as string, `/companies/${company.spedy_company_id}`);
      if (!r.ok) {
        const msg = `A Spedy recusou a consulta com a chave da conta em ${envLabel} (HTTP ${r.status}). Confira se a chave da conta é do ambiente ${envLabel}.`;
        await logAction(admin, company_id, action, "error", user.id, {}, r.body, msg);
        return new Response(JSON.stringify({ ok: false, error: msg }), { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } });
      }

      const spedyCnpj = extractCnpj(r.body?.federalTaxNumber, r.body?.cnpj, r.body?.data?.federalTaxNumber, r.body?.data?.cnpj);
      const expectedCnpj = onlyDigits(company.cnpj);
      if (spedyCnpj && expectedCnpj && spedyCnpj !== expectedCnpj) {
        const msg = `O vínculo salvo aponta para outro CNPJ na Spedy (${spedyCnpj}), diferente desta empresa (${expectedCnpj}). Revise o vínculo da empresa na Spedy.`;
        await logAction(admin, company_id, action, "error", user.id, {}, { spedyCnpj, expectedCnpj }, msg);
        return new Response(JSON.stringify({ ok: false, error: msg }), { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } });
      }

      const freshKey = cleanText(r.body?.apiCredentials?.apiKey ?? r.body?.data?.apiCredentials?.apiKey);
      if (freshKey && !isMaskedApiKey(freshKey)) {
        const { error: setKeyErr } = await admin.rpc("set_company_spedy_company_api_key", {
          p_company_id: company_id,
          p_api_key: freshKey,
        });
        if (setKeyErr) {
          await logAction(admin, company_id, action, "error", user.id, {}, { error: setKeyErr.message }, "Falha ao salvar chave buscada");
          return new Response(JSON.stringify({ ok: false, error: `Chave localizada na Spedy, mas não foi possível salvar: ${setKeyErr.message}` }), { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } });
        }
        await admin.from("companies").update({ spedy_last_sync_at: new Date().toISOString() }).eq("id", company_id);
        await logAction(admin, company_id, action, "success", user.id, {}, { saved: true, cnpj: spedyCnpj });
        return new Response(JSON.stringify({
          ok: true,
          source: "spedy",
          message: "Chave desta empresa localizada na Spedy e salva automaticamente.",
        }), { headers: { ...corsHeaders, "Content-Type": "application/json" } });
      }

      const maskedMsg = freshKey
        ? "A Spedy retornou a chave mascarada (com asteriscos): ela só mostra a chave completa uma vez, na criação da empresa."
        : "A Spedy não devolveu a chave desta empresa na consulta.";
      const guidance = `${maskedMsg} Para obter uma chave válida: no painel da Spedy (${envLabel}), abra a empresa ${expectedCnpj || "deste CNPJ"} › Perfil › Minha empresa › Credenciais da API, gere uma nova credencial e cole no campo "Chave desta empresa (emissão)".`;
      await logAction(admin, company_id, action, "warning", user.id, {}, { masked: !!freshKey }, guidance);
      return new Response(JSON.stringify({ ok: false, error: guidance, masked: !!freshKey }), { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } });
    }

    // ---------- test_config / sync_company ----------
    if (action === "test_config" || action === "sync_company") {
      let apiOk = false;
      let apiErr: string | null = null;
      if (apiKey) {
        const r = await spedyFetch(baseUrl, apiKey as string, "/companies?page=1&pageSize=1");
        apiOk = r.ok;
        if (!apiOk) apiErr = `HTTP ${r.status}: ${(r.body as any)?.message || "conexão falhou"}`;
      } else {
        apiErr = "Chave da conta (escritório) não configurada";
      }

      await admin.from("companies").update({
        spedy_connected: apiOk,
        spedy_api_url: baseUrl,
        spedy_last_sync_at: new Date().toISOString(),
      }).eq("id", company_id);

      const { data: refreshed } = await admin.from("companies").select("*").eq("id", company_id).maybeSingle();
      const expectedCnpj = onlyDigits(refreshed?.cnpj);

      const identity = companyApiKey
        ? await validateSpedyCompanyKeyIdentity(authContext, companyApiKey as string, expectedCnpj)
        : {
          ok: false,
          reason: "unverifiable" as const,
          actualCnpj: null,
          message: "A chave desta empresa (emissão) não está salva.",
        };
      const certificate = await validateSpedyCertificate(authContext, expectedCnpj);
      const live = {
        companyKeyOk: identity.ok,
        companyKeyCnpj: identity.actualCnpj,
        companyKeyMessage: identity.message,
        certificateOk: certificate.ok,
        certificateCode: certificate.reason,
        certificateCnpj: certificate.certificateCnpj,
        certificateValidUntil: certificate.validUntil,
        certificateMessage: certificate.message,
      };

      // A identidade da chave é apenas diagnóstica (inferida do histórico fiscal).
      // Ela não trava mais a prontidão: quem recusa a emissão é a Spedy/município.
      const companyKeyPresent = !!companyApiKey;
      const base = buildStatusChecks(refreshed, apiOk, companyKeyPresent, !!apiKey);
      const envLabel = (refreshed?.spedy_environment === "production" ? "Produção" : "Homologação");
      const certEnvLabel = refreshed?.certificate_environment === "production" ? "Produção" : "Homologação";
      const envMismatch = !certificateEnvironmentMatches(refreshed);

      const checks = {
        ...base.checks,
        company_api_key: companyKeyPresent,
        certificate_valid: base.checks.certificate_valid,
        certificate_uploaded: base.checks.certificate_uploaded,
      };

      const ready = Object.values(checks).every(Boolean);

      const details = [
        {
          key: "api_key",
          label: "Chave da conta (escritório)",
          ok: checks.api_key && apiOk,
          help: !checks.api_key
            ? `Chave principal da conta Spedy, usada para criar e consultar empresas. Gere no painel da Spedy › Configurações › API no ambiente ${envLabel} e cole em "Chave da conta (escritório)".`
            : !apiOk
            ? `A Spedy recusou a chave da conta em ${envLabel}. ${apiErr ?? ""} Confirme que a chave é do ambiente ${envLabel}.`
            : "Conferida com a Spedy.",
        },
        {
          key: "spedy_company",
          label: "Empresa criada/vinculada na Spedy",
          ok: checks.spedy_company,
          help: checks.spedy_company
            ? "Empresa localizada na Spedy."
            : 'Use "Criar/Sincronizar empresa" para vincular este CNPJ à Spedy.',
        },
        {
          key: "company_api_key",
          label: "Chave desta empresa (emissão)",
          ok: companyKeyPresent,
          warning: companyKeyPresent && !live.companyKeyOk,
          help: !companyKeyPresent
            ? `A chave desta empresa (emissão) não está salva. Ela é gerada pela Spedy para o CNPJ ${expectedCnpj || "da empresa"} e aparece uma única vez ao criar a empresa. Cole a chave completa (sem asteriscos).`
            : live.companyKeyOk
            ? `Chave conferida pelo histórico fiscal: autentica o CNPJ ${live.companyKeyCnpj}.`
            : `Chave salva, porém não confirmada pelo histórico fiscal. ${live.companyKeyMessage} A emissão não fica bloqueada por isso; se a Spedy recusar, troque pela chave própria deste CNPJ.`,
        },
        {
          key: "certificate",
          label: "Certificado digital A1 na Spedy",
          ok: true,
          warning: !live.certificateOk,
          help: live.certificateOk
            ? `Certificado válido${live.certificateValidUntil ? ` até ${live.certificateValidUntil}` : ""}.`
            : `${live.certificateMessage} Se a emissão for recusada, envie o A1 (.pfx/.p12) desta empresa no cartão "Certificado Digital" no ambiente ${envLabel}.`,
        },

        {
          key: "environment",
          label: "Ambiente",
          ok: checks.environment,
          warning: checks.environment && envMismatch,
          help: !checks.environment
            ? "Selecione o ambiente (Homologação ou Produção) e salve."
            : envMismatch
            ? `O certificado foi enviado em ${certEnvLabel}, mas a empresa está em ${envLabel}. Se a emissão falhar, reenvie o certificado no ambiente ${envLabel}.`
            : `Ambiente ativo: ${envLabel}.`,
        },

      ];

      const CHECK_LABELS: Record<string, string> = {
        api_key: "Chave da conta (escritório)",
        spedy_company: "Empresa criada/vinculada na Spedy",
        company_api_key: "Chave desta empresa (emissão)",
        certificate_uploaded: "Certificado digital A1 enviado",
        certificate_valid: "Certificado digital A1 válido",
        environment: "Ambiente",
      };
      const firstFail = details.find((d) => !d.ok);
      const failingKeys = Object.entries(checks).filter(([, v]) => !v).map(([k]) => CHECK_LABELS[k] ?? k);
      const reason = ready
        ? "Empresa pronta para emitir"
        : firstFail
        ? `${firstFail.label}: ${firstFail.help}`
        : failingKeys.length
        ? `Pendências na configuração: ${failingKeys.join(", ")}.`
        : "Configuração incompleta: revise os itens do teste de configuração.";


      await admin.from("companies").update({ fiscal_ready_to_issue: ready }).eq("id", company_id);

      const detailed = {
        "Chave da conta configurada": checks.api_key,
        "Conexão com Spedy": apiOk,
        "Empresa criada na Spedy": checks.spedy_company,
        "Chave desta empresa (emissão) válida": live.companyKeyOk,
        "CNPJ da chave da empresa": live.companyKeyCnpj,
        "CNPJ esperado": expectedCnpj,
        "Certificado conferido na Spedy": live.certificateOk,
        "Situação do certificado": live.certificateCode,
        "Ambiente configurado": checks.environment,
        "Empresa pronta para emitir": ready,
        "Motivo": reason,
        ...(apiErr ? { "Erro API": apiErr } : {}),
      };

      await logAction(
        admin,
        company_id,
        action,
        ready ? "success" : "warning",
        user.id,
        {},
        detailed,
        ready ? undefined : reason,
      );
      return new Response(
        JSON.stringify({ ok: true, ready, reason, checks, details, detailed }),
        { headers: { ...corsHeaders, "Content-Type": "application/json" } },
      );
    }



    return new Response(JSON.stringify({ error: "Ação inválida" }), { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } });
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return new Response(JSON.stringify({ error: message }), { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } });
  }
});
