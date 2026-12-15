import { useState, useCallback } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { toast } from "sonner";
import * as XLSX from "xlsx";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { ScrollArea } from "@/components/ui/scroll-area";
import { 
  Upload, 
  Download, 
  FileSpreadsheet, 
  AlertCircle, 
  CheckCircle2,
  Loader2
} from "lucide-react";
import {
  ProcessImportRow,
  ProcessValidationError,
  validateProcessRow,
  generateProcessCSVTemplate,
  PROCESS_TYPE_MAP,
  PRIORITY_MAP,
  parseDateString,
} from "@/lib/process-import-template";
import { DEFAULT_STEPS, REQUIRED_DOCUMENTS, PROCESS_TYPES } from "@/lib/process-constants";

interface ProcessImportDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSuccess: () => void;
}

export function ProcessImportDialog({ open, onOpenChange, onSuccess }: ProcessImportDialogProps) {
  const { user } = useAuth();
  const [step, setStep] = useState<"upload" | "preview" | "importing" | "done">("upload");
  const [rows, setRows] = useState<ProcessImportRow[]>([]);
  const [errors, setErrors] = useState<ProcessValidationError[]>([]);
  const [isProcessing, setIsProcessing] = useState(false);
  const [importResults, setImportResults] = useState<{ success: number; failed: number }>({ success: 0, failed: 0 });
  const [companiesMap, setCompaniesMap] = useState<Map<string, string>>(new Map());
  const queryClient = useQueryClient();

  const handleDownloadTemplate = () => {
    const csv = generateProcessCSVTemplate();
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const link = document.createElement("a");
    link.href = URL.createObjectURL(blob);
    link.download = "modelo_importacao_processos.csv";
    link.click();
  };

  const handleFileUpload = useCallback(async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setIsProcessing(true);

    try {
      // Fetch existing companies
      const { data: existingCompanies } = await supabase
        .from("companies")
        .select("id, cnpj");
      
      const companyCNPJs = new Map<string, string>();
      existingCompanies?.forEach(c => {
        companyCNPJs.set(c.cnpj.replace(/[^\d]/g, ''), c.id);
      });
      setCompaniesMap(companyCNPJs);

      const reader = new FileReader();
      reader.onload = async (event) => {
        const data = event.target?.result;
        const workbook = XLSX.read(data, { type: "binary" });
        const sheetName = workbook.SheetNames[0];
        const sheet = workbook.Sheets[sheetName];
        const jsonData = XLSX.utils.sheet_to_json<ProcessImportRow>(sheet, { defval: "" });

        // Validate all rows
        const allErrors: ProcessValidationError[] = [];
        jsonData.forEach((row, index) => {
          const rowErrors = validateProcessRow(row, index, companyCNPJs);
          allErrors.push(...rowErrors);
        });

        setRows(jsonData);
        setErrors(allErrors);
        setStep("preview");
        setIsProcessing(false);
      };

      reader.readAsBinaryString(file);
    } catch (error) {
      toast.error("Erro ao processar arquivo");
      setIsProcessing(false);
    }
  }, []);

  const [forceImport, setForceImport] = useState(false);

  const handleImport = async () => {
    setStep("importing");
    let success = 0;
    let failed = 0;

    for (const row of rows) {
      try {
        const tipo = PROCESS_TYPE_MAP[row.tipo?.toLowerCase()?.trim() || ""] || "abertura";
        const prioridade = PRIORITY_MAP[row.prioridade?.toLowerCase()?.trim() || ""] || "media";
        const isAbertura = tipo === "abertura";
        
        let companyId: string | null = null;
        if (row.empresa_cnpj) {
          const cnpjClean = row.empresa_cnpj.replace(/[^\d]/g, '');
          companyId = companiesMap.get(cnpjClean) || null;
        }

        const possuiCertificado = row.possui_certificado_digital?.toLowerCase() === "sim" || 
                                   row.possui_certificado_digital?.toLowerCase() === "true" ||
                                   row.possui_certificado_digital === "1";

        // Create process
        const { data: newProcess, error: processError } = await supabase
          .from("company_processes")
          .insert({
            company_id: isAbertura ? null : companyId,
            tipo: tipo as any,
            titulo: row.titulo,
            descricao: row.descricao || null,
            prioridade,
            prazo_legal: parseDateString(row.prazo_legal || "") || null,
            prazo_interno: parseDateString(row.prazo_interno || "") || null,
            created_by: user?.id,
            etapa_atual: DEFAULT_STEPS[tipo]?.[0] || null,
            // Dados da empresa (abertura)
            nova_nome_fantasia: isAbertura ? row.nome_fantasia || null : null,
            nova_razao_social: isAbertura ? row.socio_nome_completo : null,
            cnaes_pretendidos: isAbertura ? row.cnaes_pretendidos || null : null,
            nova_endereco_cep: isAbertura ? row.endereco_cep || null : null,
            nova_endereco_rua: isAbertura ? row.endereco_rua || null : null,
            nova_endereco_numero: isAbertura ? row.endereco_numero || null : null,
            nova_endereco_bairro: isAbertura ? row.endereco_bairro || null : null,
            nova_endereco_cidade: isAbertura ? row.endereco_cidade || null : null,
            nova_endereco_uf: isAbertura ? row.endereco_uf || null : null,
            inscricao_imobiliaria: isAbertura ? row.inscricao_imobiliaria || null : null,
            // Dados do sócio
            socio_nome_completo: isAbertura ? row.socio_nome_completo : null,
            socio_cpf: isAbertura ? row.socio_cpf || null : null,
            socio_rg: isAbertura ? row.socio_rg || null : null,
            socio_email: isAbertura ? row.socio_email || null : null,
            socio_telefone: isAbertura ? row.socio_telefone || null : null,
            socio_titulo_eleitor: isAbertura ? row.socio_titulo_eleitor || null : null,
            // Certificado digital
            possui_certificado_digital: isAbertura ? possuiCertificado : null,
            certificado_tipo: isAbertura && possuiCertificado ? row.certificado_tipo || null : null,
            certificado_titular: isAbertura && possuiCertificado ? row.certificado_titular || null : null,
            certificado_validade: isAbertura && possuiCertificado ? parseDateString(row.certificado_validade || "") : null,
          })
          .select()
          .single();

        if (processError) throw processError;

        // Create default steps
        const steps = DEFAULT_STEPS[tipo] || [];
        if (steps.length > 0) {
          const stepsToInsert = steps.map((titulo, index) => ({
            process_id: newProcess.id,
            titulo,
            ordem: index + 1,
          }));

          await supabase.from("process_steps").insert(stepsToInsert);
        }

        // Create default document checklist
        const docs = REQUIRED_DOCUMENTS[tipo] || [];
        if (docs.length > 0) {
          const docsToInsert = docs.map((nome) => ({
            process_id: newProcess.id,
            nome,
            obrigatorio: true,
          }));

          await supabase.from("process_documents").insert(docsToInsert);
        }

        // Add history entry
        await supabase.from("process_history").insert({
          process_id: newProcess.id,
          tipo: "criacao",
          descricao: `Processo importado: ${row.titulo}`,
          created_by: user?.id,
        });

        success++;
      } catch (error) {
        failed++;
        console.error("Error importing row:", error);
      }
    }

    setImportResults({ success, failed });
    setStep("done");
    queryClient.invalidateQueries({ queryKey: ["company-processes"] });
  };

  const handleClose = () => {
    setStep("upload");
    setRows([]);
    setErrors([]);
    setForceImport(false);
    setImportResults({ success: 0, failed: 0 });
    onOpenChange(false);
    if (importResults.success > 0) {
      onSuccess();
    }
  };

  const validRowsCount = rows.filter((_, index) => !errors.some(e => e.row === index + 2)).length;

  const getRowErrors = (index: number) => {
    return errors.filter(e => e.row === index + 2);
  };

  const getTypeLabel = (tipo: string) => {
    const normalized = PROCESS_TYPE_MAP[tipo?.toLowerCase()?.trim() || ""];
    return PROCESS_TYPES.find(t => t.value === normalized)?.label || tipo;
  };

  return (
    <Dialog open={open} onOpenChange={handleClose}>
      <DialogContent className="max-w-4xl max-h-[90vh] flex flex-col">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <FileSpreadsheet className="h-5 w-5" />
            Importar Processos
          </DialogTitle>
          <DialogDescription>
            {step === "upload" && "Faça upload de uma planilha CSV ou XLSX com os dados dos processos."}
            {step === "preview" && "Verifique os dados antes de importar."}
            {step === "importing" && "Importando processos..."}
            {step === "done" && "Importação concluída!"}
          </DialogDescription>
        </DialogHeader>

        <div className="flex-1 min-h-0">
          {step === "upload" && (
            <div className="space-y-6 py-4">
              <div className="border-2 border-dashed rounded-lg p-8 text-center">
                <Upload className="h-12 w-12 mx-auto text-muted-foreground mb-4" />
                <p className="text-sm text-muted-foreground mb-4">
                  Arraste um arquivo ou clique para selecionar
                </p>
                <input
                  type="file"
                  accept=".csv,.xlsx,.xls"
                  onChange={handleFileUpload}
                  className="hidden"
                  id="process-file-upload"
                  disabled={isProcessing}
                />
                <label htmlFor="process-file-upload">
                  <Button variant="outline" asChild disabled={isProcessing}>
                    <span>
                      {isProcessing ? (
                        <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                      ) : (
                        <FileSpreadsheet className="h-4 w-4 mr-2" />
                      )}
                      Selecionar Arquivo
                    </span>
                  </Button>
                </label>
              </div>

              <div className="flex justify-center">
                <Button variant="link" onClick={handleDownloadTemplate}>
                  <Download className="h-4 w-4 mr-2" />
                  Baixar Modelo de Planilha
                </Button>
              </div>

              <div className="text-xs text-muted-foreground space-y-1 p-4 bg-muted/50 rounded-lg">
                <p className="font-medium">Instruções:</p>
                <ul className="list-disc list-inside space-y-1">
                  <li>Para <strong>Abertura</strong>: preencha os dados do sócio e da empresa</li>
                  <li>Para outros tipos: informe o CNPJ de uma empresa já cadastrada</li>
                  <li><strong>Prazo Legal</strong>: prazo determinado pelo governo (após esse prazo há multa)</li>
                  <li><strong>Prazo Interno</strong>: prazo interno da contabilidade</li>
                  <li>Datas aceitas: DD/MM/YYYY ou YYYY-MM-DD</li>
                </ul>
              </div>
            </div>
          )}

          {step === "preview" && (
            <div className="space-y-4">
              <div className="flex items-center gap-4 flex-wrap">
                <Badge variant={errors.length === 0 ? "default" : "secondary"} className={errors.length > 0 ? "bg-amber-500/10 text-amber-600 border-amber-500/20" : ""}>
                  {errors.length === 0 ? (
                    <><CheckCircle2 className="h-3 w-3 mr-1" /> Sem erros</>
                  ) : (
                    <><AlertCircle className="h-3 w-3 mr-1" /> {errors.length} aviso(s)</>
                  )}
                </Badge>
                <span className="text-sm text-muted-foreground">
                  {rows.length} processo(s) encontrado(s) • {validRowsCount} válido(s)
                </span>
              </div>

              {errors.length > 0 && (
                <div className="p-3 bg-amber-500/10 border border-amber-500/20 rounded-lg">
                  <div className="flex items-start gap-2">
                    <AlertCircle className="h-4 w-4 text-amber-600 mt-0.5 shrink-0" />
                    <div className="flex-1">
                      <p className="text-sm font-medium text-amber-800 dark:text-amber-200">
                        Foram encontrados {errors.length} aviso(s) de validação
                      </p>
                      <p className="text-xs text-amber-700 dark:text-amber-300 mt-1">
                        Linhas com erros serão ignoradas, a menos que você confirme a importação forçada abaixo.
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 mt-3 pt-3 border-t border-amber-500/20">
                    <Checkbox
                      id="force-import-process"
                      checked={forceImport}
                      onCheckedChange={(checked) => setForceImport(checked === true)}
                    />
                    <label
                      htmlFor="force-import-process"
                      className="text-sm font-medium text-amber-800 dark:text-amber-200 cursor-pointer"
                    >
                      Importar mesmo assim (tentará importar todas as linhas)
                    </label>
                  </div>
                </div>
              )}

              <ScrollArea className="h-[350px] border rounded-md">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead className="w-12">#</TableHead>
                      <TableHead>Tipo</TableHead>
                      <TableHead>Título</TableHead>
                      <TableHead>Prazo Legal</TableHead>
                      <TableHead>Prazo Interno</TableHead>
                      <TableHead>Status</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {rows.map((row, index) => {
                      const rowErrors = getRowErrors(index);
                      return (
                        <TableRow key={index} className={rowErrors.length > 0 ? "bg-amber-500/5" : ""}>
                          <TableCell>{index + 1}</TableCell>
                          <TableCell>{getTypeLabel(row.tipo)}</TableCell>
                          <TableCell className="max-w-[200px] truncate">{row.titulo}</TableCell>
                          <TableCell>{row.prazo_legal || "-"}</TableCell>
                          <TableCell>{row.prazo_interno || "-"}</TableCell>
                          <TableCell>
                            {rowErrors.length > 0 ? (
                              <div className="space-y-1">
                                {rowErrors.map((err, i) => (
                                  <Badge key={i} variant="secondary" className="text-xs bg-amber-500/10 text-amber-700">
                                    {err.field}: {err.message}
                                  </Badge>
                                ))}
                              </div>
                            ) : (
                              <Badge variant="outline">
                                <CheckCircle2 className="h-3 w-3 mr-1" /> OK
                              </Badge>
                            )}
                          </TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              </ScrollArea>
            </div>
          )}

          {step === "importing" && (
            <div className="flex flex-col items-center justify-center py-12">
              <Loader2 className="h-12 w-12 animate-spin text-primary mb-4" />
              <p className="text-muted-foreground">Importando processos...</p>
            </div>
          )}

          {step === "done" && (
            <div className="flex flex-col items-center justify-center py-12 space-y-4">
              <CheckCircle2 className="h-12 w-12 text-green-500" />
              <div className="text-center">
                <p className="font-medium">Importação concluída!</p>
                <p className="text-muted-foreground">
                  {importResults.success} processo(s) importado(s) com sucesso
                  {importResults.failed > 0 && `, ${importResults.failed} com erro`}
                </p>
              </div>
            </div>
          )}
        </div>

        <div className="flex justify-end gap-3 pt-4 border-t">
          {step === "upload" && (
            <Button variant="outline" onClick={handleClose}>
              Cancelar
            </Button>
          )}
          {step === "preview" && (
            <>
              <Button variant="outline" onClick={() => setStep("upload")}>
                Voltar
              </Button>
              <Button 
                className="btn-gold" 
                onClick={handleImport}
                disabled={rows.length === 0 || (errors.length > 0 && !forceImport && validRowsCount === 0)}
              >
                {errors.length > 0 && !forceImport 
                  ? `Importar ${validRowsCount} Processo(s) Válido(s)`
                  : `Importar ${rows.length} Processo(s)`
                }
              </Button>
            </>
          )}
          {step === "done" && (
            <Button className="btn-gold" onClick={handleClose}>
              Concluir
            </Button>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
