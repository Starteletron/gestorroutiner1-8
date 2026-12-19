import { SefazApiError, sefazErrorMessage } from "./client";
import { diagnosticService, healthService } from "./services";
import { configureSefazApi, getSefazToken, normalizeSefazUrl, sefazApiBaseUrl, sefazApiStoredUrl } from "./auth";
import type { SefazDiagnostic, SefazHealth } from "./types";

export type StepState = "ok" | "error" | "skipped" | "running";

export interface ConnectionStep {
  id: "url" | "health" | "online" | "version" | "token" | "diagnostic";
  label: string;
  state: StepState;
  detail: string;
}

export interface ConnectionTestResult {
  /** Resultado geral: online | offline | token_invalid | cors | config | error */
  outcome: "online" | "offline" | "token_invalid" | "cors" | "config" | "error";
  summary: string;
  steps: ConnectionStep[];
  health?: SefazHealth;
  diagnostic?: SefazDiagnostic;
  /** Detalhe técnico seguro (sem token) para diagnóstico. */
  technical?: string;
}

function classify(e: unknown): { outcome: ConnectionTestResult["outcome"]; summary: string; technical?: string } {
  if (e instanceof SefazApiError) {
    if (e.code === "no_url") return { outcome: "config", summary: "URL da API não configurada.", technical: e.technical };
    if (e.code === "no_token") return { outcome: "token_invalid", summary: "API online, mas o token Bearer não está configurado.", technical: e.technical };
    if (e.code === "timeout") return { outcome: "offline", summary: "A API não respondeu dentro do tempo limite.", technical: e.technical };
    if (e.code === "offline") return { outcome: "offline", summary: "Sem conexão com a internet neste dispositivo.", technical: e.technical };
    if (e.code === "cors") return { outcome: "cors", summary: "A API não pôde ser lida pelo navegador (CORS, host ou API fora do ar).", technical: e.technical };
    if (e.status === 401 || e.status === 403) return { outcome: "token_invalid", summary: `API online, mas o token foi recusado (HTTP ${e.status}).`, technical: e.technical };
    if (e.status === 404) return { outcome: "error", summary: "Rota não encontrada na API (HTTP 404).", technical: e.technical };
    if (e.status >= 500) return { outcome: "error", summary: `Erro interno da API (HTTP ${e.status}).`, technical: e.technical };
    return { outcome: "error", summary: e.message, technical: e.technical };
  }
  return { outcome: "error", summary: sefazErrorMessage(e) };
}

/**
 * Sequência do botão "Testar conexão":
 * 1) URL preenchida e normalizada; 2) GET /health (público); 3) status online;
 * 4) versão; 5) token Bearer presente; 6) GET /diagnostico (protegido).
 * Cada etapa é devolvida separadamente para a tela mostrar onde falhou.
 */
export async function testSefazConnection(rawUrl?: string | null, rawToken?: string | null): Promise<ConnectionTestResult> {
  const savedUrl = sefazApiStoredUrl();
  const savedToken = await getSefazToken();
  try {
    return await runConnectionTest(rawUrl, rawToken);
  } finally {
    // O teste usa a URL/token digitados na tela, mas não altera o que está salvo nas configurações.
    configureSefazApi({ url: savedUrl, token: savedToken });
  }
}

async function runConnectionTest(rawUrl?: string | null, rawToken?: string | null): Promise<ConnectionTestResult> {
  const steps: ConnectionStep[] = [];
  const typed = normalizeSefazUrl(rawUrl);
  const typedToken = (rawToken ?? "").trim();
  // Usa a URL/token digitados no campo (mesmo antes de salvar) para o teste refletir o que está na tela.
  if (typed) configureSefazApi({ url: typed });
  if (typedToken) configureSefazApi({ token: typedToken });
  const base = typed || sefazApiBaseUrl();

  steps.push({
    id: "url", label: "URL configurada", state: base ? "ok" : "error",
    detail: base ? base : "Informe a URL da API.",
  });
  if (!base) {
    return { outcome: "config", summary: "Informe a URL da API para testar a conexão.", steps };
  }

  // Etapa pública: /health não exige token.
  let health: SefazHealth | undefined;
  try {
    health = await healthService.check();
  } catch (e) {
    const c = classify(e);
    steps.push({ id: "health", label: "GET /health", state: "error", detail: c.summary });
    return { outcome: c.outcome, summary: c.summary, steps, technical: c.technical };
  }
  steps.push({ id: "health", label: "GET /health", state: "ok", detail: "Resposta HTTP 200 recebida." });

  const online = health?.status === "online";
  steps.push({
    id: "online", label: "Status da API", state: online ? "ok" : "error",
    detail: online ? "status: online" : `status retornado: ${health?.status || "desconhecido"}`,
  });
  steps.push({
    id: "version", label: "Versão da API", state: health?.version ? "ok" : "error",
    detail: health?.version ? `v${health.version}` : "A API não informou a versão.",
  });

  if (!online) {
    return { outcome: "offline", summary: `A API respondeu, mas não está online (status: ${health?.status || "desconhecido"}).`, steps, health };
  }

  // Etapa protegida: token Bearer + /diagnostico.
  const token = await getSefazToken();
  steps.push({
    id: "token", label: "Token Bearer", state: token ? "ok" : "error",
    detail: token ? "Token configurado (não exibido)." : "Token não configurado nas configurações do escritório.",
  });
  if (!token) {
    return { outcome: "token_invalid", summary: "API online, mas o token Bearer não está configurado.", steps, health };
  }

  try {
    const diagnostic = await diagnosticService.get();
    steps.push({ id: "diagnostic", label: "GET /diagnostico (autenticado)", state: "ok", detail: "Token aceito pela API." });
    return { outcome: "online", summary: "API online e token aceito.", steps, health, diagnostic };
  } catch (e) {
    const c = classify(e);
    steps.push({ id: "diagnostic", label: "GET /diagnostico (autenticado)", state: "error", detail: c.summary });
    return { outcome: c.outcome, summary: c.summary, steps, health, technical: c.technical };
  }
}
