import type { SefazQueryRequest } from "@/lib/central-rules";
import { SefazApiError, sefazErrorMessage } from "@/lib/sefaz-api/client";
import { robotService } from "@/lib/sefaz-api/services";
import type { SefazRunStatus } from "@/lib/sefaz-api/types";

export interface SefazRobotAnswer {
  ok: boolean;
  message: string;
  /** Identificador devolvido por POST /robot/start — usado para acompanhar a execução. */
  run_id?: string;
  /** Estado original devolvido pela API (queued, running, completed, sem_dados, failed, cancelled, interrupted). */
  status?: string;
  posicao_na_fila?: number | null;
}

/**
 * Envia a consulta manual para a API Central SEFAZ (POST /robot/start).
 * Retorno de sucesso significa que o pedido entrou na fila — a conclusão é
 * acompanhada depois por GET /robot/status/{run_id}.
 */
export async function requestSefazQuery(req: SefazQueryRequest): Promise<SefazRobotAnswer> {
  try {
    const res = await robotService.start({
      cnpj: req.cnpj, competencia: req.competencia, consulta: req.consulta, documento: req.documento, formato: req.formato,
    });
    const runId = typeof res?.run_id === "string" ? res.run_id : undefined;
    const status = typeof res?.status === "string" ? res.status : undefined;
    const pos = typeof res?.posicao_na_fila === "number" ? res.posicao_na_fila : null;
    const base = res?.message || (status ? `Situação: ${status}` : "Pedido recebido pelo robô.");
    const message = pos && pos > 0 ? `${base} (posição na fila: ${pos})` : base;
    return { ok: true, message, run_id: runId, status, posicao_na_fila: pos };
  } catch (e) {
    if (e instanceof SefazApiError && e.status === 409) {
      return { ok: false, message: e.message || "Já existe uma consulta igual em andamento na fila." };
    }
    if (e instanceof SefazApiError && e.status === 429) {
      return { ok: false, message: e.message || "A fila do robô está cheia. Aguarde a conclusão das consultas atuais." };
    }
    return { ok: false, message: sefazErrorMessage(e) };
  }
}

/** Consulta o estado de uma execução específica (GET /robot/status/{run_id}). */
export async function fetchSefazRunStatus(runId: string, signal?: AbortSignal): Promise<SefazRunStatus> {
  return robotService.status(runId, signal);
}

/** Solicita o cancelamento (POST /robot/cancel/{run_id}). */
export async function cancelSefazRun(runId: string): Promise<{ ok: boolean; message: string }> {
  try {
    await robotService.cancel(runId);
    return { ok: true, message: "Cancelamento solicitado." };
  } catch (e) {
    return { ok: false, message: sefazErrorMessage(e) };
  }
}

/** Texto do log de uma execução (GET /robot/log/{run_id}), sem dados sensíveis. */
export async function fetchSefazRunLog(runId: string): Promise<string> {
  const data = await robotService.log(runId);
  if (typeof data === "string") return data;
  if (data && typeof data === "object") {
    const d = data as Record<string, unknown>;
    const log = d.log ?? d.content ?? d.text ?? d.lines;
    if (typeof log === "string") return log;
    if (Array.isArray(log)) return log.map((l) => (typeof l === "string" ? l : JSON.stringify(l))).join("\n");
    return JSON.stringify(data, null, 2);
  }
  return "";
}
