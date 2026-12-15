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
  ImportRow,
  ValidationError,
  validateImportRow,
  generateCSVTemplate,
  REGIME_MAP,
  ROLE_MAP,
} from "@/lib/import-template";

interface ImportDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSuccess: () => void;
}

export function ImportDialog({ open, onOpenChange, onSuccess }: ImportDialogProps) {
  const { profile } = useAuth();
  const [step, setStep] = useState<"upload" | "preview" | "importing" | "done">("upload");
  const [rows, setRows] = useState<ImportRow[]>([]);
  const [errors, setErrors] = useState<ValidationError[]>([]);
  const [isProcessing, setIsProcessing] = useState(false);
  const [importResults, setImportResults] = useState<{ success: number; failed: number }>({ success: 0, failed: 0 });
  const queryClient = useQueryClient();

  const handleDownloadTemplate = () => {
    const csv = generateCSVTemplate();
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const link = document.createElement("a");
    link.href = URL.createObjectURL(blob);
    link.download = "modelo_importacao_empresas.csv";
    link.click();
  };

  const handleFileUpload = useCallback(async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setIsProcessing(true);

    try {
      const reader = new FileReader();
      reader.onload = async (event) => {
        const data = event.target?.result;
        const workbook = XLSX.read(data, { type: "binary" });
        const sheetName = workbook.SheetNames[0];
        const sheet = workbook.Sheets[sheetName];
        const jsonData = XLSX.utils.sheet_to_json<ImportRow>(sheet, { defval: "" });

        // Fetch existing CNPJs
        const { data: existingCompanies } = await supabase
          .from("companies")
          .select("cnpj");
        
        const existingCNPJs = new Set(
          existingCompanies?.map(c => c.cnpj.replace(/[^\d]/g, '')) || []
        );

        // Validate all rows
        const allErrors: ValidationError[] = [];
        jsonData.forEach((row, index) => {
          const rowErrors = validateImportRow(row, index, existingCNPJs);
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
      // Skip rows with errors unless forceImport is enabled
      const rowIndex = rows.indexOf(row);
      const rowErrors = errors.filter(e => e.row === rowIndex + 2);
      if (rowErrors.length > 0 && !forceImport) {
        failed++;
        continue;
      }

      try {
        // Insert company with tenant_id
        const tenantId = (profile as any)?.tenant_id;
        const { data: company, error: companyError } = await supabase
          .from("companies")
          .insert({
            cnpj: row.cnpj.replace(/[^\d]/g, ''),
            razao_social: row.razao_social,
            nome_fantasia: row.nome_fantasia || null,
            inscricao_estadual: row.inscricao_estadual || null,
            inscricao_municipal: row.inscricao_municipal || null,
            regime_tributario: REGIME_MAP[row.regime_tributario?.toLowerCase() || ""] || row.regime_tributario || null,
            cnae_principal: row.cnae_principal || null,
            cnaes: row.cnaes_secundarios || null,
            endereco_cep: row.cep || null,
            endereco_rua: row.logradouro || null,
            endereco_numero: row.numero || null,
            endereco_complemento: row.complemento || null,
            endereco_bairro: row.bairro || null,
            endereco_cidade: row.cidade || null,
            endereco_uf: row.uf?.toUpperCase() || null,
            telefone: row.telefone || null,
            email: row.email || null,
            certificado_digital_vencimento: row.certificado_vencimento || null,
            certificado_digital_tipo: row.certificado_tipo || null,
            google_drive_link: row.drive_folder_link || null,
            tenant_id: tenantId || null,
          })
          .select()
          .single();

        if (companyError) throw companyError;

        // Insert socios if provided
        if (row.socio1_nome && company) {
          await supabase.from("company_members").insert({
            company_id: company.id,
            nome: row.socio1_nome,
            email: row.socio1_email || "",
            cpf: row.socio1_cpf || null,
            telefone: row.socio1_telefone || null,
            role_cliente: ROLE_MAP[row.socio1_role_cliente?.toLowerCase() || ""] || "cliente_admin",
            funcao: "socio",
            status: "pendente",
          });
        }

        if (row.socio2_nome && company) {
          await supabase.from("company_members").insert({
            company_id: company.id,
            nome: row.socio2_nome,
            email: row.socio2_email || "",
            cpf: row.socio2_cpf || null,
            telefone: row.socio2_telefone || null,
            role_cliente: ROLE_MAP[row.socio2_role_cliente?.toLowerCase() || ""] || "cliente_admin",
            funcao: "socio",
            status: "pendente",
          });
        }

        success++;
      } catch (error) {
        failed++;
        console.error("Error importing row:", error);
      }
    }

    setImportResults({ success, failed });
    setStep("done");
    queryClient.invalidateQueries({ queryKey: ["companies"] });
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

  return (
    <Dialog open={open} onOpenChange={handleClose}>
      <DialogContent className="max-w-4xl max-h-[90vh] flex flex-col">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <FileSpreadsheet className="h-5 w-5" />
            Importar Empresas
          </DialogTitle>
          <DialogDescription>
            {step === "upload" && "Faça upload de uma planilha CSV ou XLSX com os dados das empresas."}
            {step === "preview" && "Verifique os dados antes de importar."}
            {step === "importing" && "Importando empresas..."}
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
                  id="file-upload"
                  disabled={isProcessing}
                />
                <label htmlFor="file-upload">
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
                  {rows.length} empresa(s) encontrada(s) • {validRowsCount} válida(s)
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
                      id="force-import"
                      checked={forceImport}
                      onCheckedChange={(checked) => setForceImport(checked === true)}
                    />
                    <label
                      htmlFor="force-import"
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
                      <TableHead>CNPJ</TableHead>
                      <TableHead>Razão Social</TableHead>
                      <TableHead>Cidade/UF</TableHead>
                      <TableHead>Regime</TableHead>
                      <TableHead>Status</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {rows.map((row, index) => {
                      const rowErrors = getRowErrors(index);
                      return (
                        <TableRow key={index} className={rowErrors.length > 0 ? "bg-amber-500/5" : ""}>
                          <TableCell>{index + 1}</TableCell>
                          <TableCell className="font-mono text-sm">{row.cnpj}</TableCell>
                          <TableCell>{row.razao_social}</TableCell>
                          <TableCell>{row.cidade}/{row.uf}</TableCell>
                          <TableCell>{row.regime_tributario || "-"}</TableCell>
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
              <p className="text-muted-foreground">Importando empresas...</p>
            </div>
          )}

          {step === "done" && (
            <div className="flex flex-col items-center justify-center py-12 space-y-4">
              <CheckCircle2 className="h-12 w-12 text-green-500" />
              <div className="text-center">
                <p className="font-medium">Importação concluída!</p>
                <p className="text-muted-foreground">
                  {importResults.success} empresa(s) importada(s) com sucesso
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
                  ? `Importar ${validRowsCount} Empresa(s) Válida(s)`
                  : `Importar ${rows.length} Empresa(s)`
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
