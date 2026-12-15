import { useMemo, useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Textarea } from "@/components/ui/textarea";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from "@/components/ui/table";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogDescription,
} from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Switch } from "@/components/ui/switch";
import { FileUploadButton } from "@/components/app/fiscal/FileUploadButton";
import { usePersistentFilter } from "@/hooks/usePersistentFilter";
import { format, parseISO } from "date-fns";
import { ptBR } from "date-fns/locale";
import { resolveSpedyInvokeError, resolveSpedyDataError } from "@/lib/spedy-error";
import { toast } from "sonner";
import { withFiscalDefaults } from "@/lib/fiscal-defaults";
import {
  FileWarning, Search, Send, Paperclip, Loader2, RefreshCw, Package, Save,
} from "lucide-react";

interface Props {
  companyId: string;
}

interface SaleRow {
  id: string;
  sale_number: number | null;
  customer_name: string | null;
  customer_document: string | null;
  customer_id: string | null;
  total: number | null;
  subtotal: number | null;
  discount: number | null;
  payment_method: string | null;
  status: string | null;
  created_at: string;
  notes: string | null;
}

interface ItemRow {
  code: string;
  description: string;
  ncm: string;
  cest: string;
  ean: string;
  cfop: string;
  unit: string;
  quantity: number;
  unitAmount: number;
  discount: number;
  origin: string;
  taxCode: string; // CSOSN ou CST do ICMS (sobrepõe o padrão)
  pisCst: string;
  cofinsCst: string;
}

const emptyReceiver = () => ({
  name: "", document: "", email: "", phone: "", stateRegistration: "",
  street: "", number: "", complement: "", district: "", postalCode: "",
  city_name: "", city_code: "", state: "",
  taxpayerType: "1", // 1 contribuinte ICMS, 2 isento, 9 não contribuinte
  country: "Brasil", countryCode: "1058",
});

const emptyForm = () => ({
  operationNature: "Venda de Mercadoria",
  operationType: "outgoing",
  destination: "auto",
  presenceType: "presence",
  purposeType: "normal",
  isFinalCustomer: true,
  anonymous: false,
  sendEmailToCustomer: true,
  paymentMethod: "pix",
  paymentType: "cash",
  paymentInstallments: "1",
  freightAmount: "0",
  insuranceAmount: "0",
  othersAmount: "0",
  discountAmount: "0",
  additionalInformation: "",
  fiscoInformation: "",
  freightModality: "9",
  carrier_name: "", carrier_document: "", carrier_state_registration: "",
  carrier_city: "", carrier_state: "",
  vehicle_plate: "", vehicle_state: "", vehicle_rntc: "",
  volume_quantity: "", volume_type: "", volume_brand: "", volume_numbering: "",
  net_weight: "", gross_weight: "",
});

export default function SolicitacoesNfeTab({ companyId }: Props) {
  const queryClient = useQueryClient();
  const [search, setSearch] = usePersistentFilter("SolicitacoesNfeTab:search", "");
  const [emitSale, setEmitSale] = useState<SaleRow | null>(null);
  const [attachSale, setAttachSale] = useState<SaleRow | null>(null);
  const [model, setModel] = useState<"productInvoice" | "consumerInvoice">("productInvoice");
  const [receiver, setReceiver] = useState(emptyReceiver());
  const [items, setItems] = useState<ItemRow[]>([]);
  const [form, setForm] = useState(emptyForm());
  const [loadingSale, setLoadingSale] = useState(false);
  const setF = (patch: Partial<ReturnType<typeof emptyForm>>) => setForm((f) => ({ ...f, ...patch }));

  const [attachForm, setAttachForm] = useState({
    numero: "", chave: "", emitida_em: format(new Date(), "yyyy-MM-dd"),
    pdf_url: "", xml_url: "", observacao: "",
  });

  const { data: company } = useQuery({
    queryKey: ["solicitacoes-company", companyId],
    queryFn: async () => {
      const { data } = await supabase
        .from("companies")
        .select("tenant_id, endereco_uf, razao_social, cnpj")
        .eq("id", companyId).maybeSingle();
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

  const { data: sales = [], isLoading, refetch, isFetching } = useQuery({
    queryKey: ["sales-sem-nf", companyId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("sales")
        .select("id, sale_number, customer_name, customer_document, customer_id, total, subtotal, discount, payment_method, status, created_at, notes")
        .eq("company_id", companyId)
        .is("nota_fiscal_url", null)
        .is("spedy_invoice_id", null)
        .neq("status", "cancelada")
        .order("created_at", { ascending: false })
        .limit(500);
      if (error) throw error;
      return (data ?? []) as SaleRow[];
    },
  });

  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase();
    if (!term) return sales;
    return sales.filter((s) =>
      String(s.sale_number ?? "").includes(term) ||
      s.customer_name?.toLowerCase().includes(term) ||
      s.customer_document?.toLowerCase().includes(term)
    );
  }, [sales, search]);

  const totalPendente = filtered.reduce((acc, s) => acc + Number(s.total || 0), 0);

  const draftKey = (saleId: string) => `nfe-emit-draft:${companyId}:${saleId}`;

  const saveDraft = () => {
    if (!emitSale) return;
    try {
      localStorage.setItem(
        draftKey(emitSale.id),
        JSON.stringify({ model, form, receiver, items, savedAt: new Date().toISOString() })
      );
      toast.success("Rascunho salvo. Ao reabrir esta venda os dados serão restaurados.");
    } catch {
      toast.error("Não foi possível salvar o rascunho");
    }
  };

  const discardDraft = () => {
    if (!emitSale) return;
    localStorage.removeItem(draftKey(emitSale.id));
    toast.success("Rascunho descartado. Reabra a venda para recarregar os dados originais.");
  };

  const openEmit = async (sale: SaleRow) => {
    setEmitSale(sale);
    setLoadingSale(true);
    setModel("productInvoice");

    setForm({
      ...emptyForm(),
      paymentMethod: sale.payment_method || "pix",
      discountAmount: String(Number(sale.discount || 0) || 0),
      additionalInformation: `Venda #${sale.sale_number ?? ""}`.trim(),
    });
    try {
      const docDigits = String(sale.customer_document || "").replace(/\D/g, "");
      const [{ data: saleItems }, customerRes] = await Promise.all([
        supabase
          .from("sale_items")
          .select("product_id, product_name, quantity, unit_price, discount, total")
          .eq("sale_id", sale.id),
        sale.customer_id
          ? supabase.from("pdv_customers").select("*").eq("id", sale.customer_id).maybeSingle()
          : docDigits
            ? supabase
                .from("pdv_customers")
                .select("*")
                .eq("company_id", companyId)
                .eq("cpf_cnpj", docDigits)
                .maybeSingle()
            : Promise.resolve({ data: null } as any),
      ]);
      let customer: any = (customerRes as any)?.data ?? null;

      // Fallback: alguns cadastros gravam o documento formatado
      if (!customer && docDigits && sale.customer_document) {
        const { data: byRaw } = await supabase
          .from("pdv_customers")
          .select("*")
          .eq("company_id", companyId)
          .eq("cpf_cnpj", sale.customer_document)
          .maybeSingle();
        customer = byRaw ?? null;
      }
      // Fallback final: busca pelo nome exato do cliente da venda
      if (!customer && sale.customer_name) {
        const { data: byName } = await supabase
          .from("pdv_customers")
          .select("*")
          .eq("company_id", companyId)
          .ilike("nome", sale.customer_name)
          .maybeSingle();
        customer = byName ?? null;
      }


      const productIds = (saleItems ?? []).map((i: any) => i.product_id).filter(Boolean);
      let productsById: Record<string, any> = {};
      if (productIds.length) {
        const { data: prods } = await supabase
          .from("products")
          .select("id, sku, codigo_fiscal, ncm, cfop, unit, name")
          .in("id", productIds);
        productsById = Object.fromEntries((prods ?? []).map((p: any) => [p.id, p]));
      }

      setItems(
        (saleItems ?? []).map((i: any) => {
          const p = i.product_id ? productsById[i.product_id] : null;
          const qty = Number(i.quantity) || 0;
          const gross = Number(i.unit_price) || 0;
          const desconto = Number(i.discount) || 0;
          const liquido = qty > 0 ? Math.max(0, (gross * qty - desconto)) / qty : gross;
          return {
            code: p?.codigo_fiscal || p?.sku || "ITEM",
            description: i.product_name || p?.name || "",
            ncm: p?.ncm || "",
            cest: p?.cest || "",
            ean: p?.ean || p?.codigo_barras || "",
            cfop: p?.cfop || "",
            unit: p?.unit || "UN",
            quantity: qty,
            unitAmount: Number(liquido.toFixed(4)),
            discount: 0,
            origin: p?.origem ?? "",
            taxCode: "",
            pisCst: "",
            cofinsCst: "",
          } as ItemRow;
        })
      );

      setReceiver({
        ...emptyReceiver(),
        name: customer?.razao || customer?.nome || sale.customer_name || "",
        document: customer?.cpf_cnpj || sale.customer_document || "",
        email: customer?.email || "",
        phone: customer?.telefone || "",
        stateRegistration: customer?.inscricao_estadual || "",
        taxpayerType: customer?.indicador_ie || (customer?.inscricao_estadual ? "1" : "9"),
        street: customer?.endereco_rua || "",
        number: customer?.endereco_numero || "",
        complement: customer?.endereco_complemento || "",
        district: customer?.endereco_bairro || "",
        postalCode: customer?.endereco_cep || "",
        city_name: customer?.endereco_cidade || "",
        city_code: customer?.codigo_ibge || "",
        state: customer?.endereco_uf || "",
      });

      const raw = localStorage.getItem(draftKey(sale.id));
      if (raw) {
        const d = JSON.parse(raw);
        if (d?.form) setForm((f) => ({ ...f, ...d.form }));
        if (d?.receiver) setReceiver((r) => ({ ...r, ...d.receiver }));
        if (Array.isArray(d?.items) && d.items.length) setItems(d.items);
        if (d?.model) setModel(d.model);
        toast.info("Rascunho restaurado desta venda.");
      }
    } catch (e: any) {

      toast.error("Erro ao carregar dados da venda: " + e.message);
    } finally {
      setLoadingSale(false);
    }
  };

  const itemsTotal = items.reduce((a, i) => a + i.quantity * i.unitAmount - (Number(i.discount) || 0), 0);
  const num = (v: string) => parseFloat(v) || 0;
  const invoiceTotal =
    itemsTotal + num(form.freightAmount) + num(form.insuranceAmount) + num(form.othersAmount) - num(form.discountAmount);

  const updateItem = (idx: number, patch: Partial<ItemRow>) =>
    setItems((prev) => prev.map((it, i) => (i === idx ? { ...it, ...patch } : it)));

  const emitMutation = useMutation({
    mutationFn: async () => {
      if (!emitSale) throw new Error("Venda não selecionada");
      if (!fiscalSettings) throw new Error("Configurações fiscais não encontradas. Configure em Configurações > Fiscal.");
      if (!items.length) throw new Error("A venda não possui itens");
      const semNcm = items.find((i) => !i.ncm);
      if (semNcm) throw new Error(`Informe o NCM do item "${semNcm.description}"`);

      const destinoUf = (receiver.state || "").toUpperCase();
      const empresaUf = (company?.endereco_uf || "").toUpperCase();
      const isInterstate = !!destinoUf && !!empresaUf && destinoUf !== empresaUf;
      const cfopDefault = isInterstate
        ? fiscalSettings.default_cfop_interestadual || "6102"
        : fiscalSettings.default_cfop_interno || "5102";

      const useCsosn = !fiscalSettings.default_icms_cst;
      const taxes = (it: ItemRow) => {
        const icms: any = {
          origin: it.origin !== "" ? parseInt(it.origin) : (fiscalSettings.default_icms_origin ?? 0),
        };
        const code = it.taxCode || (useCsosn ? fiscalSettings.default_icms_csosn || "400" : fiscalSettings.default_icms_cst || "0");
        if (it.taxCode ? it.taxCode.length > 2 : useCsosn) icms.csosn = parseInt(code);
        else icms.cst = parseInt(code);
        return {
          icms,
          pis: { cst: parseInt(it.pisCst || fiscalSettings.default_pis_cst || "7") },
          cofins: { cst: parseInt(it.cofinsCst || fiscalSettings.default_cofins_cst || "7") },
        };
      };

      const builtItems = items.map((it) => ({
        code: it.code || "ITEM",
        description: it.description,
        ncm: it.ncm.replace(/\D/g, ""),
        cest: it.cest ? it.cest.replace(/\D/g, "") : undefined,
        ean: it.ean || undefined,
        eanTax: it.ean || undefined,
        cfop: parseInt(it.cfop || cfopDefault),
        unit: it.unit || "UN",
        quantity: it.quantity,
        unitAmount: it.unitAmount,
        totalAmount: Number((it.quantity * it.unitAmount).toFixed(2)),
        discountAmount: Number(it.discount) > 0 ? Number(it.discount) : undefined,
        unitTax: it.unit || "UN",
        quantityTax: it.quantity,
        unitTaxAmount: it.unitAmount,
        makeupTotal: true,
        taxes: taxes(it),
      }));

      const invoiceAmount = Number(invoiceTotal.toFixed(2));
      const productAmount = Number(itemsTotal.toFixed(2));
      const anonymous = model === "consumerInvoice" && form.anonymous;

      const payload: any = {
        isFinalCustomer: form.isFinalCustomer,
        operationType: form.operationType,
        purposeType: form.purposeType,
        destination:
          model === "consumerInvoice"
            ? "internal"
            : form.destination !== "auto"
              ? form.destination
              : isInterstate ? "interstate" : "internal",
        presenceType: form.presenceType,
        operationNature: form.operationNature,
        sendEmailToCustomer: form.sendEmailToCustomer && !!receiver.email && !anonymous,
        receiver: anonymous
          ? undefined
          : {
              name: receiver.name,
              federalTaxNumber: receiver.document.replace(/\D/g, ""),
              stateTaxNumber: receiver.stateRegistration || undefined,
              taxpayerType: parseInt(receiver.taxpayerType || "9"),
              email: receiver.email || undefined,
              phone: receiver.phone ? receiver.phone.replace(/\D/g, "") : undefined,
              address: {
                street: receiver.street,
                number: receiver.number,
                additionalInformation: receiver.complement || undefined,
                district: receiver.district,
                postalCode: receiver.postalCode.replace(/\D/g, ""),
                city: { code: receiver.city_code, name: receiver.city_name, state: receiver.state },
                country: receiver.country || "Brasil",
                countryCode: receiver.countryCode || "1058",
              },
            },
        items: builtItems,
        payments: [{
          method: form.paymentMethod,
          paymentType: form.paymentType,
          amount: invoiceAmount,
          installments: form.paymentType === "installment" ? parseInt(form.paymentInstallments || "1") : undefined,
        }],
        total: {
          invoiceAmount,
          productAmount,
          ...(num(form.freightAmount) > 0 ? { freightAmount: num(form.freightAmount) } : {}),
          ...(num(form.insuranceAmount) > 0 ? { insuranceAmount: num(form.insuranceAmount) } : {}),
          ...(num(form.othersAmount) > 0 ? { othersAmount: num(form.othersAmount) } : {}),
          ...(num(form.discountAmount) > 0 ? { discountAmount: num(form.discountAmount) } : {}),
        },
      };

      if (form.additionalInformation || form.fiscoInformation) {
        // Spedy espera uma string simples em additionalInformation
        payload.additionalInformation = [form.additionalInformation, form.fiscoInformation]
          .filter(Boolean)
          .join(" | ");
      }

      if (form.freightModality !== "9" || form.carrier_name || form.vehicle_plate || form.volume_quantity) {
        payload.transport = {
          freightModality: parseInt(form.freightModality || "9"),
          carrier: form.carrier_name ? {
            name: form.carrier_name,
            federalTaxNumber: form.carrier_document.replace(/\D/g, ""),
            stateRegistration: form.carrier_state_registration || undefined,
            city: form.carrier_city || undefined,
            state: form.carrier_state || undefined,
          } : undefined,
          vehicle: form.vehicle_plate ? {
            plate: form.vehicle_plate,
            state: form.vehicle_state,
            rntc: form.vehicle_rntc || undefined,
          } : undefined,
          volumes: form.volume_quantity ? [{
            quantity: parseInt(form.volume_quantity),
            species: form.volume_type || undefined,
            brand: form.volume_brand || undefined,
            numbering: form.volume_numbering || undefined,
            weight: { net: num(form.net_weight), gross: num(form.gross_weight) },
          }] : undefined,
        };
      }

      const { data: result, error } = await supabase.functions.invoke("spedy-emit-invoice", {
        body: { company_id: companyId, invoice_type: model, payload, bypass_stock_check: true },
      });
      if (error) {
        const info = await resolveSpedyInvokeError(error, "Falha ao emitir a nota na Spedy.");
        console.error("[Spedy] spedy-emit-invoice erro:", info.details ?? error);
        throw new Error(info.message);
      }
      if (result?.error || result?.ok === false) throw new Error(resolveSpedyDataError(result, "Falha ao emitir a nota na Spedy.").message);

      await supabase
        .from("sales")
        .update({
          spedy_invoice_id: result?.id ?? result?.invoice_id ?? null,
          spedy_invoice_status: result?.status ?? "enqueued",
          spedy_invoice_model: model,
        })
        .eq("id", emitSale.id);

      return result;
    },
    onSuccess: () => {
      if (emitSale) localStorage.removeItem(draftKey(emitSale.id));
      toast.success("Nota fiscal enviada para emissão!");
      queryClient.invalidateQueries({ queryKey: ["sales-sem-nf", companyId] });
      queryClient.invalidateQueries({ queryKey: ["fiscal-invoices", companyId] });
      setEmitSale(null);
    },
    onError: (e: any) => toast.error("Erro ao emitir: " + (e.message || "desconhecido")),
  });

  const attachMutation = useMutation({
    mutationFn: async () => {
      if (!attachSale) throw new Error("Venda não selecionada");
      if (!attachForm.pdf_url && !attachForm.xml_url) throw new Error("Anexe o PDF (DANFE) ou o XML da nota");
      const { data: userRes } = await supabase.auth.getUser();
      const { error } = await supabase
        .from("sales")
        .update({
          nota_fiscal_url: attachForm.pdf_url || attachForm.xml_url,
          nota_fiscal_xml_url: attachForm.xml_url || null,
          nota_fiscal_numero: attachForm.numero || null,
          nota_fiscal_chave: attachForm.chave || null,
          nota_fiscal_emitida_em: attachForm.emitida_em || null,
          nota_fiscal_anexada_em: new Date().toISOString(),
          nota_fiscal_anexada_por: userRes?.user?.id ?? null,
          nota_fiscal_observacao: attachForm.observacao || null,
        })
        .eq("id", attachSale.id);
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Nota fiscal anexada à venda!");
      queryClient.invalidateQueries({ queryKey: ["sales-sem-nf", companyId] });
      setAttachSale(null);
      setAttachForm({ numero: "", chave: "", emitida_em: format(new Date(), "yyyy-MM-dd"), pdf_url: "", xml_url: "", observacao: "" });
    },
    onError: (e: any) => toast.error("Erro ao anexar: " + (e.message || "desconhecido")),
  });

  const fmt = (v: number) => v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

  return (
    <div className="space-y-4">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold flex items-center gap-2">
            <FileWarning className="h-5 w-5 text-primary" />
            Solicitações de Nota Fiscal
          </h2>
          <p className="text-sm text-muted-foreground">
            Vendas sem nota fiscal emitida ou anexada. Emita pelo sistema (Spedy) ou anexe uma nota já emitida.
          </p>
        </div>
        <Button variant="outline" size="sm" onClick={() => refetch()} disabled={isFetching}>
          <RefreshCw className={`h-4 w-4 mr-2 ${isFetching ? "animate-spin" : ""}`} /> Atualizar
        </Button>
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <Card>
          <CardHeader className="pb-1"><CardTitle className="text-xs text-muted-foreground">Vendas pendentes</CardTitle></CardHeader>
          <CardContent className="text-2xl font-bold">{filtered.length}</CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-1"><CardTitle className="text-xs text-muted-foreground">Valor total pendente</CardTitle></CardHeader>
          <CardContent className="text-2xl font-bold">{fmt(totalPendente)}</CardContent>
        </Card>
      </div>

      <div className="relative max-w-md">
        <Search className="absolute left-0 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
        <Input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Buscar por venda, cliente ou documento..."
          className="pl-6 border-0 border-b rounded-none bg-transparent focus-visible:ring-0"
        />
      </div>

      <div className="border rounded-md">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Venda</TableHead>
              <TableHead>Data</TableHead>
              <TableHead>Cliente</TableHead>
              <TableHead>Documento</TableHead>
              <TableHead className="text-right">Total</TableHead>
              <TableHead>Status</TableHead>
              <TableHead className="text-right">Ações</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {isLoading ? (
              <TableRow><TableCell colSpan={7} className="text-center py-8"><Loader2 className="h-5 w-5 animate-spin mx-auto" /></TableCell></TableRow>
            ) : filtered.length === 0 ? (
              <TableRow><TableCell colSpan={7} className="text-center py-8 text-muted-foreground">Nenhuma venda pendente de nota fiscal</TableCell></TableRow>
            ) : filtered.map((s) => (
              <TableRow key={s.id}>
                <TableCell className="font-medium">#{s.sale_number ?? "—"}</TableCell>
                <TableCell>{format(parseISO(s.created_at), "dd/MM/yyyy", { locale: ptBR })}</TableCell>
                <TableCell>{s.customer_name || "Consumidor"}</TableCell>
                <TableCell>{s.customer_document || "—"}</TableCell>
                <TableCell className="text-right">{fmt(Number(s.total || 0))}</TableCell>
                <TableCell><Badge variant="outline">{s.status || "—"}</Badge></TableCell>
                <TableCell className="text-right space-x-2 whitespace-nowrap">
                  <Button size="sm" variant="outline" onClick={() => openEmit(s)}>
                    <Send className="h-3.5 w-3.5 mr-1" /> Emitir
                  </Button>
                  <Button size="sm" variant="ghost" onClick={() => setAttachSale(s)}>
                    <Paperclip className="h-3.5 w-3.5 mr-1" /> Anexar
                  </Button>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>

      {/* Emitir */}
      <Dialog open={!!emitSale} onOpenChange={(o) => !o && setEmitSale(null)}>
        <DialogContent className="max-w-4xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Emitir nota fiscal — Venda #{emitSale?.sale_number ?? ""}</DialogTitle>
            <DialogDescription>Dados carregados automaticamente da venda. Revise antes de emitir.</DialogDescription>
          </DialogHeader>

          {loadingSale ? (
            <div className="py-10 text-center"><Loader2 className="h-6 w-6 animate-spin mx-auto" /></div>
          ) : (
            <Tabs defaultValue="geral">
              <TabsList className="flex flex-wrap">
                <TabsTrigger value="geral">Geral</TabsTrigger>
                <TabsTrigger value="destinatario">Destinatário</TabsTrigger>
                <TabsTrigger value="itens">Itens e impostos</TabsTrigger>
                <TabsTrigger value="totais">Pagamento e totais</TabsTrigger>
                <TabsTrigger value="transporte">Transporte</TabsTrigger>
                <TabsTrigger value="obs">Observações</TabsTrigger>
              </TabsList>

              <TabsContent value="geral" className="space-y-3 pt-3">
                <div className="grid gap-3 sm:grid-cols-3">
                  <div>
                    <Label>Modelo</Label>
                    <Select value={model} onValueChange={(v: any) => setModel(v)}>
                      <SelectTrigger><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="productInvoice">NF-e (produto)</SelectItem>
                        <SelectItem value="consumerInvoice">NFC-e (consumidor)</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="sm:col-span-2">
                    <Label>Natureza da operação</Label>
                    <Input value={form.operationNature} onChange={(e) => setF({ operationNature: e.target.value })} />
                  </div>
                  <div>
                    <Label>Tipo de operação</Label>
                    <Select value={form.operationType} onValueChange={(v) => setF({ operationType: v })}>
                      <SelectTrigger><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="outgoing">Saída</SelectItem>
                        <SelectItem value="incoming">Entrada</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <div>
                    <Label>Destino da operação</Label>
                    <Select value={form.destination} onValueChange={(v) => setF({ destination: v })}>
                      <SelectTrigger><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="auto">Automático (pela UF)</SelectItem>
                        <SelectItem value="internal">Interna</SelectItem>
                        <SelectItem value="interstate">Interestadual</SelectItem>
                        <SelectItem value="international">Exterior</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <div>
                    <Label>Finalidade</Label>
                    <Select value={form.purposeType} onValueChange={(v) => setF({ purposeType: v })}>
                      <SelectTrigger><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="normal">Normal</SelectItem>
                        <SelectItem value="complementary">Complementar</SelectItem>
                        <SelectItem value="adjustment">Ajuste</SelectItem>
                        <SelectItem value="devolution">Devolução</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="sm:col-span-2">
                    <Label>Tipo de presença</Label>
                    <Select value={form.presenceType} onValueChange={(v) => setF({ presenceType: v })}>
                      <SelectTrigger><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="none">Não se aplica</SelectItem>
                        <SelectItem value="presence">Presencial</SelectItem>
                        <SelectItem value="internet">Internet</SelectItem>
                        <SelectItem value="telephone">Teleatendimento</SelectItem>
                        <SelectItem value="delivery">Entrega a domicílio</SelectItem>
                        <SelectItem value="othersNonPresenceOperation">Outros (não presencial)</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </div>

                <div className="flex flex-wrap gap-6 pt-1">
                  <label className="flex items-center gap-2 text-sm">
                    <Switch checked={form.isFinalCustomer} onCheckedChange={(v) => setF({ isFinalCustomer: v })} />
                    Consumidor final
                  </label>
                  <label className="flex items-center gap-2 text-sm">
                    <Switch checked={form.sendEmailToCustomer} onCheckedChange={(v) => setF({ sendEmailToCustomer: v })} />
                    Enviar e-mail ao cliente
                  </label>
                  {model === "consumerInvoice" && (
                    <label className="flex items-center gap-2 text-sm">
                      <Switch checked={form.anonymous} onCheckedChange={(v) => setF({ anonymous: v })} />
                      Consumidor não identificado
                    </label>
                  )}
                </div>
              </TabsContent>

              <TabsContent value="destinatario" className="pt-3">
                <div className="grid gap-3 sm:grid-cols-3">
                  <div className="sm:col-span-2"><Label>Nome / Razão social</Label>
                    <Input value={receiver.name} onChange={(e) => setReceiver({ ...receiver, name: e.target.value })} /></div>
                  <div><Label>CPF/CNPJ</Label>
                    <Input value={receiver.document} onChange={(e) => setReceiver({ ...receiver, document: e.target.value })} /></div>
                  <div><Label>Inscrição estadual</Label>
                    <Input value={receiver.stateRegistration} onChange={(e) => setReceiver({ ...receiver, stateRegistration: e.target.value })} /></div>
                  <div>
                    <Label>Indicador de IE</Label>
                    <Select value={receiver.taxpayerType} onValueChange={(v) => setReceiver({ ...receiver, taxpayerType: v })}>
                      <SelectTrigger><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="1">1 - Contribuinte ICMS</SelectItem>
                        <SelectItem value="2">2 - Isento de IE</SelectItem>
                        <SelectItem value="9">9 - Não contribuinte</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <div><Label>E-mail</Label>
                    <Input value={receiver.email} onChange={(e) => setReceiver({ ...receiver, email: e.target.value })} /></div>
                  <div><Label>Telefone</Label>
                    <Input value={receiver.phone} onChange={(e) => setReceiver({ ...receiver, phone: e.target.value })} /></div>
                  <div className="sm:col-span-2"><Label>Logradouro</Label>
                    <Input value={receiver.street} onChange={(e) => setReceiver({ ...receiver, street: e.target.value })} /></div>
                  <div><Label>Número</Label>
                    <Input value={receiver.number} onChange={(e) => setReceiver({ ...receiver, number: e.target.value })} /></div>
                  <div><Label>Complemento</Label>
                    <Input value={receiver.complement} onChange={(e) => setReceiver({ ...receiver, complement: e.target.value })} /></div>
                  <div><Label>Bairro</Label>
                    <Input value={receiver.district} onChange={(e) => setReceiver({ ...receiver, district: e.target.value })} /></div>
                  <div><Label>CEP</Label>
                    <Input value={receiver.postalCode} onChange={(e) => setReceiver({ ...receiver, postalCode: e.target.value })} /></div>
                  <div><Label>Cidade</Label>
                    <Input value={receiver.city_name} onChange={(e) => setReceiver({ ...receiver, city_name: e.target.value })} /></div>
                  <div><Label>Cód. IBGE cidade</Label>
                    <Input value={receiver.city_code} onChange={(e) => setReceiver({ ...receiver, city_code: e.target.value })} /></div>
                  <div><Label>UF</Label>
                    <Input value={receiver.state} maxLength={2}
                      onChange={(e) => setReceiver({ ...receiver, state: e.target.value.toUpperCase() })} /></div>
                  <div><Label>País</Label>
                    <Input value={receiver.country} onChange={(e) => setReceiver({ ...receiver, country: e.target.value })} /></div>
                  <div><Label>Cód. do país</Label>
                    <Input value={receiver.countryCode} onChange={(e) => setReceiver({ ...receiver, countryCode: e.target.value })} /></div>
                </div>
              </TabsContent>

              <TabsContent value="itens" className="pt-3">
                <h4 className="text-sm font-semibold mb-2 flex items-center gap-2">
                  <Package className="h-4 w-4" /> Itens da venda
                </h4>
                <div className="border rounded-md overflow-x-auto">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Código</TableHead>
                        <TableHead>Descrição</TableHead>
                        <TableHead className="w-28">NCM</TableHead>
                        <TableHead className="w-24">CEST</TableHead>
                        <TableHead className="w-32">EAN/GTIN</TableHead>
                        <TableHead className="w-24">CFOP</TableHead>
                        <TableHead className="w-20">Un.</TableHead>
                        <TableHead className="w-20">Qtd</TableHead>
                        <TableHead className="w-28">Vlr unit.</TableHead>
                        <TableHead className="w-24">Desc. R$</TableHead>
                        <TableHead className="w-24">Origem</TableHead>
                        <TableHead className="w-24">CST/CSOSN</TableHead>
                        <TableHead className="w-20">PIS</TableHead>
                        <TableHead className="w-20">COFINS</TableHead>
                        <TableHead className="text-right w-28">Total</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {items.map((it, idx) => (
                        <TableRow key={idx}>
                          <TableCell><Input className="h-8" value={it.code} onChange={(e) => updateItem(idx, { code: e.target.value })} /></TableCell>
                          <TableCell><Input className="h-8 min-w-[200px]" value={it.description} onChange={(e) => updateItem(idx, { description: e.target.value })} /></TableCell>
                          <TableCell><Input className="h-8" value={it.ncm} onChange={(e) => updateItem(idx, { ncm: e.target.value })} /></TableCell>
                          <TableCell><Input className="h-8" value={it.cest} onChange={(e) => updateItem(idx, { cest: e.target.value })} /></TableCell>
                          <TableCell><Input className="h-8" value={it.ean} onChange={(e) => updateItem(idx, { ean: e.target.value })} /></TableCell>
                          <TableCell><Input className="h-8" value={it.cfop} onChange={(e) => updateItem(idx, { cfop: e.target.value })} /></TableCell>
                          <TableCell><Input className="h-8" value={it.unit} onChange={(e) => updateItem(idx, { unit: e.target.value })} /></TableCell>
                          <TableCell><Input className="h-8" type="number" value={it.quantity} onChange={(e) => updateItem(idx, { quantity: parseFloat(e.target.value) || 0 })} /></TableCell>
                          <TableCell><Input className="h-8" type="number" step="0.01" value={it.unitAmount} onChange={(e) => updateItem(idx, { unitAmount: parseFloat(e.target.value) || 0 })} /></TableCell>
                          <TableCell><Input className="h-8" type="number" step="0.01" value={it.discount} onChange={(e) => updateItem(idx, { discount: parseFloat(e.target.value) || 0 })} /></TableCell>
                          <TableCell><Input className="h-8" placeholder="0" value={it.origin} onChange={(e) => updateItem(idx, { origin: e.target.value })} /></TableCell>
                          <TableCell><Input className="h-8" placeholder="padrão" value={it.taxCode} onChange={(e) => updateItem(idx, { taxCode: e.target.value })} /></TableCell>
                          <TableCell><Input className="h-8" placeholder="padrão" value={it.pisCst} onChange={(e) => updateItem(idx, { pisCst: e.target.value })} /></TableCell>
                          <TableCell><Input className="h-8" placeholder="padrão" value={it.cofinsCst} onChange={(e) => updateItem(idx, { cofinsCst: e.target.value })} /></TableCell>
                          <TableCell className="text-right">{fmt(it.quantity * it.unitAmount - (Number(it.discount) || 0))}</TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
                <p className="text-xs text-muted-foreground mt-2">
                  Campos vazios de origem, CST/CSOSN, PIS e COFINS usam os padrões definidos em Configurações &gt; Fiscal.
                </p>
                <div className="flex justify-end mt-2 text-sm font-semibold">Total dos produtos: {fmt(itemsTotal)}</div>
              </TabsContent>

              <TabsContent value="totais" className="space-y-3 pt-3">
                <div className="grid gap-3 sm:grid-cols-3">
                  <div>
                    <Label>Forma de pagamento</Label>
                    <Select value={form.paymentMethod} onValueChange={(v) => setF({ paymentMethod: v })}>
                      <SelectTrigger><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="cash">Dinheiro</SelectItem>
                        <SelectItem value="check">Cheque</SelectItem>
                        <SelectItem value="creditCard">Cartão de crédito</SelectItem>
                        <SelectItem value="debitCard">Cartão de débito</SelectItem>
                        <SelectItem value="storeCredit">Crédito loja</SelectItem>
                        <SelectItem value="foodVoucher">Vale alimentação</SelectItem>
                        <SelectItem value="bankSlip">Boleto bancário</SelectItem>
                        <SelectItem value="bankDeposit">Depósito bancário</SelectItem>
                        <SelectItem value="pix">PIX</SelectItem>
                        <SelectItem value="bankTransfer">Transferência</SelectItem>
                        <SelectItem value="withoutPayment">Sem pagamento</SelectItem>
                        <SelectItem value="others">Outros</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <div>
                    <Label>Condição</Label>
                    <Select value={form.paymentType} onValueChange={(v) => setF({ paymentType: v })}>
                      <SelectTrigger><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="cash">À vista</SelectItem>
                        <SelectItem value="installment">A prazo</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <div>
                    <Label>Parcelas</Label>
                    <Input type="number" min={1} value={form.paymentInstallments}
                      disabled={form.paymentType !== "installment"}
                      onChange={(e) => setF({ paymentInstallments: e.target.value })} />
                  </div>
                  <div><Label>Frete (R$)</Label>
                    <Input type="number" step="0.01" value={form.freightAmount} onChange={(e) => setF({ freightAmount: e.target.value })} /></div>
                  <div><Label>Seguro (R$)</Label>
                    <Input type="number" step="0.01" value={form.insuranceAmount} onChange={(e) => setF({ insuranceAmount: e.target.value })} /></div>
                  <div><Label>Outras despesas (R$)</Label>
                    <Input type="number" step="0.01" value={form.othersAmount} onChange={(e) => setF({ othersAmount: e.target.value })} /></div>
                  <div><Label>Desconto total (R$)</Label>
                    <Input type="number" step="0.01" value={form.discountAmount} onChange={(e) => setF({ discountAmount: e.target.value })} /></div>
                </div>
                <div className="flex justify-end gap-6 text-sm">
                  <span className="text-muted-foreground">Produtos: {fmt(itemsTotal)}</span>
                  <span className="font-semibold">Total da nota: {fmt(invoiceTotal)}</span>
                </div>
              </TabsContent>

              <TabsContent value="transporte" className="space-y-3 pt-3">
                <div className="grid gap-3 sm:grid-cols-3">
                  <div className="sm:col-span-3">
                    <Label>Modalidade do frete</Label>
                    <Select value={form.freightModality} onValueChange={(v) => setF({ freightModality: v })}>
                      <SelectTrigger><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="0">0 - Por conta do emitente (CIF)</SelectItem>
                        <SelectItem value="1">1 - Por conta do destinatário (FOB)</SelectItem>
                        <SelectItem value="2">2 - Por conta de terceiros</SelectItem>
                        <SelectItem value="3">3 - Transporte próprio por conta do emitente</SelectItem>
                        <SelectItem value="4">4 - Transporte próprio por conta do destinatário</SelectItem>
                        <SelectItem value="9">9 - Sem frete</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <div><Label>Transportadora</Label>
                    <Input value={form.carrier_name} onChange={(e) => setF({ carrier_name: e.target.value })} /></div>
                  <div><Label>CNPJ/CPF transportadora</Label>
                    <Input value={form.carrier_document} onChange={(e) => setF({ carrier_document: e.target.value })} /></div>
                  <div><Label>IE transportadora</Label>
                    <Input value={form.carrier_state_registration} onChange={(e) => setF({ carrier_state_registration: e.target.value })} /></div>
                  <div><Label>Cidade transportadora</Label>
                    <Input value={form.carrier_city} onChange={(e) => setF({ carrier_city: e.target.value })} /></div>
                  <div><Label>UF transportadora</Label>
                    <Input maxLength={2} value={form.carrier_state} onChange={(e) => setF({ carrier_state: e.target.value.toUpperCase() })} /></div>
                  <div><Label>Placa do veículo</Label>
                    <Input value={form.vehicle_plate} onChange={(e) => setF({ vehicle_plate: e.target.value.toUpperCase() })} /></div>
                  <div><Label>UF do veículo</Label>
                    <Input maxLength={2} value={form.vehicle_state} onChange={(e) => setF({ vehicle_state: e.target.value.toUpperCase() })} /></div>
                  <div><Label>RNTC</Label>
                    <Input value={form.vehicle_rntc} onChange={(e) => setF({ vehicle_rntc: e.target.value })} /></div>
                  <div><Label>Qtd. volumes</Label>
                    <Input type="number" value={form.volume_quantity} onChange={(e) => setF({ volume_quantity: e.target.value })} /></div>
                  <div><Label>Espécie</Label>
                    <Input value={form.volume_type} onChange={(e) => setF({ volume_type: e.target.value })} /></div>
                  <div><Label>Marca</Label>
                    <Input value={form.volume_brand} onChange={(e) => setF({ volume_brand: e.target.value })} /></div>
                  <div><Label>Numeração</Label>
                    <Input value={form.volume_numbering} onChange={(e) => setF({ volume_numbering: e.target.value })} /></div>
                  <div><Label>Peso líquido (kg)</Label>
                    <Input type="number" step="0.001" value={form.net_weight} onChange={(e) => setF({ net_weight: e.target.value })} /></div>
                  <div><Label>Peso bruto (kg)</Label>
                    <Input type="number" step="0.001" value={form.gross_weight} onChange={(e) => setF({ gross_weight: e.target.value })} /></div>
                </div>
              </TabsContent>

              <TabsContent value="obs" className="space-y-3 pt-3">
                <div>
                  <Label>Informações complementares (contribuinte)</Label>
                  <Textarea value={form.additionalInformation} rows={3}
                    onChange={(e) => setF({ additionalInformation: e.target.value })} />
                </div>
                <div>
                  <Label>Informações de interesse do fisco</Label>
                  <Textarea value={form.fiscoInformation} rows={2}
                    onChange={(e) => setF({ fiscoInformation: e.target.value })} />
                </div>
              </TabsContent>
            </Tabs>
          )}

          <DialogFooter className="gap-2 sm:justify-between">
            <div className="flex gap-2">
              <Button type="button" variant="secondary" onClick={saveDraft}>
                <Save className="h-4 w-4 mr-2" /> Salvar rascunho
              </Button>
              <Button type="button" variant="ghost" onClick={discardDraft}>Descartar rascunho</Button>
            </div>
            <div className="flex gap-2">
            <Button variant="outline" onClick={() => setEmitSale(null)}>Cancelar</Button>
            <Button onClick={() => emitMutation.mutate()} disabled={emitMutation.isPending || loadingSale}>
              {emitMutation.isPending ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : <Send className="h-4 w-4 mr-2" />}
              Emitir nota
            </Button>
            </div>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Anexar */}
      <Dialog open={!!attachSale} onOpenChange={(o) => !o && setAttachSale(null)}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>Anexar nota fiscal — Venda #{attachSale?.sale_number ?? ""}</DialogTitle>
            <DialogDescription>Para notas já emitidas fora do sistema.</DialogDescription>
          </DialogHeader>

          <div className="space-y-3">
            <div className="grid grid-cols-2 gap-3">
              <div><Label>Número da nota</Label>
                <Input value={attachForm.numero} onChange={(e) => setAttachForm({ ...attachForm, numero: e.target.value })} /></div>
              <div><Label>Data de emissão</Label>
                <Input type="date" value={attachForm.emitida_em} onChange={(e) => setAttachForm({ ...attachForm, emitida_em: e.target.value })} /></div>
            </div>
            <div><Label>Chave de acesso</Label>
              <Input value={attachForm.chave} onChange={(e) => setAttachForm({ ...attachForm, chave: e.target.value })} /></div>

            <div className="space-y-2">
              <Label>Arquivos</Label>
              <div className="flex flex-wrap gap-2">
                <FileUploadButton
                  companyId={companyId}
                  subfolder="notas-vendas/pdf"
                  bucket="fiscal-documents"
                  accept=".pdf"
                  label={attachForm.pdf_url ? "PDF anexado ✓" : "Upload do PDF (DANFE)"}
                  onUploaded={(url) => setAttachForm((f) => ({ ...f, pdf_url: url }))}
                />
                <FileUploadButton
                  companyId={companyId}
                  subfolder="notas-vendas/xml"
                  bucket="fiscal-documents"
                  accept=".xml"
                  label={attachForm.xml_url ? "XML anexado ✓" : "Upload do XML"}
                  onUploaded={(url) => setAttachForm((f) => ({ ...f, xml_url: url }))}
                />
              </div>
            </div>

            <div><Label>Observação</Label>
              <Textarea rows={2} value={attachForm.observacao} onChange={(e) => setAttachForm({ ...attachForm, observacao: e.target.value })} /></div>
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => setAttachSale(null)}>Cancelar</Button>
            <Button onClick={() => attachMutation.mutate()} disabled={attachMutation.isPending}>
              {attachMutation.isPending ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : <Paperclip className="h-4 w-4 mr-2" />}
              Salvar nota
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
