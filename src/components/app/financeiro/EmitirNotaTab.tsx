import { usePersistentFilter } from "@/hooks/usePersistentFilter";
import { useState, useEffect } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { uniqueChannelTopic } from "@/lib/realtime-channel";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from "@/components/ui/table";
import {
  Receipt, Plus, RefreshCw, Download, XCircle, Loader2, Search,
  AlertCircle, FileText, Trash2, Copy, Eye, Briefcase,
} from "lucide-react";
import { format, parseISO } from "date-fns";
import { ptBR } from "date-fns/locale";
import { resolveSpedyInvokeError, resolveSpedyDataError } from "@/lib/spedy-error";
import { toast } from "sonner";
import { withFiscalDefaults } from "@/lib/fiscal-defaults";
import { cn } from "@/lib/utils";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useMediaViewer } from "@/components/ui/MediaViewer";
import EmitServiceInvoiceDialog from "@/components/fiscal/EmitServiceInvoiceDialog";
import ServiceCatalogManager from "@/components/fiscal/ServiceCatalogManager";
import ServiceInvoiceSettingsCard from "@/components/fiscal/ServiceInvoiceSettingsCard";

interface EmitirNotaTabProps {
  companyId: string;
  competencia: string;
}

type InvoiceModel = "serviceInvoice" | "productInvoice" | "consumerInvoice";

interface ItemRow {
  code: string;
  description: string;
  ncm: string;
  cfop: string;
  unit: string;
  quantity: string;
  unitAmount: string;
}

const emptyItem = (): ItemRow => ({
  code: "", description: "", ncm: "", cfop: "5102", unit: "UN", quantity: "1", unitAmount: "",
});

const emptyForm = () => ({
  // NFS-e
  description: "", amount: "",
  // common receiver
  receiver_name: "", receiver_document: "", receiver_email: "",
  receiver_state_registration: "", receiver_phone: "",
  street: "", number: "", complement: "", district: "", postalCode: "",
  city_name: "", city_code: "", state: "",
  // NF-e / NFC-e extras
  operationNature: "Venda de Mercadoria",
  paymentMethod: "pix",
  freightAmount: "0",
  insuranceAmount: "0",
  othersAmount: "0",
  discountAmount: "0",
  additionalInformation: "",
  anonymous: false, // NFC-e
  // Logistics
  freightModality: "9",
  carrier_name: "", carrier_document: "", carrier_state_registration: "",
  vehicle_plate: "", vehicle_state: "",
  volume_quantity: "", volume_type: "", net_weight: "", gross_weight: "",
});

export default function EmitirNotaTab({ companyId }: EmitirNotaTabProps) {
  const { openMedia } = useMediaViewer();
  const queryClient = useQueryClient();
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [serviceInvoiceOpen, setServiceInvoiceOpen] = useState(false);
  const [draftPrefill, setDraftPrefill] = useState<any | null>(null);
  const [serviceCatalogOpen, setServiceCatalogOpen] = useState(false);
  const [searchTerm, setSearchTerm] = usePersistentFilter("EmitirNotaTab:searchTerm", "");
  const [filterModel, setFilterModel] = useState<string>("all");
  const [isCanceling, setIsCanceling] = useState<string | null>(null);
  const [viewingInvoice, setViewingInvoice] = useState<any | null>(null);
  const [cancelJustification, setCancelJustification] = useState("");
  const [model, setModel] = useState<InvoiceModel>("serviceInvoice");
  const [formData, setFormData] = useState(emptyForm());
  const [items, setItems] = useState<ItemRow[]>([emptyItem()]);
  // Emissão em homologação: salva como rascunho sem enviar ao órgão emissor
  const [homologation, setHomologation] = useState(false);

  // Load fiscal_invoices + realtime
  const { data: invoices = [], isLoading } = useQuery({
    queryKey: ["fiscal-invoices", companyId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("fiscal_invoices").select("*").eq("company_id", companyId).order("created_at", { ascending: false });
      if (error) throw error;
      return data;
    },
  });

  useEffect(() => {
    const channel = supabase
      .channel(uniqueChannelTopic(`fiscal-invoices-${companyId}`))
      .on("postgres_changes",
        { event: "*", schema: "public", table: "fiscal_invoices", filter: `company_id=eq.${companyId}` },
        () => queryClient.invalidateQueries({ queryKey: ["fiscal-invoices", companyId] })
      )
      .subscribe();
    return () => { supabase.removeChannel(channel); };
  }, [companyId, queryClient]);

  const { data: company } = useQuery({
    queryKey: ["company-tax", companyId],
    queryFn: async () => {
      const { data } = await supabase
        .from("companies")
        .select("tenant_id, endereco_uf, razao_social, cnpj")
        .eq("id", companyId).single();
      return data;
    },
  });

  const { data: fiscalSettings } = useQuery({
    queryKey: ["fiscal-settings-tenant", company?.tenant_id],
    queryFn: async () => {
      if (!company?.tenant_id) return withFiscalDefaults(null);
      const { data } = await supabase
        .from("fiscal_settings").select("*").eq("tenant_id", company.tenant_id).maybeSingle();
      return withFiscalDefaults(data);
    },
    enabled: !!company?.tenant_id,
  });

  const resetForm = () => {
    setFormData(emptyForm());
    setItems([emptyItem()]);
    setModel("serviceInvoice");
    setHomologation(false);
  };

  const calcItemsTotal = () =>
    items.reduce((acc, it) => acc + (parseFloat(it.quantity) || 0) * (parseFloat(it.unitAmount) || 0), 0);

  const calcTotal = () => {
    const freight = parseFloat(formData.freightAmount) || 0;
    const insurance = parseFloat(formData.insuranceAmount) || 0;
    const others = parseFloat(formData.othersAmount) || 0;
    const discount = parseFloat(formData.discountAmount) || 0;
    return calcItemsTotal() + freight + insurance + others - discount;
  };

  const emitMutation = useMutation({
    mutationFn: async () => {
      if (!fiscalSettings) throw new Error("Configurações fiscais não encontradas. Configure em Configurações > Fiscal.");

      // ===== Homologação: salva como rascunho, nada é enviado ao órgão =====
      if (homologation) {
        const amount = model === "serviceInvoice" ? (parseFloat(formData.amount) || 0) : calcTotal();
        const { error } = await (supabase as any).from("fiscal_invoices").insert({
          company_id: companyId,
          invoice_type: model,
          status: "draft",
          environment: "homologation",
          amount,
          description: model === "serviceInvoice" ? formData.description : formData.operationNature,
          receiver_name: formData.receiver_name || null,
          receiver_document: formData.receiver_document || null,
          receiver_email: formData.receiver_email || null,
          draft_payload: {
            environment: "homologation",
            model,
            formData,
            items: model === "serviceInvoice" ? undefined : items,
          },
        });
        if (error) throw error;
        return { homologation: true };
      }

      // ===== NFS-e (manter fluxo já funcional via spedy-api) =====
      if (model === "serviceInvoice") {
        const integrationId = `FIN-${companyId.substring(0, 8)}-${Date.now()}`;
        const amount = parseFloat(formData.amount);
        const issRate = fiscalSettings.default_iss_rate || 0.05;
        const payload = {
          integrationId,
          effectiveDate: new Date().toISOString(),
          sendEmailToCustomer: fiscalSettings.auto_send_email,
          description: formData.description,
          federalServiceCode: fiscalSettings.default_federal_service_code,
          cityServiceCode: fiscalSettings.default_city_service_code,
          taxationType: fiscalSettings.default_taxation_type,
          receiver: {
            name: formData.receiver_name,
            federalTaxNumber: formData.receiver_document.replace(/\D/g, ""),
            email: formData.receiver_email,
            address: {
              street: formData.street, number: formData.number,
              district: formData.district, postalCode: formData.postalCode.replace(/\D/g, ""),
              city: { code: formData.city_code, name: formData.city_name, state: formData.state },
            },
          },
          total: {
            invoiceAmount: amount, issRate, issAmount: amount * issRate,
            issWithheld: false, netAmount: amount,
          },
        };

        const { data: result, error } = await supabase.functions.invoke("spedy-api", {
          body: { action: "/service-invoices", method: "POST", body: payload, companyId },
        });
        if (error) throw error;
        if (result?.errors) throw new Error(result.errors[0]?.message || "Erro na API Spedy");

        await supabase.from("fiscal_invoices").insert({
          company_id: companyId,
          spedy_invoice_id: result.id,
          integration_id: integrationId,
          invoice_type: "serviceInvoice",
          status: result.status,
          amount,
          description: formData.description,
          receiver_name: formData.receiver_name,
          receiver_document: formData.receiver_document,
          receiver_email: formData.receiver_email,
          iss_rate: issRate,
          iss_amount: amount * issRate,
          iss_withheld: false,
        });
        return result;
      }

      // ===== NF-e / NFC-e =====
      const destinoUf = (formData.state || "").toUpperCase();
      const empresaUf = (company?.endereco_uf || "").toUpperCase();
      const isInterstate = destinoUf && empresaUf && destinoUf !== empresaUf;
      const destination = isInterstate ? "interstate" : "internal";
      const cfopDefault = isInterstate
        ? fiscalSettings.default_cfop_interestadual || "6102"
        : fiscalSettings.default_cfop_interno || "5102";

      const useCsosn = !fiscalSettings.default_icms_cst || fiscalSettings.default_icms_cst === "";
      const taxesByItem = (it: ItemRow) => {
        const icmsBase: any = { origin: fiscalSettings.default_icms_origin ?? 0 };
        if (useCsosn) {
          icmsBase.csosn = parseInt(fiscalSettings.default_icms_csosn || "400");
        } else {
          icmsBase.cst = parseInt(fiscalSettings.default_icms_cst || "0");
        }
        return {
          icms: icmsBase,
          pis: { cst: parseInt(fiscalSettings.default_pis_cst || "7") },
          cofins: { cst: parseInt(fiscalSettings.default_cofins_cst || "7") },
        };
      };

      const builtItems = items.map((it) => {
        const qty = parseFloat(it.quantity) || 0;
        const unitAmt = parseFloat(it.unitAmount) || 0;
        const totalAmt = qty * unitAmt;
        return {
          code: it.code || "ITEM",
          description: it.description,
          ncm: it.ncm,
          cfop: parseInt(it.cfop || cfopDefault),
          unit: it.unit || "UN",
          quantity: qty,
          unitAmount: unitAmt,
          totalAmount: totalAmt,
          unitTax: it.unit || "UN",
          quantityTax: qty,
          unitTaxAmount: unitAmt,
          makeupTotal: true,
          taxes: taxesByItem(it),
        };
      });

      const invoiceAmount = calcTotal();

      const anonymous = model === "consumerInvoice" && formData.anonymous;
      const receiverPayload = anonymous
        ? undefined
        : {
            name: formData.receiver_name,
            federalTaxNumber: formData.receiver_document.replace(/\D/g, ""),
            stateTaxNumber: formData.receiver_state_registration || undefined,
            email: formData.receiver_email || undefined,
            phone: formData.receiver_phone ? formData.receiver_phone.replace(/\D/g, "") : undefined,
            address: {
              street: formData.street, number: formData.number,
              additionalInformation: formData.complement || undefined,
              district: formData.district, postalCode: formData.postalCode.replace(/\D/g, ""),
              city: { code: formData.city_code, name: formData.city_name, state: formData.state },
            },
          };

      const payload: any = {
        isFinalCustomer: true,
        operationType: "outgoing",
        destination: model === "consumerInvoice" ? "internal" : destination,
        presenceType: model === "consumerInvoice" ? "presence" : "presence",
        operationNature: formData.operationNature,
        sendEmailToCustomer: fiscalSettings.auto_send_email && !anonymous,
        receiver: receiverPayload,
        items: builtItems,
        payments: [{ method: formData.paymentMethod, amount: invoiceAmount }],
        total: {
          invoiceAmount,
          productAmount: calcItemsTotal(),
        },
      };

      if (formData.additionalInformation) {
        payload.additionalInformation = { fisco: undefined, taxpayer: formData.additionalInformation };
      }

      if (formData.freightModality !== "9" || formData.carrier_name || formData.vehicle_plate || formData.volume_quantity) {
        payload.transport = {
          freightModality: parseInt(formData.freightModality || "9"),
          carrier: formData.carrier_name ? {
            name: formData.carrier_name,
            federalTaxNumber: formData.carrier_document.replace(/\D/g, ""),
            stateRegistration: formData.carrier_state_registration,
          } : undefined,
          vehicle: formData.vehicle_plate ? {
            plate: formData.vehicle_plate,
            state: formData.vehicle_state,
          } : undefined,
          volumes: formData.volume_quantity ? [{
            quantity: parseInt(formData.volume_quantity),
            species: formData.volume_type,
            weight: {
              net: parseFloat(formData.net_weight) || 0,
              gross: parseFloat(formData.gross_weight) || 0,
            }
          }] : undefined,
        };
      }

      if (parseFloat(formData.freightAmount) > 0) payload.total.freightAmount = parseFloat(formData.freightAmount);
      if (parseFloat(formData.insuranceAmount) > 0) payload.total.insuranceAmount = parseFloat(formData.insuranceAmount);
      if (parseFloat(formData.othersAmount) > 0) payload.total.othersAmount = parseFloat(formData.othersAmount);
      if (parseFloat(formData.discountAmount) > 0) payload.total.discountAmount = parseFloat(formData.discountAmount);

      const { data: result, error } = await supabase.functions.invoke("spedy-emit-invoice", {
        body: { company_id: companyId, invoice_type: model, payload },
      });
      if (error) {
        const info = await resolveSpedyInvokeError(error, "Falha ao emitir a nota na Spedy.");
        console.error("[Spedy] spedy-emit-invoice erro:", info.details ?? error);
        throw new Error(info.message);
      }
      if (result?.error || result?.ok === false) {
        throw new Error(resolveSpedyDataError(result, "Falha ao emitir a nota na Spedy.").message);
      }
      return result;
    },
    onSuccess: (result: any) => {
      queryClient.invalidateQueries({ queryKey: ["fiscal-invoices", companyId] });
      toast.success(result?.homologation
        ? "Nota de homologação salva como rascunho. Nada foi enviado ao órgão emissor."
        : "Nota fiscal enfileirada para emissão!");
      setIsDialogOpen(false);
      resetForm();
    },
    onError: (error: any) => toast.error("Erro ao emitir: " + (error.message || "desconhecido")),
  });

  const cancelMutation = useMutation({
    mutationFn: async ({ invoiceId, justification }: { invoiceId: string; justification: string }) => {
      const { data, error } = await supabase.functions.invoke("spedy-cancel-invoice", {
        body: { invoice_id: invoiceId, justification },
      });
      if (error) throw error;
      if (data?.error) throw new Error(data.error);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["fiscal-invoices", companyId] });
      toast.success("Nota cancelada!");
      setIsCanceling(null);
      setCancelJustification("");
    },
    onError: (e: any) => toast.error("Erro ao cancelar: " + e.message),
  });

  const discardDraftMutation = useMutation({
    mutationFn: async (invoiceId: string) => {
      const { error } = await (supabase as any)
        .from("fiscal_invoices").delete().eq("id", invoiceId).eq("status", "draft");
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["fiscal-invoices", companyId] });
      toast.success("Rascunho excluído");
    },
    onError: (e: any) => toast.error("Erro ao excluir rascunho: " + (e.message || "desconhecido")),
  });

  const openDraft = (inv: any) => {
    setDraftPrefill({
      ...(inv.draft_payload || {}),
      draft_id: inv.id,
      draft_payload: inv.draft_payload || null,
    });
    setServiceInvoiceOpen(true);
  };

  const getStatusBadge = (status: string, environment?: string | null) => {
    switch (status) {
      case "draft": return environment === "homologation"
        ? <Badge className="bg-amber-100 text-amber-800 hover:bg-amber-100">Homologação</Badge>
        : <Badge className="bg-slate-100 text-slate-700 hover:bg-slate-100">Rascunho</Badge>;
      case "authorized": return <Badge className="bg-green-100 text-green-700 hover:bg-green-100">Autorizada</Badge>;
      case "enqueued":
      case "received":
      case "created":
      case "processing": return <Badge className="bg-blue-100 text-blue-700 hover:bg-blue-100">Processando</Badge>;
      case "rejected":
      case "denied": return <Badge className="bg-red-100 text-red-700 hover:bg-red-100">Rejeitada</Badge>;
      case "canceled": return <Badge className="bg-amber-100 text-amber-700 hover:bg-amber-100">Cancelada</Badge>;
      default: return <Badge variant="outline">{status}</Badge>;
    }
  };

  const getModelLabel = (type: string) =>
    type === "productInvoice" ? "NF-e" : type === "consumerInvoice" ? "NFC-e" : "NFS-e";

  const filteredInvoices = invoices.filter((inv) => {
    const matchesSearch =
      inv.receiver_name?.toLowerCase().includes(searchTerm.toLowerCase()) ||
      inv.invoice_number?.includes(searchTerm) ||
      inv.integration_id?.includes(searchTerm) ||
      inv.access_key?.includes(searchTerm);
    const matchesModel = filterModel === "all" || inv.invoice_type === filterModel;
    return matchesSearch && matchesModel;
  });

  const showItemsTab = model !== "serviceInvoice";

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold flex items-center gap-2">
            <Receipt className="h-5 w-5 text-primary" />
            Emitir Nota Fiscal
          </h2>
          <p className="text-sm text-muted-foreground">NFS-e, NF-e e NFC-e via Spedy.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" onClick={() => setServiceCatalogOpen(true)}>
            <Briefcase className="h-4 w-4 mr-2" /> Serviços & NFS-e
          </Button>
          <Button variant="outline" onClick={() => { setDraftPrefill(null); setServiceInvoiceOpen(true); }}>
            <Receipt className="h-4 w-4 mr-2" /> Emitir NFS-e
          </Button>
          <Button onClick={() => setIsDialogOpen(true)} className="btn-gold">
            <Plus className="h-4 w-4 mr-2" /> Emitir Nova Nota
          </Button>
        </div>
      </div>

      <EmitServiceInvoiceDialog
        companyId={companyId}
        open={serviceInvoiceOpen}
        onOpenChange={(v) => { setServiceInvoiceOpen(v); if (!v) setDraftPrefill(null); }}
        prefill={draftPrefill ?? undefined}
      />

      <Dialog open={serviceCatalogOpen} onOpenChange={setServiceCatalogOpen}>
        <DialogContent className="max-w-5xl max-h-[92vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Serviços e configuração de NFS-e</DialogTitle>
          </DialogHeader>
          <Tabs defaultValue="catalogo">
            <TabsList className="w-full">
              <TabsTrigger value="catalogo" className="flex-1">Catálogo de serviços</TabsTrigger>
              <TabsTrigger value="config" className="flex-1">Configuração</TabsTrigger>
            </TabsList>
            <TabsContent value="catalogo" className="pt-4">
              <ServiceCatalogManager companyId={companyId} />
            </TabsContent>
            <TabsContent value="config" className="pt-4">
              <ServiceInvoiceSettingsCard companyId={companyId} />
            </TabsContent>
          </Tabs>
        </DialogContent>
      </Dialog>


      <Card>
        <CardHeader className="pb-3">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-2">
            <CardTitle className="text-sm font-medium">Histórico de Emissões</CardTitle>
            <div className="flex gap-2">
              <Select value={filterModel} onValueChange={setFilterModel}>
                <SelectTrigger className="w-40 h-8"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Todos os modelos</SelectItem>
                  <SelectItem value="serviceInvoice">NFS-e (Serviço)</SelectItem>
                  <SelectItem value="productInvoice">NF-e (Produto)</SelectItem>
                  <SelectItem value="consumerInvoice">NFC-e (Consumidor)</SelectItem>
                </SelectContent>
              </Select>
              <div className="relative w-64">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                <Input placeholder="Buscar nota ou cliente..." value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)} className="pl-9 h-8" />
              </div>
            </div>
          </div>
        </CardHeader>
        <CardContent>
          <div className="rounded-md border">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Data</TableHead>
                  <TableHead>Modelo</TableHead>
                  <TableHead>Nº/Série</TableHead>
                  <TableHead>Destinatário</TableHead>
                  <TableHead>Valor</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">Ações</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {isLoading ? (
                  <TableRow><TableCell colSpan={7} className="text-center py-8"><Loader2 className="h-6 w-6 animate-spin mx-auto" /></TableCell></TableRow>
                ) : filteredInvoices.length === 0 ? (
                  <TableRow><TableCell colSpan={7} className="text-center py-8 text-muted-foreground">Nenhuma nota encontrada.</TableCell></TableRow>
                ) : (
                  filteredInvoices.map((inv) => (
                    <TableRow key={inv.id}>
                      <TableCell className="text-xs">
                        {format(parseISO(inv.created_at), "dd/MM/yy HH:mm", { locale: ptBR })}
                      </TableCell>
                      <TableCell>
                        <Badge variant="outline" className="text-[10px]">{getModelLabel(inv.invoice_type)}</Badge>
                      </TableCell>
                      <TableCell>
                        <div className="flex flex-col">
                          <span className="font-medium">{inv.invoice_number || "---"}{inv.series ? `/${inv.series}` : ""}</span>
                          {inv.access_key && (
                            <button
                              className="text-[10px] text-muted-foreground hover:text-primary flex items-center gap-1"
                              onClick={() => { navigator.clipboard.writeText(inv.access_key); toast.success("Chave copiada"); }}
                              title={inv.access_key}
                            >
                              {inv.access_key.substring(0, 12)}… <Copy className="h-2.5 w-2.5" />
                            </button>
                          )}
                        </div>
                      </TableCell>
                      <TableCell>
                        <div className="flex flex-col">
                          <span className="text-sm">{inv.receiver_name || "Consumidor"}</span>
                          <span className="text-[10px] text-muted-foreground">{inv.receiver_document}</span>
                        </div>
                      </TableCell>
                      <TableCell className="font-medium">
                        {new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(inv.amount || 0)}
                      </TableCell>
                      <TableCell>
                        <div className="flex flex-col gap-1">
                          {getStatusBadge(inv.status, (inv as any).environment)}
                          {(inv.status === "rejected" || inv.rejection_reason) && (inv.processing_message || inv.rejection_reason) && (
                            <span className="text-[10px] text-red-500 max-w-[200px] truncate"
                              title={inv.processing_message || inv.rejection_reason}>
                              {inv.processing_message || inv.rejection_reason}
                            </span>
                          )}
                        </div>
                      </TableCell>
                      <TableCell className="text-right">
                        <div className="flex justify-end gap-1">
                          <Button variant="ghost" size="icon" onClick={() => setViewingInvoice(inv)} title="Ver detalhes">
                            <Eye className="h-4 w-4" />
                          </Button>
                          {inv.status === "draft" && (
                            <>
                              <Button variant="ghost" size="icon" className="text-primary" onClick={() => openDraft(inv)} title="Continuar rascunho">
                                <FileText className="h-4 w-4" />
                              </Button>
                              <Button variant="ghost" size="icon" className="text-destructive"
                                onClick={() => { if (confirm("Excluir este rascunho?")) discardDraftMutation.mutate(inv.id); }}
                                title="Excluir rascunho">
                                <Trash2 className="h-4 w-4" />
                              </Button>
                            </>
                          )}
                          {inv.pdf_url && (
                            <Button variant="ghost" size="icon" onClick={() => openMedia(inv.pdf_url)} title="Baixar PDF">
                              <Download className="h-4 w-4" />
                            </Button>
                          )}
                          {inv.xml_url && (
                            <Button variant="ghost" size="icon" onClick={() => openMedia(inv.xml_url)} title="Baixar XML">
                              <FileText className="h-4 w-4" />
                            </Button>
                          )}
                          {inv.status === "authorized" && !inv.canceled_at && (
                            <Button variant="ghost" size="icon" className="text-destructive"
                              onClick={() => setIsCanceling(inv.id)} title="Cancelar nota">
                              <XCircle className="h-4 w-4" />
                            </Button>
                          )}
                        </div>
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>

      {/* Dialog Emissão */}
      <Dialog open={isDialogOpen} onOpenChange={(v) => { setIsDialogOpen(v); if (!v) resetForm(); }}>
        <DialogContent className="max-w-3xl">
          <DialogHeader>
            <DialogTitle>Emitir Nota Fiscal</DialogTitle>
          </DialogHeader>
          <Tabs value={model} onValueChange={(v) => setModel(v as InvoiceModel)}>
            <TabsList className="grid grid-cols-3 w-full">
              <TabsTrigger value="serviceInvoice">NFS-e (Serviço)</TabsTrigger>
              <TabsTrigger value="productInvoice">NF-e (Produto)</TabsTrigger>
              <TabsTrigger value="consumerInvoice">NFC-e <Badge variant="outline" className="ml-1 text-[9px]">Beta</Badge></TabsTrigger>
            </TabsList>

            <div className="grid gap-4 py-4 max-h-[65vh] overflow-y-auto pr-2">
              {/* NFS-e specific */}
              <TabsContent value="serviceInvoice" className="space-y-4 mt-0">
                <div className="space-y-2">
                  <Label>Descrição do Serviço</Label>
                  <Textarea placeholder="Descreva o serviço prestado..."
                    value={formData.description}
                    onChange={(e) => setFormData({ ...formData, description: e.target.value })} />
                </div>
                <div className="space-y-2">
                  <Label>Valor da Nota (R$)</Label>
                  <Input type="number" step="0.01" value={formData.amount}
                    onChange={(e) => setFormData({ ...formData, amount: e.target.value })} />
                </div>
              </TabsContent>

              {/* NF-e / NFC-e: items */}
              {showItemsTab && (
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <h3 className="font-semibold text-sm">Itens</h3>
                    <Button type="button" variant="outline" size="sm" onClick={() => setItems([...items, emptyItem()])}>
                      <Plus className="h-3 w-3 mr-1" /> Adicionar item
                    </Button>
                  </div>
                  {items.map((it, idx) => (
                    <Card key={idx} className="p-3">
                      <div className="grid grid-cols-6 gap-2">
                        <div className="col-span-2 space-y-1">
                          <Label className="text-xs">Descrição</Label>
                          <Input value={it.description} onChange={(e) => {
                            const arr = [...items]; arr[idx].description = e.target.value; setItems(arr);
                          }} />
                        </div>
                        <div className="space-y-1">
                          <Label className="text-xs">Código</Label>
                          <Input value={it.code} onChange={(e) => {
                            const arr = [...items]; arr[idx].code = e.target.value; setItems(arr);
                          }} />
                        </div>
                        <div className="space-y-1">
                          <Label className="text-xs">NCM</Label>
                          <Input value={it.ncm} onChange={(e) => {
                            const arr = [...items]; arr[idx].ncm = e.target.value; setItems(arr);
                          }} />
                        </div>
                        <div className="space-y-1">
                          <Label className="text-xs">CFOP</Label>
                          <Input value={it.cfop} onChange={(e) => {
                            const arr = [...items]; arr[idx].cfop = e.target.value; setItems(arr);
                          }} />
                        </div>
                        <div className="flex items-end">
                          {items.length > 1 && (
                            <Button type="button" variant="ghost" size="icon" className="text-destructive"
                              onClick={() => setItems(items.filter((_, i) => i !== idx))}>
                              <Trash2 className="h-4 w-4" />
                            </Button>
                          )}
                        </div>
                        <div className="space-y-1">
                          <Label className="text-xs">Un.</Label>
                          <Input value={it.unit} onChange={(e) => {
                            const arr = [...items]; arr[idx].unit = e.target.value; setItems(arr);
                          }} />
                        </div>
                        <div className="space-y-1">
                          <Label className="text-xs">Qtd.</Label>
                          <Input type="number" step="0.01" value={it.quantity} onChange={(e) => {
                            const arr = [...items]; arr[idx].quantity = e.target.value; setItems(arr);
                          }} />
                        </div>
                        <div className="space-y-1">
                          <Label className="text-xs">Valor Unit. (R$)</Label>
                          <Input type="number" step="0.01" value={it.unitAmount} onChange={(e) => {
                            const arr = [...items]; arr[idx].unitAmount = e.target.value; setItems(arr);
                          }} />
                        </div>
                        <div className="col-span-3 space-y-1">
                          <Label className="text-xs">Subtotal</Label>
                          <div className="text-sm font-semibold pt-2">
                            {new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" })
                              .format((parseFloat(it.quantity) || 0) * (parseFloat(it.unitAmount) || 0))}
                          </div>
                        </div>
                      </div>
                    </Card>
                  ))}

                  <div className="grid grid-cols-2 gap-2">
                    <div className="space-y-1">
                      <Label className="text-xs">Natureza da Operação</Label>
                      <Input placeholder="Ex: Venda de Mercadoria" value={formData.operationNature}
                        onChange={(e) => setFormData({ ...formData, operationNature: e.target.value })} />
                    </div>
                    <div className="space-y-1">
                      <Label className="text-xs">Forma de Pagamento</Label>
                      <Select value={formData.paymentMethod} onValueChange={(v) => setFormData({ ...formData, paymentMethod: v })}>
                        <SelectTrigger><SelectValue /></SelectTrigger>
                        <SelectContent>
                          <SelectItem value="pix">PIX</SelectItem>
                          <SelectItem value="cash">Dinheiro</SelectItem>
                          <SelectItem value="creditCard">Cartão de Crédito</SelectItem>
                          <SelectItem value="debitCard">Cartão de Débito</SelectItem>
                          <SelectItem value="billetBank">Boleto</SelectItem>
                          <SelectItem value="other">Outros</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                  </div>

                  <div className="grid grid-cols-4 gap-2">
                    <div className="space-y-1">
                      <Label className="text-xs">Valor do Frete (R$)</Label>
                      <Input type="number" step="0.01" value={formData.freightAmount}
                        onChange={(e) => setFormData({ ...formData, freightAmount: e.target.value })} />
                    </div>
                    <div className="space-y-1">
                      <Label className="text-xs">Valor do Seguro (R$)</Label>
                      <Input type="number" step="0.01" value={formData.insuranceAmount}
                        onChange={(e) => setFormData({ ...formData, insuranceAmount: e.target.value })} />
                    </div>
                    <div className="space-y-1">
                      <Label className="text-xs">Outras Despesas (R$)</Label>
                      <Input type="number" step="0.01" value={formData.othersAmount}
                        onChange={(e) => setFormData({ ...formData, othersAmount: e.target.value })} />
                    </div>
                    <div className="space-y-1">
                      <Label className="text-xs">Desconto (R$)</Label>
                      <Input type="number" step="0.01" value={formData.discountAmount}
                        onChange={(e) => setFormData({ ...formData, discountAmount: e.target.value })} />
                    </div>
                  </div>

                  <div className="space-y-1">
                    <Label className="text-xs">Informações Complementares</Label>
                    <Textarea rows={2} placeholder="Dados adicionais que aparecerão na nota..."
                      value={formData.additionalInformation}
                      onChange={(e) => setFormData({ ...formData, additionalInformation: e.target.value })} />
                  </div>

                  <div className="rounded-md border p-3 text-sm space-y-1">
                    <div className="flex justify-between text-muted-foreground">
                      <span>Produtos</span>
                      <span>{new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(calcItemsTotal())}</span>
                    </div>
                    <div className="flex justify-between text-muted-foreground">
                      <span>Frete + Seguro + Outras</span>
                      <span>{new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(
                        (parseFloat(formData.freightAmount) || 0) + (parseFloat(formData.insuranceAmount) || 0) + (parseFloat(formData.othersAmount) || 0))}</span>
                    </div>
                    <div className="flex justify-between text-muted-foreground">
                      <span>Desconto</span>
                      <span>- {new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(parseFloat(formData.discountAmount) || 0)}</span>
                    </div>
                    <div className="flex justify-between font-semibold border-t pt-1">
                      <span>Total da Nota</span>
                      <span>{new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(calcTotal())}</span>
                    </div>
                  </div>
                </div>
              )}

              {/* Logistics (only for NF-e Produto) */}
              {model === "productInvoice" && (
                <div className="space-y-4 border-t pt-4">
                  <h3 className="font-semibold text-sm">Logística / Transporte</h3>
                  <div className="grid grid-cols-2 gap-3">
                    <div className="space-y-1">
                      <Label className="text-xs">Modalidade do Frete</Label>
                      <Select value={formData.freightModality} onValueChange={(v) => setFormData({ ...formData, freightModality: v })}>
                        <SelectTrigger><SelectValue /></SelectTrigger>
                        <SelectContent>
                          <SelectItem value="0">Contratação por conta do Remetente (CIF)</SelectItem>
                          <SelectItem value="1">Contratação por conta do Destinatário (FOB)</SelectItem>
                          <SelectItem value="2">Contratação por conta de Terceiros</SelectItem>
                          <SelectItem value="3">Próprio por conta do Remetente</SelectItem>
                          <SelectItem value="4">Próprio por conta do Destinatário</SelectItem>
                          <SelectItem value="9">Sem Frete</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                  </div>

                  {formData.freightModality !== "9" && (
                    <div className="space-y-4 pt-2">
                      <div className="grid grid-cols-2 gap-3">
                        <div className="space-y-1">
                          <Label className="text-xs">Transportadora (Nome)</Label>
                          <Input value={formData.carrier_name} onChange={(e) => setFormData({ ...formData, carrier_name: e.target.value })} />
                        </div>
                        <div className="space-y-1">
                          <Label className="text-xs">CNPJ/CPF Transp.</Label>
                          <Input value={formData.carrier_document} onChange={(e) => setFormData({ ...formData, carrier_document: e.target.value })} />
                        </div>
                      </div>

                      <div className="grid grid-cols-4 gap-3">
                        <div className="space-y-1">
                          <Label className="text-xs">Placa Veículo</Label>
                          <Input value={formData.vehicle_plate} onChange={(e) => setFormData({ ...formData, vehicle_plate: e.target.value })} />
                        </div>
                        <div className="space-y-1">
                          <Label className="text-xs">UF Veículo</Label>
                          <Input maxLength={2} value={formData.vehicle_state} onChange={(e) => setFormData({ ...formData, vehicle_state: e.target.value.toUpperCase() })} />
                        </div>
                        <div className="space-y-1">
                          <Label className="text-xs">Qtd. Volumes</Label>
                          <Input type="number" value={formData.volume_quantity} onChange={(e) => setFormData({ ...formData, volume_quantity: e.target.value })} />
                        </div>
                        <div className="space-y-1">
                          <Label className="text-xs">Espécie</Label>
                          <Input placeholder="Ex: CAIXA" value={formData.volume_type} onChange={(e) => setFormData({ ...formData, volume_type: e.target.value })} />
                        </div>
                      </div>

                      <div className="grid grid-cols-2 gap-3">
                        <div className="space-y-1">
                          <Label className="text-xs">Peso Líquido (kg)</Label>
                          <Input type="number" step="0.001" value={formData.net_weight} onChange={(e) => setFormData({ ...formData, net_weight: e.target.value })} />
                        </div>
                        <div className="space-y-1">
                          <Label className="text-xs">Peso Bruto (kg)</Label>
                          <Input type="number" step="0.001" value={formData.gross_weight} onChange={(e) => setFormData({ ...formData, gross_weight: e.target.value })} />
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              )}


              {/* Destinatário (oculto se NFC-e anônima) */}
              {model === "consumerInvoice" && (
                <div className="flex items-center gap-2 p-2 bg-muted rounded">
                  <input type="checkbox" id="anon" checked={formData.anonymous}
                    onChange={(e) => setFormData({ ...formData, anonymous: e.target.checked })} />
                  <Label htmlFor="anon" className="cursor-pointer">Venda anônima (sem identificação do consumidor)</Label>
                </div>
              )}

              {!(model === "consumerInvoice" && formData.anonymous) && (
                <>
                  <h3 className="font-semibold text-sm">Destinatário</h3>
                  <div className="grid grid-cols-2 gap-3">
                    <div className="space-y-1 col-span-2">
                      <Label className="text-xs">Nome / Razão Social</Label>
                      <Input value={formData.receiver_name}
                        onChange={(e) => setFormData({ ...formData, receiver_name: e.target.value })} />
                    </div>
                    <div className="space-y-1">
                      <Label className="text-xs">CNPJ / CPF</Label>
                      <Input value={formData.receiver_document}
                        onChange={(e) => setFormData({ ...formData, receiver_document: e.target.value })} />
                    </div>
                    <div className="space-y-1">
                      <Label className="text-xs">Inscrição Estadual</Label>
                      <Input placeholder="ISENTO se não possuir" value={formData.receiver_state_registration}
                        onChange={(e) => setFormData({ ...formData, receiver_state_registration: e.target.value })} />
                    </div>
                    <div className="space-y-1">
                      <Label className="text-xs">Fone / Fax</Label>
                      <Input value={formData.receiver_phone}
                        onChange={(e) => setFormData({ ...formData, receiver_phone: e.target.value })} />
                    </div>
                    <div className="space-y-1">
                      <Label className="text-xs">E-mail</Label>
                      <Input type="email" value={formData.receiver_email}
                        onChange={(e) => setFormData({ ...formData, receiver_email: e.target.value })} />
                    </div>
                  </div>

                  <h3 className="font-semibold text-sm">Endereço</h3>
                  <div className="grid grid-cols-3 gap-3">
                    <div className="space-y-1 col-span-2">
                      <Label className="text-xs">Endereço (Logradouro)</Label>
                      <Input value={formData.street} onChange={(e) => setFormData({ ...formData, street: e.target.value })} />
                    </div>
                    <div className="space-y-1">
                      <Label className="text-xs">Número</Label>
                      <Input value={formData.number} onChange={(e) => setFormData({ ...formData, number: e.target.value })} />
                    </div>
                    <div className="space-y-1 col-span-2">
                      <Label className="text-xs">Complemento</Label>
                      <Input placeholder="Letra, loja, sala..." value={formData.complement}
                        onChange={(e) => setFormData({ ...formData, complement: e.target.value })} />
                    </div>
                    <div className="space-y-1">
                      <Label className="text-xs">Bairro</Label>
                      <Input value={formData.district} onChange={(e) => setFormData({ ...formData, district: e.target.value })} />
                    </div>
                    <div className="space-y-1">
                      <Label className="text-xs">CEP</Label>
                      <Input value={formData.postalCode} onChange={(e) => setFormData({ ...formData, postalCode: e.target.value })} />
                    </div>
                    <div className="space-y-1">
                      <Label className="text-xs">Município</Label>
                      <Input value={formData.city_name} onChange={(e) => setFormData({ ...formData, city_name: e.target.value })} />
                    </div>
                    <div className="space-y-1">
                      <Label className="text-xs">Cód. IBGE</Label>
                      <Input value={formData.city_code} onChange={(e) => setFormData({ ...formData, city_code: e.target.value })} />
                    </div>
                    <div className="space-y-1">
                      <Label className="text-xs">UF</Label>
                      <Input maxLength={2} value={formData.state}
                        onChange={(e) => setFormData({ ...formData, state: e.target.value.toUpperCase() })} />
                    </div>
                  </div>
                </>
              )}
            </div>
          </Tabs>
          <div className="flex items-start justify-between gap-3 rounded-lg border bg-muted/40 p-3">
            <div>
              <p className="text-sm font-medium">Emitir em homologação (rascunho)</p>
              <p className="text-xs text-muted-foreground">
                A nota fica salva como rascunho de homologação no histórico e não é enviada ao órgão emissor.
              </p>
            </div>
            <input
              type="checkbox"
              className="mt-1 h-4 w-4 accent-primary"
              checked={homologation}
              onChange={(e) => setHomologation(e.target.checked)}
              aria-label="Emitir em homologação"
            />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => { setIsDialogOpen(false); resetForm(); }}>Cancelar</Button>
            <Button className="btn-gold" onClick={() => emitMutation.mutate()} disabled={emitMutation.isPending}>
              {emitMutation.isPending && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
              {homologation ? "Emitir em homologação" : "Emitir Nota Fiscal"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Dialog Cancelamento */}
      <Dialog open={!!isCanceling} onOpenChange={() => setIsCanceling(null)}>
        <DialogContent>
          <DialogHeader><DialogTitle>Cancelar Nota Fiscal</DialogTitle></DialogHeader>
          <div className="space-y-4 py-4">
            <div className="bg-amber-50 border border-amber-200 p-3 rounded flex gap-2">
              <AlertCircle className="h-5 w-5 text-amber-500 shrink-0" />
              <p className="text-xs text-amber-700">
                Cancelamento irreversível. Justificativa com no mínimo 15 caracteres.
              </p>
            </div>
            <div className="space-y-2">
              <Label>Justificativa</Label>
              <Textarea placeholder="Informe o motivo do cancelamento..."
                value={cancelJustification} onChange={(e) => setCancelJustification(e.target.value)} />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setIsCanceling(null)}>Voltar</Button>
            <Button variant="destructive"
              disabled={cancelJustification.length < 15 || cancelMutation.isPending}
              onClick={() => isCanceling && cancelMutation.mutate({ invoiceId: isCanceling, justification: cancelJustification })}>
              {cancelMutation.isPending && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
              Confirmar Cancelamento
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      {/* Dialog Detalhes */}
      <Dialog open={!!viewingInvoice} onOpenChange={(v) => !v && setViewingInvoice(null)}>
        <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Detalhes da Nota Fiscal</DialogTitle>
          </DialogHeader>
          {viewingInvoice && (
            <div className="space-y-6 py-2">
              <div className="grid grid-cols-2 gap-4 text-sm">
                <div>
                  <Label className="text-muted-foreground">Status</Label>
                  <div className="mt-1">{getStatusBadge(viewingInvoice.status, viewingInvoice.environment)}</div>
                </div>
                <div>
                  <Label className="text-muted-foreground">Data de Emissão</Label>
                  <p className="font-medium">{format(parseISO(viewingInvoice.created_at), "dd/MM/yyyy HH:mm")}</p>
                </div>
                <div>
                  <Label className="text-muted-foreground">Número / Série</Label>
                  <p className="font-medium">{viewingInvoice.invoice_number || "---"} / {viewingInvoice.series || "---"}</p>
                </div>
                <div>
                  <Label className="text-muted-foreground">ID de Integração</Label>
                  <p className="font-mono text-xs">{viewingInvoice.integration_id}</p>
                </div>
                <div className="col-span-2">
                  <Label className="text-muted-foreground">Chave de Acesso</Label>
                  <p className="font-mono text-xs break-all">{viewingInvoice.access_key || "---"}</p>
                </div>
              </div>

              <div className="border-t pt-4">
                <h4 className="font-semibold text-sm mb-3">Destinatário</h4>
                <div className="grid grid-cols-2 gap-x-4 gap-y-2 text-sm">
                  <div className="col-span-2">
                    <Label className="text-muted-foreground">Nome / Razão Social</Label>
                    <p className="font-medium">{viewingInvoice.receiver_name || "---"}</p>
                  </div>
                  <div>
                    <Label className="text-muted-foreground">Documento</Label>
                    <p className="font-medium">{viewingInvoice.receiver_document || "---"}</p>
                  </div>
                  <div>
                    <Label className="text-muted-foreground">E-mail</Label>
                    <p className="font-medium">{viewingInvoice.receiver_email || "---"}</p>
                  </div>
                </div>
              </div>

              {viewingInvoice.transport && (
                <div className="border-t pt-4">
                  <h4 className="font-semibold text-sm mb-3">Logística / Transporte</h4>
                  <div className="grid grid-cols-2 gap-x-4 gap-y-2 text-sm">
                    <div>
                      <Label className="text-muted-foreground">Modalidade Frete</Label>
                      <p className="font-medium">
                        {viewingInvoice.freight_modality === "0" ? "Remetente (CIF)" :
                         viewingInvoice.freight_modality === "1" ? "Destinatário (FOB)" :
                         viewingInvoice.freight_modality === "2" ? "Terceiros" :
                         viewingInvoice.freight_modality === "3" ? "Próprio (Remetente)" :
                         viewingInvoice.freight_modality === "4" ? "Próprio (Destinatário)" :
                         viewingInvoice.freight_modality === "9" ? "Sem Frete" : 
                         viewingInvoice.freight_modality || "Não informado"}
                      </p>
                    </div>
                    {viewingInvoice.transport.carrier && (
                      <div className="col-span-2">
                        <Label className="text-muted-foreground">Transportadora</Label>
                        <p className="font-medium">{viewingInvoice.transport.carrier.name}</p>
                        <p className="text-xs text-muted-foreground">Doc: {viewingInvoice.transport.carrier.federalTaxNumber}</p>
                      </div>
                    )}
                    {viewingInvoice.transport.vehicle && (
                      <div>
                        <Label className="text-muted-foreground">Veículo</Label>
                        <p className="font-medium">{viewingInvoice.transport.vehicle.plate} - {viewingInvoice.transport.vehicle.state}</p>
                      </div>
                    )}
                    {viewingInvoice.transport.volumes?.[0] && (
                      <div>
                        <Label className="text-muted-foreground">Volumes</Label>
                        <p className="font-medium">
                          {viewingInvoice.transport.volumes[0].quantity} {viewingInvoice.transport.volumes[0].species}
                        </p>
                        <p className="text-xs text-muted-foreground">
                          Peso Bruto: {viewingInvoice.transport.volumes[0].weight?.gross}kg
                        </p>
                      </div>
                    )}
                  </div>
                </div>
              )}

              <div className="border-t pt-4">
                <h4 className="font-semibold text-sm mb-3">Financeiro</h4>
                <div className="flex justify-between items-end">
                  <div className="text-sm">
                    <Label className="text-muted-foreground">Forma de Pagamento</Label>
                    <p className="font-medium capitalize">{viewingInvoice.payment_method?.replace("_", " ") || "---"}</p>
                  </div>
                  <div className="text-right">
                    <Label className="text-muted-foreground">Valor Total</Label>
                    <p className="text-lg font-bold text-primary">
                      {new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(viewingInvoice.amount || 0)}
                    </p>
                  </div>
                </div>
              </div>

              {(viewingInvoice.processing_message || viewingInvoice.rejection_reason) && (
                <div className="mt-4 p-3 bg-red-50 text-red-700 rounded-md text-sm">
                  <p className="font-bold flex items-center gap-2">
                    <AlertCircle className="h-4 w-4" /> Detalhes do Processamento:
                  </p>
                  <p className="mt-1">{viewingInvoice.processing_message || viewingInvoice.rejection_reason}</p>
                </div>
              )}
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setViewingInvoice(null)}>Fechar</Button>
            {viewingInvoice?.pdf_url && (
              <Button className="btn-gold" onClick={() => openMedia(viewingInvoice.pdf_url)}>
                <Download className="h-4 w-4 mr-2" /> Baixar PDF
              </Button>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
