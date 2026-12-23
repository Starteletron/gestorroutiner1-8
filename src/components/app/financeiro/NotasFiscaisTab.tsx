import { usePersistentFilter } from "@/hooks/usePersistentFilter";
import { useState, useMemo, useRef, useEffect } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { format, parseISO, startOfMonth, endOfMonth } from "date-fns";
import { ptBR } from "date-fns/locale";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from "@/components/ui/table";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter,
} from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { DanfeViewerDialog } from "@/components/fiscal/DanfeViewerDialog";
import InvoiceSendDialog from "@/components/cliente/pedidos/InvoiceSendDialog";
import { ScrollArea } from "@/components/ui/scroll-area";
import { useMediaViewer } from "@/components/ui/MediaViewer";
import { resolveSpedyInvokeError, resolveSpedyDataError, translateSpedyErrorText } from "@/lib/spedy-error";
import { toast } from "sonner";
import {
  FileText, RefreshCw, Search, Download, ExternalLink, DollarSign, Receipt,
  TrendingUp, AlertCircle, CheckCircle2, Clock, XCircle, Send, Printer, X, Ban, Calendar as CalendarIcon,
  CircleDollarSign, Upload, QrCode, Filter, ChevronRight, ChevronDown, CalendarDays, Plus, FilePlus2,
} from "lucide-react";
import { useSearchParams } from "react-router-dom";
import { cn } from "@/lib/utils";
import { ClientMobileHeader, ClientMobileStat, ClientMobileTile, clientMobileTone, type ClientMobileTone } from "@/components/cliente/ClientMobileOverview";
import { invoiceStatusGroup, type InvoiceStatusGroup } from "@/lib/client-mobile-rules";

import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Calendar } from "@/components/ui/calendar";


interface Props { companyId: string; competencia: string; mobileMode?: boolean; onEmit?: () => void; onBack?: () => void }

const fmtCurrency = (v: number) =>
  new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(v || 0);

const onlyDigits = (value?: unknown) => String(value ?? "").replace(/\D/g, "");

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

type InvoicePaymentReference = {
  sourceId: string;
  sourceType: string;
  isFiscalInvoice: boolean;
};

const getInvoicePaymentReference = (inv: any): InvoicePaymentReference | null => {
  const source = String(inv?._source ?? "");
  const rawId = String(inv?.source_id ?? inv?.id ?? "");
  let sourceId = rawId;
  let sourceType = "fiscal_invoice";
  let isFiscalInvoice = !source;

  if (source === "attached" || rawId.startsWith("attached-")) {
    sourceId = rawId.replace(/^attached-/i, "");
    sourceType = "company_unsolicited_invoice";
    isFiscalInvoice = false;
  } else if (source === "client_request" || rawId.startsWith("nfse-req-")) {
    sourceId = rawId.replace(/^nfse-req-/i, "");
    sourceType = "client_request_nfse";
    isFiscalInvoice = false;
  } else if (source === "nota_fixa" || rawId.startsWith("fixa-")) {
    sourceId = rawId.replace(/^fixa-/i, "");
    sourceType = "fiscal_workflow_execution_nota_fixa";
    isFiscalInvoice = false;
  } else if (source === "expedition" || rawId.startsWith("exp-")) {
    sourceId = rawId.replace(/^exp-/i, "");
    sourceType = "warehouse_expedition";
    isFiscalInvoice = false;
  } else if (source === "purchase" || rawId.startsWith("compra-")) {
    sourceId = rawId.replace(/^compra-/i, "");
    sourceType = "purchase";
    isFiscalInvoice = false;
  } else if (rawId.startsWith("nfse_") || rawId.startsWith("nfse-")) {
    sourceId = rawId.replace(/^nfse[-_]/i, "");
    sourceType = "nfse_virtual";
    isFiscalInvoice = false;
  }

  if (!UUID_RE.test(sourceId)) return null;
  return { sourceId, sourceType, isFiscalInvoice };
};

const getInvoiceDirection = (inv: any): "compra" | "venda" =>
  inv?._direction === "compra" ? "compra" : "venda";

const DirectionBadge = ({ direction }: { direction: "compra" | "venda" }) => (
  <Badge
    variant="outline"
    className={
      direction === "compra"
        ? "bg-orange-500/15 text-orange-700 border-orange-500/30"
        : "bg-sky-500/15 text-sky-700 border-sky-500/30"
    }
  >
    {direction === "compra" ? "Compra" : "Venda"}
  </Badge>
);


const getInvoicePaymentKey = (ref: InvoicePaymentReference) => `${ref.sourceType}:${ref.sourceId}`;

const getAccessKeyIssuerCnpj = (accessKey?: unknown) => {
  const digits = onlyDigits(accessKey);
  return digits.length >= 20 ? digits.slice(6, 20) : "";
};

const getInvoiceIssuerCnpjs = (inv: any) => [
  inv?.last_error_payload?.company?.federalTaxNumber,
  inv?.last_error_payload?.issuer?.federalTaxNumber,
  inv?.last_error_payload?.emitter?.federalTaxNumber,
  inv?.last_error_payload?.companyFederalTaxNumber,
  getAccessKeyIssuerCnpj(inv?.access_key),
]
  .map(onlyDigits)
  .filter((doc) => doc.length === 14);

const invoiceMatchesCompany = (inv: any, companyCnpj: string) => {
  const issuerCnpjs = getInvoiceIssuerCnpjs(inv);
  return issuerCnpjs.length === 0 || issuerCnpjs.includes(companyCnpj);
};

const STATUS_META: Record<string, { color: string; icon: any; label: string }> = {
  paid:       { color: "bg-emerald-500/15 text-emerald-700 border-emerald-500/30", icon: CheckCircle2, label: "Paga" },
  authorized: { color: "bg-green-500/15 text-green-700 border-green-500/30", icon: CheckCircle2, label: "Autorizada" },
  approved:   { color: "bg-green-500/15 text-green-700 border-green-500/30", icon: CheckCircle2, label: "Autorizada" },
  processing: { color: "bg-blue-500/15 text-blue-700 border-blue-500/30", icon: Clock, label: "Processando" },
  created:    { color: "bg-slate-500/15 text-slate-700 border-slate-500/30", icon: Clock, label: "Criada" },
  draft:      { color: "bg-slate-500/15 text-slate-700 border-slate-500/30", icon: FileText, label: "Rascunho" },
  rejected:   { color: "bg-red-500/15 text-red-700 border-red-500/30", icon: XCircle, label: "Rejeitada" },
  failed:     { color: "bg-red-500/15 text-red-700 border-red-500/30", icon: XCircle, label: "Falhou" },
  error:      { color: "bg-red-500/15 text-red-700 border-red-500/30", icon: XCircle, label: "Erro" },
  canceled:   { color: "bg-orange-500/15 text-orange-700 border-orange-500/30", icon: AlertCircle, label: "Cancelada" },
  cancelled:  { color: "bg-orange-500/15 text-orange-700 border-orange-500/30", icon: AlertCircle, label: "Cancelada" },
};

const effectiveInvoiceStatus = (inv: any): string => {
  if (inv?.payment_status === "paid") return "paid";
  return String(inv?.status || "").toLowerCase();
};

const StatusBadge = ({ status, environment }: { status: string; environment?: string | null }) => {
  const meta = STATUS_META[status] ?? { color: "", icon: FileText, label: status };
  const Icon = meta.icon;
  const isHomolog = status === "draft" && environment === "homologation";
  return (
    <Badge
      variant="outline"
      className={`gap-1 ${isHomolog ? "bg-amber-500/15 text-amber-700 border-amber-500/30" : meta.color}`}
    >
      <Icon className="h-3 w-3" />{isHomolog ? "Homologação" : meta.label}
    </Badge>
  );
};

const TYPE_META: Record<string, { label: string; color: string }> = {
  "nfe":  { label: "NF-e",  color: "bg-blue-500/15 text-blue-700 border-blue-500/30" },
  "nfce": { label: "NFC-e", color: "bg-purple-500/15 text-purple-700 border-purple-500/30" },
  "nfse": { label: "NFS-e", color: "bg-emerald-500/15 text-emerald-700 border-emerald-500/30" },
  "cte":  { label: "CT-e",  color: "bg-amber-500/15 text-amber-700 border-amber-500/30" },
  "other":{ label: "Nota",  color: "bg-slate-500/15 text-slate-700 border-slate-500/30" },
};

const normalizeInvoiceType = (raw: any, extra?: string): keyof typeof TYPE_META => {
  const s = `${raw ?? ""} ${extra ?? ""}`.toLowerCase().replace(/[-_\s]/g, "");
  if (s.includes("nfce") || s.includes("consumerinvoice")) return "nfce";
  if (s.includes("nfse") || s.includes("serviceinvoice") || s.includes("notafiscaldeservico") || s.includes("notafiscaldeservicos")) return "nfse";
  if (s.includes("cte") || s.includes("conhecimentodetransporte")) return "cte";
  if (s.includes("nfe") || s.includes("productinvoice")) return "nfe";
  return "other";
};

const TypeBadge = ({ type }: { type: keyof typeof TYPE_META }) => {
  const meta = TYPE_META[type];
  return <Badge variant="outline" className={meta.color}>{meta.label}</Badge>;
};

const JsonBlock = ({ data }: { data: any }) => (
  <pre className="text-[11px] bg-muted rounded p-2 overflow-x-auto max-h-64 whitespace-pre-wrap break-words">
    {JSON.stringify(data ?? {}, null, 2)}
  </pre>
);

export default function NotasFiscaisTab({ companyId, competencia, mobileMode = false, onEmit, onBack }: Props) {
  const qc = useQueryClient();
  const [searchParams, setSearchParams] = useSearchParams();
  const [mobilePanel, setMobilePanel] = useState<"search" | "filter" | "period" | null>(null);
  const { openMedia } = useMediaViewer();

  const [year, month] = competencia.split("-").map(Number);
  const [startDate, setStartDate] = useState(format(startOfMonth(new Date(year, month - 1, 1)), "yyyy-MM-dd"));
  const [endDate, setEndDate] = useState(format(endOfMonth(new Date(year, month - 1, 1)), "yyyy-MM-dd"));

  // Keep date range in sync when the parent competência changes
  useEffect(() => {
    const [y, m] = competencia.split("-").map(Number);
    setStartDate(format(startOfMonth(new Date(y, m - 1, 1)), "yyyy-MM-dd"));
    setEndDate(format(endOfMonth(new Date(y, m - 1, 1)), "yyyy-MM-dd"));
  }, [competencia]);
  const [statusFilter, setStatusFilter] = usePersistentFilter("NotasFiscaisTab:statusFilter", "all");
  const [directionFilter, setDirectionFilter] = usePersistentFilter("NotasFiscaisTab:directionFilter", "all");
  const [paymentFilter, setPaymentFilter] = usePersistentFilter("NotasFiscaisTab:paymentFilter", "all");
  const [customerFilter, setCustomerFilter] = usePersistentFilter("NotasFiscaisTab:customerFilter", "");
  const [accessKeyFilter, setAccessKeyFilter] = usePersistentFilter("NotasFiscaisTab:accessKeyFilter", "");
  const [syncing, setSyncing] = useState(false);
  const [selectedInvoice, setSelectedInvoice] = useState<any | null>(null);
  const [resending, setResending] = useState(false);
  const [danfePreview, setDanfePreview] = useState<{ url: string; title: string } | null>(null);
  const [sendTarget, setSendTarget] = useState<any | null>(null);
  const [cancelTarget, setCancelTarget] = useState<any | null>(null);
  const [payingId, setPayingId] = useState<string | null>(null);

  const handleTogglePaid = async (inv: any) => {
    const paymentRef = getInvoicePaymentReference(inv);
    if (!paymentRef) {
      toast.error("Não foi possível identificar a nota para atualizar o pagamento.");
      return;
    }

    const isPaid = inv.payment_status === "paid";
    const direction = getInvoiceDirection(inv);
    const isCompra = direction === "compra";
    const origem = isCompra ? "compra_nf" : "nfse_cliente";
    setPayingId(inv.id);
    try {
      const newStatus = isPaid ? "pending" : "paid";
      const paidAt = isPaid ? null : new Date().toISOString();
      if (paymentRef.isFiscalInvoice) {
        // Best-effort update — some users (ex.: portal cliente) podem não ter permissão
        // de escrita em fiscal_invoices. O estado "pago" é derivado principalmente do
        // lançamento em company_financial_transactions abaixo, então não bloqueamos.
        const { error: updErr } = await supabase
          .from("fiscal_invoices")
          .update({ payment_status: newStatus, paid_at: paidAt })
          .eq("id", paymentRef.sourceId);
        if (updErr) {
          console.warn("[NotasFiscaisTab] fiscal_invoices update skipped:", updErr.message);
        }
      }

      const today = new Date();
      const competenciaTxn = format(today, "yyyy-MM");
      const dataStr = format(today, "yyyy-MM-dd");
      const { data: userData } = await supabase.auth.getUser();
      const invoiceCompanyId = inv.company_id || companyId;

      if (!isPaid) {
        const { data: existingTx, error: existingErr } = await supabase
          .from("company_financial_transactions")
          .select("id")
          .eq("company_id", invoiceCompanyId)
          .eq("reference_id", paymentRef.sourceId)
          .eq("reference_type", paymentRef.sourceType)
          .eq("origem", origem)
          .maybeSingle();
        if (existingErr) throw existingErr;

        const transactionPayload = {
          company_id: invoiceCompanyId,
          tipo: isCompra ? "despesa" : "receita",
          origem,
          descricao: `${isCompra ? "NF Compra" : "NF"} ${inv.invoice_number ?? "-"} - ${inv.receiver_name ?? ""}`.trim(),
          valor: Number(inv.amount || 0),
          data_vencimento: dataStr,
          data_pagamento: dataStr,
          competencia: competenciaTxn,
          status: "pago",
          reference_id: paymentRef.sourceId,
          reference_type: paymentRef.sourceType,
          numero_nota: String(inv.invoice_number ?? ""),
          created_by: userData?.user?.id ?? null,
        };

        const { error: txErr } = existingTx?.id
          ? await supabase
            .from("company_financial_transactions")
            .update(transactionPayload)
            .eq("id", existingTx.id)
          : await supabase.from("company_financial_transactions").insert(transactionPayload);
        if (txErr) throw txErr;

        // Notas de venda importadas: registra a baixa também no controle de expedições
        if (paymentRef.sourceType === "warehouse_expedition") {
          const saldo = Number(inv._saldo ?? inv.amount ?? 0);
          if (saldo > 0.009) {
            const { error: payErr } = await supabase.from("warehouse_expedition_payments").insert({
              company_id: invoiceCompanyId,
              expedition_id: paymentRef.sourceId,
              valor: saldo,
              data_pagamento: dataStr,
              descricao: "Baixa pela Central de Notas Fiscais",
              created_by: userData?.user?.id ?? null,
            });
            if (payErr) throw payErr;
          }
        }

        toast.success(
          isCompra
            ? "Nota de compra marcada como paga e despesa lançada no financeiro."
            : "Nota marcada como paga e receita lançada no financeiro."
        );
      } else {
        await supabase
          .from("company_financial_transactions")
          .delete()
          .eq("reference_id", paymentRef.sourceId)
          .eq("reference_type", paymentRef.sourceType)
          .eq("origem", origem);

        if (paymentRef.sourceType === "warehouse_expedition") {
          await supabase
            .from("warehouse_expedition_payments")
            .delete()
            .eq("expedition_id", paymentRef.sourceId)
            .eq("descricao", "Baixa pela Central de Notas Fiscais");
        }

        // Nota de compra em aberto volta para Contas a Pagar
        if (isCompra) {
          await supabase.from("company_financial_transactions").insert({
            company_id: invoiceCompanyId,
            tipo: "despesa",
            origem,
            descricao: `NF Compra ${inv.invoice_number ?? "-"} - ${inv.receiver_name ?? ""}`.trim(),
            valor: Number(inv.amount || 0),
            data_vencimento: dataStr,
            data_pagamento: null,
            competencia: competenciaTxn,
            status: "pendente",
            reference_id: paymentRef.sourceId,
            reference_type: paymentRef.sourceType,
            numero_nota: String(inv.invoice_number ?? ""),
            created_by: userData?.user?.id ?? null,
          });
        }
        toast.success("Pagamento desmarcado. Lançamento financeiro atualizado.");
      }
      qc.invalidateQueries({ queryKey: ["fiscal-invoices", companyId] });
      qc.invalidateQueries({ queryKey: ["expedition-receivables"] });
      qc.invalidateQueries({ queryKey: ["all-transactions-cp"] });
      qc.invalidateQueries({ queryKey: ["financial-transactions"] });
    } catch (e: any) {
      toast.error(e?.message || "Erro ao atualizar pagamento");
    } finally {
      setPayingId(null);
    }
  };


  const openDanfe = (inv: any) => inv?.pdf_url && setDanfePreview({
    url: inv.pdf_url,
    title: `NF-e ${inv.invoice_number ?? "s/nº"} / série ${inv.series ?? "-"}`,
  });

  const { data: invoices = [], isLoading } = useQuery({
    queryKey: ["fiscal-invoices", companyId, competencia, startDate, endDate],
    queryFn: async () => {
      const { data: company } = await supabase
        .from("companies")
        .select("cnpj")
        .eq("id", companyId)
        .maybeSingle();
      const companyCnpj = onlyDigits(company?.cnpj);

      const { data, error } = await supabase
        .from("fiscal_invoices").select("*")
        .eq("company_id", companyId).in("invoice_type", ["NF-e", "NFC-e", "NFCe", "NFE", "NFCE", "NFS-e", "NFSe", "NFSE", "serviceInvoice"])
        .or(`and(issued_on.gte.${startDate}T00:00:00,issued_on.lte.${endDate}T23:59:59),and(issued_on.is.null,created_at.gte.${startDate}T00:00:00,created_at.lte.${endDate}T23:59:59)`)
        .order("created_at", { ascending: false });
      if (error) {
        const ctx: any = (error as any)?.context;
        let detail: any = null;
        try { detail = ctx && typeof ctx.text === "function" ? JSON.parse(await ctx.text()) : null; } catch { /* ignore */ }
        throw new Error(detail?.error || detail?.message || error.message);
      }
      const invoicesFromTable = (data ?? []).filter((inv: any) => !companyCnpj || invoiceMatchesCompany(inv, companyCnpj));

      // Also include NFS-e emitted via client_requests (Notas Emitidas)
      const { data: requests } = await supabase
        .from("client_requests")
        .select(`
          id, protocol, subject, message, attachment_url, created_at, updated_at,
          client_request_messages ( id, message, attachment_url, created_at )
        `)
        .eq("company_id", companyId)
        .eq("category", "nota_fiscal_servico")
        .eq("status", "concluida")
        .or(`and(updated_at.gte.${startDate}T00:00:00,updated_at.lte.${endDate}T23:59:59),and(created_at.gte.${startDate}T00:00:00,created_at.lte.${endDate}T23:59:59)`);

      const nfseInvoices = (requests || []).map((req: any) => {
        const messages = req.client_request_messages || [];
        let invoiceUrl = "";
        const linkMsg = messages.find((m: any) => /(https?:\/\/[^\s]+)/i.test(m.message || ""));
        if (linkMsg) {
          const m = linkMsg.message.match(/(https?:\/\/[^\s]+)/i);
          if (m) invoiceUrl = m[1];
        }
        if (!invoiceUrl) {
          const attach = messages.find((m: any) => m.attachment_url);
          if (attach) invoiceUrl = attach.attachment_url;
        }
        if (!invoiceUrl && req.attachment_url) invoiceUrl = req.attachment_url;

        let receiverName = "";
        const tMatch = req.message?.match(/(?:Nome\/Razão Social|Tomador):\s*(.+?)(?:\n|$)/i);
        if (tMatch) receiverName = tMatch[1].trim();

        let amount = 0;
        const vMatch = req.message?.match(/Valor(?:\s+do\s+Serviço)?:\s*R?\$?\s*([\d.,]+)/i);
        if (vMatch) amount = parseFloat(vMatch[1].replace(/\./g, "").replace(",", ".")) || 0;

        return {
          id: `nfse-req-${req.id}`,
          source_id: req.id,
          company_id: companyId,
          invoice_type: "NFS-e",
          status: "authorized",
          invoice_number: req.protocol,
          series: null,
          receiver_name: receiverName || req.subject,
          amount,
          issued_on: req.updated_at,
          created_at: req.created_at,
          pdf_url: invoiceUrl || null,
          access_key: null,
          _source: "client_request",
        };
      });

      // Also include manually attached invoices (unsolicited / anexadas pela contabilidade).
      // Fetch by competência AND by date range in parallel, then dedupe.
      const [byComp, byDate] = await Promise.all([
        supabase
          .from("company_unsolicited_invoices")
          .select("id, competencia, numero_nota, descricao, valor_total, arquivo_url, arquivo_nome, data_emissao, created_at")
          .eq("company_id", companyId)
          .eq("competencia", competencia),
        supabase
          .from("company_unsolicited_invoices")
          .select("id, competencia, numero_nota, descricao, valor_total, arquivo_url, arquivo_nome, data_emissao, created_at")
          .eq("company_id", companyId)
          .gte("data_emissao", startDate)
          .lte("data_emissao", endDate),
      ]);
      const attachedMap = new Map<string, any>();
      [...(byComp.data || []), ...(byDate.data || [])].forEach((r: any) => attachedMap.set(r.id, r));
      const attached = Array.from(attachedMap.values());

      const attachedInvoices = (attached || []).map((a: any) => ({
        id: `attached-${a.id}`,
        source_id: a.id,
        company_id: companyId,
        invoice_type: normalizeInvoiceType(a.arquivo_nome, a.descricao).toUpperCase(),
        status: "authorized",
        invoice_number: a.numero_nota,
        series: null,
        receiver_name: a.descricao || a.arquivo_nome || "Nota anexada",
        amount: Number(a.valor_total || 0),
        issued_on: a.data_emissao,
        created_at: a.created_at,
        pdf_url: a.arquivo_url || null,
        access_key: null,
        _source: "attached",
      }));

      // Also include "notas fixas" issued via fiscal workflow (EMITIR_NOTA_FIXA)
      const { data: fixaSubstage } = await supabase
        .from("fiscal_workflow_substages")
        .select("id").eq("codigo", "EMITIR_NOTA_FIXA").maybeSingle();
      const { data: competenceRow } = await supabase
        .from("competences").select("id").eq("ano_mes", competencia).maybeSingle();

      let fixaInvoices: any[] = [];
      if (fixaSubstage?.id && competenceRow?.id) {
        const { data: fixaExecs } = await supabase
          .from("fiscal_workflow_executions")
          .select("id, arquivo_url, arquivo_nome, valor_nota_fixa, concluido_em, updated_at")
          .eq("company_id", companyId)
          .eq("competence_id", competenceRow.id)
          .eq("substage_id", fixaSubstage.id)
          .eq("status", "concluido");
        fixaInvoices = (fixaExecs || []).map((e: any) => ({
          id: `fixa-${e.id}`,
          source_id: e.id,
          company_id: companyId,
          invoice_type: "NFS-e",
          status: "authorized",
          invoice_number: null,
          series: null,
          receiver_name: "Nota Fiscal de Serviço - Honorários",
          amount: Number(e.valor_nota_fixa || 0),
          issued_on: e.concluido_em || e.updated_at,
          created_at: e.concluido_em || e.updated_at,
          pdf_url: e.arquivo_url || null,
          access_key: null,
          _source: "nota_fixa",
        }));
      }

      // Notas fiscais de VENDA importadas (expedições / analisador de NF de venda)
      const { data: expeditions } = await supabase
        .from("warehouse_expeditions")
        .select("id, company_id, numero_nota, cliente_nome, nfe_details, valor_nota, valor_venda, data_venda, created_at, status, nota_fiscal_url, xml_venda")
        .eq("company_id", companyId)
        .or(`and(data_venda.gte.${startDate},data_venda.lte.${endDate}),and(data_venda.is.null,created_at.gte.${startDate}T00:00:00,created_at.lte.${endDate}T23:59:59)`)
        .order("created_at", { ascending: false });

      const expeditionIds = (expeditions || []).map((e: any) => e.id);
      let expeditionPaidMap: Record<string, number> = {};
      if (expeditionIds.length > 0) {
        const { data: pays } = await supabase
          .from("warehouse_expedition_payments")
          .select("expedition_id, valor")
          .in("expedition_id", expeditionIds);
        (pays || []).forEach((p: any) => {
          expeditionPaidMap[p.expedition_id] = (expeditionPaidMap[p.expedition_id] || 0) + Number(p.valor || 0);
        });
      }

      const expeditionInvoices = (expeditions || []).map((e: any) => {
        const total = Number(e.valor_nota || e.valor_venda || 0);
        const pago = Number(expeditionPaidMap[e.id] || 0);
        const nfe = e.nfe_details || {};
        const cancelada = String(e.status || "").toLowerCase() === "cancelado";
        return {
          id: `exp-${e.id}`,
          source_id: e.id,
          company_id: e.company_id,
          invoice_type: "NF-e",
          status: cancelada ? "canceled" : "authorized",
          invoice_number: e.numero_nota,
          series: nfe?.serie ?? null,
          receiver_name: e.cliente_nome || nfe?.destinatario?.nome || "Cliente não identificado",
          amount: total,
          issued_on: e.data_venda || e.created_at,
          created_at: e.created_at,
          pdf_url: e.nota_fiscal_url || null,
          access_key: nfe?.chave_acesso || nfe?.chave || null,
          _source: "expedition",
          _direction: "venda",
          _saldo: Number((total - pago).toFixed(2)),
          _pago: pago,
          payment_status: total > 0 && total - pago <= 0.009 ? "paid" : undefined,
        };
      });

      // Notas fiscais de COMPRA
      const { data: purchases } = await supabase
        .from("purchases")
        .select("id, company_id, invoice_number, supplier_name, total, data_pedido, data_recebimento, created_at, status, nota_url")
        .eq("company_id", companyId)
        .or(`and(data_recebimento.gte.${startDate},data_recebimento.lte.${endDate}),and(data_recebimento.is.null,created_at.gte.${startDate}T00:00:00,created_at.lte.${endDate}T23:59:59)`)
        .order("created_at", { ascending: false });

      const purchaseInvoices = (purchases || []).map((p: any) => ({
        id: `compra-${p.id}`,
        source_id: p.id,
        company_id: p.company_id,
        invoice_type: "NF-e",
        status: String(p.status || "").toLowerCase() === "cancelado" ? "canceled" : "authorized",
        invoice_number: p.invoice_number,
        series: null,
        receiver_name: p.supplier_name || "Fornecedor não identificado",
        amount: Number(p.total || 0),
        issued_on: p.data_recebimento || p.data_pedido || p.created_at,
        created_at: p.created_at,
        pdf_url: p.nota_url || null,
        access_key: null,
        _source: "purchase",
        _direction: "compra",
      }));

      const allInvoices = [
        ...invoicesFromTable,
        ...nfseInvoices,
        ...attachedInvoices,
        ...fixaInvoices,
        ...expeditionInvoices,
        ...purchaseInvoices,
      ];
      const paymentRefs = allInvoices
        .map(getInvoicePaymentReference)
        .filter(Boolean) as InvoicePaymentReference[];
      const referenceIds = Array.from(new Set(paymentRefs.map((ref) => ref.sourceId)));
      const referenceTypes = Array.from(new Set(paymentRefs.map((ref) => ref.sourceType)));

      let paidKeys = new Set<string>();
      if (referenceIds.length > 0 && referenceTypes.length > 0) {
        const { data: paidTransactions } = await supabase
          .from("company_financial_transactions")
          .select("reference_id, reference_type, status")
          .eq("company_id", companyId)
          .in("origem", ["nfse_cliente", "compra_nf"])
          .in("reference_id", referenceIds)
          .in("reference_type", referenceTypes);
        paidKeys = new Set(
          (paidTransactions || [])
            .filter((tx: any) => tx.status !== "pendente" && tx.status !== "atrasado")
            .map((tx: any) => `${tx.reference_type}:${tx.reference_id}`)
        );
      }

      return allInvoices.map((inv: any) => {
        const ref = getInvoicePaymentReference(inv);
        return ref && paidKeys.has(getInvoicePaymentKey(ref))
          ? { ...inv, payment_status: "paid" }
          : inv;
      });

    },
    enabled: !!companyId,
  });

  // Notas de COMPRA não pagas alimentam automaticamente o Contas a Pagar
  useEffect(() => {
    const syncPayables = async () => {
      const pendentes = (invoices as any[]).filter(
        (inv) => getInvoiceDirection(inv) === "compra"
          && inv.payment_status !== "paid"
          && Number(inv.amount || 0) > 0
          && String(inv.status).toLowerCase() !== "canceled"
      );
      if (pendentes.length === 0) return;

      const refs = pendentes
        .map((inv) => ({ inv, ref: getInvoicePaymentReference(inv) }))
        .filter((r) => !!r.ref) as { inv: any; ref: InvoicePaymentReference }[];
      if (refs.length === 0) return;

      const { data: existing } = await supabase
        .from("company_financial_transactions")
        .select("reference_id")
        .eq("company_id", companyId)
        .eq("origem", "compra_nf")
        .in("reference_id", refs.map((r) => r.ref.sourceId));
      const existingIds = new Set((existing || []).map((t: any) => t.reference_id));

      const toInsert = refs
        .filter((r) => !existingIds.has(r.ref.sourceId))
        .map((r) => ({
          company_id: r.inv.company_id || companyId,
          tipo: "despesa",
          origem: "compra_nf",
          descricao: `NF Compra ${r.inv.invoice_number ?? "-"} - ${r.inv.receiver_name ?? ""}`.trim(),
          valor: Number(r.inv.amount || 0),
          data_vencimento: format(
            parseISO(String(r.inv.issued_on || r.inv.created_at).slice(0, 10) + "T00:00:00"),
            "yyyy-MM-dd"
          ),
          competencia,
          status: "pendente",
          reference_id: r.ref.sourceId,
          reference_type: r.ref.sourceType,
          numero_nota: String(r.inv.invoice_number ?? ""),
        }));

      if (toInsert.length === 0) return;
      const { error } = await supabase.from("company_financial_transactions").insert(toInsert);
      if (!error) {
        qc.invalidateQueries({ queryKey: ["all-transactions-cp"] });
        qc.invalidateQueries({ queryKey: ["financial-transactions"] });
      }
    };
    if (invoices.length > 0) syncPayables().catch(() => {});
  }, [invoices, companyId, competencia, qc]);

  const filtered = useMemo(() => invoices.filter((inv: any) => {
    if (statusFilter !== "all" && String(inv.status).toLowerCase() !== statusFilter) return false;
    if (directionFilter !== "all" && getInvoiceDirection(inv) !== directionFilter) return false;
    if (paymentFilter === "paid" && inv.payment_status !== "paid") return false;
    if (paymentFilter === "unpaid" && inv.payment_status === "paid") return false;
    if (customerFilter && !(inv.receiver_name || "").toLowerCase().includes(customerFilter.toLowerCase())) return false;
    if (accessKeyFilter && !(inv.access_key || "").includes(accessKeyFilter)) return false;
    return true;
  }), [invoices, statusFilter, directionFilter, paymentFilter, customerFilter, accessKeyFilter]);

  const totals = useMemo(() => ({
    count: filtered.length,
    amount: filtered.reduce((s, i: any) => s + Number(i.amount || 0), 0),
    authorized: filtered.filter((i: any) => ["authorized", "approved"].includes(String(i.status).toLowerCase())).length,
    rejected: filtered.filter((i: any) => ["rejected", "failed", "error"].includes(String(i.status).toLowerCase())).length,
    vendas: filtered.filter((i: any) => getInvoiceDirection(i) === "venda").length,
    compras: filtered.filter((i: any) => getInvoiceDirection(i) === "compra").length,
    aberto: filtered
      .filter((i: any) => i.payment_status !== "paid" && !["canceled", "draft"].includes(String(i.status).toLowerCase()))
      .reduce((s, i: any) => s + Number(i._saldo ?? i.amount ?? 0), 0),
  }), [filtered]);


  const mobileScope = searchParams.get("nf_tipo") || "all";
  const mobileStatus = searchParams.get("nf_sit") || "all";
  const setMobileParam = (key: string, value: string | null) => setSearchParams(prev => {
    const next = new URLSearchParams(prev);
    if (value) next.set(key, value); else next.delete(key);
    return next;
  }, { replace: true });
  const mobileBase = useMemo(() => !mobileMode ? [] : invoices.filter((inv: any) => {
    if (mobileScope === "venda" && getInvoiceDirection(inv) !== "venda") return false;
    if (mobileScope === "compra" && getInvoiceDirection(inv) !== "compra") return false;
    if (mobileScope === "servico" && normalizeInvoiceType(inv.invoice_type, inv.receiver_name) !== "nfse") return false;
    if (paymentFilter === "paid" && inv.payment_status !== "paid") return false;
    if (paymentFilter === "unpaid" && inv.payment_status === "paid") return false;
    if (customerFilter && !(inv.receiver_name || "").toLowerCase().includes(customerFilter.toLowerCase())) return false;
    return true;
  }), [mobileMode, invoices, mobileScope, paymentFilter, customerFilter]);
  const mobileCounts = useMemo(() => {
    const counts: Record<InvoiceStatusGroup, number> = { authorized: 0, pending: 0, canceled: 0 };
    mobileBase.forEach((inv: any) => { counts[invoiceStatusGroup(inv.status)]++; });
    return counts;
  }, [mobileBase]);
  const mobileList = useMemo(() => mobileStatus === "all" ? mobileBase : mobileBase.filter((inv: any) => invoiceStatusGroup(inv.status) === mobileStatus), [mobileBase, mobileStatus]);
  const mobileStatusMeta: Record<InvoiceStatusGroup, { label: string; tone: ClientMobileTone; icon: any }> = {
    authorized: { label: "Autorizada", tone: "success", icon: CheckCircle2 },
    pending: { label: "Pendente", tone: "warning", icon: Clock },
    canceled: { label: "Cancelada", tone: "danger", icon: XCircle },
  };

  const handleSync = async () => {
    setSyncing(true);
    try {
      // Always fetch ALL statuses — filters happen client-side.
      const { data, error } = await supabase.functions.invoke("sync-spedy-invoices", {
        body: {
          company_id: companyId,
          start_date: startDate,
          end_date: endDate,
          access_key: accessKeyFilter || undefined,
          customer: customerFilter || undefined,
        },
      });
      if (error) {
        const ctx: any = (error as any)?.context;
        let detail: any = null;
        try { detail = ctx && typeof ctx.text === "function" ? JSON.parse(await ctx.text()) : null; } catch { /* ignore */ }
        throw new Error(detail?.error || detail?.message || error.message);
      }
      if ((data as any)?.ok === false) throw new Error((data as any)?.error || (data as any)?.message || "Falha ao reenviar");
      toast.success(`Sincronizadas ${data?.upserted ?? 0} notas`);
      qc.invalidateQueries({ queryKey: ["fiscal-invoices", companyId] });
    } catch (e: any) {
      toast.error(e?.message || "Erro ao sincronizar com Spedy");
    } finally { setSyncing(false); }
  };

  const handleResend = async (inv: any) => {
    // Locate original PDV sale via integration_id "PDV-{sale_number}"
    const saleNumber = (inv.integration_id || "").startsWith("PDV-")
      ? inv.integration_id.slice(4) : null;
    if (!saleNumber) {
      toast.error("Esta nota não tem venda vinculada. Reenvio automático indisponível.");
      return;
    }
    setResending(true);
    try {
      const { data: sale } = await supabase
        .from("sales").select("id").eq("company_id", companyId)
        .eq("sale_number", saleNumber).maybeSingle();
      if (!sale?.id) throw new Error("Venda original não encontrada");

      // Clear rejected invoice so emit function can proceed
      await supabase.from("fiscal_invoices").update({ status: "rejected" }).eq("id", inv.id);

      const { data, error } = await supabase.functions.invoke("emit-spedy-product-invoice", {
        body: { sale_id: sale.id },
      });
      if (error) {
        const info = await resolveSpedyInvokeError(error, "Falha ao reenviar a nota para a Spedy.");
        console.error("[Spedy] reenvio erro:", info.details ?? error);
        throw new Error(info.message);
      }
      if (data?.ok === false) {
        const info = resolveSpedyDataError(data, "Falha ao reenviar a nota para a Spedy.");
        console.error("[Spedy] reenvio recusado:", data);
        toast.error(info.message, { duration: 15000 });
        qc.invalidateQueries({ queryKey: ["fiscal-invoices", companyId] });
        return;
      }
      toast.success("Reenvio disparado: " + (data?.status ?? "processando"));
      qc.invalidateQueries({ queryKey: ["fiscal-invoices", companyId] });
      setSelectedInvoice(null);
    } catch (e: any) {
      toast.error(e?.message || "Erro ao reenviar");
    } finally { setResending(false); }
  };

  return (
    <div className="space-y-6">
      {mobileMode && (
        <div className="space-y-3 lg:hidden">
          <ClientMobileHeader
            banner
            title="Notas Fiscais"
            subtitle="Emissão, recebimento e controle"
            onBack={() => onBack?.()}
            actions={<>
              <button type="button" aria-label="Buscar nota" aria-pressed={mobilePanel === "search"} onClick={() => setMobilePanel(v => v === "search" ? null : "search")} className="flex h-10 w-10 items-center justify-center rounded-full"><Search className="h-5 w-5" /></button>
              <button type="button" aria-label="Filtrar notas" aria-pressed={mobilePanel === "filter"} onClick={() => setMobilePanel(v => v === "filter" ? null : "filter")} className="flex h-10 w-10 items-center justify-center rounded-full"><Filter className="h-5 w-5" /></button>
            </>}
          >
            <div className={cn("mt-5 grid gap-2", onEmit ? "grid-cols-4" : "grid-cols-3")}>
              {onEmit && <ClientMobileTile label="Emitir NF" icon={FilePlus2} active onClick={onEmit} />}
              <ClientMobileTile label="Recebidas" icon={Download} active={mobileScope === "compra"} onClick={() => setMobileParam("nf_tipo", "compra")} />
              <ClientMobileTile label="Emitidas" icon={Upload} active={mobileScope === "venda"} onClick={() => setMobileParam("nf_tipo", "venda")} />
              <ClientMobileTile label="NFS-e" icon={QrCode} active={mobileScope === "servico"} onClick={() => setMobileParam("nf_tipo", "servico")} />
            </div>
          </ClientMobileHeader>

          <div className="relative !-mt-6 space-y-3">
            {mobilePanel === "search" && (
              <label className="flex h-12 items-center gap-3 rounded-2xl border border-border bg-card px-4 shadow-sm">
                <Search className="h-5 w-5 shrink-0 text-muted-foreground" />
                <input autoFocus aria-label="Buscar por cliente" value={customerFilter} onChange={e => setCustomerFilter(e.target.value)} placeholder="Buscar por cliente..." className="w-full bg-transparent text-sm outline-none placeholder:text-muted-foreground" />
              </label>
            )}
            {mobilePanel === "filter" && (
              <div className="client-mobile-panel flex items-end gap-2">
                <div className="flex-1">
                  <span className="mb-1 block text-[11px] text-muted-foreground">Pagamento</span>
                  <Select value={paymentFilter} onValueChange={setPaymentFilter}>
                    <SelectTrigger aria-label="Pagamento" className="h-10"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">Todas</SelectItem>
                      <SelectItem value="paid">Pagas</SelectItem>
                      <SelectItem value="unpaid">Não pagas</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <Button onClick={handleSync} disabled={syncing} variant="outline" className="h-10"><RefreshCw className={cn("mr-2 h-4 w-4", syncing && "animate-spin")} />Sincronizar</Button>
              </div>
            )}
            <div className="client-mobile-month !block">
              <button type="button" aria-expanded={mobilePanel === "period"} onClick={() => setMobilePanel(v => v === "period" ? null : "period")} className="flex w-full items-center gap-4 text-left">
                <CalendarDays className="h-6 w-6 shrink-0" />
                <span className="flex-1"><span className="block text-[11px] text-muted-foreground">Período</span><span className="block text-sm font-semibold tabular-nums">{format(parseISO(startDate), "dd/MM/yyyy")} – {format(parseISO(endDate), "dd/MM/yyyy")}</span></span>
                <ChevronDown className={cn("h-4 w-4 transition-transform", mobilePanel === "period" && "rotate-180")} />
              </button>
              {mobilePanel === "period" && (
                <div className="mt-3 grid grid-cols-2 gap-2 border-t border-border pt-3">
                  <label className="text-[11px] text-muted-foreground">Data inicial<Input type="date" value={startDate} max={endDate} onChange={e => e.target.value && setStartDate(e.target.value)} className="mt-1 h-10 text-sm text-foreground" /></label>
                  <label className="text-[11px] text-muted-foreground">Data final<Input type="date" value={endDate} min={startDate} onChange={e => e.target.value && setEndDate(e.target.value)} className="mt-1 h-10 text-sm text-foreground" /></label>
                </div>
              )}
            </div>

            <div className="grid grid-cols-4 gap-2">
              <ClientMobileStat label="Autorizadas" value={mobileCounts.authorized} icon={CheckCircle2} tone="success" active={mobileStatus === "authorized"} onClick={() => setMobileParam("nf_sit", mobileStatus === "authorized" ? null : "authorized")} />
              <ClientMobileStat label="Pendentes" value={mobileCounts.pending} icon={Clock} tone="warning" active={mobileStatus === "pending"} onClick={() => setMobileParam("nf_sit", mobileStatus === "pending" ? null : "pending")} />
              <ClientMobileStat label="Canceladas" value={mobileCounts.canceled} icon={XCircle} tone="danger" active={mobileStatus === "canceled"} onClick={() => setMobileParam("nf_sit", mobileStatus === "canceled" ? null : "canceled")} />
              <ClientMobileStat label="Total" value={mobileBase.length} icon={FileText} tone="info" onClick={() => setMobileParam("nf_sit", null)} />
            </div>

            <div className="client-mobile-segment">
              {[["all", "Todas"], ["venda", "Vendas"], ["compra", "Compras"], ["servico", "Serviços"]].map(([value, label]) => (
                <button key={value} type="button" data-active={mobileScope === value} onClick={() => setMobileParam("nf_tipo", value === "all" ? null : value)}>{label}</button>
              ))}
            </div>

            {isLoading ? (
              <p className="py-8 text-center text-sm text-muted-foreground">Carregando notas...</p>
            ) : mobileList.length === 0 ? (
              <div className="client-mobile-panel py-10 text-center">
                <Receipt className="mx-auto mb-3 h-10 w-10 text-muted-foreground/40" />
                <p className="text-sm text-muted-foreground">Nenhuma nota encontrada neste período.</p>
              </div>
            ) : (
              <ul className="space-y-2">
                {mobileList.map((inv: any) => {
                  const st = String(inv.status || "").toLowerCase();
                  const group = invoiceStatusGroup(st);
                  const meta = mobileStatusMeta[group];
                  const MetaIcon = meta.icon;
                  const direction = getInvoiceDirection(inv);
                  const type = normalizeInvoiceType(inv.invoice_type, inv.receiver_name);
                  const when = inv.authorized_at || inv.issued_on || inv.created_at;
                  const paymentRef = getInvoicePaymentReference(inv);
                  return (
                    <li key={inv.id} className="client-mobile-row !items-start">
                      <span className={cn("flex h-11 w-11 shrink-0 items-center justify-center rounded-xl", clientMobileTone(meta.tone))}><FileText className="h-5 w-5" /></span>
                      <div className="min-w-0 flex-1">
                        <button type="button" aria-label={`Abrir nota ${inv.invoice_number ?? ""} de ${inv.receiver_name || "cliente"}`} onClick={() => setSelectedInvoice(inv)} className="flex w-full items-start gap-2 text-left">
                          <span className="min-w-0 flex-1">
                            <span className="block truncate text-sm font-bold uppercase">{inv.receiver_name || "-"}</span>
                            {inv.receiver_document && <span className="block truncate text-xs text-muted-foreground">CNPJ: {inv.receiver_document}</span>}
                            <span className="block text-xs text-muted-foreground">Nº {inv.invoice_number ?? "-"}</span>
                          </span>
                          <span className="shrink-0 text-right">
                            <strong className="block text-sm tabular-nums text-primary">{fmtCurrency(Number(inv.amount || 0))}</strong>
                            <span className="block text-[11px] text-muted-foreground">{when ? format(parseISO(when), "dd/MM/yyyy HH:mm", { locale: ptBR }) : "-"}</span>
                          </span>
                          <ChevronRight className="mt-2 h-4 w-4 shrink-0 text-muted-foreground" />
                        </button>
                        <div className="mt-2 flex flex-wrap items-center gap-1.5">
                          <span className={cn("client-mobile-chip", clientMobileTone(meta.tone))}><MetaIcon className="h-3 w-3" />{meta.label}</span>
                          <span className={cn("client-mobile-chip", clientMobileTone(direction === "compra" ? "violet" : "info"))}>{direction === "compra" ? "Compra" : "Venda"}</span>
                          {type !== "other" && <span className={cn("client-mobile-chip", clientMobileTone("info"))}>{TYPE_META[type].label}</span>}
                          {group === "authorized" && <span className={cn("client-mobile-chip", clientMobileTone(inv.payment_status === "paid" ? "success" : "danger"))}>{inv.payment_status === "paid" ? "Paga" : "Não paga"}</span>}
                          <span className="ml-auto flex items-center">
                            {inv.pdf_url && <Button size="icon" variant="ghost" className="h-8 w-8" onClick={() => openDanfe(inv)} aria-label="Visualizar DANFE"><Printer className="h-4 w-4" /></Button>}
                            {inv.xml_url && <Button size="icon" variant="ghost" className="h-8 w-8" asChild aria-label="Baixar XML"><a href={inv.xml_url} download target="_blank" rel="noreferrer"><Download className="h-4 w-4" /></a></Button>}
                            {(inv.pdf_url || inv.xml_url) && <Button size="icon" variant="ghost" className="h-8 w-8" onClick={() => setSendTarget(inv)} aria-label="Enviar nota por e-mail ou WhatsApp"><Send className="h-4 w-4" /></Button>}
                            {group === "authorized" && <Button size="icon" variant="ghost" className={cn("h-8 w-8", inv.payment_status === "paid" ? "text-success" : "text-destructive")} disabled={payingId === inv.id} onClick={() => handleTogglePaid(inv)} aria-label={inv.payment_status === "paid" ? "Desfazer pagamento" : "Marcar como paga"}><CircleDollarSign className="h-4 w-4" /></Button>}
                            {group === "authorized" && paymentRef?.isFiscalInvoice && <Button size="icon" variant="ghost" className="h-8 w-8 text-destructive" onClick={() => setCancelTarget(inv)} aria-label="Cancelar nota"><Ban className="h-4 w-4" /></Button>}
                            {group === "pending" && <Button size="icon" variant="ghost" className="h-8 w-8 text-primary" disabled={resending} onClick={() => handleResend(inv)} aria-label="Reenviar nota"><Send className="h-4 w-4" /></Button>}
                          </span>
                        </div>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
          {onEmit && <button type="button" aria-label="Emitir nota fiscal" onClick={onEmit} className="client-mobile-plus fixed bottom-24 right-4 z-40 !h-14 !w-14"><Plus className="h-7 w-7" /></button>}
        </div>
      )}
      <div className={cn("space-y-6", mobileMode && "hidden lg:block")}>
      <div className="hidden md:grid grid-cols-2 md:grid-cols-4 gap-3 md:gap-4">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">Total</CardTitle>
            <Receipt className="h-4 w-4 text-primary" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{totals.count}</div>
            <p className="text-xs text-muted-foreground">notas no período</p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">Autorizadas</CardTitle>
            <CheckCircle2 className="h-4 w-4 text-green-600" />
          </CardHeader>
          <CardContent><div className="text-2xl font-bold text-green-600">{totals.authorized}</div></CardContent>
        </Card>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">Venda / Compra</CardTitle>
            <Receipt className="h-4 w-4 text-sky-600" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">
              <span className="text-sky-600">{totals.vendas}</span>
              <span className="text-muted-foreground mx-1">/</span>
              <span className="text-orange-600">{totals.compras}</span>
            </div>
            <p className="text-xs text-muted-foreground">notas de venda / compra</p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">Valor Total</CardTitle>
            <DollarSign className="h-4 w-4 text-primary" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-primary">{fmtCurrency(totals.amount)}</div>
            <p className="text-xs text-red-600">Em aberto: {fmtCurrency(totals.aberto)}</p>
          </CardContent>
        </Card>

      </div>

      <div>
        <div className="pb-3">

          <div className="flex items-center gap-2 mb-3">
            <FileText className="h-5 w-5" />
            <CardTitle className="text-base sm:text-lg flex-1">Central de Notas Fiscais</CardTitle>
          </div>
          {/* Compact toolbar: date range + search + sync */}
          <div className="flex flex-wrap items-end gap-2">
            <Popover>
              <PopoverTrigger asChild>
                <Button variant="outline" size="sm" className="h-9 gap-2 text-xs font-normal">
                  <CalendarIcon className="h-4 w-4" />
                  {format(parseISO(startDate), "dd/MM/yy")} — {format(parseISO(endDate), "dd/MM/yy")}
                </Button>
              </PopoverTrigger>
              <PopoverContent className="w-auto p-0" align="start">
                <div className="flex flex-col sm:flex-row">
                  <div className="p-2">
                    <div className="px-2 pt-1 pb-2 text-[11px] font-medium text-muted-foreground">Data inicial</div>
                    <Calendar
                      mode="single"
                      selected={parseISO(startDate)}
                      onSelect={(d) => d && setStartDate(format(d, "yyyy-MM-dd"))}
                      initialFocus
                    />
                  </div>
                  <div className="p-2 border-t sm:border-t-0 sm:border-l">
                    <div className="px-2 pt-1 pb-2 text-[11px] font-medium text-muted-foreground">Data final</div>
                    <Calendar
                      mode="single"
                      selected={parseISO(endDate)}
                      onSelect={(d) => d && setEndDate(format(d, "yyyy-MM-dd"))}
                    />
                  </div>
                </div>
              </PopoverContent>
            </Popover>
            <div className="flex-1 min-w-[160px]">
              <Label className="text-[10px] text-muted-foreground">Cliente</Label>
              <div className="relative">
                <Search className="absolute left-2 top-2.5 h-4 w-4 text-muted-foreground" />
                <Input className="pl-8 h-9 text-xs" value={customerFilter} onChange={(e) => setCustomerFilter(e.target.value)} placeholder="Buscar cliente" />
              </div>
            </div>
            <Button onClick={handleSync} disabled={syncing} size="sm" className="h-9">
              <RefreshCw className={`h-4 w-4 sm:mr-2 ${syncing ? "animate-spin" : ""}`} />
              <span className="hidden sm:inline">Sincronizar</span>
            </Button>
          </div>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-2 mt-2">
            <div>
              <Label className="text-[10px] text-muted-foreground">Status</Label>
              <Select value={statusFilter} onValueChange={setStatusFilter}>
                <SelectTrigger className="h-9 text-xs"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Todos</SelectItem>
                  <SelectItem value="authorized">Autorizadas</SelectItem>
                  <SelectItem value="processing">Processando</SelectItem>
                  <SelectItem value="rejected">Rejeitadas</SelectItem>
                  <SelectItem value="canceled">Canceladas</SelectItem>
                  <SelectItem value="created">Criadas</SelectItem>
                  <SelectItem value="draft">Rascunhos / Homologação</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label className="text-[10px] text-muted-foreground">Operação</Label>
              <Select value={directionFilter} onValueChange={setDirectionFilter}>
                <SelectTrigger className="h-9 text-xs"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Venda e compra</SelectItem>
                  <SelectItem value="venda">Somente venda</SelectItem>
                  <SelectItem value="compra">Somente compra</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label className="text-[10px] text-muted-foreground">Pagamento</Label>
              <Select value={paymentFilter} onValueChange={setPaymentFilter}>
                <SelectTrigger className="h-9 text-xs"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Todas</SelectItem>
                  <SelectItem value="paid">Pagas</SelectItem>
                  <SelectItem value="unpaid">Não pagas</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label className="text-[10px] text-muted-foreground">Chave de acesso</Label>
              <Input value={accessKeyFilter} onChange={(e) => setAccessKeyFilter(e.target.value)} placeholder="44 dígitos" className="h-9 text-xs" />
            </div>
          </div>

        </div>
        <div className="pt-4">

          {isLoading ? (
            <p className="text-center py-8 text-muted-foreground">Carregando...</p>
          ) : filtered.length === 0 ? (
            <div className="text-center py-12">
              <Receipt className="h-12 w-12 text-muted-foreground/30 mx-auto mb-3" />
              <p className="text-muted-foreground">Nenhuma nota encontrada. Clique em "Sincronizar Spedy".</p>
            </div>
          ) : (
            <>
              {/* Mobile: cards */}
              <div className="md:hidden space-y-3">
                {filtered.map((inv: any) => {
                  const st = String(inv.status || "").toLowerCase();
                  const canCancel = ["authorized", "approved"].includes(st);
                  const paymentRef = getInvoicePaymentReference(inv);
                  const canCancelFiscalInvoice = canCancel && !!paymentRef?.isFiscalInvoice;
                  return (
                    <div
                      key={inv.id}
                      onClick={() => setSelectedInvoice(inv)}
                      className="rounded-none border border-border bg-transparent p-3 cursor-pointer active:scale-[0.99] transition"
                    >
                      <div className="flex items-center justify-between gap-2 mb-2">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <StatusBadge status={st} />
                          <DirectionBadge direction={getInvoiceDirection(inv)} />
                          {inv.payment_status === "paid" ? (
                            <Badge className="bg-emerald-500/15 text-emerald-600 border border-emerald-500/30 rounded-none text-[10px]">Paga</Badge>
                          ) : (
                            <Badge className="bg-red-500/15 text-red-600 border border-red-500/30 rounded-none text-[10px]">Não paga</Badge>
                          )}
                        </div>
                        <TypeBadge type={normalizeInvoiceType(inv.invoice_type, inv.receiver_name)} />
                      </div>


                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="font-medium truncate">{inv.receiver_name || "-"}</div>
                          <div className="text-xs text-muted-foreground truncate">{inv.receiver_document || ""}</div>
                          <div className="text-xs text-muted-foreground mt-1 font-mono">
                            Nº {inv.invoice_number ?? "-"} / {inv.series ?? "-"}
                          </div>
                        </div>
                        <div className="text-right shrink-0">
                          <div className="font-semibold text-primary">{fmtCurrency(Number(inv.amount || 0))}</div>
                          <div className="text-[10px] text-muted-foreground mt-1">
                            {inv.authorized_at || inv.issued_on || inv.created_at
                              ? format(parseISO(inv.authorized_at || inv.issued_on || inv.created_at), "dd/MM/yy HH:mm", { locale: ptBR }) : "-"}
                          </div>
                        </div>
                      </div>
                      {inv.access_key && (
                        <div className="mt-2 font-mono text-[10px] text-muted-foreground truncate">
                          {inv.access_key}
                        </div>
                      )}
                      <div className="flex gap-1 justify-end mt-2 pt-2 border-t" onClick={(e) => e.stopPropagation()}>
                        {inv.pdf_url && (
                          <Button size="sm" variant="ghost" onClick={() => openDanfe(inv)} title="Visualizar DANFE">
                            <Printer className="h-4 w-4" />
                          </Button>
                        )}
                        {inv.xml_url && (
                          <Button size="sm" variant="ghost" asChild title="Baixar XML">
                            <a href={inv.xml_url} download target="_blank" rel="noreferrer">
                              <Download className="h-4 w-4" />
                            </a>
                          </Button>
                        )}
                        {(inv.pdf_url || inv.xml_url) && (
                          <Button size="sm" variant="ghost" onClick={() => setSendTarget(inv)} title="Enviar nota por e-mail ou WhatsApp">
                            <Send className="h-4 w-4" />
                          </Button>
                        )}
                        {canCancel && (
                          <>
                            <Button
                              size="sm"
                              variant="ghost"
                              className={inv.payment_status === "paid" ? "text-emerald-600 hover:bg-emerald-50" : "text-red-600 hover:bg-red-50"}
                              disabled={payingId === inv.id}
                              onClick={() => handleTogglePaid(inv)}
                              title={inv.payment_status === "paid" ? "Paga (clique para desfazer)" : "Não paga — clique para marcar como paga"}
                            >
                              <CircleDollarSign className="h-4 w-4" />
                            </Button>
                            {canCancelFiscalInvoice && (
                              <Button
                                size="sm"
                                variant="ghost"
                                className="text-red-600 hover:text-red-700 hover:bg-red-50"
                                onClick={() => setCancelTarget(inv)}
                                title="Cancelar Nota"
                              >
                                <Ban className="h-4 w-4" />
                              </Button>
                            )}
                          </>
                        )}
                        {!["authorized", "approved", "canceled", "cancelled"].includes(st) && (
                          <Button
                            size="sm"
                            variant="ghost"
                            className="text-primary hover:bg-primary/10"
                            disabled={resending}
                            onClick={() => handleResend(inv)}
                            title="Reenviar nota para a Spedy"
                          >
                            <Send className={`h-4 w-4 ${resending ? "animate-pulse" : ""}`} />
                          </Button>
                        )}

                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Desktop: table */}
              <div className="hidden md:block rounded-md border overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Status</TableHead>
                      <TableHead>Operação</TableHead>
                      <TableHead>Pagamento</TableHead>
                      <TableHead>Tipo</TableHead>

                      <TableHead>Nº / Série</TableHead>
                      <TableHead>Cliente</TableHead>
                      <TableHead className="text-right">Valor</TableHead>
                      <TableHead>Data</TableHead>
                      <TableHead>Chave</TableHead>
                      <TableHead className="text-center">Ações</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {filtered.map((inv: any) => {
                      const paymentRef = getInvoicePaymentReference(inv);
                      const canCancelFiscalInvoice = ["authorized", "approved"].includes(String(inv.status).toLowerCase()) && !!paymentRef?.isFiscalInvoice;

                      return (
                        <TableRow key={inv.id} className="cursor-pointer" onClick={() => setSelectedInvoice(inv)}>
                          <TableCell><StatusBadge status={effectiveInvoiceStatus(inv)} environment={(inv as any).environment} /></TableCell>
                          <TableCell><DirectionBadge direction={getInvoiceDirection(inv)} /></TableCell>
                          <TableCell>
                            {inv.payment_status === "paid" ? (
                              <Badge className="bg-emerald-500/15 text-emerald-600 border border-emerald-500/30">Paga</Badge>
                            ) : (
                              <Badge className="bg-red-500/15 text-red-600 border border-red-500/30">Não paga</Badge>
                            )}
                          </TableCell>
                          <TableCell><TypeBadge type={normalizeInvoiceType(inv.invoice_type, inv.receiver_name)} /></TableCell>

                          <TableCell className="font-mono text-xs">{inv.invoice_number ? `${inv.invoice_number} / ${inv.series ?? "-"}` : "-"}</TableCell>
                          <TableCell>
                            <div className="font-medium">{inv.receiver_name || "-"}</div>
                            <div className="text-xs text-muted-foreground">{inv.receiver_document || ""}</div>
                          </TableCell>
                          <TableCell className="text-right font-semibold text-primary">{fmtCurrency(Number(inv.amount || 0))}</TableCell>
                          <TableCell className="text-xs">
                            {inv.authorized_at || inv.issued_on || inv.created_at
                              ? format(parseISO(inv.authorized_at || inv.issued_on || inv.created_at), "dd/MM/yy HH:mm", { locale: ptBR }) : "-"}
                          </TableCell>
                          <TableCell className="font-mono text-[10px] max-w-[180px] truncate" title={inv.access_key || ""}>{inv.access_key || "-"}</TableCell>
                          <TableCell onClick={(e) => e.stopPropagation()}>
                            <div className="flex gap-1 justify-center">
                              {inv.pdf_url && (
                                <Button size="sm" variant="ghost" onClick={() => openDanfe(inv)} title="Visualizar DANFE">
                                  <Printer className="h-4 w-4" />
                                </Button>
                              )}
                              {inv.xml_url && (
                                <Button size="sm" variant="ghost" asChild title="Baixar XML">
                                  <a href={inv.xml_url} download target="_blank" rel="noreferrer">
                                    <Download className="h-4 w-4" />
                                  </a>
                                </Button>
                              )}
                              {(inv.pdf_url || inv.xml_url) && (
                                <Button size="sm" variant="ghost" onClick={() => setSendTarget(inv)} title="Enviar nota por e-mail ou WhatsApp">
                                  <Send className="h-4 w-4" />
                                </Button>
                              )}
                              {["authorized", "approved"].includes(String(inv.status).toLowerCase()) && (
                                <>
                                  <Button
                                    size="sm"
                                    variant="ghost"
                                    className={inv.payment_status === "paid" ? "text-emerald-600 hover:bg-emerald-50" : "text-red-600 hover:bg-red-50"}
                                    disabled={payingId === inv.id}
                                    onClick={() => handleTogglePaid(inv)}
                                    title={inv.payment_status === "paid" ? "Paga (clique para desfazer)" : "Não paga — clique para marcar como paga"}

                                  >
                                    <CircleDollarSign className="h-4 w-4" />
                                  </Button>
                                  {canCancelFiscalInvoice && (
                                    <Button
                                      size="sm"
                                      variant="ghost"
                                      className="text-red-600 hover:text-red-700 hover:bg-red-50"
                                      onClick={() => setCancelTarget(inv)}
                                      title="Cancelar Nota"
                                    >
                                      <Ban className="h-4 w-4" />
                                    </Button>
                                  )}
                                </>
                              )}
                              {!["authorized", "approved", "canceled", "cancelled"].includes(String(inv.status).toLowerCase()) && (
                                <Button
                                  size="sm"
                                  variant="ghost"
                                  className="text-primary hover:bg-primary/10"
                                  disabled={resending}
                                  onClick={() => handleResend(inv)}
                                  title="Reenviar nota para a Spedy"
                                >
                                  <Send className={`h-4 w-4 ${resending ? "animate-pulse" : ""}`} />
                                </Button>
                              )}

                            </div>
                          </TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              </div>
            </>
          )}
        </div>

      </div>
      </div>


      <InvoiceDetailDialog
        invoice={selectedInvoice}
        companyId={companyId}
        onClose={() => setSelectedInvoice(null)}
        onResend={handleResend}
        resending={resending}
        openMedia={openMedia}
        openDanfe={openDanfe}
        onSend={(inv) => setSendTarget(inv)}
      />

      <DanfeViewerDialog
        preview={danfePreview}
        onClose={() => setDanfePreview(null)}
      />

      <InvoiceSendDialog
        open={!!sendTarget}
        onOpenChange={(v) => !v && setSendTarget(null)}
        invoice={
          sendTarget
            ? {
                numero: sendTarget.invoice_number ?? null,
                pdfUrl: sendTarget.pdf_url ?? null,
                xmlUrl: sendTarget.xml_url ?? null,
                accessKey: sendTarget.access_key ?? null,
                customerName: sendTarget.receiver_name ?? null,
                email: sendTarget.receiver_email ?? null,
                phone: sendTarget.receiver_phone ?? sendTarget.receiver_whatsapp ?? null,
                companyId: sendTarget.company_id ?? companyId ?? null,
              }
            : null
        }
      />

      <CancelInvoiceDialog
        invoice={cancelTarget}
        onClose={() => setCancelTarget(null)}
        onCancelled={() => {
          qc.invalidateQueries({ queryKey: ["fiscal-invoices", companyId] });
          setCancelTarget(null);
          setSelectedInvoice(null);
        }}
      />
    </div>
  );
}

/* -------------------- Details Dialog + Timeline -------------------- */

function InvoiceDetailDialog({
  invoice, companyId, onClose, onResend, resending, openMedia, openDanfe, onSend,
}: {
  invoice: any | null; companyId: string; onClose: () => void;
  onResend: (inv: any) => void; resending: boolean; openMedia: (url: string) => void; openDanfe: (inv: any) => void;
  onSend?: (inv: any) => void;
}) {
  const open = !!invoice;
  const status = String(invoice?.status || "").toLowerCase();
  const isRejected = ["rejected", "failed", "error"].includes(status);
  const canResend = !["authorized", "approved", "canceled", "cancelled"].includes(status);

  const paymentRef = getInvoicePaymentReference(invoice);
  const isFiscalInvoice = !!paymentRef?.isFiscalInvoice;

  const { data: events = [] } = useQuery({
    queryKey: ["invoice-events", invoice?.id],
    queryFn: async () => {
      const { data } = await supabase
        .from("fiscal_invoice_events").select("*")
        .eq("fiscal_invoice_id", paymentRef!.sourceId)
        .order("created_at", { ascending: false });
      return data ?? [];
    },
    enabled: open && isFiscalInvoice,
  });

  const { data: logs = [] } = useQuery({
    queryKey: ["invoice-logs", invoice?.id, invoice?.integration_id],
    queryFn: async () => {
      // Find related sale for integration_id "PDV-{sale_number}"
      const saleNumber = (invoice?.integration_id || "").startsWith("PDV-")
        ? invoice.integration_id.slice(4) : null;
      let saleId: string | null = null;
      if (saleNumber) {
        const { data: s } = await supabase
          .from("sales").select("id").eq("company_id", companyId)
          .eq("sale_number", saleNumber).maybeSingle();
        saleId = s?.id ?? null;
      }
      let q = supabase.from("spedy_integration_logs").select("*")
        .eq("company_id", companyId).order("created_at", { ascending: false }).limit(50);
      if (saleId) q = q.eq("sale_id", saleId);
      const { data } = await q;
      return data ?? [];
    },
    enabled: open,
  });

  if (!invoice) return null;

  return (
    <Dialog open={open} onOpenChange={(v) => !v && onClose()}>
      <DialogContent className="max-w-4xl max-h-[90vh] overflow-hidden flex flex-col">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-3">
            NF-e {invoice.invoice_number ?? "s/nº"} / série {invoice.series ?? "-"}
            <StatusBadge status={status} environment={(invoice as any).environment} />
          </DialogTitle>
          <DialogDescription>{invoice.receiver_name} • {invoice.receiver_document}</DialogDescription>
        </DialogHeader>

        <ScrollArea className="flex-1 pr-3">
          <div className="space-y-4">
            {/* Rejection panel */}
            {isRejected && (
              <div className="rounded-md border border-red-500/30 bg-red-500/5 p-3 space-y-3">
                <div className="flex items-center gap-2 text-red-700 font-medium">
                  <AlertCircle className="h-4 w-4" /> Rejeição da Spedy
                </div>
                <div className="grid grid-cols-2 gap-3 text-sm">
                  <div><span className="text-muted-foreground">Código:</span> <span className="font-mono">{invoice.processing_code || "—"}</span></div>
                  <div><span className="text-muted-foreground">Data:</span> {format(parseISO(invoice.updated_at || invoice.created_at), "dd/MM/yyyy HH:mm", { locale: ptBR })}</div>
                </div>
                <div className="text-sm">
                  <span className="text-muted-foreground">Mensagem:</span>
                  <div className="mt-1 p-2 bg-background rounded">{translateSpedyErrorText(invoice.rejection_reason || invoice.processing_message || "") || "—"}</div>
                </div>
                <div className="flex flex-wrap gap-2">
                  {(invoice.integration_id || "").startsWith("PDV-") && (
                    <Button size="sm" variant="outline" onClick={() => {
                      const saleNumber = invoice.integration_id.slice(4);
                      window.dispatchEvent(new CustomEvent("financeiro:open-pdv-sale", { detail: { saleNumber } }));
                      onClose();
                    }}>
                      <ExternalLink className="h-4 w-4 mr-2" />
                      Corrigir no pedido
                    </Button>
                  )}
                  <Button size="sm" onClick={() => onResend(invoice)} disabled={resending}>
                    <Send className={`h-4 w-4 mr-2 ${resending ? "animate-pulse" : ""}`} />
                    Reenviar sem alterar
                  </Button>
                </div>
              </div>
            )}

            {!isRejected && canResend && (
              <div className="flex justify-end">
                <Button size="sm" onClick={() => onResend(invoice)} disabled={resending}>
                  <Send className={`h-4 w-4 mr-2 ${resending ? "animate-pulse" : ""}`} />
                  Reenviar para a Spedy
                </Button>
              </div>
            )}



            {/* Summary */}
            <div className="grid grid-cols-2 md:grid-cols-4 gap-3 text-sm">
              <div><div className="text-muted-foreground text-xs">Valor</div><div className="font-semibold">{fmtCurrency(Number(invoice.amount || 0))}</div></div>
              <div><div className="text-muted-foreground text-xs">CFOP</div><div>{invoice.cfop || "-"}</div></div>
              <div><div className="text-muted-foreground text-xs">Protocolo</div><div className="font-mono text-xs">{invoice.authorized_protocol || "-"}</div></div>
              <div><div className="text-muted-foreground text-xs">Integration ID</div><div className="font-mono text-xs">{invoice.integration_id || "-"}</div></div>
              <div className="col-span-2 md:col-span-4">
                <div className="text-muted-foreground text-xs">Chave de Acesso</div>
                <div className="font-mono text-[11px] break-all">{invoice.access_key || "-"}</div>
              </div>
            </div>

            <div className="flex gap-2">
              {invoice.pdf_url && (
                <Button size="sm" variant="outline" onClick={() => openDanfe(invoice)}>
                  <Printer className="h-4 w-4 mr-2" />Visualizar / Imprimir DANFE
                </Button>
              )}
              {invoice.xml_url && (
                <Button size="sm" variant="outline" asChild>
                  <a href={invoice.xml_url} download target="_blank" rel="noreferrer">
                    <Download className="h-4 w-4 mr-2" />XML
                  </a>
                </Button>
              )}
              {(invoice.pdf_url || invoice.xml_url) && onSend && (
                <Button size="sm" variant="outline" onClick={() => onSend(invoice)}>
                  <Send className="h-4 w-4 mr-2" />Enviar por e-mail / WhatsApp
                </Button>
              )}
            </div>

            {/* Timeline */}
            <div>
              <h4 className="font-semibold text-sm mb-2 flex items-center gap-2">
                <Clock className="h-4 w-4" /> Histórico Fiscal
              </h4>
              {events.length === 0 && logs.length === 0 ? (
                <p className="text-xs text-muted-foreground">Nenhum evento registrado ainda.</p>
              ) : (
                <ol className="border-l pl-4 space-y-3">
                  {events.map((ev: any) => (
                    <li key={`ev-${ev.id}`} className="relative">
                      <span className="absolute -left-[21px] top-1 h-2 w-2 rounded-full bg-primary" />
                      <div className="flex items-center gap-2 text-sm">
                        <StatusBadge status={ev.event_type} />
                        <span className="text-xs text-muted-foreground">
                          {format(parseISO(ev.created_at), "dd/MM/yyyy HH:mm:ss", { locale: ptBR })}
                        </span>
                      </div>
                      {ev.payload?.rejection_message && (
                        <div className="text-xs text-red-600 mt-1">{translateSpedyErrorText(String(ev.payload.rejection_message))}</div>
                      )}
                    </li>
                  ))}
                  {logs.map((lg: any) => (
                    <li key={`lg-${lg.id}`} className="relative">
                      <span className="absolute -left-[21px] top-1 h-2 w-2 rounded-full bg-muted-foreground" />
                      <div className="flex items-center gap-2 text-sm flex-wrap">
                        <Badge variant="outline">{lg.method} {lg.endpoint}</Badge>
                        <Badge variant={lg.status_code && lg.status_code < 400 ? "secondary" : "destructive"}>
                          {lg.status_code ?? "?"}
                        </Badge>
                        <span className="text-xs text-muted-foreground">
                          {format(parseISO(lg.created_at), "dd/MM/yyyy HH:mm:ss", { locale: ptBR })}
                        </span>
                      </div>
                      {lg.error && <div className="text-xs text-red-600 mt-1">{lg.error}</div>}
                      <details className="mt-1">
                        <summary className="text-xs cursor-pointer text-muted-foreground hover:text-foreground">
                          Ver JSON enviado / resposta
                        </summary>
                        <div className="grid md:grid-cols-2 gap-2 mt-2">
                          <div>
                            <div className="text-[10px] uppercase text-muted-foreground mb-1">Request</div>
                            <JsonBlock data={lg.request} />
                          </div>
                          <div>
                            <div className="text-[10px] uppercase text-muted-foreground mb-1">Response</div>
                            <JsonBlock data={lg.response} />
                          </div>
                        </div>
                      </details>
                    </li>
                  ))}
                </ol>
              )}
            </div>

            {/* Raw last error payload (for rejected) */}
            {isRejected && invoice.last_error_payload && (
              <details>
                <summary className="text-sm cursor-pointer font-medium">Payload de erro completo</summary>
                <JsonBlock data={invoice.last_error_payload} />
              </details>
            )}
          </div>
        </ScrollArea>
      </DialogContent>
    </Dialog>
  );
}

/* -------------------- Cancel Dialog -------------------- */

function CancelInvoiceDialog({
  invoice, onClose, onCancelled,
}: {
  invoice: any | null;
  onClose: () => void;
  onCancelled: () => void;
}) {
  const [justification, setJustification] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const open = !!invoice;

  const reset = () => { setJustification(""); setSubmitting(false); };

  const handleConfirm = async () => {
    const j = justification.trim();
    if (j.length < 15) {
      toast.error("A justificativa deve ter no mínimo 15 caracteres.");
      return;
    }
    if (j.length > 255) {
      toast.error("A justificativa deve ter no máximo 255 caracteres.");
      return;
    }
    setSubmitting(true);
    try {
      const { data, error } = await supabase.functions.invoke("spedy-cancel-invoice", {
        body: { invoice_id: invoice.id, justification: j },
      });
      if (error) {
        const ctx: any = (error as any)?.context;
        let detail: any = null;
        try { detail = ctx && typeof ctx.text === "function" ? JSON.parse(await ctx.text()) : null; } catch { /* ignore */ }
        throw new Error(detail?.error || detail?.details?.message || error.message);
      }
      if ((data as any)?.success === false) {
        throw new Error((data as any)?.error || "Falha ao cancelar");
      }
      toast.success("Nota fiscal cancelada com sucesso" + ((data as any)?.protocol ? ` (protocolo ${(data as any).protocol})` : ""));
      reset();
      onCancelled();
    } catch (e: any) {
      toast.error(e?.message || "Erro ao cancelar nota fiscal");
    } finally {
      setSubmitting(false);
    }
  };

  if (!invoice) return null;

  return (
    <Dialog open={open} onOpenChange={(v) => { if (!v) { reset(); onClose(); } }}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-red-700">
            <Ban className="h-5 w-5" /> Cancelar Nota Fiscal
          </DialogTitle>
          <DialogDescription>
            Ação irreversível. A nota será cancelada oficialmente na SEFAZ via Spedy.
          </DialogDescription>
        </DialogHeader>

        <div className="grid grid-cols-2 gap-3 text-sm border rounded-md p-3 bg-muted/30">
          <div><div className="text-xs text-muted-foreground">Número</div><div className="font-mono">{invoice.invoice_number ?? "-"}</div></div>
          <div><div className="text-xs text-muted-foreground">Série</div><div className="font-mono">{invoice.series ?? "-"}</div></div>
          <div className="col-span-2"><div className="text-xs text-muted-foreground">Cliente</div><div>{invoice.receiver_name || "-"}</div></div>
          <div><div className="text-xs text-muted-foreground">Data Emissão</div>
            <div>{invoice.authorized_at || invoice.issued_on
              ? format(parseISO(invoice.authorized_at || invoice.issued_on), "dd/MM/yyyy HH:mm", { locale: ptBR })
              : "-"}</div>
          </div>
          <div><div className="text-xs text-muted-foreground">Valor Total</div>
            <div className="font-semibold">{fmtCurrency(Number(invoice.amount || 0))}</div>
          </div>
        </div>

        <div>
          <Label htmlFor="cancel-just" className="text-sm">
            Justificativa do cancelamento <span className="text-red-600">*</span>
          </Label>
          <Textarea
            id="cancel-just"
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
          <Button variant="outline" onClick={() => { reset(); onClose(); }} disabled={submitting}>
            Voltar
          </Button>
          <Button variant="destructive" onClick={handleConfirm} disabled={submitting || justification.trim().length < 15}>
            {submitting ? "Cancelando..." : "Confirmar Cancelamento"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
