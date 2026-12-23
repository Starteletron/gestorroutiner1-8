import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { format, startOfMonth, startOfYear, subMonths } from "date-fns";
import { FileSpreadsheet, FileText, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { buildAdvancesReportData, type AdvancesReportFilters } from "@/lib/advances-report-data";
import { downloadAdvancesPdf } from "@/lib/advances-pdf-report";
import { downloadAdvancesXlsx } from "@/lib/advances-xlsx-report";
import { todayIso, type CustomerAdvance, type CustomerAdvanceUsage } from "@/lib/customer-advances";
import type { ReportMeta } from "@/lib/finance-reports-shared";

const isoDate = (d: Date) => format(d, "yyyy-MM-dd");

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  advances: CustomerAdvance[];
  usages: CustomerAdvanceUsage[];
  /** Empresa(s) do escopo atual (para o cabeçalho do relatório). */
  companyIds: string[];
  /** Unidade exibida no cabeçalho (ex.: nome da empresa). */
  unitLabel?: string | null;
}

/** Diálogo de exportação dos relatórios oficiais de Adiantamentos por cliente (PDF e Excel). */
export default function ExportAdvancesReportDialog({ open, onOpenChange, advances, usages, companyIds, unitLabel }: Props) {
  const [format, setFormat] = useState<"pdf" | "xlsx">("pdf");
  const [customerKey, setCustomerKey] = useState("todos");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [situation, setSituation] = useState<"todos" | "com_saldo" | "compensado">("todos");
  const [includeReversed, setIncludeReversed] = useState(false);
  const [busy, setBusy] = useState(false);

  const { data: company } = useQuery({
    queryKey: ["advances-report-company", companyIds.join(",")],
    enabled: open && companyIds.length > 0,
    queryFn: async () => {
      const { data } = await (supabase as any)
        .from("companies")
        .select("razao_social, nome_fantasia, cnpj")
        .in("id", companyIds);
      const list = (data || []) as { razao_social: string | null; nome_fantasia: string | null; cnpj: string | null }[];
      if (!list.length) return { razao_social: unitLabel || "Empresa", nome_fantasia: null, cnpj: null };
      if (list.length === 1) return list[0];
      return {
        razao_social: list.map((c) => c.razao_social || c.nome_fantasia || "Empresa").join(" · "),
        nome_fantasia: null,
        cnpj: null,
      };
    },
  });

  const customers = useMemo(() => {
    const map = new Map<string, string>();
    advances.forEach((a) => {
      if (a.customer_key && !map.has(a.customer_key)) map.set(a.customer_key, a.cliente_nome || "Cliente");
    });
    return [...map.entries()].sort((a, b) => a[1].localeCompare(b[1]));
  }, [advances]);

  const applyShortcut = (kind: "mes" | "3meses" | "ano" | "tudo") => {
    const today = new Date();
    if (kind === "tudo") {
      setFrom("");
      setTo("");
      return;
    }
    if (kind === "mes") {
      setFrom(isoDate(startOfMonth(today)));
      setTo(isoDate(today));
    } else if (kind === "3meses") {
      setFrom(isoDate(startOfMonth(subMonths(today, 2))));
      setTo(isoDate(today));
    } else {
      setFrom(isoDate(startOfYear(today)));
      setTo(isoDate(today));
    }
  };

  const handleExport = async () => {
    setBusy(true);
    try {
      const filters: AdvancesReportFilters = {
        from: from || undefined,
        to: to || undefined,
        customerKey: customerKey === "todos" ? null : customerKey,
        situation,
        includeReversed,
      };
      const data = buildAdvancesReportData(advances, usages, filters);
      if (!data.customers.length) {
        toast.error("Nenhum adiantamento encontrado com os filtros escolhidos.");
        return;
      }
      const meta: ReportMeta = {
        company: company || { razao_social: unitLabel || "Empresa" },
        unitLabel: unitLabel || company?.razao_social || null,
        filtersLabel: data.filtersLabel,
        positionDate: todayIso(),
      };
      if (format === "pdf") await downloadAdvancesPdf(data, meta);
      else await downloadAdvancesXlsx(data, meta);
      toast.success(format === "pdf" ? "PDF de adiantamentos gerado." : "Excel de adiantamentos gerado.");
      onOpenChange(false);
    } catch (err: any) {
      toast.error(err?.message || "Não foi possível gerar o relatório.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Relatórios de adiantamentos</DialogTitle>
          <DialogDescription>
            Gere o relatório oficial em PDF ou a planilha Excel com as abas Resumo, Por cliente, Recebidos e Uso por nota.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <div className="space-y-1.5">
            <Label>Formato</Label>
            <div className="grid grid-cols-2 gap-2">
              <Button
                type="button"
                variant={format === "pdf" ? "default" : "outline"}
                className="justify-start gap-2"
                onClick={() => setFormat("pdf")}
              >
                <FileText className="h-4 w-4" /> PDF oficial
              </Button>
              <Button
                type="button"
                variant={format === "xlsx" ? "default" : "outline"}
                className="justify-start gap-2"
                onClick={() => setFormat("xlsx")}
              >
                <FileSpreadsheet className="h-4 w-4" /> Excel (4 abas)
              </Button>
            </div>
          </div>

          <div className="space-y-1.5">
            <Label>Cliente</Label>
            <Select value={customerKey} onValueChange={setCustomerKey}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="todos">Todos os clientes</SelectItem>
                {customers.map(([key, nome]) => (
                  <SelectItem key={key} value={key}>
                    {nome}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-1.5">
            <Label>Período (data de recebimento)</Label>
            <div className="flex items-center gap-2">
              <Input type="date" value={from} onChange={(e) => setFrom(e.target.value)} className="h-9" />
              <span className="text-xs text-muted-foreground">até</span>
              <Input type="date" value={to} onChange={(e) => setTo(e.target.value)} className="h-9" />
            </div>
            <div className="flex flex-wrap gap-1.5 pt-1">
              <Button type="button" variant="outline" size="sm" className="h-7 text-xs" onClick={() => applyShortcut("mes")}>
                Mês atual
              </Button>
              <Button type="button" variant="outline" size="sm" className="h-7 text-xs" onClick={() => applyShortcut("3meses")}>
                Últimos 3 meses
              </Button>
              <Button type="button" variant="outline" size="sm" className="h-7 text-xs" onClick={() => applyShortcut("ano")}>
                Ano atual
              </Button>
              <Button type="button" variant="ghost" size="sm" className="h-7 text-xs" onClick={() => applyShortcut("tudo")}>
                Todo o histórico
              </Button>
            </div>
          </div>

          <div className="space-y-1.5">
            <Label>Situação</Label>
            <Select value={situation} onValueChange={(v) => setSituation(v as typeof situation)}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="todos">Todos</SelectItem>
                <SelectItem value="com_saldo">Somente com saldo</SelectItem>
                <SelectItem value="compensado">Totalmente compensados</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div className="flex items-center justify-between rounded-lg border border-border/70 p-3">
            <div>
              <p className="text-sm font-medium">Incluir estornos e cancelamentos</p>
              <p className="text-xs text-muted-foreground">Por padrão o relatório oficial sai sem estornos.</p>
            </div>
            <Switch checked={includeReversed} onCheckedChange={setIncludeReversed} />
          </div>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={busy}>
            Cancelar
          </Button>
          <Button onClick={handleExport} disabled={busy} className="gap-2">
            {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : format === "pdf" ? <FileText className="h-4 w-4" /> : <FileSpreadsheet className="h-4 w-4" />}
            Gerar relatório
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
