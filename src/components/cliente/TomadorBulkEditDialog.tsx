import { useState, useCallback, useMemo, memo } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useClientThemeClasses } from "@/hooks/useClientThemeClasses";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { Progress } from "@/components/ui/progress";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import { Separator } from "@/components/ui/separator";
import { ScrollArea } from "@/components/ui/scroll-area";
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
import { Loader2, Save, X, Building2, Calculator, Receipt, MapPin, FileText } from "lucide-react";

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

const REGIMES_TRIBUTARIOS = [
  { value: "simples_nacional", label: "Simples Nacional" },
  { value: "lucro_presumido", label: "Lucro Presumido" },
  { value: "lucro_real", label: "Lucro Real" },
];

const TRIBUTACAO_FEDERAL_OPTIONS = [
  { value: "00", label: "00 – Nenhum" },
  { value: "01", label: "01 – Alíquota Básica" },
  { value: "02", label: "02 – Alíquota Diferenciada" },
  { value: "03", label: "03 – Alíquota por Unidade" },
  { value: "04", label: "04 – Monofásica" },
  { value: "08", label: "08 – Sem Incidência" },
  { value: "09", label: "09 – Suspensão" },
];

const UF_LIST = [
  "AC", "AL", "AP", "AM", "BA", "CE", "DF", "ES", "GO", "MA",
  "MT", "MS", "MG", "PA", "PB", "PR", "PE", "PI", "RJ", "RN",
  "RS", "RO", "RR", "SC", "SP", "SE", "TO"
];

interface TomadorBulkEditDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  selectedIds: string[];
  onSuccess: () => void;
}

interface BulkField {
  enabled: boolean;
  value: any;
}

interface BulkFields {
  // Dados do Serviço
  descricao_servico_padrao: BulkField;
  valor_servico_padrao: BulkField;
  cnae_servico: BulkField;
  sub_cnae_servico: BulkField;
  nbs: BulkField;
  quantidade_servicos: BulkField;
  tipo_tributacao: BulkField;
  tipo_recolhimento: BulkField;
  // Dados do Prestador
  prestador_simples_nacional: BulkField;
  prestador_regime_tributario: BulkField;
  // Localização
  tomador_localizado: BulkField;
  local_prestacao_pais: BulkField;
  local_prestacao_municipio: BulkField;
  local_prestacao_uf: BulkField;
  // Redução de Base
  possui_reducao_base: BulkField;
  reducao_tipo: BulkField;
  reducao_valor: BulkField;
  // Tributação Federal
  tributacao_federal_codigo: BulkField;
  retencao_pis_cofins_csll: BulkField;
  aliquota_pis: BulkField;
  aliquota_cofins: BulkField;
  aliquota_csll: BulkField;
  // ISSQN
  issqn_suspenso: BulkField;
  issqn_retido_tomador: BulkField;
  issqn_beneficio_municipal: BulkField;
  aliquota_iss: BulkField;
  // Status
  ativo: BulkField;
}

const initialBulkFields: BulkFields = {
  // Dados do Serviço
  descricao_servico_padrao: { enabled: false, value: "" },
  valor_servico_padrao: { enabled: false, value: "" },
  cnae_servico: { enabled: false, value: "" },
  sub_cnae_servico: { enabled: false, value: "" },
  nbs: { enabled: false, value: "" },
  quantidade_servicos: { enabled: false, value: "" },
  tipo_tributacao: { enabled: false, value: "" },
  tipo_recolhimento: { enabled: false, value: "" },
  // Dados do Prestador
  prestador_simples_nacional: { enabled: false, value: false },
  prestador_regime_tributario: { enabled: false, value: "" },
  // Localização
  tomador_localizado: { enabled: false, value: "brasil" },
  local_prestacao_pais: { enabled: false, value: "Brasil" },
  local_prestacao_municipio: { enabled: false, value: "" },
  local_prestacao_uf: { enabled: false, value: "" },
  // Redução de Base
  possui_reducao_base: { enabled: false, value: false },
  reducao_tipo: { enabled: false, value: "" },
  reducao_valor: { enabled: false, value: "" },
  // Tributação Federal
  tributacao_federal_codigo: { enabled: false, value: "" },
  retencao_pis_cofins_csll: { enabled: false, value: "" },
  aliquota_pis: { enabled: false, value: "" },
  aliquota_cofins: { enabled: false, value: "" },
  aliquota_csll: { enabled: false, value: "" },
  // ISSQN
  issqn_suspenso: { enabled: false, value: false },
  issqn_retido_tomador: { enabled: false, value: false },
  issqn_beneficio_municipal: { enabled: false, value: false },
  aliquota_iss: { enabled: false, value: "" },
  // Status
  ativo: { enabled: false, value: true },
};

export function TomadorBulkEditDialog({
  open,
  onOpenChange,
  selectedIds,
  onSuccess,
}: TomadorBulkEditDialogProps) {
  const { isDark, theme } = useClientThemeClasses();
  const queryClient = useQueryClient();
  const [fields, setFields] = useState<BulkFields>(initialBulkFields);
  const [updateProgress, setUpdateProgress] = useState(0);
  const [isUpdating, setIsUpdating] = useState(false);

  const updateField = useCallback(<K extends keyof BulkFields>(
    key: K,
    update: Partial<BulkField>
  ) => {
    setFields((prev) => ({
      ...prev,
      [key]: { ...prev[key], ...update },
    }));
  }, []);

  // Build update data object - memoized for performance
  const buildUpdateData = useCallback(() => {
    const updateData: Record<string, any> = {};
    
    // Dados do Serviço
    if (fields.descricao_servico_padrao.enabled) {
      updateData.descricao_servico_padrao = fields.descricao_servico_padrao.value || null;
    }
    if (fields.valor_servico_padrao.enabled) {
      const value = parseFloat(String(fields.valor_servico_padrao.value).replace(",", "."));
      updateData.valor_servico_padrao = isNaN(value) ? null : value;
    }
    if (fields.cnae_servico.enabled) {
      updateData.cnae_servico = fields.cnae_servico.value || null;
    }
    if (fields.sub_cnae_servico.enabled) {
      updateData.sub_cnae_servico = fields.sub_cnae_servico.value || null;
    }
    if (fields.nbs.enabled) {
      updateData.nbs = fields.nbs.value || null;
    }
    if (fields.quantidade_servicos.enabled) {
      const value = parseInt(fields.quantidade_servicos.value);
      updateData.quantidade_servicos = isNaN(value) ? null : value;
    }
    if (fields.tipo_tributacao.enabled && fields.tipo_tributacao.value) {
      updateData.tipo_tributacao = fields.tipo_tributacao.value;
    }
    if (fields.tipo_recolhimento.enabled && fields.tipo_recolhimento.value) {
      updateData.tipo_recolhimento = fields.tipo_recolhimento.value;
    }
    
    // Dados do Prestador
    if (fields.prestador_simples_nacional.enabled) {
      updateData.prestador_simples_nacional = fields.prestador_simples_nacional.value;
    }
    if (fields.prestador_regime_tributario.enabled && fields.prestador_regime_tributario.value) {
      updateData.prestador_regime_tributario = fields.prestador_regime_tributario.value;
    }
    
    // Localização
    if (fields.tomador_localizado.enabled) {
      updateData.tomador_localizado = fields.tomador_localizado.value;
    }
    if (fields.local_prestacao_pais.enabled) {
      updateData.local_prestacao_pais = fields.local_prestacao_pais.value || null;
    }
    if (fields.local_prestacao_municipio.enabled) {
      updateData.local_prestacao_municipio = fields.local_prestacao_municipio.value || null;
    }
    if (fields.local_prestacao_uf.enabled) {
      updateData.local_prestacao_uf = fields.local_prestacao_uf.value || null;
    }
    
    // Redução de Base
    if (fields.possui_reducao_base.enabled) {
      updateData.possui_reducao_base = fields.possui_reducao_base.value;
    }
    if (fields.reducao_tipo.enabled) {
      updateData.reducao_tipo = fields.reducao_tipo.value || null;
    }
    if (fields.reducao_valor.enabled) {
      const value = parseFloat(String(fields.reducao_valor.value).replace(",", "."));
      updateData.reducao_valor = isNaN(value) ? null : value;
    }
    
    // Tributação Federal
    if (fields.tributacao_federal_codigo.enabled) {
      updateData.tributacao_federal_codigo = fields.tributacao_federal_codigo.value || null;
    }
    if (fields.retencao_pis_cofins_csll.enabled) {
      updateData.retencao_pis_cofins_csll = fields.retencao_pis_cofins_csll.value || null;
    }
    if (fields.aliquota_pis.enabled) {
      const value = parseFloat(String(fields.aliquota_pis.value).replace(",", "."));
      updateData.aliquota_pis = isNaN(value) ? null : value;
    }
    if (fields.aliquota_cofins.enabled) {
      const value = parseFloat(String(fields.aliquota_cofins.value).replace(",", "."));
      updateData.aliquota_cofins = isNaN(value) ? null : value;
    }
    if (fields.aliquota_csll.enabled) {
      const value = parseFloat(String(fields.aliquota_csll.value).replace(",", "."));
      updateData.aliquota_csll = isNaN(value) ? null : value;
    }
    
    // ISSQN
    if (fields.issqn_suspenso.enabled) {
      updateData.issqn_suspenso = fields.issqn_suspenso.value;
    }
    if (fields.issqn_retido_tomador.enabled) {
      updateData.issqn_retido_tomador = fields.issqn_retido_tomador.value;
    }
    if (fields.issqn_beneficio_municipal.enabled) {
      updateData.issqn_beneficio_municipal = fields.issqn_beneficio_municipal.value;
    }
    if (fields.aliquota_iss.enabled) {
      const value = parseFloat(String(fields.aliquota_iss.value).replace(",", "."));
      updateData.aliquota_iss = isNaN(value) ? null : value;
    }
    
    // Status
    if (fields.ativo.enabled) {
      updateData.ativo = fields.ativo.value;
    }

    return updateData;
  }, [fields]);

  const bulkUpdateMutation = useMutation({
    mutationFn: async () => {
      const updateData = buildUpdateData();

      if (Object.keys(updateData).length === 0) {
        throw new Error("Selecione pelo menos um campo para alterar");
      }

      setIsUpdating(true);
      setUpdateProgress(10);

      // Simulate progress for better UX
      const progressInterval = setInterval(() => {
        setUpdateProgress((prev) => Math.min(prev + 15, 85));
      }, 100);

      try {
        const { error } = await supabase
          .from("tomadores")
          .update(updateData as any)
          .in("id", selectedIds);

        clearInterval(progressInterval);
        setUpdateProgress(100);

        if (error) throw error;
        
        return Object.keys(updateData).length;
      } catch (err) {
        clearInterval(progressInterval);
        throw err;
      }
    },
    onSuccess: () => {
      // Small delay to show 100% completion
      setTimeout(() => {
        toast.success(`${selectedIds.length} tomador(es) atualizado(s) com sucesso!`);
        queryClient.invalidateQueries({ queryKey: ["tomadores"] });
        queryClient.invalidateQueries({ queryKey: ["pdv-customers-unified"] });
        queryClient.invalidateQueries({ queryKey: ["customers"] });
        setFields(initialBulkFields);
        setUpdateProgress(0);
        setIsUpdating(false);
        onSuccess();
        onOpenChange(false);
      }, 300);
    },
    onError: (error: Error) => {
      setUpdateProgress(0);
      setIsUpdating(false);
      toast.error(error.message || "Erro ao atualizar tomadores");
    },
  });

  const handleClose = useCallback(() => {
    if (isUpdating) return; // Prevent closing while updating
    setFields(initialBulkFields);
    setUpdateProgress(0);
    onOpenChange(false);
  }, [isUpdating, onOpenChange]);

  const enabledCount = useMemo(() => 
    Object.values(fields).filter((f) => f.enabled).length,
    [fields]
  );

  // Memoized component for field with checkbox - prevents re-renders
  const BulkFieldWrapper = useMemo(() => {
    const Component = ({ 
      fieldKey, 
      label, 
      children 
    }: { 
      fieldKey: keyof BulkFields; 
      label: string; 
      children: React.ReactNode;
    }) => (
      <div className="flex items-start gap-3 transition-opacity duration-200">
        <Checkbox
          id={`bulk-${fieldKey}`}
          checked={fields[fieldKey].enabled}
          onCheckedChange={(checked) => updateField(fieldKey, { enabled: !!checked })}
          className={cn("mt-1 transition-colors", isDark && "border-white/20")}
        />
        <div className={cn(
          "flex-1 space-y-1.5 transition-opacity duration-200",
          !fields[fieldKey].enabled && "opacity-60"
        )}>
          <Label htmlFor={`bulk-${fieldKey}`} className={cn("text-sm font-medium cursor-pointer", theme.textPrimary)}>
            {label}
          </Label>
          {children}
        </div>
      </div>
    );
    return Component;
  }, [fields, isDark, theme.textPrimary, updateField]);

  return (
    <Dialog open={open} onOpenChange={handleClose}>
      <DialogContent
        className={cn(
          "max-w-3xl max-h-[90vh] p-0 gap-0",
          isDark && "bg-[#161b22] border-white/10"
        )}
      >
        <DialogHeader className="p-6 pb-4">
          <DialogTitle className={theme.textPrimary}>
            Edição em Lote
          </DialogTitle>
          <DialogDescription className={theme.textSecondary}>
            Marque os campos que deseja alterar para os <strong className={theme.textPrimary}>{selectedIds.length}</strong> tomador(es) selecionado(s).
          </DialogDescription>
        </DialogHeader>

        <ScrollArea className="max-h-[60vh] px-6">
          <Accordion type="multiple" defaultValue={["servico", "tributacao", "issqn"]} className="space-y-2">
            {/* Dados do Serviço */}
            <AccordionItem value="servico" className={cn("border rounded-lg px-4", isDark ? "border-white/10" : "border-border")}>
              <AccordionTrigger className={cn("hover:no-underline", theme.textPrimary)}>
                <div className="flex items-center gap-2">
                  <FileText className={cn("h-4 w-4", isDark ? "text-[#9b8a54]" : "text-primary")} />
                  <span>Dados do Serviço</span>
                </div>
              </AccordionTrigger>
              <AccordionContent className="space-y-4 pt-2 pb-4">
                <BulkFieldWrapper fieldKey="descricao_servico_padrao" label="Descrição do Serviço">
                  <Input
                    value={fields.descricao_servico_padrao.value}
                    onChange={(e) => updateField("descricao_servico_padrao", { value: e.target.value })}
                    disabled={!fields.descricao_servico_padrao.enabled}
                    placeholder="Descrição padrão do serviço"
                    className={cn(isDark && "bg-[#0d1117] border-white/10 text-white")}
                  />
                </BulkFieldWrapper>

                <div className="grid grid-cols-2 gap-4">
                  <BulkFieldWrapper fieldKey="valor_servico_padrao" label="Valor do Serviço (R$)">
                    <Input
                      type="text"
                      value={fields.valor_servico_padrao.value}
                      onChange={(e) => updateField("valor_servico_padrao", { value: e.target.value })}
                      disabled={!fields.valor_servico_padrao.enabled}
                      placeholder="0,00"
                      className={cn(isDark && "bg-[#0d1117] border-white/10 text-white")}
                    />
                  </BulkFieldWrapper>

                  <BulkFieldWrapper fieldKey="quantidade_servicos" label="Quantidade de Serviços">
                    <Input
                      type="number"
                      min="0"
                      value={fields.quantidade_servicos.value}
                      onChange={(e) => updateField("quantidade_servicos", { value: e.target.value })}
                      disabled={!fields.quantidade_servicos.enabled}
                      placeholder="1"
                      className={cn(isDark && "bg-[#0d1117] border-white/10 text-white")}
                    />
                  </BulkFieldWrapper>
                </div>

                <div className="grid grid-cols-3 gap-4">
                  <BulkFieldWrapper fieldKey="cnae_servico" label="CNAE">
                    <Input
                      value={fields.cnae_servico.value}
                      onChange={(e) => updateField("cnae_servico", { value: e.target.value })}
                      disabled={!fields.cnae_servico.enabled}
                      placeholder="6201-5/00"
                      className={cn(isDark && "bg-[#0d1117] border-white/10 text-white")}
                    />
                  </BulkFieldWrapper>

                  <BulkFieldWrapper fieldKey="sub_cnae_servico" label="SubCNAE">
                    <Input
                      value={fields.sub_cnae_servico.value}
                      onChange={(e) => updateField("sub_cnae_servico", { value: e.target.value })}
                      disabled={!fields.sub_cnae_servico.enabled}
                      placeholder="6201-5/01"
                      className={cn(isDark && "bg-[#0d1117] border-white/10 text-white")}
                    />
                  </BulkFieldWrapper>

                  <BulkFieldWrapper fieldKey="nbs" label="Código NBS">
                    <Input
                      value={fields.nbs.value}
                      onChange={(e) => updateField("nbs", { value: e.target.value })}
                      disabled={!fields.nbs.enabled}
                      placeholder="1.0101.00.00"
                      className={cn(isDark && "bg-[#0d1117] border-white/10 text-white")}
                    />
                  </BulkFieldWrapper>
                </div>
              </AccordionContent>
            </AccordionItem>

            {/* Tributação */}
            <AccordionItem value="tributacao" className={cn("border rounded-lg px-4", isDark ? "border-white/10" : "border-border")}>
              <AccordionTrigger className={cn("hover:no-underline", theme.textPrimary)}>
                <div className="flex items-center gap-2">
                  <Calculator className={cn("h-4 w-4", isDark ? "text-[#9b8a54]" : "text-primary")} />
                  <span>Tributação</span>
                </div>
              </AccordionTrigger>
              <AccordionContent className="space-y-4 pt-2 pb-4">
                <div className="grid grid-cols-2 gap-4">
                  <BulkFieldWrapper fieldKey="tipo_tributacao" label="Tipo de Tributação">
                    <Select
                      value={fields.tipo_tributacao.value}
                      onValueChange={(v) => updateField("tipo_tributacao", { value: v })}
                      disabled={!fields.tipo_tributacao.enabled}
                    >
                      <SelectTrigger className={cn(isDark && "bg-[#0d1117] border-white/10 text-white")}>
                        <SelectValue placeholder="Selecione" />
                      </SelectTrigger>
                      <SelectContent className={cn(isDark && "bg-[#161b22] border-white/10")}>
                        {TIPO_TRIBUTACAO_OPTIONS.map((opt) => (
                          <SelectItem key={opt.value} value={opt.value} className={cn(isDark && "text-white hover:bg-white/5 focus:bg-white/5")}>
                            {opt.label}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </BulkFieldWrapper>

                  <BulkFieldWrapper fieldKey="tipo_recolhimento" label="Tipo de Recolhimento">
                    <Select
                      value={fields.tipo_recolhimento.value}
                      onValueChange={(v) => updateField("tipo_recolhimento", { value: v })}
                      disabled={!fields.tipo_recolhimento.enabled}
                    >
                      <SelectTrigger className={cn(isDark && "bg-[#0d1117] border-white/10 text-white")}>
                        <SelectValue placeholder="Selecione" />
                      </SelectTrigger>
                      <SelectContent className={cn(isDark && "bg-[#161b22] border-white/10")}>
                        {TIPO_RECOLHIMENTO_OPTIONS.map((opt) => (
                          <SelectItem key={opt.value} value={opt.value} className={cn(isDark && "text-white hover:bg-white/5 focus:bg-white/5")}>
                            {opt.label}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </BulkFieldWrapper>
                </div>

                <Separator className={cn(isDark && "bg-white/10")} />

                <div className="grid grid-cols-2 gap-4">
                  <BulkFieldWrapper fieldKey="prestador_simples_nacional" label="Prestador Simples Nacional">
                    <Select
                      value={fields.prestador_simples_nacional.value ? "sim" : "nao"}
                      onValueChange={(v) => updateField("prestador_simples_nacional", { value: v === "sim" })}
                      disabled={!fields.prestador_simples_nacional.enabled}
                    >
                      <SelectTrigger className={cn(isDark && "bg-[#0d1117] border-white/10 text-white")}>
                        <SelectValue placeholder="Selecione" />
                      </SelectTrigger>
                      <SelectContent className={cn(isDark && "bg-[#161b22] border-white/10")}>
                        <SelectItem value="sim" className={cn(isDark && "text-white hover:bg-white/5 focus:bg-white/5")}>Sim</SelectItem>
                        <SelectItem value="nao" className={cn(isDark && "text-white hover:bg-white/5 focus:bg-white/5")}>Não</SelectItem>
                      </SelectContent>
                    </Select>
                  </BulkFieldWrapper>

                  <BulkFieldWrapper fieldKey="prestador_regime_tributario" label="Regime Tributário">
                    <Select
                      value={fields.prestador_regime_tributario.value}
                      onValueChange={(v) => updateField("prestador_regime_tributario", { value: v })}
                      disabled={!fields.prestador_regime_tributario.enabled}
                    >
                      <SelectTrigger className={cn(isDark && "bg-[#0d1117] border-white/10 text-white")}>
                        <SelectValue placeholder="Selecione" />
                      </SelectTrigger>
                      <SelectContent className={cn(isDark && "bg-[#161b22] border-white/10")}>
                        {REGIMES_TRIBUTARIOS.map((opt) => (
                          <SelectItem key={opt.value} value={opt.value} className={cn(isDark && "text-white hover:bg-white/5 focus:bg-white/5")}>
                            {opt.label}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </BulkFieldWrapper>
                </div>

                <Separator className={cn(isDark && "bg-white/10")} />

                <BulkFieldWrapper fieldKey="tributacao_federal_codigo" label="Código Tributação Federal (PIS/COFINS/CSLL)">
                  <Select
                    value={fields.tributacao_federal_codigo.value}
                    onValueChange={(v) => updateField("tributacao_federal_codigo", { value: v })}
                    disabled={!fields.tributacao_federal_codigo.enabled}
                  >
                    <SelectTrigger className={cn(isDark && "bg-[#0d1117] border-white/10 text-white")}>
                      <SelectValue placeholder="Selecione" />
                    </SelectTrigger>
                    <SelectContent className={cn(isDark && "bg-[#161b22] border-white/10")}>
                      {TRIBUTACAO_FEDERAL_OPTIONS.map((opt) => (
                        <SelectItem key={opt.value} value={opt.value} className={cn(isDark && "text-white hover:bg-white/5 focus:bg-white/5")}>
                          {opt.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </BulkFieldWrapper>

                <BulkFieldWrapper fieldKey="retencao_pis_cofins_csll" label="Retenção PIS/COFINS/CSLL">
                  <Select
                    value={fields.retencao_pis_cofins_csll.value}
                    onValueChange={(v) => updateField("retencao_pis_cofins_csll", { value: v })}
                    disabled={!fields.retencao_pis_cofins_csll.enabled}
                  >
                    <SelectTrigger className={cn(isDark && "bg-[#0d1117] border-white/10 text-white")}>
                      <SelectValue placeholder="Selecione" />
                    </SelectTrigger>
                    <SelectContent className={cn(isDark && "bg-[#161b22] border-white/10")}>
                      <SelectItem value="retido" className={cn(isDark && "text-white hover:bg-white/5 focus:bg-white/5")}>Retido</SelectItem>
                      <SelectItem value="nao_retido" className={cn(isDark && "text-white hover:bg-white/5 focus:bg-white/5")}>Não Retido</SelectItem>
                    </SelectContent>
                  </Select>
                </BulkFieldWrapper>

                <div className="grid grid-cols-3 gap-4">
                  <BulkFieldWrapper fieldKey="aliquota_pis" label="Alíquota PIS (%)">
                    <Input
                      type="text"
                      value={fields.aliquota_pis.value}
                      onChange={(e) => updateField("aliquota_pis", { value: e.target.value })}
                      disabled={!fields.aliquota_pis.enabled}
                      placeholder="0,65"
                      className={cn(isDark && "bg-[#0d1117] border-white/10 text-white")}
                    />
                  </BulkFieldWrapper>

                  <BulkFieldWrapper fieldKey="aliquota_cofins" label="Alíquota COFINS (%)">
                    <Input
                      type="text"
                      value={fields.aliquota_cofins.value}
                      onChange={(e) => updateField("aliquota_cofins", { value: e.target.value })}
                      disabled={!fields.aliquota_cofins.enabled}
                      placeholder="3,00"
                      className={cn(isDark && "bg-[#0d1117] border-white/10 text-white")}
                    />
                  </BulkFieldWrapper>

                  <BulkFieldWrapper fieldKey="aliquota_csll" label="Alíquota CSLL (%)">
                    <Input
                      type="text"
                      value={fields.aliquota_csll.value}
                      onChange={(e) => updateField("aliquota_csll", { value: e.target.value })}
                      disabled={!fields.aliquota_csll.enabled}
                      placeholder="1,00"
                      className={cn(isDark && "bg-[#0d1117] border-white/10 text-white")}
                    />
                  </BulkFieldWrapper>
                </div>
              </AccordionContent>
            </AccordionItem>

            {/* ISSQN */}
            <AccordionItem value="issqn" className={cn("border rounded-lg px-4", isDark ? "border-white/10" : "border-border")}>
              <AccordionTrigger className={cn("hover:no-underline", theme.textPrimary)}>
                <div className="flex items-center gap-2">
                  <Receipt className={cn("h-4 w-4", isDark ? "text-[#9b8a54]" : "text-primary")} />
                  <span>ISSQN (ISS)</span>
                </div>
              </AccordionTrigger>
              <AccordionContent className="space-y-4 pt-2 pb-4">
                <BulkFieldWrapper fieldKey="aliquota_iss" label="Alíquota ISS (%)">
                  <Input
                    type="text"
                    value={fields.aliquota_iss.value}
                    onChange={(e) => updateField("aliquota_iss", { value: e.target.value })}
                    disabled={!fields.aliquota_iss.enabled}
                    placeholder="2,00"
                    className={cn("max-w-[200px]", isDark && "bg-[#0d1117] border-white/10 text-white")}
                  />
                </BulkFieldWrapper>

                <div className="grid grid-cols-3 gap-4">
                  <BulkFieldWrapper fieldKey="issqn_suspenso" label="ISSQN Suspenso">
                    <Select
                      value={fields.issqn_suspenso.value ? "sim" : "nao"}
                      onValueChange={(v) => updateField("issqn_suspenso", { value: v === "sim" })}
                      disabled={!fields.issqn_suspenso.enabled}
                    >
                      <SelectTrigger className={cn(isDark && "bg-[#0d1117] border-white/10 text-white")}>
                        <SelectValue placeholder="Selecione" />
                      </SelectTrigger>
                      <SelectContent className={cn(isDark && "bg-[#161b22] border-white/10")}>
                        <SelectItem value="sim" className={cn(isDark && "text-white hover:bg-white/5 focus:bg-white/5")}>Sim</SelectItem>
                        <SelectItem value="nao" className={cn(isDark && "text-white hover:bg-white/5 focus:bg-white/5")}>Não</SelectItem>
                      </SelectContent>
                    </Select>
                  </BulkFieldWrapper>

                  <BulkFieldWrapper fieldKey="issqn_retido_tomador" label="ISS Retido Tomador">
                    <Select
                      value={fields.issqn_retido_tomador.value ? "sim" : "nao"}
                      onValueChange={(v) => updateField("issqn_retido_tomador", { value: v === "sim" })}
                      disabled={!fields.issqn_retido_tomador.enabled}
                    >
                      <SelectTrigger className={cn(isDark && "bg-[#0d1117] border-white/10 text-white")}>
                        <SelectValue placeholder="Selecione" />
                      </SelectTrigger>
                      <SelectContent className={cn(isDark && "bg-[#161b22] border-white/10")}>
                        <SelectItem value="sim" className={cn(isDark && "text-white hover:bg-white/5 focus:bg-white/5")}>Sim</SelectItem>
                        <SelectItem value="nao" className={cn(isDark && "text-white hover:bg-white/5 focus:bg-white/5")}>Não</SelectItem>
                      </SelectContent>
                    </Select>
                  </BulkFieldWrapper>

                  <BulkFieldWrapper fieldKey="issqn_beneficio_municipal" label="Benefício Municipal">
                    <Select
                      value={fields.issqn_beneficio_municipal.value ? "sim" : "nao"}
                      onValueChange={(v) => updateField("issqn_beneficio_municipal", { value: v === "sim" })}
                      disabled={!fields.issqn_beneficio_municipal.enabled}
                    >
                      <SelectTrigger className={cn(isDark && "bg-[#0d1117] border-white/10 text-white")}>
                        <SelectValue placeholder="Selecione" />
                      </SelectTrigger>
                      <SelectContent className={cn(isDark && "bg-[#161b22] border-white/10")}>
                        <SelectItem value="sim" className={cn(isDark && "text-white hover:bg-white/5 focus:bg-white/5")}>Sim</SelectItem>
                        <SelectItem value="nao" className={cn(isDark && "text-white hover:bg-white/5 focus:bg-white/5")}>Não</SelectItem>
                      </SelectContent>
                    </Select>
                  </BulkFieldWrapper>
                </div>
              </AccordionContent>
            </AccordionItem>

            {/* Localização */}
            <AccordionItem value="localizacao" className={cn("border rounded-lg px-4", isDark ? "border-white/10" : "border-border")}>
              <AccordionTrigger className={cn("hover:no-underline", theme.textPrimary)}>
                <div className="flex items-center gap-2">
                  <MapPin className={cn("h-4 w-4", isDark ? "text-[#9b8a54]" : "text-primary")} />
                  <span>Localização da Prestação</span>
                </div>
              </AccordionTrigger>
              <AccordionContent className="space-y-4 pt-2 pb-4">
                <div className="grid grid-cols-2 gap-4">
                  <BulkFieldWrapper fieldKey="tomador_localizado" label="Tomador Localizado">
                    <Select
                      value={fields.tomador_localizado.value}
                      onValueChange={(v) => updateField("tomador_localizado", { value: v })}
                      disabled={!fields.tomador_localizado.enabled}
                    >
                      <SelectTrigger className={cn(isDark && "bg-[#0d1117] border-white/10 text-white")}>
                        <SelectValue placeholder="Selecione" />
                      </SelectTrigger>
                      <SelectContent className={cn(isDark && "bg-[#161b22] border-white/10")}>
                        <SelectItem value="brasil" className={cn(isDark && "text-white hover:bg-white/5 focus:bg-white/5")}>Brasil</SelectItem>
                        <SelectItem value="exterior" className={cn(isDark && "text-white hover:bg-white/5 focus:bg-white/5")}>Exterior</SelectItem>
                      </SelectContent>
                    </Select>
                  </BulkFieldWrapper>

                  <BulkFieldWrapper fieldKey="local_prestacao_pais" label="País de Prestação">
                    <Input
                      value={fields.local_prestacao_pais.value}
                      onChange={(e) => updateField("local_prestacao_pais", { value: e.target.value })}
                      disabled={!fields.local_prestacao_pais.enabled}
                      placeholder="Brasil"
                      className={cn(isDark && "bg-[#0d1117] border-white/10 text-white")}
                    />
                  </BulkFieldWrapper>
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <BulkFieldWrapper fieldKey="local_prestacao_municipio" label="Município de Prestação">
                    <Input
                      value={fields.local_prestacao_municipio.value}
                      onChange={(e) => updateField("local_prestacao_municipio", { value: e.target.value })}
                      disabled={!fields.local_prestacao_municipio.enabled}
                      placeholder="São Paulo"
                      className={cn(isDark && "bg-[#0d1117] border-white/10 text-white")}
                    />
                  </BulkFieldWrapper>

                  <BulkFieldWrapper fieldKey="local_prestacao_uf" label="UF de Prestação">
                    <Select
                      value={fields.local_prestacao_uf.value}
                      onValueChange={(v) => updateField("local_prestacao_uf", { value: v })}
                      disabled={!fields.local_prestacao_uf.enabled}
                    >
                      <SelectTrigger className={cn(isDark && "bg-[#0d1117] border-white/10 text-white")}>
                        <SelectValue placeholder="Selecione" />
                      </SelectTrigger>
                      <SelectContent className={cn(isDark && "bg-[#161b22] border-white/10")}>
                        {UF_LIST.map((uf) => (
                          <SelectItem key={uf} value={uf} className={cn(isDark && "text-white hover:bg-white/5 focus:bg-white/5")}>
                            {uf}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </BulkFieldWrapper>
                </div>
              </AccordionContent>
            </AccordionItem>

            {/* Redução de Base */}
            <AccordionItem value="reducao" className={cn("border rounded-lg px-4", isDark ? "border-white/10" : "border-border")}>
              <AccordionTrigger className={cn("hover:no-underline", theme.textPrimary)}>
                <div className="flex items-center gap-2">
                  <Calculator className={cn("h-4 w-4", isDark ? "text-[#9b8a54]" : "text-primary")} />
                  <span>Redução de Base de Cálculo</span>
                </div>
              </AccordionTrigger>
              <AccordionContent className="space-y-4 pt-2 pb-4">
                <BulkFieldWrapper fieldKey="possui_reducao_base" label="Possui Redução de Base">
                  <Select
                    value={fields.possui_reducao_base.value ? "sim" : "nao"}
                    onValueChange={(v) => updateField("possui_reducao_base", { value: v === "sim" })}
                    disabled={!fields.possui_reducao_base.enabled}
                  >
                    <SelectTrigger className={cn("max-w-[200px]", isDark && "bg-[#0d1117] border-white/10 text-white")}>
                      <SelectValue placeholder="Selecione" />
                    </SelectTrigger>
                    <SelectContent className={cn(isDark && "bg-[#161b22] border-white/10")}>
                      <SelectItem value="sim" className={cn(isDark && "text-white hover:bg-white/5 focus:bg-white/5")}>Sim</SelectItem>
                      <SelectItem value="nao" className={cn(isDark && "text-white hover:bg-white/5 focus:bg-white/5")}>Não</SelectItem>
                    </SelectContent>
                  </Select>
                </BulkFieldWrapper>

                <div className="grid grid-cols-2 gap-4">
                  <BulkFieldWrapper fieldKey="reducao_tipo" label="Tipo de Redução">
                    <Select
                      value={fields.reducao_tipo.value}
                      onValueChange={(v) => updateField("reducao_tipo", { value: v })}
                      disabled={!fields.reducao_tipo.enabled}
                    >
                      <SelectTrigger className={cn(isDark && "bg-[#0d1117] border-white/10 text-white")}>
                        <SelectValue placeholder="Selecione" />
                      </SelectTrigger>
                      <SelectContent className={cn(isDark && "bg-[#161b22] border-white/10")}>
                        <SelectItem value="percentual" className={cn(isDark && "text-white hover:bg-white/5 focus:bg-white/5")}>Percentual (%)</SelectItem>
                        <SelectItem value="valor" className={cn(isDark && "text-white hover:bg-white/5 focus:bg-white/5")}>Valor Monetário (R$)</SelectItem>
                      </SelectContent>
                    </Select>
                  </BulkFieldWrapper>

                  <BulkFieldWrapper fieldKey="reducao_valor" label="Valor/Percentual da Redução">
                    <Input
                      type="text"
                      value={fields.reducao_valor.value}
                      onChange={(e) => updateField("reducao_valor", { value: e.target.value })}
                      disabled={!fields.reducao_valor.enabled}
                      placeholder="0,00"
                      className={cn(isDark && "bg-[#0d1117] border-white/10 text-white")}
                    />
                  </BulkFieldWrapper>
                </div>
              </AccordionContent>
            </AccordionItem>

            {/* Status */}
            <AccordionItem value="status" className={cn("border rounded-lg px-4", isDark ? "border-white/10" : "border-border")}>
              <AccordionTrigger className={cn("hover:no-underline", theme.textPrimary)}>
                <div className="flex items-center gap-2">
                  <Building2 className={cn("h-4 w-4", isDark ? "text-[#9b8a54]" : "text-primary")} />
                  <span>Status do Tomador</span>
                </div>
              </AccordionTrigger>
              <AccordionContent className="space-y-4 pt-2 pb-4">
                <BulkFieldWrapper fieldKey="ativo" label="Status">
                  <Select
                    value={fields.ativo.value ? "ativo" : "inativo"}
                    onValueChange={(v) => updateField("ativo", { value: v === "ativo" })}
                    disabled={!fields.ativo.enabled}
                  >
                    <SelectTrigger className={cn("max-w-[200px]", isDark && "bg-[#0d1117] border-white/10 text-white")}>
                      <SelectValue placeholder="Selecione" />
                    </SelectTrigger>
                    <SelectContent className={cn(isDark && "bg-[#161b22] border-white/10")}>
                      <SelectItem value="ativo" className={cn(isDark && "text-white hover:bg-white/5 focus:bg-white/5")}>Ativo</SelectItem>
                      <SelectItem value="inativo" className={cn(isDark && "text-white hover:bg-white/5 focus:bg-white/5")}>Inativo</SelectItem>
                    </SelectContent>
                  </Select>
                </BulkFieldWrapper>
              </AccordionContent>
            </AccordionItem>
          </Accordion>
        </ScrollArea>

        <DialogFooter className="p-6 pt-4 border-t border-border flex flex-col gap-3">
          {/* Progress bar during update */}
          {isUpdating && (
            <div className="w-full space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className={theme.textSecondary}>Atualizando tomadores...</span>
                <span className={cn("font-medium", isDark ? "text-[#9b8a54]" : "text-primary")}>
                  {Math.round(updateProgress)}%
                </span>
              </div>
              <Progress 
                value={updateProgress} 
                className={cn("h-2 transition-all duration-300", isDark && "[&>div]:bg-[#9b8a54]")} 
              />
            </div>
          )}
          
          <div className="flex items-center justify-between w-full">
            <p className={cn("text-sm", theme.textSecondary)}>
              {enabledCount} campo(s) selecionado(s)
            </p>
            <div className="flex gap-2">
              <Button
                variant="outline"
                onClick={handleClose}
                disabled={isUpdating}
                className={cn(isDark && "bg-transparent border-white/10 text-white hover:bg-white/5")}
              >
                <X className="h-4 w-4 mr-2" />
                Cancelar
              </Button>
              <Button
                onClick={() => bulkUpdateMutation.mutate()}
                disabled={bulkUpdateMutation.isPending || enabledCount === 0 || isUpdating}
                className={cn(
                  "min-w-[140px] transition-all duration-200",
                  isDark && "bg-[#9b8a54] hover:bg-[#b09a5c] text-white"
                )}
              >
                {bulkUpdateMutation.isPending || isUpdating ? (
                  <>
                    <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                    Aplicando...
                  </>
                ) : (
                  <>
                    <Save className="h-4 w-4 mr-2" />
                    Aplicar em {selectedIds.length}
                  </>
                )}
              </Button>
            </div>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
