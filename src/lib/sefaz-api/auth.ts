import { supabase } from "@/integrations/supabase/client";

/**
 * Configuração central da API Central SEFAZ (FastAPI).
 * A URL vem de VITE_SEFAZ_API_URL; o token Bearer fica nas configurações do
 * escritório (office_settings, protegido por RLS) e nunca é gravado no código.
 */
export const SEFAZ_TOKEN_KEY = "sefaz_api_token";
export const SEFAZ_URL_KEY = "sefaz_api_url";

/** URL oficial da API Central SEFAZ (usada quando VITE_SEFAZ_API_URL não está definida). */
export const SEFAZ_API_DEFAULT_URL = "https://robo.gestorroutiner.com";

const envUrl = ((import.meta.env.VITE_SEFAZ_API_URL as string | undefined) ?? "").trim();
const envToken = ((import.meta.env.VITE_SEFAZ_API_TOKEN as string | undefined) ?? "").trim();

/** Normaliza a URL digitada: remove espaços e barras finais; aceita "robo.dominio.com" sem esquema. */
export function normalizeSefazUrl(raw?: string | null): string {
  let v = (raw ?? "").trim();
  if (!v) return "";
  if (!/^https?:\/\//i.test(v)) v = `https://${v}`;
  return v.replace(/\/+$/, "");
}

let tenantId: string | null = null;
let storedUrl: string | null = null;
let storedToken: string | null = null;

export function configureSefazApi(cfg: { tenantId?: string | null; url?: string | null; token?: string | null }) {
  if ("tenantId" in cfg) tenantId = cfg.tenantId?.trim() || null;
  if ("url" in cfg) storedUrl = normalizeSefazUrl(cfg.url) || null;
  if ("token" in cfg) storedToken = cfg.token?.trim() || null;
}

/** URL base efetiva: variável de ambiente > URL salva nas configurações > URL oficial da API. */
export const sefazApiBaseUrl = () => normalizeSefazUrl(envUrl || storedUrl || SEFAZ_API_DEFAULT_URL);
export const sefazApiUrlFromEnv = () => !!envUrl;
export const sefazApiEnvUrl = () => envUrl;
export const sefazApiTenantId = () => tenantId;
/** URL salva nas configurações (sem a variável de ambiente nem o padrão). */
export const sefazApiStoredUrl = () => storedUrl;

/** Token Bearer: salvo no escritório > variável de ambiente. Nunca é exposto em logs ou mensagens. */
export async function getSefazToken(): Promise<string | null> {
  if (storedToken) return storedToken;
  if (envToken) return envToken;
  if (!tenantId) return null;
  const { data, error } = await supabase
    .from("office_settings")
    .select("value")
    .eq("tenant_id", tenantId)
    .eq("key", SEFAZ_TOKEN_KEY)
    .maybeSingle();
  if (error) return null;
  const value = ((data as { value?: string | null } | null)?.value ?? "").trim();
  storedToken = value || null;
  return storedToken;
}

export async function loadSefazApiSettings(id: string): Promise<{ url: string | null; token: string | null }> {
  const { data, error } = await supabase
    .from("office_settings")
    .select("key, value")
    .eq("tenant_id", id)
    .in("key", [SEFAZ_URL_KEY, SEFAZ_TOKEN_KEY]);
  if (error) throw new Error(error.message);
  const rows = (data ?? []) as { key: string; value: string | null }[];
  const url = rows.find((r) => r.key === SEFAZ_URL_KEY)?.value?.trim() || null;
  const token = rows.find((r) => r.key === SEFAZ_TOKEN_KEY)?.value?.trim() || null;
  configureSefazApi({ tenantId: id, url, token });
  return { url, token };
}

export async function saveSefazApiSetting(id: string, key: typeof SEFAZ_URL_KEY | typeof SEFAZ_TOKEN_KEY, value: string): Promise<void> {
  const clean = value.trim();
  const { data: existing, error: selErr } = await supabase
    .from("office_settings")
    .select("id")
    .eq("tenant_id", id)
    .eq("key", key)
    .maybeSingle();
  if (selErr) throw new Error(selErr.message);
  if (existing) {
    const { error } = await supabase.from("office_settings").update({ value: clean }).eq("id", (existing as { id: string }).id);
    if (error) throw new Error(error.message);
  } else {
    const { error } = await supabase.from("office_settings").insert({ tenant_id: id, key, value: clean });
    if (error) throw new Error(error.message);
  }
  if (key === SEFAZ_TOKEN_KEY) configureSefazApi({ token: clean });
  else configureSefazApi({ url: clean });
}
