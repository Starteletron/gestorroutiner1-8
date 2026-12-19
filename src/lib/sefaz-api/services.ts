import { apiBlob, apiJson, saveBlob } from "./client";
import type {
  SefazDiagnostic, SefazDocumentsResponse, SefazDownloadsResponse, SefazHealth, SefazRobotGeneralStatus,
  SefazRobotRequest, SefazRobotStartResponse, SefazRunStatus,
} from "./types";

const digits = (v?: string | null) => (v ?? "").replace(/\D/g, "");

/** GET /health — não exige autenticação. */
export const healthService = {
  check: (signal?: AbortSignal) => apiJson<SefazHealth>("/health", { auth: false, timeoutMs: 10_000, signal }),
};

/** GET /diagnostico — diagnóstico técnico do servidor. */
export const diagnosticService = {
  get: (signal?: AbortSignal) => apiJson<SefazDiagnostic>("/diagnostico", { signal }),
};

/** Empresas e certificados digitais. */
export const companyService = {
  list: (signal?: AbortSignal) => apiJson<unknown>("/companies", { signal }),
  get: (cnpj: string) => apiJson<unknown>(`/companies/${digits(cnpj)}`),
  upsert: (body: { cnpj: string; nome: string; ativo?: boolean }) =>
    apiJson<unknown>("/companies", { method: "POST", json: { ...body, cnpj: digits(body.cnpj) } }),
  deactivate: (cnpj: string) => apiJson<unknown>(`/companies/${digits(cnpj)}`, { method: "DELETE" }),
  uploadCertificate: (cnpj: string, file: File, password: string) => {
    const fd = new FormData();
    fd.append("file", file);
    fd.append("password", password);
    return apiJson<unknown>(`/companies/${digits(cnpj)}/certificate`, { method: "POST", formData: fd, timeoutMs: 120_000 });
  },
  removeCertificate: (cnpj: string) => apiJson<unknown>(`/companies/${digits(cnpj)}/certificate`, { method: "DELETE" }),
};

/** Execução do robô: iniciar, acompanhar e cancelar. */
export const robotService = {
  start: (req: SefazRobotRequest) =>
    apiJson<SefazRobotStartResponse>("/robot/start", { method: "POST", json: { ...req, cnpj: digits(req.cnpj) } }),
  generalStatus: (signal?: AbortSignal) => apiJson<SefazRobotGeneralStatus>("/robot/status", { signal }),
  status: (runId: string, signal?: AbortSignal) => apiJson<SefazRunStatus>(`/robot/status/${encodeURIComponent(runId)}`, { signal }),
  cancel: (runId: string) => apiJson<unknown>(`/robot/cancel/${encodeURIComponent(runId)}`, { method: "POST" }),
  log: (runId: string) => apiJson<unknown>(`/robot/log/${encodeURIComponent(runId)}`),
};

/** Histórico persistido pela API. */
export const historyService = {
  list: (params: { limit?: number; cnpj?: string | null } = {}, signal?: AbortSignal) =>
    apiJson<unknown>("/robot/history", { query: { limit: params.limit ?? 100, cnpj: params.cnpj ? digits(params.cnpj) : undefined }, signal }),
};

/** Documentos por empresa e downloads. */
export const documentService = {
  list: (cnpj: string, params: { competencia?: string | null; consulta?: string | null } = {}, signal?: AbortSignal) =>
    apiJson<SefazDocumentsResponse>(`/companies/${digits(cnpj)}/documents`, {
      query: { competencia: params.competencia || undefined, consulta: params.consulta || undefined }, signal,
    }),
  download: async (cnpj: string, filename: string, params: { competencia?: string | null; consulta?: string | null } = {}) => {
    const { blob, filename: headerName } = await apiBlob(
      `/companies/${digits(cnpj)}/documents/download/${encodeURIComponent(filename)}`,
      { query: { competencia: params.competencia || undefined, consulta: params.consulta || undefined } },
    );
    saveBlob(blob, headerName || filename);
  },
  downloadZip: async (cnpj: string, competencia: string, consulta: string) => {
    const { blob, filename } = await apiBlob(`/companies/${digits(cnpj)}/documents/zip`, { query: { competencia, consulta } });
    saveBlob(blob, filename || `documentos-${digits(cnpj)}-${competencia}-${consulta}.zip`);
  },
  generalDownloads: (signal?: AbortSignal) => apiJson<SefazDownloadsResponse>("/downloads", { signal }),
};

/** Extrai a lista de itens de respostas que podem vir como array ou objeto. */
export function asList<T = unknown>(value: unknown, keys: string[] = []): T[] {
  if (Array.isArray(value)) return value as T[];
  if (value && typeof value === "object") {
    for (const k of keys) {
      const v = (value as Record<string, unknown>)[k];
      if (Array.isArray(v)) return v as T[];
    }
  }
  return [];
}
