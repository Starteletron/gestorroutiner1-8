import { useState, useRef } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Loader2, Plus, FileText, ExternalLink, Trash2, Upload, Copy, Package, ArrowUpRight, ArrowDownLeft, Receipt, Inbox, CheckCircle2, Ban, RotateCcw, RefreshCw, AlertCircle, Pencil, Save } from "lucide-react";
import { toast } from "sonner";
import { format, parseISO } from "date-fns";
import { ptBR } from "date-fns/locale";
import { useAuth } from "@/contexts/AuthContext";
import { useMediaViewer } from "@/components/ui/MediaViewer";
import EmitServiceInvoiceDialog, { type ServiceInvoicePrefill } from "@/components/fiscal/EmitServiceInvoiceDialog";
import { useServiceInvoiceEmission } from "@/hooks/useServiceInvoices";
import { Textarea } from "@/components/ui/textarea";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";

interface UnsolicitedInvoicesTabProps {
  companyId: string;
  competenceId: string;
  competenceAnoMes: string;
}

interface InvoiceRow {
  id: string;
  descricao: string | null;
  numero_nota: string | null;
  valor_total: number | null;
  arquivo_url: string;
  arquivo_nome: string | null;
  data_emissao: string | null;
  created_at: string;
  tipo_fiscal: string | null;
  tipo_operacao: string | null;
}

const formatCurrency = (v: number | null | undefined) => {
  if (v == null) return "—";
  return new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(v);
};


interface NfseRequestRow {
  id: string;
  protocol: string | null;
  subject: string | null;
  message: string | null;
  status: string;
  created_at: string;
}

const pickLine = (message: string, label: string) => {
  const re = new RegExp(`^[•\\s]*${label}:\\s*(.+)$`, "im");
  const m = message.match(re);
  return m ? m[1].trim() : "";
};

const parseBrl = (value: string) => {
  const clean = value.replace(/[^\d,.-]/g, "").replace(/\./g, "").replace(",", ".");
  const n = Number(clean);
  return Number.isFinite(n) ? n : 0;
};

const buildPrefillFromRequest = (req: NfseRequestRow): ServiceInvoicePrefill => {
  const msg = req.message || "";
  const servicos = (msg.split("💼 SERVIÇOS:")[1] || "").split("📊")[0].trim();
  const amount = parseBrl(pickLine(msg, "Valor bruto"));
  return {
    description: servicos || req.subject || "Prestação de serviços",
    amount: amount || undefined,
    origin_type: "avulsa",
    additional_information: `Solicitação ${req.protocol ?? ""}`.trim(),
    receiver: {
      name: pickLine(msg, "Nome/Razão Social"),
      document: pickLine(msg, "CPF/CNPJ"),
      email: pickLine(msg, "E-mail"),
      phone: pickLine(msg, "Telefone"),
    } as any,
  };
};

export function UnsolicitedInvoicesTab({ 
  companyId, 
  competenceId, 
  competenceAnoMes,
  company 
}: UnsolicitedInvoicesTabProps & { company?: any }) {
  

  const { openMedia } = useMediaViewer();
  const qc = useQueryClient();
  const { user } = useAuth();
  const [dialogOpen, setDialogOpen] = useState(false);
  const [emitOpen, setEmitOpen] = useState(false);
  const [emitPrefill, setEmitPrefill] = useState<ServiceInvoicePrefill | undefined>(undefined);
  const [emitRequestId, setEmitRequestId] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [cancelInvoiceId, setCancelInvoiceId] = useState<string | null>(null);
  const [inspectData, setInspectData] = useState<any>(null);
  /** Filtro da listagem de NFS-e — padrão: apenas autorizadas. */
  const [statusFilter, setStatusFilter] = useState<"authorized" | "processing" | "rejected" | "canceled" | "all">("authorized");

  const [cancelReason, setCancelReason] = useState("");
  const { cancelInvoice, checkStatus, inspectInvoice, syncInvoices } = useServiceInvoiceEmission(companyId);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [descricao, setDescricao] = useState("");
  const [numeroNota, setNumeroNota] = useState("");
  const [valorTotal, setValorTotal] = useState("");
  const [dataEmissao, setDataEmissao] = useState(format(new Date(), "yyyy-MM-dd"));
  const [tipoFiscal, setTipoFiscal] = useState<"servico" | "comercio">("servico");
  const [tipoOperacao, setTipoOperacao] = useState<"entrada" | "saida">("saida");
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [editingInvoice, setEditingInvoice] = useState<InvoiceRow | null>(null);

  const { data: invoices = [], isLoading } = useQuery({
    queryKey: ["unsolicited-invoices", companyId, competenceAnoMes],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("company_unsolicited_invoices" as any)
        .select("id, descricao, numero_nota, valor_total, arquivo_url, arquivo_nome, data_emissao, created_at, tipo_fiscal, tipo_operacao")
        .eq("company_id", companyId)
        .eq("competencia", competenceAnoMes)
        .order("created_at", { ascending: false });
      if (error) throw error;
      return (data || []) as unknown as InvoiceRow[];
    },
  });

  const { data: nfseRequests = [] } = useQuery({
    queryKey: ["nfse-requests", companyId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("client_requests")
        .select("id, protocol, subject, message, status, created_at")
        .eq("company_id", companyId)
        .eq("category", "nota_fiscal_servico")
        .in("status", ["aberta", "em_andamento"])
        .order("created_at", { ascending: false });
      if (error) throw error;
      return (data || []) as unknown as NfseRequestRow[];
    },
  });

  const { data: authorized = [] } = useQuery({
    queryKey: ["authorized-service-invoices", companyId, competenceAnoMes],
    queryFn: async () => {
      const start = `${competenceAnoMes}-01`;
      const startDate = new Date(`${start}T00:00:00Z`);
      const end = new Date(Date.UTC(startDate.getUTCFullYear(), startDate.getUTCMonth() + 1, 1));
      const { data, error } = await supabase
        .from("fiscal_invoices")
        .select("id, invoice_number, series, amount, receiver_name, description, issued_on, authorized_at, pdf_url, xml_url")
        .eq("company_id", companyId)
        .eq("invoice_type", "serviceInvoice")
        .eq("status", "authorized")
        .is("canceled_at", null)
        .is("cancel_justification", null)
        .gte("issued_on", startDate.toISOString())
        .lt("issued_on", end.toISOString())
        .order("issued_on", { ascending: false });
      if (error) throw error;
      return data || [];
    },
  });

  const { data: pending = [] } = useQuery({
    queryKey: ["pending-service-invoices", companyId, competenceAnoMes],
    refetchInterval: (query) => ((query.state.data as any[] | undefined)?.length ? 30000 : false),
    queryFn: async () => {
      const start = `${competenceAnoMes}-01`;
      const startDate = new Date(`${start}T00:00:00Z`);
      const end = new Date(Date.UTC(startDate.getUTCFullYear(), startDate.getUTCMonth() + 1, 1));
      const { data, error } = await supabase
        .from("fiscal_invoices")
        .select("id, status, invoice_number, series, amount, receiver_name, description, issued_on, processing_status, processing_message, rejection_reason")
        .eq("company_id", companyId)
        .eq("invoice_type", "serviceInvoice")
        .not("status", "in", "(authorized,canceled,draft)")
        .is("canceled_at", null)
        .gte("issued_on", startDate.toISOString())
        .lt("issued_on", end.toISOString())
        .order("issued_on", { ascending: false });
      if (error) throw error;
      return data || [];
    },
  });

  const { data: canceled = [] } = useQuery({
    queryKey: ["canceled-service-invoices", companyId, competenceAnoMes],
    queryFn: async () => {
      const start = `${competenceAnoMes}-01`;
      const startDate = new Date(`${start}T00:00:00Z`);
      const end = new Date(Date.UTC(startDate.getUTCFullYear(), startDate.getUTCMonth() + 1, 1));
      const { data, error } = await supabase
        .from("fiscal_invoices")
        .select("id, status, invoice_number, series, amount, receiver_name, receiver_document, receiver_email, description, issued_on, canceled_at, cancel_justification, pdf_url, xml_url, processing_status, processing_message, service_catalog_id, federal_service_code, city_service_code, national_taxation_code, cnae_code, taxation_type, tax_location, iss_rate, deductions_amount, discount_unconditioned, rates, withheld, customer_id, origin_type, origin_id, items")
        .eq("company_id", companyId)
        .eq("invoice_type", "serviceInvoice")
        .or("status.eq.canceled,canceled_at.not.is.null,cancel_justification.not.is.null")
        .gte("issued_on", startDate.toISOString())
        .lt("issued_on", end.toISOString())
        .order("issued_on", { ascending: false });
      if (error) throw error;
      return data || [];
    },
  });


  const concludeRequest = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase
        .from("client_requests")
        .update({ status: "concluida" })
        .eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["nfse-requests", companyId] }),
  });

  const resetForm = () => {
    setDescricao("");
    setNumeroNota("");
    setValorTotal("");
    setDataEmissao(format(new Date(), "yyyy-MM-dd"));
    setTipoFiscal("servico");
    setTipoOperacao("saida");
    setSelectedFile(null);
    setEditingInvoice(null);
    if (fileInputRef.current) fileInputRef.current.value = "";
  };

  /** Abre o formulário já preenchido para editar uma nota anexada. */
  const openEdit = (inv: InvoiceRow) => {
    setEditingInvoice(inv);
    setDescricao(inv.descricao || "");
    setNumeroNota(inv.numero_nota || "");
    setValorTotal(inv.valor_total != null ? String(inv.valor_total).replace(".", ",") : "");
    setDataEmissao(inv.data_emissao ? inv.data_emissao.slice(0, 10) : format(new Date(), "yyyy-MM-dd"));
    setTipoFiscal((inv.tipo_fiscal as any) === "comercio" ? "comercio" : "servico");
    setTipoOperacao((inv.tipo_operacao as any) === "entrada" ? "entrada" : "saida");
    setSelectedFile(null);
    if (fileInputRef.current) fileInputRef.current.value = "";
    setDialogOpen(true);
  };

  const createMutation = useMutation({
    mutationFn: async () => {
      const isEditing = !!editingInvoice;
      if (!isEditing && !selectedFile) throw new Error("Anexe um arquivo");
      setUploading(true);

      let arquivoUrl = editingInvoice?.arquivo_url ?? "";
      let arquivoNome = editingInvoice?.arquivo_nome ?? null;

      if (selectedFile) {
        const ext = selectedFile.name.split(".").pop();
        const fileName = `${companyId}/unsolicited-invoices/${competenceAnoMes}/${Date.now()}.${ext}`;
        const { error: upErr } = await supabase.storage
          .from("company-documents")
          .upload(fileName, selectedFile);
        if (upErr) throw upErr;
        const { data: urlData } = await supabase.storage.from("company-documents").createSignedUrl(fileName, 60 * 60 * 24 * 365);
        arquivoUrl = urlData?.signedUrl ?? "";
        arquivoNome = selectedFile.name;
      }

      const valor = valorTotal ? parseFloat(valorTotal.replace(",", ".")) : null;

      const payload = {
        descricao: descricao || null,
        numero_nota: numeroNota || null,
        valor_total: valor,
        tipo_fiscal: tipoFiscal,
        tipo_operacao: tipoOperacao,
        arquivo_url: arquivoUrl,
        arquivo_nome: arquivoNome,
        data_emissao: dataEmissao || null,
      };

      if (isEditing) {
        const { error } = await supabase
          .from("company_unsolicited_invoices" as any)
          .update(payload)
          .eq("id", editingInvoice!.id);
        if (error) throw error;
        return;
      }

      const { error } = await supabase.from("company_unsolicited_invoices" as any).insert({
        company_id: companyId,
        competence_id: competenceId,
        competencia: competenceAnoMes,
        ...payload,
        created_by: user?.id,
      });
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success(editingInvoice ? "Nota fiscal atualizada" : "Nota fiscal anexada");
      qc.invalidateQueries({ queryKey: ["unsolicited-invoices", companyId, competenceAnoMes] });
      setDialogOpen(false);
      resetForm();
    },
    onError: (e: any) => toast.error(e.message || "Erro ao salvar nota"),
    onSettled: () => setUploading(false),
  });

  const deleteMutation = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase
        .from("company_unsolicited_invoices" as any)
        .delete()
        .eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Nota removida");
      qc.invalidateQueries({ queryKey: ["unsolicited-invoices", companyId, competenceAnoMes] });
    },
    onError: (e: any) => toast.error(e.message || "Erro ao remover"),
  });

  const total = invoices.reduce((s, n) => s + (Number(n.valor_total) || 0), 0);

  const openEmit = (prefill?: ServiceInvoicePrefill, requestId?: string) => {
    setEmitPrefill(prefill);
    setEmitRequestId(requestId ?? null);
    setEmitOpen(true);
  };

  return (
    <div className="space-y-4">
    <Card className="border-none bg-background/50 backdrop-blur-sm shadow-none">
      <CardHeader className="flex flex-row items-center justify-between pb-4 border-b border-border/40">
        <div className="space-y-1">
          <CardTitle className="text-lg font-semibold flex items-center gap-2 text-foreground">
            <Inbox className="h-5 w-5 text-primary" />
            Solicitações de NFS-e
            {nfseRequests.length > 0 && (
              <Badge variant="secondary">{nfseRequests.length}</Badge>
            )}
          </CardTitle>
          <CardDescription className="text-muted-foreground/80 font-medium">
            Solicitações enviadas pelo cliente — emita a nota diretamente aqui
          </CardDescription>
        </div>
        <Button size="sm" onClick={() => openEmit()} className="gap-2">
          <Receipt className="h-4 w-4" /> Emitir NFS-e
        </Button>
      </CardHeader>
      <CardContent className="pt-6 space-y-3">
        {nfseRequests.length === 0 ? (
          <p className="text-sm text-muted-foreground">Nenhuma solicitação pendente.</p>
        ) : (
          nfseRequests.map((req) => (
            <div
              key={req.id}
              className="flex flex-col gap-3 rounded-xl border border-border/60 bg-card p-4 sm:flex-row sm:items-center sm:justify-between"
            >
              <div className="min-w-0 space-y-1">
                <p className="truncate text-sm font-medium text-foreground">{req.subject || "Solicitação de NFS-e"}</p>
                <p className="text-xs text-muted-foreground">
                  {req.protocol ? `${req.protocol} · ` : ""}
                  {format(parseISO(req.created_at), "dd/MM/yyyy HH:mm", { locale: ptBR })}
                </p>
              </div>
              <div className="flex shrink-0 gap-2">
                <Button size="sm" onClick={() => openEmit(buildPrefillFromRequest(req), req.id)} className="gap-2">
                  <Receipt className="h-4 w-4" /> Emitir
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  className="gap-2"
                  onClick={() => concludeRequest.mutate(req.id)}
                >
                  <CheckCircle2 className="h-4 w-4" /> Concluir
                </Button>
              </div>
            </div>
          ))
        )}
      </CardContent>
    </Card>

    <Card className="border-none bg-background/50 backdrop-blur-sm shadow-none">
      <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-3 pb-4 border-b border-border/40">
        <div className="space-y-1">
          <CardTitle className="text-lg font-semibold flex items-center gap-2 text-foreground">
            <FileText className="h-5 w-5 text-primary" />
            Notas Fiscais
          </CardTitle>
          <CardDescription className="text-muted-foreground/80 font-medium">
            Notas emitidas durante o mês — visíveis ao cliente como "não solicitadas"
          </CardDescription>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button
            size="sm"
            variant="outline"
            className="gap-2"
            disabled={syncInvoices.isPending}
            onClick={() => syncInvoices.mutate(competenceAnoMes)}
          >
            {syncInvoices.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <RefreshCw className="h-4 w-4" />}
            Sincronizar com o Portal Nacional
          </Button>
          <Button size="sm" onClick={() => setDialogOpen(true)} className="gap-2 bg-primary hover:bg-primary/90 text-primary-foreground shadow-sm">
            <Plus className="h-4 w-4" /> Anexar Nota
          </Button>
        </div>
      </CardHeader>
      <CardContent className="pt-6">
        {(() => {
          const processing = (pending as any[]).filter((i) => i.status !== "rejected" && i.status !== "denied");
          const rejected = (pending as any[]).filter((i) => i.status === "rejected" || i.status === "denied");
          const opts: { key: typeof statusFilter; label: string; count: number; active: string }[] = [
            { key: "authorized", label: "Autorizadas", count: authorized.length, active: "bg-emerald-500/15 text-emerald-600 border-emerald-500/40" },
            { key: "processing", label: "Processando", count: processing.length, active: "bg-amber-500/15 text-amber-600 border-amber-500/40" },
            { key: "rejected", label: "Rejeitadas", count: rejected.length, active: "bg-red-500/15 text-red-600 border-red-500/40" },
            { key: "canceled", label: "Canceladas", count: canceled.length, active: "bg-red-500/15 text-red-600 border-red-500/40" },
            { key: "all", label: "Todas", count: authorized.length + pending.length + canceled.length, active: "bg-primary/15 text-primary border-primary/40" },
          ];
          return (
            <div className="mb-5 flex flex-wrap items-center gap-2">
              {opts.map((o) => (
                <button
                  key={o.key}
                  type="button"
                  onClick={() => setStatusFilter(o.key)}
                  className={`h-8 rounded-full border px-3 text-xs font-semibold transition-colors ${
                    statusFilter === o.key ? o.active : "border-border/50 text-muted-foreground hover:bg-muted/50"
                  }`}
                >
                  {o.label}
                  <span className="ml-1.5 opacity-70 tabular-nums">{o.count}</span>
                </button>
              ))}
            </div>
          );
        })()}
        {(() => {
          const visiblePending = (pending as any[]).filter((i) => {
            const rej = i.status === "rejected" || i.status === "denied";
            if (statusFilter === "all") return true;
            if (statusFilter === "rejected") return rej;
            if (statusFilter === "processing") return !rej;
            return false;
          });
          return visiblePending.length > 0 && (
          <div className="mb-6 space-y-3">
            <div className="flex items-center gap-2">
              <Loader2 className="h-4 w-4 text-amber-500 animate-spin" />
              <p className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                NFS-e em processamento nesta competência
              </p>
              <Badge variant="outline" className="h-5">{visiblePending.length}</Badge>
            </div>
            {visiblePending.map((inv: any) => {
              const rejeitada = inv.status === "rejected" || inv.status === "denied";
              return (
                <div
                  key={inv.id}
                  className={`flex items-center justify-between gap-4 p-4 rounded-xl border ${
                    rejeitada ? "border-red-500/25 bg-red-500/5" : "border-amber-500/25 bg-amber-500/5"
                  }`}
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2 mb-1 flex-wrap">
                      <p className="text-[15px] font-bold text-foreground truncate">{inv.description || "NFS-e"}</p>
                      <Badge
                        variant="outline"
                        className={`text-[9px] h-4 px-1.5 font-bold uppercase ${
                          rejeitada ? "text-red-500 border-red-500/30" : "text-amber-500 border-amber-500/30"
                        }`}
                      >
                        {rejeitada ? "Rejeitada" : "Processando no município"}
                      </Badge>
                    </div>
                    <div className="flex items-center gap-3 flex-wrap text-xs text-muted-foreground">
                      {inv.invoice_number && (
                        <span className="font-semibold">Nº {inv.invoice_number}{inv.series ? `/${inv.series}` : ""}</span>
                      )}
                      {inv.receiver_name && <span className="truncate">{inv.receiver_name}</span>}
                      {inv.issued_on && <span>{format(parseISO(inv.issued_on), "dd/MM/yyyy HH:mm", { locale: ptBR })}</span>}
                    </div>
                    {(inv.rejection_reason || inv.processing_message) && (
                      <p className="mt-1 text-xs text-muted-foreground">{inv.rejection_reason || inv.processing_message}</p>
                    )}
                  </div>
                  <div className="flex items-center gap-4 shrink-0">
                    <span className="text-base font-black text-foreground tabular-nums">
                      {formatCurrency(Number(inv.amount))}
                    </span>
                    <Button
                      size="sm"
                      variant="outline"
                      className="h-9 gap-2"
                      disabled={checkStatus.isPending}
                      onClick={() => checkStatus.mutate(inv.id)}
                    >
                      {checkStatus.isPending ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <RefreshCw className="h-3.5 w-3.5" />}
                      Atualizar status
                    </Button>
                  </div>
                </div>
              );
            })}
          </div>
          );
        })()}
        {(statusFilter === "all" || statusFilter === "authorized") && authorized.length > 0 && (
          <div className="mb-6 space-y-3">
            <div className="flex items-center gap-2">
              <CheckCircle2 className="h-4 w-4 text-emerald-500" />
              <p className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                NFS-e autorizadas nesta competência
              </p>
              <Badge variant="outline" className="h-5">{authorized.length}</Badge>
            </div>
            {authorized.map((inv: any) => (
              <div
                key={inv.id}
                className="flex items-center justify-between gap-4 p-4 rounded-xl border border-emerald-500/25 bg-emerald-500/5"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2 mb-1 flex-wrap">
                    <p className="text-[15px] font-bold text-foreground truncate">
                      {inv.description || "NFS-e"}
                    </p>
                    <Badge variant="outline" className="text-[9px] h-4 px-1.5 font-bold uppercase text-emerald-500 border-emerald-500/30">
                      Autorizada
                    </Badge>
                  </div>
                  <div className="flex items-center gap-3 flex-wrap text-xs text-muted-foreground">
                    {inv.invoice_number && <span className="font-semibold">Nº {inv.invoice_number}{inv.series ? `/${inv.series}` : ""}</span>}
                    {inv.receiver_name && <span className="truncate">{inv.receiver_name}</span>}
                    {inv.issued_on && <span>{format(parseISO(inv.issued_on), "dd/MM/yyyy", { locale: ptBR })}</span>}
                  </div>
                </div>
                <div className="flex items-center gap-4 shrink-0">
                  <span className="text-base font-black text-foreground tabular-nums">
                    {formatCurrency(Number(inv.amount))}
                  </span>
                  {inv.pdf_url && (
                    <Button size="sm" variant="outline" className="h-9 gap-2" onClick={() => window.open(inv.pdf_url, "_blank")}>
                      <ExternalLink className="h-3.5 w-3.5" /> PDF
                    </Button>
                  )}
                  {inv.xml_url && (
                    <Button size="sm" variant="ghost" className="h-9 gap-2" onClick={() => window.open(inv.xml_url, "_blank")}>
                      XML
                    </Button>
                  )}
                  <Button
                    size="sm"
                    variant="ghost"
                    className="h-9 gap-2"
                    disabled={inspectInvoice.isPending}
                    onClick={async () => {
                      const data = await inspectInvoice.mutateAsync(inv.id);
                      setInspectData(data);
                    }}
                  >
                    {inspectInvoice.isPending ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
                    Conferir tributos
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    className="h-9 gap-2 text-destructive hover:bg-destructive/10"
                    onClick={() => { setCancelInvoiceId(inv.id); setCancelReason(""); }}
                  >
                    <Ban className="h-3.5 w-3.5" /> Cancelar
                  </Button>

                </div>
              </div>
            ))}
          </div>
        )}
        {(statusFilter === "all" || statusFilter === "canceled") && canceled.length > 0 && (
          <div className="mb-6 space-y-3">
            <div className="flex items-center gap-2">
              <Ban className="h-4 w-4 text-red-500" />
              <p className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                NFS-e canceladas nesta competência
              </p>
              <Badge variant="outline" className="h-5">{canceled.length}</Badge>
            </div>
            {canceled.map((inv: any) => (
              <div
                key={inv.id}
                className="flex items-center justify-between gap-4 p-4 rounded-xl border border-red-500/25 bg-red-500/5"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2 mb-1 flex-wrap">
                    <p className="text-[15px] font-bold text-foreground truncate">
                      {inv.description || "NFS-e"}
                    </p>
                    <Badge variant="outline" className="text-[9px] h-4 px-1.5 font-bold uppercase text-red-500 border-red-500/30">
                      {inv.status === "canceled" ? "Cancelada" : "Cancelamento em andamento"}
                    </Badge>
                  </div>
                  <div className="flex items-center gap-3 flex-wrap text-xs text-muted-foreground">
                    {inv.invoice_number && <span className="font-semibold">Nº {inv.invoice_number}{inv.series ? `/${inv.series}` : ""}</span>}
                    {inv.receiver_name && <span className="truncate">{inv.receiver_name}</span>}
                    {inv.issued_on && <span>{format(parseISO(inv.issued_on), "dd/MM/yyyy", { locale: ptBR })}</span>}
                    {inv.canceled_at && (
                      <span className="text-red-500/80 font-medium">
                        Cancelada em {format(parseISO(inv.canceled_at), "dd/MM/yyyy HH:mm", { locale: ptBR })}
                      </span>
                    )}
                  </div>
                  {inv.cancel_justification && (
                    <p className="mt-2 text-xs text-muted-foreground bg-background/60 rounded px-2 py-1.5 border border-border/30">
                      <span className="font-semibold">Motivo:</span> {inv.cancel_justification}
                    </p>
                  )}
                  {inv.processing_status && inv.processing_status !== "canceled" && (
                    <p className="mt-1.5 text-xs text-amber-500">
                      Processamento: {inv.processing_status}
                      {inv.processing_message ? ` — ${inv.processing_message}` : ""}
                    </p>
                  )}
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <span className="text-base font-black text-foreground tabular-nums">
                    {formatCurrency(Number(inv.amount))}
                  </span>
                  {inv.pdf_url && (
                    <Button size="sm" variant="outline" className="h-9 gap-2" onClick={() => window.open(inv.pdf_url, "_blank")}>
                      <ExternalLink className="h-3.5 w-3.5" /> PDF
                    </Button>
                  )}
                  {inv.xml_url && (
                    <Button size="sm" variant="ghost" className="h-9 gap-2" onClick={() => window.open(inv.xml_url, "_blank")}>
                      XML
                    </Button>
                  )}
                  <Button
                    size="sm"
                    variant="outline"
                    className="h-9 gap-2"
                    onClick={() => checkStatus.mutate(inv.id)}
                    disabled={checkStatus.isPending}
                  >
                    {checkStatus.isPending ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <RefreshCw className="h-3.5 w-3.5" />}
                    Atualizar
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    className="h-9 gap-2"
                    onClick={() => {
                      setEmitPrefill({
                        description: inv.description || undefined,
                        amount: inv.amount != null ? Number(inv.amount) : undefined,
                        additional_information: undefined,
                        customer_id: inv.customer_id ?? null,
                        origin_type: inv.origin_type ?? "avulsa",
                        origin_id: inv.origin_id ?? null,
                        items: inv.items ?? undefined,
                        receiver: {
                          name: inv.receiver_name || "",
                          document: inv.receiver_document || "",
                          email: inv.receiver_email || undefined,
                        },
                        service_catalog_id: inv.service_catalog_id ?? null,
                        federal_service_code: inv.federal_service_code || null,
                        city_service_code: inv.city_service_code || null,
                        national_taxation_code: inv.national_taxation_code || null,
                        cnae_code: inv.cnae_code || null,
                        taxation_type: inv.taxation_type || undefined,
                        tax_location: inv.tax_location || undefined,
                        iss_rate: inv.iss_rate != null ? Number(inv.iss_rate) : undefined,
                        deductions_amount: inv.deductions_amount != null ? Number(inv.deductions_amount) : undefined,
                        discount_unconditioned: inv.discount_unconditioned != null ? Number(inv.discount_unconditioned) : undefined,
                        rates: inv.rates ?? undefined,
                        withheld: inv.withheld ?? undefined,
                      });
                      setEmitRequestId(null);
                      setEmitOpen(true);
                    }}
                  >
                    <RotateCcw className="h-3.5 w-3.5" /> Reemitir
                  </Button>
                </div>
              </div>
            ))}
          </div>
        )}
        {isLoading ? (
          <div className="flex items-center justify-center py-12">
            <Loader2 className="h-6 w-6 animate-spin text-primary/60" />
          </div>
        ) : invoices.length === 0 ? (
          <div className="text-center py-12 border-2 border-dashed border-border/40 rounded-2xl">
            <div className="bg-muted/30 w-12 h-12 rounded-full flex items-center justify-center mx-auto mb-3">
              <FileText className="h-6 w-6 text-muted-foreground/40" />
            </div>
            <p className="text-sm text-muted-foreground font-medium">Nenhuma nota fiscal anexada nesta competência.</p>
          </div>
        ) : (
          <div className="space-y-3">
            {invoices.map((inv) => (
              <div
                key={inv.id}
                className="group flex items-center justify-between gap-4 p-4 rounded-xl border border-border/40 bg-card hover:bg-accent/5 hover:border-primary/30 hover:shadow-sm transition-all duration-200"
              >
                <div className="flex items-center gap-4 min-w-0 flex-1">
                  <div className="p-3 rounded-lg bg-primary/10 border border-primary/20 shrink-0 group-hover:bg-primary/20 transition-colors">
                    <FileText className="h-5 w-5 text-primary" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2 mb-1">
                      <p className="text-[15px] font-bold text-foreground leading-tight truncate tracking-tight">
                        {inv.descricao || inv.arquivo_nome || "Nota fiscal"}
                      </p>
                      {inv.tipo_fiscal && (
                        <Badge variant="outline" className={`text-[9px] h-4 px-1.5 font-bold uppercase ${inv.tipo_fiscal === 'servico' ? 'text-blue-500 border-blue-500/30' : 'text-orange-500 border-orange-500/30'}`}>
                          {inv.tipo_fiscal}
                        </Badge>
                      )}
                    </div>
                    <div className="flex items-center gap-3 flex-wrap">
                      {inv.numero_nota && (
                        <Badge variant="secondary" className="text-[10px] h-5 px-2 font-bold uppercase tracking-wider bg-primary/5 text-primary border-primary/10 hover:bg-primary/10">
                          Nº {inv.numero_nota}
                        </Badge>
                      )}
                      {inv.tipo_operacao && (
                        <div className={`flex items-center gap-1 text-[10px] font-bold uppercase px-1.5 py-0.5 rounded border ${inv.tipo_operacao === 'saida' ? 'bg-emerald-500/5 text-emerald-500 border-emerald-500/20' : 'bg-amber-500/5 text-amber-500 border-amber-500/20'}`}>
                          {inv.tipo_operacao === 'saida' ? <ArrowUpRight className="h-3 w-3" /> : <ArrowDownLeft className="h-3 w-3" />}
                          {inv.tipo_operacao}
                        </div>
                      )}
                      {inv.data_emissao && (
                        <div className="flex items-center gap-1.5 text-xs text-muted-foreground/90 font-semibold uppercase tracking-tight bg-muted/30 px-2 py-0.5 rounded border border-border/20">
                          {format(parseISO(inv.data_emissao), "dd/MM/yyyy", { locale: ptBR })}
                        </div>
                      )}
                    </div>
                  </div>
                </div>
                
                <div className="flex items-center gap-6 shrink-0">
                  <div className="text-right hidden sm:block">
                    <p className="text-[10px] uppercase tracking-widest text-muted-foreground/70 font-bold mb-0.5">Valor Total</p>
                    <span className="text-base font-black text-foreground tabular-nums">
                      {formatCurrency(inv.valor_total)}
                    </span>
                  </div>
                  
                  <div className="flex items-center gap-2">
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => openMedia(inv.arquivo_url)}
                      className="h-9 px-3 gap-2 border-border/60 hover:border-primary/50 hover:bg-primary/5 font-semibold text-xs"
                    >
                      <ExternalLink className="h-3.5 w-3.5" /> Ver
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => openEdit(inv)}
                      className="h-9 px-3 gap-2 border-border/60 hover:border-primary/50 hover:bg-primary/5 font-semibold text-xs"
                      title="Editar nota"
                    >
                      <Pencil className="h-3.5 w-3.5" /> Editar
                    </Button>
                    <Button
                      size="icon"
                      variant="ghost"
                      className="h-9 w-9 text-muted-foreground/60 hover:text-destructive hover:bg-destructive/10 transition-colors"
                      onClick={() => {
                        if (confirm("Remover esta nota?")) deleteMutation.mutate(inv.id);
                      }}
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </div>
                </div>
              </div>
            ))}

            <div className="flex items-center justify-between pt-6 mt-4 border-t border-border/60">
              <div className="flex items-center gap-2 text-muted-foreground font-bold uppercase tracking-wider text-[11px]">
                <Badge variant="outline" className="h-5 min-w-[24px] flex justify-center border-border/60 text-foreground">{invoices.length}</Badge>
                Documentos anexados
              </div>
              <div className="text-right">
                <p className="text-[10px] uppercase tracking-widest text-muted-foreground/70 font-bold mb-0.5">Soma Total do Mês</p>
                <span className="text-2xl font-black text-primary tabular-nums tracking-tighter">
                  {formatCurrency(total)}
                </span>
              </div>
            </div>
          </div>
        )}
      </CardContent>

      <Dialog open={dialogOpen} onOpenChange={(o) => { setDialogOpen(o); if (!o) resetForm(); }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{editingInvoice ? "Editar Nota Fiscal" : "Anexar Nota Fiscal"}</DialogTitle>
          </DialogHeader>
          <div className="flex flex-wrap gap-2 mb-4 p-3 bg-muted/30 rounded-lg border border-border/40">
            <Button
              size="sm"
              variant="outline"
              className="h-7 text-[10px] gap-1 px-2"
              disabled={!company?.diretorio_notas_fiscais}
              onClick={() => {
                const path = company?.diretorio_raiz ? `${company.diretorio_raiz}\\${company.diretorio_notas_fiscais}` : company.diretorio_notas_fiscais;
                navigator.clipboard.writeText(path);
                toast.success("Caminho copiado!", { description: "Notas Fiscais" });
              }}
            >
              <Copy className="h-3 w-3" /> Notas
            </Button>
            <Button
              size="sm"
              variant="outline"
              className="h-7 text-[10px] gap-1 px-2"
              disabled={!company?.diretorio_servicos_prestados}
              onClick={() => {
                const path = company?.diretorio_raiz ? `${company.diretorio_raiz}\\${company.diretorio_servicos_prestados}` : company.diretorio_servicos_prestados;
                navigator.clipboard.writeText(path);
                toast.success("Caminho copiado!", { description: "Serviços Prestados" });
              }}
            >
              <Copy className="h-3 w-3" /> Prestados
            </Button>
            <Button
              size="sm"
              variant="outline"
              className="h-7 text-[10px] gap-1 px-2"
              disabled={!company?.diretorio_entradas}
              onClick={() => {
                const path = company?.diretorio_raiz ? `${company.diretorio_raiz}\\${company.diretorio_entradas}` : company.diretorio_entradas;
                navigator.clipboard.writeText(path);
                toast.success("Caminho copiado!", { description: "Entradas" });
              }}
            >
              <Copy className="h-3 w-3" /> Entradas
            </Button>
            <Button
              size="sm"
              variant="outline"
              className="h-7 text-[10px] gap-1 px-2"
              disabled={!company?.diretorio_saidas}
              onClick={() => {
                const path = company?.diretorio_raiz ? `${company.diretorio_raiz}\\${company.diretorio_saidas}` : company.diretorio_saidas;
                navigator.clipboard.writeText(path);
                toast.success("Caminho copiado!", { description: "Saídas" });
              }}
            >
              <Copy className="h-3 w-3" /> Saídas
            </Button>
          </div>
          <div className="space-y-3">
            <div>
              <Label>Descrição</Label>
              <Input value={descricao} onChange={(e) => setDescricao(e.target.value)} placeholder="Ex: NFS-e Serviço prestado" />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label>Número da Nota</Label>
                <Input value={numeroNota} onChange={(e) => setNumeroNota(e.target.value)} />
              </div>
              <div>
                <Label>Valor Total (R$)</Label>
                <Input value={valorTotal} onChange={(e) => setValorTotal(e.target.value)} placeholder="0,00" />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label>Tipo Fiscal</Label>
                <Select value={tipoFiscal} onValueChange={(v: any) => setTipoFiscal(v)}>
                  <SelectTrigger>
                    <SelectValue placeholder="Selecione" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="servico">Serviço</SelectItem>
                    <SelectItem value="comercio">Comércio</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div>
                <Label>Operação</Label>
                <Select value={tipoOperacao} onValueChange={(v: any) => setTipoOperacao(v)}>
                  <SelectTrigger>
                    <SelectValue placeholder="Selecione" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="saida">Saída</SelectItem>
                    <SelectItem value="entrada">Entrada</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div>
              <Label>Data de Emissão</Label>
              <Input type="date" value={dataEmissao} onChange={(e) => setDataEmissao(e.target.value)} />
            </div>
            <div>
              <Label>Arquivo (PDF ou XML)</Label>
              <Input
                ref={fileInputRef}
                type="file"
                accept=".pdf,.xml,.zip,image/*"
                onChange={(e) => setSelectedFile(e.target.files?.[0] || null)}
              />
              {selectedFile ? (
                <p className="text-xs text-muted-foreground mt-1">{selectedFile.name}</p>
              ) : editingInvoice ? (
                <p className="text-xs text-muted-foreground mt-1">
                  Arquivo atual: {editingInvoice.arquivo_nome || "anexado"} — escolha outro apenas se quiser substituir.
                </p>
              ) : null}
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDialogOpen(false)} disabled={uploading}>
              Cancelar
            </Button>
            <Button
              onClick={() => createMutation.mutate()}
              disabled={uploading || (!editingInvoice && !selectedFile)}
              className="gap-2"
            >
              {uploading ? <Loader2 className="h-4 w-4 animate-spin" /> : editingInvoice ? <Save className="h-4 w-4" /> : <Upload className="h-4 w-4" />}
              {editingInvoice ? "Salvar" : "Anexar"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Card>

    <Dialog open={!!inspectData} onOpenChange={(o) => { if (!o) setInspectData(null); }}>
      <DialogContent className="max-w-3xl max-h-[85vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Conferência fiscal da NFS-e</DialogTitle>
        </DialogHeader>
        {inspectData && (
          <div className="space-y-4 text-xs">
            {inspectData?.diagnostics?.ibs_cbs_sent && (
              <Alert className={inspectData?.diagnostics?.ibs_cbs_in_xml
                ? "border-emerald-500/40 bg-emerald-500/10"
                : "border-amber-500/50 bg-amber-500/10"}>
                <AlertCircle className="h-4 w-4" />
                <AlertTitle>
                  {inspectData?.diagnostics?.ibs_cbs_in_xml
                    ? "IBS/CBS confirmado no XML"
                    : "Spedy/provedor não gerou IBS/CBS no XML"}
                </AlertTitle>
                <AlertDescription>
                  {inspectData?.diagnostics?.ibs_cbs_in_xml
                    ? "O grupo calculado e enviado pelo sistema está presente no documento fiscal autorizado."
                    : "O sistema enviou os valores e a Spedy os devolveu na consulta, mas o XML autorizado omitiu o grupo detalhado. Isso não indica erro no cenário fiscal."}
                  {inspectData?.city_capability && (
                    <span className="mt-1 block">
                      {inspectData.city_capability.name}/{inspectData.city_capability.state} · {inspectData.city_capability.provider?.name || "Provedor não informado"}
                      {inspectData.city_capability.provider?.options?.supportsTaxReform === false
                        ? " · IBS/CBS ainda não suportado pela Spedy"
                        : ""}
                    </span>
                  )}
                </AlertDescription>
              </Alert>
            )}
            <div>
              <p className="text-sm font-semibold mb-1">Totais gravados na Spedy</p>
              <pre className="rounded-md border bg-muted/40 p-3 overflow-x-auto">
                {JSON.stringify(inspectData?.spedy_invoice?.totals ?? inspectData?.spedy_invoice?.total ?? {}, null, 2)}
              </pre>
            </div>
            <div>
              <p className="text-sm font-semibold mb-1">Bloco IBS/CBS e tributos aproximados</p>
              <pre className="rounded-md border bg-muted/40 p-3 overflow-x-auto">
                {JSON.stringify({
                  ibsCbs: inspectData?.spedy_invoice?.ibsCbs ?? null,
                  approximateTaxes: inspectData?.spedy_invoice?.approximateTaxes ?? null,
                }, null, 2)}
              </pre>
            </div>
            {inspectData?.sent_payload && (
              <div>
                <p className="text-sm font-semibold mb-1">O que o sistema enviou</p>
                <pre className="rounded-md border bg-muted/40 p-3 overflow-x-auto max-h-64">
                  {JSON.stringify(inspectData.sent_payload, null, 2)}
                </pre>
              </div>
            )}
            {inspectData?.xml && (
              <div>
                <p className="text-sm font-semibold mb-1">XML da nota</p>
                <pre className="rounded-md border bg-muted/40 p-3 overflow-x-auto max-h-64 whitespace-pre-wrap">
                  {String(inspectData.xml).slice(0, 8000)}
                </pre>
              </div>
            )}
          </div>
        )}
      </DialogContent>
    </Dialog>



    <Dialog open={!!cancelInvoiceId} onOpenChange={(o) => { if (!o) setCancelInvoiceId(null); }}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Cancelar NFS-e</DialogTitle>
        </DialogHeader>
        <div className="space-y-2">
          <Label>Justificativa do cancelamento</Label>
          <Textarea
            rows={4}
            value={cancelReason}
            onChange={(e) => setCancelReason(e.target.value)}
            placeholder="Descreva o motivo do cancelamento (mínimo 15 caracteres)"
          />
          <p className="text-xs text-muted-foreground">
            O cancelamento é enviado à prefeitura e processado de forma assíncrona. Prazos variam por município.
          </p>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => setCancelInvoiceId(null)} disabled={cancelInvoice.isPending}>
            Voltar
          </Button>
          <Button
            variant="destructive"
            className="gap-2"
            disabled={cancelReason.trim().length < 15 || cancelInvoice.isPending}
            onClick={() => {
              if (!cancelInvoiceId) return;
              cancelInvoice.mutate(
                { invoiceId: cancelInvoiceId, reason: cancelReason.trim() },
                {
                  onSuccess: () => {
                    setCancelInvoiceId(null);
                    setCancelReason("");
                    qc.invalidateQueries({ queryKey: ["authorized-service-invoices", companyId, competenceAnoMes] });
                    qc.invalidateQueries({ queryKey: ["canceled-service-invoices", companyId, competenceAnoMes] });
                  },
                },
              );
            }}
          >
            {cancelInvoice.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Ban className="h-4 w-4" />}
            Confirmar cancelamento
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>

    <EmitServiceInvoiceDialog
      companyId={companyId}
      open={emitOpen}
      onOpenChange={setEmitOpen}
      prefill={emitPrefill}
      onEmitted={() => {
        if (emitRequestId) concludeRequest.mutate(emitRequestId);
        qc.invalidateQueries({ queryKey: ["unsolicited-invoices", companyId, competenceAnoMes] });
        qc.invalidateQueries({ queryKey: ["authorized-service-invoices", companyId, competenceAnoMes] });
        qc.invalidateQueries({ queryKey: ["canceled-service-invoices", companyId, competenceAnoMes] });
      }}
    />
    </div>
  );
}
