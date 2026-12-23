import { useEffect, useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Separator } from "@/components/ui/separator";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command";
import { AlertCircle, Check, ChevronsUpDown, Loader2, Receipt, UserPlus } from "lucide-react";
import { cn } from "@/lib/utils";
import { toast } from "sonner";
import { TomadorFormDialog } from "@/components/cliente/TomadorFormDialog";
import { useServiceFiscalScenarios } from "@/hooks/useServiceFiscalScenarios";
import { BASE_MODES, computeScenarioTaxes } from "@/lib/fiscal/serviceScenario";
import {
  TAXATION_TYPES,
  TAX_LOCATIONS,
  useServiceCatalog,
  useServiceInvoiceEmission,
  useServiceInvoiceCityCapability,
  useServiceInvoiceSettings,
  type EmitServiceInvoiceInput,
} from "@/hooks/useServiceInvoices";

interface Tomador {
  id: string;
  nome: string;
  cpf_cnpj: string;
  endereco_rua?: string;
  endereco_numero?: string;
  endereco_complemento?: string;
  endereco_bairro?: string;
  endereco_cidade?: string;
  endereco_uf?: string;
  endereco_cep?: string;
  endereco_codigo_ibge?: string;
  codigo_municipio_ibge?: string;
  email?: string;
  telefone?: string;
  inscricao_municipal?: string;
  inscricao_estadual?: string;
  descricao_servico_padrao?: string;
  valor_servico_padrao?: number;
}

export interface ServiceInvoicePrefill {
  description?: string;
  amount?: number;
  origin_type?: EmitServiceInvoiceInput["origin_type"];
  origin_id?: string | null;
  customer_id?: string | null;
  additional_information?: string;
  items?: unknown;
  receiver?: Partial<EmitServiceInvoiceInput["receiver"]>;
  service_catalog_id?: string | null;
  federal_service_code?: string | null;
  city_service_code?: string | null;
  national_taxation_code?: string | null;
  cnae_code?: string | null;
  taxation_type?: string;
  tax_location?: string;
  iss_rate?: number;
  deductions_amount?: number;
  discount_unconditioned?: number;
  rates?: Partial<EmitServiceInvoiceInput["rates"]>;
  withheld?: Partial<EmitServiceInvoiceInput["withheld"]>;
  /** Rascunho salvo anteriormente (fiscal_invoices.id com status = draft) */
  draft_id?: string | null;
  /** Conteúdo completo do rascunho para reabrir o formulário */
  draft_payload?: EmitServiceInvoiceInput | null;
}

interface Props {
  companyId: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  prefill?: ServiceInvoicePrefill;
  onEmitted?: (result: any) => void;
}

const brl = (n: number) =>
  n.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

const labelOf = (list: readonly { value: string; label: string }[], value: string) =>
  list.find((i) => i.value === value)?.label ?? value ?? "—";

const Row = ({ label, value, strong }: { label: string; value: string; strong?: boolean }) => (
  <>
    <span>{label}</span>
    <span className={cn("text-right", strong && "font-medium")}>{value}</span>
  </>
);

const emptyReceiver = {
  name: "", document: "", email: "", phone: "", state_tax_number: "", city_tax_number: "",
  street: "", number: "", complement: "", district: "", postal_code: "",
  city_code: "", city_name: "", state: "",
};

export default function EmitServiceInvoiceDialog({ companyId, open, onOpenChange, prefill, onEmitted }: Props) {
  const { services } = useServiceCatalog(companyId, true);
  const { settings } = useServiceInvoiceSettings(companyId);
  const { data: cityCapability } = useServiceInvoiceCityCapability(companyId, settings?.city_code, open);
  const { emit, saveDraft, discardDraft } = useServiceInvoiceEmission(companyId);

  const [draftId, setDraftId] = useState<string | null>(null);
  // Ambiente da nota: produção (vai ao órgão) ou homologação (fica como rascunho)
  const [environment, setEnvironment] = useState<"production" | "homologation">("production");
  const [serviceId, setServiceId] = useState<string>("");
  const [description, setDescription] = useState("");
  const [amount, setAmount] = useState("");
  const [additional, setAdditional] = useState("");
  const [receiver, setReceiver] = useState({ ...emptyReceiver });
  const [federalCode, setFederalCode] = useState("");
  const [cityCode, setCityCode] = useState("");
  const [cnae, setCnae] = useState("");
  const [taxationType, setTaxationType] = useState("taxationInMunicipality");
  const [taxLocation, setTaxLocation] = useState("companyMunicipality");
  const [issRate, setIssRate] = useState("0");
  const [deductions, setDeductions] = useState("0");
  const [discount, setDiscount] = useState("0");
  const [rates, setRates] = useState({ ir: "0", pis: "0", cofins: "0", csll: "0", inss: "0" });
  const [withheld, setWithheld] = useState({ iss: false, ir: false, pis: false, cofins: false, csll: false, inss: false });
  const [sendEmail, setSendEmail] = useState(true);
  const [tomadorId, setTomadorId] = useState<string>("manual");
  const [tomadorPopoverOpen, setTomadorPopoverOpen] = useState(false);
  const [tomadorFormOpen, setTomadorFormOpen] = useState(false);
  const [confirmCloseOpen, setConfirmCloseOpen] = useState(false);
  // Campos complementares previstos na NFS-e (intermediário, obra/evento, imóvel etc.)
  const [others, setOthers] = useState("0");
  const [received, setReceived] = useState("0");
  const [batchNumber, setBatchNumber] = useState("");
  const [simplesAnnex, setSimplesAnnex] = useState("");
  const [intermediary, setIntermediary] = useState({
    name: "", document: "", email: "", phone: "", state_tax_number: "", city_tax_number: "",
  });
  const [national, setNational] = useState({
    municipal_benefit_type: "", municipal_benefit_identification: "",
    construction_code: "", construction_cib: "", construction_tax_number: "",
    event_name: "", event_identifier: "", event_start: "", event_end: "",
  });
  const [ibsProperty, setIbsProperty] = useState({ fiscal_property_tax_number: "", cib_code: "" });
  const [ibsOperationType, setIbsOperationType] = useState("");
  const [ibsGovEntity, setIbsGovEntity] = useState("");


  // Tomadores cadastrados da empresa (usuários internos têm acesso via RLS)
  const { data: tomadores } = useQuery({
    queryKey: ["tomadores", companyId],
    enabled: !!companyId && open,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("tomadores")
        .select("*")
        .eq("company_id", companyId)
        .eq("ativo", true)
        .order("nome");
      if (error) throw error;
      return data as unknown as Tomador[];
    },
  });

  const applyTomador = (t: Tomador) => {
    setTomadorId(t.id);
    setReceiver({
      name: t.nome ?? "",
      document: t.cpf_cnpj ?? "",
      email: t.email ?? "",
      phone: t.telefone ?? "",
      city_tax_number: t.inscricao_municipal ?? "",
      state_tax_number: t.inscricao_estadual ?? "",
      street: t.endereco_rua ?? "",
      number: t.endereco_numero ?? "",
      complement: t.endereco_complemento ?? "",
      district: t.endereco_bairro ?? "",
      postal_code: t.endereco_cep ?? "",
      city_code: t.endereco_codigo_ibge ?? t.codigo_municipio_ibge ?? "",
      city_name: t.endereco_cidade ?? "",
      state: t.endereco_uf ?? "",
    });
    // Sugere descrição/valor padrão do tomador quando os campos estão vazios
    if (t.descricao_servico_padrao && !description.trim()) setDescription(t.descricao_servico_padrao);
    if (t.valor_servico_padrao && !amount) setAmount(String(t.valor_servico_padrao));
  };

  // Quando um tomador recém-cadastrado aparece na lista, aplica seus dados automaticamente
  useEffect(() => {
    if (tomadorId === "manual" || !tomadores) return;
    const t = tomadores.find((x) => x.id === tomadorId);
    if (t && !receiver.name.trim()) applyTomador(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tomadores, tomadorId]);


  // Aplica prefill e padrões da empresa ao abrir
  useEffect(() => {
    if (!open) return;
    setServiceId(prefill?.service_catalog_id ?? "");
    setTomadorId(prefill?.customer_id ?? "manual");
    setTomadorFormOpen(false);
    setTomadorPopoverOpen(false);
    setDescription(prefill?.description ?? "");
    setAmount(prefill?.amount != null ? String(prefill.amount) : "");
    setAdditional(prefill?.additional_information ?? "");
    setReceiver({ ...emptyReceiver, ...(prefill?.receiver as any ?? {}), ...((prefill?.receiver as any)?.address ?? {}) });
    setFederalCode(prefill?.federal_service_code ?? settings?.default_federal_service_code ?? "");
    setCityCode(prefill?.national_taxation_code ?? prefill?.city_service_code ?? settings?.default_city_service_code ?? settings?.default_national_taxation_code ?? "");
    setCnae(prefill?.cnae_code ?? settings?.default_cnae_code ?? "");
    setTaxationType(prefill?.taxation_type ?? settings?.default_taxation_type ?? "taxationInMunicipality");
    setTaxLocation(prefill?.tax_location ?? settings?.default_tax_location ?? "companyMunicipality");
    setIssRate(String(prefill?.iss_rate ?? settings?.default_iss_rate ?? 0));
    setDeductions(String(prefill?.deductions_amount ?? 0));
    setDiscount(String(prefill?.discount_unconditioned ?? 0));
    setRates({
      ir: String(prefill?.rates?.ir ?? 0), pis: String(prefill?.rates?.pis ?? 0),
      cofins: String(prefill?.rates?.cofins ?? 0), csll: String(prefill?.rates?.csll ?? 0),
      inss: String(prefill?.rates?.inss ?? 0),
    });
    setWithheld({
      iss: prefill?.withheld?.iss ?? false, ir: prefill?.withheld?.ir ?? false,
      pis: prefill?.withheld?.pis ?? false, cofins: prefill?.withheld?.cofins ?? false,
      csll: prefill?.withheld?.csll ?? false, inss: prefill?.withheld?.inss ?? false,
    });
    setSendEmail(settings?.send_email_to_customer ?? true);
    setDraftId(prefill?.draft_id ?? null);
    setEnvironment(prefill?.draft_payload?.environment === "homologation" ? "homologation" : "production");

    // Reabre um rascunho salvo com todos os campos preenchidos
    const dp = prefill?.draft_payload;
    if (dp) {
      if (dp.description != null) setDescription(dp.description);
      if (dp.amount != null) setAmount(String(dp.amount));
      if (dp.additional_information != null) setAdditional(dp.additional_information);
      if (dp.service_catalog_id != null) setServiceId(dp.service_catalog_id);
      if (dp.federal_service_code != null) setFederalCode(dp.federal_service_code);
      if (dp.national_taxation_code != null) setCityCode(dp.national_taxation_code);
      if (dp.cnae_code != null) setCnae(dp.cnae_code);
      if (dp.taxation_type) setTaxationType(dp.taxation_type);
      if (dp.tax_location) setTaxLocation(dp.tax_location);
      if (dp.iss_rate != null) setIssRate(String(dp.iss_rate));
      if (dp.deductions_amount != null) setDeductions(String(dp.deductions_amount));
      if (dp.discount_unconditioned != null) setDiscount(String(dp.discount_unconditioned));
      if (dp.rates) {
        setRates({
          ir: String(dp.rates.ir ?? 0), pis: String(dp.rates.pis ?? 0),
          cofins: String(dp.rates.cofins ?? 0), csll: String(dp.rates.csll ?? 0),
          inss: String(dp.rates.inss ?? 0),
        });
      }
      if (dp.withheld) {
        setWithheld({
          iss: !!dp.withheld.iss, ir: !!dp.withheld.ir, pis: !!dp.withheld.pis,
          cofins: !!dp.withheld.cofins, csll: !!dp.withheld.csll, inss: !!dp.withheld.inss,
        });
      }
      if (dp.receiver) {
        const r: any = dp.receiver;
        setReceiver({
          ...emptyReceiver,
          name: r.name ?? "", document: r.document ?? "", email: r.email ?? "", phone: r.phone ?? "",
          state_tax_number: r.state_tax_number ?? "", city_tax_number: r.city_tax_number ?? "",
          street: r.address?.street ?? "", number: r.address?.number ?? "",
          complement: r.address?.complement ?? "", district: r.address?.district ?? "",
          postal_code: r.address?.postal_code ?? "", city_code: String(r.address?.city_code ?? ""),
          city_name: r.address?.city_name ?? "", state: r.address?.state ?? "",
        });
      }
      if (dp.customer_id) setTomadorId(dp.customer_id);
      if (dp.send_email != null) setSendEmail(dp.send_email);
    }
  }, [open, prefill, settings]);

  const applyService = (id: string) => {
    setServiceId(id);
    const service = services.find((s) => s.id === id);
    if (!service) return;
    if (service.default_description) setDescription(service.default_description);
    if (service.suggested_amount && !amount) setAmount(String(service.suggested_amount));
    setFederalCode(service.federal_service_code ?? "");
    setCityCode(service.city_service_code ?? "");
    setCnae(service.cnae_code ?? "");
    setTaxationType(service.taxation_type);
    setTaxLocation(service.tax_location);
    setIssRate(String(service.iss_rate ?? 0));
    setRates({
      ir: String(service.ir_rate ?? 0), pis: String(service.pis_rate ?? 0),
      cofins: String(service.cofins_rate ?? 0), csll: String(service.csll_rate ?? 0),
      inss: String(service.inss_rate ?? 0),
    });
    setWithheld({
      iss: service.iss_withheld, ir: service.ir_withheld, pis: service.pis_withheld,
      cofins: service.cofins_withheld, csll: service.csll_withheld, inss: service.inss_withheld,
    });
  };

  const selectedService = useMemo(
    () => services.find((service) => service.id === serviceId) ?? null,
    [services, serviceId],
  );

  // Cenário fiscal vinculado ao serviço: é ele que define os tributos da nota.
  const { scenarios } = useServiceFiscalScenarios(companyId);
  const selectedScenario = useMemo(() => {
    const id = (selectedService as any)?.service_fiscal_scenario_id;
    return (id && scenarios.find((s) => s.id === id)) || null;
  }, [selectedService, scenarios]);

  const receiverIsCompany = receiver.document.replace(/\D/g, "").length === 14;

  const scenarioPreview = useMemo(() => {
    if (!selectedScenario) return null;
    return computeScenarioTaxes(selectedScenario, {
      amount: parseFloat(amount) || 0,
      deductions: deductions === "" ? undefined : (parseFloat(deductions) || 0),
      discount: parseFloat(discount) || 0,
      receiverIsCompany,
    });
  }, [selectedScenario, amount, deductions, discount, receiverIsCompany]);

  const taxReformUnsupported = !!scenarioPreview?.ibsCbs
    && cityCapability?.provider?.options?.supportsTaxReform === false;

  const totals = useMemo(() => {
    const gross = parseFloat(amount) || 0;
    const ded = parseFloat(deductions) || 0;
    const disc = parseFloat(discount) || 0;

    if (scenarioPreview) {
      const r = scenarioPreview.retentions;
      const retained = r.ir.amount + r.csll.amount + r.pis.amount + r.cofins.amount + r.inss.amount
        + (scenarioPreview.iss.withheld ? scenarioPreview.iss.amount : 0);
      return {
        gross,
        base: scenarioPreview.iss.base,
        iss: scenarioPreview.iss.amount,
        retained,
        net: Math.max(gross - disc - retained, 0),
      };
    }

    const base = Math.max(gross - ded - disc, 0);
    const rate = parseFloat(issRate) || 0;
    const iss = (base * rate) / 100;
    const retained = (Object.keys(rates) as Array<keyof typeof rates>).reduce((acc, key) => {
      const value = (gross * (parseFloat(rates[key]) || 0)) / 100;
      return acc + (withheld[key] ? value : 0);
    }, 0) + (withheld.iss ? iss : 0);
    return { gross, base, iss, retained, net: Math.max(gross - disc - retained, 0) };
  }, [amount, deductions, discount, issRate, rates, withheld, scenarioPreview]);

  // Mantém a prévia sincronizada quando o catálogo é atualizado enquanto o
  // diálogo está aberto. O servidor ainda confirma os valores atuais ao emitir.
  useEffect(() => {
    if (!open || !selectedService) return;
    setFederalCode(selectedService.federal_service_code ?? settings?.default_federal_service_code ?? "");
    setCityCode(selectedService.national_taxation_code ?? settings?.default_national_taxation_code ?? "");
    setCnae(selectedService.cnae_code ?? settings?.default_cnae_code ?? "");
  }, [open, selectedService, settings]);

  const canEmit = description.trim().length > 0 && totals.gross > 0
    && receiver.name.trim().length > 0 && receiver.document.replace(/\D/g, "").length >= 11;

  const buildPayload = (): EmitServiceInvoiceInput => ({
      environment,
      description: description.trim(),
      amount: totals.gross,
      additional_information: additional || undefined,
      send_email: sendEmail,
      service_catalog_id: serviceId || null,
      // Com serviço selecionado, a edge function relê o catálogo no momento da
      // emissão; valores do formulário só são usados em uma nota avulsa.
      federal_service_code: serviceId ? null : (federalCode || null),
      city_service_code: null,
      national_taxation_code: serviceId ? null : (cityCode || null),
      cnae_code: serviceId ? null : (cnae || null),
      taxation_type: scenarioPreview ? scenarioPreview.iss.taxation_type : taxationType,
      tax_location: scenarioPreview ? scenarioPreview.iss.tax_location : taxLocation,
      iss_rate: scenarioPreview ? scenarioPreview.iss.rate : (parseFloat(issRate) || 0),
      iss_base: totals.base,
      iss_amount: totals.iss,
      deductions_amount: parseFloat(deductions) || 0,
      discount_unconditioned: parseFloat(discount) || 0,
      net_amount: totals.net,
      rates: scenarioPreview
        ? {
          ir: scenarioPreview.retentions.ir.rate, pis: scenarioPreview.retentions.pis.rate,
          cofins: scenarioPreview.retentions.cofins.rate, csll: scenarioPreview.retentions.csll.rate,
          inss: scenarioPreview.retentions.inss.rate,
        }
        : {
          ir: parseFloat(rates.ir) || 0, pis: parseFloat(rates.pis) || 0,
          cofins: parseFloat(rates.cofins) || 0, csll: parseFloat(rates.csll) || 0,
          inss: parseFloat(rates.inss) || 0,
        },
      withheld: scenarioPreview
        ? {
          iss: scenarioPreview.iss.withheld, ir: scenarioPreview.retentions.ir.withheld,
          pis: scenarioPreview.retentions.pis.withheld, cofins: scenarioPreview.retentions.cofins.withheld,
          csll: scenarioPreview.retentions.csll.withheld, inss: scenarioPreview.retentions.inss.withheld,
        }
        : withheld,
      customer_id: tomadorId !== "manual" ? tomadorId : (prefill?.customer_id ?? null),
      origin_type: prefill?.origin_type ?? "avulsa",
      origin_id: prefill?.origin_id ?? null,
      items: prefill?.items ?? null,
      others_amount: parseFloat(others) || 0,
      received_amount: parseFloat(received) || 0,
      batch_number: batchNumber ? parseInt(batchNumber, 10) : null,
      simples_nacional_annex: simplesAnnex || null,
      intermediary: intermediary.name.trim() && intermediary.document.replace(/\D/g, "").length >= 11
        ? intermediary
        : null,
      national: Object.values(national).some((v) => v.trim()) ? national : null,
      ibs_cbs: (ibsOperationType || ibsGovEntity || ibsProperty.fiscal_property_tax_number || ibsProperty.cib_code)
        ? {
          operation_type: ibsOperationType || undefined,
          government_entity_type: ibsGovEntity || undefined,
          property: (ibsProperty.fiscal_property_tax_number || ibsProperty.cib_code) ? ibsProperty : undefined,
        }
        : null,

      receiver: {
        name: receiver.name,
        document: receiver.document,
        email: receiver.email || undefined,
        phone: receiver.phone || undefined,
        state_tax_number: receiver.state_tax_number || undefined,
        city_tax_number: receiver.city_tax_number || undefined,
        address: receiver.street
          ? {
            street: receiver.street, number: receiver.number, complement: receiver.complement,
            district: receiver.district, postal_code: receiver.postal_code,
            city_code: receiver.city_code, city_name: receiver.city_name, state: receiver.state,
          }
          : undefined,
      },
  });

  const handleEmit = async () => {
    const payload = buildPayload();
    // Em homologação a nota NÃO é enviada ao órgão: fica registrada como rascunho
    if (environment === "homologation") {
      const id = await saveDraft.mutateAsync({ id: draftId, payload: { ...payload, environment: "homologation" } });
      setDraftId(id);
      toast.success("Nota de homologação salva como rascunho. Nada foi enviado à prefeitura/SEFAZ.");
      onOpenChange(false);
      return;
    }
    const result = await emit.mutateAsync(payload);
    // Se a nota veio de um rascunho, o rascunho deixa de existir
    if (draftId) {
      try { await discardDraft.mutateAsync(draftId); } catch { /* rascunho pode ficar para trás sem bloquear */ }
      setDraftId(null);
    }
    onEmitted?.(result);
    if (result?.status !== "rejected") onOpenChange(false);
  };

  const canSaveDraft = description.trim().length > 0 || totals.gross > 0 || receiver.name.trim().length > 0;

  const handleSaveDraft = async () => {
    const payload = buildPayload();
    const id = await saveDraft.mutateAsync({ id: draftId, payload });
    setDraftId(id);
    onOpenChange(false);
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next) {
          setConfirmCloseOpen(true);
          return;
        }
        onOpenChange(next);
      }}
    >
      <DialogContent
        className="max-w-3xl max-h-[92vh] overflow-y-auto"
        onPointerDownOutside={(e) => e.preventDefault()}
        onInteractOutside={(e) => e.preventDefault()}
      >
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Receipt className="h-5 w-5" /> Emitir NFS-e
          </DialogTitle>
          <DialogDescription>
            Nota fiscal de serviço eletrônica emitida direto pelo sistema via Spedy.
          </DialogDescription>
        </DialogHeader>

        <div className="flex flex-col gap-2 rounded-lg border bg-muted/40 p-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="text-sm font-medium">Ambiente de emissão</p>
            <p className="text-xs text-muted-foreground">
              {environment === "homologation"
                ? "Homologação: a nota é salva como rascunho e nada é enviado à prefeitura/SEFAZ."
                : "Produção: a nota é enviada ao órgão emissor e passa a valer."}
            </p>
          </div>
          <Select
            value={environment}
            onValueChange={(v) => setEnvironment(v as "production" | "homologation")}
          >
            <SelectTrigger className="w-full sm:w-56">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="production">Produção</SelectItem>
              <SelectItem value="homologation">Homologação (rascunho)</SelectItem>
            </SelectContent>
          </Select>
        </div>

        {environment === "homologation" && (
          <Alert className="border-amber-500/50 bg-amber-500/10">
            <AlertCircle className="h-4 w-4" />
            <AlertTitle>Nota de homologação</AlertTitle>
            <AlertDescription>
              Ao clicar em “Emitir em homologação”, a nota fica registrada como rascunho no histórico,
              com o selo Homologação, e não é transmitida ao órgão emissor.
            </AlertDescription>
          </Alert>
        )}

        <Tabs defaultValue="servico">
          <TabsList className="w-full">
            <TabsTrigger value="servico" className="flex-1">Serviço</TabsTrigger>
            <TabsTrigger value="tomador" className="flex-1">Tomador</TabsTrigger>
            <TabsTrigger value="tributos" className="flex-1">Tributos</TabsTrigger>
            <TabsTrigger value="complementos" className="flex-1">Complementos</TabsTrigger>
          </TabsList>

          <TabsContent value="complementos" className="space-y-6 pt-4">
            <p className="text-xs text-muted-foreground">
              Preencha apenas o que a nota exigir. Campos em branco não são enviados.
            </p>

            <div className="space-y-3">
              <p className="text-sm font-medium">Valores adicionais</p>
              <div className="grid gap-4 sm:grid-cols-4">
                <div className="space-y-2">
                  <Label>Outros valores</Label>
                  <Input type="number" step="0.01" value={others} onChange={(e) => setOthers(e.target.value)} />
                </div>
                <div className="space-y-2">
                  <Label>Valor recebido</Label>
                  <Input type="number" step="0.01" value={received} onChange={(e) => setReceived(e.target.value)} />
                </div>
                <div className="space-y-2">
                  <Label>Número do lote</Label>
                  <Input value={batchNumber} onChange={(e) => setBatchNumber(e.target.value.replace(/\D/g, ""))} />
                </div>
                <div className="space-y-2">
                  <Label>Anexo do Simples Nacional</Label>
                  <Input value={simplesAnnex} onChange={(e) => setSimplesAnnex(e.target.value.toUpperCase())}
                    placeholder="I, II, III, IV ou V" />
                </div>
              </div>
            </div>

            <div className="space-y-3">
              <p className="text-sm font-medium">Intermediário do serviço</p>
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-2">
                  <Label>Nome</Label>
                  <Input value={intermediary.name}
                    onChange={(e) => setIntermediary({ ...intermediary, name: e.target.value })} />
                </div>
                <div className="space-y-2">
                  <Label>CPF/CNPJ</Label>
                  <Input value={intermediary.document}
                    onChange={(e) => setIntermediary({ ...intermediary, document: e.target.value })} />
                </div>
                <div className="space-y-2">
                  <Label>E-mail</Label>
                  <Input value={intermediary.email}
                    onChange={(e) => setIntermediary({ ...intermediary, email: e.target.value })} />
                </div>
                <div className="space-y-2">
                  <Label>Telefone</Label>
                  <Input value={intermediary.phone}
                    onChange={(e) => setIntermediary({ ...intermediary, phone: e.target.value })} />
                </div>
                <div className="space-y-2">
                  <Label>Inscrição estadual</Label>
                  <Input value={intermediary.state_tax_number}
                    onChange={(e) => setIntermediary({ ...intermediary, state_tax_number: e.target.value })} />
                </div>
                <div className="space-y-2">
                  <Label>Inscrição municipal</Label>
                  <Input value={intermediary.city_tax_number}
                    onChange={(e) => setIntermediary({ ...intermediary, city_tax_number: e.target.value })} />
                </div>
              </div>
            </div>

            <div className="space-y-3">
              <p className="text-sm font-medium">Obra, evento e benefício municipal</p>
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-2">
                  <Label>Tipo de benefício municipal</Label>
                  <Input value={national.municipal_benefit_type}
                    onChange={(e) => setNational({ ...national, municipal_benefit_type: e.target.value })} />
                </div>
                <div className="space-y-2">
                  <Label>Identificação do benefício</Label>
                  <Input value={national.municipal_benefit_identification}
                    onChange={(e) => setNational({ ...national, municipal_benefit_identification: e.target.value })} />
                </div>
                <div className="space-y-2">
                  <Label>Código da obra</Label>
                  <Input value={national.construction_code}
                    onChange={(e) => setNational({ ...national, construction_code: e.target.value })} />
                </div>
                <div className="space-y-2">
                  <Label>CIB da obra</Label>
                  <Input value={national.construction_cib}
                    onChange={(e) => setNational({ ...national, construction_cib: e.target.value })} />
                </div>
                <div className="space-y-2">
                  <Label>Inscrição imobiliária da obra</Label>
                  <Input value={national.construction_tax_number}
                    onChange={(e) => setNational({ ...national, construction_tax_number: e.target.value })} />
                </div>
                <div className="space-y-2">
                  <Label>Nome do evento</Label>
                  <Input value={national.event_name}
                    onChange={(e) => setNational({ ...national, event_name: e.target.value })} />
                </div>
                <div className="space-y-2">
                  <Label>Identificação do evento</Label>
                  <Input value={national.event_identifier}
                    onChange={(e) => setNational({ ...national, event_identifier: e.target.value })} />
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div className="space-y-2">
                    <Label>Início do evento</Label>
                    <Input type="date" value={national.event_start}
                      onChange={(e) => setNational({ ...national, event_start: e.target.value })} />
                  </div>
                  <div className="space-y-2">
                    <Label>Fim do evento</Label>
                    <Input type="date" value={national.event_end}
                      onChange={(e) => setNational({ ...national, event_end: e.target.value })} />
                  </div>
                </div>
              </div>
            </div>

            <div className="space-y-3">
              <p className="text-sm font-medium">IBS/CBS — operação e imóvel</p>
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-2">
                  <Label>Tipo de operação</Label>
                  <Select value={ibsOperationType || "none"}
                    onValueChange={(v) => setIbsOperationType(v === "none" ? "" : v)}>
                    <SelectTrigger><SelectValue placeholder="Não informar" /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="none">Não informar</SelectItem>
                      <SelectItem value="supplyWithSubsequentPayment">Fornecimento com pagamento posterior</SelectItem>
                      <SelectItem value="paymentReceivedAfterSupply">Pagamento recebido após o fornecimento</SelectItem>
                      <SelectItem value="supplyWithPriorPayment">Fornecimento com pagamento anterior</SelectItem>
                      <SelectItem value="paymentReceivedBeforeSupply">Pagamento recebido antes do fornecimento</SelectItem>
                      <SelectItem value="simultaneousSupplyAndPayment">Fornecimento e pagamento simultâneos</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-2">
                  <Label>Ente governamental</Label>
                  <Select value={ibsGovEntity || "none"}
                    onValueChange={(v) => setIbsGovEntity(v === "none" ? "" : v)}>
                    <SelectTrigger><SelectValue placeholder="Não informar" /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="none">Não informar</SelectItem>
                      <SelectItem value="union">União</SelectItem>
                      <SelectItem value="state">Estado</SelectItem>
                      <SelectItem value="federal">Distrito Federal</SelectItem>
                      <SelectItem value="city">Município</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-2">
                  <Label>Inscrição imobiliária fiscal</Label>
                  <Input value={ibsProperty.fiscal_property_tax_number}
                    onChange={(e) => setIbsProperty({ ...ibsProperty, fiscal_property_tax_number: e.target.value })} />
                </div>
                <div className="space-y-2">
                  <Label>Código CIB do imóvel</Label>
                  <Input value={ibsProperty.cib_code}
                    onChange={(e) => setIbsProperty({ ...ibsProperty, cib_code: e.target.value })} />
                </div>
              </div>
            </div>
          </TabsContent>


          <TabsContent value="servico" className="space-y-4 pt-4">
            {services.length > 0 && (
              <div className="space-y-2">
                <Label>Serviço do catálogo</Label>
                <Select value={serviceId} onValueChange={applyService}>
                  <SelectTrigger><SelectValue placeholder="Selecione um serviço cadastrado (opcional)" /></SelectTrigger>
                  <SelectContent>
                    {services.map((s) => (
                      <SelectItem key={s.id} value={s.id}>{s.name}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            )}

            <div className="space-y-2">
              <Label>Discriminação dos serviços *</Label>
              <Textarea rows={3} value={description} onChange={(e) => setDescription(e.target.value)}
                placeholder="Descreva o serviço prestado" />
            </div>

            <div className="grid gap-4 sm:grid-cols-3">
              <div className="space-y-2">
                <Label>Valor do serviço *</Label>
                <Input type="number" step="0.01" value={amount} onChange={(e) => setAmount(e.target.value)} />
              </div>
              <div className="space-y-2">
                <Label>Deduções</Label>
                <Input type="number" step="0.01" value={deductions} onChange={(e) => setDeductions(e.target.value)} />
              </div>
              <div className="space-y-2">
                <Label>Desconto incondicionado</Label>
                <Input type="number" step="0.01" value={discount} onChange={(e) => setDiscount(e.target.value)} />
              </div>
            </div>

            <div className="space-y-2">
              <Label>Informações complementares</Label>
              <Textarea rows={2} value={additional} onChange={(e) => setAdditional(e.target.value)} />
            </div>

            <div className="flex items-center justify-between rounded-md border p-3">
              <div>
                <p className="text-sm font-medium">Enviar e-mail ao tomador</p>
                <p className="text-xs text-muted-foreground">A Spedy envia a NFS-e assim que for autorizada.</p>
              </div>
              <Switch checked={sendEmail} onCheckedChange={setSendEmail} />
            </div>
          </TabsContent>

          <TabsContent value="tomador" className="space-y-4 pt-4">
            <div className="flex items-end gap-2">
              <div className="flex-1 space-y-2">
                <Label>Tomador cadastrado</Label>
                <Popover open={tomadorPopoverOpen} onOpenChange={setTomadorPopoverOpen}>
                  <PopoverTrigger asChild>
                    <Button type="button" variant="outline" role="combobox" className="w-full justify-between font-normal">
                      <span className="truncate">
                        {tomadorId === "manual"
                          ? "Digitar manualmente"
                          : (() => {
                              const t = tomadores?.find((x) => x.id === tomadorId);
                              return t ? `${t.nome} — ${t.cpf_cnpj}` : "Tomador selecionado";
                            })()}
                      </span>
                      <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                    </Button>
                  </PopoverTrigger>
                  <PopoverContent className="w-[--radix-popover-trigger-width] p-0" align="start">
                    <Command>
                      <CommandInput placeholder="Buscar por nome ou CPF/CNPJ..." />
                      <CommandList>
                        <CommandEmpty>Nenhum tomador encontrado.</CommandEmpty>
                        <CommandGroup>
                          <CommandItem
                            value="manual digitar"
                            onSelect={() => { setTomadorId("manual"); setReceiver({ ...emptyReceiver }); setTomadorPopoverOpen(false); }}
                          >
                            <Check className={cn("mr-2 h-4 w-4", tomadorId === "manual" ? "opacity-100" : "opacity-0")} />
                            Digitar manualmente
                          </CommandItem>
                          {tomadores?.map((t) => (
                            <CommandItem
                              key={t.id}
                              value={`${t.nome} ${t.cpf_cnpj}`}
                              onSelect={() => { applyTomador(t); setTomadorPopoverOpen(false); }}
                            >
                              <Check className={cn("mr-2 h-4 w-4", tomadorId === t.id ? "opacity-100" : "opacity-0")} />
                              <div className="flex flex-col">
                                <span>{t.nome}</span>
                                <span className="text-xs text-muted-foreground">{t.cpf_cnpj}</span>
                              </div>
                            </CommandItem>
                          ))}
                        </CommandGroup>
                      </CommandList>
                    </Command>
                  </PopoverContent>
                </Popover>
              </div>
              <Button type="button" variant="outline" size="icon" title="Cadastrar novo tomador"
                onClick={() => setTomadorFormOpen(true)}>
                <UserPlus className="h-4 w-4" />
              </Button>
            </div>

            <Separator />

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label>Nome / Razão social *</Label>
                <Input value={receiver.name} onChange={(e) => setReceiver({ ...receiver, name: e.target.value })} />
              </div>
              <div className="space-y-2">
                <Label>CPF / CNPJ *</Label>
                <Input value={receiver.document} onChange={(e) => setReceiver({ ...receiver, document: e.target.value })} />
              </div>
              <div className="space-y-2">
                <Label>E-mail</Label>
                <Input type="email" value={receiver.email} onChange={(e) => setReceiver({ ...receiver, email: e.target.value })} />
              </div>
              <div className="space-y-2">
                <Label>Telefone</Label>
                <Input value={receiver.phone} onChange={(e) => setReceiver({ ...receiver, phone: e.target.value })} />
              </div>
              <div className="space-y-2">
                <Label>Inscrição municipal</Label>
                <Input value={receiver.city_tax_number} onChange={(e) => setReceiver({ ...receiver, city_tax_number: e.target.value })} />
              </div>
              <div className="space-y-2">
                <Label>Inscrição estadual</Label>
                <Input value={receiver.state_tax_number} onChange={(e) => setReceiver({ ...receiver, state_tax_number: e.target.value })} />
              </div>
            </div>

            <Separator />

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2 sm:col-span-2">
                <Label>Logradouro</Label>
                <Input value={receiver.street} onChange={(e) => setReceiver({ ...receiver, street: e.target.value })} />
              </div>
              <div className="space-y-2">
                <Label>Número</Label>
                <Input value={receiver.number} onChange={(e) => setReceiver({ ...receiver, number: e.target.value })} />
              </div>
              <div className="space-y-2">
                <Label>Complemento</Label>
                <Input value={receiver.complement} onChange={(e) => setReceiver({ ...receiver, complement: e.target.value })} />
              </div>
              <div className="space-y-2">
                <Label>Bairro</Label>
                <Input value={receiver.district} onChange={(e) => setReceiver({ ...receiver, district: e.target.value })} />
              </div>
              <div className="space-y-2">
                <Label>CEP</Label>
                <Input value={receiver.postal_code} onChange={(e) => setReceiver({ ...receiver, postal_code: e.target.value })} />
              </div>
              <div className="space-y-2">
                <Label>Cidade</Label>
                <Input value={receiver.city_name} onChange={(e) => setReceiver({ ...receiver, city_name: e.target.value })} />
              </div>
              <div className="space-y-2">
                <Label>Código IBGE</Label>
                <Input value={receiver.city_code} onChange={(e) => setReceiver({ ...receiver, city_code: e.target.value })} />
              </div>
              <div className="space-y-2">
                <Label>UF</Label>
                <Input maxLength={2} value={receiver.state}
                  onChange={(e) => setReceiver({ ...receiver, state: e.target.value.toUpperCase() })} />
              </div>
            </div>
          </TabsContent>

          <TabsContent value="tributos" className="space-y-4 pt-4">
            <div className="grid gap-4 sm:grid-cols-3">
              <div className="space-y-2">
                <Label>Código LC 116</Label>
                <Input value={federalCode} onChange={(e) => setFederalCode(e.target.value)} placeholder="1.06" />
              </div>
              <div className="space-y-2">
                <Label>Código de tributação nacional</Label>
                <Input value={cityCode} onChange={(e) => setCityCode(e.target.value)} placeholder="010101"
                  disabled={!!selectedService} inputMode="numeric" maxLength={6} />
                {cityCode && !/^\d{6}$/.test(cityCode) && (
                  <p className="text-xs text-amber-600">
                    O cTribNac do Ambiente Nacional deve ter 6 dígitos (ex.: 010101).
                  </p>
                )}
                {selectedService && (
                  <p className="text-xs text-muted-foreground">
                    Valor atual do serviço “{selectedService.name}”; será confirmado no catálogo ao emitir.
                  </p>
                )}
              </div>
              <div className="space-y-2">
                <Label>CNAE</Label>
                <Input value={cnae} onChange={(e) => setCnae(e.target.value)} />
              </div>
              <div className="space-y-2">
                <Label>Tipo de tributação</Label>
                <Select value={scenarioPreview ? scenarioPreview.iss.taxation_type : taxationType}
                  onValueChange={setTaxationType} disabled={!!scenarioPreview}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {TAXATION_TYPES.map((t) => <SelectItem key={t.value} value={t.value}>{t.label}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label>Local de apuração do ISS</Label>
                <Select value={scenarioPreview ? scenarioPreview.iss.tax_location : taxLocation}
                  onValueChange={setTaxLocation} disabled={!!scenarioPreview}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {TAX_LOCATIONS.map((t) => <SelectItem key={t.value} value={t.value}>{t.label}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label>Alíquota de ISS (%)</Label>
                <Input type="number" step="0.01" disabled={!!scenarioPreview}
                  value={scenarioPreview
                    ? (scenarioPreview.iss.informed ? String(scenarioPreview.iss.rate) : "")
                    : issRate}
                  placeholder={scenarioPreview && !scenarioPreview.iss.informed ? "definida pelo município" : undefined}
                  onChange={(e) => setIssRate(e.target.value)} />
              </div>
            </div>

            <Separator />

            {selectedScenario && scenarioPreview ? (
              <div className="space-y-3">
                <div>
                  <p className="text-sm font-medium">
                    Cenário fiscal: {selectedScenario.nome}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    Os tributos abaixo são os que vão para a nota, calculados pelo cenário vinculado ao
                    serviço “{selectedService?.name}”. Para alterar, edite o cenário em Empresa ›
                    Configuração de Impostos › Serviços.
                  </p>
                </div>

                {scenarioPreview.ibsCbs && cityCapability && (
                  <Alert className={taxReformUnsupported ? "border-amber-500/50 bg-amber-500/10" : "border-emerald-500/40 bg-emerald-500/10"}>
                    <AlertCircle className="h-4 w-4" />
                    <AlertTitle>
                      {cityCapability.name}/{cityCapability.state} · {cityCapability.provider?.name || "Provedor não informado"}
                    </AlertTitle>
                    <AlertDescription>
                      {taxReformUnsupported
                        ? "A Spedy informa que este provedor ainda não suporta IBS/CBS. O cenário será calculado e enviado, mas o grupo pode aparecer somente nos tributos aproximados e ficar vazio no XML/PDF."
                        : "A Spedy informa suporte ao IBS/CBS para este município. Os valores calculados abaixo serão enviados para destaque na nota."}
                      <span className="mt-1 block text-xs">
                        Leiaute: {cityCapability.provider?.options?.useNationalLayout ? "Ambiente Nacional" : "provedor municipal"}
                        {cityCapability.nationalServiceInvoiceRegimes
                          ? ` · Ambiente Nacional: ${cityCapability.nationalServiceInvoiceRegimes}`
                          : ""}
                      </span>
                    </AlertDescription>
                  </Alert>
                )}

                {!scenarioPreview.iss.informed && Number(selectedScenario.iss.rate) > 0 && (
                  <div className="flex items-start gap-2 rounded-md border border-amber-500/40 bg-amber-500/10 p-2 text-xs">
                    <AlertCircle className="mt-0.5 h-3.5 w-3.5" />
                    <span>
                      O cenário informa alíquota de ISS, mas o Ambiente Nacional só aceita alíquota na DPS
                      para optantes do Simples Nacional/MEI — ela <b>não será enviada</b> e o município
                      aplicará a dele.
                    </span>
                  </div>
                )}

                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="rounded-md bg-muted/40 p-2 text-xs">
                    <p className="mb-1 font-medium">ISS</p>
                    <div className="grid grid-cols-2 gap-y-0.5">
                      <Row label="Alíquota" value={scenarioPreview.iss.informed ? `${scenarioPreview.iss.rate}%` : "definida pelo município"} />
                      <Row label="Base" value={brl(scenarioPreview.iss.base)} />
                      <Row label="Valor" value={scenarioPreview.iss.informed ? brl(scenarioPreview.iss.amount) : "—"} strong />
                      <Row label="Situação" value={scenarioPreview.iss.withheld ? "retido pelo tomador" : "destacado (não retido)"} />
                    </div>
                  </div>

                  <div className="rounded-md bg-muted/40 p-2 text-xs">
                    <p className="mb-1 font-medium">PIS/COFINS destacados</p>
                    <div className="grid grid-cols-2 gap-y-0.5">
                      <Row label="CST" value={scenarioPreview.pisCofins.cst || "—"} />
                      <Row label={`Base (${labelOf(BASE_MODES, selectedScenario.pis_cofins.base_mode)})`}
                        value={brl(scenarioPreview.pisCofins.base)} />
                      <Row label={`PIS (${scenarioPreview.pisCofins.pisRate}%)`} value={brl(scenarioPreview.pisCofins.pisAmount)} strong />
                      <Row label={`COFINS (${scenarioPreview.pisCofins.cofinsRate}%)`} value={brl(scenarioPreview.pisCofins.cofinsAmount)} strong />
                    </div>
                  </div>

                  <div className="rounded-md bg-muted/40 p-2 text-xs">
                    <p className="mb-1 font-medium">
                      Retenções do tomador ({receiverIsCompany ? "pessoa jurídica" : "pessoa física"})
                    </p>
                    <div className="grid grid-cols-2 gap-y-0.5">
                      {([
                        ["IR", scenarioPreview.retentions.ir],
                        ["CSLL", scenarioPreview.retentions.csll],
                        ["PIS", scenarioPreview.retentions.pis],
                        ["COFINS", scenarioPreview.retentions.cofins],
                        ["INSS", scenarioPreview.retentions.inss],
                      ] as const).map(([label, r]) => (
                        <Row key={label} label={`${label} (${r.rate}%)`}
                          value={r.withheld ? brl(r.amount) : "não retido"} strong={r.withheld} />
                      ))}
                      <Row label="ISS"
                        value={scenarioPreview.iss.withheld
                          ? (scenarioPreview.iss.informed ? brl(scenarioPreview.iss.amount) : "retido")
                          : "não retido"}
                        strong={scenarioPreview.iss.withheld} />
                      <span className="mt-1 border-t pt-1">Total retido</span>
                      <span className="mt-1 border-t pt-1 text-right font-medium">{brl(totals.retained)}</span>
                      <Row label="Líquido a receber" value={brl(totals.net)} strong />
                    </div>
                  </div>

                  <div className="rounded-md bg-muted/40 p-2 text-xs">
                    <div className="mb-1 flex items-center justify-between gap-2">
                      <p className="font-medium">IBS/CBS calculado pelo cenário</p>
                      {scenarioPreview.ibsCbs && cityCapability && (
                        <Badge variant="outline" className={taxReformUnsupported ? "border-amber-500/40 text-amber-700" : "border-emerald-500/40 text-emerald-700"}>
                          {taxReformUnsupported ? "sem suporte no provedor" : "suportado para envio"}
                        </Badge>
                      )}
                    </div>
                    {scenarioPreview.ibsCbs ? (
                      <div className="grid grid-cols-2 gap-y-0.5">
                        <Row label="CST / cClassTrib"
                          value={`${scenarioPreview.ibsCbs.cst || "—"} / ${scenarioPreview.ibsCbs.class_trib || "—"}`} />
                        <Row label="NBS" value={scenarioPreview.ibsCbs.nbs || "—"} />
                        <Row label={`Base (${selectedScenario.ibs_cbs.base_mode === "total"
                          ? "valor total"
                          : "líquido, após deduções, descontos e tributos destacados"})`}
                          value={brl(scenarioPreview.ibsCbs.base)} />
                        <Row label={`CBS (${scenarioPreview.ibsCbs.cbsEffectiveRate}%)`} value={brl(scenarioPreview.ibsCbs.cbsAmount)} strong />
                        <Row label={`IBS UF (${scenarioPreview.ibsCbs.ibsUfEffectiveRate}%)`} value={brl(scenarioPreview.ibsCbs.ibsUfAmount)} strong />
                        <Row label={`IBS Município (${scenarioPreview.ibsCbs.ibsMunEffectiveRate}%)`} value={brl(scenarioPreview.ibsCbs.ibsMunAmount)} strong />
                      </div>
                    ) : (
                      <p className="text-muted-foreground">Não destacado neste cenário.</p>
                    )}
                  </div>
                </div>
              </div>
            ) : (
              <div className="space-y-3">
                <p className="text-sm font-medium">Retenções federais</p>
                {(["ir", "pis", "cofins", "csll", "inss"] as const).map((key) => (
                  <div key={key} className="grid grid-cols-[1fr_120px_auto] items-center gap-3">
                    <Label className="uppercase text-xs">{key}</Label>
                    <Input type="number" step="0.01" value={rates[key]}
                      onChange={(e) => setRates({ ...rates, [key]: e.target.value })} placeholder="% " />
                    <div className="flex items-center gap-2">
                      <Switch checked={withheld[key]} onCheckedChange={(v) => setWithheld({ ...withheld, [key]: v })} />
                      <span className="text-xs text-muted-foreground">Retido</span>
                    </div>
                  </div>
                ))}
                <div className="grid grid-cols-[1fr_120px_auto] items-center gap-3">
                  <Label className="text-xs uppercase">ISS</Label>
                  <span className="text-sm">{brl(totals.iss)}</span>
                  <div className="flex items-center gap-2">
                    <Switch checked={withheld.iss} onCheckedChange={(v) => setWithheld({ ...withheld, iss: v })} />
                    <span className="text-xs text-muted-foreground">Retido</span>
                  </div>
                </div>
              </div>
            )}
          </TabsContent>
        </Tabs>

        <div className="grid gap-2 rounded-lg border bg-muted/40 p-4 text-sm sm:grid-cols-4">
          <div><p className="text-xs text-muted-foreground">Valor bruto</p><p className="font-semibold">{brl(totals.gross)}</p></div>
          <div><p className="text-xs text-muted-foreground">Base do ISS</p><p className="font-semibold">{brl(totals.base)}</p></div>
          <div><p className="text-xs text-muted-foreground">ISS</p><p className="font-semibold">{brl(totals.iss)}</p></div>
          <div><p className="text-xs text-muted-foreground">Líquido</p><p className="font-semibold">{brl(totals.net)}</p></div>
        </div>

        <DialogFooter className="gap-2 sm:gap-2">
          <Button variant="outline" onClick={() => setConfirmCloseOpen(true)}>Cancelar</Button>
          <Button
            variant="secondary"
            onClick={handleSaveDraft}
            disabled={!canSaveDraft || saveDraft.isPending || emit.isPending}
            title="Salva os dados preenchidos sem enviar a nota ao órgão"
          >
            {saveDraft.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
            {draftId ? "Atualizar rascunho" : "Salvar rascunho"}
          </Button>
          <Button onClick={handleEmit} disabled={!canEmit || emit.isPending || saveDraft.isPending}>
            {(emit.isPending || saveDraft.isPending) && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
            {environment === "homologation" ? "Emitir em homologação" : "Emitir NFS-e"}
          </Button>
        </DialogFooter>
      </DialogContent>

      <TomadorFormDialog
        open={tomadorFormOpen}
        onOpenChange={setTomadorFormOpen}
        companyId={companyId}
        onSuccess={(newId) => {
          if (newId) {
            // Seleciona o tomador recém-cadastrado assim que a lista recarregar
            setTomadorId(newId);
          }
        }}
      />

      <AlertDialog open={confirmCloseOpen} onOpenChange={setConfirmCloseOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Fechar a emissão de NFS-e?</AlertDialogTitle>
            <AlertDialogDescription>
              Os dados preenchidos neste formulário serão perdidos e a nota não será emitida.
              Se quiser continuar depois, use “Salvar rascunho”.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Continuar preenchendo</AlertDialogCancel>
            <AlertDialogAction
              onClick={async () => {
                setConfirmCloseOpen(false);
                if (canSaveDraft) {
                  try { await handleSaveDraft(); } catch { onOpenChange(false); }
                } else {
                  onOpenChange(false);
                }
              }}
            >
              Salvar rascunho e fechar
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </Dialog>
  );
}
