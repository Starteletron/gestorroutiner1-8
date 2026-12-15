import React, { useState, useRef } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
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
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Label } from "@/components/ui/label";
import { Loader2, Upload, Link2, FileText, X, ClipboardCopy } from "lucide-react";
import { Tooltip, TooltipContent, TooltipTrigger, TooltipProvider } from "@/components/ui/tooltip";

const documentoSchema = z.object({
  nome: z.string().min(2, "Nome é obrigatório"),
  tipo: z.string().optional().nullable(),
  link_externo: z.string().url("URL inválida").optional().nullable().or(z.literal("")),
  validade: z.string().optional().nullable(),
  observacao: z.string().optional().nullable(),
  visibilidade: z.string().optional().nullable(),
  tipo_anexo: z.enum(["link", "upload"]).default("link"),
});

type DocumentoFormData = z.infer<typeof documentoSchema>;

interface DocumentoFormDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  companyId: string;
  onSuccess: () => void;
  documento?: any;
  diretorioRaiz?: string | null;
}

export function DocumentoFormDialog({
  open,
  onOpenChange,
  companyId,
  onSuccess,
  documento,
  diretorioRaiz,
}: DocumentoFormDialogProps) {
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [isUploading, setIsUploading] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const form = useForm<DocumentoFormData>({
    resolver: zodResolver(documentoSchema),
    defaultValues: {
      nome: documento?.nome || "",
      tipo: documento?.tipo || "",
      link_externo: documento?.link_externo || "",
      validade: documento?.validade || "",
      observacao: documento?.observacao || "",
      visibilidade: documento?.visibilidade || "ambos",
      tipo_anexo: documento?.tipo_anexo || "link",
    },
  });

  const tipoAnexo = form.watch("tipo_anexo");

  // Reset form when documento changes
  React.useEffect(() => {
    if (open) {
      form.reset({
        nome: documento?.nome || "",
        tipo: documento?.tipo || "",
        link_externo: documento?.link_externo || "",
        validade: documento?.validade || "",
        observacao: documento?.observacao || "",
        visibilidade: documento?.visibilidade || "ambos",
        tipo_anexo: documento?.tipo_anexo || "link",
      });
      setSelectedFile(null);
    }
  }, [documento, open, form]);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      // Check file size (max 20MB)
      if (file.size > 20 * 1024 * 1024) {
        toast.error("Arquivo muito grande. Máximo 20MB.");
        return;
      }
      setSelectedFile(file);
      // Auto-fill name if empty
      if (!form.getValues("nome")) {
        const nameWithoutExt = file.name.replace(/\.[^/.]+$/, "");
        form.setValue("nome", nameWithoutExt);
      }
    }
  };

  const uploadFile = async (file: File): Promise<string> => {
    const fileExt = file.name.split(".").pop();
    const fileName = `${Date.now()}-${Math.random().toString(36).substring(7)}.${fileExt}`;
    const filePath = `${companyId}/${fileName}`;

    const { error: uploadError } = await supabase.storage
      .from("company-documents")
      .upload(filePath, file);

    if (uploadError) {
      throw new Error(`Erro ao fazer upload: ${uploadError.message}`);
    }

    return filePath;
  };

  const onSubmit = async (data: DocumentoFormData) => {
    setIsSubmitting(true);
    try {
      let arquivoPath: string | null = documento?.arquivo_path || null;

      // If uploading a new file
      if (data.tipo_anexo === "upload" && selectedFile) {
        setIsUploading(true);
        arquivoPath = await uploadFile(selectedFile);
        setIsUploading(false);
      }

      if (documento?.id) {
        const { error } = await supabase
          .from("company_documents")
          .update({
            nome: data.nome,
            tipo: data.tipo || null,
            link_externo: data.tipo_anexo === "link" ? (data.link_externo || null) : null,
            validade: data.validade || null,
            observacao: data.observacao || null,
            visibilidade: data.visibilidade || "ambos",
            tipo_anexo: data.tipo_anexo,
            arquivo_path: data.tipo_anexo === "upload" ? arquivoPath : null,
          })
          .eq("id", documento.id);
        if (error) throw error;
        toast.success("Documento atualizado com sucesso!");
      } else {
        const insertData = {
          nome: data.nome,
          tipo: data.tipo || null,
          link_externo: data.tipo_anexo === "link" ? (data.link_externo || null) : null,
          validade: data.validade || null,
          observacao: data.observacao || null,
          visibilidade: data.visibilidade || "ambos",
          company_id: companyId,
          tipo_anexo: data.tipo_anexo,
          arquivo_path: data.tipo_anexo === "upload" ? arquivoPath : null,
        };
        const { error } = await supabase.from("company_documents").insert([insertData]);
        if (error) throw error;
        toast.success("Documento cadastrado com sucesso!");
      }
      form.reset();
      setSelectedFile(null);
      onSuccess();
    } catch (error: any) {
      toast.error(error.message || "Erro ao salvar documento");
    } finally {
      setIsSubmitting(false);
      setIsUploading(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>{documento ? "Editar Documento" : "Novo Documento"}</DialogTitle>
          <DialogDescription>
            {documento
              ? "Atualize os dados do documento"
              : "Adicione um documento à empresa via link ou upload"}
          </DialogDescription>
        </DialogHeader>

        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
            <FormField
              control={form.control}
              name="nome"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Nome do Documento *</FormLabel>
                  <FormControl>
                    <Input placeholder="Ex: Contrato Social" {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            <FormField
              control={form.control}
              name="tipo"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Tipo</FormLabel>
                  <Select onValueChange={field.onChange} value={field.value || ""}>
                    <FormControl>
                      <SelectTrigger>
                        <SelectValue placeholder="Selecione..." />
                      </SelectTrigger>
                    </FormControl>
                    <SelectContent>
                      <SelectItem value="contrato_social">Contrato Social</SelectItem>
                      <SelectItem value="procuracao">Procuração</SelectItem>
                      <SelectItem value="certificado_digital">Certificado Digital</SelectItem>
                      <SelectItem value="alvara">Alvará</SelectItem>
                      <SelectItem value="cnpj">Cartão CNPJ</SelectItem>
                      <SelectItem value="inscricao_estadual">Inscrição Estadual</SelectItem>
                      <SelectItem value="inscricao_municipal">Inscrição Municipal</SelectItem>
                      <SelectItem value="outros">Outros</SelectItem>
                    </SelectContent>
                  </Select>
                  <FormMessage />
                </FormItem>
              )}
            />

            {/* Tipo de Anexo */}
            <FormField
              control={form.control}
              name="tipo_anexo"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Tipo de Anexo</FormLabel>
                  <FormControl>
                    <RadioGroup
                      onValueChange={field.onChange}
                      value={field.value}
                      className="flex gap-4"
                    >
                      <div className="flex items-center space-x-2">
                        <RadioGroupItem value="link" id="tipo-link" />
                        <Label htmlFor="tipo-link" className="flex items-center gap-1 cursor-pointer">
                          <Link2 className="h-4 w-4" />
                          Link Externo
                        </Label>
                      </div>
                      <div className="flex items-center space-x-2">
                        <RadioGroupItem value="upload" id="tipo-upload" />
                        <Label htmlFor="tipo-upload" className="flex items-center gap-1 cursor-pointer">
                          <Upload className="h-4 w-4" />
                          Upload de Arquivo
                        </Label>
                      </div>
                    </RadioGroup>
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            {/* Link Externo - show when tipo_anexo is "link" */}
            {tipoAnexo === "link" && (
              <FormField
                control={form.control}
                name="link_externo"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Link (Google Drive, etc.)</FormLabel>
                    <div className="flex gap-2">
                      <FormControl>
                        <Input placeholder="https://drive.google.com/..." {...field} />
                      </FormControl>
                      {diretorioRaiz && (
                        <TooltipProvider>
                          <Tooltip>
                            <TooltipTrigger asChild>
                              <Button
                                type="button"
                                variant="outline"
                                size="icon"
                                className="shrink-0"
                                onClick={() => {
                                  navigator.clipboard.writeText(diretorioRaiz);
                                  toast.success("Pasta raiz copiada!", { description: diretorioRaiz });
                                }}
                              >
                                <ClipboardCopy className="h-4 w-4" />
                              </Button>
                            </TooltipTrigger>
                            <TooltipContent>
                              <p>Copiar pasta raiz: {diretorioRaiz}</p>
                            </TooltipContent>
                          </Tooltip>
                        </TooltipProvider>
                      )}
                    </div>
                    <FormMessage />
                  </FormItem>
                )}
              />
            )}

            {/* File Upload - show when tipo_anexo is "upload" */}
            {tipoAnexo === "upload" && (
              <div className="space-y-2">
                <Label>Arquivo</Label>
                <input
                  type="file"
                  ref={fileInputRef}
                  onChange={handleFileChange}
                  className="hidden"
                  accept=".pdf,.doc,.docx,.xls,.xlsx,.jpg,.jpeg,.png,.gif,.txt"
                />
                
                {selectedFile ? (
                  <div className="flex items-center gap-2 p-3 border rounded-md bg-muted/50">
                    <FileText className="h-5 w-5 text-primary" />
                    <span className="flex-1 truncate text-sm">{selectedFile.name}</span>
                    <span className="text-xs text-muted-foreground">
                      {(selectedFile.size / 1024 / 1024).toFixed(2)} MB
                    </span>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="h-6 w-6"
                      onClick={() => setSelectedFile(null)}
                    >
                      <X className="h-4 w-4" />
                    </Button>
                  </div>
                ) : documento?.arquivo_path ? (
                  <div className="flex items-center gap-2 p-3 border rounded-md bg-muted/50">
                    <FileText className="h-5 w-5 text-primary" />
                    <span className="flex-1 truncate text-sm">Arquivo existente</span>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => fileInputRef.current?.click()}
                    >
                      Substituir
                    </Button>
                  </div>
                ) : (
                  <Button
                    type="button"
                    variant="outline"
                    className="w-full h-20 border-dashed"
                    onClick={() => fileInputRef.current?.click()}
                  >
                    <div className="flex flex-col items-center gap-1">
                      <Upload className="h-6 w-6 text-muted-foreground" />
                      <span className="text-sm text-muted-foreground">
                        Clique para selecionar um arquivo
                      </span>
                      <span className="text-xs text-muted-foreground">
                        PDF, DOC, XLS, JPG, PNG (máx. 20MB)
                      </span>
                    </div>
                  </Button>
                )}
              </div>
            )}

            <FormField
              control={form.control}
              name="validade"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Validade</FormLabel>
                  <FormControl>
                    <Input type="date" {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            <FormField
              control={form.control}
              name="observacao"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Observação</FormLabel>
                  <FormControl>
                    <Textarea placeholder="Observações sobre o documento..." {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            <FormField
              control={form.control}
              name="visibilidade"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Visibilidade</FormLabel>
                  <Select onValueChange={field.onChange} value={field.value || "ambos"}>
                    <FormControl>
                      <SelectTrigger>
                        <SelectValue placeholder="Selecione..." />
                      </SelectTrigger>
                    </FormControl>
                    <SelectContent>
                      <SelectItem value="interno">Somente Interno</SelectItem>
                      <SelectItem value="cliente">Somente Cliente</SelectItem>
                      <SelectItem value="ambos">Ambos (Interno e Cliente)</SelectItem>
                    </SelectContent>
                  </Select>
                  <FormMessage />
                </FormItem>
              )}
            />

            <div className="flex justify-end gap-3 pt-4">
              <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
                Cancelar
              </Button>
              <Button type="submit" className="btn-gold" disabled={isSubmitting || isUploading}>
                {(isSubmitting || isUploading) && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
                {isUploading ? "Enviando arquivo..." : documento ? "Salvar Alterações" : "Cadastrar Documento"}
              </Button>
            </div>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  );
}
