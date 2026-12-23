import { Loader2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useSefazSyncItems } from "@/hooks/useSefazSync";
import { TONE_CLASS, cnpjBR, competenciaLabel, dateTimeBR, normalizeSyncError } from "@/lib/central-rules";
import { SYNC_MODE_LABEL, SYNC_OPERACAO_LABEL, syncDuration, syncStatusInfo, type SyncJob } from "@/lib/sefaz-sync";

const RESULT_LABEL: Record<string, string> = {
  pendente: "Pendente", importado: "Importado", atualizado: "Atualizado", existente: "Já existente",
  duplicado: "Duplicado", ignorado: "Ignorado", erro: "Erro",
};

export function SefazSyncDetailsSheet({ job, onOpenChange }: { job: SyncJob | null; onOpenChange: (open: boolean) => void }) {
  const items = useSefazSyncItems(job?.id ?? null);
  const info = job ? syncStatusInfo(job.status) : null;

  return (
    <Sheet open={!!job} onOpenChange={onOpenChange}>
      <SheetContent className="w-full overflow-y-auto sm:max-w-2xl">
        {job && info && (
          <>
            <SheetHeader>
              <SheetTitle>{SYNC_MODE_LABEL[job.mode]}</SheetTitle>
              <SheetDescription>
                CNPJ {cnpjBR(job.cnpj)} · {competenciaLabel(job.competencia_inicial)}
                {job.competencia_final !== job.competencia_inicial ? ` a ${competenciaLabel(job.competencia_final)}` : ""} · {job.documento}
              </SheetDescription>
            </SheetHeader>

            <div className="mt-5 space-y-4 text-sm">
              <div className="flex flex-wrap items-center gap-2">
                <Badge className={TONE_CLASS[info.tone]}>{info.label}</Badge>
                <span className="text-xs text-muted-foreground">{SYNC_OPERACAO_LABEL[job.operacao]}</span>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <Field label="Solicitado por" value={job.requested_by_name || "—"} />
                <Field label="Data e horário" value={dateTimeBR(job.created_at)} />
                <Field label="Início" value={dateTimeBR(job.started_at)} />
                <Field label="Término" value={dateTimeBR(job.finished_at)} />
                <Field label="Duração" value={syncDuration(job.duracao_ms)} />
                <Field label="Arquivos baixados" value={String(job.total_arquivos)} />
              </div>

              <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
                <Field label="Encontrados" value={String(job.total_encontrados)} />
                <Field label="Importados" value={String(job.total_importados)} />
                <Field label="Existentes" value={String(job.total_existentes)} />
                <Field label="Duplicados" value={String(job.total_duplicados)} />
                <Field label="Erros" value={String(job.total_erros)} />
              </div>

              {job.mensagem && <p className="rounded-md border bg-muted/40 px-3 py-2 text-xs">{normalizeSyncError(job.mensagem)}</p>}
              {job.erro && <p className="rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2 text-xs text-destructive">{normalizeSyncError(job.erro)}</p>}

              <div>
                <p className="mb-2 font-medium">Documentos processados</p>
                {items.isLoading ? (
                  <p className="flex items-center gap-2 text-xs text-muted-foreground"><Loader2 className="h-3.5 w-3.5 animate-spin" />Carregando…</p>
                ) : (items.data ?? []).length === 0 ? (
                  <p className="text-xs text-muted-foreground">Nenhum documento registrado nesta execução.</p>
                ) : (
                  <div className="max-h-[45vh] overflow-y-auto rounded-md border">
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead>Arquivo / chave</TableHead>
                          <TableHead>Competência</TableHead>
                          <TableHead>Resultado</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {(items.data ?? []).map((it) => (
                          <TableRow key={it.id}>
                            <TableCell className="max-w-[260px] truncate text-xs" title={it.access_key ?? it.filename ?? ""}>
                              {it.filename || it.access_key || "—"}
                              {it.mensagem && <span className="block text-[11px] text-muted-foreground">{it.mensagem}</span>}
                            </TableCell>
                            <TableCell className="text-xs">{competenciaLabel(it.competencia)}</TableCell>
                            <TableCell className="text-xs">{RESULT_LABEL[it.resultado] ?? it.resultado}</TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </div>
                )}
              </div>
            </div>
          </>
        )}
      </SheetContent>
    </Sheet>
  );
}

function Field({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className="font-medium">{value}</p>
    </div>
  );
}
