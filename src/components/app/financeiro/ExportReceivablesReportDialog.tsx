import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { FileSpreadsheet, FileText, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useCustomerAdvancesMulti } from "@/hooks/useCustomerAdvances";
import type { ReceivedReceipt } from "@/hooks/useManualReceivables";
import type { AdvanceReceipt } from "@/lib/advance-receipts";
import { buildReceivablesReportData, type ReportNote } from "@/lib/receivables-report-data";
import { downloadReceivablesPdf } from "@/lib/receivables-pdf-report";
import { downloadReceivablesXlsx } from "@/lib/receivables-xlsx-report";
import type { ReceivableSituation } from "@/lib/receivables";
import type { ReportMeta } from "@/lib/finance-reports-shared";

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  notes: ReportNote[];
  receipts: (ReceivedReceipt | AdvanceReceipt)[];
  filters: { situacao: ReceivableSituation; de: string; ate: string; contrato: string; busca: string };
  /** Unidade selecionada na tela (Matriz, Filial ou Todas as unidades). */
  unitLabel: string;
  /** IDs do grupo empresarial (matriz + filiais) para buscar adiantamentos. */
  groupIds: string[];
  unitNameById: Map<string, string>;
  today: string;
}

/** Diálogo de exportação do Contas a Receber: PDF oficial ou planilha Excel com 7 abas. */
export default function ExportReceivablesReportDialog({
  open,
  onOpenChange,
  notes,
  receipts,
  filters,
  unitLabel,
  groupIds,
  unitNameById,
  today,
}: Props) {
  const [format, setFormat] = useState<"pdf" | "xlsx">("pdf");
  const [busy, setBusy] = useState(false);

  const { advances, usages } = useCustomerAdvancesMulti(open ? groupIds : []);

  const { data: company } = useQuery({
    queryKey: ["receivables-report-company", groupIds.join(",")],
    enabled: open && groupIds.length > 0,
    queryFn: async () => {
      const { data } = await (supabase as any)
        .from("companies")
        .select("razao_social, nome_fantasia, cnpj")
        .in("id", groupIds);
      const list = (data || []) as { razao_social: string | null; nome_fantasia: string | null; cnpj: string | null }[];
      if (!list.length) return { razao_social: "Empresa", nome_fantasia: null, cnpj: null };
      if (list.length === 1) return list[0];
      return {
        razao_social: list.map((c) => c.razao_social || c.nome_fantasia || "Empresa").join(" · "),
        nome_fantasia: null,
        cnpj: null,
      };
    },
  });

  const preview = useMemo(() => {
    if (!open) return null;
    return buildReceivablesReportData({
      notes,
      receipts,
      advances,
      usages,
      filters: { ...filters, unitLabel },
      today,
      unitNameById,
    });
  }, [open, notes, receipts, advances, usages, filters, unitLabel, today, unitNameById]);

  const handleExport = async () => {
    if (!preview) return;
    setBusy(true);
    try {
      const meta: ReportMeta = {
        company: company || { razao_social: unitLabel || "Empresa" },
        unitLabel,
        filtersLabel: preview.filtersLabel,
        positionDate: today,
      };
      if (format === "pdf") await downloadReceivablesPdf(preview, meta);
      else await downloadReceivablesXlsx(preview, meta);
      toast.success(format === "pdf" ? "PDF do contas a receber gerado." : "Excel do contas a receber gerado.");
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
          <DialogTitle>Relatório de contas a receber</DialogTitle>
          <DialogDescription>
            Exporte o relatório oficial em PDF ou a planilha completa com 7 abas (Resumo, Por cliente, Por vencimento,
            Títulos, Recebimentos, Adiantamentos e Uso dos adiantamentos).
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <div className="space-y-1.5">
            <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Formato</p>
            <div className="grid grid-cols-2 gap-2">
              <Button
                type="button"
                variant={format === "pdf" ? "default" : "outline"}
                className="justify-start gap-2"
                onClick={() => setFormat("pdf")}
              >
                <FileText className="h-4 w-4" /> Relatório PDF oficial
              </Button>
              <Button
                type="button"
                variant={format === "xlsx" ? "default" : "outline"}
                className="justify-start gap-2"
                onClick={() => setFormat("xlsx")}
              >
                <FileSpreadsheet className="h-4 w-4" /> Planilha (7 abas)
              </Button>
            </div>
          </div>

          {preview && (
            <div className="rounded-lg border border-border/70 bg-muted/30 p-3 text-xs">
              <p className="font-medium text-foreground">Unidade: {unitLabel || "—"}</p>
              <p className="mt-1 text-muted-foreground">{preview.filtersLabel}</p>
              <div className="mt-2 grid grid-cols-2 gap-1.5 text-muted-foreground sm:grid-cols-4">
                <span>Títulos: <strong className="text-foreground">{preview.totals.titulos}</strong></span>
                <span>Clientes: <strong className="text-foreground">{preview.totals.clientes}</strong></span>
                <span>Em aberto: <strong className="text-foreground">{preview.totals.emAberto.toLocaleString("pt-BR", { style: "currency", currency: "BRL" })}</strong></span>
                <span>Recebido: <strong className="text-foreground">{preview.totals.recebido.toLocaleString("pt-BR", { style: "currency", currency: "BRL" })}</strong></span>
              </div>
            </div>
          )}
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={busy}>
            Cancelar
          </Button>
          <Button onClick={handleExport} disabled={busy || !preview} className="gap-2">
            {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : format === "pdf" ? <FileText className="h-4 w-4" /> : <FileSpreadsheet className="h-4 w-4" />}
            Gerar relatório
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
