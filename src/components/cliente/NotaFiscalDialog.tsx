import { useEffect, useMemo, useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useClient } from "@/contexts/ClientContext";
import { useAuth } from "@/contexts/AuthContext";
import { useClientThemeClasses } from "@/hooks/useClientThemeClasses";
import { useToast } from "@/hooks/use-toast";
import { cn } from "@/lib/utils";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { Separator } from "@/components/ui/separator";
import {
  Loader2, FileText, UserPlus, Users, Check, ChevronsUpDown, Building2, Receipt,
  Info, Search, Plus, Trash2, ChevronDown, Send, Zap, AlertTriangle, Download, CheckCircle2, XCircle,
} from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { useCompanyCertificate } from "@/components/fiscal/CertificateCard";
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import { Badge } from "@/components/ui/badge";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { TomadorFormDialog } from "./TomadorFormDialog";
import {
  TAXATION_TYPES,
  TAX_LOCATIONS,
  useServiceCatalog,
  useServiceInvoiceEmission,
  useServiceInvoiceSettings,
  type EmitServiceInvoiceInput,
  type ServiceCatalogItem,
} from "@/hooks/useServiceInvoices";

const notaFiscalSchema = z.object({
  tomador_nome: z.string().min(2, "Nome do tomador é obrigatório"),
  tomador_cpf_cnpj: z
    .string()
    .min(1, "CPF/CNPJ do tomador é obrigatório")
    .refine((v) => {
      const d = v.replace(/\D/g, "");
      return d.length === 11 || d.length === 14;
    }, "Informe um CPF (11 dígitos) ou CNPJ (14 dígitos) válido"),
  tomador_endereco: z.string().optional(),
  tomador_email: z.string().email("Email inválido").optional().or(z.literal("")),
  tomador_telefone: z.string().optional(),
  observacoes: z.string().optional(),
});

type NotaFiscalFormData = z.infer<typeof notaFiscalSchema>;

interface Tomador {
  id: string;
  nome: string;
  cpf_cnpj: string;
  endereco?: string;
  endereco_rua?: string;
  endereco_numero?: string;
  endereco_complemento?: string;
  endereco_bairro?: string;
  endereco_cidade?: string;
  endereco_uf?: string;
  endereco_cep?: string;
  endereco_codigo_ibge?: string;
  email?: string;
  telefone?: string;
  inscricao_municipal?: string;
  inscricao_estadual?: string;
  descricao_servico_padrao?: string;
  valor_servico_padrao?: number;
  cnae_servico?: string;
  sub_cnae_servico?: string;
  aliquota_iss?: number;
  observacoes?: string;
  nbs?: string;
}

const formatEnderecoCompleto = (tomador: Tomador): string => {
  if (tomador.endereco_rua || tomador.endereco_cidade) {
    const parts: string[] = [];
    if (tomador.endereco_rua) {
      let rua = tomador.endereco_rua;
      if (tomador.endereco_numero) rua += `, ${tomador.endereco_numero}`;
      parts.push(rua);
    }
    if (tomador.endereco_bairro) parts.push(tomador.endereco_bairro);
    if (tomador.endereco_cidade) {
      let cidade = tomador.endereco_cidade;
      if (tomador.endereco_uf) cidade += `/${tomador.endereco_uf}`;
      parts.push(cidade);
    }
    if (tomador.endereco_cep) parts.push(`CEP: ${tomador.endereco_cep}`);
    return parts.join(" - ");
  }
  return tomador.endereco || "";
};

/** Máscara de CPF (11) / CNPJ (14) */
const maskCpfCnpj = (value: string) => {
  const d = value.replace(/\D/g, "").slice(0, 14);
  if (d.length <= 11) {
    return d
      .replace(/(\d{3})(\d)/, "$1.$2")
      .replace(/(\d{3})(\d)/, "$1.$2")
      .replace(/(\d{3})(\d{1,2})$/, "$1-$2");
  }
  return d
    .replace(/^(\d{2})(\d)/, "$1.$2")
    .replace(/^(\d{2})\.(\d{3})(\d)/, "$1.$2.$3")
    .replace(/\.(\d{3})(\d)/, ".$1/$2")
    .replace(/(\d{4})(\d{1,2})$/, "$1-$2");
};

const maskTelefone = (value: string) => {
  const d = value.replace(/\D/g, "").slice(0, 11);
  if (d.length <= 10) {
    return d.replace(/^(\d{2})(\d)/, "($1) $2").replace(/(\d{4})(\d{1,4})$/, "$1-$2");
  }
  return d.replace(/^(\d{2})(\d)/, "($1) $2").replace(/(\d{5})(\d{1,4})$/, "$1-$2");
};

const brl = (n: number) =>
  Number(n || 0).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

const num = (v: string | number | null | undefined) => {
  if (typeof v === "number") return v;
  const parsed = parseFloat(String(v ?? "").replace(/\./g, "").replace(",", "."));
  return Number.isFinite(parsed) ? parsed : 0;
};

interface ServiceLine {
  key: string;
  service_id: string | null;
  name: string;
  description: string;
  quantity: string;
  unit_price: string;
  unit: string;
}

const emptyLine = (): ServiceLine => ({
  key: crypto.randomUUID(),
  service_id: null,
  name: "",
  description: "",
  quantity: "1",
  unit_price: "",
  unit: "UN",
});

interface NotaFiscalDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function NotaFiscalDialog({ open, onOpenChange }: NotaFiscalDialogProps) {
  const { selectedCompany } = useClient();
  const { user } = useAuth();
  const { isDark, theme } = useClientThemeClasses();
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const companyId = selectedCompany?.id;
  const inputDark = isDark ? "bg-[#21262d] border-white/10 text-white placeholder:text-white/40" : "";

  const [mode, setMode] = useState<"emitir" | "solicitar">("solicitar");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [selectedTomadorId, setSelectedTomadorId] = useState<string>("");
  const [tomadorFormOpen, setTomadorFormOpen] = useState(false);
  const [tomadorPopoverOpen, setTomadorPopoverOpen] = useState(false);
  const [lines, setLines] = useState<ServiceLine[]>([emptyLine()]);
  const [pickerFor, setPickerFor] = useState<string | null>(null);
  const [taxOpen, setTaxOpen] = useState(false);
  const [result, setResult] = useState<any>(null);
  const [tracking, setTracking] = useState(false);
  const [trackingElapsed, setTrackingElapsed] = useState(0);
  const [trackingTimedOut, setTrackingTimedOut] = useState(false);
  const [manualChecking, setManualChecking] = useState(false);


  // Dados fiscais da nota (preenchidos pelo serviço do catálogo / padrões da empresa)
  const [federalCode, setFederalCode] = useState("");
  const [cityCode, setCityCode] = useState("");
  const [cnae, setCnae] = useState("");
  const [nbs, setNbs] = useState("");
  const [taxationType, setTaxationType] = useState("taxationInMunicipality");
  const [taxLocation, setTaxLocation] = useState("companyMunicipality");
  const [issRate, setIssRate] = useState("0");
  const [deductions, setDeductions] = useState("0");
  const [discount, setDiscount] = useState("0");
  const [rates, setRates] = useState({ ir: "0", pis: "0", cofins: "0", csll: "0", inss: "0" });
  const [withheld, setWithheld] = useState({ iss: false, ir: false, pis: false, cofins: false, csll: false, inss: false });
  const [sendEmail, setSendEmail] = useState(true);

  const { services } = useServiceCatalog(companyId, true);
  const { settings } = useServiceInvoiceSettings(companyId);
  const { emit, checkStatusQuiet } = useServiceInvoiceEmission(companyId);

  const cert = useCompanyCertificate(companyId);
  const certPending = mode === "emitir" && !!companyId && !cert.isLoading && !cert.readyToIssue;
  const canEmitDirect = !!settings;

  const form = useForm<NotaFiscalFormData>({
    resolver: zodResolver(notaFiscalSchema),
    defaultValues: {
      tomador_nome: "",
      tomador_cpf_cnpj: "",
      tomador_endereco: "",
      tomador_email: "",
      tomador_telefone: "",
      observacoes: "",
    },
  });

  const { data: tomadores } = useQuery({
    queryKey: ["tomadores", companyId],
    queryFn: async () => {
      if (!companyId) return [];
      const { data, error } = await supabase
        .from("tomadores")
        .select("*")
        .eq("company_id", companyId)
        .eq("ativo", true)
        .order("nome");
      if (error) throw error;
      return data as unknown as Tomador[];
    },
    enabled: !!companyId && open,
  });

  const selectedTomador = tomadores?.find((t) => t.id === selectedTomadorId);

  const isFinalStatus = (r: any) => {
    const s = String(r?.status ?? "").toLowerCase();
    return (
      !!r?.rejection_reason ||
      ["authorized", "issued", "rejected", "error", "failed", "denied", "canceled", "cancelled"].some((k) => s.includes(k))
    );
  };

  const applyStatus = (data: any) =>
    setResult((prev: any) => ({
      ...prev,
      status: data?.status ?? prev?.status,
      number: data?.invoice?.number ?? data?.number ?? prev?.number,
      rejection_reason: data?.invoice?.rejection_reason ?? data?.rejection_reason ?? prev?.rejection_reason,
      pdf_url: data?.pdf_url ?? prev?.pdf_url,
      xml_url: data?.xml_url ?? prev?.xml_url,
    }));

  const refreshStatus = async () => {
    if (!result?.invoice_id) return;
    setManualChecking(true);
    try {
      applyStatus(await checkStatusQuiet(result.invoice_id));
    } catch { /* mantém o estado atual */ }
    setManualChecking(false);
  };

  // Acompanha a nota até o município responder (até ~2 minutos)
  useEffect(() => {
    if (!open || !result?.invoice_id || isFinalStatus(result)) {
      setTracking(false);
      return;
    }
    let cancelled = false;
    const startedAt = Date.now();
    const LIMIT_MS = 120_000;
    setTracking(true);
    setTrackingTimedOut(false);
    setTrackingElapsed(0);

    const tick = setInterval(() => {
      if (!cancelled) setTrackingElapsed(Math.floor((Date.now() - startedAt) / 1000));
    }, 1000);

    const run = async () => {
      while (!cancelled && Date.now() - startedAt < LIMIT_MS) {
        await new Promise((r) => setTimeout(r, 5000));
        if (cancelled) return;
        try {
          const data = await checkStatusQuiet(result.invoice_id);
          if (cancelled) return;
          applyStatus(data);
          const s = String(data?.status ?? "").toLowerCase();
          if (["authorized", "issued", "rejected", "error", "failed", "denied", "canceled", "cancelled"].some((k) => s.includes(k))) {
            setTracking(false);
            return;
          }
        } catch { /* tenta novamente no próximo ciclo */ }
      }
      if (!cancelled) {
        setTracking(false);
        setTrackingTimedOut(true);
      }
    };
    run();

    return () => { cancelled = true; clearInterval(tick); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, result?.invoice_id, result?.status, result?.rejection_reason]);



  // Reset ao abrir
  useEffect(() => {
    if (!open) return;
    form.reset();
    setSelectedTomadorId("");
    setLines([emptyLine()]);
    setResult(null);
    setTracking(false);
    setTrackingTimedOut(false);
    setTrackingElapsed(0);

    setTaxOpen(false);
    setMode(settings ? "emitir" : "solicitar");
    setFederalCode(settings?.default_federal_service_code ?? "");
    setCityCode(settings?.default_city_service_code ?? "");
    setCnae(settings?.default_cnae_code ?? "");
    setNbs("");
    setTaxationType(settings?.default_taxation_type ?? "taxationInMunicipality");
    setTaxLocation(settings?.default_tax_location ?? "companyMunicipality");
    setIssRate(String(settings?.default_iss_rate ?? 0));
    setDeductions("0");
    setDiscount("0");
    setRates({ ir: "0", pis: "0", cofins: "0", csll: "0", inss: "0" });
    setWithheld({ iss: false, ir: false, pis: false, cofins: false, csll: false, inss: false });
    setSendEmail(settings?.send_email_to_customer ?? true);
  }, [open, settings, form]);

  // Preenche o tomador escolhido
  useEffect(() => {
    if (!selectedTomadorId || !tomadores) return;
    const tomador = tomadores.find((t) => t.id === selectedTomadorId);
    if (!tomador) return;
    form.setValue("tomador_nome", tomador.nome);
    form.setValue("tomador_cpf_cnpj", tomador.cpf_cnpj);
    form.setValue("tomador_endereco", formatEnderecoCompleto(tomador));
    form.setValue("tomador_email", tomador.email || "");
    form.setValue("tomador_telefone", tomador.telefone || "");
    if (tomador.cnae_servico) setCnae(tomador.cnae_servico);
    if (tomador.nbs) setNbs(tomador.nbs);
    if (tomador.aliquota_iss != null) setIssRate(String(tomador.aliquota_iss));
    setLines((prev) => {
      if (prev.length !== 1 || prev[0].name || prev[0].description || prev[0].unit_price) return prev;
      if (!tomador.descricao_servico_padrao && !tomador.valor_servico_padrao) return prev;
      return [{
        ...prev[0],
        name: tomador.descricao_servico_padrao?.slice(0, 60) || "Serviço",
        description: tomador.descricao_servico_padrao || "",
        unit_price: tomador.valor_servico_padrao ? String(tomador.valor_servico_padrao) : "",
      }];
    });
  }, [selectedTomadorId, tomadores, form]);

  /** Aplica os dados fiscais do serviço escolhido do catálogo */
  const applyService = (lineKey: string, service: ServiceCatalogItem) => {
    setLines((prev) => prev.map((l) => l.key === lineKey ? {
      ...l,
      service_id: service.id,
      name: service.name,
      description: service.default_description || service.name,
      unit: service.unit || "UN",
      unit_price: String(service.default_price || service.suggested_amount || 0),
    } : l));
    setFederalCode(service.federal_service_code ?? federalCode);
    setCityCode(service.city_service_code ?? cityCode);
    setCnae(service.cnae_code ?? cnae);
    setNbs(service.nbs_code ?? nbs);
    setTaxationType(service.taxation_type || taxationType);
    setTaxLocation(service.tax_location || taxLocation);
    setIssRate(String(service.iss_rate ?? issRate));
    setRates({
      ir: String(service.ir_rate ?? 0), pis: String(service.pis_rate ?? 0),
      cofins: String(service.cofins_rate ?? 0), csll: String(service.csll_rate ?? 0),
      inss: String(service.inss_rate ?? 0),
    });
    setWithheld({
      iss: !!service.iss_withheld, ir: !!service.ir_withheld, pis: !!service.pis_withheld,
      cofins: !!service.cofins_withheld, csll: !!service.csll_withheld, inss: !!service.inss_withheld,
    });
    setPickerFor(null);
  };

  const totals = useMemo(() => {
    const gross = lines.reduce((acc, l) => acc + num(l.quantity) * num(l.unit_price), 0);
    const ded = num(deductions);
    const disc = num(discount);
    const base = Math.max(gross - ded, 0);
    const iss = (base * num(issRate)) / 100;
    const retained = (Object.keys(rates) as Array<keyof typeof rates>).reduce((acc, key) => {
      const value = (gross * num(rates[key])) / 100;
      return acc + (withheld[key] ? value : 0);
    }, 0) + (withheld.iss ? iss : 0);
    return { gross, base, iss, retained, net: Math.max(gross - disc - retained, 0) };
  }, [lines, deductions, discount, issRate, rates, withheld]);

  const descricaoFinal = useMemo(
    () => lines
      .filter((l) => l.description || l.name)
      .map((l) => {
        const qty = num(l.quantity);
        const label = l.description || l.name;
        return qty > 1 ? `${qty}x ${label} (${brl(num(l.unit_price))} cada)` : label;
      })
      .join("\n"),
    [lines],
  );

  const missing = useMemo(() => {
    const list: string[] = [];
    if (totals.gross <= 0) list.push("Informe o valor dos serviços");
    if (!descricaoFinal.trim()) list.push("Informe a descrição do serviço");
    if (mode === "emitir") {
      if (!federalCode) list.push("Código LC 116 do serviço");
      if (!cityCode) list.push("Código municipal do serviço");
    }
    return list;
  }, [totals.gross, descricaoFinal, mode, federalCode, cityCode]);

  const buildReceiver = (data: NotaFiscalFormData): EmitServiceInvoiceInput["receiver"] => {
    const t = selectedTomador;
    return {
      name: data.tomador_nome,
      document: data.tomador_cpf_cnpj.replace(/\D/g, ""),
      email: data.tomador_email || undefined,
      phone: data.tomador_telefone || undefined,
      city_tax_number: t?.inscricao_municipal || undefined,
      state_tax_number: t?.inscricao_estadual || undefined,
      address: t?.endereco_rua
        ? {
          street: t.endereco_rua,
          number: t.endereco_numero || "S/N",
          complement: t.endereco_complemento || undefined,
          district: t.endereco_bairro || undefined,
          postal_code: t.endereco_cep || undefined,
          city_code: t.endereco_codigo_ibge || undefined,
          city_name: t.endereco_cidade || undefined,
          state: t.endereco_uf || undefined,
        }
        : undefined,
    };
  };

  const emitirDireto = async (data: NotaFiscalFormData) => {
    const catalogServiceId = lines.find((l) => l.service_id)?.service_id ?? null;
    const payload: EmitServiceInvoiceInput = {
      description: descricaoFinal.trim(),
      amount: totals.gross,
      additional_information: data.observacoes || undefined,
      send_email: sendEmail,
      service_catalog_id: catalogServiceId,
      federal_service_code: catalogServiceId ? null : (federalCode || null),
      city_service_code: null,
      national_taxation_code: catalogServiceId ? null : (cityCode || null),
      cnae_code: catalogServiceId ? null : (cnae || null),
      nbs_code: nbs || null,
      taxation_type: taxationType,
      tax_location: taxLocation,
      iss_rate: num(issRate),
      iss_base: totals.base,
      iss_amount: totals.iss,
      deductions_amount: num(deductions),
      discount_unconditioned: num(discount),
      net_amount: totals.net,
      rates: {
        ir: num(rates.ir), pis: num(rates.pis), cofins: num(rates.cofins),
        csll: num(rates.csll), inss: num(rates.inss),
      },
      withheld,
      customer_id: selectedTomador?.id ?? null,
      origin_type: "avulsa",
      items: lines.map((l) => ({
        service_catalog_id: l.service_id,
        name: l.name,
        description: l.description,
        quantity: num(l.quantity),
        unit: l.unit,
        unit_price: num(l.unit_price),
        total: num(l.quantity) * num(l.unit_price),
      })),
      receiver: buildReceiver(data),
    };

    const res = await emit.mutateAsync(payload);
    setResult(res);
    queryClient.invalidateQueries({ queryKey: ["service-invoices", companyId] });
  };

  const solicitarContabilidade = async (data: NotaFiscalFormData) => {
    if (!companyId || !user?.id) throw new Error("Usuário não vinculado a uma empresa.");

    const itensTexto = lines
      .filter((l) => l.name || l.description || num(l.unit_price) > 0)
      .map((l) => `• ${l.name || "Serviço"} — ${num(l.quantity)} ${l.unit} x ${brl(num(l.unit_price))} = ${brl(num(l.quantity) * num(l.unit_price))}${l.description ? `\n   ${l.description}` : ""}`)
      .join("\n");

    const mensagem = [
      "=== SOLICITAÇÃO DE NOTA FISCAL DE SERVIÇO ===",
      "",
      "🏢 PRESTADOR:",
      `• Razão Social: ${selectedCompany?.razao_social ?? ""}`,
      selectedCompany?.cnpj ? `• CNPJ: ${selectedCompany.cnpj}` : "",
      selectedCompany?.inscricao_municipal ? `• Inscrição Municipal: ${selectedCompany.inscricao_municipal}` : "",
      "",
      "📋 TOMADOR:",
      `• Nome/Razão Social: ${data.tomador_nome}`,
      `• CPF/CNPJ: ${data.tomador_cpf_cnpj}`,
      data.tomador_endereco ? `• Endereço: ${data.tomador_endereco}` : "",
      data.tomador_email ? `• E-mail: ${data.tomador_email}` : "",
      data.tomador_telefone ? `• Telefone: ${data.tomador_telefone}` : "",
      "",
      "💼 SERVIÇOS:",
      itensTexto,
      "",
      "📊 TRIBUTAÇÃO:",
      federalCode ? `• Código LC 116: ${federalCode}` : "",
      cityCode ? `• Código Municipal: ${cityCode}` : "",
      cnae ? `• CNAE: ${cnae}` : "",
      nbs ? `• NBS: ${nbs}` : "",
      `• Tipo de tributação: ${TAXATION_TYPES.find((t) => t.value === taxationType)?.label ?? taxationType}`,
      `• Local de apuração: ${TAX_LOCATIONS.find((t) => t.value === taxLocation)?.label ?? taxLocation}`,
      `• Alíquota ISS: ${num(issRate)}%`,
      num(deductions) > 0 ? `• Deduções: ${brl(num(deductions))}` : "",
      num(discount) > 0 ? `• Desconto: ${brl(num(discount))}` : "",
      withheld.iss ? "• ISS retido pelo tomador: Sim" : "",
      "",
      "💰 TOTAIS:",
      `• Valor bruto: ${brl(totals.gross)}`,
      `• Base de cálculo: ${brl(totals.base)}`,
      `• ISS: ${brl(totals.iss)}`,
      `• Retenções: ${brl(totals.retained)}`,
      `• Valor líquido: ${brl(totals.net)}`,
      data.observacoes ? `\n📝 OBSERVAÇÕES:\n${data.observacoes}` : "",
    ].filter((l) => l !== "").join("\n");

    const { error } = await supabase.from("client_requests").insert([{
      company_id: companyId,
      user_id: user.id,
      category: "nota_fiscal_servico",
      subject: `Solicitação de NFS-e - ${data.tomador_nome}`,
      message: mensagem,
      protocol: "SOL-TMP",
    }]);
    if (error) throw error;

    toast({ title: "Solicitação de NFS-e enviada com sucesso!" });
    queryClient.invalidateQueries({ queryKey: ["client-requests"] });
    queryClient.invalidateQueries({ queryKey: ["client_requests"] });
    onOpenChange(false);
  };

  const onSubmit = async (data: NotaFiscalFormData) => {
    if (!companyId) {
      toast({
        title: "Selecione uma empresa",
        description: "É necessário selecionar a empresa antes de emitir a nota fiscal.",
        variant: "destructive",
      });
      return;
    }
    if (missing.length) {
      toast({ title: "Dados incompletos", description: missing.join(" · "), variant: "destructive" });
      return;
    }
    setIsSubmitting(true);
    try {
      if (mode === "emitir") await emitirDireto(data);
      else await solicitarContabilidade(data);
    } catch (error: any) {
      const raw = error?.message || "";
      let description = raw;
      if (raw.includes("row-level security")) {
        description = "Você não tem permissão para esta empresa. Fale com a contabilidade.";
      } else if (raw.includes("permission denied")) {
        description = "Permissão negada no banco de dados. Fale com a contabilidade.";
      } else if (raw.toLowerCase().includes("failed to fetch")) {
        description = "Falha de conexão. Verifique sua internet e tente novamente.";
      }
      if (mode === "solicitar") {
        toast({ title: "Erro ao enviar solicitação", description, variant: "destructive" });
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const cardClass = cn("space-y-4 rounded-lg border p-4", isDark ? "border-white/10 bg-[#1c2128]" : "border-border/60");

  return (
    <>
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent className={cn(
          "max-w-3xl max-h-[92vh] p-0 gap-0 flex flex-col overflow-hidden",
          isDark && "bg-[#161b22] border-white/10"
        )}>
          <DialogHeader className="px-6 pt-6 pb-4 border-b border-border/60">
            <DialogTitle className={cn("flex items-center gap-2 text-lg", theme.textPrimary)}>
              <span className={cn(
                "flex h-9 w-9 items-center justify-center rounded-lg",
                isDark ? "bg-[#9b8a54]/15 text-[#9b8a54]" : "bg-primary/10 text-primary"
              )}>
                <FileText className="h-5 w-5" />
              </span>
              Nota Fiscal de Serviço
            </DialogTitle>
            {selectedCompany && (
              <p className={cn("text-xs mt-1", theme.textSecondary)}>
                Prestador: <span className="font-medium">{selectedCompany.razao_social}</span>
                {selectedCompany.cnpj ? ` · CNPJ ${selectedCompany.cnpj}` : ""}
                {cert.activeEnvLabel ? (
                  <span className={cn(
                    "ml-2 rounded px-1.5 py-0.5 text-[10px] font-semibold",
                    cert.activeEnv === "production"
                      ? "bg-emerald-500/15 text-emerald-400"
                      : "bg-amber-500/15 text-amber-400",
                  )}>
                    Ambiente: {cert.activeEnvLabel}
                  </span>
                ) : null}
              </p>
            )}
          </DialogHeader>

          {result ? (
            <div className="flex-1 min-h-0 overflow-y-auto px-6 py-8 space-y-4 text-center">
              {(() => {
                const status = String(result?.status ?? "processando");
                const s = status.toLowerCase();
                const rejected = ["rejected", "error", "cancelled", "canceled", "denied", "failed"].some((k) => s.includes(k))
                  || !!result?.rejection_reason;
                const authorized = s.includes("authorized") || s.includes("issued");
                const reason: string = result?.rejection_reason || "";
                const certIssue = /certificad|cnpj|emitente|spedy/i.test(reason);
                return (
                  <>
                    {rejected ? (
                      <XCircle className="mx-auto h-12 w-12 text-destructive" />
                    ) : authorized ? (
                      <CheckCircle2 className="mx-auto h-12 w-12 text-emerald-500" />
                    ) : (
                      <Loader2 className="mx-auto h-12 w-12 animate-spin text-sky-500" />
                    )}
                    <div>
                      <p className={cn("text-lg font-semibold", rejected ? "text-destructive" : theme.textPrimary)}>
                        {rejected
                          ? "NFS-e recusada pelo município"
                          : authorized
                          ? "NFS-e autorizada"
                          : trackingTimedOut
                          ? "Ainda sem retorno do município"
                          : "Aguardando retorno do município…"}
                      </p>
                      <p className={cn("text-sm", theme.textSecondary)}>
                        {result?.number ? `Número ${result.number} · ` : ""}
                        Status: {status}
                        {tracking && !rejected && !authorized ? ` · ${trackingElapsed}s` : ""}
                      </p>
                      {!rejected && !authorized && trackingTimedOut && (
                        <p className={cn("mt-2 text-xs", theme.textSecondary)}>
                          O município ainda não respondeu. A nota continua na fila e pode ser consultada
                          na aba Relatório de Emissões.
                        </p>
                      )}
                      {!rejected && !authorized && cert.activeEnv !== "production" && (
                        <p className={cn("mt-2 text-xs", theme.textSecondary)}>
                          Você está em <span className="font-semibold text-amber-400">Homologação</span>. Muitos
                          municípios não devolvem retorno real nesse ambiente, então a nota pode ficar em
                          <span className="font-mono"> enqueued </span> indefinidamente. Isso não indica erro na
                          configuração: se a emissão foi aceita sem rejeição, o fluxo está correto para migrar
                          para Produção.
                        </p>
                      )}
                      {reason && <p className="mt-2 text-sm text-destructive">{reason}</p>}
                      {certIssue && (
                        <p className={cn("mt-2 text-xs", theme.textSecondary)}>
                          A empresa, a chave própria da Spedy e o certificado A1 precisam pertencer ao mesmo CNPJ
                          e ambiente. Peça à contabilidade para verificar o vínculo em Empresa → Configurações →
                          Finanças → Configuração de NFS-e.
                        </p>
                      )}
                    </div>
                  </>
                );
              })()}

              <div className="flex flex-wrap justify-center gap-2">
                {result?.pdf_url && (
                  <Button variant="outline" asChild>
                    <a href={result.pdf_url} target="_blank" rel="noreferrer">
                      <Download className="mr-2 h-4 w-4" /> Baixar PDF
                    </a>
                  </Button>
                )}
                {result?.xml_url && (
                  <Button variant="outline" asChild>
                    <a href={result.xml_url} target="_blank" rel="noreferrer">
                      <Download className="mr-2 h-4 w-4" /> Baixar XML
                    </a>
                  </Button>
                )}
                {result?.invoice_id && (
                  <Button variant="outline" onClick={refreshStatus} disabled={manualChecking}>
                    {manualChecking ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
                    Atualizar status
                  </Button>
                )}
                <Button onClick={() => onOpenChange(false)}>Fechar</Button>

              </div>
            </div>
          ) : (
          <Form {...form}>
            <form onSubmit={form.handleSubmit(onSubmit)} className="flex flex-col min-h-0 flex-1">
              <div className="flex-1 min-h-0 overflow-y-auto px-6 py-5 space-y-6">

              {/* Modo: emitir direto x solicitar */}
              <div className="grid gap-3 sm:grid-cols-2">
                <button
                  type="button"
                  onClick={() => canEmitDirect && setMode("emitir")}
                  disabled={!canEmitDirect}
                  className={cn(
                    "rounded-lg border p-3 text-left transition-colors disabled:opacity-50",
                    mode === "emitir"
                      ? "border-primary bg-primary/10"
                      : isDark ? "border-white/10 hover:bg-white/5" : "border-border/60 hover:bg-muted",
                  )}
                >
                  <p className={cn("flex items-center gap-2 text-sm font-semibold", theme.textPrimary)}>
                    <Zap className="h-4 w-4" /> Emitir agora
                  </p>
                  <p className={cn("mt-1 text-xs", theme.textSecondary)}>
                    A nota é emitida direto na prefeitura, com PDF e XML na hora.
                  </p>
                </button>
                <button
                  type="button"
                  onClick={() => setMode("solicitar")}
                  className={cn(
                    "rounded-lg border p-3 text-left transition-colors",
                    mode === "solicitar"
                      ? "border-primary bg-primary/10"
                      : isDark ? "border-white/10 hover:bg-white/5" : "border-border/60 hover:bg-muted",
                  )}
                >
                  <p className={cn("flex items-center gap-2 text-sm font-semibold", theme.textPrimary)}>
                    <Send className="h-4 w-4" /> Solicitar à contabilidade
                  </p>
                  <p className={cn("mt-1 text-xs", theme.textSecondary)}>
                    Abre um protocolo em Solicitações para a contabilidade emitir.
                  </p>
                </button>
              </div>

              {!canEmitDirect && (
                <div className={cn(
                  "flex items-start gap-2 rounded-md border p-3 text-xs",
                  isDark ? "border-amber-500/30 bg-amber-500/10 text-amber-200" : "border-amber-300 bg-amber-50 text-amber-800",
                )}>
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>
                    A emissão própria ainda não está liberada: falta a configuração de NFS-e desta empresa
                    (município, credenciais da prefeitura e códigos padrão). Solicite à contabilidade a
                    liberação — essa configuração é feita por ela no cadastro da empresa.
                  </span>


                </div>
              )}

              {canEmitDirect && certPending && (
                <div className={cn(
                  "flex items-start gap-2 rounded-md border p-3 text-xs",
                  isDark ? "border-amber-500/30 bg-amber-500/10 text-amber-200" : "border-amber-300 bg-amber-50 text-amber-800",
                )}>
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>
                    {!cert.valid
                      ? "Certificado digital A1 pendente, vencido ou em outro ambiente da Spedy."
                      : "O certificado está válido, mas a chave própria desta empresa ainda precisa ser vinculada novamente."}
                    {" "}A emissão ficará bloqueada até a contabilidade corrigir em Empresa → Configurações →
                    Finanças → Configuração de NFS-e.
                  </span>
                </div>
              )}

              {/* 1. Tomador */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <label className={cn("text-sm font-medium flex items-center gap-2", theme.textPrimary)}>
                    <Users className="h-4 w-4" />
                    1. Tomador do serviço
                  </label>
                  <Button type="button" variant="outline" size="sm" onClick={() => setTomadorFormOpen(true)}>
                    <UserPlus className="h-4 w-4 mr-1" />
                    Novo cliente
                  </Button>
                </div>
                <Popover open={tomadorPopoverOpen} onOpenChange={setTomadorPopoverOpen}>
                  <PopoverTrigger asChild>
                    <Button
                      type="button"
                      variant="outline"
                      role="combobox"
                      className={cn(
                        "w-full justify-between font-normal",
                        isDark && "bg-[#21262d] border-white/10 text-white hover:bg-[#2d333b] hover:text-white"
                      )}
                    >
                      <span className="truncate">
                        {selectedTomadorId === "manual"
                          ? "Preencher manualmente"
                          : selectedTomador
                            ? `${selectedTomador.nome} — ${selectedTomador.cpf_cnpj}`
                            : "Busque por nome ou CPF/CNPJ"}
                      </span>
                      <ChevronsUpDown className="h-4 w-4 opacity-50 shrink-0" />
                    </Button>
                  </PopoverTrigger>
                  <PopoverContent
                    className={cn("p-0 w-[--radix-popover-trigger-width]", isDark && "bg-[#21262d] border-white/10")}
                    align="start"
                  >
                    <Command className={cn(isDark && "bg-[#21262d] text-white")}>
                      <CommandInput placeholder="Buscar cliente..." />
                      <CommandList>
                        <CommandEmpty>Nenhum cliente encontrado.</CommandEmpty>
                        <CommandGroup>
                          <CommandItem
                            value="Preencher manualmente"
                            onSelect={() => { setSelectedTomadorId("manual"); setTomadorPopoverOpen(false); }}
                          >
                            <Check className={cn("mr-2 h-4 w-4", selectedTomadorId === "manual" ? "opacity-100" : "opacity-0")} />
                            Preencher manualmente
                          </CommandItem>
                          {tomadores?.filter((t) => t.id).map((tomador) => (
                            <CommandItem
                              key={tomador.id}
                              value={`${tomador.nome} ${tomador.cpf_cnpj}`}
                              onSelect={() => { setSelectedTomadorId(tomador.id); setTomadorPopoverOpen(false); }}
                            >
                              <Check className={cn("mr-2 h-4 w-4", selectedTomadorId === tomador.id ? "opacity-100" : "opacity-0")} />
                              <span className="truncate">
                                {tomador.nome}
                                <span className="text-muted-foreground"> — {tomador.cpf_cnpj}</span>
                              </span>
                            </CommandItem>
                          ))}
                        </CommandGroup>
                      </CommandList>
                    </Command>
                  </PopoverContent>
                </Popover>
                {tomadores && tomadores.length === 0 && (
                  <p className="text-xs text-muted-foreground flex items-center gap-1">
                    <Info className="h-3 w-3" />
                    Nenhum cliente cadastrado. Cadastre para facilitar futuras emissões.
                  </p>
                )}
              </div>

              <div className={cardClass}>
                <p className={cn("text-sm font-semibold flex items-center gap-2", theme.textPrimary)}>
                  <Building2 className="h-4 w-4" /> Dados do Tomador
                </p>

                <div className="grid gap-4 sm:grid-cols-2">
                  <FormField control={form.control} name="tomador_nome" render={({ field }) => (
                    <FormItem>
                      <FormLabel className={theme.textPrimary}>Nome/Razão Social *</FormLabel>
                      <FormControl>
                        <Input placeholder="Nome completo ou razão social" className={inputDark} {...field} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )} />

                  <FormField control={form.control} name="tomador_cpf_cnpj" render={({ field }) => (
                    <FormItem>
                      <FormLabel className={theme.textPrimary}>CPF/CNPJ *</FormLabel>
                      <FormControl>
                        <Input
                          inputMode="numeric"
                          placeholder="000.000.000-00 ou 00.000.000/0000-00"
                          className={inputDark}
                          {...field}
                          onChange={(e) => field.onChange(maskCpfCnpj(e.target.value))}
                        />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )} />
                </div>

                <FormField control={form.control} name="tomador_endereco" render={({ field }) => (
                  <FormItem>
                    <FormLabel className={theme.textPrimary}>Endereço Completo</FormLabel>
                    <FormControl>
                      <Input placeholder="Rua, número, bairro, cidade/UF" className={inputDark} {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )} />

                <div className="grid grid-cols-2 gap-4">
                  <FormField control={form.control} name="tomador_email" render={({ field }) => (
                    <FormItem>
                      <FormLabel className={theme.textPrimary}>E-mail</FormLabel>
                      <FormControl>
                        <Input type="email" placeholder="email@exemplo.com" className={inputDark} {...field} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )} />

                  <FormField control={form.control} name="tomador_telefone" render={({ field }) => (
                    <FormItem>
                      <FormLabel className={theme.textPrimary}>Telefone</FormLabel>
                      <FormControl>
                        <Input
                          inputMode="tel"
                          placeholder="(00) 00000-0000"
                          className={inputDark}
                          {...field}
                          onChange={(e) => field.onChange(maskTelefone(e.target.value))}
                        />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )} />
                </div>
              </div>

              {/* 2. Serviços */}
              <div className={cardClass}>
                <div className="flex items-center justify-between">
                  <p className={cn("text-sm font-semibold flex items-center gap-2", theme.textPrimary)}>
                    <Receipt className="h-4 w-4" /> 2. Serviços
                  </p>
                  <Button type="button" variant="outline" size="sm" onClick={() => setLines((p) => [...p, emptyLine()])}>
                    <Plus className="h-4 w-4 mr-1" /> Adicionar item
                  </Button>
                </div>

                {lines.map((line, index) => {
                  const service = services.find((s) => s.id === line.service_id);
                  const incompleto = !!service && service.emits_nfse
                    && (!service.federal_service_code || !service.city_service_code);
                  return (
                    <div key={line.key} className={cn(
                      "space-y-3 rounded-md border p-3",
                      isDark ? "border-white/10 bg-[#21262d]/50" : "border-border/60 bg-muted/30",
                    )}>
                      <div className="flex items-center justify-between gap-2">
                        <span className={cn("text-xs font-medium", theme.textSecondary)}>Item {index + 1}</span>
                        <div className="flex items-center gap-2">
                          {incompleto && (
                            <Badge variant="destructive" className="text-[10px]">Fiscal incompleto</Badge>
                          )}
                          {lines.length > 1 && (
                            <Button type="button" variant="ghost" size="icon" className="h-7 w-7"
                              onClick={() => setLines((p) => p.filter((l) => l.key !== line.key))}>
                              <Trash2 className="h-4 w-4 text-destructive" />
                            </Button>
                          )}
                        </div>
                      </div>

                      <Popover open={pickerFor === line.key} onOpenChange={(o) => setPickerFor(o ? line.key : null)}>
                        <PopoverTrigger asChild>
                          <Button type="button" variant="outline" role="combobox"
                            className={cn("w-full justify-between font-normal",
                              isDark && "bg-[#21262d] border-white/10 text-white hover:bg-[#2d333b] hover:text-white")}>
                            <span className="flex items-center gap-2 truncate">
                              <Search className="h-4 w-4 opacity-60" />
                              {line.name || "Buscar serviço cadastrado"}
                            </span>
                            <ChevronsUpDown className="h-4 w-4 opacity-50 shrink-0" />
                          </Button>
                        </PopoverTrigger>
                        <PopoverContent align="start"
                          className={cn("p-0 w-[--radix-popover-trigger-width]", isDark && "bg-[#21262d] border-white/10")}>
                          <Command className={cn(isDark && "bg-[#21262d] text-white")}>
                            <CommandInput placeholder="Buscar por nome, código ou categoria..." />
                            <CommandList>
                              <CommandEmpty>Nenhum serviço cadastrado encontrado.</CommandEmpty>
                              <CommandGroup>
                                {services.map((s) => (
                                  <CommandItem key={s.id} value={`${s.name} ${s.code ?? ""} ${s.category ?? ""}`}
                                    onSelect={() => applyService(line.key, s)}>
                                    <Check className={cn("mr-2 h-4 w-4", line.service_id === s.id ? "opacity-100" : "opacity-0")} />
                                    <span className="min-w-0 flex-1 truncate">
                                      {s.name}
                                      <span className="text-muted-foreground">
                                        {s.code ? ` — ${s.code}` : ""}{s.category ? ` · ${s.category}` : ""}
                                      </span>
                                    </span>
                                    <span className="ml-2 shrink-0 text-xs font-medium">
                                      {brl(s.default_price || s.suggested_amount || 0)}
                                    </span>
                                  </CommandItem>
                                ))}
                              </CommandGroup>
                            </CommandList>
                          </Command>
                        </PopoverContent>
                      </Popover>

                      <Textarea
                        rows={2}
                        placeholder="Descrição/discriminação do serviço prestado"
                        className={inputDark}
                        value={line.description}
                        onChange={(e) => setLines((p) => p.map((l) => l.key === line.key ? { ...l, description: e.target.value } : l))}
                      />

                      <div className="grid grid-cols-3 gap-3">
                        <div className="space-y-1">
                          <label className={cn("text-xs", theme.textSecondary)}>Quantidade</label>
                          <Input type="number" min="0" step="0.01" className={inputDark} value={line.quantity}
                            onChange={(e) => setLines((p) => p.map((l) => l.key === line.key ? { ...l, quantity: e.target.value } : l))} />
                        </div>
                        <div className="space-y-1">
                          <label className={cn("text-xs", theme.textSecondary)}>Valor unitário (R$)</label>
                          <Input type="number" min="0" step="0.01" className={inputDark} value={line.unit_price}
                            onChange={(e) => setLines((p) => p.map((l) => l.key === line.key ? { ...l, unit_price: e.target.value } : l))} />
                        </div>
                        <div className="space-y-1">
                          <label className={cn("text-xs", theme.textSecondary)}>Total</label>
                          <div className={cn(
                            "flex h-10 items-center rounded-md border px-3 text-sm font-medium",
                            isDark ? "border-white/10 bg-[#161b22] text-white" : "border-border/60 bg-background",
                          )}>
                            {brl(num(line.quantity) * num(line.unit_price))}
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })}

                {services.length === 0 && (
                  <p className={cn("flex items-center gap-1 text-xs", theme.textSecondary)}>
                    <Info className="h-3 w-3" />
                    Nenhum serviço cadastrado ainda. Cadastre em Serviços para preencher a nota automaticamente.
                  </p>
                )}
              </div>

              {/* 3. Tributação */}
              <Collapsible open={taxOpen} onOpenChange={setTaxOpen}>
                <div className={cardClass}>
                  <CollapsibleTrigger asChild>
                    <button type="button" className="flex w-full items-center justify-between">
                      <span className={cn("text-sm font-semibold", theme.textPrimary)}>
                        3. Tributação (ISS, códigos e retenções)
                      </span>
                      <span className={cn("flex items-center gap-2 text-xs", theme.textSecondary)}>
                        ISS {num(issRate)}% · {brl(totals.iss)}
                        <ChevronDown className={cn("h-4 w-4 transition-transform", taxOpen && "rotate-180")} />
                      </span>
                    </button>
                  </CollapsibleTrigger>

                  <CollapsibleContent className="space-y-4 pt-4">
                    <div className="grid gap-3 sm:grid-cols-4">
                      <div className="space-y-1">
                        <label className={cn("text-xs", theme.textSecondary)}>Código LC 116</label>
                        <Input className={inputDark} value={federalCode} placeholder="1.06"
                          onChange={(e) => setFederalCode(e.target.value)} />
                      </div>
                      <div className="space-y-1">
                        <label className={cn("text-xs", theme.textSecondary)}>Código municipal</label>
                        <Input className={inputDark} value={cityCode} onChange={(e) => setCityCode(e.target.value)} />
                      </div>
                      <div className="space-y-1">
                        <label className={cn("text-xs", theme.textSecondary)}>CNAE</label>
                        <Input className={inputDark} value={cnae} onChange={(e) => setCnae(e.target.value)} />
                      </div>
                      <div className="space-y-1">
                        <label className={cn("text-xs", theme.textSecondary)}>NBS</label>
                        <Input className={inputDark} value={nbs} onChange={(e) => setNbs(e.target.value)} />
                      </div>
                    </div>

                    <div className="grid gap-3 sm:grid-cols-2">
                      <div className="space-y-1">
                        <label className={cn("text-xs", theme.textSecondary)}>Tipo de tributação</label>
                        <Select value={taxationType} onValueChange={setTaxationType}>
                          <SelectTrigger className={inputDark}><SelectValue /></SelectTrigger>
                          <SelectContent className={cn(isDark && "bg-[#21262d] border-white/10 text-white")}>
                            {TAXATION_TYPES.map((t) => (
                              <SelectItem key={t.value} value={t.value}
                                className={cn(isDark && "text-white focus:bg-[#30363d] focus:text-white")}>
                                {t.label}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>
                      <div className="space-y-1">
                        <label className={cn("text-xs", theme.textSecondary)}>Local de apuração do ISS</label>
                        <Select value={taxLocation} onValueChange={setTaxLocation}>
                          <SelectTrigger className={inputDark}><SelectValue /></SelectTrigger>
                          <SelectContent className={cn(isDark && "bg-[#21262d] border-white/10 text-white")}>
                            {TAX_LOCATIONS.map((t) => (
                              <SelectItem key={t.value} value={t.value}
                                className={cn(isDark && "text-white focus:bg-[#30363d] focus:text-white")}>
                                {t.label}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>
                    </div>

                    <div className="grid gap-3 sm:grid-cols-3">
                      <div className="space-y-1">
                        <label className={cn("text-xs", theme.textSecondary)}>Alíquota ISS (%)</label>
                        <Input type="number" step="0.01" className={inputDark} value={issRate}
                          onChange={(e) => setIssRate(e.target.value)} />
                      </div>
                      <div className="space-y-1">
                        <label className={cn("text-xs", theme.textSecondary)}>Deduções (R$)</label>
                        <Input type="number" step="0.01" className={inputDark} value={deductions}
                          onChange={(e) => setDeductions(e.target.value)} />
                      </div>
                      <div className="space-y-1">
                        <label className={cn("text-xs", theme.textSecondary)}>Desconto (R$)</label>
                        <Input type="number" step="0.01" className={inputDark} value={discount}
                          onChange={(e) => setDiscount(e.target.value)} />
                      </div>
                    </div>

                    <Separator className={cn(isDark && "bg-white/10")} />

                    <div className="space-y-2">
                      <p className={cn("text-xs font-medium", theme.textSecondary)}>Retenções na fonte</p>
                      <div className="flex flex-wrap items-center gap-2">
                        <label className={cn(
                          "flex items-center gap-2 rounded-md border px-3 py-2 text-xs",
                          isDark ? "border-white/10 text-white" : "border-border/60",
                        )}>
                          <Switch checked={withheld.iss} onCheckedChange={(v) => setWithheld({ ...withheld, iss: v })} />
                          ISS retido
                        </label>
                        {(["ir", "pis", "cofins", "csll", "inss"] as const).map((key) => (
                          <div key={key} className={cn(
                            "flex items-center gap-2 rounded-md border px-3 py-2 text-xs",
                            isDark ? "border-white/10 text-white" : "border-border/60",
                          )}>
                            <Switch checked={withheld[key]} onCheckedChange={(v) => setWithheld({ ...withheld, [key]: v })} />
                            <span className="uppercase">{key}</span>
                            <Input type="number" step="0.01" className={cn("h-7 w-16", inputDark)}
                              value={rates[key]} onChange={(e) => setRates({ ...rates, [key]: e.target.value })} />
                            <span>%</span>
                          </div>
                        ))}
                      </div>
                    </div>

                    {mode === "emitir" && (
                      <div className={cn(
                        "flex items-center justify-between rounded-md border p-3",
                        isDark ? "border-white/10" : "border-border/60",
                      )}>
                        <div>
                          <p className={cn("text-sm font-medium", theme.textPrimary)}>Enviar e-mail ao tomador</p>
                          <p className={cn("text-xs", theme.textSecondary)}>A nota é enviada assim que for autorizada.</p>
                        </div>
                        <Switch checked={sendEmail} onCheckedChange={setSendEmail} />
                      </div>
                    )}
                  </CollapsibleContent>
                </div>
              </Collapsible>

              <FormField control={form.control} name="observacoes" render={({ field }) => (
                <FormItem>
                  <FormLabel className={theme.textPrimary}>Informações complementares</FormLabel>
                  <FormControl>
                    <Textarea rows={2} placeholder="Informações adicionais (opcional)..." className={inputDark} {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )} />

              {missing.length > 0 && (
                <div className={cn(
                  "flex items-start gap-2 rounded-md border p-3 text-xs",
                  isDark ? "border-amber-500/30 bg-amber-500/10 text-amber-200" : "border-amber-300 bg-amber-50 text-amber-800",
                )}>
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>Falta preencher: {missing.join(" · ")}</span>
                </div>
              )}
              </div>

              {/* Resumo + ações */}
              <div className={cn(
                "flex flex-col gap-3 border-t px-6 py-4 sm:flex-row sm:items-center sm:justify-between",
                isDark ? "border-white/10" : "border-border/60",
              )}>
                <div className={cn("grid grid-cols-2 gap-x-6 gap-y-1 text-xs sm:grid-cols-4", theme.textSecondary)}>
                  <span>Bruto: <span className={cn("font-medium", theme.textPrimary)}>{brl(totals.gross)}</span></span>
                  <span>Base: <span className={cn("font-medium", theme.textPrimary)}>{brl(totals.base)}</span></span>
                  <span>ISS: <span className={cn("font-medium", theme.textPrimary)}>{brl(totals.iss)}</span></span>
                  <span>Líquido: <span className={cn("font-semibold", theme.textPrimary)}>{brl(totals.net)}</span></span>
                </div>
                <div className="flex gap-2">
                  <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
                    Cancelar
                  </Button>
                  <Button
                    type="submit"
                    className={cn(isDark && "bg-[#9b8a54] hover:bg-[#8a7a4a] text-white")}
                    disabled={isSubmitting || (mode === "emitir" && certPending)}
                  >
                    {isSubmitting ? (
                      <><Loader2 className="h-4 w-4 mr-2 animate-spin" /> Processando...</>
                    ) : mode === "emitir" ? (
                      <><Zap className="h-4 w-4 mr-2" /> Emitir NFS-e</>
                    ) : (
                      <><Send className="h-4 w-4 mr-2" /> Solicitar NFS-e</>
                    )}
                  </Button>
                </div>
              </div>

            </form>
          </Form>
          )}
        </DialogContent>
      </Dialog>

      <TomadorFormDialog
        open={tomadorFormOpen}
        onOpenChange={setTomadorFormOpen}
        onSuccess={() => queryClient.invalidateQueries({ queryKey: ["tomadores"] })}
      />
    </>
  );
}
