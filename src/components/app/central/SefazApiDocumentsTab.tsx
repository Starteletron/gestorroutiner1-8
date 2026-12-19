import { useMemo, useState } from "react";
import { Download, FileArchive, FolderOpen, Loader2, RefreshCw } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useSefazApiConfig, useSefazDocuments, useSefazGeneralDownloads } from "@/hooks/useSefazApi";
import { cnpjBR, competenciaLabel } from "@/lib/central-rules";
import { sefazErrorMessage } from "@/lib/sefaz-api/client";
import { asList, documentService } from "@/lib/sefaz-api/services";
import type { SefazRunFile } from "@/lib/sefaz-api/types";

interface Props {
  cnpj?: string | null;
  competencia?: string | null;
  consulta?: string | null;
}

function fileNameOf(f: unknown): string {
  if (typeof f === "string") return f;
  const o = (f ?? {}) as Record<string, unknown>;
  return String(o.filename ?? o.name ?? o.file ?? o.path ?? "");
}

/** Documentos disponíveis na API (GET /companies/{cnpj}/documents) e downloads (individual, ZIP e /downloads). */
export function SefazApiDocumentsTab({ cnpj, competencia, consulta }: Props) {
  const { ready, baseUrl, hasToken } = useSefazApiConfig();
  const enabled = ready && !!baseUrl && hasToken && !!cnpj;
  const docs = useSefazDocuments(enabled, cnpj, competencia, consulta);
  const general = useSefazGeneralDownloads(ready && !!baseUrl && hasToken);
  const [busy, setBusy] = useState<string | null>(null);

  const files = useMemo(() => {
    const d = docs.data;
    if (!d) return [] as string[];
    const raw = asList<unknown>(d.files, ["files"]).length ? asList<unknown>(d.files, ["files"]) : asList<unknown>(d, ["files", "documents", "items"]);
    return raw.map(fileNameOf).filter(Boolean);
  }, [docs.data]);

  const runs = useMemo(() => {
    const d = docs.data;
    if (!d) return [] as { run_id?: string; files?: SefazRunFile[] }[];
    return asList<{ run_id?: string; files?: SefazRunFile[] }>(d.runs, ["runs", "executions"]);
  }, [docs.data]);

  const generalFiles = useMemo(() => asList<unknown>(general.data, ["files", "downloads", "items"]).map(fileNameOf).filter(Boolean), [general.data]);

  const downloadOne = async (filename: string) => {
    if (!cnpj) return;
    setBusy(filename);
    try {
      await documentService.download(cnpj, filename, { competencia, consulta });
    } catch (e) { toast.error(sefazErrorMessage(e)); }
    finally { setBusy(null); }
  };

  const downloadZip = async () => {
    if (!cnpj || !competencia || !consulta) return;
    setBusy("zip");
    try {
      await documentService.downloadZip(cnpj, competencia, consulta);
    } catch (e) { toast.error(sefazErrorMessage(e)); }
    finally { setBusy(null); }
  };

  if (!baseUrl || !hasToken) {
    return <Card><CardContent className="py-10 text-center text-sm text-muted-foreground">Configure a URL e o token da API Central SEFAZ em Configurações para ver os documentos disponíveis.</CardContent></Card>;
  }
  if (!cnpj) {
    return <Card><CardContent className="py-10 text-center text-sm text-muted-foreground">Escolha uma empresa acima para listar os documentos disponíveis na API.</CardContent></Card>;
  }

  return (
    <div className="space-y-4">
      <Card>
        <CardContent className="flex flex-col gap-3 py-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="text-sm text-muted-foreground">
            <p className="font-medium text-foreground">{cnpjBR(cnpj)}</p>
            <p>{competencia ? `Competência ${competenciaLabel(competencia)}` : "Todas as competências"}{consulta ? ` · ${consulta}` : ""}</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" size="sm" onClick={() => docs.refetch()} disabled={docs.isFetching}>
              <RefreshCw className={docs.isFetching ? "mr-2 h-4 w-4 animate-spin" : "mr-2 h-4 w-4"} />Atualizar
            </Button>
            <Button size="sm" onClick={downloadZip} disabled={!competencia || !consulta || busy === "zip"}>
              {busy === "zip" ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <FileArchive className="mr-2 h-4 w-4" />}Baixar ZIP
            </Button>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardContent className="p-0">
          {docs.isLoading ? (
            <div className="flex justify-center py-10"><Loader2 className="h-6 w-6 animate-spin text-muted-foreground" /></div>
          ) : docs.isError ? (
            <p className="py-10 text-center text-sm text-destructive">Não foi possível listar os documentos: {sefazErrorMessage(docs.error)}</p>
          ) : !files.length ? (
            <p className="py-10 text-center text-sm text-muted-foreground">Nenhum arquivo disponível para esta empresa com os filtros atuais.</p>
          ) : (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader><TableRow><TableHead>Arquivo</TableHead><TableHead className="text-right">Download</TableHead></TableRow></TableHeader>
                <TableBody>
                  {files.map((f) => (
                    <TableRow key={f}>
                      <TableCell className="max-w-[420px]"><span className="block truncate" title={f}>{f}</span></TableCell>
                      <TableCell className="text-right">
                        <Button size="sm" variant="ghost" disabled={busy === f} onClick={() => downloadOne(f)} aria-label={`Baixar ${f}`}>
                          {busy === f ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />}
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>

      {runs.length > 0 && (
        <Card>
          <CardContent className="space-y-2 py-4">
            <p className="text-sm font-medium">Arquivos vinculados às execuções</p>
            <ul className="space-y-1 text-sm text-muted-foreground">
              {runs.map((r, i) => (
                <li key={r.run_id || i}>
                  <span className="font-mono text-xs">{r.run_id || "execução"}</span>: {(r.files ?? []).map(fileNameOf).filter(Boolean).join(", ") || "sem arquivos"}
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      )}

      <Card>
        <CardContent className="space-y-3 py-4">
          <p className="flex items-center gap-2 text-sm font-medium"><FolderOpen className="h-4 w-4" />Arquivos gerais da API (GET /downloads)</p>
          {general.isLoading ? (
            <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />
          ) : general.isError ? (
            <p className="text-sm text-destructive">{sefazErrorMessage(general.error)}</p>
          ) : !generalFiles.length ? (
            <p className="text-sm text-muted-foreground">Nenhum arquivo no diretório geral de downloads.</p>
          ) : (
            <ul className="grid gap-1 text-sm sm:grid-cols-2">
              {generalFiles.map((f) => <li key={f} className="truncate" title={f}>{f}</li>)}
            </ul>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
