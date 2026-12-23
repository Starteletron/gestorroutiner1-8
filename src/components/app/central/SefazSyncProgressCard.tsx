import { useEffect, useRef } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Ban, CheckCircle2, Clock, FileText, Loader2, XCircle } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { TONE_CLASS, cnpjBR, competenciaLabel, dateTimeBR, normalizeSyncError } from "@/lib/central-rules";
import { SYNC_MODE_LABEL, SYNC_OPERACAO_LABEL, isSyncActive, syncDuration, syncStatusInfo, type SyncJob } from "@/lib/sefaz-sync";
import { advanceSyncJob, cancelSyncJob } from "@/lib/sefaz-sync-runner";

interface Props { job: SyncJob; onOpenDetails?: (job: SyncJob) => void }

/** Acompanhamento em tempo real de uma sincronização manual (atualiza sozinho enquanto está ativa). */
export function SefazSyncProgressCard({ job, onOpenDetails }: Props) {
  const queryClient = useQueryClient();
  const busyRef = useRef(false);
  const active = isSyncActive(job.status);
  const info = syncStatusInfo(job.status);

  useEffect(() => {
    if (!active) return;
    let alive = true;
    const tick = async () => {
      if (busyRef.current) return;
      busyRef.current = true;
      try {
        const updated = await advanceSyncJob(job);
        if (!alive) return;
        queryClient.invalidateQueries({ queryKey: ["sefaz-sync-jobs"] });
        if (!isSyncActive(updated.status)) {
          queryClient.invalidateQueries({ predicate: (q) => {
            const k = String(q.queryKey[0]);
            return k.startsWith("sefaz-sync") || k === "fiscal-movement" || k === "fiscal-invoice-history" || k.startsWith("sefaz-central-");
          } });
          if (updated.status === "finalizado") toast.success("Sincronização concluída.");
          else if (updated.status === "finalizado_pendencias") toast.warning("Sincronização concluída com pendências.");
          else if (updated.status === "erro") toast.error("A sincronização terminou com erro.");
        }
      } catch { /* tenta de novo no próximo ciclo */ }
      finally { busyRef.current = false; }
    };
    tick();
    const timer = setInterval(tick, 4_000);
    return () => { alive = false; clearInterval(timer); };
  }, [active, job.id, job.status, queryClient]);

  const cancel = async () => {
    try { await cancelSyncJob(job); toast.success("Cancelamento solicitado."); }
    catch (e) { toast.error((e as Error)?.message || "Não foi possível cancelar."); }
    queryClient.invalidateQueries({ queryKey: ["sefaz-sync-jobs"] });
  };

  return (
    <Card className={active ? "border-info/40" : undefined}>
      <CardContent className="space-y-3 py-4 text-sm">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="min-w-0">
            <p className="flex items-center gap-2 font-semibold">
              {active ? <Loader2 className="h-4 w-4 animate-spin text-info" /> : job.status === "finalizado" ? <CheckCircle2 className="h-4 w-4 text-success" /> : job.status === "erro" ? <XCircle className="h-4 w-4 text-destructive" /> : <Clock className="h-4 w-4 text-muted-foreground" />}
              {SYNC_MODE_LABEL[job.mode]} · {competenciaLabel(job.competencia_inicial)}{job.competencia_final !== job.competencia_inicial ? ` a ${competenciaLabel(job.competencia_final)}` : ""}
            </p>
            <p className="text-xs text-muted-foreground">
              CNPJ {cnpjBR(job.cnpj)} · {job.documento} · {SYNC_OPERACAO_LABEL[job.operacao]} · início {dateTimeBR(job.started_at ?? job.created_at)}
              {job.finished_at ? ` · duração ${syncDuration(job.duracao_ms)}` : ""}
            </p>
          </div>
          <Badge className={TONE_CLASS[info.tone]}>{info.label}</Badge>
        </div>

        <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
          <Stat label="Encontrados" value={job.total_encontrados} />
          <Stat label="Importados" value={job.total_importados} tone="text-success" />
          <Stat label="Já existentes" value={job.total_existentes} />
          <Stat label="Duplicados" value={job.total_duplicados} tone="text-warning" />
          <Stat label="Erros" value={job.total_erros} tone={job.total_erros ? "text-destructive" : undefined} />
        </div>

        {job.mensagem && <p className="text-xs text-muted-foreground">{normalizeSyncError(job.mensagem)}</p>}
        {job.erro && <p className="rounded-md border border-destructive/40 bg-destructive/10 px-2 py-1 text-xs text-destructive">{normalizeSyncError(job.erro)}</p>}

        <div className="flex flex-wrap justify-end gap-2">
          {onOpenDetails && (
            <Button size="sm" variant="outline" className="h-7 px-2 text-xs" onClick={() => onOpenDetails(job)}>
              <FileText className="mr-1 h-3.5 w-3.5" />Detalhes
            </Button>
          )}
          {active && (
            <Button size="sm" variant="outline" className="h-7 px-2 text-xs" onClick={cancel}>
              <Ban className="mr-1 h-3.5 w-3.5" />Cancelar
            </Button>
          )}
        </div>
      </CardContent>
    </Card>
  );
}

function Stat({ label, value, tone }: { label: string; value: number; tone?: string }) {
  return (
    <div className="rounded-md border bg-muted/30 px-2 py-1.5">
      <p className="text-[11px] text-muted-foreground">{label}</p>
      <p className={`text-base font-semibold tabular-nums ${tone ?? ""}`}>{value}</p>
    </div>
  );
}
