import { useEffect, useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { format } from "date-fns";
import { BarChart3, FileSpreadsheet, FileText, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useClientThemeClasses } from "@/hooks/useClientThemeClasses";
import { cn } from "@/lib/utils";
import { fetchPedidosReportGroups } from "@/lib/pedidos-report-query";
import {
  GROUP_BY_TITLES,
  buildPedidosReportData,
  buildReportFilterOptions,
  type PedidosReportFilters,
  type PedidosReportGroupBy,
} from "@/lib/pedidos-report-data";
import { downloadPedidosPdf } from "@/lib/pedidos-pdf-report";
import { downloadPedidosXlsx } from "@/lib/pedidos-xlsx-report";
import type { ReportMeta } from "@/lib/finance-reports-shared";

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  companyIds: string[];
  company: { razao_social?: string | null; nome_fantasia?: string | null; cnpj?: string | null } | null;
}

const formatBRL = (v: number) => v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

const isoDay = (d: Date) => format(d, "yyyy-MM-dd");

const currentMonthRange = () => {
  const now = new Date();
  return {
    from: isoDay(new Date(now.getFullYear(), now.getMonth(), 1)),
    to: isoDay(new Date(now.getFullYear(), now.getMonth() + 1, 0)),
  };
};

const PRESETS: { key: string; label: string; range: () => { from: string; to: string } }[] = [
  { key: "hoje", label: "Hoje", range: () => ({ from: isoDay(new Date()), to: isoDay(new Date()) }) },
  {
    key: "7",
    label: "Últimos 7 dias",
    range: () => {
      const now = new Date();
      const start = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 6);
      return { from: isoDay(start), to: isoDay(now) };
    },
  },
  {
    key: "30",
    label: "Últimos 30 dias",
    range: () => {
      const now = new Date();
      const start = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 29);
      return { from: isoDay(start), to: isoDay(now) };
    },
  },
  {
    key: "mes",
    label: "Mês atual",
    range: () => {
      const now = new Date();
      return {
        from: isoDay(new Date(now.getFullYear(), now.getMonth(), 1)),
        to: isoDay(new Date(now.getFullYear(), now.getMonth() + 1, 0)),
      };
    },
  },
  {
    key: "mes_anterior",
    label: "Mês anterior",
    range: () => {
      const now = new Date();
      return {
        from: isoDay(new Date(now.getFullYear(), now.getMonth() - 1, 1)),
        to: isoDay(new Date(now.getFullYear(), now.getMonth(), 0)),
      };
    },
  },
  {
    key: "ano",
    label: "Ano atual",
    range: () => {
      const now = new Date();
      return {
        from: isoDay(new Date(now.getFullYear(), 0, 1)),
        to: isoDay(new Date(now.getFullYear(), 11, 31)),
      };
    },
  },
];

const GROUP_BY_OPTIONS: { value: PedidosReportGroupBy; label: string }[] = [
  { value: "contrato", label: "Por contrato" },
  { value: "mes", label: "Por mês" },
  { value: "dia", label: "Por dia" },
  { value: "pagamento", label: "Por forma de pagamento" },
  { value: "cliente", label: "Por cliente" },
  { value: "status", label: "Por status" },
  { value: "origem", label: "Por origem" },
];

const PedidosReportDialog = ({ open, onOpenChange, companyIds, company }: Props) => {
  const { theme, isDark } = useClientThemeClasses();
  const [preset, setPreset] = useState("mes");
  const [from, setFrom] = useState(() => currentMonthRange().from);
  const [to, setTo] = useState(() => currentMonthRange().to);
  const [contractKey, setContractKey] = useState("todos");
  const [customerKey, setCustomerKey] = useState("todos");
  const [paymentKey, setPaymentKey] = useState("todos");
  const [statusKey, setStatusKey] = useState("todos");
  const [originKey, setOriginKey] = useState("todos");
  const [groupBy, setGroupBy] = useState<PedidosReportGroupBy>("contrato");
  const [format, setFormat] = useState<"pdf" | "xlsx">("pdf");
  const [busy, setBusy] = useState(false);

  const applyPreset = (key: string) => {
    setPreset(key);
    const found = PRESETS.find((p) => p.key === key);
    if (found) {
      const r = found.range();
      setFrom(r.from);
      setTo(r.to);
    }
  };

  useEffect(() => {
    if (!open) return;
    setContractKey("todos");
    setCustomerKey("todos");
    setPaymentKey("todos");
    setStatusKey("todos");
    setOriginKey("todos");
  }, [open]);

  const bounds = useMemo(() => {
    const start = from ? new Date(`${from}T00:00:00`) : new Date(2000, 0, 1);
    const end = to ? new Date(`${to}T23:59:59.999`) : new Date();
    return { startIso: start.toISOString(), endIso: end.toISOString() };
  }, [from, to]);

  const { data: groups = [], isLoading, error } = useQuery({
    queryKey: ["pedidos-report", companyIds.join(","), bounds.startIso, bounds.endIso],
    queryFn: () =>
      fetchPedidosReportGroups({
        companyIds,
        startIso: bounds.startIso,
        endIso: bounds.endIso,
      }),
    enabled: open && companyIds.length > 0,
    staleTime: 60_000,
  });

  const options = useMemo(() => buildReportFilterOptions(groups), [groups]);

  const filters: PedidosReportFilters = useMemo(
    () => ({ from, to, contractKey, customerKey, paymentKey, statusKey, originKey, groupBy }),
    [from, to, contractKey, customerKey, paymentKey, statusKey, originKey, groupBy],
  );

  const report = useMemo(() => buildPedidosReportData(groups, filters), [groups, filters]);

  const handleExport = async () => {
    setBusy(true);
    try {
      const meta: ReportMeta = {
        company: company || { razao_social: "Empresa" },
        unitLabel: company?.nome_fantasia || company?.razao_social || "Empresa",
        filtersLabel: report.filtersLabel,
        positionDate: isoDay(new Date()),
      };
      if (format === "pdf") await downloadPedidosPdf(report, meta);
      else await downloadPedidosXlsx(report, meta);
      toast.success(format === "pdf" ? "PDF do relatório de pedidos gerado." : "Excel do relatório de pedidos gerado.");
    } catch (err: any) {
      toast.error(err?.message || "Não foi possível gerar o relatório.");
    } finally {
      setBusy(false);
    }
  };

  const selectClass = cn(
    "h-9 w-full rounded-md border px-2 text-xs outline-none",
    isDark ? "border-white/10 bg-[#0a0a0a] text-white" : "border-slate-200 bg-white text-slate-900",
  );
  const labelClass = cn("text-[10px] font-semibold uppercase tracking-wide", theme.textSecondary);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[92vh] overflow-y-auto sm:max-w-4xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <BarChart3 className="h-5 w-5" /> Relatório de pedidos e movimentações
          </DialogTitle>
          <DialogDescription>
            Analise e exporte as movimentações de pedidos por contrato, mês, dia, forma de pagamento, cliente, status e
            origem — em PDF ou Excel.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          {/* Período */}
          <div className="space-y-2">
            <p className={labelClass}>Período</p>
            <div className="flex flex-wrap gap-1.5">
              {PRESETS.map((p) => (
                <Button
                  key={p.key}
                  type="button"
                  size="sm"
                  variant={preset === p.key ? "default" : "outline"}
                  className="h-8 text-xs"
                  onClick={() => applyPreset(p.key)}
                >
                  {p.label}
                </Button>
              ))}
            </div>
            <div className="grid grid-cols-2 gap-2 sm:max-w-sm">
              <div>
                <p className={labelClass}>De</p>
                <input
                  type="date"
                  value={from}
                  onChange={(e) => {
                    setFrom(e.target.value);
                    setPreset("custom");
                  }}
                  className={selectClass}
                />
              </div>
              <div>
                <p className={labelClass}>Até</p>
                <input
                  type="date"
                  value={to}
                  onChange={(e) => {
                    setTo(e.target.value);
                    setPreset("custom");
                  }}
                  className={selectClass}
                />
              </div>
            </div>
          </div>

          {/* Filtros */}
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
            <div>
              <p className={labelClass}>Contrato</p>
              <select value={contractKey} onChange={(e) => setContractKey(e.target.value)} className={selectClass}>
                <option value="todos">Todos os contratos</option>
                {options.contracts.map((o) => (
                  <option key={o.key} value={o.key}>
                    {o.label} ({o.count})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <p className={labelClass}>Cliente</p>
              <select value={customerKey} onChange={(e) => setCustomerKey(e.target.value)} className={selectClass}>
                <option value="todos">Todos os clientes</option>
                {options.customers.map((o) => (
                  <option key={o.key} value={o.key}>
                    {o.label} ({o.count})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <p className={labelClass}>Forma de pagamento</p>
              <select value={paymentKey} onChange={(e) => setPaymentKey(e.target.value)} className={selectClass}>
                <option value="todos">Todas as formas</option>
                {options.payments.map((o) => (
                  <option key={o.key} value={o.key}>
                    {o.label} ({o.count})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <p className={labelClass}>Status</p>
              <select value={statusKey} onChange={(e) => setStatusKey(e.target.value)} className={selectClass}>
                <option value="todos">Todos os status</option>
                {options.statuses.map((o) => (
                  <option key={o.key} value={o.key}>
                    {o.label} ({o.count})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <p className={labelClass}>Origem</p>
              <select value={originKey} onChange={(e) => setOriginKey(e.target.value)} className={selectClass}>
                <option value="todos">Todas as origens</option>
                {options.origins.map((o) => (
                  <option key={o.key} value={o.key}>
                    {o.label} ({o.count})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <p className={labelClass}>Agrupar resumo principal por</p>
              <select
                value={groupBy}
                onChange={(e) => setGroupBy(e.target.value as PedidosReportGroupBy)}
                className={selectClass}
              >
                {GROUP_BY_OPTIONS.map((o) => (
                  <option key={o.value} value={o.value}>
                    {o.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Prévia */}
          {isLoading ? (
            <p className={cn("py-6 text-center text-sm", theme.textSecondary)}>Carregando pedidos do período...</p>
          ) : error ? (
            <p className="py-6 text-center text-sm text-red-500">
              Não foi possível carregar os pedidos: {(error as any)?.message || "erro desconhecido"}
            </p>
          ) : (
            <div className="space-y-3">
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                {[
                  { label: "Pedidos", value: String(report.totals.count) },
                  { label: "Valor total", value: formatBRL(report.totals.total) },
                  { label: "Ticket médio", value: formatBRL(report.totals.ticket) },
                  { label: "Itens", value: String(report.totals.items) },
                ].map((k) => (
                  <div
                    key={k.label}
                    className={cn(
                      "rounded-lg border p-2.5",
                      isDark ? "border-white/10 bg-white/[0.03]" : "border-slate-200 bg-slate-50",
                    )}
                  >
                    <p className={cn("text-[10px] font-semibold uppercase", theme.textSecondary)}>{k.label}</p>
                    <p className={cn("text-base font-bold", theme.textPrimary)}>{k.value}</p>
                  </div>
                ))}
              </div>

              <div
                className={cn(
                  "rounded-lg border overflow-hidden",
                  isDark ? "border-white/10" : "border-slate-200",
                )}
              >
                <div
                  className={cn(
                    "px-3 py-2 text-xs font-semibold border-b",
                    isDark ? "bg-white/[0.04] border-white/10 text-white" : "bg-slate-50 border-slate-200 text-slate-900",
                  )}
                >
                  {GROUP_BY_TITLES[groupBy]}
                </div>
                <div className="max-h-56 overflow-y-auto">
                  <table className="w-full text-xs">
                    <thead>
                      <tr className={cn("text-left", theme.textSecondary)}>
                        <th className="px-3 py-1.5 font-medium">Descrição</th>
                        <th className="px-3 py-1.5 font-medium text-right">Pedidos</th>
                        <th className="px-3 py-1.5 font-medium text-right">Valor</th>
                        <th className="px-3 py-1.5 font-medium text-right">Ticket</th>
                        <th className="px-3 py-1.5 font-medium text-right">%</th>
                      </tr>
                    </thead>
                    <tbody>
                      {report.primaryGroups.length === 0 ? (
                        <tr>
                          <td colSpan={5} className={cn("px-3 py-4 text-center", theme.textSecondary)}>
                            Nenhum pedido encontrado no filtro.
                          </td>
                        </tr>
                      ) : (
                        report.primaryGroups.map((g) => (
                          <tr
                            key={g.key}
                            className={cn("border-t", isDark ? "border-white/5" : "border-slate-100")}
                          >
                            <td className={cn("px-3 py-1.5", theme.textPrimary)}>{g.label}</td>
                            <td className={cn("px-3 py-1.5 text-right", theme.textPrimary)}>{g.count}</td>
                            <td className={cn("px-3 py-1.5 text-right font-medium", theme.textPrimary)}>
                              {formatBRL(g.total)}
                            </td>
                            <td className={cn("px-3 py-1.5 text-right", theme.textSecondary)}>
                              {formatBRL(g.ticket)}
                            </td>
                            <td className={cn("px-3 py-1.5 text-right", theme.textSecondary)}>
                              {g.share.toFixed(1)}%
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>

              <p className={cn("text-[11px]", theme.textSecondary)}>
                O arquivo exportado inclui os resumos por contrato, mês, dia, forma de pagamento, status, origem e
                cliente, além das {report.totals.count} movimentações detalhadas do período.
              </p>
            </div>
          )}

          {/* Formato + ações */}
          <div className="flex flex-col gap-3 border-t pt-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex gap-2">
              <Button
                type="button"
                size="sm"
                variant={format === "pdf" ? "default" : "outline"}
                className="h-9 gap-2 text-xs"
                onClick={() => setFormat("pdf")}
              >
                <FileText className="h-4 w-4" /> PDF
              </Button>
              <Button
                type="button"
                size="sm"
                variant={format === "xlsx" ? "default" : "outline"}
                className="h-9 gap-2 text-xs"
                onClick={() => setFormat("xlsx")}
              >
                <FileSpreadsheet className="h-4 w-4" /> Excel
              </Button>
            </div>
            <div className="flex gap-2">
              <Button variant="outline" onClick={() => onOpenChange(false)} disabled={busy}>
                Fechar
              </Button>
              <Button onClick={handleExport} disabled={busy || isLoading} className="gap-2">
                {busy ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : format === "pdf" ? (
                  <FileText className="h-4 w-4" />
                ) : (
                  <FileSpreadsheet className="h-4 w-4" />
                )}
                Gerar relatório
              </Button>
            </div>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
};

export default PedidosReportDialog;
