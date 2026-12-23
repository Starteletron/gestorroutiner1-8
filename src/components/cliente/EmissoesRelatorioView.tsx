import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { format, parseISO } from "date-fns";
import { ptBR } from "date-fns/locale";
import { useClient } from "@/contexts/ClientContext";
import { useClientThemeClasses } from "@/hooks/useClientThemeClasses";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import {
  Sheet, SheetContent, SheetHeader, SheetTitle,
} from "@/components/ui/sheet";
import { cn } from "@/lib/utils";
import { useServiceInvoiceEmission } from "@/hooks/useServiceInvoices";

import {
  Search, Download, FileText, CheckCircle2, XCircle, Ban, Clock,
  RefreshCw, ExternalLink, Receipt,
} from "lucide-react";

const brl = (v: number | null | undefined) =>
  new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(Number(v ?? 0));

const dt = (v?: string | null) => {
  if (!v) return "—";
  try { return format(parseISO(v), "dd/MM/yyyy HH:mm", { locale: ptBR }); } catch { return "—"; }
};

const TYPE_LABEL: Record<string, string> = {
  serviceInvoice: "NFS-e",
  productInvoice: "NF-e",
  consumerInvoice: "NFC-e",
};

type Group = "authorized" | "rejected" | "canceled" | "processing";

const groupOf = (inv: any): Group => {
  const s = String(inv.status ?? "").toLowerCase();
  if (inv.canceled_at || s.includes("cancel")) return "canceled";
  if (s === "draft") return "processing";
  if (["rejected", "error", "denied", "failed", "refused"].some((k) => s.includes(k)) || inv.rejection_reason) return "rejected";
  if (s.includes("authorized") || s.includes("issued") || s.includes("autoriz")) return "authorized";
  return "processing";
};

const GROUP_META: Record<Group, { label: string; className: string; Icon: any }> = {
  authorized: { label: "Autorizada", className: "bg-emerald-500/15 text-emerald-500 border-emerald-500/30", Icon: CheckCircle2 },
  rejected: { label: "Rejeitada", className: "bg-destructive/15 text-destructive border-destructive/30", Icon: XCircle },
  canceled: { label: "Cancelada", className: "bg-amber-500/15 text-amber-500 border-amber-500/30", Icon: Ban },
  processing: { label: "Em processamento", className: "bg-sky-500/15 text-sky-500 border-sky-500/30", Icon: Clock },
};

export function EmissoesRelatorioView() {
  const { selectedCompany } = useClient();
  const { isDark, theme } = useClientThemeClasses();
  const companyId = selectedCompany?.id;

  const [search, setSearch] = useState("");
  const [typeFilter, setTypeFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState<"all" | Group>("all");
  const [periodFilter, setPeriodFilter] = useState("90");
  const [detail, setDetail] = useState<any | null>(null);
  const { checkStatus } = useServiceInvoiceEmission(companyId);


  const invoices = useQuery({
    queryKey: ["emissoes-relatorio", companyId, periodFilter],
    enabled: !!companyId,
    // Enquanto houver nota em processamento, atualiza sozinho
    refetchInterval: (query) => {
      const data = (query.state.data as any[]) ?? [];
      return data.some((inv) => groupOf(inv) === "processing") ? 15000 : false;
    },
    queryFn: async () => {
      let q = supabase
        .from("fiscal_invoices")
        .select("*")
        .eq("company_id", companyId!)
        .order("created_at", { ascending: false })
        .limit(1000);
      if (periodFilter !== "all") {
        const since = new Date();
        since.setDate(since.getDate() - Number(periodFilter));
        q = q.gte("created_at", since.toISOString());
      }
      const { data, error } = await q;
      if (error) throw error;
      return data ?? [];
    },
  });


  const events = useQuery({
    queryKey: ["emissoes-relatorio-events", detail?.id],
    enabled: !!detail?.id,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("fiscal_invoice_events")
        .select("*")
        .eq("fiscal_invoice_id", detail!.id)
        .order("created_at", { ascending: false });
      if (error) throw error;
      return data ?? [];
    },
  });

  const rows = useMemo(() => {
    const list = invoices.data ?? [];
    const term = search.trim().toLowerCase();
    return list.filter((inv: any) => {
      if (typeFilter !== "all" && inv.invoice_type !== typeFilter) return false;
      if (statusFilter !== "all" && groupOf(inv) !== statusFilter) return false;
      if (!term) return true;
      return [inv.invoice_number, inv.receiver_name, inv.receiver_document, inv.description, inv.access_key, inv.rejection_reason]
        .some((v) => String(v ?? "").toLowerCase().includes(term));
    });
  }, [invoices.data, search, typeFilter, statusFilter]);

  const stats = useMemo(() => {
    const base = { total: rows.length, authorized: 0, rejected: 0, canceled: 0, processing: 0, valor: 0 };
    for (const inv of rows) {
      base[groupOf(inv)] += 1;
      if (groupOf(inv) === "authorized") base.valor += Number(inv.amount ?? 0);
    }
    return base;
  }, [rows]);

  const exportCsv = () => {
    const head = ["Tipo", "Numero", "Serie", "Status", "Tomador", "Documento", "Valor", "Emissao", "Autorizacao", "Cancelamento", "Motivo", "Chave"];
    const lines = rows.map((i: any) => [
      TYPE_LABEL[i.invoice_type] ?? i.invoice_type,
      i.invoice_number ?? "", i.series ?? "", GROUP_META[groupOf(i)].label,
      i.receiver_name ?? "", i.receiver_document ?? "", Number(i.amount ?? 0).toFixed(2),
      dt(i.issued_on ?? i.created_at), dt(i.authorized_at), dt(i.canceled_at),
      (i.rejection_reason ?? i.processing_message ?? "").replace(/[\r\n;]+/g, " "),
      i.access_key ?? "",
    ].map((c) => `"${String(c).replace(/"/g, '""')}"`).join(";"));
    const blob = new Blob(["\uFEFF" + [head.join(";"), ...lines].join("\n")], { type: "text/csv;charset=utf-8;" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `emissoes-${format(new Date(), "yyyy-MM-dd")}.csv`;
    a.click();
    URL.revokeObjectURL(a.href);
  };

  const cardCls = cn("rounded-lg border", isDark ? "border-white/10 bg-[#0d1117]" : "border-border bg-card");

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className={cn("text-2xl font-bold", theme.textPrimary)}>Relatório de Emissões</h1>
          <p className={cn("text-sm", theme.textSecondary)}>
            Todas as notas emitidas, rejeitadas, canceladas e em processamento.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="outline" size="sm" onClick={() => invoices.refetch()} disabled={invoices.isFetching}>
            <RefreshCw className={cn("h-4 w-4 mr-2", invoices.isFetching && "animate-spin")} /> Atualizar
          </Button>
          <Button variant="outline" size="sm" onClick={exportCsv} disabled={!rows.length}>
            <Download className="h-4 w-4 mr-2" /> Exportar CSV
          </Button>
        </div>
      </div>

      <div className="grid gap-3 grid-cols-2 lg:grid-cols-5">
        {([
          { key: "all", label: "Total", value: stats.total, Icon: FileText, color: "text-primary" },
          { key: "authorized", label: "Autorizadas", value: stats.authorized, Icon: CheckCircle2, color: "text-emerald-500" },
          { key: "rejected", label: "Rejeitadas", value: stats.rejected, Icon: XCircle, color: "text-destructive" },
          { key: "canceled", label: "Canceladas", value: stats.canceled, Icon: Ban, color: "text-amber-500" },
          { key: "processing", label: "Processando", value: stats.processing, Icon: Clock, color: "text-sky-500" },
        ] as const).map((c) => (
          <button
            key={c.key}
            type="button"
            onClick={() => setStatusFilter(c.key as any)}
            className={cn(cardCls, "p-4 text-left transition", statusFilter === c.key && "ring-2 ring-primary")}
          >
            <div className="flex items-center justify-between">
              <span className={cn("text-xs", theme.textSecondary)}>{c.label}</span>
              <c.Icon className={cn("h-4 w-4", c.color)} />
            </div>
            <p className={cn("mt-1 text-2xl font-bold", theme.textPrimary)}>{c.value}</p>
          </button>
        ))}
      </div>

      <Card className={cardCls}>
        <CardHeader className="pb-3">
          <CardTitle className={cn("text-sm font-medium flex items-center gap-2", theme.textPrimary)}>
            <Receipt className="h-4 w-4" /> Valor autorizado no período: {brl(stats.valor)}
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex flex-wrap gap-2">
            <div className="relative flex-1 min-w-[220px]">
              <Search className={cn("absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4", theme.textSecondary)} />
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Buscar por número, tomador, documento, chave ou motivo..."
                className="pl-9"
              />
            </div>
            <Select value={typeFilter} onValueChange={setTypeFilter}>
              <SelectTrigger className="w-[150px]"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Todos os tipos</SelectItem>
                <SelectItem value="serviceInvoice">NFS-e</SelectItem>
                <SelectItem value="productInvoice">NF-e</SelectItem>
                <SelectItem value="consumerInvoice">NFC-e</SelectItem>
              </SelectContent>
            </Select>
            <Select value={periodFilter} onValueChange={setPeriodFilter}>
              <SelectTrigger className="w-[160px]"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="30">Últimos 30 dias</SelectItem>
                <SelectItem value="90">Últimos 90 dias</SelectItem>
                <SelectItem value="365">Últimos 12 meses</SelectItem>
                <SelectItem value="all">Todo o período</SelectItem>
              </SelectContent>
            </Select>
          </div>

          {invoices.isLoading ? (
            <div className="space-y-2">{[1, 2, 3, 4].map((i) => <Skeleton key={i} className="h-14 w-full" />)}</div>
          ) : rows.length === 0 ? (
            <div className={cn("text-center py-12 border border-dashed rounded-lg", isDark ? "border-white/10" : "border-border")}>
              <p className={theme.textSecondary}>Nenhuma emissão encontrada com os filtros atuais.</p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className={cn("text-left border-b", isDark ? "border-white/10" : "border-border")}>
                    {["Tipo", "Número", "Tomador", "Valor", "Status", "Data", ""].map((h) => (
                      <th key={h} className={cn("py-2 px-2 text-xs font-medium", theme.textSecondary)}>{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {rows.map((inv: any) => {
                    const g = groupOf(inv);
                    const meta = GROUP_META[g];
                    return (
                      <tr
                        key={inv.id}
                        onClick={() => setDetail(inv)}
                        className={cn("border-b cursor-pointer", isDark ? "border-white/5 hover:bg-white/5" : "border-border hover:bg-muted/50")}
                      >
                        <td className={cn("py-2 px-2", theme.textSecondary)}>{TYPE_LABEL[inv.invoice_type] ?? inv.invoice_type}</td>
                        <td className={cn("py-2 px-2 font-medium", theme.textPrimary)}>
                          {inv.invoice_number || "—"}{inv.series ? ` / ${inv.series}` : ""}
                        </td>
                        <td className={cn("py-2 px-2", theme.textPrimary)}>
                          <div className="max-w-[240px] truncate">{inv.receiver_name || "—"}</div>
                          <div className={cn("text-[11px]", theme.textSecondary)}>{inv.receiver_document || ""}</div>
                        </td>
                        <td className={cn("py-2 px-2", theme.textPrimary)}>{brl(inv.amount)}</td>
                        <td className="py-2 px-2">
                          <Badge variant="outline" className={cn("gap-1", meta.className)}>
                            <meta.Icon className="h-3 w-3" /> {meta.label}
                          </Badge>
                        </td>
                        <td className={cn("py-2 px-2 text-xs", theme.textSecondary)}>{dt(inv.issued_on ?? inv.created_at)}</td>
                        <td className="py-2 px-2 text-right">
                          {inv.pdf_url && (
                            <a href={inv.pdf_url} target="_blank" rel="noreferrer" onClick={(e) => e.stopPropagation()}>
                              <ExternalLink className={cn("h-4 w-4", theme.textSecondary)} />
                            </a>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>

      <Sheet open={!!detail} onOpenChange={(o) => !o && setDetail(null)}>
        <SheetContent className={cn("w-full sm:max-w-xl overflow-y-auto", isDark && "dark bg-[#0d1117] border-white/10")}>
          <SheetHeader>
            <SheetTitle className={theme.textPrimary}>
              {detail ? `${TYPE_LABEL[detail.invoice_type] ?? detail.invoice_type} ${detail.invoice_number ?? ""}` : ""}
            </SheetTitle>
          </SheetHeader>
          {detail && (
            <div className="mt-4 space-y-4 text-sm">
              <div className="flex flex-wrap gap-2">
                <Badge variant="outline" className={cn("gap-1", GROUP_META[groupOf(detail)].className)}>
                  {GROUP_META[groupOf(detail)].label}
                </Badge>
                <Badge variant="outline">{String(detail.status ?? "—")}</Badge>
              </div>

              {(detail.rejection_reason || detail.processing_message) && (
                <div className="rounded-md border border-destructive/30 bg-destructive/10 p-3 text-destructive">
                  <p className="font-medium">Motivo / retorno do órgão</p>
                  <p className="mt-1 text-xs">{detail.rejection_reason || detail.processing_message}</p>
                  {detail.processing_code && <p className="mt-1 text-[11px] opacity-80">Código: {detail.processing_code}</p>}
                </div>
              )}

              <div className="grid grid-cols-2 gap-3">
                {[
                  ["Tomador", detail.receiver_name],
                  ["Documento", detail.receiver_document],
                  ["Valor", brl(detail.amount)],
                  ["Valor líquido", brl(detail.net_amount ?? detail.amount)],
                  ["ISS", brl(detail.iss_amount)],
                  ["Criada em", dt(detail.created_at)],
                  ["Emitida em", dt(detail.issued_on)],
                  ["Autorizada em", dt(detail.authorized_at)],
                  ["Cancelada em", dt(detail.canceled_at)],
                  ["Protocolo", detail.authorized_protocol],
                  ["Chave", detail.access_key],
                  ["Justificativa do cancelamento", detail.cancel_justification],
                ].map(([label, value]) => (
                  <div key={String(label)}>
                    <p className={cn("text-[11px]", theme.textSecondary)}>{label}</p>
                    <p className={cn("break-words", theme.textPrimary)}>{value ? String(value) : "—"}</p>
                  </div>
                ))}
              </div>

              {detail.description && (
                <div>
                  <p className={cn("text-[11px]", theme.textSecondary)}>Descrição</p>
                  <p className={cn("whitespace-pre-wrap", theme.textPrimary)}>{detail.description}</p>
                </div>
              )}

              <div className="flex flex-wrap gap-2">
                {detail.invoice_type === "serviceInvoice" && groupOf(detail) === "processing" && (
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={checkStatus.isPending}
                    onClick={async () => {
                      await checkStatus.mutateAsync(detail.id);
                      const { data } = await invoices.refetch();
                      const updated = (data ?? []).find((i: any) => i.id === detail.id);
                      if (updated) setDetail(updated);
                    }}
                  >
                    <RefreshCw className={cn("h-4 w-4 mr-2", checkStatus.isPending && "animate-spin")} /> Atualizar status
                  </Button>
                )}

                {detail.pdf_url && (
                  <Button variant="outline" size="sm" asChild>
                    <a href={detail.pdf_url} target="_blank" rel="noreferrer"><Download className="h-4 w-4 mr-2" /> PDF</a>
                  </Button>
                )}
                {detail.xml_url && (
                  <Button variant="outline" size="sm" asChild>
                    <a href={detail.xml_url} target="_blank" rel="noreferrer"><Download className="h-4 w-4 mr-2" /> XML</a>
                  </Button>
                )}
              </div>

              <div>
                <p className={cn("mb-2 text-xs font-medium", theme.textPrimary)}>Movimentações</p>
                {events.isLoading ? (
                  <Skeleton className="h-16 w-full" />
                ) : (events.data ?? []).length === 0 ? (
                  <p className={cn("text-xs", theme.textSecondary)}>Sem eventos registrados para esta nota.</p>
                ) : (
                  <div className="space-y-2">
                    {(events.data ?? []).map((ev: any) => (
                      <div key={ev.id} className={cn("rounded-md border p-2", isDark ? "border-white/10" : "border-border")}>
                        <div className="flex items-center justify-between">
                          <span className={cn("text-xs font-medium", theme.textPrimary)}>{ev.event_type}</span>
                          <span className={cn("text-[11px]", theme.textSecondary)}>{dt(ev.created_at)}</span>
                        </div>
                        {ev.payload && (
                          <pre className={cn("mt-1 max-h-40 overflow-auto text-[10px] whitespace-pre-wrap", theme.textSecondary)}>
                            {JSON.stringify(ev.payload, null, 2)}
                          </pre>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}
        </SheetContent>
      </Sheet>
    </div>
  );
}
