import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import {
  AlertTriangle, Copy, Download, Eye, FileDown, FileText, Loader2, RefreshCw, Search, ShieldCheck, Import,
} from "lucide-react";
import InboundInvoiceDetailSheet from "./InboundInvoiceDetailSheet";
import ManifestDialog, { type ManifestType } from "./ManifestDialog";
import { NFeAnalyzerDialog } from "@/components/cliente/NFeAnalyzerDialog";

const brl = (v: unknown) => (Number(v ?? 0) || 0).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const dt = (v: unknown) => {
  if (!v) return "—";
  const d = new Date(String(v));
  return isNaN(d.getTime()) ? "—" : d.toLocaleDateString("pt-BR");
};
const dtHora = (v: unknown) => {
  if (!v) return "";
  const d = new Date(String(v));
  return isNaN(d.getTime()) ? "" : d.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });
};

const cnpjFmt = (v: unknown) => {
  const d = String(v ?? "").replace(/\D/g, "");
  if (d.length === 14) return d.replace(/^(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})$/, "$1.$2.$3/$4-$5");
  if (d.length === 11) return d.replace(/^(\d{3})(\d{3})(\d{3})(\d{2})$/, "$1.$2.$3-$4");
  return String(v ?? "");
};

const UF_BY_CODE: Record<string, string> = {
  "11": "RO", "12": "AC", "13": "AM", "14": "RR", "15": "PA", "16": "AP", "17": "TO",
  "21": "MA", "22": "PI", "23": "CE", "24": "RN", "25": "PB", "26": "PE", "27": "AL", "28": "SE", "29": "BA",
  "31": "MG", "32": "ES", "33": "RJ", "35": "SP",
  "41": "PR", "42": "SC", "43": "RS",
  "50": "MS", "51": "MT", "52": "GO", "53": "DF",
};
const ufFromKey = (key: unknown) => UF_BY_CODE[String(key ?? "").slice(0, 2)] ?? "";
const numeroFromKey = (key: unknown) => {
  const k = String(key ?? "").replace(/\D/g, "");
  return k.length === 44 ? String(Number(k.slice(25, 34))) : null;
};
const serieFromKey = (key: unknown) => {
  const k = String(key ?? "").replace(/\D/g, "");
  return k.length === 44 ? String(Number(k.slice(22, 25))) : null;
};

const MANIFEST_LABEL: Record<string, string> = {
  none: "Pendente",
  awareness: "Ciência",
  confirmed: "Confirmada",
  confirmation: "Confirmada",
  unknownOperation: "Desconhecida",
  operationNotPerformed: "Não realizada",
};
const STATUS_LABEL: Record<string, string> = {
  authorized: "Autorizada",
  cancelled: "Cancelada",
  canceled: "Cancelada",
  denied: "Denegada",
  denegated: "Denegada",
};

/** Decodifica base64 em bytes sem estourar a pilha com arquivos grandes. */
const b64ToBytes = (b64: string) => {
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return bytes;
};


/** Lê a mensagem real devolvida pela edge function, mesmo em respostas de erro (não-2xx). */
const invokeInbound = async (body: Record<string, unknown>) => {
  const { data, error } = await supabase.functions.invoke("spedy-inbound-invoices", { body });
  if (error) {
    let detail: any = (data as any)?.error ?? null;
    let payload: any = data;
    try {
      const ctx = (error as any)?.context;
      if (ctx && typeof ctx.json === "function") {
        payload = await ctx.json();
        detail = payload?.error ?? detail;
      }
    } catch {
      /* corpo não-JSON: mantém a mensagem original */
    }
    const err = new Error(detail || error.message || "Falha ao comunicar com a Spedy");
    (err as any).payload = payload;
    (err as any).status = payload?.status ?? (error as any)?.context?.status;
    (err as any).retryAfterSeconds = payload?.retryAfterSeconds;
    (err as any).nextAllowedSyncAt = payload?.nextAllowedSyncAt;
    throw err;
  }
  if ((data as any)?.error) {
    const err = new Error((data as any).error);
    (err as any).payload = data;
    (err as any).status = (data as any)?.status;
    (err as any).code = (data as any)?.code;
    (err as any).retryAfterSeconds = (data as any)?.retryAfterSeconds;
    (err as any).nextAllowedSyncAt = (data as any)?.nextAllowedSyncAt;
    throw err;
  }
  return data as any;
};

const isCertificateError = (message?: string) =>
  /certificado digital/i.test(message ?? "");


interface Props {
  companyId?: string;
}

export default function NotasRecebidasTab({ companyId }: Props) {
  const queryClient = useQueryClient();
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>("todas");
  const [detail, setDetail] = useState<any | null>(null);
  const [manifestTarget, setManifestTarget] = useState<any | null>(null);
  const [importXmls, setImportXmls] = useState<{ fileName: string; content: string }[] | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ kind: "certificado" | "limite" | "erro"; message: string } | null>(null);

  const handleSpedyError = (e: any, fallback: string) => {
    const message = e?.message || fallback;
    if (isCertificateError(message)) {
      setNotice({
        kind: "certificado",
        message:
          "A SEFAZ só libera as NF-e recebidas com o certificado digital A1 enviado na Spedy no MESMO ambiente que está ativo (Homologação e Produção são contas separadas). Peça ao escritório para abrir Fiscal → Emissão, conferir o 'Ambiente do certificado' e reenviar o arquivo .PFX no ambiente ativo. Depois use 'Verificar na Spedy' e tente novamente.",

      });
      toast.error("Certificado digital obrigatório para buscar notas recebidas.");
      return;
    }
    if (e?.status === 429) {
      const secs = Number(e?.retryAfterSeconds ?? 0);
      const quando = e?.nextAllowedSyncAt
        ? new Date(e.nextAllowedSyncAt).toLocaleString("pt-BR")
        : secs > 0
          ? `em aproximadamente ${Math.ceil(secs / 60)} minuto(s)`
          : "em alguns minutos";
      const msg = `A SEFAZ limita a frequência de consultas. Nova busca liberada ${e?.nextAllowedSyncAt ? `em ${quando}` : quando}.`;
      setNotice({ kind: "limite", message: msg });
      toast.error(msg);
      return;
    }
    setNotice({ kind: "erro", message });
    toast.error(message);
  };

  const { data: invoices = [], isLoading } = useQuery({
    queryKey: ["inbound-invoices", companyId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("inbound_invoices" as any)
        .select("*")
        .eq("company_id", companyId)
        .order("emissao", { ascending: false })
        .limit(500);
      if (error) throw error;
      return (data ?? []) as any[];
    },
    enabled: !!companyId,
  });

  const purchaseIds = Array.from(new Set(invoices.map((i) => i.purchase_id).filter(Boolean))) as string[];

  const { data: purchaseStatus = {} } = useQuery({
    queryKey: ["inbound-invoices-purchase-status", companyId, purchaseIds.join(",")],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("purchases")
        .select("id, status")
        .in("id", purchaseIds);
      if (error) throw error;
      const map: Record<string, string> = {};
      (data ?? []).forEach((p: any) => { map[p.id] = p.status; });
      return map;
    },
    enabled: purchaseIds.length > 0,
  });

  const receivingBadge = (purchaseId?: string | null) => {
    if (!purchaseId) return null;
    const st = (purchaseStatus as Record<string, string>)[purchaseId];
    if (!st) return null;
    if (st === "recebido")
      return <Badge variant="outline" className="text-[10px] border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300">Recebida</Badge>;
    if (st === "parcialmente_recebido")
      return <Badge variant="outline" className="text-[10px] border-cyan-500/40 bg-cyan-500/10 text-cyan-700 dark:text-cyan-300">Recebendo</Badge>;
    return <Badge variant="outline" className="text-[10px] border-amber-500/40 bg-amber-500/10 text-amber-700 dark:text-amber-300">Pendente de recebimento</Badge>;
  };

  const syncMutation = useMutation({
    mutationFn: async () => {
      setNotice(null);
      await invokeInbound({ action: "sync", companyId });
      return invokeInbound({ action: "list", companyId });
    },
    onSuccess: (res: any) => {
      toast.success(`${res?.count ?? 0} nota(s) sincronizada(s) da SEFAZ.`);
      queryClient.invalidateQueries({ queryKey: ["inbound-invoices", companyId] });
    },
    onError: (e: any) => handleSpedyError(e, "Falha ao sincronizar notas recebidas"),
  });

  const refreshMutation = useMutation({
    mutationFn: async () => {
      setNotice(null);
      return invokeInbound({ action: "list", companyId });
    },
    onSuccess: (res: any) => {
      toast.success(`${res?.count ?? 0} nota(s) atualizada(s).`);
      queryClient.invalidateQueries({ queryKey: ["inbound-invoices", companyId] });
    },
    onError: (e: any) => handleSpedyError(e, "Falha ao buscar notas recebidas"),
  });


  const manifestMutation = useMutation({
    mutationFn: async ({ invoice, type, justification }: { invoice: any; type: ManifestType; justification: string }) =>
      invokeInbound({
        action: "manifest",
        companyId,
        invoiceId: invoice.spedy_id,
        manifestation: { type, justification },
      }),
    onSuccess: () => {
      toast.success("Manifestação enviada.");
      setManifestTarget(null);
      queryClient.invalidateQueries({ queryKey: ["inbound-invoices", companyId] });
    },
    onError: (e: any) => toast.error(e.message || "Falha ao manifestar a nota"),
  });

  const downloadFile = async (invoice: any, kind: "xml" | "pdf") => {
    setBusyId(`${invoice.id}-${kind}`);
    try {
      const res = await invokeInbound({ action: kind, companyId, invoiceId: invoice.spedy_id });
      const blob = new Blob([b64ToBytes(res.content)], { type: res.contentType });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `NFe-${invoice.numero ?? invoice.access_key}.${kind}`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 5000);
    } catch (e: any) {
      toast.error(e.message || "Não foi possível baixar o arquivo");
    } finally {
      setBusyId(null);
    }
  };

  /** Abre a DANFE em uma nova aba, sem baixar o arquivo. */
  const viewDanfe = async (invoice: any) => {
    setBusyId(`${invoice.id}-view`);
    try {
      const res = await invokeInbound({ action: "pdf", companyId, invoiceId: invoice.spedy_id });
      const blob = new Blob([b64ToBytes(res.content)], { type: res.contentType || "application/pdf" });
      const url = URL.createObjectURL(blob);
      const win = window.open(url, "_blank");
      if (!win) toast.error("O navegador bloqueou a nova aba. Libere pop-ups para visualizar a DANFE.");
      setTimeout(() => URL.revokeObjectURL(url), 60000);
    } catch (e: any) {
      toast.error(e.message || "Não foi possível visualizar a DANFE");
    } finally {
      setBusyId(null);
    }
  };

  const copyKey = async (key: string) => {
    try {
      await navigator.clipboard.writeText(String(key ?? ""));
      toast.success("Chave de acesso copiada.");
    } catch {
      toast.error("Não foi possível copiar a chave.");
    }
  };

  /** Baixa o XML na Spedy e abre o importador de NF-e já com a nota carregada. */
  const importInvoice = async (invoice: any) => {
    setBusyId(`${invoice.id}-import`);
    try {
      const res = await invokeInbound({ action: "xml", companyId, invoiceId: invoice.spedy_id });
      const xml = new TextDecoder().decode(b64ToBytes(res.content));
      setImportXmls([{ fileName: `NFe-${invoice.numero ?? invoice.access_key}.xml`, content: xml }]);
      await supabase
        .from("inbound_invoices" as any)
        .update({ imported_at: new Date().toISOString() })
        .eq("id", invoice.id);
    } catch (e: any) {
      toast.error(e.message || "Não foi possível carregar o XML desta nota");
    } finally {
      setBusyId(null);
    }
  };


  const isPendente = (inv: any) => !inv.manifestation_status || inv.manifestation_status === "none";

  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase();
    return invoices.filter((inv) => {
      if (statusFilter === "pendentes" && !isPendente(inv)) return false;
      if (statusFilter === "manifestadas" && isPendente(inv)) return false;
      if (statusFilter === "importadas" && !inv.imported_at) return false;
      if (statusFilter === "nao_importadas" && inv.imported_at) return false;
      if (!term) return true;
      return [inv.numero, inv.serie, inv.nsu, inv.emitente_nome, inv.emitente_cnpj, inv.access_key]
        .some((v) => String(v ?? "").toLowerCase().includes(term));
    });
  }, [invoices, search, statusFilter]);

  const pendentes = invoices.filter(isPendente).length;
  const naoImportadas = invoices.filter((i) => !i.imported_at).length;
  const totalFiltrado = filtered.reduce((s, i) => s + Number(i.valor_total ?? 0), 0);


  return (
    <div className="space-y-4">
      {notice && (
        <div
          className={`flex items-start gap-2 rounded-md border p-3 text-sm ${
            notice.kind === "erro"
              ? "border-destructive/40 bg-destructive/10 text-destructive"
              : "border-amber-500/40 bg-amber-500/10 text-amber-600 dark:text-amber-400"
          }`}
        >
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
          <div className="space-y-1">
            <p className="font-medium">
              {notice.kind === "certificado"
                ? "Certificado digital necessário"
                : notice.kind === "limite"
                  ? "Limite de consulta da SEFAZ"
                  : "Não foi possível buscar as notas"}
            </p>
            <p className="opacity-90">{notice.message}</p>
          </div>
        </div>
      )}

      <div className="grid gap-3 grid-cols-2 md:grid-cols-4">

        <Card className="border-border/60 bg-card/80 shadow-sm">
          <CardContent className="p-3">
            <p className="text-xs text-muted-foreground">Notas recebidas</p>
            <p className="text-xl font-semibold text-foreground">{invoices.length}</p>
          </CardContent>
        </Card>
        <Card className="border-amber-500/30 bg-amber-500/5 shadow-sm">
          <CardContent className="p-3">
            <p className="text-xs text-muted-foreground">Sem manifestação</p>
            <p className="text-xl font-semibold text-amber-600 dark:text-amber-400">{pendentes}</p>
          </CardContent>
        </Card>
        <Card className="border-cyan-500/30 bg-cyan-500/5 shadow-sm">
          <CardContent className="p-3">
            <p className="text-xs text-muted-foreground">Não importadas</p>
            <p className="text-xl font-semibold text-cyan-600 dark:text-cyan-400">{naoImportadas}</p>
          </CardContent>
        </Card>
        <Card className="border-primary/30 bg-primary/5 shadow-sm">
          <CardContent className="p-3">
            <p className="text-xs text-muted-foreground">Valor total</p>
            <p className="text-xl font-semibold text-foreground">{brl(invoices.reduce((s, i) => s + Number(i.valor_total ?? 0), 0))}</p>
          </CardContent>
        </Card>
      </div>

      <div className="flex flex-wrap items-center gap-2 rounded-lg border border-border/60 bg-muted/30 p-2">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="absolute left-2 top-2.5 h-4 w-4 text-muted-foreground" />
          <Input className="pl-8 bg-background" placeholder="Buscar por número, fornecedor, CNPJ ou chave" value={search} onChange={(e) => setSearch(e.target.value)} />
        </div>
        <Select value={statusFilter} onValueChange={setStatusFilter}>
          <SelectTrigger className="w-[190px] bg-background"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="todas">Todas</SelectItem>
            <SelectItem value="pendentes">Sem manifestação</SelectItem>
            <SelectItem value="manifestadas">Manifestadas</SelectItem>
            <SelectItem value="nao_importadas">Não importadas</SelectItem>
            <SelectItem value="importadas">Importadas</SelectItem>
          </SelectContent>
        </Select>
        <Button variant="outline" onClick={() => refreshMutation.mutate()} disabled={refreshMutation.isPending || !companyId}>
          {refreshMutation.isPending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <RefreshCw className="mr-2 h-4 w-4" />}
          Atualizar
        </Button>
        <Button onClick={() => syncMutation.mutate()} disabled={syncMutation.isPending || !companyId}>
          {syncMutation.isPending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Download className="mr-2 h-4 w-4" />}
          Buscar na SEFAZ
        </Button>
      </div>

      <Card className="border-border/60 bg-card overflow-hidden">
        <CardContent className="p-0 overflow-x-auto">
          <Table>
            <TableHeader className="bg-muted/60 dark:bg-muted/30">
              <TableRow className="hover:bg-transparent border-border/60">
                <TableHead className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Nota</TableHead>
                <TableHead className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Fornecedor</TableHead>
                <TableHead className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Chave de acesso</TableHead>
                <TableHead className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Emissão</TableHead>
                <TableHead className="text-right text-xs font-semibold uppercase tracking-wide text-muted-foreground">Valor</TableHead>
                <TableHead className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Manifestação</TableHead>
                <TableHead className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Situação</TableHead>
                <TableHead className="text-right text-xs font-semibold uppercase tracking-wide text-muted-foreground">Ações</TableHead>
              </TableRow>
            </TableHeader>

            <TableBody>
              {isLoading && (
                <TableRow><TableCell colSpan={8} className="py-8 text-center text-sm text-muted-foreground">Carregando…</TableCell></TableRow>
              )}
              {!isLoading && filtered.length === 0 && (
                <TableRow><TableCell colSpan={8} className="py-8 text-center text-sm text-muted-foreground">
                  Nenhuma NF-e recebida. Use "Buscar na SEFAZ" para sincronizar.
                </TableCell></TableRow>
              )}
              {filtered.map((inv) => {
                const numero = inv.numero ?? numeroFromKey(inv.access_key);
                const serie = inv.serie ?? serieFromKey(inv.access_key);
                const uf = ufFromKey(inv.access_key);
                const manifest = String(inv.manifestation_status ?? "none");
                const pendente = isPendente(inv);
                const situacao = STATUS_LABEL[String(inv.status ?? "")] ?? (inv.is_complete ? "Completa" : "Resumo");
                const cancelada = /cancel|deneg/i.test(String(inv.status ?? ""));
                return (
                  <TableRow
                    key={inv.id}
                    className="cursor-pointer border-border/50 transition-colors hover:bg-muted/50 dark:hover:bg-muted/20"
                    onClick={() => setDetail(inv)}
                  >
                    <TableCell className="text-xs align-top">
                      <div className="font-semibold text-foreground">
                        Nº {numero ?? "—"}{serie ? ` • Série ${serie}` : ""}
                      </div>
                      <div className="text-[10px] text-muted-foreground">
                        {inv.nsu ? `NSU ${inv.nsu}` : ""}
                        {inv.environment_type === "homologation" ? " • Homologação" : ""}
                      </div>
                    </TableCell>
                    <TableCell className="text-xs align-top max-w-[260px]">
                      <div className="font-medium text-foreground break-words">{inv.emitente_nome ?? "—"}</div>
                      <div className="text-[10px] text-muted-foreground">
                        {cnpjFmt(inv.emitente_cnpj)}{uf ? ` • ${uf}` : ""}
                      </div>
                    </TableCell>
                    <TableCell className="align-top" onClick={(e) => e.stopPropagation()}>
                      <div className="flex items-center gap-1">
                        <span className="font-mono text-[10px] text-muted-foreground break-all max-w-[190px]">
                          {String(inv.access_key ?? "")}
                        </span>
                        <Button size="icon" variant="ghost" className="h-6 w-6 shrink-0" title="Copiar chave" onClick={() => copyKey(inv.access_key)}>
                          <Copy className="h-3 w-3" />
                        </Button>
                      </div>
                    </TableCell>
                    <TableCell className="text-xs align-top">
                      <div className="text-foreground">{dt(inv.emissao)}</div>
                      <div className="text-[10px] text-muted-foreground">{dtHora(inv.emissao)}</div>
                    </TableCell>
                    <TableCell className="text-right text-xs font-semibold tabular-nums text-foreground align-top">{brl(inv.valor_total)}</TableCell>
                    <TableCell className="align-top">
                      {pendente
                        ? <Badge variant="outline" className="text-[10px] border-amber-500/40 bg-amber-500/10 text-amber-700 dark:text-amber-300">Pendente</Badge>
                        : <Badge variant="outline" className="text-[10px] border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300">{MANIFEST_LABEL[manifest] ?? manifest}</Badge>}
                    </TableCell>
                    <TableCell className="align-top">
                      <div className="flex flex-col items-start gap-1">
                        <Badge
                          variant="outline"
                          className={`text-[10px] ${
                            cancelada
                              ? "border-destructive/40 bg-destructive/10 text-destructive"
                              : "border-border/70 bg-muted/60 text-foreground/80 dark:bg-muted/25"
                          }`}
                        >
                          {situacao}
                        </Badge>
                        {inv.imported_at && <Badge className="text-[10px]">Importada</Badge>}
                        {receivingBadge(inv.purchase_id)}
                      </div>
                    </TableCell>

                    <TableCell className="text-right align-top" onClick={(e) => e.stopPropagation()}>
                      <div className="flex justify-end gap-1">
                        <Button size="sm" variant="ghost" title="Manifestar" onClick={() => setManifestTarget(inv)}>
                          <ShieldCheck className="h-4 w-4" />
                        </Button>
                        <Button size="sm" variant="ghost" title="Visualizar DANFE" disabled={!inv.is_complete || busyId === `${inv.id}-view`} onClick={() => viewDanfe(inv)}>
                          {busyId === `${inv.id}-view` ? <Loader2 className="h-4 w-4 animate-spin" /> : <Eye className="h-4 w-4" />}
                        </Button>
                        <Button size="sm" variant="ghost" title="Baixar XML" disabled={!inv.is_complete || busyId === `${inv.id}-xml`} onClick={() => downloadFile(inv, "xml")}>
                          {busyId === `${inv.id}-xml` ? <Loader2 className="h-4 w-4 animate-spin" /> : <FileDown className="h-4 w-4" />}
                        </Button>
                        <Button size="sm" variant="ghost" title="Baixar DANFE" disabled={!inv.is_complete || busyId === `${inv.id}-pdf`} onClick={() => downloadFile(inv, "pdf")}>
                          {busyId === `${inv.id}-pdf` ? <Loader2 className="h-4 w-4 animate-spin" /> : <FileText className="h-4 w-4" />}
                        </Button>
                        <Button size="sm" variant="ghost" title="Importar como compra" disabled={!inv.is_complete || busyId === `${inv.id}-import`} onClick={() => importInvoice(inv)}>
                          {busyId === `${inv.id}-import` ? <Loader2 className="h-4 w-4 animate-spin" /> : <Import className="h-4 w-4" />}
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                );
              })}
              {!isLoading && filtered.length > 0 && (
                <TableRow className="border-border/60 bg-muted/50 hover:bg-muted/50 dark:bg-muted/20">
                  <TableCell colSpan={4} className="text-xs font-medium text-muted-foreground">
                    {filtered.length} nota(s) listada(s)
                  </TableCell>
                  <TableCell className="text-right text-xs font-semibold tabular-nums text-foreground">{brl(totalFiltrado)}</TableCell>
                  <TableCell colSpan={3} />
                </TableRow>
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>


      <InboundInvoiceDetailSheet open={!!detail} onOpenChange={(o) => !o && setDetail(null)} invoice={detail} />

      <ManifestDialog
        open={!!manifestTarget}
        onOpenChange={(o) => !o && setManifestTarget(null)}
        invoiceLabel={manifestTarget ? `NF-e ${manifestTarget.numero ?? ""} — ${manifestTarget.emitente_nome ?? ""}` : undefined}
        loading={manifestMutation.isPending}
        onConfirm={(type, justification) =>
          manifestTarget && manifestMutation.mutate({ invoice: manifestTarget, type, justification })
        }
      />

      <NFeAnalyzerDialog
        open={!!importXmls}
        onOpenChange={(o) => {
          if (!o) {
            setImportXmls(null);
            queryClient.invalidateQueries({ queryKey: ["inbound-invoices", companyId] });
            queryClient.invalidateQueries({ queryKey: ["purchases"] });
          }
        }}
        companyId={companyId}
        initialXmls={importXmls ?? undefined}
      />
    </div>
  );
}
