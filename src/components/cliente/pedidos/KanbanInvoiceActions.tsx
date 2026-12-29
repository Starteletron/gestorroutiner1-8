import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import {
  Ban,
  ChevronDown,
  Copy,
  Download,
  ExternalLink,
  FileText,
  Loader2,
  Printer,
  RefreshCw,
  Send,
  TriangleAlert,
} from "lucide-react";
import { cn } from "@/lib/utils";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { DanfeViewerDialog, type DanfePreview } from "@/components/fiscal/DanfeViewerDialog";
import InvoiceSendDialog from "./InvoiceSendDialog";
import { invoiceBadgeState, type KanbanOrderGroup } from "./pedidos-kanban-utils";

const AUTHORIZED_STATUSES = ["authorized", "approved", "issued", "emitida", "autorizada"];
const CANCELED_STATUSES = ["canceled", "cancelled", "cancelada", "cancelado"];
const REJECTED_STATUSES = ["rejected", "failed", "error", "rejeitada", "rejeitado", "denied", "denegada"];

const FISCAL_COLUMNS =
  "id, company_id, status, invoice_number, series, access_key, pdf_url, xml_url, authorized_at, issued_on, canceled_at, amount, receiver_name, integration_id, origin_id, created_at";

interface KanbanInvoiceActionsProps {
  group: KanbanOrderGroup;
  isDark: boolean;
  theme: any;
  onOpen?: (group: KanbanOrderGroup) => void;
}

/**
 * Selo de situação da nota fiscal no cartão do Kanban.
 * Quando a nota está emitida, o selo verde vira um botão que abre as ações
 * da nota (ver DANFE, baixar PDF/XML, copiar chave, cancelar, sincronizar).
 */
const KanbanInvoiceActions = ({ group, isDark, theme, onOpen }: KanbanInvoiceActionsProps) => {
  const queryClient = useQueryClient();
  const [menuOpen, setMenuOpen] = useState(false);
  const [preview, setPreview] = useState<DanfePreview | null>(null);
  const [cancelOpen, setCancelOpen] = useState(false);
  const [sendOpen, setSendOpen] = useState(false);
  const [justification, setJustification] = useState("");
  const [canceling, setCanceling] = useState(false);
  const [syncing, setSyncing] = useState(false);

  const nf = invoiceBadgeState(group);
  const isIssued = nf.state === "emitida";
  const isCanceledBadge = nf.state === "cancelada";
  const numero = group.nota_fiscal_numero || group.spedy_invoice_number || null;
  const saleId = group.sale_id;
  const saleNumber = group.sale_number;
  const lavajatoOrderId = group.lavajato_order_id;

  const { data: details } = useQuery({
    queryKey: ["kanban-invoice-actions", saleId, saleNumber, lavajatoOrderId, numero],
    enabled: menuOpen && (isIssued || isCanceledBadge),
    queryFn: async () => {
      let fiscal: any = null;
      let sale: any = null;
      let lavajato: any = null;

      if (group.origem === "fiscal_invoice") {
        const fiscalId = group.key.replace(/^fiscal:/, "");
        const { data } = await supabase
          .from("fiscal_invoices")
          .select(FISCAL_COLUMNS)
          .eq("id", fiscalId)
          .maybeSingle();
        fiscal = data || null;
      }

      if (!fiscal && saleId) {
        const { data } = await supabase
          .from("fiscal_invoices")
          .select(FISCAL_COLUMNS)
          .eq("origin_id", saleId)
          .order("created_at", { ascending: false })
          .limit(6);
        const rows = (data || []) as any[];
        fiscal =
          rows.find((r) => AUTHORIZED_STATUSES.includes(String(r.status || "").toLowerCase())) ||
          rows[0] ||
          null;
      }

      if (!fiscal && numero) {
        const { data } = await supabase
          .from("fiscal_invoices")
          .select(FISCAL_COLUMNS)
          .eq("invoice_number", String(numero))
          .ilike("integration_id", "PDV-%")
          .order("created_at", { ascending: false })
          .limit(6);
        const rows = (data || []) as any[];
        fiscal =
          rows.find((r) => AUTHORIZED_STATUSES.includes(String(r.status || "").toLowerCase())) ||
          rows[0] ||
          null;
      }

      if (saleId) {
        const { data } = await supabase
          .from("sales")
          .select(
            "id, company_id, sale_number, nota_fiscal_url, nota_fiscal_xml_url, nota_fiscal_chave, nota_fiscal_numero, spedy_invoice_id, spedy_invoice_number, spedy_invoice_pdf_url, spedy_invoice_xml_url, spedy_invoice_status",
          )
          .eq("id", saleId)
          .maybeSingle();
        sale = data;
      }

      if (!sale && lavajatoOrderId) {
        const { data } = await supabase
          .from("lavajato_orders")
          .select("id, company_id, nota_fiscal_url, nota_fiscal_chave, nota_fiscal_numero")
          .eq("id", lavajatoOrderId)
          .maybeSingle();
        lavajato = data;
      }

      return { fiscal, sale, lavajato };
    },
  });

  const fiscal = details?.fiscal || null;
  const sale = details?.sale || null;
  const lavajato = details?.lavajato || null;

  const pdfUrl: string | null =
    fiscal?.pdf_url || sale?.nota_fiscal_url || sale?.spedy_invoice_pdf_url || lavajato?.nota_fiscal_url || group.nota_fiscal_url || null;
  const xmlUrl: string | null =
    fiscal?.xml_url || sale?.nota_fiscal_xml_url || sale?.spedy_invoice_xml_url || null;
  const accessKey: string | null =
    fiscal?.access_key || sale?.nota_fiscal_chave || lavajato?.nota_fiscal_chave || group.nota_fiscal_chave || null;
  const fiscalId: string | null = fiscal?.id || null;
  const companyId: string | null = fiscal?.company_id || sale?.company_id || lavajato?.company_id || null;
  const status = String(fiscal?.status || group.spedy_invoice_status || "").toLowerCase();
  const isCanceled = CANCELED_STATUSES.includes(status);
  const isRejected = REJECTED_STATUSES.includes(status);
  const canCancel = !!fiscalId && !isCanceled && !isRejected;

  const invalidate = () => {
    void queryClient.invalidateQueries({ queryKey: ["store-orders"] });
    void queryClient.invalidateQueries({ queryKey: ["fiscal-invoices"] });
    void queryClient.invalidateQueries({ queryKey: ["financeiro-pdv-sales"] });
    void queryClient.invalidateQueries({ queryKey: ["financeiro-pdv-invoice-status"] });
    void queryClient.invalidateQueries({ queryKey: ["financeiro-pedidos-site"] });
    void queryClient.invalidateQueries({ queryKey: ["financeiro-pedidos-site-cancelados"] });
    void queryClient.invalidateQueries({ queryKey: ["kanban-invoice-actions"] });
  };

  const handleViewDanfe = () => {
    if (!pdfUrl) {
      toast.error("DANFE indisponível para esta nota.");
      return;
    }
    setPreview({
      url: pdfUrl,
      title: `NF ${numero || "s/nº"}`,
      subtitle: group.customer?.nome || "Visualização da nota fiscal",
    });
  };

  const handleCopyKey = async () => {
    if (!accessKey) {
      toast.error("Chave de acesso indisponível para esta nota.");
      return;
    }
    try {
      await navigator.clipboard.writeText(accessKey);
      toast.success("Chave de acesso copiada.");
    } catch {
      toast.error("Não foi possível copiar a chave de acesso.");
    }
  };

  const handleSync = async () => {
    if (!companyId) {
      toast.error("Empresa da nota não identificada para sincronizar.");
      return;
    }
    setSyncing(true);
    try {
      const { data, error } = await supabase.functions.invoke("sync-spedy-invoices", {
        body: { company_id: companyId },
      });
      if (error) throw error;
      if ((data as any)?.ok === false) {
        throw new Error((data as any)?.error || (data as any)?.message || "Falha ao sincronizar");
      }
      toast.success("Status da nota atualizado com a Spedy.");
      invalidate();
    } catch (e: any) {
      toast.error(e?.message || "Erro ao sincronizar com a Spedy");
    } finally {
      setSyncing(false);
    }
  };

  const handleConfirmCancel = async () => {
    const j = justification.trim();
    if (j.length < 15) {
      toast.error("A justificativa deve ter no mínimo 15 caracteres.");
      return;
    }
    if (j.length > 255) {
      toast.error("A justificativa deve ter no máximo 255 caracteres.");
      return;
    }
    if (!fiscalId) return;
    setCanceling(true);
    try {
      const { data, error } = await supabase.functions.invoke("spedy-cancel-invoice", {
        body: { invoice_id: fiscalId, justification: j },
      });
      if (error) {
        const ctx: any = (error as any)?.context;
        let detail: any = null;
        try {
          detail = ctx && typeof ctx.text === "function" ? JSON.parse(await ctx.text()) : null;
        } catch {
          /* ignore */
        }
        throw new Error(detail?.error || detail?.details?.message || error.message);
      }
      if ((data as any)?.success === false) {
        throw new Error((data as any)?.error || "Falha ao cancelar");
      }
      toast.success(
        "Nota fiscal cancelada com sucesso" +
          ((data as any)?.protocol ? ` (protocolo ${(data as any).protocol})` : "") +
          ". Pedido movido para Cancelados.",
      );
      // O pedido cancelado vai para a coluna "Cancelados" (status cancelado),
      // junto com a nota fiscal cancelada.
      try {
        const now = new Date().toISOString();
        if (saleId) {
          await supabase
            .from("sales")
            .update({
              status: "cancelada",
              pipeline_stage: "cancelado",
              spedy_invoice_status: "canceled",
            } as any)
            .eq("id", saleId);
        }
        if (lavajatoOrderId) {
          await supabase
            .from("lavajato_orders")
            .update({ status: "cancelada", updated_at: now } as any)
            .eq("id", lavajatoOrderId);
        }
        if (group.origem === "store_order") {
          const ids = group.items.map((item: any) => item.id).filter(Boolean);
          if (ids.length > 0) {
            await supabase
              .from("store_orders")
              .update({ status: "cancelado", updated_at: now } as any)
              .in("id", ids);
          }
        }
      } catch {
        /* o cartão ainda vai para Cancelados pela leitura de fiscal_invoices */
      }
      setCancelOpen(false);
      setJustification("");
      invalidate();
    } catch (e: any) {
      toast.error(e?.message || "Erro ao cancelar nota fiscal");
    } finally {
      setCanceling(false);
    }
  };

  const nfTone =
    nf.state === "emitida"
      ? { bg: "rgba(16,185,129,0.15)", fg: "#059669", border: "rgba(16,185,129,0.35)" }
      : nf.state === "cancelada"
        ? { bg: "rgba(239,68,68,0.12)", fg: "#b91c1c", border: "rgba(239,68,68,0.35)" }
        : nf.state === "erro"
          ? { bg: "rgba(239,68,68,0.15)", fg: "#dc2626", border: "rgba(239,68,68,0.35)" }
          : { bg: "rgba(245,158,11,0.15)", fg: "#d97706", border: "rgba(245,158,11,0.35)" };

  if (!isIssued && !isCanceledBadge) {
    return (
      <span
        className="inline-flex items-center gap-1 text-[9px] font-bold uppercase tracking-wide px-1.5 py-0.5 rounded border"
        style={{ backgroundColor: nfTone.bg, color: nfTone.fg, borderColor: nfTone.border }}
        title={nf.label}
      >
        {nf.state === "erro" ? <TriangleAlert className="h-2.5 w-2.5" /> : <FileText className="h-2.5 w-2.5" />}
        {nf.label}
      </span>
    );
  }

  return (
    <>
      <DropdownMenu open={menuOpen} onOpenChange={setMenuOpen}>
        <DropdownMenuTrigger asChild>
          <button
            type="button"
            onPointerDown={(e) => e.stopPropagation()}
            onClick={(e) => e.stopPropagation()}
            title="Abrir opções da nota fiscal"
            className="inline-flex items-center gap-1 text-[9px] font-bold uppercase tracking-wide px-1.5 py-0.5 rounded border cursor-pointer transition-all hover:brightness-95 hover:shadow-sm active:scale-[0.98]"
            style={{ backgroundColor: nfTone.bg, color: nfTone.fg, borderColor: nfTone.border }}
          >
            <FileText className="h-2.5 w-2.5" />
            {nf.label}
            <ChevronDown className="h-2.5 w-2.5 opacity-70" />
          </button>
        </DropdownMenuTrigger>
        <DropdownMenuContent
          align="start"
          className="w-60"
          onClick={(e) => e.stopPropagation()}
          onPointerDown={(e) => e.stopPropagation()}
        >
          <DropdownMenuLabel className="text-[11px] font-semibold">
            Nota fiscal {numero ? `nº ${numero}` : ""}
            {fiscal?.series ? ` · série ${fiscal.series}` : ""}
          </DropdownMenuLabel>
          <DropdownMenuSeparator />

          <DropdownMenuItem
            disabled={!pdfUrl}
            onSelect={(e) => {
              e.preventDefault();
              handleViewDanfe();
            }}
            className="gap-2 text-xs"
          >
            <Printer className="h-3.5 w-3.5" />
            Ver nota (DANFE)
          </DropdownMenuItem>

          {pdfUrl && (
            <DropdownMenuItem asChild className="gap-2 text-xs">
              <a href={pdfUrl} download target="_blank" rel="noreferrer">
                <Download className="h-3.5 w-3.5" />
                Baixar PDF (DANFE)
              </a>
            </DropdownMenuItem>
          )}

          {xmlUrl ? (
            <DropdownMenuItem asChild className="gap-2 text-xs">
              <a href={xmlUrl} download target="_blank" rel="noreferrer">
                <Download className="h-3.5 w-3.5" />
                Baixar XML
              </a>
            </DropdownMenuItem>
          ) : (
            <DropdownMenuItem disabled className="gap-2 text-xs">
              <Download className="h-3.5 w-3.5" />
              XML indisponível
            </DropdownMenuItem>
          )}

          <DropdownMenuItem
            disabled={!accessKey}
            onSelect={(e) => {
              e.preventDefault();
              void handleCopyKey();
            }}
            className="gap-2 text-xs"
          >
            <Copy className="h-3.5 w-3.5" />
            Copiar chave de acesso
          </DropdownMenuItem>

          {pdfUrl && (
            <DropdownMenuItem asChild className="gap-2 text-xs">
              <a href={pdfUrl} target="_blank" rel="noreferrer">
                <ExternalLink className="h-3.5 w-3.5" />
                Abrir DANFE em nova aba
              </a>
            </DropdownMenuItem>
          )}

          <DropdownMenuSeparator />

          <DropdownMenuItem
            disabled={!pdfUrl && !xmlUrl}
            onSelect={(e) => {
              e.preventDefault();
              setSendOpen(true);
            }}
            className="gap-2 text-xs"
          >
            <Send className="h-3.5 w-3.5" />
            Enviar nota por e-mail / WhatsApp
          </DropdownMenuItem>

          <DropdownMenuItem
            disabled={syncing || !companyId}
            onSelect={(e) => {
              e.preventDefault();
              void handleSync();
            }}
            className="gap-2 text-xs"
          >
            {syncing ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <RefreshCw className="h-3.5 w-3.5" />}
            Sincronizar status com a Spedy
          </DropdownMenuItem>

          {onOpen && (
            <DropdownMenuItem
              onSelect={(e) => {
                e.preventDefault();
                onOpen(group);
              }}
              className="gap-2 text-xs"
            >
              <FileText className="h-3.5 w-3.5" />
              Abrir pedido
            </DropdownMenuItem>
          )}

          <DropdownMenuSeparator />

          <DropdownMenuItem
            disabled={!canCancel}
            onSelect={(e) => {
              e.preventDefault();
              setJustification("");
              setCancelOpen(true);
            }}
            className={cn(
              "gap-2 text-xs",
              canCancel ? "text-red-600 focus:text-red-600 focus:bg-red-50" : "text-muted-foreground",
            )}
          >
            <Ban className="h-3.5 w-3.5" />
            {isCanceled ? "Nota já cancelada" : canCancel ? "Cancelar nota fiscal" : "Cancelamento indisponível"}
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>

      <DanfeViewerDialog preview={preview} onClose={() => setPreview(null)} />

      <InvoiceSendDialog
        open={sendOpen}
        onOpenChange={setSendOpen}
        invoice={{
          numero,
          pdfUrl,
          xmlUrl,
          accessKey,
          customerName: group.customer?.nome || fiscal?.receiver_name || null,
          email: group.customer?.email || fiscal?.receiver_email || null,
          phone: group.customer?.telefone || group.customer?.whatsapp || group.customer?.celular || null,
          companyId,
        }}
      />

      <Dialog
        open={cancelOpen}
        onOpenChange={(v) => {
          if (!v) {
            setCancelOpen(false);
            setJustification("");
          }
        }}
      >
        <DialogContent className="max-w-lg" onClick={(e) => e.stopPropagation()}>
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-red-700">
              <Ban className="h-5 w-5" /> Cancelar Nota Fiscal
            </DialogTitle>
            <DialogDescription>
              Ação irreversível. A nota {numero ? `nº ${numero}` : ""} será cancelada oficialmente na SEFAZ via Spedy.
            </DialogDescription>
          </DialogHeader>

          <div>
            <Label htmlFor="kanban-cancel-just" className="text-sm">
              Justificativa do cancelamento <span className="text-red-600">*</span>
            </Label>
            <Textarea
              id="kanban-cancel-just"
              value={justification}
              onChange={(e) => setJustification(e.target.value.slice(0, 255))}
              placeholder="Descreva o motivo do cancelamento (mínimo 15 caracteres)"
              rows={4}
              className="mt-1"
            />
            <div className="flex justify-between text-xs text-muted-foreground mt-1">
              <span>Mínimo 15 caracteres — exigido pela SEFAZ</span>
              <span>{justification.length}/255</span>
            </div>
          </div>

          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => {
                setCancelOpen(false);
                setJustification("");
              }}
              disabled={canceling}
            >
              Voltar
            </Button>
            <Button
              variant="destructive"
              onClick={handleConfirmCancel}
              disabled={canceling || justification.trim().length < 15}
            >
              {canceling ? "Cancelando..." : "Confirmar Cancelamento"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
};

export default KanbanInvoiceActions;
