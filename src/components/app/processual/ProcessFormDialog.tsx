import { useState, useEffect } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Separator } from "@/components/ui/separator";
import { Loader2, User, Building2, MapPin, Award, CalendarClock, AlertTriangle, FileText, Copy, Link, Paperclip, Check } from "lucide-react";
import { toast } from "sonner";
import { PROCESS_TYPES, PROCESS_PRIORITY, DEFAULT_STEPS, REQUIRED_DOCUMENTS, ALTERACAO_SUBTYPES } from "@/lib/process-constants";
import { useProcessToAgenda } from "@/hooks/useProcessToAgenda";

interface ProcessFormDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  process?: any;
  defaultCompanyId?: string;
  onSuccess?: () => void;
}

// Helper component for copy button
function CopyButton({ value, label }: { value: string; label?: string }) {
  const [copied, setCopied] = useState(false);
  
  const handleCopy = async () => {
    if (!value) return;
    await navigator.clipboard.writeText(value);
    setCopied(true);
    toast.success(`${label || 'Valor'} copiado!`);
    setTimeout(() => setCopied(false), 2000);
  };
  
  return (
    <Button
      type="button"
      variant="ghost"
      size="sm"
      className="h-8 w-8 p-0 shrink-0"
      onClick={handleCopy}
      disabled={!value}
    >
      {copied ? <Check className="h-3.5 w-3.5 text-green-600" /> : <Copy className="h-3.5 w-3.5" />}
    </Button>
  );
}

export function ProcessFormDialog({
  open,
  onOpenChange,
  process,
  defaultCompanyId,
  onSuccess,
}: ProcessFormDialogProps) {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const { syncProcessToAgenda } = useProcessToAgenda();
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [selectedTemplate, setSelectedTemplate] = useState<any>(null);
  const [formData, setFormData] = useState({
    company_id: defaultCompanyId || "",
    tipo: "abertura" as string,
    subtype: "",
    template_id: "",
    titulo: "",
    descricao: "",
    prioridade: "media",
    data_previsao: "",
    prazo_legal: "",
    prazo_interno: "",
    // Dados da empresa (para abertura)
    nova_nome_fantasia: "",
    cnaes_pretendidos: "",
    nova_endereco_cep: "",
    nova_endereco_rua: "",
    nova_endereco_numero: "",
    nova_endereco_bairro: "",
    nova_endereco_cidade: "",
    nova_endereco_uf: "",
    inscricao_imobiliaria: "",
    // Dados do sócio (para abertura)
    socio_nome_completo: "",
    socio_cpf: "",
    socio_rg: "",
    socio_email: "",
    socio_telefone: "",
    socio_senha_gov: "",
    socio_titulo_eleitor: "",
    // Certificado Digital
    possui_certificado_digital: false,
    certificado_tipo: "",
    certificado_titular: "",
    certificado_validade: "",
    // Documentos e Protocolos
    mapa_url: "",
    dbe_url: "",
    protocolo_viabilidade: "",
    protocolo_dbe: "",
    numero_nire: "",
  });

  const isAbertura = formData.tipo === "abertura";
  const isAlteracao = formData.tipo === "alteracao";

  // Fetch templates for alteração
  const { data: templates = [] } = useQuery({
    queryKey: ["process-templates", formData.tipo],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("process_templates")
        .select(`
          *,
          process_template_steps(*, order_index),
          process_template_documents(*)
        `)
        .eq("process_type", formData.tipo)
        .eq("is_active", true)
        .order("name");
      if (error) throw error;
      return data;
    },
    enabled: !!formData.tipo,
  });

  // Fetch companies
  const { data: companies = [] } = useQuery({
    queryKey: ["companies-list"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("companies")
        .select("id, razao_social, nome_fantasia, cnpj")
        .eq("status", "ativo")
        .order("razao_social");
      if (error) throw error;
      return data;
    },
  });

  useEffect(() => {
    if (process) {
      setFormData({
        company_id: process.company_id || "",
        tipo: process.tipo || "abertura",
        subtype: process.subtype || "",
        template_id: process.template_id || "",
        titulo: process.titulo || "",
        descricao: process.descricao || "",
        prioridade: process.prioridade || "media",
        data_previsao: process.data_previsao || "",
        prazo_legal: process.prazo_legal || "",
        prazo_interno: process.prazo_interno || "",
        nova_nome_fantasia: process.nova_nome_fantasia || "",
        cnaes_pretendidos: process.cnaes_pretendidos || "",
        nova_endereco_cep: process.nova_endereco_cep || "",
        nova_endereco_rua: process.nova_endereco_rua || "",
        nova_endereco_numero: process.nova_endereco_numero || "",
        nova_endereco_bairro: process.nova_endereco_bairro || "",
        nova_endereco_cidade: process.nova_endereco_cidade || "",
        nova_endereco_uf: process.nova_endereco_uf || "",
        inscricao_imobiliaria: process.inscricao_imobiliaria || "",
        socio_nome_completo: process.socio_nome_completo || "",
        socio_cpf: process.socio_cpf || "",
        socio_rg: process.socio_rg || "",
        socio_email: process.socio_email || "",
        socio_telefone: process.socio_telefone || "",
        socio_senha_gov: "", // Password is encrypted, don't populate from DB
        socio_titulo_eleitor: process.socio_titulo_eleitor || "",
        possui_certificado_digital: process.possui_certificado_digital || false,
        certificado_tipo: process.certificado_tipo || "",
        certificado_titular: process.certificado_titular || "",
        certificado_validade: process.certificado_validade || "",
        mapa_url: process.mapa_url || "",
        dbe_url: process.dbe_url || "",
        protocolo_viabilidade: process.protocolo_viabilidade || "",
        protocolo_dbe: process.protocolo_dbe || "",
        numero_nire: process.numero_nire || "",
      });
      setSelectedTemplate(null);
    } else {
      setFormData({
        company_id: defaultCompanyId || "",
        tipo: "abertura",
        subtype: "",
        template_id: "",
        titulo: "",
        descricao: "",
        prioridade: "media",
        data_previsao: "",
        prazo_legal: "",
        prazo_interno: "",
        nova_nome_fantasia: "",
        cnaes_pretendidos: "",
        nova_endereco_cep: "",
        nova_endereco_rua: "",
        nova_endereco_numero: "",
        nova_endereco_bairro: "",
        nova_endereco_cidade: "",
        nova_endereco_uf: "",
        inscricao_imobiliaria: "",
        socio_nome_completo: "",
        socio_cpf: "",
        socio_rg: "",
        socio_email: "",
        socio_telefone: "",
        socio_senha_gov: "",
        socio_titulo_eleitor: "",
        possui_certificado_digital: false,
        certificado_tipo: "",
        certificado_titular: "",
        certificado_validade: "",
        mapa_url: "",
        dbe_url: "",
        protocolo_viabilidade: "",
        protocolo_dbe: "",
        numero_nire: "",
      });
      setSelectedTemplate(null);
    }
  }, [process, open, defaultCompanyId]);

  // Auto-generate title based on type
  useEffect(() => {
    if (!process && formData.tipo) {
      const tipoLabel = PROCESS_TYPES.find((t) => t.value === formData.tipo)?.label;
      
      if (isAbertura && formData.socio_nome_completo) {
        setFormData((prev) => ({
          ...prev,
          titulo: `${tipoLabel} - ${formData.nova_nome_fantasia || formData.socio_nome_completo}`,
        }));
      } else if (!isAbertura && formData.company_id) {
        const company = companies.find((c) => c.id === formData.company_id);
        if (company && tipoLabel) {
          setFormData((prev) => ({
            ...prev,
            titulo: `${tipoLabel} - ${company.razao_social}`,
          }));
        }
      }
    }
  }, [formData.company_id, formData.tipo, formData.socio_nome_completo, formData.nova_nome_fantasia, companies, process, isAbertura]);

  const createMutation = useMutation({
    mutationFn: async () => {
      // Validations
      if (!isAbertura && !formData.company_id) {
        throw new Error("Selecione a empresa para este tipo de processo");
      }
      if (isAbertura && !formData.socio_nome_completo) {
        throw new Error("Informe o nome completo do sócio");
      }
      if (!formData.titulo) {
        throw new Error("Informe o título do processo");
      }

      // Determine steps based on template or defaults
      let stepsToUse: { titulo: string; descricao?: string; ordem: number; template_step_id?: string }[] = [];
      let docsToUse: { nome: string; obrigatorio: boolean }[] = [];

      if (selectedTemplate) {
        // Use template steps
        const templateSteps = selectedTemplate.process_template_steps || [];
        stepsToUse = templateSteps
          .sort((a: any, b: any) => a.order_index - b.order_index)
          .map((step: any, index: number) => ({
            titulo: step.name,
            descricao: step.description || null,
            ordem: index + 1,
            template_step_id: step.id,
          }));

        // Use template documents
        const templateDocs = selectedTemplate.process_template_documents || [];
        docsToUse = templateDocs.map((doc: any) => ({
          nome: doc.document_name,
          obrigatorio: doc.is_mandatory,
        }));
      } else {
        // Use default steps
        const defaultSteps = DEFAULT_STEPS[formData.tipo] || [];
        stepsToUse = defaultSteps.map((titulo, index) => ({
          titulo,
          ordem: index + 1,
        }));

        // Use default documents
        const defaultDocs = REQUIRED_DOCUMENTS[formData.tipo] || [];
        docsToUse = defaultDocs.map((nome) => ({
          nome,
          obrigatorio: true,
        }));
      }

      // Create process
      const { data: newProcess, error: processError } = await supabase
        .from("company_processes")
        .insert({
          company_id: isAbertura ? null : formData.company_id,
          tipo: formData.tipo as any,
          subtype: formData.subtype || null,
          template_id: selectedTemplate?.id || null,
          titulo: formData.titulo,
          descricao: formData.descricao || null,
          prioridade: formData.prioridade,
          data_previsao: formData.data_previsao || null,
          prazo_legal: formData.prazo_legal || null,
          prazo_interno: formData.prazo_interno || null,
          created_by: user?.id,
          etapa_atual: stepsToUse[0]?.titulo || null,
          // Dados da empresa (abertura)
          nova_nome_fantasia: isAbertura ? formData.nova_nome_fantasia || null : null,
          nova_razao_social: isAbertura ? formData.socio_nome_completo : null,
          cnaes_pretendidos: isAbertura ? formData.cnaes_pretendidos || null : null,
          nova_endereco_cep: isAbertura ? formData.nova_endereco_cep || null : null,
          nova_endereco_rua: isAbertura ? formData.nova_endereco_rua || null : null,
          nova_endereco_numero: isAbertura ? formData.nova_endereco_numero || null : null,
          nova_endereco_bairro: isAbertura ? formData.nova_endereco_bairro || null : null,
          nova_endereco_cidade: isAbertura ? formData.nova_endereco_cidade || null : null,
          nova_endereco_uf: isAbertura ? formData.nova_endereco_uf || null : null,
          inscricao_imobiliaria: isAbertura ? formData.inscricao_imobiliaria || null : null,
          // Dados do sócio
          socio_nome_completo: isAbertura ? formData.socio_nome_completo : null,
          socio_cpf: isAbertura ? formData.socio_cpf || null : null,
          socio_rg: isAbertura ? formData.socio_rg || null : null,
          socio_email: isAbertura ? formData.socio_email || null : null,
          socio_telefone: isAbertura ? formData.socio_telefone || null : null,
          socio_titulo_eleitor: isAbertura ? formData.socio_titulo_eleitor || null : null,
          // Certificado digital
          possui_certificado_digital: isAbertura ? formData.possui_certificado_digital : null,
          certificado_tipo: isAbertura && formData.possui_certificado_digital ? formData.certificado_tipo || null : null,
          certificado_titular: isAbertura && formData.possui_certificado_digital ? formData.certificado_titular || null : null,
          certificado_validade: isAbertura && formData.possui_certificado_digital && formData.certificado_validade ? formData.certificado_validade : null,
        })
        .select()
        .single();

      if (processError) throw processError;

      // Create steps
      if (stepsToUse.length > 0) {
        const stepsToInsert = stepsToUse.map((step) => ({
          process_id: newProcess.id,
          titulo: step.titulo,
          descricao: step.descricao || null,
          ordem: step.ordem,
          template_step_id: step.template_step_id || null,
        }));

        const { error: stepsError } = await supabase
          .from("process_steps")
          .insert(stepsToInsert);

        if (stepsError) throw stepsError;
      }

      // Create document checklist
      if (docsToUse.length > 0) {
        const docsToInsert = docsToUse.map((doc) => ({
          process_id: newProcess.id,
          nome: doc.nome,
          obrigatorio: doc.obrigatorio,
        }));

        const { error: docsError } = await supabase
          .from("process_documents")
          .insert(docsToInsert);

        if (docsError) throw docsError;
      }

      // Add history entry
      await supabase.from("process_history").insert({
        process_id: newProcess.id,
        tipo: "criacao",
        descricao: `Processo criado: ${formData.titulo}${selectedTemplate ? ` (Template: ${selectedTemplate.name})` : ''}`,
        created_by: user?.id,
      });

      // Store GOV.BR password securely using encrypted storage
      if (isAbertura && formData.socio_senha_gov) {
        await supabase.rpc('set_gov_password', {
          process_id: newProcess.id,
          new_password: formData.socio_senha_gov
        });
      }

      return newProcess;
    },
    onSuccess: (newProcess) => {
      queryClient.invalidateQueries({ queryKey: ["company-processes"] });
      
      // Sync to agenda if there are dates
      if (formData.prazo_legal || formData.prazo_interno || formData.data_previsao) {
        syncProcessToAgenda.mutate({
          id: newProcess.id,
          titulo: formData.titulo,
          tipo: formData.tipo,
          subtype: formData.subtype || null,
          company_id: formData.company_id || null,
          prioridade: formData.prioridade,
          prazo_legal: formData.prazo_legal || null,
          prazo_interno: formData.prazo_interno || null,
          data_previsao: formData.data_previsao || null,
          responsavel_id: null,
        });
        toast.success("Processo criado e prazos adicionados à agenda!");
      } else {
        toast.success("Processo criado com sucesso!");
      }
      
      onOpenChange(false);
      onSuccess?.();
    },
    onError: (error: any) => {
      toast.error(error.message || "Erro ao criar processo");
    },
  });

  const updateMutation = useMutation({
    mutationFn: async () => {
      const updateData: any = {
        titulo: formData.titulo,
        descricao: formData.descricao || null,
        prioridade: formData.prioridade,
        data_previsao: formData.data_previsao || null,
        prazo_legal: formData.prazo_legal || null,
        prazo_interno: formData.prazo_interno || null,
        subtype: formData.subtype || null,
        // Atualiza vínculo com empresa (exceto abertura que não tem empresa inicialmente)
        company_id: formData.company_id || null,
        // Documentos e Protocolos - disponível para todos os tipos
        mapa_url: formData.mapa_url || null,
        dbe_url: formData.dbe_url || null,
        protocolo_viabilidade: formData.protocolo_viabilidade || null,
        protocolo_dbe: formData.protocolo_dbe || null,
        numero_nire: formData.numero_nire || null,
      };

      // Se for abertura, atualiza os campos específicos
      if (process.tipo === "abertura") {
        updateData.nova_nome_fantasia = formData.nova_nome_fantasia || null;
        updateData.cnaes_pretendidos = formData.cnaes_pretendidos || null;
        updateData.nova_endereco_cep = formData.nova_endereco_cep || null;
        updateData.nova_endereco_rua = formData.nova_endereco_rua || null;
        updateData.nova_endereco_numero = formData.nova_endereco_numero || null;
        updateData.nova_endereco_bairro = formData.nova_endereco_bairro || null;
        updateData.nova_endereco_cidade = formData.nova_endereco_cidade || null;
        updateData.nova_endereco_uf = formData.nova_endereco_uf || null;
        updateData.inscricao_imobiliaria = formData.inscricao_imobiliaria || null;
        updateData.socio_nome_completo = formData.socio_nome_completo;
        updateData.socio_cpf = formData.socio_cpf || null;
        updateData.socio_rg = formData.socio_rg || null;
        updateData.socio_email = formData.socio_email || null;
        updateData.socio_telefone = formData.socio_telefone || null;
        updateData.socio_titulo_eleitor = formData.socio_titulo_eleitor || null;
        updateData.possui_certificado_digital = formData.possui_certificado_digital;
        updateData.certificado_tipo = formData.possui_certificado_digital ? formData.certificado_tipo || null : null;
        updateData.certificado_titular = formData.possui_certificado_digital ? formData.certificado_titular || null : null;
        updateData.certificado_validade = formData.possui_certificado_digital && formData.certificado_validade ? formData.certificado_validade : null;
      }

      const { error } = await supabase
        .from("company_processes")
        .update(updateData)
        .eq("id", process.id);

      if (error) throw error;

      // Add history entry for update
      await supabase.from("process_history").insert({
        process_id: process.id,
        tipo: "atualizacao",
        descricao: `Processo atualizado`,
        created_by: user?.id,
      });

      // Update GOV.BR password securely if provided
      if (process.tipo === "abertura" && formData.socio_senha_gov) {
        await supabase.rpc('set_gov_password', {
          process_id: process.id,
          new_password: formData.socio_senha_gov
        });
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["company-processes"] });
      queryClient.invalidateQueries({ queryKey: ["process-detail"] });
      
      // Sync to agenda if there are dates
      if (formData.prazo_legal || formData.prazo_interno || formData.data_previsao) {
        syncProcessToAgenda.mutate({
          id: process.id,
          titulo: formData.titulo,
          tipo: process.tipo,
          subtype: formData.subtype || null,
          company_id: process.company_id || formData.company_id || null,
          prioridade: formData.prioridade,
          prazo_legal: formData.prazo_legal || null,
          prazo_interno: formData.prazo_interno || null,
          data_previsao: formData.data_previsao || null,
          responsavel_id: process.responsavel_id || null,
        });
        toast.success("Processo atualizado e agenda sincronizada!");
      } else {
        toast.success("Processo atualizado!");
      }
      
      onOpenChange(false);
      onSuccess?.();
    },
    onError: () => {
      toast.error("Erro ao atualizar processo");
    },
  });

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSubmitting(true);
    try {
      if (process) {
        await updateMutation.mutateAsync();
      } else {
        await createMutation.mutateAsync();
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const isEditingAbertura = process?.tipo === "abertura";
  const isEditingAlteracao = process?.tipo === "alteracao";
  const showAberturaFields = (!process && isAbertura) || isEditingAbertura;
  const showAlteracaoFields = (!process && isAlteracao) || isEditingAlteracao;

  // Get company name for display
  const processCompany = companies.find((c) => c.id === (process?.company_id || formData.company_id));

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl max-h-[90vh]">
        <DialogHeader>
          <DialogTitle>
            {process ? "Editar Processo" : "Novo Processo"}
          </DialogTitle>
        </DialogHeader>

        <ScrollArea className="max-h-[calc(90vh-120px)]">
          <form onSubmit={handleSubmit} className="space-y-4 pr-4">
            {/* Modo edição: Mostrar informações do processo */}
            {process && (
              <div className="p-4 border rounded-lg bg-muted/30 space-y-3">
                <div className="flex items-center gap-2 text-sm font-medium">
                  <FileText className="h-4 w-4" />
                  Informações do Processo
                </div>
                <div className="grid grid-cols-2 gap-4 text-sm">
                  <div>
                    <span className="text-muted-foreground">Tipo:</span>
                    <span className="ml-2 font-medium">
                      {PROCESS_TYPES.find(t => t.value === process.tipo)?.label || process.tipo}
                    </span>
                  </div>
                  {process.subtype && (
                    <div>
                      <span className="text-muted-foreground">Subtipo:</span>
                      <span className="ml-2 font-medium">
                        {ALTERACAO_SUBTYPES.find(s => s.value === process.subtype)?.label || process.subtype}
                      </span>
                    </div>
                  )}
                  <div>
                    <span className="text-muted-foreground">Status:</span>
                    <span className="ml-2 font-medium capitalize">{process.status}</span>
                  </div>
                  <div>
                    <span className="text-muted-foreground">Criado em:</span>
                    <span className="ml-2 font-medium">
                      {new Date(process.created_at).toLocaleDateString('pt-BR')}
                    </span>
                  </div>
                </div>

                {/* Seletor de empresa editável */}
                <div className="space-y-2 pt-2 border-t">
                  <Label className="flex items-center gap-2">
                    <Building2 className="h-4 w-4" />
                    Empresa Vinculada
                  </Label>
                  <Select
                    value={formData.company_id || "__none__"}
                    onValueChange={(v) => setFormData({ ...formData, company_id: v === "__none__" ? "" : v })}
                  >
                    <SelectTrigger>
                      <SelectValue placeholder="Selecione uma empresa" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="__none__">Nenhuma empresa vinculada</SelectItem>
                      {companies.map((c) => (
                        <SelectItem key={c.id} value={c.id}>
                          {c.razao_social} - {c.cnpj}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>
            )}

            {/* Modo criação: Seleção de tipo */}
            {!process && (
              <div className="space-y-2">
                <Label>Tipo de Processo *</Label>
                <Select
                  value={formData.tipo}
                  onValueChange={(v) => {
                    setFormData({ ...formData, tipo: v, company_id: "", subtype: "", template_id: "" });
                    setSelectedTemplate(null);
                  }}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {PROCESS_TYPES.map((tipo) => (
                      <SelectItem key={tipo.value} value={tipo.value}>
                        {tipo.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            )}

            {/* Para Alteração: seleção de subtipo e template */}
            {showAlteracaoFields && (
              <div className="space-y-4 p-4 border rounded-lg bg-blue-50/50 dark:bg-blue-950/20">
                <div className="flex items-center gap-2 text-sm font-medium">
                  <FileText className="h-4 w-4" />
                  Configurações de Alteração
                </div>

                <div className="space-y-2">
                  <Label>Subtipo de Alteração</Label>
                  <Select
                    value={formData.subtype || "__none__"}
                    onValueChange={(v) => {
                      const newSubtype = v === "__none__" ? "" : v;
                      setFormData({ ...formData, subtype: newSubtype, template_id: "" });
                      // Auto-select template if matches subtype
                      if (v !== "__none__") {
                        const matchingTemplate = templates.find((t: any) => t.subtype === v);
                        setSelectedTemplate(matchingTemplate || null);
                      } else {
                        setSelectedTemplate(null);
                      }
                    }}
                  >
                    <SelectTrigger>
                      <SelectValue placeholder="Selecione o tipo de alteração" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="__none__">Nenhum subtipo específico</SelectItem>
                      {ALTERACAO_SUBTYPES.map((subtype) => (
                        <SelectItem key={subtype.value} value={subtype.value}>
                          {subtype.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                {!process && templates.length > 0 && (
                  <div className="space-y-2">
                    <Label>Template de Processo</Label>
                    <Select
                      value={selectedTemplate?.id || "__none__"}
                      onValueChange={(v) => {
                        if (v === "__none__") {
                          setSelectedTemplate(null);
                          setFormData({ ...formData, template_id: "" });
                        } else {
                          const template = templates.find((t: any) => t.id === v);
                          setSelectedTemplate(template || null);
                          if (template) {
                            setFormData({ ...formData, template_id: v, subtype: template.subtype || formData.subtype });
                          }
                        }
                      }}
                    >
                      <SelectTrigger>
                        <SelectValue placeholder="Usar template padrão" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="__none__">Sem template (etapas padrão)</SelectItem>
                        {templates.map((template: any) => (
                          <SelectItem key={template.id} value={template.id}>
                            {template.name}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <p className="text-xs text-muted-foreground">
                      O template define as etapas e documentos do processo automaticamente
                    </p>
                  </div>
                )}

                {!process && selectedTemplate && (
                  <div className="p-3 bg-primary/5 rounded-md border border-primary/20">
                    <p className="text-sm font-medium text-primary mb-2">
                      Template: {selectedTemplate.name}
                    </p>
                    <p className="text-xs text-muted-foreground mb-2">
                      {selectedTemplate.description}
                    </p>
                    <div className="flex gap-4 text-xs">
                      <span className="flex items-center gap-1">
                        <FileText className="h-3 w-3" />
                        {selectedTemplate.process_template_steps?.length || 0} etapas
                      </span>
                      <span className="flex items-center gap-1">
                        📄 {selectedTemplate.process_template_documents?.length || 0} documentos
                      </span>
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* Para Abertura: campos específicos */}
            {showAberturaFields && (
              <>
                {/* Dados do Sócio */}
                <div className="space-y-4 p-4 border rounded-lg bg-muted/30">
                  <div className="flex items-center gap-2 text-sm font-medium">
                    <User className="h-4 w-4" />
                    Dados do Sócio
                  </div>
                  
                  <div className="grid grid-cols-2 gap-4">
                    <div className="col-span-2 space-y-2">
                      <Label>Nome Completo *</Label>
                      <Input
                        value={formData.socio_nome_completo}
                        onChange={(e) => setFormData({ ...formData, socio_nome_completo: e.target.value })}
                        placeholder="Nome completo do sócio"
                      />
                    </div>
                    <div className="space-y-2">
                      <Label>CPF</Label>
                      <Input
                        value={formData.socio_cpf}
                        onChange={(e) => setFormData({ ...formData, socio_cpf: e.target.value })}
                        placeholder="000.000.000-00"
                      />
                    </div>
                    <div className="space-y-2">
                      <Label>RG ou CNH</Label>
                      <Input
                        value={formData.socio_rg}
                        onChange={(e) => setFormData({ ...formData, socio_rg: e.target.value })}
                        placeholder="Número do documento"
                      />
                    </div>
                    <div className="space-y-2">
                      <Label>E-mail</Label>
                      <Input
                        type="email"
                        value={formData.socio_email}
                        onChange={(e) => setFormData({ ...formData, socio_email: e.target.value })}
                        placeholder="email@exemplo.com"
                      />
                    </div>
                    <div className="space-y-2">
                      <Label>Telefone / WhatsApp</Label>
                      <Input
                        value={formData.socio_telefone}
                        onChange={(e) => setFormData({ ...formData, socio_telefone: e.target.value })}
                        placeholder="(00) 00000-0000"
                      />
                    </div>
                    <div className="space-y-2">
                      <Label>Senha GOV.BR</Label>
                      <Input
                        type="password"
                        value={formData.socio_senha_gov}
                        onChange={(e) => setFormData({ ...formData, socio_senha_gov: e.target.value })}
                        placeholder="Senha de acesso"
                      />
                    </div>
                    <div className="space-y-2">
                      <Label>Título de Eleitor</Label>
                      <Input
                        value={formData.socio_titulo_eleitor}
                        onChange={(e) => setFormData({ ...formData, socio_titulo_eleitor: e.target.value })}
                        placeholder="Número do título"
                      />
                    </div>
                  </div>
                </div>

                {/* Dados da Empresa */}
                <div className="space-y-4 p-4 border rounded-lg bg-muted/30">
                  <div className="flex items-center gap-2 text-sm font-medium">
                    <Building2 className="h-4 w-4" />
                    Dados da Empresa
                  </div>
                  
                  <div className="grid grid-cols-2 gap-4">
                    <div className="space-y-2">
                      <Label>Nome Fantasia</Label>
                      <Input
                        value={formData.nova_nome_fantasia}
                        onChange={(e) => setFormData({ ...formData, nova_nome_fantasia: e.target.value })}
                        placeholder="Nome fantasia desejado"
                      />
                    </div>
                    <div className="space-y-2">
                      <Label>Inscrição Imobiliária / IPTU</Label>
                      <Input
                        value={formData.inscricao_imobiliaria}
                        onChange={(e) => setFormData({ ...formData, inscricao_imobiliaria: e.target.value })}
                        placeholder="Número da inscrição"
                      />
                    </div>
                    <div className="col-span-2 space-y-2">
                      <Label>Atividades (CNAEs) pretendidas</Label>
                      <Textarea
                        value={formData.cnaes_pretendidos}
                        onChange={(e) => setFormData({ ...formData, cnaes_pretendidos: e.target.value })}
                        placeholder="Descreva as atividades que serão exercidas..."
                        rows={2}
                      />
                    </div>
                  </div>

                  <Separator />

                  <div className="flex items-center gap-2 text-sm font-medium text-muted-foreground">
                    <MapPin className="h-4 w-4" />
                    Endereço Comercial
                  </div>

                  <div className="grid grid-cols-3 gap-4">
                    <div className="space-y-2">
                      <Label>CEP</Label>
                      <Input
                        value={formData.nova_endereco_cep}
                        onChange={(e) => setFormData({ ...formData, nova_endereco_cep: e.target.value })}
                        placeholder="00000-000"
                      />
                    </div>
                    <div className="col-span-2 space-y-2">
                      <Label>Rua</Label>
                      <Input
                        value={formData.nova_endereco_rua}
                        onChange={(e) => setFormData({ ...formData, nova_endereco_rua: e.target.value })}
                        placeholder="Nome da rua"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-4 gap-4">
                    <div className="space-y-2">
                      <Label>Número</Label>
                      <Input
                        value={formData.nova_endereco_numero}
                        onChange={(e) => setFormData({ ...formData, nova_endereco_numero: e.target.value })}
                        placeholder="Nº"
                      />
                    </div>
                    <div className="space-y-2">
                      <Label>Bairro</Label>
                      <Input
                        value={formData.nova_endereco_bairro}
                        onChange={(e) => setFormData({ ...formData, nova_endereco_bairro: e.target.value })}
                        placeholder="Bairro"
                      />
                    </div>
                    <div className="space-y-2">
                      <Label>Cidade</Label>
                      <Input
                        value={formData.nova_endereco_cidade}
                        onChange={(e) => setFormData({ ...formData, nova_endereco_cidade: e.target.value })}
                        placeholder="Cidade"
                      />
                    </div>
                    <div className="space-y-2">
                      <Label>UF</Label>
                      <Input
                        value={formData.nova_endereco_uf}
                        onChange={(e) => setFormData({ ...formData, nova_endereco_uf: e.target.value })}
                        placeholder="UF"
                        maxLength={2}
                      />
                    </div>
                  </div>
                </div>

                {/* Certificado Digital */}
                <div className="space-y-4 p-4 border rounded-lg bg-muted/30">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2 text-sm font-medium">
                      <Award className="h-4 w-4" />
                      Possui Certificado Digital?
                    </div>
                    <Switch
                      checked={formData.possui_certificado_digital}
                      onCheckedChange={(checked) => setFormData({ ...formData, possui_certificado_digital: checked })}
                    />
                  </div>
                  
                  {formData.possui_certificado_digital && (
                    <div className="grid grid-cols-3 gap-4 pt-2">
                      <div className="space-y-2">
                        <Label>Tipo</Label>
                        <Select
                          value={formData.certificado_tipo}
                          onValueChange={(v) => setFormData({ ...formData, certificado_tipo: v })}
                        >
                          <SelectTrigger>
                            <SelectValue placeholder="Selecione" />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="e-CPF A1">e-CPF A1</SelectItem>
                            <SelectItem value="e-CPF A3">e-CPF A3</SelectItem>
                            <SelectItem value="e-CNPJ A1">e-CNPJ A1</SelectItem>
                            <SelectItem value="e-CNPJ A3">e-CNPJ A3</SelectItem>
                          </SelectContent>
                        </Select>
                      </div>
                      <div className="space-y-2">
                        <Label>Titular</Label>
                        <Input
                          value={formData.certificado_titular}
                          onChange={(e) => setFormData({ ...formData, certificado_titular: e.target.value })}
                          placeholder="Nome do titular"
                        />
                      </div>
                      <div className="space-y-2">
                        <Label>Validade</Label>
                        <Input
                          type="date"
                          value={formData.certificado_validade}
                          onChange={(e) => setFormData({ ...formData, certificado_validade: e.target.value })}
                        />
                      </div>
                    </div>
                  )}
                </div>
              </>
            )}

            {/* Para outros tipos: seleção de empresa existente */}
            {!process && !isAbertura && (
              <div className="space-y-2">
                <Label>Empresa *</Label>
                <Select
                  value={formData.company_id}
                  onValueChange={(v) => setFormData({ ...formData, company_id: v })}
                >
                  <SelectTrigger>
                    <SelectValue placeholder="Selecione a empresa" />
                  </SelectTrigger>
                  <SelectContent>
                    {companies.map((company) => (
                      <SelectItem key={company.id} value={company.id}>
                        {company.razao_social} - {company.cnpj}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            )}

            <Separator />

            <div className="space-y-2">
              <Label>Título *</Label>
              <Input
                value={formData.titulo}
                onChange={(e) => setFormData({ ...formData, titulo: e.target.value })}
                placeholder="Título do processo"
              />
            </div>

            <div className="space-y-2">
              <Label>Descrição / Observações</Label>
              <Textarea
                value={formData.descricao}
                onChange={(e) => setFormData({ ...formData, descricao: e.target.value })}
                placeholder="Detalhes adicionais..."
                rows={3}
              />
            </div>

            {/* Documentos e Protocolos */}
            <div className="space-y-4 p-4 border rounded-lg bg-green-50/50 dark:bg-green-950/20">
              <div className="flex items-center gap-2 text-sm font-medium">
                <Paperclip className="h-4 w-4" />
                Documentos e Protocolos
              </div>
              
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label>Protocolo de Viabilidade</Label>
                  <div className="flex gap-1">
                    <Input
                      value={formData.protocolo_viabilidade}
                      onChange={(e) => setFormData({ ...formData, protocolo_viabilidade: e.target.value })}
                      placeholder="Número do protocolo"
                    />
                    <CopyButton value={formData.protocolo_viabilidade} label="Protocolo" />
                  </div>
                </div>
                <div className="space-y-2">
                  <Label>Protocolo DBE</Label>
                  <div className="flex gap-1">
                    <Input
                      value={formData.protocolo_dbe}
                      onChange={(e) => setFormData({ ...formData, protocolo_dbe: e.target.value })}
                      placeholder="Protocolo do DBE"
                    />
                    <CopyButton value={formData.protocolo_dbe} label="Protocolo DBE" />
                  </div>
                </div>
                <div className="space-y-2">
                  <Label>Número NIRE</Label>
                  <div className="flex gap-1">
                    <Input
                      value={formData.numero_nire}
                      onChange={(e) => setFormData({ ...formData, numero_nire: e.target.value })}
                      placeholder="NIRE da Junta Comercial"
                    />
                    <CopyButton value={formData.numero_nire} label="NIRE" />
                  </div>
                </div>
              </div>

              <Separator />

              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label className="flex items-center gap-2">
                    <Link className="h-3 w-3" />
                    Link do MAP
                  </Label>
                  <div className="flex gap-1">
                    <Input
                      value={formData.mapa_url}
                      onChange={(e) => setFormData({ ...formData, mapa_url: e.target.value })}
                      placeholder="https://..."
                    />
                    <CopyButton value={formData.mapa_url} label="Link MAP" />
                    {formData.mapa_url && (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        className="h-8 px-2 shrink-0"
                        onClick={() => window.open(formData.mapa_url, '_blank')}
                      >
                        Abrir
                      </Button>
                    )}
                  </div>
                  <p className="text-xs text-muted-foreground">
                    Memorial de Alteração de Pessoas
                  </p>
                </div>
                <div className="space-y-2">
                  <Label className="flex items-center gap-2">
                    <Link className="h-3 w-3" />
                    Link do DBE
                  </Label>
                  <div className="flex gap-1">
                    <Input
                      value={formData.dbe_url}
                      onChange={(e) => setFormData({ ...formData, dbe_url: e.target.value })}
                      placeholder="https://..."
                    />
                    <CopyButton value={formData.dbe_url} label="Link DBE" />
                    {formData.dbe_url && (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        className="h-8 px-2 shrink-0"
                        onClick={() => window.open(formData.dbe_url, '_blank')}
                      >
                        Abrir
                      </Button>
                    )}
                  </div>
                  <p className="text-xs text-muted-foreground">
                    Documento Básico de Entrada
                  </p>
                </div>
              </div>
            </div>

            {/* Prazos */}
            <div className="space-y-4 p-4 border rounded-lg bg-amber-50/50 dark:bg-amber-950/20">
              <div className="flex items-center gap-2 text-sm font-medium">
                <CalendarClock className="h-4 w-4" />
                Prazos do Processo
              </div>
              
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label className="flex items-center gap-2">
                    <AlertTriangle className="h-3 w-3 text-red-500" />
                    Prazo Legal
                  </Label>
                  <Input
                    type="date"
                    value={formData.prazo_legal}
                    onChange={(e) => setFormData({ ...formData, prazo_legal: e.target.value })}
                  />
                  <p className="text-xs text-muted-foreground">
                    Prazo determinado pelo governo (após esse prazo há multa)
                  </p>
                </div>
                <div className="space-y-2">
                  <Label>Prazo Interno</Label>
                  <Input
                    type="date"
                    value={formData.prazo_interno}
                    onChange={(e) => setFormData({ ...formData, prazo_interno: e.target.value })}
                  />
                  <p className="text-xs text-muted-foreground">
                    Prazo interno da contabilidade
                  </p>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label>Prioridade</Label>
                <Select
                  value={formData.prioridade}
                  onValueChange={(v) => setFormData({ ...formData, prioridade: v })}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {PROCESS_PRIORITY.map((p) => (
                      <SelectItem key={p.value} value={p.value}>
                        {p.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-2">
                <Label>Previsão de Conclusão</Label>
                <Input
                  type="date"
                  value={formData.data_previsao}
                  onChange={(e) => setFormData({ ...formData, data_previsao: e.target.value })}
                />
              </div>
            </div>

            <div className="flex justify-end gap-3 pt-4">
              <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
                Cancelar
              </Button>
              <Button type="submit" className="btn-gold" disabled={isSubmitting}>
                {isSubmitting && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
                {process ? "Salvar" : "Criar Processo"}
              </Button>
            </div>
          </form>
        </ScrollArea>
      </DialogContent>
    </Dialog>
  );
}
