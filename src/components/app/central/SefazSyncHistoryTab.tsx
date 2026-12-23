import { useState } from "react";
import { Eye, Loader2, RefreshCw } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useSefazSyncJobs } from "@/hooks/useSefazSync";
import { TONE_CLASS, cnpjBR, competenciaLabel, dateTimeBR, normalizeSyncError } from "@/lib/central-rules";
import { SYNC_MODE_LABEL, syncDuration, syncStatusInfo, type SyncJob } from "@/lib/sefaz-sync";
import { SefazSyncDetailsSheet } from "@/components/app/central/SefazSyncDetailsSheet";

interface Props {
  companyId?: string | null;
  nameOf?: (id: string) => string;
}

/** Histórico das sincronizações manuais de notas fiscais (Central SEFAZ). */
export function SefazSyncHistoryTab({ companyId, nameOf }: Props) {
  const jobs = useSefazSyncJobs(companyId ?? null, 100);
  const [detail, setDetail] = useState<SyncJob | null>(null);
  const rows = jobs.data ?? [];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-muted-foreground">
          Cada solicitação manual enviada ao robô, com resultado, duração e quantidade de documentos.
        </p>
        <Button variant="outline" size="sm" onClick={() => jobs.refetch()} disabled={jobs.isFetching}>
          <RefreshCw className={jobs.isFetching ? "mr-2 h-4 w-4 animate-spin" : "mr-2 h-4 w-4"} />Atualizar
        </Button>
      </div>

      <Card>
        <CardContent className="p-0">
          {jobs.isLoading ? (
            <p className="flex items-center gap-2 p-6 text-sm text-muted-foreground"><Loader2 className="h-4 w-4 animate-spin" />Carregando histórico…</p>
          ) : jobs.isError ? (
            <p className="p-6 text-sm text-destructive">Não foi possível carregar o histórico: {(jobs.error as Error)?.message}</p>
          ) : rows.length === 0 ? (
            <p className="p-6 text-sm text-muted-foreground">Nenhuma sincronização manual realizada ainda.</p>
          ) : (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Empresa</TableHead>
                    <TableHead>Competência</TableHead>
                    <TableHead>Documento</TableHead>
                    <TableHead>Modalidade</TableHead>
                    <TableHead>Solicitado por</TableHead>
                    <TableHead>Data e hora</TableHead>
                    <TableHead>Duração</TableHead>
                    <TableHead className="text-right">Encontrados</TableHead>
                    <TableHead className="text-right">Importados</TableHead>
                    <TableHead>Resultado</TableHead>
                    <TableHead />
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {rows.map((j) => {
                    const info = syncStatusInfo(j.status);
                    return (
                      <TableRow key={j.id}>
                        <TableCell className="max-w-[180px] truncate text-xs">
                          {nameOf ? nameOf(j.company_id) : cnpjBR(j.cnpj)}
                          <span className="block text-[11px] text-muted-foreground">{cnpjBR(j.cnpj)}</span>
                        </TableCell>
                        <TableCell className="text-xs">
                          {competenciaLabel(j.competencia_inicial)}
                          {j.competencia_final !== j.competencia_inicial ? ` a ${competenciaLabel(j.competencia_final)}` : ""}
                        </TableCell>
                        <TableCell className="text-xs">{j.documento}</TableCell>
                        <TableCell className="text-xs">{SYNC_MODE_LABEL[j.mode]}</TableCell>
                        <TableCell className="max-w-[140px] truncate text-xs">{j.requested_by_name || "—"}</TableCell>
                        <TableCell className="text-xs">{dateTimeBR(j.created_at)}</TableCell>
                        <TableCell className="text-xs">{syncDuration(j.duracao_ms)}</TableCell>
                        <TableCell className="text-right text-xs tabular-nums">{j.total_encontrados}</TableCell>
                        <TableCell className="text-right text-xs tabular-nums">{j.total_importados}</TableCell>
                        <TableCell>
                          <Badge className={TONE_CLASS[info.tone]}>{info.label}</Badge>
                          {j.erro && <span className="mt-1 block max-w-[180px] truncate text-[11px] text-destructive" title={normalizeSyncError(j.erro) ?? j.erro}>{normalizeSyncError(j.erro)}</span>}
                        </TableCell>
                        <TableCell>
                          <Button size="sm" variant="ghost" className="h-7 px-2 text-xs" onClick={() => setDetail(j)}>
                            <Eye className="mr-1 h-3.5 w-3.5" />Detalhes
                          </Button>
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>

      <SefazSyncDetailsSheet job={detail} onOpenChange={(o) => !o && setDetail(null)} />
    </div>
  );
}
