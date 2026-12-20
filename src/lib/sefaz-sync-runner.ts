// Orquestração da Sincronização Manual de Notas Fiscais sobre a API Central SEFAZ existente.
// Não cria robô nem API paralela: usa POST /robot/start, GET /robot/status/{id} e os downloads já existentes.

import { supabase } from "@/integrations/supabase/client";
import { requestSefazQuery, fetchSefazRunStatus, cancelSefazRun } from "@/lib/sefaz-robot";
import { importRunFiles } from "@/lib/sefaz-sync-import";
import { isRunPending } from "@/lib/central-rules";
import {
  syncCompetencias, syncOperacoes, type SyncForm, type SyncJob, type SyncRunRef,
} from "@/lib/sefaz-sync";
import type { SefazRunStatus } from "@/lib/sefaz-api/types";

const db = () => supabase as any;

function fileNamesOf(st: SefazRunStatus): string[] {
  const files = Array.isArray(st.files) ? st.files : [];
  return files.map((f) => String((f as any)?.filename ?? (f as any)?.name ?? (f as any)?.file ?? "")).filter(Boolean);
}

/** Cria o registro da sincronização (status "na_fila") e devolve o job. */
export async function createSyncJob(form: SyncForm, user?: { id?: string | null; name?: string | null }): Promise<SyncJob> {
  const cnpj = (form.cnpj ?? "").replace(/\D/g, "");
  const { data, error } = await db().from("sefaz_sync_jobs").insert({
    company_id: form.companyId, cnpj, mode: form.mode,
    competencia_inicial: form.competenciaInicial, competencia_final: form.competenciaFinal,
    documento: form.documento, operacao: form.operacao, formato: form.formato ?? "ZIP",
    status: "na_fila", requested_by: user?.id ?? null, requested_by_name: user?.name ?? null,
  }).select("*").single();
  if (error) throw new Error(error.message);
  return data as SyncJob;
}

/** Envia ao robô todos os pedidos (competência × operação) e guarda os run_ids no job. */
export async function dispatchSyncJob(job: SyncJob): Promise<{ job: SyncJob; falhas: string[] }> {
  const comps = syncCompetencias(job.competencia_inicial, job.competencia_final);
  const ops = syncOperacoes(job.operacao);
  const runs: SyncRunRef[] = [];
  const falhas: string[] = [];
  for (const competencia of comps) {
    for (const consulta of ops) {
      const answer = await requestSefazQuery({
        company_id: job.company_id, cnpj: job.cnpj, competencia, consulta,
        documento: job.documento, formato: job.formato,
      });
      if (answer.ok && answer.run_id) {
        runs.push({ run_id: answer.run_id, competencia, consulta, status: answer.status ?? "queued", mensagem: answer.message });
      } else {
        falhas.push(`${competencia}/${consulta}: ${answer.message}`);
        runs.push({ competencia, consulta, status: "failed", mensagem: answer.message });
      }
    }
  }
  const status = runs.some((r) => r.run_id) ? "aguardando" : "erro";
  const { data, error } = await db().from("sefaz_sync_jobs").update({
    runs, status, started_at: new Date().toISOString(),
    erro: falhas.length ? falhas.join(" | ") : null,
    mensagem: falhas.length ? `${falhas.length} pedido(s) não entraram na fila.` : "Pedidos enviados à fila do robô.",
  }).eq("id", job.id).select("*").single();
  if (error) throw new Error(error.message);
  return { job: data as SyncJob, falhas };
}

/** Consulta o status de cada run do job e importa os arquivos das execuções concluídas. */
export async function advanceSyncJob(job: SyncJob): Promise<SyncJob> {
  const runs = Array.isArray(job.runs) ? [...job.runs] : [];
  let encontrados = job.total_encontrados, importados = job.total_importados;
  let existentes = job.total_existentes, duplicados = job.total_duplicados;
  let erros = job.total_erros, arquivos = job.total_arquivos;
  const mensagens: string[] = [];

  for (let i = 0; i < runs.length; i++) {
    const r = runs[i];
    if (!r || !r.run_id || r.status === "importado" || r.status === "failed" || r.status === "cancelled" || r.status === "sem_dados") continue;
    let st: SefazRunStatus;
    try { st = await fetchSefazRunStatus(r.run_id); }
    catch (e) { mensagens.push(`Falha ao consultar ${r.run_id}: ${(e as Error).message}`); continue; }
    const status = st.status ?? r.status;
    const updatedRun: SyncRunRef = { ...r, status, mensagem: st.message ?? st.error ?? r.mensagem };
    runs[i] = updatedRun;
    if (isRunPending(status)) { continue; }
    if (status === "completed") {
      const names = fileNamesOf(st);
      arquivos += names.length;
      const out = await importRunFiles(job.company_id, job.cnpj, r.competencia, r.consulta, names);
      encontrados += out.encontrados; importados += out.importados + out.atualizados;
      existentes += out.existentes; duplicados += out.duplicados; erros += out.erros;
      runs[i] = { ...updatedRun, status: "importado", arquivos: names.length };
      if (out.itens.length) {
        await db().from("sefaz_sync_job_items").insert(out.itens.map((it) => ({
          job_id: job.id, company_id: job.company_id, competencia: r.competencia, documento: job.documento,
          operacao: r.consulta, access_key: it.access_key, filename: it.filename, resultado: it.resultado,
          mensagem: it.mensagem ?? null, run_id: r.run_id,
        })));
      }
    } else if (status === "failed" || status === "interrupted") {
      erros++;
      mensagens.push(`${r.competencia}/${r.consulta}: ${st.error || st.message || "falha no robô"}`);
    }
  }

  const ativos = runs.filter((r) => r.run_id && isRunPending(r.status)).length;
  const finalizados = runs.filter((r) => r.status === "importado" || r.status === "sem_dados" || r.status === "failed" || r.status === "cancelled").length;
  let status: SyncJob["status"] = job.status;
  if (ativos > 0) status = "processando";
  else if (finalizados >= runs.length && runs.length > 0) {
    const falhou = runs.some((r) => r.status === "failed");
    const semDados = runs.every((r) => r.status === "sem_dados");
    if (falhou && importados === 0 && encontrados === 0) status = "erro";
    else if (falhou || erros > 0) status = "finalizado_pendencias";
    else status = "finalizado";
    if (semDados) mensagens.push("O portal não retornou documentos para o período consultado.");
  }

  const finished = status !== "processando" && status !== "aguardando" && status !== "na_fila";
  const started = job.started_at ? new Date(job.started_at).getTime() : Date.now();
  const { data, error } = await db().from("sefaz_sync_jobs").update({
    runs, status, total_encontrados: encontrados, total_importados: importados,
    total_existentes: existentes, total_duplicados: duplicados, total_erros: erros, total_arquivos: arquivos,
    finished_at: finished ? new Date().toISOString() : null,
    duracao_ms: finished ? Date.now() - started : null,
    mensagem: mensagens.length ? mensagens.join(" | ") : job.mensagem,
    erro: status === "erro" || status === "finalizado_pendencias" ? (mensagens.join(" | ") || job.erro) : null,
  }).eq("id", job.id).select("*").single();
  if (error) throw new Error(error.message);
  if (finished && importados > 0) {
    await db().from("sefaz_sync_state").upsert({ company_id: job.company_id, last_incremental_at: new Date().toISOString() });
  }
  return data as SyncJob;
}

/** Cancela os runs ainda ativos do job. */
export async function cancelSyncJob(job: SyncJob): Promise<void> {
  const runs = Array.isArray(job.runs) ? job.runs : [];
  for (const r of runs) if (r.run_id && isRunPending(r.status)) await cancelSefazRun(r.run_id);
  await db().from("sefaz_sync_jobs").update({ status: "cancelado", finished_at: new Date().toISOString() }).eq("id", job.id);
}
