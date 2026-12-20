// Regras da Sincronização Manual de Notas Fiscais (Central SEFAZ).
// Reaproveita os tipos e rótulos já usados pela consulta manual (central-rules).

import {
  SEFAZ_DOCUMENTO_LABEL, monthToCompetencia, todayBrasilia,
  type SefazConsulta, type SefazDocumento, type SefazFormato, type Tone,
} from "@/lib/central-rules";

export type SyncMode = "completa" | "incremental" | "reprocessamento";
export const SYNC_MODE_LABEL: Record<SyncMode, string> = {
  completa: "Sincronização completa",
  incremental: "Sincronização incremental",
  reprocessamento: "Reprocessamento de competência",
};
export const SYNC_MODE_HINT: Record<SyncMode, string> = {
  completa: "Consulta todos os documentos do período e recupera o que ainda não está no GestorRoutine.",
  incremental: "Consulta somente o que mudou desde a última sincronização, sem baixar de novo o que já está guardado.",
  reprocessamento: "Consulta novamente uma competência específica para recuperar documentos ausentes ou com falha, sem duplicar.",
};

export type SyncOperacao = "ENTRADA" | "SAIDA" | "AMBOS";
export const SYNC_OPERACAO_LABEL: Record<SyncOperacao, string> = {
  ENTRADA: "Entradas", SAIDA: "Saídas", AMBOS: "Entradas e saídas",
};

export type SyncStatus =
  | "na_fila" | "aguardando" | "processando" | "finalizado"
  | "finalizado_pendencias" | "erro" | "cancelado";

export const SYNC_STATUS_LABEL: Record<SyncStatus, string> = {
  na_fila: "Na fila",
  aguardando: "Aguardando execução",
  processando: "Em processamento",
  finalizado: "Finalizado",
  finalizado_pendencias: "Finalizado com pendências",
  erro: "Erro",
  cancelado: "Cancelado",
};

export const SYNC_STATUS_TONE: Record<SyncStatus, Tone> = {
  na_fila: "warning",
  aguardando: "warning",
  processando: "info",
  finalizado: "success",
  finalizado_pendencias: "warning",
  erro: "danger",
  cancelado: "neutral",
};

export const syncStatusInfo = (s?: string | null): { label: string; tone: Tone } => {
  const k = (s ?? "") as SyncStatus;
  return { label: SYNC_STATUS_LABEL[k] ?? s ?? "—", tone: SYNC_STATUS_TONE[k] ?? "neutral" };
};

export const isSyncActive = (s?: string | null) => s === "na_fila" || s === "aguardando" || s === "processando";

export interface SyncJob {
  id: string;
  tenant_id: string | null;
  company_id: string;
  cnpj: string;
  mode: SyncMode;
  competencia_inicial: string;
  competencia_final: string;
  documento: SefazDocumento;
  operacao: SyncOperacao;
  formato: SefazFormato;
  status: SyncStatus;
  mensagem: string | null;
  erro: string | null;
  requested_by: string | null;
  requested_by_name: string | null;
  started_at: string | null;
  finished_at: string | null;
  duracao_ms: number | null;
  total_encontrados: number;
  total_importados: number;
  total_existentes: number;
  total_duplicados: number;
  total_erros: number;
  total_arquivos: number;
  runs: SyncRunRef[];
  created_at: string;
  updated_at: string;
}

export interface SyncRunRef {
  run_id?: string;
  competencia: string;
  consulta: SefazConsulta;
  status?: string;
  mensagem?: string;
  arquivos?: number;
}

export interface SyncJobItem {
  id: string;
  job_id: string;
  company_id: string;
  competencia: string | null;
  documento: string | null;
  operacao: string | null;
  access_key: string | null;
  document_key: string | null;
  filename: string | null;
  resultado: "pendente" | "importado" | "atualizado" | "existente" | "duplicado" | "ignorado" | "erro";
  mensagem: string | null;
  run_id: string | null;
  created_at: string;
}

export interface SyncForm {
  companyId: string;
  cnpj?: string | null;
  mode: SyncMode;
  competenciaInicial: string; // MMAAAA
  competenciaFinal: string;   // MMAAAA
  documento: SefazDocumento;
  operacao: SyncOperacao;
  formato?: SefazFormato;
}

/** Competências (MMAAAA) entre duas competências, inclusive, em ordem crescente. */
export function syncCompetencias(inicial: string, final: string): string[] {
  if (!/^\d{6}$/.test(inicial) || !/^\d{6}$/.test(final)) return [];
  const toNum = (c: string) => Number(c.slice(2)) * 12 + Number(c.slice(0, 2)) - 1;
  const from = (n: number) => `${String((n % 12) + 1).padStart(2, "0")}${Math.floor(n / 12)}`;
  const a = Math.min(toNum(inicial), toNum(final));
  const b = Math.max(toNum(inicial), toNum(final));
  if (b - a > 35) return [];
  const out: string[] = [];
  for (let n = a; n <= b; n++) out.push(from(n));
  return out;
}

/** Operações que serão consultadas no robô conforme o tipo escolhido. */
export function syncOperacoes(op: SyncOperacao): SefazConsulta[] {
  return op === "AMBOS" ? ["ENTRADA", "SAIDA"] : [op];
}

/** Mês (AAAA-MM) a partir da competência (MMAAAA). */
export const competenciaToMonth = (c?: string | null) =>
  c && /^\d{6}$/.test(c) ? `${c.slice(2)}-${c.slice(0, 2)}` : "";

/** Valida o formulário antes de acionar o robô; devolve a mensagem do que falta, ou null. */
export function syncFormError(f: SyncForm, today = todayBrasilia()): string | null {
  if (!f.companyId) return "Escolha a empresa.";
  if ((f.cnpj ?? "").replace(/\D/g, "").length !== 14) return "Esta empresa está sem CNPJ válido na Central SEFAZ.";
  if (!/^\d{6}$/.test(f.competenciaInicial)) return "Escolha a competência inicial.";
  if (!/^\d{6}$/.test(f.competenciaFinal)) return "Escolha a competência final.";
  const comps = syncCompetencias(f.competenciaInicial, f.competenciaFinal);
  if (!comps.length) return "O intervalo de competências é inválido ou maior que 36 meses.";
  const atual = monthToCompetencia(today.slice(0, 7)) ?? "";
  const num = (c: string) => Number(c.slice(2)) * 12 + Number(c.slice(0, 2));
  if (atual && comps.some((c) => num(c) > num(atual))) return "O período escolhido inclui uma competência que ainda não começou.";
  if (f.mode === "reprocessamento" && f.competenciaInicial !== f.competenciaFinal) {
    return "No reprocessamento, escolha uma única competência (inicial igual à final).";
  }
  if (!SEFAZ_DOCUMENTO_LABEL[f.documento]) return "Escolha o tipo de documento.";
  return null;
}

/** Texto amigável da duração em ms. */
export function syncDuration(ms?: number | null): string {
  if (ms === null || ms === undefined) return "—";
  const s = Math.max(0, Math.round(ms / 1000));
  if (s < 60) return `${s}s`;
  const m = Math.floor(s / 60);
  const r = s % 60;
  return r ? `${m}min ${r}s` : `${m}min`;
}
