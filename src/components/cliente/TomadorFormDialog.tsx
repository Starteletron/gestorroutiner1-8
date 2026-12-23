import React, { useState, useEffect, useRef } from "react";
import { useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { isValidBrPhone, PHONE_ERROR } from "@/lib/phone-validation";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useClient } from "@/contexts/ClientContext";
import { useClientThemeClasses } from "@/hooks/useClientThemeClasses";
import { cn } from "@/lib/utils";
import { toast } from "sonner";
import { loadPdfJs } from "@/lib/pdf-worker";
import CustomerVehiclesTab, { VehicleDraft } from "@/components/cliente/CustomerVehiclesTab";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";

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
  FormDescription,
} from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import { Loader2, UserPlus, Building2, MapPin, Calculator, Receipt, FileText, Upload, FileUp, X } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { parseCNPJCard, isValidCNPJCardText, CNPJCardData } from "@/lib/cnpj-card-parser";


const UF_OPTIONS = [
  "AC", "AL", "AP", "AM", "BA", "CE", "DF", "ES", "GO", "MA",
  "MT", "MS", "MG", "PA", "PB", "PR", "PE", "PI", "RJ", "RN",
  "RS", "RO", "RR", "SC", "SP", "SE", "TO"
];

const REGIME_TRIBUTARIO_OPTIONS = [
  { value: "simples_nacional", label: "Simples Nacional" },
  { value: "lucro_presumido", label: "Lucro Presumido" },
  { value: "lucro_real", label: "Lucro Real" },
];

const TIPO_TRIBUTACAO_OPTIONS = [
  { value: "tributavel", label: "Tributável" },
  { value: "tributavel_sn", label: "Tributável S.N." },
  { value: "isento", label: "Isento" },
  { value: "imune", label: "Imune" },
  { value: "nao_incidencia", label: "Não Incidência" },
];

const TIPO_RECOLHIMENTO_OPTIONS = [
  { value: "proprio", label: "Próprio" },
  { value: "retido", label: "Retido na Fonte" },
];

const TRIBUTACAO_FEDERAL_OPTIONS = [
  { value: "00", label: "00 – Nenhum" },
  { value: "01", label: "01 – Operação Tributável com Alíquota Básica" },
  { value: "02", label: "02 – Operação Tributável com Alíquota Diferenciada" },
  { value: "03", label: "03 – Operação Tributável com Alíquota por Unidade de Medida" },
  { value: "04", label: "04 – Operação Tributável Monofásica – Revenda Alíquota Zero" },
  { value: "08", label: "08 – Operação sem Incidência" },
  { value: "09", label: "09 – Operação com Suspensão" },
];

const PAISES_COMUNS = [
  "Brasil", "Estados Unidos", "Argentina", "Paraguai", "Uruguai",
  "Chile", "Portugal", "Espanha", "Alemanha", "China", "Japão"
];

const maskPhone = (raw: string) => {
  const d = raw.replace(/\D/g, "").slice(0, 11);
  if (d.length <= 2) return d.length ? `(${d}` : "";
  if (d.length <= 6) return `(${d.slice(0, 2)}) ${d.slice(2)}`;
  if (d.length <= 10) return `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}`;
  return `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}`;
};

const tomadorSchema = z.object({
  // Dados básicos
  nome: z.string().min(2, "Nome é obrigatório").max(255),
  cpf_cnpj: z
    .string()
    .max(20)
    .optional()
    .or(z.literal(""))
    .refine((v) => !v?.trim() || v.replace(/\D/g, "").length >= 11, "CPF/CNPJ inválido"),
  endereco_rua: z.string().max(255).optional().or(z.literal("")),
  endereco_numero: z.string().max(20).optional().or(z.literal("")),
  endereco_bairro: z.string().max(100).optional().or(z.literal("")),
  endereco_cidade: z.string().max(100).optional().or(z.literal("")),
  endereco_uf: z.string().max(2).optional().or(z.literal("")),
  endereco_cep: z.string().max(10).optional().or(z.literal("")),
  endereco_complemento: z.string().max(120).optional().or(z.literal("")),
  endereco_pais: z.string().max(60).optional().or(z.literal("")),
  codigo_municipio_ibge: z.string().max(10).optional().or(z.literal("")),
  email: z.string().email("Email inválido").max(255).optional().or(z.literal("")),
  telefone: z.string().max(20).refine((v) => !v?.trim() || isValidBrPhone(v), PHONE_ERROR).optional().or(z.literal("")),
  telefone_secundario: z.string().max(20).refine((v) => !v?.trim() || isValidBrPhone(v), PHONE_ERROR).optional().or(z.literal("")),
  email_secundario: z.string().email("Email inválido").max(255).optional().or(z.literal("")),
  responsavel_contato: z.string().max(255).optional().or(z.literal("")),

  // Dados fiscais / inscrições
  tipo_pessoa: z.string().optional().or(z.literal("")),
  nome_fantasia: z.string().max(255).optional().or(z.literal("")),
  inscricao_estadual: z.string().max(30).optional().or(z.literal("")),
  indicador_ie: z.string().optional().or(z.literal("")),
  inscricao_municipal: z.string().max(30).optional().or(z.literal("")),
  inscricao_suframa: z.string().max(30).optional().or(z.literal("")),
  contribuinte_icms: z.boolean().optional(),
  consumidor_final: z.boolean().optional(),
  regime_tributario_tomador: z.string().optional().or(z.literal("")),
  
  // Dados do serviço
  descricao_servico_padrao: z.string().max(1000).optional().or(z.literal("")),
  valor_servico_padrao: z.string().optional().or(z.literal("")),
  cnae_servico: z.string().max(255).optional().or(z.literal("")),
  sub_cnae_servico: z.string().max(255).optional().or(z.literal("")),
  nbs: z.string().max(20).optional().or(z.literal("")),
  quantidade_servicos: z.string().optional().or(z.literal("")),
  tipo_tributacao: z.string().optional().or(z.literal("")),
  tipo_recolhimento: z.string().optional().or(z.literal("")),
  observacoes: z.string().max(500).optional().or(z.literal("")),
  plano_servico: z.string().optional().or(z.literal("")),
  dia_vencimento: z.string().optional().or(z.literal("")),
  usuario_acesso: z.string().optional().or(z.literal("")),
  senha_acesso: z.string().optional().or(z.literal("")),
  mac_dispositivo: z.string().optional().or(z.literal("")),
  
  // 1. Dados do Prestador
  prestador_simples_nacional: z.boolean().optional(),
  prestador_regime_tributario: z.string().optional().or(z.literal("")),
  
  // 2. Localização do Tomador
  tomador_localizado: z.string().optional(),
  local_prestacao_pais: z.string().optional().or(z.literal("")),
  local_prestacao_municipio: z.string().optional().or(z.literal("")),
  local_prestacao_uf: z.string().optional().or(z.literal("")),
  
  // 3. Redução de Base
  possui_reducao_base: z.boolean().optional(),
  reducao_tipo: z.string().optional().or(z.literal("")),
  reducao_valor: z.string().optional().or(z.literal("")),
  
  // 4. Tributação Federal
  tributacao_federal_codigo: z.string().optional().or(z.literal("")),
  retencao_pis_cofins_csll: z.string().optional().or(z.literal("")),
  aliquota_pis: z.string().optional().or(z.literal("")),
  aliquota_cofins: z.string().optional().or(z.literal("")),
  aliquota_csll: z.string().optional().or(z.literal("")),
  
  // 5. ISSQN
  issqn_suspenso: z.boolean().optional(),
  issqn_retido_tomador: z.boolean().optional(),
  issqn_beneficio_municipal: z.boolean().optional(),
  aliquota_iss: z.string().optional().or(z.literal("")),
});

type TomadorFormData = z.infer<typeof tomadorSchema>;

// Helper function to parse legacy address field into separate fields
const parseLegacyAddress = (endereco: string | undefined) => {
  if (!endereco) return {};
  
  // Try to extract components from common formats like:
  // "Rua ABC, n 123, bairro, cep: 12345-678, Cidade - UF"
  // "Rua ABC, 123, bairro, Cidade/UF, CEP 12345678"
  const result: {
    rua?: string;
    numero?: string;
    bairro?: string;
    cidade?: string;
    uf?: string;
    cep?: string;
  } = {};
  
  // Extract CEP (various formats)
  const cepMatch = endereco.match(/(?:cep[:\s]*)?(\d{5}[-.]?\d{3})/i);
  if (cepMatch) {
    result.cep = cepMatch[1].replace(/[-.]/, "");
  }
  
  // Extract UF (2 letters at the end or after cidade)
  const ufMatch = endereco.match(/[-\/\s,]([A-Z]{2})(?:\s*[-,]|\s*$)/i);
  if (ufMatch) {
    result.uf = ufMatch[1].toUpperCase();
  }
  
  // For complex parsing, just put the full address in rua field for user to fix
  // This ensures the data is visible and editable
  if (!result.rua) {
    // Clean up the address by removing CEP if found
    let cleanAddr = endereco;
    if (cepMatch) {
      cleanAddr = cleanAddr.replace(/,?\s*cep[:\s]*\d{5}[-.]?\d{3}/i, "");
    }
    result.rua = cleanAddr.trim();
  }
  
  return result;
};

interface Tomador {
  id: string;
  /** ID real do registro em `tomadores` (quando o cliente veio da lista unificada). */
  _tomadorId?: string;
  /** ID real do registro em `pdv_customers` (quando o cliente veio da lista unificada). */
  _pdvId?: string;
  _source?: string;
  nome: string;
  cpf_cnpj: string;
  endereco?: string;
  endereco_rua?: string;
  endereco_numero?: string;
  endereco_bairro?: string;
  endereco_cidade?: string;
  endereco_uf?: string;
  endereco_cep?: string;
  endereco_complemento?: string;
  endereco_pais?: string;
  codigo_municipio_ibge?: string;
  email?: string;
  telefone?: string;
  telefone_secundario?: string;
  email_secundario?: string;
  responsavel_contato?: string;
  tipo_pessoa?: string;
  nome_fantasia?: string;
  inscricao_estadual?: string;
  indicador_ie?: string;
  inscricao_municipal?: string;
  inscricao_suframa?: string;
  contribuinte_icms?: boolean;
  consumidor_final?: boolean;
  regime_tributario_tomador?: string;
  descricao_servico_padrao?: string;
  valor_servico_padrao?: number;
  cnae_servico?: string;
  sub_cnae_servico?: string;
  nbs?: string;
  quantidade_servicos?: number;
  tipo_tributacao?: string;
  tipo_recolhimento?: string;
  observacoes?: string;
  plano_servico?: string;
  dia_vencimento?: number;
  usuario_acesso?: string;
  senha_acesso?: string;
  mac_dispositivo?: string;
  prestador_simples_nacional?: boolean;
  prestador_regime_tributario?: string;
  tomador_localizado?: string;
  local_prestacao_pais?: string;
  local_prestacao_municipio?: string;
  local_prestacao_uf?: string;
  possui_reducao_base?: boolean;
  reducao_tipo?: string;
  reducao_valor?: number;
  tributacao_federal_codigo?: string;
  retencao_pis_cofins_csll?: string;
  aliquota_pis?: number;
  aliquota_cofins?: number;
  aliquota_csll?: number;
  issqn_suspenso?: boolean;
  issqn_retido_tomador?: boolean;
  issqn_beneficio_municipal?: boolean;
  aliquota_iss?: number;
}

interface TomadorFormDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  tomador?: Tomador | null;
  onSuccess?: (newTomadorId?: string) => void;
  /** Quando informado, o cliente PDV correspondente é atualizado junto (evita duplicidade). */
  pdvCustomerId?: string | null;
  /** Quando true e não houver pdvCustomerId, cria também o cliente na lista do PDV. */
  createPdvCustomer?: boolean;
  /** Empresa alvo fora da área do cliente (ex.: contabilidade). Tem prioridade sobre o ClientContext. */
  companyId?: string;
}

export function TomadorFormDialog({ 
  open, 
  onOpenChange, 
  tomador,
  onSuccess,
  pdvCustomerId,
  createPdvCustomer = false,
  companyId,
}: TomadorFormDialogProps) {

  const { selectedCompany } = useClient();
  const effectiveCompanyId = companyId ?? selectedCompany?.id;
  const { isDark } = useClientThemeClasses();
  const queryClient = useQueryClient();
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Aba de carros (somente quando o submódulo Lava-Jato está ativo)
  const lavaJatoAtivo = Array.isArray((selectedCompany?.configuracoes as any)?.site_submodulos)
    ? ((selectedCompany?.configuracoes as any).site_submodulos as string[]).includes("site_lavajato")
    : false;
  const [activeTab, setActiveTab] = useState<string>("identificacao");
  const [mainTab, setMainTab] = useState<"dados" | "carros">("dados");
  const [pendingVehicles, setPendingVehicles] = useState<VehicleDraft[]>([]);
  const [isLoadingCep, setIsLoadingCep] = useState(false);

  useEffect(() => {
    if (open) {
      setActiveTab("identificacao");
      setMainTab("dados");
      setPendingVehicles([]);
    }
  }, [open]);

  const handleCepLookup = async (rawCep: string) => {
    const clean = rawCep.replace(/\D/g, "");
    if (clean.length !== 8) return;
    try {
      setIsLoadingCep(true);
      const resp = await fetch(`https://viacep.com.br/ws/${clean}/json/`);
      const data = await resp.json();
      if (!data.erro) {
        if (data.logradouro) form.setValue("endereco_rua", data.logradouro);
        if (data.bairro) form.setValue("endereco_bairro", data.bairro);
        if (data.localidade) form.setValue("endereco_cidade", data.localidade);
        if (data.uf) form.setValue("endereco_uf", data.uf.toUpperCase());
        if (data.ibge) form.setValue("codigo_municipio_ibge", data.ibge);
        toast.success("Endereço localizado pelo CEP!");
      }
    } catch (e) {
      // fallback silencioso
    } finally {
      setIsLoadingCep(false);
    }
  };


  
  // CNPJ Card import states
  const pdfInputRef = useRef<HTMLInputElement>(null);
  const [showCNPJCardImport, setShowCNPJCardImport] = useState(false);
  const [cnpjCardText, setCnpjCardText] = useState("");
  const [isExtractingPdf, setIsExtractingPdf] = useState(false);
  const [extractedCNPJData, setExtractedCNPJData] = useState<CNPJCardData | null>(null);

  const form = useForm<TomadorFormData>({
    resolver: zodResolver(tomadorSchema),
    defaultValues: {
      nome: "",
      cpf_cnpj: "",
      endereco_rua: "",
      endereco_numero: "",
      endereco_bairro: "",
      endereco_cidade: "",
      endereco_uf: "",
      endereco_cep: "",
      endereco_complemento: "",
      endereco_pais: "Brasil",
      codigo_municipio_ibge: "",
      email: "",
      telefone: "",
      telefone_secundario: "",
      email_secundario: "",
      responsavel_contato: "",
      tipo_pessoa: "",
      nome_fantasia: "",
      inscricao_estadual: "",
      indicador_ie: "nao_contribuinte",
      inscricao_municipal: "",
      inscricao_suframa: "",
      contribuinte_icms: false,
      consumidor_final: true,
      regime_tributario_tomador: "",
      descricao_servico_padrao: "",
      valor_servico_padrao: "",
      cnae_servico: "",
      sub_cnae_servico: "",
      nbs: "",
      quantidade_servicos: "",
      tipo_tributacao: "",
      tipo_recolhimento: "",
      observacoes: "",
      plano_servico: "",
      dia_vencimento: "",
      usuario_acesso: "",
      senha_acesso: "",
      mac_dispositivo: "",
      prestador_simples_nacional: false,
      prestador_regime_tributario: "",
      tomador_localizado: "brasil",
      local_prestacao_pais: "Brasil",
      local_prestacao_municipio: "",
      local_prestacao_uf: "",
      possui_reducao_base: false,
      reducao_tipo: "",
      reducao_valor: "",
      tributacao_federal_codigo: "",
      retencao_pis_cofins_csll: "",
      aliquota_pis: "",
      aliquota_cofins: "",
      aliquota_csll: "",
      issqn_suspenso: false,
      issqn_retido_tomador: false,
      issqn_beneficio_municipal: false,
      aliquota_iss: "",
    },
  });

  // Watch fields for conditional rendering
  const prestadorSimplesNacional = useWatch({ control: form.control, name: "prestador_simples_nacional" });
  const tomadorLocalizado = useWatch({ control: form.control, name: "tomador_localizado" });
  const possuiReducaoBase = useWatch({ control: form.control, name: "possui_reducao_base" });
  const indicadorIe = useWatch({ control: form.control, name: "indicador_ie" });
  const tributacaoFederalCodigo = useWatch({ control: form.control, name: "tributacao_federal_codigo" });

  // Determine if provider is Simples Nacional based on company regime
  const isProviderSimplesNacional = selectedCompany?.regime_tributario === "simples" || 
                                    selectedCompany?.regime_tributario === "mei";
  
  // Map company regime to form regime
  const getProviderRegime = (): string => {
    if (!selectedCompany?.regime_tributario) return "";
    switch (selectedCompany.regime_tributario) {
      case "simples":
      case "mei":
        return "simples_nacional";
      case "lucro_presumido":
        return "lucro_presumido";
      case "lucro_real":
        return "lucro_real";
      default:
        return "";
    }
  };

  // Reset form when tomador changes (evita resetar enquanto o usuário digita)
  const lastResetKeyRef = useRef<string>("");
  useEffect(() => {
    if (!open) {
      lastResetKeyRef.current = "";
      return;
    }
    {
      const resetKey = `${tomador?.id || "novo"}|${effectiveCompanyId ?? ""}`;
      if (lastResetKeyRef.current === resetKey) return;
      lastResetKeyRef.current = resetKey;
      // Cliente vindo só do PDV/Lava-Jato ainda não tem cadastro fiscal: trata como novo para pré-preencher os dados fiscais
      const isNewTomador = !tomador || (!tomador._tomadorId && !!tomador._pdvId);
      
      // Parse legacy address if new fields are empty
      const hasNewAddressFields = tomador?.endereco_rua || tomador?.endereco_cidade;
      const legacyParsed: ReturnType<typeof parseLegacyAddress> = !hasNewAddressFields && tomador?.endereco
        ? parseLegacyAddress(tomador.endereco)
        : {};
      
      // For new tomadores, pre-fill based on company (provider) data
      const defaultPrestadorSimplesNacional = isNewTomador ? isProviderSimplesNacional : (tomador?.prestador_simples_nacional ?? false);
      const defaultPrestadorRegime = isNewTomador ? getProviderRegime() : (tomador?.prestador_regime_tributario || "");
      const defaultTributacaoFederal = isNewTomador && isProviderSimplesNacional ? "00" : (tomador?.tributacao_federal_codigo || "");
      const defaultTipoTributacao = isNewTomador && isProviderSimplesNacional ? "tributavel_sn" : (tomador?.tipo_tributacao || "");
      const defaultTipoRecolhimento = isNewTomador && isProviderSimplesNacional ? "proprio" : (tomador?.tipo_recolhimento || "");
      
      // Pre-fill service location with company address for new tomadores
      const companyCity = selectedCompany?.endereco_cidade || "";
      const companyUF = selectedCompany?.endereco_uf?.toUpperCase() || "";
      
      const defaultLocalMunicipio = isNewTomador 
        ? companyCity
        : (tomador?.local_prestacao_municipio || "");
      const defaultLocalUF = isNewTomador 
        ? companyUF
        : (tomador?.local_prestacao_uf || "");
      
      form.reset({
        nome: tomador?.nome || "",
        cpf_cnpj: tomador?.cpf_cnpj || "",
        endereco_rua: tomador?.endereco_rua || legacyParsed.rua || "",
        endereco_numero: tomador?.endereco_numero || legacyParsed.numero || "",
        endereco_bairro: tomador?.endereco_bairro || legacyParsed.bairro || "",
        endereco_cidade: tomador?.endereco_cidade || legacyParsed.cidade || "",
        endereco_uf: tomador?.endereco_uf || legacyParsed.uf || "",
        endereco_cep: tomador?.endereco_cep || legacyParsed.cep || "",
        endereco_complemento: tomador?.endereco_complemento || "",
        endereco_pais: tomador?.endereco_pais || "Brasil",
        codigo_municipio_ibge: tomador?.codigo_municipio_ibge || "",
        email: tomador?.email || "",
        telefone: tomador?.telefone || "",
        telefone_secundario: tomador?.telefone_secundario || "",
        email_secundario: tomador?.email_secundario || "",
        responsavel_contato: tomador?.responsavel_contato || "",
        tipo_pessoa: tomador?.tipo_pessoa || (((tomador?.cpf_cnpj || "").replace(/\D/g, "").length > 11) ? "juridica" : (tomador ? "fisica" : "")),
        nome_fantasia: tomador?.nome_fantasia || "",
        inscricao_estadual: tomador?.inscricao_estadual || "",
        indicador_ie: tomador?.indicador_ie || (tomador?.inscricao_estadual ? "contribuinte" : "nao_contribuinte"),
        inscricao_municipal: tomador?.inscricao_municipal || "",
        inscricao_suframa: tomador?.inscricao_suframa || "",
        contribuinte_icms: tomador?.contribuinte_icms ?? !!tomador?.inscricao_estadual,
        consumidor_final: tomador?.consumidor_final ?? true,
        regime_tributario_tomador: tomador?.regime_tributario_tomador || "",
        descricao_servico_padrao: tomador?.descricao_servico_padrao || "",
        valor_servico_padrao: tomador?.valor_servico_padrao?.toString() || "",
        cnae_servico: tomador?.cnae_servico || "",
        sub_cnae_servico: tomador?.sub_cnae_servico || "",
        nbs: tomador?.nbs || "",
        quantidade_servicos: tomador?.quantidade_servicos?.toString() || "",
        tipo_tributacao: defaultTipoTributacao,
        tipo_recolhimento: defaultTipoRecolhimento,
        observacoes: tomador?.observacoes || "",
        prestador_simples_nacional: defaultPrestadorSimplesNacional,
        prestador_regime_tributario: defaultPrestadorRegime,
        tomador_localizado: tomador?.tomador_localizado || "brasil",
        local_prestacao_pais: tomador?.local_prestacao_pais || "Brasil",
        local_prestacao_municipio: defaultLocalMunicipio,
        local_prestacao_uf: defaultLocalUF,
        possui_reducao_base: tomador?.possui_reducao_base ?? false,
        reducao_tipo: tomador?.reducao_tipo || "",
        reducao_valor: tomador?.reducao_valor?.toString() || "",
        tributacao_federal_codigo: defaultTributacaoFederal,
        retencao_pis_cofins_csll: tomador?.retencao_pis_cofins_csll || "",
        aliquota_pis: tomador?.aliquota_pis?.toString() || "",
        aliquota_cofins: tomador?.aliquota_cofins?.toString() || "",
        aliquota_csll: tomador?.aliquota_csll?.toString() || "",
        issqn_suspenso: tomador?.issqn_suspenso ?? false,
        issqn_retido_tomador: tomador?.issqn_retido_tomador ?? false,
        issqn_beneficio_municipal: tomador?.issqn_beneficio_municipal ?? false,
        aliquota_iss: tomador?.aliquota_iss?.toString() || "",
      });
    }
  }, [tomador, open, form, selectedCompany, isProviderSimplesNacional]);

  // Auto-set values when prestador is simples nacional
  useEffect(() => {
    if (prestadorSimplesNacional) {
      form.setValue("tributacao_federal_codigo", "00");
      form.setValue("tipo_tributacao", "tributavel_sn");
      form.setValue("tipo_recolhimento", "proprio");
    }
  }, [prestadorSimplesNacional, form]);

  // Auto-set país to Brasil when tomador is dentro do Brasil
  useEffect(() => {
    if (tomadorLocalizado === "brasil") {
      form.setValue("local_prestacao_pais", "Brasil");
    }
  }, [tomadorLocalizado, form]);

  // Handle PDF file selection for CNPJ Card
  const handlePdfSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!file.name.toLowerCase().endsWith('.pdf')) {
      toast.error("Por favor, selecione um arquivo PDF");
      return;
    }

    setIsExtractingPdf(true);
    toast.info("Extraindo texto do PDF...");

    try {
      const arrayBuffer = await file.arrayBuffer();
      const pdfjsLib = await loadPdfJs();
      const pdf = await pdfjsLib.getDocument({ data: arrayBuffer }).promise;
      
      let fullText = "";
      
      for (let i = 1; i <= pdf.numPages; i++) {
        const page = await pdf.getPage(i);
        const textContent = await page.getTextContent();
        const pageText = textContent.items
          .map((item: any) => item.str)
          .join(" ");
        fullText += pageText + "\n\n";
      }

      if (!fullText.trim()) {
        toast.error("Não foi possível extrair texto do PDF. O arquivo pode ser uma imagem ou estar protegido.");
        setIsExtractingPdf(false);
        return;
      }

      setCnpjCardText(fullText);
      toast.success("Texto extraído do PDF! Clique em 'Extrair Dados' para processar.");
      
    } catch (error: any) {
      console.error("Error extracting PDF text:", error);
      toast.error("Erro ao processar PDF: " + error.message);
    } finally {
      setIsExtractingPdf(false);
      if (pdfInputRef.current) {
        pdfInputRef.current.value = "";
      }
    }
  };

  // Handle extraction of CNPJ Card data from text
  const handleExtractCNPJCard = () => {
    if (!cnpjCardText.trim()) {
      toast.error("Cole o texto do Cartão CNPJ primeiro");
      return;
    }

    if (!isValidCNPJCardText(cnpjCardText)) {
      toast.error("O texto não parece ser um Cartão CNPJ válido");
      return;
    }

    const data = parseCNPJCard(cnpjCardText);
    if (!data) {
      toast.error("Não foi possível extrair os dados do Cartão CNPJ");
      return;
    }

    setExtractedCNPJData(data);
    toast.success("Dados extraídos com sucesso! Revise e confirme.");
  };

  // Apply extracted CNPJ data to form
  const handleApplyExtractedData = () => {
    if (!extractedCNPJData) return;

    // Fill form with extracted data
    form.setValue("nome", extractedCNPJData.razao_social || "");
    form.setValue("cpf_cnpj", extractedCNPJData.cnpj || "");
    form.setValue("endereco_rua", extractedCNPJData.endereco_rua || "");
    form.setValue("endereco_numero", extractedCNPJData.endereco_numero || "");
    form.setValue("endereco_bairro", extractedCNPJData.endereco_bairro || "");
    form.setValue("endereco_cidade", extractedCNPJData.endereco_cidade || "");
    form.setValue("endereco_uf", extractedCNPJData.endereco_uf || "");
    form.setValue("endereco_cep", extractedCNPJData.endereco_cep || "");
    form.setValue("email", extractedCNPJData.email || "");
    form.setValue("telefone", extractedCNPJData.telefone || "");
    
    // CNAE principal
    if (extractedCNPJData.cnae_principal) {
      const cnaeFormatted = extractedCNPJData.cnae_principal_descricao
        ? `${extractedCNPJData.cnae_principal} - ${extractedCNPJData.cnae_principal_descricao}`
        : extractedCNPJData.cnae_principal;
      form.setValue("cnae_servico", cnaeFormatted);
    }
    
    // Set tomador as located in Brasil
    form.setValue("tomador_localizado", "brasil");
    form.setValue("local_prestacao_pais", "Brasil");
    form.setValue("local_prestacao_municipio", extractedCNPJData.endereco_cidade || "");
    form.setValue("local_prestacao_uf", extractedCNPJData.endereco_uf || "");

    toast.success("Formulário preenchido com sucesso!");
    setShowCNPJCardImport(false);
    setCnpjCardText("");
    setExtractedCNPJData(null);
  };

  // Reset import state when closing
  const handleCloseCNPJImport = () => {
    setShowCNPJCardImport(false);
    setCnpjCardText("");
    setExtractedCNPJData(null);
    if (pdfInputRef.current) {
      pdfInputRef.current.value = "";
    }
  };

  const parseNumericValue = (value: string | undefined, _decimals: number = 2): number | null => {
    if (!value) return null;
    const parsed = parseFloat(value.replace(",", "."));
    return isNaN(parsed) || parsed < 0 ? null : parsed;
  };

  const mutation = useMutation({
    mutationFn: async (data: TomadorFormData) => {
      if (!effectiveCompanyId) {
        throw new Error("Empresa não selecionada");
      }

      const payload = {
        company_id: effectiveCompanyId,
        nome: data.nome.trim(),
        cpf_cnpj: (data.cpf_cnpj || "").trim(),
        endereco_rua: data.endereco_rua?.trim() || null,
        endereco_numero: data.endereco_numero?.trim() || null,
        endereco_bairro: data.endereco_bairro?.trim() || null,
        endereco_cidade: data.endereco_cidade?.trim() || null,
        endereco_uf: data.endereco_uf?.trim() || null,
        endereco_cep: data.endereco_cep?.trim() || null,
        endereco_complemento: data.endereco_complemento?.trim() || null,
        endereco_pais: data.endereco_pais?.trim() || "Brasil",
        codigo_municipio_ibge: data.codigo_municipio_ibge?.trim() || null,
        email: data.email?.trim() || null,
        telefone: data.telefone?.trim() || null,
        telefone_secundario: data.telefone_secundario?.trim() || null,
        email_secundario: data.email_secundario?.trim() || null,
        responsavel_contato: data.responsavel_contato?.trim() || null,
        tipo_pessoa: data.tipo_pessoa?.trim() || null,
        nome_fantasia: data.nome_fantasia?.trim() || null,
        inscricao_estadual: data.indicador_ie === "isento" ? "ISENTO" : (data.inscricao_estadual?.trim().toUpperCase() || null),
        indicador_ie: data.indicador_ie?.trim() || null,
        inscricao_municipal: data.inscricao_municipal?.trim() || null,
        inscricao_suframa: data.inscricao_suframa?.trim() || null,
        contribuinte_icms: data.indicador_ie === "contribuinte" ? true : (data.contribuinte_icms ?? false),
        consumidor_final: data.consumidor_final ?? true,
        regime_tributario_tomador: data.regime_tributario_tomador?.trim() || null,
        descricao_servico_padrao: data.descricao_servico_padrao?.trim() || null,
        valor_servico_padrao: parseNumericValue(data.valor_servico_padrao),
        cnae_servico: data.cnae_servico?.trim() || null,
        sub_cnae_servico: data.sub_cnae_servico?.trim() || null,
        nbs: data.nbs?.trim() || null,
        quantidade_servicos: data.quantidade_servicos ? parseInt(data.quantidade_servicos, 10) : null,
        tipo_tributacao: data.tipo_tributacao?.trim() || null,
        tipo_recolhimento: data.tipo_recolhimento?.trim() || null,
        observacoes: data.observacoes?.trim() || null,
        // Novos campos de tributação
        prestador_simples_nacional: data.prestador_simples_nacional ?? null,
        prestador_regime_tributario: data.prestador_regime_tributario?.trim() || null,
        tomador_localizado: data.tomador_localizado?.trim() || "brasil",
        local_prestacao_pais: data.local_prestacao_pais?.trim() || null,
        local_prestacao_municipio: data.local_prestacao_municipio?.trim() || null,
        local_prestacao_uf: data.local_prestacao_uf?.trim() || null,
        possui_reducao_base: data.possui_reducao_base ?? false,
        reducao_tipo: data.possui_reducao_base ? (data.reducao_tipo?.trim() || null) : null,
        reducao_valor: data.possui_reducao_base ? parseNumericValue(data.reducao_valor, 4) : null,
        tributacao_federal_codigo: data.tributacao_federal_codigo?.trim() || null,
        retencao_pis_cofins_csll: data.tributacao_federal_codigo === "01" ? (data.retencao_pis_cofins_csll?.trim() || null) : null,
        aliquota_pis: data.tributacao_federal_codigo === "01" ? parseNumericValue(data.aliquota_pis, 4) : null,
        aliquota_cofins: data.tributacao_federal_codigo === "01" ? parseNumericValue(data.aliquota_cofins, 4) : null,
        aliquota_csll: data.tributacao_federal_codigo === "01" ? parseNumericValue(data.aliquota_csll, 4) : null,
        issqn_suspenso: data.issqn_suspenso ?? false,
        issqn_retido_tomador: data.issqn_retido_tomador ?? false,
        issqn_beneficio_municipal: data.issqn_beneficio_municipal ?? false,
        aliquota_iss: parseNumericValue(data.aliquota_iss, 4),
      };

      const docDigits = String(data.cpf_cnpj || "").replace(/\D/g, "");
      const existingTomadorId =
        tomador?._tomadorId ??
        (tomador && !tomador._pdvId && !String(tomador.id).startsWith("tomador_") ? tomador.id : undefined);

      let savedTomadorId: string | undefined;
      if (existingTomadorId) {
        const updatePayload: Record<string, any> = { ...payload };
        if (!docDigits) delete updatePayload.cpf_cnpj;
        const { error } = await supabase
          .from("tomadores")
          .update(updatePayload as any)
          .eq("id", existingTomadorId);
        if (error) throw error;
        savedTomadorId = existingTomadorId;
      } else if (docDigits.length >= 11) {
        // Só cria o cadastro fiscal (NFS-e) quando há CPF/CNPJ informado.
        // Se já existir tomador com o mesmo documento na empresa, atualiza em vez de duplicar.
        const { data: existingByDoc } = await supabase
          .from("tomadores")
          .select("id")
          .eq("company_id", effectiveCompanyId)
          .eq("cpf_cnpj", payload.cpf_cnpj)
          .maybeSingle();

        if (existingByDoc?.id) {
          const { error } = await supabase
            .from("tomadores")
            .update(payload as any)
            .eq("id", existingByDoc.id);
          if (error) throw error;
          savedTomadorId = existingByDoc.id as string;
        } else {
          const { data: inserted, error } = await supabase
            .from("tomadores")
            .insert([payload] as any)
            .select("id")
            .single();
          if (error) throw error;
          savedTomadorId = inserted?.id as string | undefined;
        }
      }

      // Mantém o cliente do PDV sincronizado (evita registro duplicado na lista de clientes)
      const ieDigits = String(data.inscricao_estadual || "").replace(/\D/g, "");
      const pdvPayload: Record<string, any> = {
        nome: data.nome.trim(),
        cpf_cnpj: (data.cpf_cnpj || "").trim(),
        tipo_pessoa: data.tipo_pessoa?.trim() || null,
        inscricao_estadual: data.indicador_ie === "isento" ? "ISENTO" : (ieDigits || null),
        indicador_ie: data.indicador_ie === "contribuinte" ? "1" : data.indicador_ie === "isento" ? "2" : "9",
        inscricao_municipal: data.inscricao_municipal?.trim() || null,
        telefone: data.telefone?.trim() || null,
        email: data.email?.trim() || null,
        endereco_rua: data.endereco_rua?.trim() || null,
        endereco_numero: data.endereco_numero?.trim() || null,
        endereco_complemento: data.endereco_complemento?.trim() || null,
        endereco_bairro: data.endereco_bairro?.trim() || null,
        endereco_cidade: data.endereco_cidade?.trim() || null,
        endereco_uf: data.endereco_uf?.trim() || null,
        endereco_cep: data.endereco_cep?.trim() || null,
        codigo_ibge: data.codigo_municipio_ibge?.trim() || null,
        observacoes: data.observacoes?.trim() || null,
        dia_vencimento: data.dia_vencimento ? parseInt(data.dia_vencimento, 10) || null : null,
      };

      const effectivePdvId = pdvCustomerId || tomador?._pdvId || null;
      let targetCustomerId: string | null = effectivePdvId;
      if (effectivePdvId) {
        const { error: pdvError } = await supabase
          .from("pdv_customers")
          .update(pdvPayload as any)
          .eq("id", effectivePdvId);
        if (pdvError) throw pdvError;
      } else if (createPdvCustomer) {
        const { data: createdCustomer, error: pdvError } = await supabase
          .from("pdv_customers")
          .insert([{ ...pdvPayload, company_id: effectiveCompanyId }] as any)
          .select("id")
          .single();
        if (pdvError) throw pdvError;
        targetCustomerId = (createdCustomer as any)?.id ?? null;
      }

      // Carros informados na aba "Carros" (cliente novo ou já existente)
      if (targetCustomerId && pendingVehicles.length > 0) {
        const { error: vehError } = await (supabase as any).from("lavajato_vehicles").insert(
          pendingVehicles.map((v) => ({
            company_id: effectiveCompanyId,
            customer_id: targetCustomerId,
            placa: v.placa,
            marca: v.marca?.trim() || null,
            modelo: v.modelo?.trim() || null,
            cor: v.cor?.trim() || null,
            ano: v.ano ? Number(v.ano) : null,
            tipo: v.tipo || "carro",
            responsavel: data.nome.trim(),
            telefone: data.telefone?.trim() || null,
          })),
        );
        if (vehError) throw vehError;
      }

      return savedTomadorId;
    },
    onSuccess: (newTomadorId) => {
      toast.success(tomador ? "Cliente atualizado!" : "Cliente cadastrado!");
      form.reset();
      setPendingVehicles([]);
      onOpenChange(false);
      queryClient.invalidateQueries({ queryKey: ["tomadores"] });
      queryClient.invalidateQueries({ queryKey: ["pdv-customers"] });
      queryClient.invalidateQueries({ queryKey: ["pdv-customers-unified"] });
      queryClient.invalidateQueries({ queryKey: ["customers"] });
      queryClient.invalidateQueries({ queryKey: ["lavajato-vehicles"] });
      onSuccess?.(newTomadorId);
    },

    onError: (error) => {
      toast.error(error.message || "Erro ao salvar tomador");
    },
  });

  const onSubmit = async (data: TomadorFormData) => {
    setIsSubmitting(true);
    try {
      await mutation.mutateAsync(data);
    } catch {
      // erro já exibido pelo onError da mutation
    } finally {
      setIsSubmitting(false);
    }
  };

  const onInvalid = (errors: any) => {
    const firstKey = Object.keys(errors)[0];
    const msg = firstKey ? errors[firstKey]?.message : null;
    toast.error(msg || "Verifique os campos obrigatórios antes de salvar.");
    // Leva o usuário para a aba onde está o campo com erro
    const fieldTab: Record<string, string> = {
      nome: "identificacao", cpf_cnpj: "identificacao", tipo_pessoa: "identificacao",
      telefone: "identificacao", telefone_secundario: "identificacao",
      email: "identificacao", email_secundario: "identificacao",
      endereco_cep: "endereco", endereco_rua: "endereco", endereco_numero: "endereco",
      endereco_bairro: "endereco", endereco_cidade: "endereco", endereco_uf: "endereco",
      endereco_pais: "endereco", codigo_municipio_ibge: "endereco",
      indicador_ie: "fiscal", inscricao_estadual: "fiscal",
    };
    if (firstKey && fieldTab[firstKey]) setActiveTab(fieldTab[firstKey]);
  };

  const showTributacaoFederal = !prestadorSimplesNacional;
  const showAliquotasFederais = tributacaoFederalCodigo === "01";

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className={cn("mobile-native-dialog max-w-3xl max-h-[90vh] overflow-y-auto", isDark && "bg-card text-card-foreground border-border [&_input]:bg-input [&_input]:border-border [&_input]:text-foreground [&_textarea]:bg-input [&_textarea]:border-border [&_textarea]:text-foreground [&_[role=combobox]]:bg-input [&_[role=combobox]]:border-border [&_[role=combobox]]:text-foreground")}>
        <DialogHeader className="mobile-native-dialog-header">
          <DialogTitle className="flex items-center gap-2">
            <UserPlus className="h-5 w-5 text-primary" />
            {tomador || pdvCustomerId ? "Editar Cliente" : "Novo Cliente"}
          </DialogTitle>
        </DialogHeader>

        {lavaJatoAtivo && (
          <Tabs value={mainTab} onValueChange={(v) => setMainTab(v as "dados" | "carros")}>
            <TabsList className="grid w-full grid-cols-2">
              <TabsTrigger value="dados">Dados do cliente</TabsTrigger>
              <TabsTrigger value="carros">Carros</TabsTrigger>
            </TabsList>
          </Tabs>
        )}

        {lavaJatoAtivo && mainTab === "carros" && (
          <div className="space-y-4">
            <CustomerVehiclesTab
              companyId={effectiveCompanyId}
              customerId={pdvCustomerId || tomador?._pdvId || null}
              pendingVehicles={pendingVehicles}
              onPendingChange={setPendingVehicles}
            />
            <Button type="button" variant="outline" className="w-full" onClick={() => setMainTab("dados")}>
              Voltar aos dados do cliente
            </Button>
          </div>
        )}

        <Form {...form}>
          <form
            onSubmit={form.handleSubmit(onSubmit, onInvalid)}
            className={cn("space-y-4", lavaJatoAtivo && mainTab !== "dados" && "hidden")}
          >

            {/* Botão para Importar Cartão CNPJ - apenas para cliente sem cadastro fiscal */}
            {(!tomador || (!tomador._tomadorId && !!tomador._pdvId)) && (
              <div className="mb-4">
                {!showCNPJCardImport ? (
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => setShowCNPJCardImport(true)}
                    className="w-full border-dashed"
                  >
                    <FileUp className="h-4 w-4 mr-2" />
                    Importar Cartão CNPJ
                  </Button>
                ) : (
                  <Card className="border-primary/30 bg-primary/5">
                    <CardHeader className="pb-2">
                      <div className="flex items-center justify-between">
                        <CardTitle className="text-sm font-medium">
                          Importar Cartão CNPJ
                        </CardTitle>
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          onClick={handleCloseCNPJImport}
                        >
                          <X className="h-4 w-4" />
                        </Button>
                      </div>
                      <CardDescription className="text-xs">
                        Faça upload do PDF ou cole o texto copiado do Cartão CNPJ
                      </CardDescription>
                    </CardHeader>
                    <CardContent className="space-y-3">
                      {!extractedCNPJData ? (
                        <>
                          {/* Hidden PDF input */}
                          <input
                            ref={pdfInputRef}
                            type="file"
                            accept=".pdf"
                            className="hidden"
                            onChange={handlePdfSelect}
                          />
                          
                          {/* Upload PDF button */}
                          <Button
                            type="button"
                            variant="outline"
                            className="w-full border-dashed"
                            onClick={() => pdfInputRef.current?.click()}
                            disabled={isExtractingPdf}
                          >
                            {isExtractingPdf ? (
                              <>
                                <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                                Extraindo texto do PDF...
                              </>
                            ) : (
                              <>
                                <Upload className="h-4 w-4 mr-2" />
                                Upload PDF do Cartão CNPJ
                              </>
                            )}
                          </Button>

                          <div className="relative">
                            <div className="absolute inset-0 flex items-center">
                              <span className="w-full border-t" />
                            </div>
                            <div className="relative flex justify-center text-xs uppercase">
                              <span className="bg-background px-2 text-muted-foreground">ou cole o texto</span>
                            </div>
                          </div>

                          <Textarea
                            placeholder="Cole aqui o texto do Cartão CNPJ..."
                            value={cnpjCardText}
                            onChange={(e) => setCnpjCardText(e.target.value)}
                            rows={5}
                            className="text-xs"
                          />
                          <Button
                            type="button"
                            onClick={handleExtractCNPJCard}
                            disabled={!cnpjCardText.trim() || isExtractingPdf}
                            className="w-full"
                            size="sm"
                            variant="outline"
                          >
                            <FileUp className="h-4 w-4 mr-2" />
                            Extrair Dados
                          </Button>
                        </>
                      ) : (
                        <>
                          <div className="bg-muted/50 rounded-lg p-3 space-y-2 text-xs">
                            <div className="font-medium text-sm text-foreground mb-2">Dados Extraídos:</div>
                            <div className="grid grid-cols-2 gap-x-4 gap-y-1">
                              <span className="text-muted-foreground">CNPJ:</span>
                              <span className="font-mono">{extractedCNPJData.cnpj}</span>
                              <span className="text-muted-foreground">Razão Social:</span>
                              <span className="font-medium">{extractedCNPJData.razao_social}</span>
                              {extractedCNPJData.nome_fantasia && (
                                <>
                                  <span className="text-muted-foreground">Nome Fantasia:</span>
                                  <span>{extractedCNPJData.nome_fantasia}</span>
                                </>
                              )}
                              <span className="text-muted-foreground">Cidade/UF:</span>
                              <span>{extractedCNPJData.endereco_cidade}/{extractedCNPJData.endereco_uf}</span>
                              {extractedCNPJData.email && (
                                <>
                                  <span className="text-muted-foreground">Email:</span>
                                  <span>{extractedCNPJData.email}</span>
                                </>
                              )}
                              {extractedCNPJData.telefone && (
                                <>
                                  <span className="text-muted-foreground">Telefone:</span>
                                  <span>{extractedCNPJData.telefone}</span>
                                </>
                              )}
                              {extractedCNPJData.cnae_principal && (
                                <div className="col-span-2 border-t pt-2 mt-1">
                                  <span className="text-muted-foreground block mb-1">CNAE Principal:</span>
                                  <span className="block">{extractedCNPJData.cnae_principal} - {extractedCNPJData.cnae_principal_descricao}</span>
                                </div>
                              )}
                            </div>
                          </div>
                          <div className="flex gap-2">
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              className="flex-1"
                              onClick={() => setExtractedCNPJData(null)}
                            >
                              Voltar
                            </Button>
                            <Button
                              type="button"
                              size="sm"
                              className="flex-1"
                              onClick={handleApplyExtractedData}
                            >
                              Preencher Formulário
                            </Button>
                          </div>
                        </>
                      )}
                    </CardContent>
                  </Card>
                )}
              </div>
            )}

            {/* Navegação por Abas Organizadas */}
            <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full">
              <TabsList className="grid w-full grid-cols-4 h-auto p-1 bg-muted/60 rounded-xl gap-1">
                <TabsTrigger value="identificacao" className="text-xs py-2 data-[state=active]:bg-background data-[state=active]:shadow-sm rounded-lg flex items-center gap-1.5">
                  <UserPlus className="h-3.5 w-3.5 shrink-0" />
                  <span className="truncate">Identificação</span>
                </TabsTrigger>
                <TabsTrigger value="fiscal" className="text-xs py-2 data-[state=active]:bg-background data-[state=active]:shadow-sm rounded-lg flex items-center gap-1.5">
                  <Building2 className="h-3.5 w-3.5 shrink-0" />
                  <span className="truncate">Fiscal / IE</span>
                </TabsTrigger>
                <TabsTrigger value="endereco" className="text-xs py-2 data-[state=active]:bg-background data-[state=active]:shadow-sm rounded-lg flex items-center gap-1.5">
                  <MapPin className="h-3.5 w-3.5 shrink-0" />
                  <span className="truncate">Endereço</span>
                </TabsTrigger>
                <TabsTrigger value="servico" className="text-xs py-2 data-[state=active]:bg-background data-[state=active]:shadow-sm rounded-lg flex items-center gap-1.5">
                  <Receipt className="h-3.5 w-3.5 shrink-0" />
                  <span className="truncate">Serviço / Fiscal</span>
                </TabsTrigger>
              </TabsList>
            </Tabs>

            {activeTab === "identificacao" && (
              <div className="space-y-4 pt-1 animate-in fade-in duration-200">
                <Card className="border-muted/70 bg-card/40 shadow-none">
                  <CardHeader className="pb-3 pt-4 px-4">
                    <CardTitle className="text-sm font-semibold flex items-center gap-2">
                      <UserPlus className="h-4 w-4 text-primary" />
                      Dados Principais do Cliente
                    </CardTitle>
                    <CardDescription className="text-xs">
                      Informe as informações de identificação e contato principal.
                    </CardDescription>
                  </CardHeader>
                  <CardContent className="space-y-4 px-4 pb-4">
                    <FormField
                      control={form.control}
                      name="nome"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel className="text-xs font-medium">Nome / Razão Social *</FormLabel>
                          <FormControl>
                            <Input placeholder="Nome completo ou razão social da empresa" {...field} />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <FormField
                        control={form.control}
                        name="cpf_cnpj"
                        render={({ field }) => (
                          <FormItem>
                            <FormLabel className="text-xs font-medium">CPF ou CNPJ *</FormLabel>
                            <FormControl>
                              <Input
                                placeholder="000.000.000-00 ou 00.000.000/0000-00"
                                inputMode="numeric"
                                maxLength={18}
                                {...field}
                                onChange={(e) => {
                                  const d = e.target.value.replace(/\D/g, "").slice(0, 14);
                                  let masked = d;
                                  if (d.length <= 11) {
                                    masked = d
                                      .replace(/^(\d{3})(\d)/, "$1.$2")
                                      .replace(/^(\d{3})\.(\d{3})(\d)/, "$1.$2.$3")
                                      .replace(/\.(\d{3})(\d)/, ".$1-$2");
                                  } else {
                                    masked = d
                                      .replace(/^(\d{2})(\d)/, "$1.$2")
                                      .replace(/^(\d{2})\.(\d{3})(\d)/, "$1.$2.$3")
                                      .replace(/\.(\d{3})(\d)/, ".$1/$2")
                                      .replace(/(\d{4})(\d)/, "$1-$2");
                                  }
                                  field.onChange(masked);
                                  if (d.length === 14) form.setValue("tipo_pessoa", "juridica");
                                  else if (d.length === 11) form.setValue("tipo_pessoa", "fisica");
                                }}
                              />
                            </FormControl>
                            <FormMessage />
                          </FormItem>
                        )}
                      />

                      <FormField
                        control={form.control}
                        name="tipo_pessoa"
                        render={({ field }) => (
                          <FormItem>
                            <FormLabel className="text-xs font-medium">Tipo de Pessoa</FormLabel>
                            <Select onValueChange={field.onChange} value={field.value || "fisica"}>
                              <FormControl>
                                <SelectTrigger>
                                  <SelectValue placeholder="Selecione o tipo" />
                                </SelectTrigger>
                              </FormControl>
                              <SelectContent>
                                <SelectItem value="fisica">Pessoa Física (CPF)</SelectItem>
                                <SelectItem value="juridica">Pessoa Jurídica (CNPJ)</SelectItem>
                                <SelectItem value="estrangeiro">Estrangeiro</SelectItem>
                              </SelectContent>
                            </Select>
                            <FormMessage />
                          </FormItem>
                        )}
                      />
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <FormField
                        control={form.control}
                        name="telefone"
                        render={({ field }) => (
                          <FormItem>
                            <FormLabel className="text-xs font-medium">Telefone / Celular</FormLabel>
                            <FormControl>
                              <Input
                                placeholder="(00) 00000-0000"
                                inputMode="tel"
                                maxLength={15}
                                {...field}
                                onChange={(e) => field.onChange(maskPhone(e.target.value))}
                              />
                            </FormControl>
                            <FormMessage />
                          </FormItem>
                        )}
                      />

                      <FormField
                        control={form.control}
                        name="telefone_secundario"
                        render={({ field }) => (
                          <FormItem>
                            <FormLabel className="text-xs font-medium">Telefone Secundário / WhatsApp</FormLabel>
                            <FormControl>
                              <Input
                                placeholder="(00) 00000-0000"
                                inputMode="tel"
                                maxLength={15}
                                {...field}
                                onChange={(e) => field.onChange(maskPhone(e.target.value))}
                              />
                            </FormControl>
                            <FormMessage />
                          </FormItem>
                        )}
                      />
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <FormField
                        control={form.control}
                        name="email"
                        render={({ field }) => (
                          <FormItem>
                            <FormLabel className="text-xs font-medium">E-mail Principal</FormLabel>
                            <FormControl>
                              <Input type="email" placeholder="email@exemplo.com" {...field} />
                            </FormControl>
                            <FormMessage />
                          </FormItem>
                        )}
                      />

                      <FormField
                        control={form.control}
                        name="email_secundario"
                        render={({ field }) => (
                          <FormItem>
                            <FormLabel className="text-xs font-medium">E-mail Secundário / Financeiro</FormLabel>
                            <FormControl>
                              <Input type="email" placeholder="financeiro@exemplo.com" {...field} />
                            </FormControl>
                            <FormMessage />
                          </FormItem>
                        )}
                      />
                    </div>

                    <FormField
                      control={form.control}
                      name="responsavel_contato"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel className="text-xs font-medium">Responsável / Contato</FormLabel>
                          <FormControl>
                            <Input placeholder="Nome do comprador ou pessoa de contato" {...field} />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                  </CardContent>
                </Card>

                <div className="flex justify-end gap-2">
                  <Button type="button" variant="secondary" size="sm" onClick={() => setActiveTab("fiscal")}>
                    Avançar para Fiscal →
                  </Button>
                </div>
              </div>
            )}

            <Accordion type="multiple" defaultValue={["fiscal", "endereco", "servico", "prestador", "localizacao", "reducao", "tributacao_federal", "issqn"]} className="w-full">
              {/* Dados Fiscais / Inscrições */}
              <AccordionItem value="fiscal" className={activeTab === "fiscal" ? "block" : "hidden"}>
                <AccordionTrigger className="hover:no-underline hidden">
                  <div className="flex items-center gap-2">
                    <Building2 className="h-4 w-4 text-muted-foreground" />
                    <span>Dados Fiscais / Inscrições</span>
                  </div>
                </AccordionTrigger>
                <AccordionContent className="space-y-4 pt-2">
                  <div className="flex justify-start">
                    <Button type="button" variant="ghost" size="sm" onClick={() => setActiveTab("identificacao")}>
                      ← Voltar para Identificação
                    </Button>
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    <FormField
                      control={form.control}
                      name="nome_fantasia"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Nome Fantasia</FormLabel>
                          <FormControl>
                            <Input placeholder="Nome fantasia" {...field} />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />

                    <FormField
                      control={form.control}
                      name="regime_tributario_tomador"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Regime Tributário</FormLabel>
                          <Select
                            value={field.value || "__none__"}
                            onValueChange={(v) => field.onChange(v === "__none__" ? "" : v)}
                          >
                            <FormControl>
                              <SelectTrigger>
                                <SelectValue placeholder="Selecione" />
                              </SelectTrigger>
                            </FormControl>
                            <SelectContent>
                              <SelectItem value="__none__">--</SelectItem>
                              {REGIME_TRIBUTARIO_OPTIONS.map((o) => (
                                <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>
                              ))}
                              <SelectItem value="mei">MEI</SelectItem>
                              <SelectItem value="pessoa_fisica">Pessoa Física</SelectItem>
                            </SelectContent>
                          </Select>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    <FormField
                      control={form.control}
                      name="indicador_ie"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Indicador de IE (NF-e)</FormLabel>
                          <Select
                            value={field.value || "nao_contribuinte"}
                            onValueChange={field.onChange}
                          >
                            <FormControl>
                              <SelectTrigger>
                                <SelectValue placeholder="Selecione" />
                              </SelectTrigger>
                            </FormControl>
                            <SelectContent>
                              <SelectItem value="contribuinte">1 – Contribuinte de ICMS</SelectItem>
                              <SelectItem value="isento">2 – Contribuinte isento de IE</SelectItem>
                              <SelectItem value="nao_contribuinte">9 – Não contribuinte</SelectItem>
                            </SelectContent>
                          </Select>
                          <FormDescription>Define como a Inscrição Estadual é enviada na nota.</FormDescription>
                          <FormMessage />
                        </FormItem>
                      )}
                    />

                    <FormField
                      control={form.control}
                      name="inscricao_estadual"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Inscrição Estadual (IE)</FormLabel>
                          <FormControl>
                            <Input
                              placeholder={indicadorIe === "isento" ? "ISENTO" : "Somente números"}
                              disabled={indicadorIe !== "contribuinte"}
                              {...field}
                            />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    <FormField
                      control={form.control}
                      name="inscricao_municipal"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Inscrição Municipal</FormLabel>
                          <FormControl>
                            <Input placeholder="IM" {...field} />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />

                    <FormField
                      control={form.control}
                      name="inscricao_suframa"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Inscrição SUFRAMA</FormLabel>
                          <FormControl>
                            <Input placeholder="SUFRAMA" {...field} />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    <FormField
                      control={form.control}
                      name="contribuinte_icms"
                      render={({ field }) => (
                        <FormItem className="flex items-center justify-between rounded-lg border p-3">
                          <div className="space-y-0.5">
                            <FormLabel>Contribuinte de ICMS</FormLabel>
                            <FormDescription>Marque se o cliente possui IE ativa.</FormDescription>
                          </div>
                          <FormControl>
                            <Switch checked={!!field.value} onCheckedChange={field.onChange} />
                          </FormControl>
                        </FormItem>
                      )}
                    />

                    <FormField
                      control={form.control}
                      name="consumidor_final"
                      render={({ field }) => (
                        <FormItem className="flex items-center justify-between rounded-lg border p-3">
                          <div className="space-y-0.5">
                            <FormLabel>Consumidor Final</FormLabel>
                            <FormDescription>Usado na indicação de consumidor final da NF-e.</FormDescription>
                          </div>
                          <FormControl>
                            <Switch checked={!!field.value} onCheckedChange={field.onChange} />
                          </FormControl>
                        </FormItem>
                      )}
                    />
                  </div>

                  <div className="flex justify-end gap-2 pt-1">
                    <Button type="button" variant="secondary" size="sm" onClick={() => setActiveTab("endereco")}>
                      Avançar para Endereço →
                    </Button>
                  </div>
                </AccordionContent>
              </AccordionItem>

              {/* Endereço */}
              <AccordionItem value="endereco" className={activeTab === "endereco" ? "block" : "hidden"}>
                <AccordionTrigger className="hover:no-underline hidden">
                  <div className="flex items-center gap-2">
                    <MapPin className="h-4 w-4 text-muted-foreground" />
                    <span>Endereço</span>
                  </div>
                </AccordionTrigger>
                <AccordionContent className="space-y-4 pt-2">
                  <div className="flex justify-start">
                    <Button type="button" variant="ghost" size="sm" onClick={() => setActiveTab("fiscal")}>
                      ← Voltar para Fiscal / IE
                    </Button>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <FormField
                      control={form.control}
                      name="endereco_cep"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>CEP</FormLabel>
                          <div className="flex items-center gap-2">
                            <FormControl>
                              <Input
                                placeholder="00000-000"
                                inputMode="numeric"
                                maxLength={9}
                                {...field}
                                onChange={(e) => {
                                  const digits = e.target.value.replace(/\D/g, "").slice(0, 8);
                                  const masked = digits.length > 5 ? `${digits.slice(0, 5)}-${digits.slice(5)}` : digits;
                                  field.onChange(masked);
                                }}
                                onBlur={(e) => {
                                  field.onBlur();
                                  handleCepLookup(e.target.value);
                                }}
                              />
                            </FormControl>
                            {isLoadingCep && <Loader2 className="h-4 w-4 animate-spin text-muted-foreground shrink-0" />}
                          </div>
                          <FormMessage />
                        </FormItem>
                      )}
                    />

                    <FormField
                      control={form.control}
                      name="codigo_municipio_ibge"
                      render={({ field }) => (
                        <FormItem className="sm:col-span-2">
                          <FormLabel>Código IBGE do Município</FormLabel>
                          <FormControl>
                            <Input placeholder="Ex.: 2111300" inputMode="numeric" maxLength={7} {...field} />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                    <FormField
                      control={form.control}
                      name="endereco_rua"
                      render={({ field }) => (
                        <FormItem className="sm:col-span-3">
                          <FormLabel>Logradouro</FormLabel>
                          <FormControl>
                            <Input placeholder="Rua, Av., etc." {...field} />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />

                    <FormField
                      control={form.control}
                      name="endereco_numero"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Número</FormLabel>
                          <FormControl>
                            <Input placeholder="Nº" {...field} />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <FormField
                      control={form.control}
                      name="endereco_bairro"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Bairro</FormLabel>
                          <FormControl>
                            <Input placeholder="Bairro" {...field} />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />

                    <FormField
                      control={form.control}
                      name="endereco_complemento"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Complemento</FormLabel>
                          <FormControl>
                            <Input placeholder="Sala, bloco, etc." {...field} />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                    <FormField
                      control={form.control}
                      name="endereco_pais"
                      render={({ field }) => (
                        <FormItem className="sm:col-span-2">
                          <FormLabel>País</FormLabel>
                          <Select
                            value={field.value || "Brasil"}
                            onValueChange={field.onChange}
                          >
                            <FormControl>
                              <SelectTrigger>
                                <SelectValue placeholder="Selecione o país" />
                              </SelectTrigger>
                            </FormControl>
                            <SelectContent>
                              {PAISES_COMUNS.map((pais) => (
                                <SelectItem key={pais} value={pais}>{pais}</SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                          <FormMessage />
                        </FormItem>
                      )}
                    />

                    <FormField
                      control={form.control}
                      name="endereco_cidade"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Município</FormLabel>
                          <FormControl>
                            <Input placeholder="Cidade" {...field} />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />

                    <FormField
                      control={form.control}
                      name="endereco_uf"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>UF</FormLabel>
                          <Select
                            value={field.value || "__none__"}
                            onValueChange={(value) => field.onChange(value === "__none__" ? "" : value)}
                          >
                            <FormControl>
                              <SelectTrigger>
                                <SelectValue placeholder="UF" />
                              </SelectTrigger>
                            </FormControl>
                            <SelectContent>
                              <SelectItem value="__none__">--</SelectItem>
                              {UF_OPTIONS.map((uf) => (
                                <SelectItem key={uf} value={uf}>
                                  {uf}
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                  </div>

                  <div className="flex justify-end gap-2 pt-1">
                    <Button type="button" variant="secondary" size="sm" onClick={() => setActiveTab("servico")}>
                      Avançar para Serviço →
                    </Button>
                  </div>
                </AccordionContent>
              </AccordionItem>

              {/* Dados do Serviço */}
              <AccordionItem value="servico" id="accordion-servico" className={activeTab === "servico" ? "block" : "hidden"}>
                <AccordionTrigger className="hover:no-underline hidden">
                  <div className="flex items-center gap-2">
                    <FileText className="h-4 w-4 text-muted-foreground" />
                    <span>Dados do Serviço</span>
                  </div>
                </AccordionTrigger>
                <AccordionContent className="space-y-4 pt-2">
                  <div className="flex justify-start">
                    <Button type="button" variant="ghost" size="sm" onClick={() => setActiveTab("endereco")}>
                      ← Voltar para Endereço
                    </Button>
                  </div>
                  <FormField
                    control={form.control}
                    name="descricao_servico_padrao"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Descrição do Serviço Padrão</FormLabel>
                        <FormControl>
                          <Textarea 
                            placeholder="Descrição padrão do serviço prestado..."
                            rows={2}
                            {...field} 
                          />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <FormField
                      control={form.control}
                      name="cnae_servico"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>CNAE do Serviço</FormLabel>
                          <FormControl>
                            <Input placeholder="0000-0/00" {...field} />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />

                    <FormField
                      control={form.control}
                      name="sub_cnae_servico"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>SubCNAE do Serviço</FormLabel>
                          <FormControl>
                            <Input placeholder="Código SubCNAE" {...field} />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                  </div>

                  <FormField
                    control={form.control}
                    name="nbs"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Código NBS</FormLabel>
                        <FormControl>
                          <Input placeholder="Número NBS (Nomenclatura Brasileira de Serviços)" {...field} />
                        </FormControl>
                        <FormDescription>
                          Nomenclatura Brasileira de Serviços - código para classificação do serviço
                        </FormDescription>
                        <FormMessage />
                      </FormItem>
                    )}
                  />

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                    <FormField
                      control={form.control}
                      name="valor_servico_padrao"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Valor Padrão (R$)</FormLabel>
                          <FormControl>
                            <Input placeholder="1.000,00" {...field} />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />

                    <FormField
                      control={form.control}
                      name="quantidade_servicos"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Quantidade</FormLabel>
                          <FormControl>
                            <Input type="number" placeholder="1" min="0" {...field} />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />

                    <FormField
                      control={form.control}
                      name="aliquota_iss"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Alíquota ISS (%)</FormLabel>
                          <FormControl>
                            <Input placeholder="2,00" {...field} />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <FormField
                      control={form.control}
                      name="tipo_tributacao"
                      render={({ field }) => {
                        // When Simples Nacional, ensure the value shows correctly
                        const displayValue = prestadorSimplesNacional 
                          ? "tributavel_sn" 
                          : (field.value || "__none__");
                        
                        return (
                          <FormItem>
                            <FormLabel>Tipo de Tributação</FormLabel>
                            <Select
                              value={displayValue}
                              onValueChange={(value) => field.onChange(value === "__none__" ? "" : value)}
                              disabled={prestadorSimplesNacional}
                            >
                              <FormControl>
                                <SelectTrigger>
                                  <SelectValue placeholder="Selecione" />
                                </SelectTrigger>
                              </FormControl>
                              <SelectContent>
                                <SelectItem value="__none__">--</SelectItem>
                                {TIPO_TRIBUTACAO_OPTIONS.map((opt) => (
                                  <SelectItem key={opt.value} value={opt.value}>
                                    {opt.label}
                                  </SelectItem>
                                ))}
                              </SelectContent>
                            </Select>
                            {prestadorSimplesNacional && (
                              <FormDescription>Preenchido automaticamente (Simples Nacional)</FormDescription>
                            )}
                            <FormMessage />
                          </FormItem>
                        );
                      }}
                    />

                    <FormField
                      control={form.control}
                      name="tipo_recolhimento"
                      render={({ field }) => {
                        // When Simples Nacional, ensure the value shows correctly
                        const displayValue = prestadorSimplesNacional 
                          ? "proprio" 
                          : (field.value || "__none__");
                        
                        return (
                          <FormItem>
                            <FormLabel>Tipo de Recolhimento</FormLabel>
                            <Select
                              value={displayValue}
                              onValueChange={(value) => field.onChange(value === "__none__" ? "" : value)}
                              disabled={prestadorSimplesNacional}
                            >
                              <FormControl>
                                <SelectTrigger>
                                  <SelectValue placeholder="Selecione" />
                                </SelectTrigger>
                              </FormControl>
                              <SelectContent>
                                <SelectItem value="__none__">--</SelectItem>
                                {TIPO_RECOLHIMENTO_OPTIONS.map((opt) => (
                                  <SelectItem key={opt.value} value={opt.value}>
                                    {opt.label}
                                  </SelectItem>
                                ))}
                              </SelectContent>
                            </Select>
                            {prestadorSimplesNacional && (
                              <FormDescription>Preenchido automaticamente (Simples Nacional)</FormDescription>
                            )}
                            <FormMessage />
                          </FormItem>
                        );
                      }}
                    />
                  </div>

                  <div className="flex justify-end gap-2 pt-1">
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      onClick={() => {
                        const el = document.getElementById("accordion-prestador");
                        el?.scrollIntoView({ behavior: "smooth", block: "start" });
                      }}
                    >
                      Continuar para Prestador de Serviço →
                    </Button>
                  </div>
                </AccordionContent>
              </AccordionItem>

              {/* 1. Dados do Prestador */}
              <AccordionItem value="prestador" id="accordion-prestador" className={activeTab === "servico" ? "block" : "hidden"}>
                <AccordionTrigger className="hover:no-underline">
                  <div className="flex items-center gap-2">
                    <Building2 className="h-4 w-4 text-muted-foreground" />
                    <span>Dados do Prestador de Serviço</span>
                    {prestadorSimplesNacional && (
                      <Badge variant="secondary" className="ml-2 text-xs">Simples Nacional</Badge>
                    )}
                  </div>
                </AccordionTrigger>
                <AccordionContent className="space-y-4 pt-4">
                  <FormField
                    control={form.control}
                    name="prestador_simples_nacional"
                    render={({ field }) => (
                      <FormItem className="flex flex-row items-center justify-between rounded-lg border p-3">
                        <div className="space-y-0.5">
                          <FormLabel>Empresa prestadora é optante do Simples Nacional?</FormLabel>
                          <FormDescription>
                            Se sim, a tributação será "Tributável S.N." e recolhimento "Próprio"
                          </FormDescription>
                        </div>
                        <FormControl>
                          <Switch
                            checked={field.value}
                            onCheckedChange={field.onChange}
                          />
                        </FormControl>
                      </FormItem>
                    )}
                  />

                  <FormField
                    control={form.control}
                    name="prestador_regime_tributario"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Regime Tributário da Empresa Prestadora</FormLabel>
                        <Select
                          value={field.value || "__none__"}
                          onValueChange={(value) => field.onChange(value === "__none__" ? "" : value)}
                        >
                          <FormControl>
                            <SelectTrigger>
                              <SelectValue placeholder="Selecione o regime" />
                            </SelectTrigger>
                          </FormControl>
                          <SelectContent>
                            <SelectItem value="__none__">--</SelectItem>
                            {REGIME_TRIBUTARIO_OPTIONS.map((opt) => (
                              <SelectItem key={opt.value} value={opt.value}>
                                {opt.label}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                </AccordionContent>
              </AccordionItem>

              {/* 2. Localização do Tomador */}
              <AccordionItem value="localizacao" className={activeTab === "servico" ? "block" : "hidden"}>
                <AccordionTrigger className="hover:no-underline">
                  <div className="flex items-center gap-2">
                    <MapPin className="h-4 w-4 text-muted-foreground" />
                    <span>Local da Prestação do Serviço</span>
                  </div>
                </AccordionTrigger>
                <AccordionContent className="space-y-4 pt-4">
                  <FormField
                    control={form.control}
                    name="tomador_localizado"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Tomador localizado</FormLabel>
                        <Select
                          value={field.value || "brasil"}
                          onValueChange={field.onChange}
                        >
                          <FormControl>
                            <SelectTrigger>
                              <SelectValue placeholder="Selecione" />
                            </SelectTrigger>
                          </FormControl>
                          <SelectContent>
                            <SelectItem value="brasil">Dentro do Brasil</SelectItem>
                            <SelectItem value="exterior">Fora do Brasil</SelectItem>
                          </SelectContent>
                        </Select>
                        <FormMessage />
                      </FormItem>
                    )}
                  />

                  <FormField
                    control={form.control}
                    name="local_prestacao_pais"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>País {tomadorLocalizado === "exterior" && "*"}</FormLabel>
                        <Select
                          value={field.value || "Brasil"}
                          onValueChange={field.onChange}
                          disabled={tomadorLocalizado === "brasil"}
                        >
                          <FormControl>
                            <SelectTrigger>
                              <SelectValue placeholder="Selecione o país" />
                            </SelectTrigger>
                          </FormControl>
                          <SelectContent>
                            {PAISES_COMUNS.map((pais) => (
                              <SelectItem key={pais} value={pais}>
                                {pais}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                        <FormMessage />
                      </FormItem>
                    )}
                  />

                  {tomadorLocalizado === "brasil" && (
                    <div className="grid grid-cols-3 gap-4">
                      <FormField
                        control={form.control}
                        name="local_prestacao_municipio"
                        render={({ field }) => (
                          <FormItem className="col-span-2">
                            <FormLabel>Município *</FormLabel>
                            <FormControl>
                              <Input placeholder="Cidade" {...field} />
                            </FormControl>
                            <FormMessage />
                          </FormItem>
                        )}
                      />

                      <FormField
                        control={form.control}
                        name="local_prestacao_uf"
                        render={({ field }) => (
                          <FormItem>
                            <FormLabel>UF *</FormLabel>
                            <Select
                              value={field.value || "__none__"}
                              onValueChange={(value) => field.onChange(value === "__none__" ? "" : value)}
                            >
                              <FormControl>
                                <SelectTrigger>
                                  <SelectValue placeholder="UF" />
                                </SelectTrigger>
                              </FormControl>
                              <SelectContent>
                                <SelectItem value="__none__">--</SelectItem>
                                {UF_OPTIONS.map((uf) => (
                                  <SelectItem key={uf} value={uf}>
                                    {uf}
                                  </SelectItem>
                                ))}
                              </SelectContent>
                            </Select>
                            <FormMessage />
                          </FormItem>
                        )}
                      />
                    </div>
                  )}
                </AccordionContent>
              </AccordionItem>

              {/* 3. Redução de Base de Cálculo */}
              <AccordionItem value="reducao" className={activeTab === "servico" ? "block" : "hidden"}>
                <AccordionTrigger className="hover:no-underline">
                  <div className="flex items-center gap-2">
                    <Calculator className="h-4 w-4 text-muted-foreground" />
                    <span>Redução de Base de Cálculo</span>
                    {possuiReducaoBase && (
                      <Badge variant="secondary" className="ml-2 text-xs">Ativa</Badge>
                    )}
                  </div>
                </AccordionTrigger>
                <AccordionContent className="space-y-4 pt-4">
                  <FormField
                    control={form.control}
                    name="possui_reducao_base"
                    render={({ field }) => (
                      <FormItem className="flex flex-row items-center justify-between rounded-lg border p-3">
                        <div className="space-y-0.5">
                          <FormLabel>Há redução de base do serviço?</FormLabel>
                        </div>
                        <FormControl>
                          <Switch
                            checked={field.value}
                            onCheckedChange={field.onChange}
                          />
                        </FormControl>
                      </FormItem>
                    )}
                  />

                  {possuiReducaoBase && (
                    <div className="grid grid-cols-2 gap-4">
                      <FormField
                        control={form.control}
                        name="reducao_tipo"
                        render={({ field }) => (
                          <FormItem>
                            <FormLabel>Tipo de Redução *</FormLabel>
                            <Select
                              value={field.value || "__none__"}
                              onValueChange={(value) => field.onChange(value === "__none__" ? "" : value)}
                            >
                              <FormControl>
                                <SelectTrigger>
                                  <SelectValue placeholder="Selecione" />
                                </SelectTrigger>
                              </FormControl>
                              <SelectContent>
                                <SelectItem value="__none__">--</SelectItem>
                                <SelectItem value="percentual">Percentual (%)</SelectItem>
                                <SelectItem value="valor_monetario">Valor Monetário (R$)</SelectItem>
                              </SelectContent>
                            </Select>
                            <FormMessage />
                          </FormItem>
                        )}
                      />

                      <FormField
                        control={form.control}
                        name="reducao_valor"
                        render={({ field }) => (
                          <FormItem>
                            <FormLabel>Valor da Redução *</FormLabel>
                            <FormControl>
                              <Input placeholder="0,00" {...field} />
                            </FormControl>
                            <FormMessage />
                          </FormItem>
                        )}
                      />
                    </div>
                  )}
                </AccordionContent>
              </AccordionItem>

              {/* 4. Tributação Federal (PIS/COFINS/CSLL) */}
              <AccordionItem value="tributacao_federal" className={activeTab === "servico" ? "block" : "hidden"}>
                <AccordionTrigger className="hover:no-underline">
                  <div className="flex items-center gap-2">
                    <Receipt className="h-4 w-4 text-muted-foreground" />
                    <span>Tributação Federal (PIS/COFINS/CSLL)</span>
                    {prestadorSimplesNacional && (
                      <Badge variant="outline" className="ml-2 text-xs">Isento - Simples Nacional</Badge>
                    )}
                  </div>
                </AccordionTrigger>
                <AccordionContent className="space-y-4 pt-4">
                  {prestadorSimplesNacional && (
                    <div className="rounded-lg border border-blue-200 bg-blue-50 p-3 text-sm text-blue-800">
                      Empresa prestadora é optante do Simples Nacional. Tributação Federal definida automaticamente como "00 – Nenhum".
                    </div>
                  )}

                  <FormField
                    control={form.control}
                    name="tributacao_federal_codigo"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Código de Tributação Federal</FormLabel>
                        <Select
                          value={field.value || "__none__"}
                          onValueChange={(value) => field.onChange(value === "__none__" ? "" : value)}
                          disabled={prestadorSimplesNacional}
                        >
                          <FormControl>
                            <SelectTrigger>
                              <SelectValue placeholder="Selecione o código" />
                            </SelectTrigger>
                          </FormControl>
                          <SelectContent>
                            <SelectItem value="__none__">--</SelectItem>
                            {TRIBUTACAO_FEDERAL_OPTIONS.map((opt) => (
                              <SelectItem key={opt.value} value={opt.value}>
                                {opt.label}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                        <FormMessage />
                      </FormItem>
                    )}
                  />

                  {showTributacaoFederal && showAliquotasFederais && (
                    <>
                      <FormField
                        control={form.control}
                        name="retencao_pis_cofins_csll"
                        render={({ field }) => (
                          <FormItem>
                            <FormLabel>Tipo de Retenção PIS/COFINS/CSLL *</FormLabel>
                            <Select
                              value={field.value || "__none__"}
                              onValueChange={(value) => field.onChange(value === "__none__" ? "" : value)}
                            >
                              <FormControl>
                                <SelectTrigger>
                                  <SelectValue placeholder="Selecione" />
                                </SelectTrigger>
                              </FormControl>
                              <SelectContent>
                                <SelectItem value="__none__">--</SelectItem>
                                <SelectItem value="retido">Retido</SelectItem>
                                <SelectItem value="nao_retido">Não Retido</SelectItem>
                              </SelectContent>
                            </Select>
                            <FormMessage />
                          </FormItem>
                        )}
                      />

                      <div className="grid grid-cols-3 gap-4">
                        <FormField
                          control={form.control}
                          name="aliquota_pis"
                          render={({ field }) => (
                            <FormItem>
                              <FormLabel>Alíquota PIS (%) *</FormLabel>
                              <FormControl>
                                <Input placeholder="0,0000" {...field} />
                              </FormControl>
                              <FormMessage />
                            </FormItem>
                          )}
                        />

                        <FormField
                          control={form.control}
                          name="aliquota_cofins"
                          render={({ field }) => (
                            <FormItem>
                              <FormLabel>Alíquota COFINS (%) *</FormLabel>
                              <FormControl>
                                <Input placeholder="0,0000" {...field} />
                              </FormControl>
                              <FormMessage />
                            </FormItem>
                          )}
                        />

                        <FormField
                          control={form.control}
                          name="aliquota_csll"
                          render={({ field }) => (
                            <FormItem>
                              <FormLabel>Alíquota CSLL (%)</FormLabel>
                              <FormControl>
                                <Input placeholder="0,0000" {...field} />
                              </FormControl>
                              <FormMessage />
                            </FormItem>
                          )}
                        />
                      </div>
                    </>
                  )}
                </AccordionContent>
              </AccordionItem>

              {/* 5. ISSQN */}
              <AccordionItem value="issqn" className={activeTab === "servico" ? "block" : "hidden"}>
                <AccordionTrigger className="hover:no-underline">
                  <div className="flex items-center gap-2">
                    <Receipt className="h-4 w-4 text-muted-foreground" />
                    <span>ISSQN</span>
                  </div>
                </AccordionTrigger>
                <AccordionContent className="space-y-4 pt-4">
                  <FormField
                    control={form.control}
                    name="issqn_suspenso"
                    render={({ field }) => (
                      <FormItem className="flex flex-row items-center justify-between rounded-lg border p-3">
                        <div className="space-y-0.5">
                          <FormLabel>A exigibilidade do recolhimento do ISSQN está suspensa?</FormLabel>
                        </div>
                        <FormControl>
                          <Switch
                            checked={field.value}
                            onCheckedChange={field.onChange}
                          />
                        </FormControl>
                      </FormItem>
                    )}
                  />

                  <FormField
                    control={form.control}
                    name="issqn_retido_tomador"
                    render={({ field }) => (
                      <FormItem className="flex flex-row items-center justify-between rounded-lg border p-3">
                        <div className="space-y-0.5">
                          <FormLabel>Há retenção do ISSQN pelo tomador ou intermediário?</FormLabel>
                        </div>
                        <FormControl>
                          <Switch
                            checked={field.value}
                            onCheckedChange={field.onChange}
                          />
                        </FormControl>
                      </FormItem>
                    )}
                  />

                  <FormField
                    control={form.control}
                    name="issqn_beneficio_municipal"
                    render={({ field }) => (
                      <FormItem className="flex flex-row items-center justify-between rounded-lg border p-3">
                        <div className="space-y-0.5">
                          <FormLabel>O serviço está amparado por benefício municipal?</FormLabel>
                        </div>
                        <FormControl>
                          <Switch
                            checked={field.value}
                            onCheckedChange={field.onChange}
                          />
                        </FormControl>
                      </FormItem>
                    )}
                  />

                  <div className="flex justify-start gap-2 pt-1">
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      onClick={() => {
                        const el = document.getElementById("accordion-servico");
                        el?.scrollIntoView({ behavior: "smooth", block: "start" });
                      }}
                    >
                      ↑ Voltar ao início de Serviço
                    </Button>
                  </div>
                </AccordionContent>
              </AccordionItem>
            </Accordion>

            {/* Observações */}
            <FormField
              control={form.control}
              name="observacoes"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Observações</FormLabel>
                  <FormControl>
                    <Textarea 
                      placeholder="Observações gerais..."
                      rows={2}
                      {...field} 
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            <div className="mobile-native-dialog-footer flex gap-2 pt-4">
              <Button
                type="button"
                variant="outline"
                className="flex-1"
                onClick={() => onOpenChange(false)}
              >
                Cancelar
              </Button>
              <Button
                type="submit"
                className="flex-1"
                disabled={isSubmitting}
              >
                {isSubmitting ? (
                  <>
                    <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                    Salvando...
                  </>
                ) : (
                  tomador ? "Salvar Alterações" : "Cadastrar Cliente"
                )}
              </Button>
            </div>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  );
}
