import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Ban, FileText, Loader2, RefreshCw, ScrollText } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useSefazApiConfig, useSefazHistory } from "@/hooks/useSefazApi";
import { TONE_CLASS, canCancelRun, cnpjBR, competenciaLabel, dateTimeBR, operationLabel, runStatusInfo } from "@/lib/central-rules";
import { sefazErrorMessage } from "@/lib/sefaz-api/client";
import { asList } from "@/lib/sefaz-api/services";
import type { SefazRunStatus } from "@/lib/sefaz-api/types";
import { cancelSefazRun, fetchSefazRunLog } from "@/lib/sefaz-robot";

/** Histórico de consultas persistido pela API (GET /robot/history). */
export function SefazApiHistoryTab({ cnpj }: { cnpj?: string | null }) {
  const { ready, baseUrl, hasToken } = useSefazApiConfig();
  const enabled = ready && !!baseUrl && hasToken;
  const queryClient = useQueryClient();
  const history = useSefazHistory(enabled, cnpj, 100);
  const [cancelling, setCancelling] = useState<string | null>(null);
  const [logOpen, setLogOpen] = useState<{ runId: string; text: string } | null>(null);
  const [logLoading, setLogLoading] = useState<string | null>(null);

  const rows = asList<SefazRunStatus>(history.data, ["history", "runs", "items", "data"]);

  const refresh = () => queryClient.invalidateQueries({ predicate: (q) => String(q.queryKey[0]).startsWith("sefaz-api-") });

  const cancel = async (runId: string) => {
    setCancelling(runId);
    try {
      const res = await cancelSefazRun(runId);
      if (res.ok) toast.success(res.message); else toast.error(res.message);
      refresh();
    } finally { setCancelling(null); }
  };

  const openLog = async (runId: string) => {
    setLogLoading(runId);
    try {
      const text = await fetchSefazRunLog(runId);
      setLogOpen({ runId, text: text || "O log desta execução está vazio." });
    } catch (e) {
      toast.error(sefazErrorMessage(e));
    } finally { setLogLoading(null); }
  };

  if (!baseUrl || !hasToken) {
    return <Card><CardContent className="py-10 text-center text-sm text-muted-foreground">Configure a URL e o token da API Central SEFAZ em Configurações para ver o histórico da API.</CardContent></Card>;
  }

  return (
    <div className="space-y-4">
      <Card>
        <CardContent className="flex flex-col gap-3 py-4 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-sm text-muted-foreground">Histórico persistido pela API (GET /robot/history). As consultas continuam aqui mesmo depois de sair da tela.</p>
          <Button variant="outline" size="sm" onClick={refresh} disabled={history.isFetching}>
            <RefreshCw className={history.isFetching ? "mr-2 h-4 w-4 animate-spin" : "mr-2 h-4 w-4"} />Atualizar
          </Button>
        </CardContent>
      </Card>
      <Card>
        <CardContent className="p-0">
          {history.isLoading ? (
            <div className="flex justify-center py-10"><Loader2 className="h-6 w-6 animate-spin text-muted-foreground" /></div>
          ) : history.isError ? (
            <p className="py-10 text-center text-sm text-destructive">Não foi possível carregar o histórico: {sefazErrorMessage(history.error)}</p>
          ) : !rows.length ? (
            <p className="py-10 text-center text-sm text-muted-foreground">Nenhuma consulta registrada na API ainda.</p>
          ) : (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Criada em</TableHead><TableHead>Empresa</TableHead><TableHead>Competência</TableHead>
                    <TableHead>Consulta</TableHead><TableHead>Situação</TableHead><TableHead>Arquivos</TableHead>
                    <TableHead>Retorno</TableHead><TableHead className="text-right">Ações</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {rows.map((r, i) => {
                    const runId = r.run_id || `linha-${i}`;
                    const info = runStatusInfo(r.status);
                    const files = Array.isArray(r.files) ? r.files : [];
                    const fileCount = typeof r.file_count === "number" ? r.file_count : files.length;
                    const detail = r.error || r.message || r.robot_message || "";
                    const warnings = Array.isArray(r.warnings) ? r.warnings : [];
                    return (
                      <TableRow key={runId}>
                        <TableCell className="whitespace-nowrap">{dateTimeBR(r.created_at)}</TableCell>
                        <TableCell>
                          <span className="block max-w-[220px] truncate">{r.company_name || cnpjBR(r.cnpj)}</span>
                          <span className="block text-xs text-muted-foreground">{cnpjBR(r.cnpj)}</span>
                        </TableCell>
                        <TableCell>{competenciaLabel(r.competencia)}</TableCell>
                        <TableCell className="whitespace-nowrap">{r.documento || "—"} · {operationLabel(r.consulta)}{r.formato ? ` · ${r.formato}` : ""}</TableCell>
                        <TableCell><Badge className={TONE_CLASS[info.tone]}>{info.label}</Badge></TableCell>
                        <TableCell className="whitespace-nowrap">{fileCount > 0 ? `${fileCount} arquivo(s)` : "—"}</TableCell>
                        <TableCell className="min-w-[220px] text-sm text-muted-foreground">
                          {detail || "—"}
                          {warnings.length > 0 && <span className="mt-1 block text-xs text-warning">{warnings.join(" · ")}</span>}
                        </TableCell>
                        <TableCell className="whitespace-nowrap text-right">
                          {r.run_id && canCancelRun(r.status) && (
                            <Button size="sm" variant="ghost" disabled={cancelling === r.run_id} onClick={() => cancel(r.run_id as string)} aria-label="Cancelar consulta">
                              {cancelling === r.run_id ? <Loader2 className="h-4 w-4 animate-spin" /> : <Ban className="h-4 w-4" />}
                            </Button>
                          )}
                          {r.run_id && (
                            <Button size="sm" variant="ghost" disabled={logLoading === r.run_id} onClick={() => openLog(r.run_id as string)} aria-label="Ver log da execução">
                              {logLoading === r.run_id ? <Loader2 className="h-4 w-4 animate-spin" /> : <ScrollText className="h-4 w-4" />}
                            </Button>
                          )}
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

      <Sheet open={!!logOpen} onOpenChange={(o) => !o && setLogOpen(null)}>
        <SheetContent className="w-full overflow-y-auto sm:max-w-2xl">
          <SheetHeader>
            <SheetTitle className="flex items-center gap-2"><FileText className="h-4 w-4" />Log da execução</SheetTitle>
            <SheetDescription>Detalhes técnicos de GET /robot/log/{logOpen?.runId ?? ""}</SheetDescription>
          </SheetHeader>
          <pre className="mt-4 max-h-[70vh] overflow-auto whitespace-pre-wrap break-words rounded-md border bg-muted/40 p-3 font-mono text-xs">{logOpen?.text}</pre>
        </SheetContent>
      </Sheet>
    </div>
  );
}
