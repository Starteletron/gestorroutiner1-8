import { useId, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { Bot, Download, ExternalLink, History, Loader2, Search } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useMediaViewer } from "@/components/ui/MediaViewer";
import { SefazManualQueryDialog } from "@/components/app/central/SefazManualQueryDialog";
import { useFiscalInvoiceHistory } from "@/hooks/useFiscalInvoiceHistory";
import { useOfficeCompanies } from "@/hooks/useOfficeCompanies";
import { TONE_CLASS, dateBR, money, type Tone } from "@/lib/central-rules";
import {
  INVOICE_KIND_FILTERS, filterInvoiceRows, kindLabel, movementSummary, type InvoiceKindFilter, type InvoiceRow, type MovementKind,
} from "@/lib/fiscal-movement";
import { downloadSefazXml } from "@/lib/sefaz-xml";
import { cn } from "@/lib/utils";

const KIND_TONE: Record<MovementKind, Tone> = {
  compras: "warning", vendas: "success", servicos_prestados: "info", servicos_tomados: "info", outras: "neutral",
};
const SOURCE_LABEL: Record<InvoiceRow["source"], string> = {
  sefaz: "Capturada na SEFAZ", recebida: "Recebida do fornecedor", emitida: "Emitida pelo sistema", anexada: "Anexada pelo escritório",
};
const PAGE = 100;
const MONTH = /^\d{4}-\d{2}$/;

/** Notas de compra, venda e serviço da empresa, com filtros para achar notas de meses passados. */
export function FiscalInvoiceHistory({ companyId, competenceAnoMes }: { companyId: string; competenceAnoMes: string }) {
  const uid = useId();
  const { openMedia } = useMediaViewer();
  const [params, setParams] = useSearchParams();
  const [shown, setShown] = useState(PAGE);
  const [busy, setBusy] = useState<string | null>(null);
  const [queryOpen, setQueryOpen] = useState(false);
  const { companies, byId } = useOfficeCompanies();
  const company = byId.get(companyId);
  const dialogCompanies = company ? [company] : companies;

  const from = MONTH.test(params.get("nfh_de") ?? "") ? params.get("nfh_de")! : competenceAnoMes;
  const to = MONTH.test(params.get("nfh_ate") ?? "") ? params.get("nfh_ate")! : competenceAnoMes;
  // Tipo e busca filtram a lista já carregada; ficam locais para não disputar a URL com o período.
  const [kind, setKindState] = useState<InvoiceKindFilter>("");
  const [q, setQState] = useState("");
  const setKind = (k: InvoiceKindFilter) => { setShown(PAGE); setKindState(k); };
  const setQ = (v: string) => { setShown(PAGE); setQState(v); };
  const set = (p: Record<string, string | null>) => {
    setShown(PAGE);
    setParams((prev) => {
      const next = new URLSearchParams(prev);
      for (const [k, v] of Object.entries(p)) { if (v) next.set(k, v); else next.delete(k); }
      return next;
    }, { replace: true });
  };

  const { data, isLoading, error } = useFiscalInvoiceHistory(companyId, from, to);
  const rows = useMemo(() => filterInvoiceRows(data ?? [], { kind, q }), [data, kind, q]);
  const totals = useMemo(() => movementSummary((data ?? []).map((r) => ({ key: null, kind: r.kind, value: r.value }))), [data]);
  const services = totals.byKind.servicos_prestados.count + totals.byKind.servicos_tomados.count;
  const servicesValue = totals.byKind.servicos_prestados.value + totals.byKind.servicos_tomados.value;

  const open = async (r: InvoiceRow) => {
    if (!r.file) return;
    if (r.source !== "sefaz") { openMedia(r.file); return; }
    setBusy(r.id);
    try { await downloadSefazXml(r.file, `${r.key || `nota-${r.number || r.id}`}.xml`); }
    catch (e) { toast.error(`Não foi possível baixar o XML: ${(e as Error).message}`); }
    finally { setBusy(null); }
  };

  const cards: { label: string; n: number; v: number; value: InvoiceKindFilter }[] = [
    { label: "Compras", n: totals.byKind.compras.count, v: totals.byKind.compras.value, value: "compras" },
    { label: "Vendas", n: totals.byKind.vendas.count, v: totals.byKind.vendas.value, value: "vendas" },
    { label: "Serviços", n: services, v: servicesValue, value: "servicos" },
  ];

  return (
    <Card className="mt-6">
      <CardHeader className="pb-3">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <CardTitle className="flex items-center gap-2 text-base"><History className="h-4 w-4" />Notas de compra, venda e serviço</CardTitle>
            <CardDescription>Todas as notas da empresa no período escolhido, incluindo as capturadas pelo robô na Central SEFAZ. Mude o período para buscar notas de meses passados.</CardDescription>
          </div>
          <Button size="sm" variant="outline" className="shrink-0" onClick={() => setQueryOpen(true)}>
            <Bot className="mr-2 h-4 w-4" />Buscar notas SEFAZ
          </Button>
        </div>
      </CardHeader>
      <SefazManualQueryDialog
        open={queryOpen}
        onOpenChange={setQueryOpen}
        companies={dialogCompanies}
        cnpjOf={(id) => byId.get(id)?.cnpj}
        defaultCompany={companyId}
        defaultMonth={to}
      />
      <CardContent className="space-y-4">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-[150px_150px_1fr]">
          <div className="space-y-1">
            <Label htmlFor={`${uid}-de`} className="text-xs">De (mês)</Label>
            <Input id={`${uid}-de`} type="month" value={from} max={to} onChange={(e) => set({ nfh_de: e.target.value || null })} />
          </div>
          <div className="space-y-1">
            <Label htmlFor={`${uid}-ate`} className="text-xs">Até (mês)</Label>
            <Input id={`${uid}-ate`} type="month" value={to} min={from} onChange={(e) => set({ nfh_ate: e.target.value || null })} />
          </div>
          <div className="space-y-1 sm:col-span-2 lg:col-span-1">
            <Label htmlFor={`${uid}-q`} className="text-xs">Buscar nota</Label>
            <div className="relative">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input id={`${uid}-q`} className="pl-8" placeholder="Número, cliente, fornecedor ou chave de acesso" value={q}
                onChange={(e) => setQ(e.target.value)} />
            </div>
          </div>
        </div>

        <div className="grid gap-2 sm:grid-cols-3">
          {cards.map((c) => (
            <button key={c.value} type="button" aria-pressed={kind === c.value} onClick={() => setKind(kind === c.value ? "" : c.value)}
              className={cn("rounded-lg border bg-card p-3 text-left transition-colors hover:border-primary/50", kind === c.value && "border-primary ring-1 ring-primary")}>
              <span className="text-xs text-muted-foreground">{c.label}</span>
              <span className="flex items-baseline justify-between gap-2">
                <span className="text-xl font-semibold tabular-nums">{c.n}</span>
                <span className="text-sm tabular-nums text-muted-foreground">{money(c.v)}</span>
              </span>
            </button>
          ))}
        </div>

        <div role="group" aria-label="Tipo de nota" className="flex flex-wrap gap-1.5">
          {INVOICE_KIND_FILTERS.map((f) => (
            <Button key={f.value || "todas"} size="sm" variant={kind === f.value ? "default" : "outline"} className="h-8"
              aria-pressed={kind === f.value} onClick={() => setKind(f.value)}>{f.label}</Button>
          ))}
        </div>

        {isLoading ? (
          <div className="flex justify-center py-10"><Loader2 className="h-6 w-6 animate-spin text-muted-foreground" /></div>
        ) : error ? (
          <p className="py-10 text-center text-sm text-destructive">Não foi possível carregar as notas: {(error as Error).message}</p>
        ) : !rows.length ? (
          <p className="py-10 text-center text-sm text-muted-foreground">Nenhuma nota encontrada neste período com estes filtros.</p>
        ) : (
          <>
            <div className="overflow-x-auto rounded-md border">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Data</TableHead><TableHead>Nota</TableHead><TableHead>Tipo</TableHead>
                    <TableHead>Cliente / Fornecedor</TableHead><TableHead>Status</TableHead><TableHead className="text-right">Valor</TableHead><TableHead className="text-right">Arquivo</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {rows.slice(0, shown).map((r) => (
                    <TableRow key={r.id}>
                      <TableCell className="whitespace-nowrap">{dateBR(r.date)}</TableCell>
                      <TableCell className="whitespace-nowrap"><span className="font-medium">{r.doc}{r.number ? ` nº ${r.number}` : ""}</span>
                        <span className="block text-xs text-muted-foreground">{SOURCE_LABEL[r.source]}</span></TableCell>
                      <TableCell><Badge className={TONE_CLASS[KIND_TONE[r.kind]]}>{kindLabel(r.kind)}</Badge></TableCell>
                      <TableCell className="min-w-[180px] max-w-[320px]"><span className="block truncate" title={r.party ?? undefined}>{r.party || "—"}</span></TableCell>
                      <TableCell>
                        <Badge className={TONE_CLASS[r.status && /cancel|rejei|deneg|inutiliz/i.test(r.status) ? "danger" : "success"]}>
                          {r.status ? r.status.charAt(0).toUpperCase() + r.status.slice(1) : "—"}
                        </Badge>
                      </TableCell>
                      <TableCell className="whitespace-nowrap text-right font-medium tabular-nums">{money(r.value)}</TableCell>
                      <TableCell className="text-right">
                        {r.file ? (
                          <Button size="sm" variant="ghost" disabled={busy === r.id} onClick={() => open(r)}
                            aria-label={`${r.source === "sefaz" ? "Baixar XML" : "Ver arquivo"} da nota ${r.number ?? ""}`}>
                            {busy === r.id ? <Loader2 className="h-4 w-4 animate-spin" /> : r.source === "sefaz" ? <Download className="h-4 w-4" /> : <ExternalLink className="h-4 w-4" />}
                            <span className="ml-1">{r.source === "sefaz" ? "XML" : "Ver"}</span>
                          </Button>
                        ) : <span className="text-xs text-muted-foreground">Sem arquivo</span>}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2 text-sm text-muted-foreground">
              <span>Mostrando {Math.min(shown, rows.length)} de {rows.length} nota(s) · {money(rows.reduce((s, r) => s + r.value, 0))}</span>
              {rows.length > shown && <Button size="sm" variant="outline" onClick={() => setShown(shown + PAGE)}>Mostrar mais</Button>}
            </div>
          </>
        )}
      </CardContent>
    </Card>
  );
}
