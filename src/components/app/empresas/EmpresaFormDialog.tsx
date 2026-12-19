import { useState, useEffect, useRef } from "react";
import { FieldErrors, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { toast } from "sonner";
import { loadPdfJs } from "@/lib/pdf-worker";
import {
  Dialog,
  DialogContent,
  DialogDescription,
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
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectSeparator,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Switch } from "@/components/ui/switch";
import { Loader2, Users, X, ShoppingCart, FileText as FileTextIcon, Wallet, Package, User, Building2, KeyRound, FolderOpen, Upload, FileUp, Calculator, BookOpen, Globe } from "lucide-react";
import { CERTIFICATE_TYPES } from "@/lib/constants";
import { GovAccessTab } from "./GovAccessTab";
import { SiteSubmodulesSelector } from "./SiteSubmodulesSelector";
import { DirectoryInputWithActions } from "./DirectoryInputWithActions";
import { AccessLogsReport } from "../config/AccessLogsReport";
import { PlanoAcessosTab } from "./PlanoAcessosTab";
import { parseCNPJCard, isValidCNPJCardText, CNPJCardData } from "@/lib/cnpj-card-parser";
import { ResponsabilidadeTecnicaTab } from "./ResponsabilidadeTecnicaTab";


const DEPARTMENTS = ["processual", "fiscal", "contabil", "dp", "financeiro"] as const;
type DepartmentType = typeof DEPARTMENTS[number];

const DEPARTMENT_LABELS: Record<DepartmentType, string> = {
  processual: "Processual",
  fiscal: "Fiscal",
  contabil: "Contábil",
  dp: "Departamento Pessoal",
  financeiro: "Financeiro",
};

const REGIME_TRIBUTARIO_OPTIONS = [
  { value: "mei", label: "MEI" },
  { value: "simples", label: "Simples Nacional" },
  { value: "simples_excesso_sublimite", label: "Simples Nacional - Excesso Sublimite" },
  { value: "lucro_presumido", label: "Lucro Presumido" },
  { value: "lucro_real", label: "Lucro Real" },
  { value: "regime_normal", label: "Regime Normal" },
];

const REGIME_TRIBUTARIO_LABELS = REGIME_TRIBUTARIO_OPTIONS.reduce<Record<string, string>>((acc, option) => {
  acc[option.value] = option.label;
  return acc;
}, {});

const normalizeRegimeTributario = (value?: string | null) => {
  const raw = String(value ?? "").trim();
  if (!raw) return "";

  const key = raw
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[\s_-]/g, "");

  const map: Record<string, string> = {
    mei: "mei",
    simplesnacionalmei: "mei",
    microempreendedorindividual: "mei",
    simples: "simples",
    simplesnacional: "simples",
    simplesnacionalexcessosublimite: "simples_excesso_sublimite",
    simplesexcessosublimite: "simples_excesso_sublimite",
    excessosublimite: "simples_excesso_sublimite",
    lucropresumido: "lucro_presumido",
    presumido: "lucro_presumido",
    lucroreal: "lucro_real",
    real: "lucro_real",
    regimenormal: "regime_normal",
    normal: "regime_normal",
  };

  return map[key] ?? raw;
};

// CNPJ validation function
const validateCNPJ = (cnpj: string): boolean => {
  if (!cnpj) return true; // Allow empty for PF
  const cleaned = cnpj.replace(/[^\d]/g, '');
  
  if (cleaned.length !== 14) return false;
  if (/^(\d)\1+$/.test(cleaned)) return false;
  
  let sum = 0;
  let weight = 5;
  for (let i = 0; i < 12; i++) {
    sum += parseInt(cleaned[i]) * weight;
    weight = weight === 2 ? 9 : weight - 1;
  }
  let digit = sum % 11 < 2 ? 0 : 11 - (sum % 11);
  if (parseInt(cleaned[12]) !== digit) return false;
  
  sum = 0;
  weight = 6;
  for (let i = 0; i < 13; i++) {
    sum += parseInt(cleaned[i]) * weight;
    weight = weight === 2 ? 9 : weight - 1;
  }
  digit = sum % 11 < 2 ? 0 : 11 - (sum % 11);
  if (parseInt(cleaned[13]) !== digit) return false;
  
  return true;
};

// CPF validation function
const validateCPF = (cpf: string): boolean => {
  if (!cpf) return true; // Allow empty for PJ
  const cleaned = cpf.replace(/[^\d]/g, '');
  
  if (cleaned.length !== 11) return false;
  if (/^(\d)\1+$/.test(cleaned)) return false;
  
  let sum = 0;
  for (let i = 0; i < 9; i++) {
    sum += parseInt(cleaned[i]) * (10 - i);
  }
  let digit = (sum * 10) % 11;
  if (digit === 10) digit = 0;
  if (parseInt(cleaned[9]) !== digit) return false;
  
  sum = 0;
  for (let i = 0; i < 10; i++) {
    sum += parseInt(cleaned[i]) * (11 - i);
  }
  digit = (sum * 10) % 11;
  if (digit === 10) digit = 0;
  if (parseInt(cleaned[10]) !== digit) return false;
  
  return true;
};

const empresaSchema = z.object({
  tipo_pessoa: z.enum(["PF", "PJ"]),
  // PJ fields - validação de CNPJ feita no superRefine para permitir CPF no campo para PF legados
  cnpj: z.string().optional().nullable(),
  razao_social: z.string().optional().nullable(),
  nome_fantasia: z.string().optional().nullable(),
  inscricao_estadual: z.string().optional().nullable(),
  inscricao_municipal: z.string().optional().nullable(),
  capital_inicial: z.string().optional().nullable(),
  regime_tributario: z.string().optional().nullable(),
  tipo_atividade: z.string().optional().nullable(),
  cnae_principal: z.string().optional().nullable(),
  cnaes: z.string().optional().nullable(),
  // PF fields
  cpf: z.string().optional().nullable(),
  nome_completo: z.string().optional().nullable(),
  rg: z.string().optional().nullable(),
  data_nascimento: z.string().optional().nullable(),
  profissao: z.string().optional().nullable(),
  estado_civil: z.string().optional().nullable(),
  // Common fields
  endereco_rua: z.string().optional().nullable(),
  endereco_numero: z.string().optional().nullable(),
  endereco_complemento: z.string().optional().nullable(),
  endereco_bairro: z.string().optional().nullable(),
  endereco_cidade: z.string().optional().nullable(),
  endereco_uf: z.string().max(2).optional().nullable(),
  endereco_cep: z.string().optional().nullable(),
  telefone: z.string().optional().nullable(),
  email: z.string().email("Email inválido").optional().nullable().or(z.literal("")),
  login_2fa_copy_admin: z.boolean().optional(),
  login_2fa_admin_email: z.string().email("Email inválido").optional().nullable().or(z.literal("")),
  responsavel_interno: z.string().optional().nullable(),
  certificado_digital_vencimento: z.string().optional().nullable(),
  certificado_digital_tipo: z.string().optional().nullable(),
  certificado_digital_valor: z.string().optional().nullable().or(z.number().transform(v => String(v))),
  google_drive_link: z.string().url("URL inválida").optional().nullable().or(z.literal("")),
  observacoes: z.string().optional().nullable(),
  status: z.string().optional().nullable(),
  dia_vencimento_honorario: z.string().optional().nullable(),
  // DIEF inicial
  ultima_dief_protocolo: z.string().optional().nullable(),
  ultima_dief_competencia: z.string().optional().nullable(),
  // Código Domínio
  codigo_dominio: z.string().max(50).optional().nullable(),
}).superRefine((data, ctx) => {
  if (data.tipo_pessoa === "PJ") {
    if (!data.cnpj) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, message: "CNPJ é obrigatório para PJ", path: ["cnpj"] });
    } else if (!validateCNPJ(data.cnpj)) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, message: "CNPJ inválido", path: ["cnpj"] });
    }
    if (!data.razao_social) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, message: "Razão social é obrigatória para PJ", path: ["razao_social"] });
    }
  } else if (data.tipo_pessoa === "PF") {
    if (!data.cpf) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, message: "CPF é obrigatório para PF", path: ["cpf"] });
    } else if (!validateCPF(data.cpf)) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, message: "CPF inválido", path: ["cpf"] });
    }
    if (!data.nome_completo) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, message: "Nome completo é obrigatório para PF", path: ["nome_completo"] });
    }
  }
});

type EmpresaFormData = z.infer<typeof empresaSchema>;

interface EmpresaFormDialogProps {
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  onSuccess: () => void;
  empresa?: any;
  initialTipoPessoa?: "PF" | "PJ";
  inline?: boolean;
}

export function EmpresaFormDialog({
  open: openProp,
  onOpenChange,
  onSuccess,
  empresa,
  initialTipoPessoa = "PJ",
  inline = false,
}: EmpresaFormDialogProps) {
  const open = inline ? true : !!openProp;


  const { profile } = useAuth();
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [tipoPessoa, setTipoPessoa] = useState<"PF" | "PJ">(initialTipoPessoa);
  const [activeTab, setActiveTab] = useState<string>("cadastro");
  const [modulosConfig, setModulosConfig] = useState({
    pdv_habilitado: false,
    financeiro_habilitado: true,
    solicitacao_notas_habilitado: true,
    fiscal_habilitado: true,
    contabil_habilitado: true,
    dp_habilitado: true,
    site_habilitado: false,
  });
  const [siteSubmodulos, setSiteSubmodulos] = useState<string[]>([]);
  const [govAccess, setGovAccess] = useState({
    prefeitura_login: "",
    prefeitura_senha: "",
    prefeitura_url: "",
    estado_login: "",
    estado_senha: "",
    estado_url: "",
    receita_login: "",
    receita_senha: "",
    receita_codigo_acesso: "",
  });
  const [diretorios, setDiretorios] = useState({
    diretorio_raiz: "",
    diretorio_fiscal: "",
    diretorio_processual: "",
    diretorio_parcelamentos: "",
  });
  const [showCNPJCardImport, setShowCNPJCardImport] = useState(false);
  const [cnpjCardText, setCnpjCardText] = useState("");
  const [isImportingCNPJCard, setIsImportingCNPJCard] = useState(false);
  const [extractedCNPJData, setExtractedCNPJData] = useState<CNPJCardData | null>(null);
  const [isExtractingPdf, setIsExtractingPdf] = useState(false);
  const pdfInputRef = useRef<HTMLInputElement>(null);
  const queryClient = useQueryClient();

  // Handle CNPJ Card text extraction (step 1)
  const handleExtractCNPJCard = () => {
    if (!cnpjCardText.trim()) {
      toast.error("Cole o texto do Cartão CNPJ");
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
    toast.success("Dados extraídos! Confira e clique em 'Preencher Formulário'");
  };

  // Handle filling form with extracted data (step 2)
  const handleFillFormWithCNPJData = async () => {
    if (!extractedCNPJData) return;

    setIsImportingCNPJCard(true);
    try {
      // Check if CNPJ already exists
      const { data: existing } = await supabase
        .from("companies")
        .select("id, razao_social")
        .eq("cnpj", extractedCNPJData.cnpj)
        .maybeSingle();

      if (existing) {
        toast.error(`CNPJ já cadastrado: ${existing.razao_social}`);
        return;
      }

      // Preenche os campos do formulário com os dados extraídos
      form.setValue("cnpj", extractedCNPJData.cnpj);
      form.setValue("razao_social", extractedCNPJData.razao_social);
      form.setValue("nome_fantasia", extractedCNPJData.nome_fantasia || "");
      form.setValue("endereco_rua", extractedCNPJData.endereco_rua || "");
      form.setValue("endereco_numero", extractedCNPJData.endereco_numero || "");
      form.setValue("endereco_complemento", extractedCNPJData.endereco_complemento || "");
      form.setValue("endereco_bairro", extractedCNPJData.endereco_bairro || "");
      form.setValue("endereco_cidade", extractedCNPJData.endereco_cidade || "");
      form.setValue("endereco_uf", extractedCNPJData.endereco_uf || "");
      form.setValue("endereco_cep", extractedCNPJData.endereco_cep || "");
      form.setValue("email", extractedCNPJData.email || "");
      form.setValue("telefone", extractedCNPJData.telefone || "");
      // CNAE principal com descrição
      const cnaePrincipalFormatted = extractedCNPJData.cnae_principal && extractedCNPJData.cnae_principal_descricao
        ? `${extractedCNPJData.cnae_principal} - ${extractedCNPJData.cnae_principal_descricao}`
        : extractedCNPJData.cnae_principal || "";
      form.setValue("cnae_principal", cnaePrincipalFormatted);
      
      // CNAEs secundários com descrições
      if (extractedCNPJData.cnaes_secundarios.length > 0) {
        const cnaesFormatted = extractedCNPJData.cnaes_secundarios
          .map(cnae => `${cnae.codigo} - ${cnae.descricao}`)
          .join("\n");
        form.setValue("cnaes", cnaesFormatted);
      }

      // Define tipo de atividade baseado em TODOS os CNAEs (principal + secundários)
      const allDescriptions: string[] = [];
      
      if (extractedCNPJData.cnae_principal_descricao) {
        allDescriptions.push(extractedCNPJData.cnae_principal_descricao.toLowerCase());
      }
      
      extractedCNPJData.cnaes_secundarios.forEach(cnae => {
        if (cnae.descricao) {
          allDescriptions.push(cnae.descricao.toLowerCase());
        }
      });

      if (allDescriptions.length > 0) {
        const isComercio = (desc: string) => 
          desc.includes("comércio") || desc.includes("comercio") || 
          desc.includes("varejista") || desc.includes("atacadista") ||
          desc.includes("venda") || desc.includes("loja");
        
        const isServico = (desc: string) => 
          desc.includes("serviço") || desc.includes("servico") || 
          desc.includes("consultoria") || desc.includes("assessoria") ||
          desc.includes("locação") || desc.includes("locacao") ||
          desc.includes("manutenção") || desc.includes("manutencao") ||
          desc.includes("reparo") || desc.includes("instalação") ||
          desc.includes("instalacao") || desc.includes("treinamento") ||
          desc.includes("ensino") || desc.includes("educação") ||
          desc.includes("educacao") || desc.includes("promoção") ||
          desc.includes("promocao") || desc.includes("marketing") ||
          desc.includes("publicidade") || desc.includes("transporte") ||
          desc.includes("saúde") || desc.includes("saude") ||
          desc.includes("médic") || desc.includes("medic") ||
          desc.includes("odonto") || desc.includes("clínic") ||
          desc.includes("clinic") || desc.includes("laboratório") ||
          desc.includes("laboratorio") || desc.includes("advocacia") ||
          desc.includes("contábil") || desc.includes("contabil") ||
          desc.includes("arquitetura") || desc.includes("engenharia");

        const comercioCount = allDescriptions.filter(isComercio).length;
        const servicoCount = allDescriptions.filter(isServico).length;
        
        if (comercioCount > 0 && servicoCount === 0) {
          form.setValue("tipo_atividade", "comercio");
        } else if (servicoCount > 0 && comercioCount === 0) {
          form.setValue("tipo_atividade", "servico");
        } else {
          // Tem ambos ou nenhum identificado claramente
          form.setValue("tipo_atividade", "mista");
        }
      }

      // Define status baseado na situação cadastral
      if (extractedCNPJData.situacao_cadastral === "ativa") {
        form.setValue("status", "ativo");
      } else if (extractedCNPJData.situacao_cadastral === "baixada") {
        form.setValue("status", "inativo");
      }

      toast.success("Formulário preenchido com sucesso!");
      setShowCNPJCardImport(false);
      setCnpjCardText("");
      setExtractedCNPJData(null);
    } catch (error: any) {
      console.error("Erro ao preencher formulário:", error);
      toast.error(error.message || "Erro ao preencher formulário");
    } finally {
      setIsImportingCNPJCard(false);
    }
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

      console.log("[CNPJ PDF Import] Extracted text length:", fullText.length);
      console.log("[CNPJ PDF Import] Sample:", fullText.substring(0, 500));

      if (!fullText.trim()) {
        toast.error("Não foi possível extrair texto do PDF. O arquivo pode ser uma imagem ou estar protegido.");
        setIsExtractingPdf(false);
        return;
      }

      // Set the extracted text
      setCnpjCardText(fullText);
      toast.success("Texto extraído do PDF! Clique em 'Extrair Dados' para processar.");
      
    } catch (error: any) {
      console.error("Error extracting PDF text:", error);
      toast.error("Erro ao processar PDF: " + error.message);
    } finally {
      setIsExtractingPdf(false);
      // Reset file input
      if (pdfInputRef.current) {
        pdfInputRef.current.value = "";
      }
    }
  };

  // Fetch internal users for responsible selection
  const { data: internalUsers, isLoading: loadingInternalUsers } = useQuery({
    queryKey: ["internal-users-with-departments"], // Alinhado com ResponsaveisTab
    queryFn: async () => {
      const { data: { user } } = await supabase.auth.getUser();
      const { data: currentProfile } = await supabase
        .from("profiles")
        .select("tenant_id")
        .eq("id", user?.id)
        .maybeSingle();

      let query = supabase
        .from("profiles")
        .select("id, email, full_name")
        .eq("user_type", "internal");

      if (currentProfile?.tenant_id) {
        query = query.or(`tenant_id.eq.${currentProfile.tenant_id},tenant_id.is.null`);
      }

      const { data: profiles, error: profilesError } = await query.order("full_name");

      if (profilesError) throw profilesError;

      const { data: userDepts, error: deptsError } = await supabase
        .from("user_departments")
        .select("user_id, departamento");

      if (deptsError) throw deptsError;

      return (profiles || []).map((profile) => ({
        ...profile,
        departments: userDepts
          ?.filter((ud) => ud.user_id === profile.id)
          .map((ud) => ud.departamento) || [],
      }));
    },
    enabled: open,
  });

  // Fetch current responsibles for this company
  const { data: responsibles } = useQuery({
    queryKey: ["company-responsibles-form", empresa?.id],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("company_responsibles")
        .select("*")
        .eq("company_id", empresa.id);

      if (error) throw error;
      return data || [];
    },
    enabled: open && !!empresa?.id,
  });

  // Add responsible mutation
  const addResponsibleMutation = useMutation({
    mutationFn: async ({ departamento, userId }: { departamento: string; userId: string }) => {
      const { error } = await supabase
        .from("company_responsibles")
        .upsert({
          company_id: empresa.id,
          departamento: departamento as DepartmentType,
          user_id: userId,
          is_backup: false,
        }, { onConflict: "company_id,departamento,user_id" });

      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Responsável atualizado!");
      queryClient.invalidateQueries({ queryKey: ["company-responsibles-form", empresa?.id] });
    },
    onError: (error: any) => {
      toast.error(error.message || "Erro ao atualizar responsável");
    },
  });

  // Remove responsible mutation
  const removeResponsibleMutation = useMutation({
    mutationFn: async (responsibleId: string) => {
      const { error } = await supabase
        .from("company_responsibles")
        .delete()
        .eq("id", responsibleId);

      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Responsável removido!");
      queryClient.invalidateQueries({ queryKey: ["company-responsibles-form", empresa?.id] });
    },
    onError: (error: any) => {
      toast.error(error.message || "Erro ao remover responsável");
    },
  });

  // Get partitioned users by department
  const getPartitionedUsers = (dept: string) => {
    if (!internalUsers) return { doDepartamento: [], outros: [] };
    
    const doDepartamento: any[] = [];
    const outros: any[] = [];

    internalUsers.forEach(user => {
      if ((user.departments as string[]).includes(dept)) {
        doDepartamento.push(user);
      } else {
        outros.push(user);
      }
    });

    return { doDepartamento, outros };
  };

  // Get current responsible for a department
  const getResponsibleForDepartment = (dept: string) => {
    return responsibles?.find(r => (r.departamento as string) === dept);
  };

  // Handle responsible change
  const handleResponsibleChange = (dept: string, userId: string) => {
    if (!userId || userId === "none") {
      const existing = getResponsibleForDepartment(dept);
      if (existing) {
        removeResponsibleMutation.mutate(existing.id);
      }
    } else {
      addResponsibleMutation.mutate({ departamento: dept, userId });
    }
  };

  const form = useForm<EmpresaFormData>({
    resolver: zodResolver(empresaSchema),
    defaultValues: {
      tipo_pessoa: initialTipoPessoa,
      cnpj: "",
      razao_social: "",
      nome_fantasia: "",
      inscricao_estadual: "",
      inscricao_municipal: "",
      capital_inicial: "",
      cpf: "",
      nome_completo: "",
      rg: "",
      data_nascimento: "",
      profissao: "",
      estado_civil: "",
      endereco_rua: "",
      endereco_numero: "",
      endereco_complemento: "",
      endereco_bairro: "",
      endereco_cidade: "",
      endereco_uf: "",
      endereco_cep: "",
      regime_tributario: "",
      tipo_atividade: "mista",
      cnae_principal: "",
      cnaes: "",
      telefone: "",
      email: "",
      login_2fa_copy_admin: false,
      login_2fa_admin_email: "",
      responsavel_interno: "",
      certificado_digital_vencimento: "",
      certificado_digital_tipo: "",
      google_drive_link: "",
      observacoes: "",
      status: "ativo",
      dia_vencimento_honorario: "",
      ultima_dief_protocolo: "",
      ultima_dief_competencia: "",
      codigo_dominio: "",
    },
  });

  // Update tipoPessoa when initialTipoPessoa changes
  useEffect(() => {
    if (!empresa) {
      setTipoPessoa(initialTipoPessoa);
      form.setValue("tipo_pessoa", initialTipoPessoa);
    }
  }, [initialTipoPessoa, empresa, form]);

  // Reset form when empresa changes
  useEffect(() => {
    if (empresa) {
      const tipoRaw = empresa.tipo_pessoa || "PJ";

      // Migração silenciosa para registros antigos: CPF salvo no campo `cnpj`.
      const cnpjDigits = (empresa.cnpj || "").replace(/[^\d]/g, "");
      const shouldForcePF = tipoRaw !== "PF" && !empresa.cpf && cnpjDigits.length === 11;
      const tipo = shouldForcePF ? "PF" : tipoRaw;

      setTipoPessoa(tipo);

      // Alguns clientes PF antigos foram gravados com CPF no campo `cnpj` e nome no `razao_social`.
      // Fazemos fallback para evitar falha de validação silenciosa ao salvar.
      const cpfFallback = cnpjDigits.length === 11 ? empresa.cnpj : "";
      const cpfValue = empresa.cpf || cpfFallback;
      const nomeCompletoValue = empresa.nome_completo || empresa.razao_social || "";

      form.reset({
        tipo_pessoa: tipo,
        cnpj: empresa.cnpj || "",
        razao_social: empresa.razao_social || "",
        nome_fantasia: empresa.nome_fantasia || "",
        inscricao_estadual: empresa.inscricao_estadual || "",
        inscricao_municipal: empresa.inscricao_municipal || "",
        capital_inicial: empresa.capital_inicial?.toString() || "",
        cpf: tipo === "PF" ? cpfValue : (empresa.cpf || ""),
        nome_completo: tipo === "PF" ? nomeCompletoValue : (empresa.nome_completo || ""),
        rg: empresa.rg || "",
        data_nascimento: empresa.data_nascimento || "",
        profissao: empresa.profissao || "",
        estado_civil: empresa.estado_civil || "",
        endereco_rua: empresa.endereco_rua || "",
        endereco_numero: empresa.endereco_numero || "",
        endereco_complemento: empresa.endereco_complemento || "",
        endereco_bairro: empresa.endereco_bairro || "",
        endereco_cidade: empresa.endereco_cidade || "",
        endereco_uf: empresa.endereco_uf || "",
        endereco_cep: empresa.endereco_cep || "",
        regime_tributario: normalizeRegimeTributario(empresa.regime_tributario),
        tipo_atividade: empresa.tipo_atividade || "mista",
        cnae_principal: empresa.cnae_principal || "",
        cnaes: empresa.cnaes || "",
        telefone: empresa.telefone || "",
        email: empresa.email || "",
        login_2fa_copy_admin: (empresa as any).login_2fa_copy_admin ?? false,
        login_2fa_admin_email: (empresa as any).login_2fa_admin_email || "",
        responsavel_interno: empresa.responsavel_interno || "",
        certificado_digital_vencimento: empresa.certificado_digital_vencimento || "",
        certificado_digital_tipo: empresa.certificado_digital_tipo || "",
        google_drive_link: empresa.google_drive_link || "",
        observacoes: empresa.observacoes || "",
        status: empresa.status || "ativo",
        dia_vencimento_honorario: empresa.dia_vencimento_honorario?.toString() || "",
        ultima_dief_protocolo: empresa.ultima_dief_protocolo || "",
        ultima_dief_competencia: empresa.ultima_dief_competencia || "",
        codigo_dominio: empresa.codigo_dominio || "",
      });
      const config = empresa.configuracoes || {};
      setModulosConfig({
        pdv_habilitado: config.pdv_habilitado ?? false,
        financeiro_habilitado: config.financeiro_habilitado ?? true,
        solicitacao_notas_habilitado: config.solicitacao_notas_habilitado ?? true,
        fiscal_habilitado: tipo === "PF" ? false : (config.fiscal_habilitado ?? true),
        contabil_habilitado: config.contabil_habilitado ?? (tipo === "PF" ? false : true),
        dp_habilitado: config.dp_habilitado ?? true,
        site_habilitado: config.site_habilitado ?? false,
      });
      setSiteSubmodulos(Array.isArray(config.site_submodulos) ? config.site_submodulos : []);
      setGovAccess({
        prefeitura_login: config.gov_access?.prefeitura_login || "",
        prefeitura_senha: config.gov_access?.prefeitura_senha || "",
        prefeitura_url: config.gov_access?.prefeitura_url || "",
        estado_login: config.gov_access?.estado_login || "",
        estado_senha: config.gov_access?.estado_senha || "",
        estado_url: config.gov_access?.estado_url || "",
        receita_login: config.gov_access?.receita_login || "",
        receita_senha: config.gov_access?.receita_senha || "",
        receita_codigo_acesso: config.gov_access?.receita_codigo_acesso || "",
      });
      setDiretorios({
        diretorio_raiz: empresa.diretorio_raiz || "",
        diretorio_fiscal: empresa.diretorio_fiscal || "",
        diretorio_processual: empresa.diretorio_processual || "",
        diretorio_parcelamentos: empresa.diretorio_parcelamentos || "",
      });

      setActiveTab("cadastro");
    } else {
      setTipoPessoa(initialTipoPessoa);
      form.reset({
        tipo_pessoa: initialTipoPessoa,
        cnpj: "", razao_social: "", nome_fantasia: "", inscricao_estadual: "", inscricao_municipal: "",
        capital_inicial: "", cpf: "", nome_completo: "", rg: "", data_nascimento: "", profissao: "",
        estado_civil: "", endereco_rua: "", endereco_numero: "", endereco_complemento: "", endereco_bairro: "",
        endereco_cidade: "", endereco_uf: "", endereco_cep: "", regime_tributario: "", cnae_principal: "",
        cnaes: "", telefone: "", email: "", login_2fa_copy_admin: false, login_2fa_admin_email: "", responsavel_interno: "", certificado_digital_vencimento: "",
        certificado_digital_tipo: "", google_drive_link: "", observacoes: "", status: "ativo",
        dia_vencimento_honorario: "", ultima_dief_protocolo: "", ultima_dief_competencia: "", codigo_dominio: "",
      });
      setModulosConfig({ pdv_habilitado: false, financeiro_habilitado: true, solicitacao_notas_habilitado: true, fiscal_habilitado: true, contabil_habilitado: true, dp_habilitado: true, site_habilitado: false });
      setSiteSubmodulos([]);
      setGovAccess({
        prefeitura_login: "", prefeitura_senha: "", prefeitura_url: "",
        estado_login: "", estado_senha: "", estado_url: "",
        receita_login: "", receita_senha: "", receita_codigo_acesso: "",
      });
      setDiretorios({
        diretorio_raiz: "",
        diretorio_fiscal: "",
        diretorio_processual: "",
        diretorio_parcelamentos: "",
      });

      setActiveTab("cadastro");
    }
  }, [empresa, form, open, initialTipoPessoa]);

  // PF não deve ter Fiscal habilitado (mas Contábil é permitido para análise bancária)
  useEffect(() => {
    if (tipoPessoa === "PF") {
      setModulosConfig((prev) => ({
        ...prev,
        fiscal_habilitado: false,
      }));
    }
  }, [tipoPessoa]);

  const handleTipoPessoaChange = (value: "PF" | "PJ") => {
    const currentValues = form.getValues();
    const nomeBase = currentValues.nome_completo?.trim() || currentValues.razao_social?.trim() || "";
    const cpfFallback = currentValues.cpf?.trim() || (currentValues.cnpj?.replace(/[^\d]/g, "").length === 11 ? currentValues.cnpj : "");
    const cnpjAtual = currentValues.cnpj?.replace(/[^\d]/g, "").length === 14 ? currentValues.cnpj : "";

    setTipoPessoa(value);
    form.setValue("tipo_pessoa", value, { shouldDirty: true, shouldValidate: true });
    form.clearErrors();

    if (value === "PJ") {
      if (!currentValues.razao_social?.trim() && nomeBase) {
        form.setValue("razao_social", nomeBase, { shouldDirty: true });
      }
      if (!cnpjAtual) {
        form.setValue("cnpj", "", { shouldDirty: true });
      }
    } else {
      if (!currentValues.nome_completo?.trim() && nomeBase) {
        form.setValue("nome_completo", nomeBase, { shouldDirty: true });
      }
      if (!currentValues.cpf?.trim() && cpfFallback) {
        form.setValue("cpf", cpfFallback, { shouldDirty: true });
      }
    }

    setActiveTab("cadastro");
  };

  const onInvalid = (errors: FieldErrors<EmpresaFormData>) => {
    const firstField = Object.keys(errors)[0];
    const message = firstField ? (errors as any)[firstField]?.message : undefined;

    const TAB_BY_FIELD: Record<string, string> = {
      // Cadastro
      tipo_pessoa: "cadastro",
      cnpj: "cadastro",
      razao_social: "cadastro",
      cpf: "cadastro",
      nome_completo: "cadastro",
      // Endereço
      endereco_rua: "endereco",
      endereco_numero: "endereco",
      endereco_complemento: "endereco",
      endereco_bairro: "endereco",
      endereco_cidade: "endereco",
      endereco_uf: "endereco",
      endereco_cep: "endereco",
      // Contato
      telefone: "contato",
      email: "contato",
      // Acessos
      certificado_digital_vencimento: "acessos",
      certificado_digital_tipo: "acessos",
      google_drive_link: "acessos",
    };

    setActiveTab(firstField && TAB_BY_FIELD[firstField] ? TAB_BY_FIELD[firstField] : "cadastro");
    toast.error(message || "Existem campos obrigatórios pendentes. Verifique as abas do formulário.");
  };

  const onSubmit = async (data: EmpresaFormData) => {
    const currentTipoPessoa = data.tipo_pessoa;
    console.log("[EmpresaFormDialog] Submitting data:", { currentTipoPessoa, data });
    setIsSubmitting(true);
    try {
      const existingConfig = empresa?.configuracoes || {};
      const enforcedModulos =
        currentTipoPessoa === "PF"
          ? { ...modulosConfig, fiscal_habilitado: false }
          : modulosConfig;
      const newConfiguracoes = {
        ...existingConfig,
        ...enforcedModulos,
        site_submodulos: enforcedModulos.site_habilitado ? siteSubmodulos : [],
        gov_access: govAccess,
      };

      const payload: any = {
        tipo_pessoa: currentTipoPessoa,
        endereco_rua: data.endereco_rua || null,
        endereco_numero: data.endereco_numero || null,
        endereco_complemento: data.endereco_complemento || null,
        endereco_bairro: data.endereco_bairro || null,
        endereco_cidade: data.endereco_cidade || null,
        endereco_uf: data.endereco_uf?.toUpperCase() || null,
        endereco_cep: data.endereco_cep || null,
        telefone: data.telefone || null,
        email: data.email || null,
        login_2fa_copy_admin: !!data.login_2fa_copy_admin,
        login_2fa_admin_email: data.login_2fa_copy_admin ? (data.login_2fa_admin_email || null) : null,
        responsavel_interno: data.responsavel_interno || null,
        certificado_digital_vencimento: data.certificado_digital_vencimento || null,
        certificado_digital_tipo: data.certificado_digital_tipo || null,
        google_drive_link: data.google_drive_link || null,
        observacoes: data.observacoes || null,
        status: data.status || "ativo",
        configuracoes: newConfiguracoes,
        dia_vencimento_honorario: data.dia_vencimento_honorario ? parseInt(data.dia_vencimento_honorario) : null,
        diretorio_raiz: diretorios.diretorio_raiz || null,
        diretorio_fiscal: diretorios.diretorio_fiscal || null,
        diretorio_processual: diretorios.diretorio_processual || null,
        diretorio_parcelamentos: diretorios.diretorio_parcelamentos || null,
        codigo_dominio: data.codigo_dominio || null,
      };

      const normalizedRegimeTributario = normalizeRegimeTributario(data.regime_tributario);

      if (currentTipoPessoa === "PJ") {
        payload.cnpj = data.cnpj;
        payload.razao_social = data.razao_social;
        payload.nome_fantasia = data.nome_fantasia || null;
        payload.inscricao_estadual = data.inscricao_estadual || null;
        payload.inscricao_municipal = data.inscricao_municipal || null;
        payload.capital_inicial = data.capital_inicial ? parseFloat(data.capital_inicial.replace(/[^\d,.-]/g, '').replace(',', '.')) : null;
        payload.regime_tributario = normalizedRegimeTributario || null;
        payload.tipo_atividade = data.tipo_atividade || "mista";
        payload.cnae_principal = data.cnae_principal || null;
        payload.cnaes = data.cnaes || null;
        payload.ultima_dief_protocolo = data.ultima_dief_protocolo || null;
        payload.ultima_dief_competencia = data.ultima_dief_competencia || null;
        payload.cpf = null;
        payload.nome_completo = null;
        payload.rg = null;
        payload.data_nascimento = null;
        payload.profissao = null;
        payload.estado_civil = null;
      } else {
        const cpfClean = data.cpf?.replace(/[^\d]/g, '') || '';
        payload.cnpj = cpfClean;
        payload.cpf = data.cpf;
        payload.nome_completo = data.nome_completo;
        payload.razao_social = data.nome_completo;
        payload.rg = data.rg || null;
        payload.data_nascimento = data.data_nascimento || null;
        payload.profissao = data.profissao || null;
        payload.estado_civil = data.estado_civil || null;
        payload.nome_fantasia = null;
        payload.inscricao_estadual = null;
        payload.inscricao_municipal = null;
        payload.capital_inicial = null;
        payload.regime_tributario = null;
        payload.tipo_atividade = null;
        payload.cnae_principal = null;
        payload.cnaes = null;
        payload.ultima_dief_protocolo = null;
        payload.ultima_dief_competencia = null;
      }

      if (empresa?.id) {
        const { error } = await supabase.from("companies").update(payload).eq("id", empresa.id);
        if (error) throw error;
        queryClient.setQueryData(["company", empresa.id], (current: any) => ({ ...(current || empresa), ...payload }));
        queryClient.setQueryData(["fiscal-company", empresa.id], (current: any) => current ? { ...current, ...payload } : current);
        queryClient.invalidateQueries({ queryKey: ["companies"] });
        queryClient.invalidateQueries({ queryKey: ["companies-with-employees-dp"] });
        queryClient.invalidateQueries({ queryKey: ["fiscal-company", empresa.id] });
        toast.success(currentTipoPessoa === "PF" ? "Cliente PF atualizado!" : "Empresa atualizada!");
      } else {
        const tenantId = (profile as any)?.tenant_id;
        if (tenantId) {
          payload.tenant_id = tenantId;
        }
        const { data: newCompany, error } = await supabase.from("companies").insert([payload]).select("id").single();
        if (error) throw error;

        if (currentTipoPessoa === "PJ" && normalizedRegimeTributario === "mei" && newCompany?.id) {
          const MEI_TAX_CODES = ["DAS-MEI", "DASN"];

          const { data: meiTaxes } = await supabase
            .from("tax_catalog")
            .select("id")
            .in("codigo", MEI_TAX_CODES)
            .eq("ativo", true);

          if (meiTaxes && meiTaxes.length > 0) {
            const taxesToInsert = meiTaxes.map(tax => ({
              company_id: newCompany.id,
              tax_id: tax.id,
              habilitado: true,
            }));

            await supabase.from("company_taxes").insert(taxesToInsert);
          }
        }

        toast.success(currentTipoPessoa === "PF" ? "Cliente PF cadastrado!" : "Empresa cadastrada!");
      }
      if (!empresa?.id) {
        form.reset();
      }
      onSuccess();
    } catch (error: any) {
      console.error("[EmpresaFormDialog] Error saving:", error);
      toast.error(error.message || "Erro ao salvar");
    } finally {
      setIsSubmitting(false);
    }
  };

  const isPF = tipoPessoa === "PF";

  const formBody = (
    <Form {...form}>
      <form onSubmit={form.handleSubmit(onSubmit, onInvalid)} className="space-y-4">

            <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full">
              <TabsList className={`grid w-full bg-muted border border-border rounded-sm p-1 h-auto ${empresa?.id ? 'grid-cols-7' : 'grid-cols-5'}`}>
                <TabsTrigger value="cadastro" className="data-[state=active]:bg-primary data-[state=active]:text-primary-foreground data-[state=active]:shadow-none rounded-sm text-muted-foreground hover:text-foreground transition-colors">Cadastro</TabsTrigger>
                <TabsTrigger value="endereco" className="data-[state=active]:bg-primary data-[state=active]:text-primary-foreground data-[state=active]:shadow-none rounded-sm text-muted-foreground hover:text-foreground transition-colors">Endereço</TabsTrigger>
                <TabsTrigger value="contato" className="data-[state=active]:bg-primary data-[state=active]:text-primary-foreground data-[state=active]:shadow-none rounded-sm text-muted-foreground hover:text-foreground transition-colors">Contato</TabsTrigger>
                {empresa?.id && <TabsTrigger value="responsaveis" className="data-[state=active]:bg-primary data-[state=active]:text-primary-foreground data-[state=active]:shadow-none rounded-sm text-muted-foreground hover:text-foreground transition-colors">Responsáveis</TabsTrigger>}
                {empresa?.id && <TabsTrigger value="responsabilidade-tecnica" className="data-[state=active]:bg-primary data-[state=active]:text-primary-foreground data-[state=active]:shadow-none rounded-sm text-muted-foreground hover:text-foreground transition-colors">Resp. Técnica</TabsTrigger>}
                <TabsTrigger value="modulos" className="data-[state=active]:bg-primary data-[state=active]:text-primary-foreground data-[state=active]:shadow-none rounded-sm text-muted-foreground hover:text-foreground transition-colors">Módulos</TabsTrigger>
                <TabsTrigger value="acessos-gov" className="flex items-center gap-1 data-[state=active]:bg-primary data-[state=active]:text-primary-foreground data-[state=active]:shadow-none rounded-sm text-muted-foreground hover:text-foreground transition-colors">
                  <KeyRound className="h-3 w-3" />
                  Gov
                </TabsTrigger>
              </TabsList>




              <TabsContent value="cadastro" className="space-y-4 mt-4">
                <div className="grid gap-4 md:grid-cols-[220px_1fr] md:items-start">
                  <FormField
                    control={form.control}
                    name="tipo_pessoa"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Tipo de cadastro</FormLabel>
                        <Select value={field.value || tipoPessoa} onValueChange={(value) => handleTipoPessoaChange(value as "PF" | "PJ")}>
                          <FormControl>
                            <SelectTrigger>
                              <SelectValue placeholder="Selecione o tipo" />
                            </SelectTrigger>
                          </FormControl>
                          <SelectContent>
                            <SelectItem value="PF">Pessoa Física</SelectItem>
                            <SelectItem value="PJ">Pessoa Jurídica</SelectItem>
                          </SelectContent>
                        </Select>
                        <FormMessage />
                      </FormItem>
                    )}
                  />

                  <div className="rounded-sm border border-l-2 border-border border-l-primary bg-card p-3 text-sm text-foreground/80">
                    {empresa?.id
                      ? "Se esse cliente virou MEI, mude para Pessoa Jurídica e informe o novo CNPJ."
                      : "Escolha se o cadastro será de Pessoa Física ou Pessoa Jurídica."}
                  </div>

                </div>

                <div className="flex items-center gap-3 p-4 rounded-sm bg-card border border-border border-l-2 border-l-primary">
                  <div className={`w-11 h-11 flex items-center justify-center rounded-sm ${isPF ? "bg-emerald-500/10 text-emerald-500 ring-1 ring-emerald-500/30" : "bg-blue-500/10 text-blue-500 ring-1 ring-blue-500/30"}`}>
                    {isPF ? <User className="h-5 w-5" /> : <Building2 className="h-5 w-5" />}
                  </div>
                  <div>
                    <p className="text-sm font-semibold text-foreground">
                      {isPF ? "Cadastro de Pessoa Física" : "Cadastro de Pessoa Jurídica"}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {isPF ? "Dados cadastrais do cliente individual" : "Dados cadastrais da empresa"}
                    </p>
                  </div>
                </div>




                {/* Campos para Pessoa Física */}
                {isPF ? (
                  <>
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                      <FormField
                        control={form.control}
                        name="cpf"
                        render={({ field }) => (
                          <FormItem>
                            <FormLabel>CPF *</FormLabel>
                            <FormControl>
                              <Input placeholder="000.000.000-00" {...field} value={field.value || ""} />
                            </FormControl>
                            <FormMessage />
                          </FormItem>
                        )}
                      />

                      <FormField
                        control={form.control}
                        name="rg"
                        render={({ field }) => (
                          <FormItem>
                            <FormLabel>RG</FormLabel>
                            <FormControl>
                              <Input placeholder="00.000.000-0" {...field} value={field.value || ""} />
                            </FormControl>
                            <FormMessage />
                          </FormItem>
                        )}
                      />

                      <FormField
                        control={form.control}
                        name="codigo_dominio"
                        render={({ field }) => (
                          <FormItem>
                            <FormLabel>Código Domínio</FormLabel>
                            <FormControl>
                              <Input placeholder="Código no sistema Domínio" {...field} value={field.value || ""} />
                            </FormControl>
                            <FormMessage />
                          </FormItem>
                        )}
                      />
                    </div>

                    <FormField
                      control={form.control}
                      name="nome_completo"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Nome Completo *</FormLabel>
                          <FormControl>
                            <Input placeholder="Nome completo da pessoa" {...field} value={field.value || ""} />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />

                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                      <FormField
                        control={form.control}
                        name="data_nascimento"
                        render={({ field }) => (
                          <FormItem>
                            <FormLabel>Data de Nascimento</FormLabel>
                            <FormControl>
                              <Input type="date" {...field} value={field.value || ""} />
                            </FormControl>
                            <FormMessage />
                          </FormItem>
                        )}
                      />

                      <FormField
                        control={form.control}
                        name="estado_civil"
                        render={({ field }) => (
                          <FormItem>
                            <FormLabel>Estado Civil</FormLabel>
                            <Select onValueChange={field.onChange} value={field.value || ""}>
                              <FormControl>
                                <SelectTrigger>
                                  <SelectValue placeholder="Selecione..." />
                                </SelectTrigger>
                              </FormControl>
                              <SelectContent>
                                <SelectItem value="solteiro">Solteiro(a)</SelectItem>
                                <SelectItem value="casado">Casado(a)</SelectItem>
                                <SelectItem value="divorciado">Divorciado(a)</SelectItem>
                                <SelectItem value="viuvo">Viúvo(a)</SelectItem>
                                <SelectItem value="uniao_estavel">União Estável</SelectItem>
                              </SelectContent>
                            </Select>
                            <FormMessage />
                          </FormItem>
                        )}
                      />

                      <FormField
                        control={form.control}
                        name="profissao"
                        render={({ field }) => (
                          <FormItem>
                            <FormLabel>Profissão</FormLabel>
                            <FormControl>
                              <Input placeholder="Ex: Médico, Advogado..." {...field} value={field.value || ""} />
                            </FormControl>
                            <FormMessage />
                          </FormItem>
                        )}
                      />
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <FormField
                        control={form.control}
                        name="status"
                        render={({ field }) => (
                          <FormItem>
                            <FormLabel>Status</FormLabel>
                            <Select onValueChange={field.onChange} value={field.value || "ativo"}>
                              <FormControl>
                                <SelectTrigger>
                                  <SelectValue placeholder="Selecione..." />
                                </SelectTrigger>
                              </FormControl>
                              <SelectContent>
                                <SelectItem value="ativo">Ativo</SelectItem>
                                <SelectItem value="inativo">Inativo</SelectItem>
                              </SelectContent>
                            </Select>
                            <FormMessage />
                          </FormItem>
                        )}
                      />

                      <FormField
                        control={form.control}
                        name="dia_vencimento_honorario"
                        render={({ field }) => (
                          <FormItem>
                            <FormLabel>Dia Venc. Plano (1-31)</FormLabel>
                            <FormControl>
                              <Input 
                                type="number" 
                                min={1} 
                                max={31} 
                                placeholder="Ex: 10" 
                                {...field} 
                                value={field.value || ""} 
                              />
                            </FormControl>
                            <FormMessage />
                          </FormItem>
                        )}
                      />
                    </div>

                    {/* Certificado Digital removido daqui para ficar apenas na aba Acessos */}

                  </>
                ) : (
                  /* Campos para Pessoa Jurídica */
                  <>
                    {/* Botão para Importar Cartão CNPJ - apenas para nova empresa */}
                    {!empresa && (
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
                                      {extractedCNPJData.cnaes_secundarios.length > 0 && (
                                        <div className="col-span-2 border-t pt-2 mt-1">
                                          <span className="text-muted-foreground block mb-1">CNAEs Secundários ({extractedCNPJData.cnaes_secundarios.length}):</span>
                                          <div className="space-y-0.5 max-h-24 overflow-y-auto">
                                            {extractedCNPJData.cnaes_secundarios.map((cnae, idx) => (
                                              <span key={idx} className="block text-[11px]">{cnae.codigo} - {cnae.descricao}</span>
                                            ))}
                                          </div>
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
                                      onClick={handleFillFormWithCNPJData}
                                      disabled={isImportingCNPJCard}
                                      className="flex-1"
                                      size="sm"
                                    >
                                      {isImportingCNPJCard ? (
                                        <>
                                          <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                                          Preenchendo...
                                        </>
                                      ) : (
                                        <>
                                          <Upload className="h-4 w-4 mr-2" />
                                          Preencher Formulário
                                        </>
                                      )}
                                    </Button>
                                  </div>
                                </>
                              )}
                            </CardContent>
                          </Card>
                        )}
                      </div>
                    )}

                    <div className="pt-2">
                      <h4 className="text-sm font-semibold text-foreground mb-3 pb-2 border-b border-border">Identificação</h4>
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">

                      <FormField
                        control={form.control}
                        name="cnpj"
                        render={({ field }) => (
                          <FormItem>
                            <FormLabel>CNPJ *</FormLabel>
                            <FormControl>
                              <Input placeholder="00.000.000/0000-00" {...field} />
                            </FormControl>
                            <FormMessage />
                          </FormItem>
                        )}
                      />

                      <FormField
                        control={form.control}
                        name="codigo_dominio"
                        render={({ field }) => (
                          <FormItem>
                            <FormLabel>Código Domínio</FormLabel>
                            <FormControl>
                              <Input placeholder="Código no sistema Domínio" {...field} value={field.value || ""} />
                            </FormControl>
                            <FormMessage />
                          </FormItem>
                        )}
                      />

                      <FormField
                        control={form.control}
                        name="regime_tributario"
                        render={({ field }) => (
                          <FormItem>
                            <FormLabel>Regime Tributário</FormLabel>
                            {(() => {
                              const selectedRegime = normalizeRegimeTributario(field.value);
                              const selectedRegimeLabel = REGIME_TRIBUTARIO_LABELS[selectedRegime];

                              return (
                                <Select
                                  key={selectedRegime || "sem-regime"}
                                  onValueChange={(value) => field.onChange(normalizeRegimeTributario(value))}
                                  value={selectedRegime}
                                  defaultValue={selectedRegime}
                                >
                                  <FormControl>
                                    <SelectTrigger>
                                      <span className={selectedRegimeLabel ? "truncate" : "truncate text-muted-foreground"}>
                                        {selectedRegimeLabel || "Selecione..."}
                                      </span>
                                    </SelectTrigger>
                                  </FormControl>
                                  <SelectContent>
                                    {REGIME_TRIBUTARIO_OPTIONS.map((option) => (
                                      <SelectItem key={option.value} value={option.value}>{option.label}</SelectItem>
                                    ))}
                                  </SelectContent>
                                </Select>
                              );
                            })()}
                            <FormMessage />
                          </FormItem>
                        )}
                      />

                      <FormField
                        control={form.control}
                        name="tipo_atividade"
                        render={({ field }) => (
                          <FormItem>
                            <FormLabel>Tipo de Atividade</FormLabel>
                            <Select onValueChange={field.onChange} value={field.value || "mista"}>
                              <FormControl>
                                <SelectTrigger>
                                  <SelectValue placeholder="Selecione..." />
                                </SelectTrigger>
                              </FormControl>
                              <SelectContent>
                                <SelectItem value="comercio">Somente Comércio</SelectItem>
                                <SelectItem value="servico">Somente Serviço</SelectItem>
                                <SelectItem value="mista">Mista (Comércio e Serviço)</SelectItem>
                              </SelectContent>
                            </Select>
                            <FormMessage />
                          </FormItem>
                        )}
                      />
                    </div>

                    <div className="pt-4">
                      <h4 className="text-sm font-semibold text-foreground mb-3 pb-2 border-b border-border">Razão Social e Nome Fantasia</h4>
                    </div>
                    <FormField

                      control={form.control}
                      name="razao_social"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Razão Social *</FormLabel>
                          <FormControl>
                            <Input placeholder="Razão Social da Empresa" {...field} />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />

                    <FormField
                      control={form.control}
                      name="nome_fantasia"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Nome Fantasia</FormLabel>
                          <FormControl>
                            <Input placeholder="Nome Fantasia" {...field} value={field.value || ""} />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />

                    <div className="pt-4">
                      <h4 className="text-sm font-semibold text-foreground mb-3 pb-2 border-b border-border">Registros e Status</h4>
                    </div>
                    <div className="grid grid-cols-2 md:grid-cols-5 gap-4">

                      <FormField
                        control={form.control}
                        name="inscricao_estadual"
                        render={({ field }) => (
                          <FormItem>
                            <FormLabel>Inscrição Estadual</FormLabel>
                            <FormControl>
                              <Input placeholder="IE" {...field} value={field.value || ""} />
                            </FormControl>
                            <FormMessage />
                          </FormItem>
                        )}
                      />

                      <FormField
                        control={form.control}
                        name="inscricao_municipal"
                        render={({ field }) => (
                          <FormItem>
                            <FormLabel>Inscrição Municipal</FormLabel>
                            <FormControl>
                              <Input placeholder="IM" {...field} value={field.value || ""} />
                            </FormControl>
                            <FormMessage />
                          </FormItem>
                        )}
                      />

                      <FormField
                        control={form.control}
                        name="capital_inicial"
                        render={({ field }) => (
                          <FormItem>
                            <FormLabel>Capital Social (R$)</FormLabel>
                            <FormControl>
                              <Input placeholder="10.000,00" {...field} value={field.value || ""} />
                            </FormControl>
                            <FormMessage />
                          </FormItem>
                        )}
                      />

                      <FormField
                        control={form.control}
                        name="status"
                        render={({ field }) => (
                          <FormItem>
                            <FormLabel>Status</FormLabel>
                            <Select onValueChange={field.onChange} value={field.value || "ativo"}>
                              <FormControl>
                                <SelectTrigger>
                                  <SelectValue placeholder="Selecione..." />
                                </SelectTrigger>
                              </FormControl>
                              <SelectContent>
                                <SelectItem value="ativo">Ativo</SelectItem>
                                <SelectItem value="inativo">Inativo</SelectItem>
                              </SelectContent>
                            </Select>
                            <FormMessage />
                          </FormItem>
                        )}
                      />

                      <FormField
                        control={form.control}
                        name="dia_vencimento_honorario"
                        render={({ field }) => (
                          <FormItem>
                            <FormLabel>Dia Venc. (1-31)</FormLabel>
                            <FormControl>
                              <Input
                                type="number"
                                min={1}
                                max={31}
                                placeholder="Ex: 10"
                                {...field}
                                value={field.value || ""}
                              />
                            </FormControl>
                            <FormMessage />
                          </FormItem>
                        )}
                      />
                    </div>

                    <div className="pt-4">
                      <h4 className="text-sm font-semibold text-foreground mb-3 pb-2 border-b border-border">Atividade Econômica</h4>
                    </div>
                    <FormField

                      control={form.control}
                      name="cnae_principal"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>CNAE Principal</FormLabel>
                          <FormControl>
                            <Input placeholder="CNAE Principal" {...field} value={field.value || ""} />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />

                    <FormField
                      control={form.control}
                      name="cnaes"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>CNAEs Secundários</FormLabel>
                          <FormControl>
                            <Input placeholder="CNAEs separados por vírgula" {...field} value={field.value || ""} />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />

                    {/* Certificado Digital removido daqui para ficar apenas na aba Acessos */}




                    {/* DIEF Inicial para PJ */}
                    <div className="pt-4">
                      <h4 className="text-sm font-semibold text-foreground mb-3 pb-2 border-b border-border">Última DIEF</h4>
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <p className="col-span-full text-sm text-muted-foreground">
                        Informe a última DIEF para empresas que não têm essa obrigação mensal
                      </p>

                      <FormField
                        control={form.control}
                        name="ultima_dief_competencia"
                        render={({ field }) => (
                          <FormItem>
                            <FormLabel>Competência da Última DIEF</FormLabel>
                            <FormControl>
                              <Input 
                                type="month" 
                                placeholder="2024-01" 
                                {...field} 
                                value={field.value || ""} 
                              />
                            </FormControl>
                            <FormMessage />
                          </FormItem>
                        )}
                      />

                      <FormField
                        control={form.control}
                        name="ultima_dief_protocolo"
                        render={({ field }) => (
                          <FormItem>
                            <FormLabel>Nº Protocolo da Última DIEF</FormLabel>
                            <FormControl>
                              <Input 
                                placeholder="Ex: 123456789" 
                                {...field} 
                                value={field.value || ""} 
                              />
                            </FormControl>
                            <FormMessage />
                          </FormItem>
                        )}
                      />
                    </div>
                  </>
                )}
              </TabsContent>

              <TabsContent value="endereco" className="space-y-4 mt-4">
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <FormField
                    control={form.control}
                    name="endereco_cep"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>CEP</FormLabel>
                        <FormControl>
                          <Input placeholder="00000-000" {...field} value={field.value || ""} />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />

                  <FormField
                    control={form.control}
                    name="endereco_rua"
                    render={({ field }) => (
                      <FormItem className="md:col-span-2">
                        <FormLabel>Logradouro</FormLabel>
                        <FormControl>
                          <Input placeholder="Nome da rua" {...field} value={field.value || ""} />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                </div>

                <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                  <FormField
                    control={form.control}
                    name="endereco_numero"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Número</FormLabel>
                        <FormControl>
                          <Input placeholder="123" {...field} value={field.value || ""} />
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
                          <Input placeholder="Sala 1" {...field} value={field.value || ""} />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />

                  <FormField
                    control={form.control}
                    name="endereco_bairro"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Bairro</FormLabel>
                        <FormControl>
                          <Input placeholder="Centro" {...field} value={field.value || ""} />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />

                  <FormField
                    control={form.control}
                    name="endereco_cidade"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Cidade</FormLabel>
                        <FormControl>
                          <Input placeholder="São Paulo" {...field} value={field.value || ""} />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                </div>

                <FormField
                  control={form.control}
                  name="endereco_uf"
                  render={({ field }) => (
                    <FormItem className="w-32">
                      <FormLabel>UF</FormLabel>
                      <FormControl>
                        <Input placeholder="SP" maxLength={2} {...field} value={field.value || ""} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              </TabsContent>

              <TabsContent value="contato" className="space-y-4 mt-4">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <FormField
                    control={form.control}
                    name="telefone"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Telefone</FormLabel>
                        <FormControl>
                          <Input placeholder="(00) 00000-0000" {...field} value={field.value || ""} />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />

                  <FormField
                    control={form.control}
                    name="email"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Email</FormLabel>
                        <FormControl>
                          <Input placeholder="empresa@email.com" type="email" {...field} value={field.value || ""} />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                </div>

                <div className="rounded-lg border p-4 space-y-3">
                  <FormField
                    control={form.control}
                    name="login_2fa_copy_admin"
                    render={({ field }) => (
                      <FormItem className="flex items-center justify-between gap-4 space-y-0">
                        <div className="space-y-0.5">
                          <FormLabel>Enviar código de verificação também para o admin</FormLabel>
                          <p className="text-xs text-muted-foreground">
                            Ao ativar, o código de acesso (2FA) dos usuários desta empresa também será enviado
                            para o e-mail administrativo informado abaixo.
                          </p>
                        </div>
                        <FormControl>
                          <Switch checked={!!field.value} onCheckedChange={field.onChange} />
                        </FormControl>
                      </FormItem>
                    )}
                  />

                  {form.watch("login_2fa_copy_admin") && (
                    <FormField
                      control={form.control}
                      name="login_2fa_admin_email"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>E-mail do admin (cópia do código)</FormLabel>
                          <FormControl>
                            <Input
                              placeholder="gestaodecontabilidad3@gmail.com"
                              type="email"
                              {...field}
                              value={field.value || ""}
                            />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                  )}
                </div>

                <FormField
                  control={form.control}
                  name="observacoes"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Observações</FormLabel>
                      <FormControl>
                        <Textarea placeholder="Observações gerais..." {...field} value={field.value || ""} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              </TabsContent>

              {empresa?.id && (
                <TabsContent value="responsaveis" className="space-y-4 mt-4">
                  <div className="space-y-1">
                    <h2 className="text-lg font-semibold text-foreground flex items-center gap-2">
                      <Users className="h-4 w-4" />
                      Responsáveis por Departamento
                    </h2>
                    <p className="text-sm text-muted-foreground">
                      Defina os colaboradores internos responsáveis por cada departamento desta empresa.
                    </p>
                  </div>
                  <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-3">
                    {DEPARTMENTS.map((dept) => {
                      const currentResponsible = getResponsibleForDepartment(dept as string);
                      const { doDepartamento, outros } = getPartitionedUsers(dept as string);
                      const currentUser = internalUsers?.find(u => u.id === currentResponsible?.user_id);
                      const assigned = !!currentUser;

                      return (
                        <div
                          key={dept}
                          className={`rounded-sm border border-l-2 p-3 space-y-2 ${
                            assigned
                              ? "bg-[#111111] border-[#2A2A2A] border-l-primary"
                              : "bg-[#0A0A0A] border-[#1A1A1A] border-l-[#2A2A2A]"
                          }`}
                        >
                          <label className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                            {DEPARTMENT_LABELS[dept]}
                          </label>
                          <Select
                            value={currentResponsible?.user_id || "none"}
                            onValueChange={(value) => handleResponsibleChange(dept, value)}
                            disabled={addResponsibleMutation.isPending || removeResponsibleMutation.isPending}
                          >
                            <SelectTrigger className="h-9 bg-[#0A0A0A] border-[#2A2A2A]">
                              <SelectValue placeholder={loadingInternalUsers ? "..." : "Selecione..."} />
                            </SelectTrigger>
                            <SelectContent>
                              <SelectItem value="none">
                                <span className="text-muted-foreground">Nenhum</span>
                              </SelectItem>
                              {doDepartamento.length === 0 && outros.length === 0 ? (
                                <div className="px-2 py-4 text-sm text-muted-foreground text-center">
                                  Sem usuários
                                </div>
                              ) : (
                                <>
                                  {doDepartamento.length > 0 && (
                                    <SelectGroup>
                                      <SelectLabel>Do departamento</SelectLabel>
                                      {doDepartamento.map((user) => (
                                        <SelectItem key={user.id} value={user.id}>
                                          {user.full_name || user.email}
                                        </SelectItem>
                                      ))}
                                    </SelectGroup>
                                  )}
                                  {outros.length > 0 && (
                                    <>
                                      {doDepartamento.length > 0 && <SelectSeparator />}
                                      <SelectGroup>
                                        <SelectLabel>Outros usuários internos</SelectLabel>
                                        {outros.map((user) => (
                                          <SelectItem key={user.id} value={user.id}>
                                            {user.full_name || user.email}
                                            <span className="ml-2 text-[10px] opacity-50">(Sem depto)</span>
                                          </SelectItem>
                                        ))}
                                      </SelectGroup>
                                    </>
                                  )}
                                </>
                              )}
                            </SelectContent>
                          </Select>
                        </div>
                      );
                    })}
                  </div>
                </TabsContent>
              )}




              {empresa?.id && (
                <TabsContent value="responsabilidade-tecnica" className="space-y-4 mt-4">
                  <ResponsabilidadeTecnicaTab companyId={empresa.id} />
                </TabsContent>
              )}

              <TabsContent value="modulos" className="space-y-4 mt-4">
                <div className="space-y-1">
                  <h2 className="text-lg font-semibold text-foreground">Módulos do Portal do Cliente</h2>
                  <p className="text-sm text-muted-foreground">
                    Configure quais funcionalidades estarão disponíveis para esta empresa no portal do cliente
                  </p>
                </div>

                <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
                  {[
                    {
                      key: "pdv_habilitado" as const,
                      title: "PDV (Ponto de Venda)",
                      description: "Controle de vendas, estoque e produtos",
                      Icon: ShoppingCart,
                      iconColor: "text-blue-400",
                      accent: "border-l-blue-500",
                    },
                    {
                      key: "financeiro_habilitado" as const,
                      title: "Financeiro",
                      description: "Visualização de faturas, boletos e extratos",
                      Icon: Wallet,
                      iconColor: "text-emerald-400",
                      accent: "border-l-emerald-500",
                    },
                    {
                      key: "solicitacao_notas_habilitado" as const,
                      title: "Solicitação de Notas",
                      description: "Solicitações de emissão de NFS-e",
                      Icon: FileTextIcon,
                      iconColor: "text-purple-400",
                      accent: "border-l-purple-500",
                    },
                    {
                      key: "fiscal_habilitado" as const,
                      title: "Fiscal (Interno)",
                      description: "Empresa aparece no setor Fiscal do escritório",
                      Icon: Calculator,
                      iconColor: "text-orange-400",
                      accent: "border-l-orange-500",
                      disabled: isPF,
                    },
                    {
                      key: "contabil_habilitado" as const,
                      title: "Contábil (Interno)",
                      description: "Empresa aparece no setor Contábil do escritório",
                      Icon: BookOpen,
                      iconColor: "text-indigo-400",
                      accent: "border-l-indigo-500",
                    },
                    {
                      key: "dp_habilitado" as const,
                      title: "DP (Departamento Pessoal)",
                      description: "Empresa aparece no setor DP do escritório",
                      Icon: Users,
                      iconColor: "text-pink-400",
                      accent: "border-l-pink-500",
                    },
                    {
                      key: "site_habilitado" as const,
                      title: "Site (Loja Online / Plataformas)",
                      description: "Ativa site, catálogo, food, blog e outras soluções web",
                      Icon: Globe,
                      iconColor: "text-cyan-400",
                      accent: "border-l-cyan-500",
                    },
                  ].map(({ key, title, description, Icon, iconColor, accent, disabled }) => {
                    const active = !!modulosConfig[key];
                    return (
                      <div
                        key={key}
                        className={`rounded-sm border border-l-2 p-3 transition-colors ${
                          active
                            ? `bg-[#111111] border-[#2A2A2A] ${accent}`
                            : "bg-[#0A0A0A] border-[#1A1A1A] border-l-[#2A2A2A] hover:bg-[#111111]"
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div
                            className={`w-9 h-9 flex items-center justify-center rounded-sm ${
                              active ? "bg-[#1A1A1A]" : "bg-[#141414]"
                            } ${iconColor}`}
                          >
                            <Icon className="h-4 w-4" />
                          </div>
                          <Switch
                            checked={active}
                            disabled={disabled}
                            onCheckedChange={(checked) =>
                              setModulosConfig((prev) => ({ ...prev, [key]: checked }))
                            }
                          />
                        </div>
                        <p className="text-sm font-semibold text-foreground mt-2 leading-tight">{title}</p>
                        <p className="text-xs text-muted-foreground leading-tight mt-1">{description}</p>
                      </div>
                    );
                  })}
                </div>

                {modulosConfig.site_habilitado && (
                  <div className="mt-6 pt-4 border-t border-[#1A1A1A]">
                    <SiteSubmodulesSelector
                      selected={siteSubmodulos}
                      onChange={setSiteSubmodulos}
                    />
                  </div>
                )}

              </TabsContent>


              <TabsContent value="acessos-gov" className="space-y-4 mt-4">
                <GovAccessTab value={govAccess} onChange={setGovAccess} />
              </TabsContent>
            </Tabs>

            <div className="flex justify-end gap-3 pt-4 border-t sticky bottom-0 bg-background">
              {!inline && (
                <Button type="button" variant="outline" onClick={() => onOpenChange?.(false)}>
                  Cancelar
                </Button>
              )}
              <Button type="submit" className="btn-gold" disabled={isSubmitting}>
                {isSubmitting && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
                {empresa ? "Salvar Alterações" : "Cadastrar Empresa"}
              </Button>
            </div>
          </form>
        </Form>
  );

  if (inline) {
    return formBody;
  }

  return (
    <Dialog open={openProp} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-3xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{empresa ? (isPF ? "Editar Cliente" : "Editar Empresa") : (isPF ? "Novo Cliente" : "Nova Empresa")}</DialogTitle>
          <DialogDescription>
            {empresa
              ? isPF
                ? "Atualize os dados do cliente"
                : "Atualize os dados da empresa"
              : isPF
                ? "Preencha os dados para cadastrar um novo cliente"
                : "Preencha os dados para cadastrar uma nova empresa"}
          </DialogDescription>
        </DialogHeader>
        {formBody}
      </DialogContent>
    </Dialog>
  );
}

