import { useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { ArrowDownLeft, ArrowUpRight, Bot, Building2, Download, Eye, FileText, History, Landmark, Loader2, RefreshCw, Search } from "lucide-react";
import { toast } from "sonner";
import { downloadSefazXml } from "@/lib/sefaz-xml";
import { supabase } from "@/integrations/supabase/client";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { CompanyPicker } from "@/components/app/central/CompanyPicker";
import { SefazManualQueryDialog } from "@/components/app/central/SefazManualQueryDialog";
import { SefazApiStatusBar } from "@/components/app/central/SefazApiStatusBar";
import { SefazApiHistoryTab } from "@/components/app/central/SefazApiHistoryTab";
import { SefazApiDocumentsTab } from "@/components/app/central/SefazApiDocumentsTab";
import { SefazSyncDialog } from "@/components/app/central/SefazSyncDialog";
import { SefazSyncHistoryTab } from "@/components/app/central/SefazSyncHistoryTab";
import { SefazSyncProgressCard } from "@/components/app/central/SefazSyncProgressCard";
import { useSefazSyncJobs } from "@/hooks/useSefazSync";
import { fetchAllPages, useOfficeCompanies } from "@/hooks/useOfficeCompanies";
import {
  TONE_CLASS, cnpjBR, competenciaLabel, dateBR, dateTimeBR, docModelLabel, docPurposeLabel, documentTotals, filterDocuments,
  money, monthToCompetencia, operationLabel, runStatusInfo, todayBrasilia,
} from "@/lib/central-rules";
import { cn } from "@/lib/utils";

interface SefazDoc {
  id: string; company_id: string; access_key: string | null; xml_path: string | null; invoice_number: string | null; series: string | null;
  model: string | null; issued_at: string | null; issuer_name: string | null; issuer_document: string | null; receiver_name: string | null;
  receiver_document: string | null; operation: string | null; purpose: string | null; status: string | null; total: number | null;
  items: any; competencia: string | null;
}
interface SefazRun {
  id: string; company_id: string | null; cnpj: string | null; competencia: string | null; consulta: string | null; documento: string | null;
  status: string | null; mensagem: string | null; arquivos: any; requested_by: string | null; finished_at: string | null; created_at: string;
}
interface SefazCompany {
  id: string; company_id: string; cnpj: string | null; status_sincronizacao: string | null; ativo: boolean | null;
  certificado_configurado: boolean | null; certificado_validade: string | null; auto_query_enabled: boolean | null;
  query_interval_hours: number | null; next_query_at: string | null; last_document_sync: string | null; ultimo_erro: string | null; sync_error: string | null;
}
interface SefazArchive {
  id: string; company_id: string; filename: string; competencia: string | null; operation: string | null; xml_count: number | null;
  imported_count: number | null; complete: boolean | null; last_checked_at: string | null; error: string | null;
}

const PAGE_SIZE = 50;
const ALL = "todas";

function Empty({ text }: { text: string }) {
  return <p className="py-10 text-center text-sm text-muted-foreground">{text}</p>;
}
function Loading() {
  return <div className="flex justify-center py-10"><Loader2 className="h-6 w-6 animate-spin text-muted-foreground" /></div>;
}
function LoadError({ error }: { error: unknown }) {
  return <p className="py-10 text-center text-sm text-destructive">Não foi possível carregar: {(error as Error)?.message}</p>;
}

export default function CentralSefaz() {
  const [params, setParams] = useSearchParams();
  const set = (patch: Record<string, string | null>) =>
    setParams((prev) => {
      const next = new URLSearchParams(prev);
      for (const [k, v] of Object.entries(patch)) { if (v) next.set(k, v); else next.delete(k); }
      return next;
    }, { replace: true });

  const tab = params.get("tab") || "documentos";
  const company = params.get("empresa") || "";
  const monthParam = params.get("comp");
  const month = monthParam === ALL ? "" : monthParam || todayBrasilia().slice(0, 7);
  const competencia = monthToCompetencia(month);
  const operation = params.get("op") || "";
  const model = params.get("modelo") || "";
  const q = params.get("q") || "";
  const runStatus = params.get("st") || "";
  const page = Math.max(1, Number(params.get("pg")) || 1);

  const { companies, nameOf, byId } = useOfficeCompanies();
  const [detail, setDetail] = useState<SefazDoc | null>(null);
  const [downloading, setDownloading] = useState<string | null>(null);
  const [queryOpen, setQueryOpen] = useState(false);
  const [syncOpen, setSyncOpen] = useState(false);
  const syncJobs = useSefazSyncJobs(company || null, 10);
  const activeSync = (syncJobs.data ?? []).find((j) => j.status === "na_fila" || j.status === "aguardando" || j.status === "processando") ?? null;

  const monitored = useQuery({
    queryKey: ["sefaz-central-companies"],
    queryFn: async () => {
      const { data, error } = await supabase.from("sefaz_central_companies").select("*").order("cnpj");
      if (error) throw new Error(error.message);
      return (data ?? []) as unknown as SefazCompany[];
    },
  });

  const docs = useQuery({
    queryKey: ["sefaz-central-documents", company, competencia],
    queryFn: () => fetchAllPages<SefazDoc>((from, to) => {
      let qb = supabase.from("sefaz_central_documents")
        .select("id, company_id, access_key, xml_path, invoice_number, series, model, issued_at, issuer_name, issuer_document, receiver_name, receiver_document, operation, purpose, status, total, items, competencia");
      if (company) qb = qb.eq("company_id", company);
      if (competencia) qb = qb.eq("competencia", competencia);
      return qb.order("issued_at", { ascending: false }).order("id").range(from, to);
    }),
  });

  const runs = useQuery({
    queryKey: ["sefaz-central-runs", company, competencia],
    enabled: tab === "consultas",
    queryFn: () => fetchAllPages<SefazRun>((from, to) => {
      let qb = supabase.from("sefaz_central_runs")
        .select("id, company_id, cnpj, competencia, consulta, documento, status, mensagem, arquivos, requested_by, finished_at, created_at");
      if (company) qb = qb.eq("company_id", company);
      if (competencia) qb = qb.eq("competencia", competencia);
      return qb.order("created_at", { ascending: false }).order("id").range(from, to);
    }),
  });

  const archives = useQuery({
    queryKey: ["sefaz-central-archives", company, competencia],
    enabled: tab === "arquivos",
    queryFn: () => fetchAllPages<SefazArchive>((from, to) => {
      let qb = supabase.from("sefaz_central_archives")
        .select("id, company_id, filename, competencia, operation, xml_count, imported_count, complete, last_checked_at, error");
      if (company) qb = qb.eq("company_id", company);
      if (competencia) qb = qb.eq("competencia", competencia);
      return qb.order("last_checked_at", { ascending: false }).order("id").range(from, to);
    }),
  });

  const monitoredCompanies = useMemo(() => {
    const ids = new Set((monitored.data ?? []).map((m) => m.company_id));
    const list = companies.filter((c) => ids.has(c.id));
    return list.length ? list : companies;
  }, [monitored.data, companies]);

  const filtered = useMemo(() => filterDocuments(docs.data ?? [], { operation, model, q }), [docs.data, operation, model, q]);
  const totals = useMemo(() => documentTotals(filtered), [filtered]);
  const pages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const current = Math.min(page, pages);
  const visible = filtered.slice((current - 1) * PAGE_SIZE, current * PAGE_SIZE);
  const visibleRuns = useMemo(() => (runs.data ?? []).filter((r) => !runStatus || r.status === runStatus), [runs.data, runStatus]);

  const refresh = () => { docs.refetch(); monitored.refetch(); if (tab === "consultas") runs.refetch(); if (tab === "arquivos") archives.refetch(); };

  const downloadXml = async (d: SefazDoc) => {
    if (!d.xml_path) { toast.error("Esta nota não tem o arquivo XML guardado."); return; }
    setDownloading(d.id);
    try {
      await downloadSefazXml(d.xml_path, `${d.access_key || `nota-${d.invoice_number || d.id}`}.xml`);
    } catch (e) {
      toast.error(`Não foi possível baixar o XML: ${(e as Error).message}`);
    } finally { setDownloading(null); }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3">
          <Landmark className="h-8 w-8 shrink-0 text-accent" />
          <div>
            <h1 className="font-display text-2xl font-bold text-foreground">Central SEFAZ</h1>
            <p className="text-muted-foreground">Notas capturadas na SEFAZ, consultas realizadas e empresas monitoradas</p>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button onClick={() => setQueryOpen(true)}><Bot className="mr-2 h-4 w-4" />Consultar notas</Button>
          <Button variant="outline" onClick={() => setSyncOpen(true)}><RefreshCw className="mr-2 h-4 w-4" />Sincronizar notas fiscais</Button>
          <Button variant="outline" onClick={refresh} disabled={docs.isFetching}>
            <RefreshCw className={cn("mr-2 h-4 w-4", docs.isFetching && "animate-spin")} />Atualizar
          </Button>
        </div>
      </div>

      <SefazManualQueryDialog open={queryOpen} onOpenChange={setQueryOpen} companies={monitoredCompanies}
        cnpjOf={(id) => (monitored.data ?? []).find((m) => m.company_id === id)?.cnpj ?? byId.get(id)?.cnpj}
        defaultCompany={company} defaultMonth={month} />

      <SefazSyncDialog
        open={syncOpen}
        onOpenChange={setSyncOpen}
        companies={monitoredCompanies}
        cnpjOf={(id) => (monitored.data ?? []).find((m) => m.company_id === id)?.cnpj ?? byId.get(id)?.cnpj}
        defaultCompany={company}
        defaultMonth={month || todayBrasilia().slice(0, 7)}
        onStarted={() => set({ tab: "sync" })}
      />

      <SefazApiStatusBar />

      <Card>
        <CardContent className="grid gap-3 py-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className="space-y-1.5 lg:col-span-2">
            <Label htmlFor="sefaz-empresa">Empresa</Label>
            <CompanyPicker id="sefaz-empresa" companies={monitoredCompanies} value={company} allLabel="Todas as empresas"
              onChange={(id) => set({ empresa: id || null, pg: null })} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="sefaz-comp">Competência</Label>
            <Input id="sefaz-comp" type="month" value={month} onChange={(e) => set({ comp: e.target.value || ALL, pg: null })} />
          </div>
          <div className="flex items-end">
            <Button variant="ghost" className="w-full sm:w-auto" disabled={!month} onClick={() => set({ comp: ALL, pg: null })}>
              Ver todas as competências
            </Button>
          </div>
        </CardContent>
      </Card>

      <Tabs value={tab} onValueChange={(v) => set({ tab: v === "documentos" ? null : v })}>
        <TabsList className="h-auto flex-wrap justify-start">
          <TabsTrigger value="documentos" className="gap-2"><FileText className="h-4 w-4" />Notas capturadas</TabsTrigger>
          <TabsTrigger value="consultas" className="gap-2"><History className="h-4 w-4" />Consultas</TabsTrigger>
          <TabsTrigger value="empresas" className="gap-2"><Building2 className="h-4 w-4" />Empresas monitoradas</TabsTrigger>
          <TabsTrigger value="arquivos" className="gap-2"><Download className="h-4 w-4" />Arquivos importados</TabsTrigger>
          <TabsTrigger value="api-docs" className="gap-2"><Download className="h-4 w-4" />Documentos na API</TabsTrigger>
          <TabsTrigger value="api-history" className="gap-2"><History className="h-4 w-4" />Histórico da API</TabsTrigger>
          <TabsTrigger value="sync" className="gap-2"><RefreshCw className="h-4 w-4" />Sincronizações</TabsTrigger>
        </TabsList>

        <TabsContent value="documentos" className="mt-6 space-y-4">
          <div className="grid gap-3 sm:grid-cols-3">
            <Card><CardContent className="p-4">
              <p className="text-sm text-muted-foreground">Notas encontradas</p>
              <p className="text-2xl font-bold" data-testid="sefaz-total-notas">{totals.count}</p>
            </CardContent></Card>
            <Card><CardContent className="p-4">
              <p className="flex items-center gap-1 text-sm text-muted-foreground"><ArrowDownLeft className="h-4 w-4 text-info" />Entradas ({totals.nEntradas})</p>
              <p className="text-2xl font-bold" data-testid="sefaz-total-entradas">{money(totals.entradas)}</p>
            </CardContent></Card>
            <Card><CardContent className="p-4">
              <p className="flex items-center gap-1 text-sm text-muted-foreground"><ArrowUpRight className="h-4 w-4 text-success" />Saídas ({totals.nSaidas})</p>
              <p className="text-2xl font-bold" data-testid="sefaz-total-saidas">{money(totals.saidas)}</p>
            </CardContent></Card>
          </div>

          <Card>
            <CardContent className="flex flex-col gap-3 py-4 sm:flex-row">
              <div className="relative flex-1">
                <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                <Input aria-label="Buscar nota" placeholder="Buscar por número, chave, emitente ou destinatário..." className="pl-9"
                  value={q} onChange={(e) => set({ q: e.target.value || null, pg: null })} />
              </div>
              <Select value={operation || "all"} onValueChange={(v) => set({ op: v === "all" ? null : v, pg: null })}>
                <SelectTrigger className="sm:w-[170px]" aria-label="Operação"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Entradas e saídas</SelectItem>
                  <SelectItem value="ENTRADA">Só entradas</SelectItem>
                  <SelectItem value="SAIDA">Só saídas</SelectItem>
                </SelectContent>
              </Select>
              <Select value={model || "all"} onValueChange={(v) => set({ modelo: v === "all" ? null : v, pg: null })}>
                <SelectTrigger className="sm:w-[150px]" aria-label="Tipo de nota"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">NF-e e NFC-e</SelectItem>
                  <SelectItem value="55">NF-e</SelectItem>
                  <SelectItem value="65">NFC-e</SelectItem>
                </SelectContent>
              </Select>
            </CardContent>
          </Card>

          <Card>
            <CardContent className="p-0">
              {docs.isLoading ? <Loading /> : docs.error ? <LoadError error={docs.error} /> : !filtered.length ? (
                <Empty text="Nenhuma nota encontrada para esses filtros." />
              ) : (
                <div className="overflow-x-auto">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Emissão</TableHead><TableHead>Nota</TableHead><TableHead>Operação</TableHead>
                        <TableHead>Emitente</TableHead><TableHead>Destinatário</TableHead>
                        {!company && <TableHead>Empresa</TableHead>}
                        <TableHead className="text-right">Valor</TableHead><TableHead>Situação</TableHead><TableHead className="text-right">Ações</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {visible.map((d) => (
                        <TableRow key={d.id}>
                          <TableCell className="whitespace-nowrap">{dateBR(d.issued_at)}</TableCell>
                          <TableCell className="whitespace-nowrap">
                            <span className="font-medium">{d.invoice_number || "—"}</span>
                            <span className="text-muted-foreground"> / {d.series || "—"}</span>
                            <span className="block text-xs text-muted-foreground">{docModelLabel(d.model)}</span>
                          </TableCell>
                          <TableCell>
                            <Badge className={TONE_CLASS[d.operation === "ENTRADA" ? "info" : "success"]}>{operationLabel(d.operation)}</Badge>
                          </TableCell>
                          <TableCell className="max-w-[220px]"><span className="block truncate" title={d.issuer_name ?? ""}>{d.issuer_name || "—"}</span></TableCell>
                          <TableCell className="max-w-[220px]"><span className="block truncate" title={d.receiver_name ?? ""}>{d.receiver_name || "Consumidor não identificado"}</span></TableCell>
                          {!company && <TableCell className="max-w-[180px]"><span className="block truncate">{nameOf(d.company_id)}</span></TableCell>}
                          <TableCell className="whitespace-nowrap text-right font-medium">{money(d.total)}</TableCell>
                          <TableCell><Badge className={TONE_CLASS[d.status === "autorizada" ? "success" : "warning"]}>{d.status || "—"}</Badge></TableCell>
                          <TableCell className="whitespace-nowrap text-right">
                            <Button size="sm" variant="ghost" onClick={() => setDetail(d)} aria-label={`Ver nota ${d.invoice_number}`}><Eye className="h-4 w-4" /></Button>
                            <Button size="sm" variant="ghost" disabled={downloading === d.id} onClick={() => downloadXml(d)} aria-label={`Baixar XML da nota ${d.invoice_number}`}>
                              {downloading === d.id ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />}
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
          {pages > 1 && (
            <div className="flex items-center justify-between text-sm text-muted-foreground">
              <span>Página {current} de {pages}</span>
              <div className="flex gap-2">
                <Button variant="outline" size="sm" disabled={current <= 1} onClick={() => set({ pg: String(current - 1) })}>Anterior</Button>
                <Button variant="outline" size="sm" disabled={current >= pages} onClick={() => set({ pg: String(current + 1) })}>Próxima</Button>
              </div>
            </div>
          )}
        </TabsContent>

        <TabsContent value="consultas" className="mt-6 space-y-4">
          <Card>
            <CardContent className="flex flex-col gap-3 py-4 sm:flex-row sm:items-center sm:justify-between">
              <p className="text-sm text-muted-foreground">Cada linha é uma busca feita no portal da SEFAZ para uma empresa e competência.</p>
              <Select value={runStatus || "all"} onValueChange={(v) => set({ st: v === "all" ? null : v })}>
                <SelectTrigger className="sm:w-[200px]" aria-label="Situação da consulta"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Todas as situações</SelectItem>
                  <SelectItem value="completed">Concluídas</SelectItem>
                  <SelectItem value="sem_dados">Sem documentos</SelectItem>
                  <SelectItem value="failed">Com falha</SelectItem>
                </SelectContent>
              </Select>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-0">
              {runs.isLoading ? <Loading /> : runs.error ? <LoadError error={runs.error} /> : !visibleRuns.length ? (
                <Empty text="Nenhuma consulta encontrada para esses filtros." />
              ) : (
                <div className="overflow-x-auto">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Data</TableHead><TableHead>Empresa</TableHead><TableHead>Competência</TableHead><TableHead>Consulta</TableHead>
                        <TableHead>Origem</TableHead><TableHead>Situação</TableHead><TableHead>Retorno</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {visibleRuns.map((r) => {
                        const st = runStatusInfo(r.status);
                        const files = Array.isArray(r.arquivos) ? r.arquivos : [];
                        const xmls = files.reduce((s: number, f: any) => s + (Number(f?.xml_count) || 0), 0);
                        return (
                          <TableRow key={r.id}>
                            <TableCell className="whitespace-nowrap">{dateTimeBR(r.finished_at || r.created_at)}</TableCell>
                            <TableCell>
                              <span className="block max-w-[220px] truncate">{r.company_id && byId.has(r.company_id) ? nameOf(r.company_id) : cnpjBR(r.cnpj)}</span>
                              <span className="block text-xs text-muted-foreground">{cnpjBR(r.cnpj)}</span>
                            </TableCell>
                            <TableCell>{competenciaLabel(r.competencia)}</TableCell>
                            <TableCell className="whitespace-nowrap">{r.documento || "—"} · {operationLabel(r.consulta)}</TableCell>
                            <TableCell>{r.requested_by ? "Pedida pela equipe" : "Automática"}</TableCell>
                            <TableCell><Badge className={TONE_CLASS[st.tone]}>{st.label}</Badge></TableCell>
                            <TableCell className="min-w-[240px] text-sm text-muted-foreground">
                              {xmls > 0 ? `${xmls} XML(s) em ${files.length} arquivo(s). ` : ""}{r.mensagem || (xmls ? "" : "—")}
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
        </TabsContent>

        <TabsContent value="empresas" className="mt-6">
          <Card>
            <CardContent className="p-0">
              {monitored.isLoading ? <Loading /> : monitored.error ? <LoadError error={monitored.error} /> : !monitored.data?.length ? (
                <Empty text="Nenhuma empresa está sendo monitorada na SEFAZ." />
              ) : (
                <div className="overflow-x-auto">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Empresa</TableHead><TableHead>Certificado</TableHead><TableHead>Consulta automática</TableHead>
                        <TableHead>Última atualização</TableHead><TableHead>Próxima consulta</TableHead><TableHead>Situação</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {monitored.data.filter((m) => !company || m.company_id === company).map((m) => {
                        const err = m.sync_error || m.ultimo_erro;
                        const expired = m.certificado_validade && new Date(m.certificado_validade) < new Date();
                        return (
                          <TableRow key={m.id}>
                            <TableCell>
                              <span className="block max-w-[260px] truncate font-medium">{nameOf(m.company_id)}</span>
                              <span className="block text-xs text-muted-foreground">{cnpjBR(m.cnpj)}</span>
                            </TableCell>
                            <TableCell>
                              <Badge className={TONE_CLASS[!m.certificado_configurado ? "warning" : expired ? "danger" : "success"]}>
                                {!m.certificado_configurado ? "Não configurado" : expired ? "Vencido" : "Configurado"}
                              </Badge>
                              {m.certificado_validade && <span className="block text-xs text-muted-foreground">Validade {dateBR(m.certificado_validade)}</span>}
                            </TableCell>
                            <TableCell>{m.auto_query_enabled ? `A cada ${m.query_interval_hours ?? 24} h` : "Desligada"}</TableCell>
                            <TableCell className="whitespace-nowrap">{dateTimeBR(m.last_document_sync)}</TableCell>
                            <TableCell className="whitespace-nowrap">{m.auto_query_enabled ? dateTimeBR(m.next_query_at) : "—"}</TableCell>
                            <TableCell>
                              <Badge className={TONE_CLASS[!m.ativo ? "neutral" : err ? "danger" : "success"]}>
                                {!m.ativo ? "Inativa" : err ? "Com erro" : "Sincronizada"}
                              </Badge>
                              {err && <span className="mt-1 block max-w-[260px] text-xs text-destructive">{err}</span>}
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
        </TabsContent>

        <TabsContent value="arquivos" className="mt-6">
          <Card>
            <CardContent className="p-0">
              {archives.isLoading ? <Loading /> : archives.error ? <LoadError error={archives.error} /> : !archives.data?.length ? (
                <Empty text="Nenhum arquivo importado para esses filtros." />
              ) : (
                <div className="overflow-x-auto">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Arquivo</TableHead><TableHead>Empresa</TableHead><TableHead>Competência</TableHead><TableHead>Operação</TableHead>
                        <TableHead className="text-right">Notas importadas</TableHead><TableHead>Conferido em</TableHead><TableHead>Situação</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {archives.data.map((a) => (
                        <TableRow key={a.id}>
                          <TableCell className="max-w-[280px]"><span className="block truncate" title={a.filename}>{a.filename}</span></TableCell>
                          <TableCell className="max-w-[200px]"><span className="block truncate">{nameOf(a.company_id)}</span></TableCell>
                          <TableCell>{competenciaLabel(a.competencia)}</TableCell>
                          <TableCell>{operationLabel(a.operation)}</TableCell>
                          <TableCell className="text-right">{a.imported_count ?? 0} de {a.xml_count ?? 0}</TableCell>
                          <TableCell className="whitespace-nowrap">{dateTimeBR(a.last_checked_at)}</TableCell>
                          <TableCell>
                            <Badge className={TONE_CLASS[a.error ? "danger" : a.complete ? "success" : "warning"]}>
                              {a.error ? "Com erro" : a.complete ? "Completo" : "Incompleto"}
                            </Badge>
                            {a.error && <span className="mt-1 block max-w-[240px] text-xs text-destructive">{a.error}</span>}
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="api-docs" className="mt-6">
          <SefazApiDocumentsTab
            cnpj={(company ? (monitored.data ?? []).find((m) => m.company_id === company)?.cnpj ?? byId.get(company)?.cnpj : null) ?? null}
            competencia={competencia} consulta={operation || null} />
        </TabsContent>

        <TabsContent value="api-history" className="mt-6">
          <SefazApiHistoryTab cnpj={company ? (monitored.data ?? []).find((m) => m.company_id === company)?.cnpj ?? byId.get(company)?.cnpj : null} />
        </TabsContent>

        <TabsContent value="sync" className="mt-6 space-y-4">
          {activeSync && <SefazSyncProgressCard job={activeSync} />}
          <SefazSyncHistoryTab companyId={company || null} nameOf={nameOf} />
        </TabsContent>
      </Tabs>

      <Sheet open={!!detail} onOpenChange={(o) => !o && setDetail(null)}>
        <SheetContent className="w-full overflow-y-auto sm:max-w-2xl">
          {detail && (
            <>
              <SheetHeader>
                <SheetTitle>{docModelLabel(detail.model)} nº {detail.invoice_number || "—"} · série {detail.series || "—"}</SheetTitle>
                <SheetDescription>{operationLabel(detail.operation)} · emitida em {dateBR(detail.issued_at)} · {nameOf(detail.company_id)}</SheetDescription>
              </SheetHeader>
              <div className="mt-6 space-y-5 text-sm">
                <div className="grid gap-4 sm:grid-cols-2">
                  <div><p className="text-xs text-muted-foreground">Emitente</p><p className="font-medium">{detail.issuer_name || "—"}</p><p className="text-muted-foreground">{cnpjBR(detail.issuer_document)}</p></div>
                  <div><p className="text-xs text-muted-foreground">Destinatário</p><p className="font-medium">{detail.receiver_name || "Consumidor não identificado"}</p><p className="text-muted-foreground">{detail.receiver_document ? cnpjBR(detail.receiver_document) : "—"}</p></div>
                  <div><p className="text-xs text-muted-foreground">Finalidade</p><p>{docPurposeLabel(detail.purpose)}</p></div>
                  <div><p className="text-xs text-muted-foreground">Situação</p><p>{detail.status || "—"}</p></div>
                  <div><p className="text-xs text-muted-foreground">Competência</p><p>{competenciaLabel(detail.competencia)}</p></div>
                  <div><p className="text-xs text-muted-foreground">Valor total</p><p className="text-base font-bold">{money(detail.total)}</p></div>
                </div>
                <div>
                  <p className="text-xs text-muted-foreground">Chave de acesso</p>
                  <p className="break-all font-mono text-xs">{detail.access_key || "—"}</p>
                </div>
                <div>
                  <p className="mb-2 font-medium">Itens da nota</p>
                  {Array.isArray(detail.items) && detail.items.length ? (
                    <div className="overflow-x-auto rounded-md border">
                      <Table>
                        <TableHeader><TableRow>
                          <TableHead>Produto</TableHead><TableHead>NCM</TableHead><TableHead>CFOP</TableHead>
                          <TableHead className="text-right">Qtd.</TableHead><TableHead className="text-right">Unitário</TableHead><TableHead className="text-right">Total</TableHead>
                        </TableRow></TableHeader>
                        <TableBody>
                          {detail.items.map((it: any, i: number) => (
                            <TableRow key={i}>
                              <TableCell>{it?.name || "—"}{it?.code ? <span className="block text-xs text-muted-foreground">Cód. {it.code}</span> : null}</TableCell>
                              <TableCell>{it?.ncm || "—"}</TableCell><TableCell>{it?.cfop || "—"}</TableCell>
                              <TableCell className="whitespace-nowrap text-right">{Number(it?.quantity ?? 0).toLocaleString("pt-BR")} {it?.unit || ""}</TableCell>
                              <TableCell className="whitespace-nowrap text-right">{money(it?.unit_price)}</TableCell>
                              <TableCell className="whitespace-nowrap text-right">{money(it?.total)}</TableCell>
                            </TableRow>
                          ))}
                        </TableBody>
                      </Table>
                    </div>
                  ) : <p className="text-muted-foreground">Esta nota não tem itens registrados.</p>}
                </div>
                <Button onClick={() => downloadXml(detail)} disabled={downloading === detail.id}>
                  {downloading === detail.id ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Download className="mr-2 h-4 w-4" />}Baixar XML
                </Button>
              </div>
            </>
          )}
        </SheetContent>
      </Sheet>
    </div>
  );
}
