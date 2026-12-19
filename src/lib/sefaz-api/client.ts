import { getSefazToken, sefazApiBaseUrl } from "./auth";

/** Erro padronizado da API Central SEFAZ. Nunca carrega o token. */
export class SefazApiError extends Error {
  status: number;
  code: "no_url" | "no_token" | "timeout" | "network" | "cors" | "offline" | "http" | "parse";
  detail?: unknown;
  /** Detalhe técnico seguro (sem token) para diagnóstico na tela. */
  technical?: string;
  constructor(message: string, opts: { status?: number; code?: SefazApiError["code"]; detail?: unknown; technical?: string } = {}) {
    super(message);
    this.name = "SefazApiError";
    this.status = opts.status ?? 0;
    this.code = opts.code ?? "http";
    this.detail = opts.detail;
    this.technical = opts.technical;
  }
}

const DEFAULT_TIMEOUT = 30_000;
const BINARY_TIMEOUT = 120_000;

export interface RequestOptions {
  method?: "GET" | "POST" | "DELETE";
  query?: Record<string, string | number | boolean | null | undefined>;
  json?: unknown;
  formData?: FormData;
  auth?: boolean;
  timeoutMs?: number;
  signal?: AbortSignal;
}

function buildUrl(path: string, query?: RequestOptions["query"]): string {
  const base = sefazApiBaseUrl();
  if (!base) throw new SefazApiError("A URL da API Central SEFAZ não está configurada.", { code: "no_url" });
  let url: URL;
  try {
    url = new URL(`${base}${path.startsWith("/") ? path : `/${path}`}`);
  } catch {
    throw new SefazApiError("A URL configurada para a API Central SEFAZ não é válida.", { code: "no_url", technical: base });
  }
  for (const [k, v] of Object.entries(query ?? {})) {
    if (v !== null && v !== undefined && v !== "") url.searchParams.set(k, String(v));
  }
  return url.toString();
}

function messageFromBody(body: unknown, fallback: string): { message: string; detail?: unknown } {
  if (typeof body === "string" && body.trim()) return { message: body.trim() };
  if (body && typeof body === "object") {
    const b = body as Record<string, unknown>;
    const detail = b.detail ?? b.error ?? b.message ?? b.mensagem;
    if (typeof detail === "string" && detail.trim()) return { message: detail.trim(), detail };
    if (Array.isArray(detail)) {
      const parts = detail.map((d) => (typeof d === "string" ? d : (d as { msg?: string })?.msg || JSON.stringify(d)));
      return { message: parts.join("; "), detail };
    }
    if (detail && typeof detail === "object") {
      const m = (detail as { message?: string; msg?: string }).message ?? (detail as { msg?: string }).msg;
      if (m) return { message: m, detail };
    }
  }
  return { message: fallback };
}

function friendlyStatus(status: number, message: string): string {
  if (status === 401 || status === 403) return "A API recusou o token de acesso. Confira o token configurado em Configurações.";
  if (status === 404) return message || "Recurso não encontrado na API Central SEFAZ.";
  if (status === 409) return message || "Já existe uma consulta igual em andamento na fila.";
  if (status === 429) return message || "A fila do robô está cheia. Aguarde a conclusão das consultas atuais.";
  return message || `A API respondeu com erro ${status}.`;
}

async function rawFetch(path: string, opts: RequestOptions): Promise<Response> {
  const url = buildUrl(path, opts.query);
  const headers: Record<string, string> = { Accept: "application/json" };
  if (opts.auth !== false) {
    const token = await getSefazToken();
    if (!token) throw new SefazApiError("Token da API Central SEFAZ não configurado.", { code: "no_token" });
    headers.Authorization = `Bearer ${token}`;
  }
  let body: BodyInit | undefined;
  if (opts.formData) body = opts.formData;
  else if (opts.json !== undefined) { headers["Content-Type"] = "application/json"; body = JSON.stringify(opts.json); }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), opts.timeoutMs ?? DEFAULT_TIMEOUT);
  const onAbort = () => controller.abort();
  opts.signal?.addEventListener("abort", onAbort);
  try {
    return await fetch(url, { method: opts.method ?? "GET", headers, body, signal: controller.signal, mode: "cors", credentials: "omit" });
  } catch (e) {
    if ((e as Error)?.name === "AbortError") {
      throw new SefazApiError("A API Central SEFAZ demorou para responder (tempo esgotado).", { code: "timeout", technical: `Tempo esgotado em ${url}` });
    }
    // O navegador não expõe o motivo real de uma falha de fetch (CORS, DNS, TLS, offline).
    // Quando o navegador está sem internet, é falha de rede; caso contrário, o mais provável
    // é CORS bloqueando a leitura da resposta ou o host da API inacessível.
    const offline = typeof navigator !== "undefined" && navigator.onLine === false;
    const raw = (e as Error)?.message || String(e);
    if (offline) {
      throw new SefazApiError("Sem conexão com a internet neste dispositivo.", { code: "offline", technical: raw });
    }
    throw new SefazApiError(
      "Não foi possível ler a resposta da API Central SEFAZ. Pode ser bloqueio de CORS na API, certificado/host inválido ou a API fora do ar.",
      { code: "cors", technical: `${raw} · ${url}` },
    );
  } finally {
    clearTimeout(timeout);
    opts.signal?.removeEventListener("abort", onAbort);
  }
}

async function throwHttpError(res: Response): Promise<never> {
  let body: unknown = null;
  try { body = await res.json(); } catch { try { body = await res.text(); } catch { /* vazio */ } }
  const { message, detail } = messageFromBody(body, "");
  throw new SefazApiError(friendlyStatus(res.status, message), { status: res.status, code: "http", detail });
}

/** Requisição JSON com autenticação Bearer, timeout e mensagens padronizadas. */
export async function apiJson<T>(path: string, opts: RequestOptions = {}): Promise<T> {
  const res = await rawFetch(path, opts);
  if (!res.ok) await throwHttpError(res);
  if (res.status === 204) return undefined as T;
  const text = await res.text();
  if (!text) return undefined as T;
  try { return JSON.parse(text) as T; }
  catch { throw new SefazApiError("A API respondeu em um formato inesperado.", { code: "parse", status: res.status }); }
}

/** Requisição de arquivo binário (XML, ZIP, XLSX) com o mesmo cliente autenticado. */
export async function apiBlob(path: string, opts: RequestOptions = {}): Promise<{ blob: Blob; filename: string | null }> {
  const res = await rawFetch(path, { ...opts, timeoutMs: opts.timeoutMs ?? BINARY_TIMEOUT });
  if (!res.ok) await throwHttpError(res);
  const blob = await res.blob();
  const cd = res.headers.get("content-disposition") ?? "";
  const m = /filename\*?=(?:UTF-8'')?"?([^";]+)"?/i.exec(cd);
  const raw = m?.[1];
  return { blob, filename: raw ? decodeURIComponent(raw) : null };
}

/** Dispara o download de um Blob no navegador. */
export function saveBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url; a.download = filename;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

export function sefazErrorMessage(e: unknown): string {
  if (e instanceof SefazApiError) return e.message;
  return (e as Error)?.message || "Falha ao falar com a API Central SEFAZ.";
}
