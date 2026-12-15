import React from "react";
import { useForm } from "react-hook-form";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { ChevronRight } from "lucide-react";
import { ViabilityAnalysis } from "@/hooks/use-viabilidade";

interface IdentificacaoStepProps {
  data: ViabilityAnalysis;
  onNext: (data: any) => void;
}

const IdentificacaoStep = ({ data, onNext }: IdentificacaoStepProps) => {
  const { register, handleSubmit, setValue, formState: { errors } } = useForm<any>({
    defaultValues: {
      client_name: data.client_name || "",
      client_document: data.client_document || "",
      project_name: data.project_name || "",
      business_name: data.business_name || "",
      activity_type: data.activity_type || "",
      segment: data.segment || "",
      description: data.description || "",
      city: data.city || "",
      state: data.state || "",
      estimated_start_date: data.estimated_start_date || "",
      available_capital: data.available_capital || 0,
      resource_origin: data.resource_origin || "",
    }
  });

  const clientNameError = errors.client_name?.message?.toString();
  const projectNameError = errors.project_name?.message?.toString();

  const atividades = [
    "Comércio", "Indústria", "Prestação de Serviços", "Restaurante", "Bar", 
    "Cervejaria", "Mercado", "Loja", "Clínica", "Academia", "Construção", 
    "Transporte", "Tecnologia", "Logística", "Saúde", "Educação", "Outro"
  ];

  const estados = [
    "AC", "AL", "AP", "AM", "BA", "CE", "DF", "ES", "GO", "MA", "MT", "MS", "MG", "PA", "PB", "PR", "PE", "PI", "RJ", "RN", "RS", "RO", "RR", "SC", "SP", "SE", "TO"
  ];

  return (
    <form onSubmit={handleSubmit(onNext)} className="space-y-8">
      <div className="space-y-4">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div className="space-y-2">
            <Label htmlFor="client_name" className="text-xs font-medium uppercase tracking-wider text-muted-foreground">Cliente / Interessado *</Label>
            <Input 
              id="client_name" 
              {...register("client_name", { required: "Campo obrigatório" })} 
              placeholder="Nome completo ou Razão Social" 
              className={`h-10 border-border/40 bg-background ${clientNameError ? 'border-destructive' : ''}`} 
            />
            {clientNameError ? <span className="text-[10px] text-destructive">{clientNameError}</span> : null}
          </div>
          <div className="space-y-2">
            <Label htmlFor="client_document" className="text-xs font-medium uppercase tracking-wider text-muted-foreground">CPF ou CNPJ (opcional)</Label>
            <Input id="client_document" {...register("client_document")} placeholder="000.000.000-00" className="h-10 border-border/40 bg-background" />
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div className="space-y-2">
            <Label htmlFor="project_name" className="text-xs font-medium uppercase tracking-wider text-muted-foreground">Nome do Projeto *</Label>
            <Input 
              id="project_name" 
              {...register("project_name", { required: "Campo obrigatório" })} 
              placeholder="Ex: Expansão Filial Sul" 
              className={`h-10 border-border/40 bg-background ${projectNameError ? 'border-destructive' : ''}`} 
            />
            {projectNameError ? <span className="text-[10px] text-destructive">{projectNameError}</span> : null}
          </div>
          <div className="space-y-2">
            <Label htmlFor="business_name" className="text-xs font-medium uppercase tracking-wider text-muted-foreground">Nome Provisório do Negócio</Label>
            <Input id="business_name" {...register("business_name")} placeholder="Ex: Restaurante Aliar Centro" className="h-10 border-border/40 bg-background" />
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div className="space-y-2">
            <Label className="text-xs font-medium uppercase tracking-wider text-muted-foreground">Tipo de Atividade</Label>
            <Select defaultValue={data.activity_type} onValueChange={(v) => setValue("activity_type", v)}>
              <SelectTrigger className="h-10 border-border/40 bg-background">
                <SelectValue placeholder="Selecione a atividade" />
              </SelectTrigger>
              <SelectContent>
                {atividades.map((a) => (
                  <SelectItem key={a} value={a.toLowerCase()}>{a}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-2">
            <Label htmlFor="segment" className="text-xs font-medium uppercase tracking-wider text-muted-foreground">Segmento Específico</Label>
            <Input id="segment" {...register("segment")} placeholder="Ex: Software as a Service" className="h-10 border-border/40 bg-background" />
          </div>
        </div>

        <div className="space-y-2">
          <Label htmlFor="description" className="text-xs font-medium uppercase tracking-wider text-muted-foreground">Descrição do Negócio / Objetivo</Label>
          <Textarea 
            id="description" 
            {...register("description")} 
            placeholder="Descreva brevemente o que o negócio pretende realizar..." 
            className="min-h-[100px] border-border/40 bg-background resize-none" 
          />
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          <div className="space-y-2">
            <Label htmlFor="city" className="text-xs font-medium uppercase tracking-wider text-muted-foreground">Cidade</Label>
            <Input id="city" {...register("city")} className="h-10 border-border/40 bg-background" />
          </div>
          <div className="space-y-2">
            <Label htmlFor="state" className="text-xs font-medium uppercase tracking-wider text-muted-foreground">Estado</Label>
            <Select defaultValue={data.state} onValueChange={(v) => setValue("state", v)}>
              <SelectTrigger className="h-10 border-border/40 bg-background">
                <SelectValue placeholder="UF" />
              </SelectTrigger>
              <SelectContent>
                {estados.map((uf) => (
                  <SelectItem key={uf} value={uf}>{uf}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-2">
            <Label htmlFor="estimated_start_date" className="text-xs font-medium uppercase tracking-wider text-muted-foreground">Data Prevista de Início</Label>
            <Input id="estimated_start_date" type="date" {...register("estimated_start_date")} className="h-10 border-border/40 bg-background" />
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 pt-4 border-t border-border/40 mt-6">
          <div className="space-y-2">
            <Label htmlFor="available_capital" className="text-xs font-medium uppercase tracking-wider text-muted-foreground">Capital Disponível (R$)</Label>
            <Input id="available_capital" type="number" step="0.01" {...register("available_capital")} placeholder="0,00" className="h-10 border-border/40 bg-background" />
          </div>
          <div className="space-y-2">
            <Label htmlFor="resource_origin" className="text-xs font-medium uppercase tracking-wider text-muted-foreground">Origem dos Recursos</Label>
            <Input id="resource_origin" {...register("resource_origin")} placeholder="Ex: Recursos próprios, investidores" className="h-10 border-border/40 bg-background" />
          </div>
        </div>
      </div>

      <div className="flex justify-end pt-6">
        <Button type="submit" className="gap-2 px-8">
          Continuar para Investimentos
          <ChevronRight className="h-4 w-4" />
        </Button>
      </div>
    </form>
  );
};

export default IdentificacaoStep;