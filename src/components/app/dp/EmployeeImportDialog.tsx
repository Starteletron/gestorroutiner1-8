import { useState, useRef } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import * as XLSX from "xlsx";
import { loadPdfJs } from "@/lib/pdf-worker";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import { ScrollArea } from "@/components/ui/scroll-area";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Upload,
  Download,
  FileSpreadsheet,
  CheckCircle2,
  AlertTriangle,
  Loader2,
  ArrowLeft,
  Building2,
  Users,
  FileText,
  FileUp,
} from "lucide-react";
import {
  EMPLOYEE_IMPORT_HEADERS,
  EmployeeImportRow,
  EmployeeImportValidationError,
  parseEmployeesFromFile,
  generateEmployeeTemplateXLSX,
  parseDate,
  parseCurrency,
  parseCidadeUF,
} from "@/lib/employee-import-template";
import {
  DOMINIO_IMPORT_HEADERS,
  DominioEmployeeImportRow,
  DominioImportValidationError,
  DominioParseResult,
  parseDominioEmployeesFromFile,
  generateDominioTemplateXLSX,
  parseDominioDate,
  parseDominioSalary,
  normalizeSexo,
  normalizeEstadoCivil,
} from "@/lib/dominio-employee-import-template";
import { parseDominioTextInput } from "@/lib/dominio-text-parser";
import { parseFortesTextInput } from "@/lib/fortes-text-parser";


type Step = "format" | "upload" | "paste_text" | "preview" | "importing" | "done";
type ImportFormat = "padrao" | "dominio" | "dominio_texto" | "fortes_texto";

interface DominioDiagnostics {
  totalRows: number;
  labelsFound: string[];
  format: "vertical" | "horizontal" | "unknown";
  fieldsExtracted: number;
  sheetsAnalyzed: string[];
  selectedSheet: string;
}

interface EmployeeImportDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  companyId: string;
  companyName?: string;
}

export function EmployeeImportDialog({
  open,
  onOpenChange,
  companyId,
  companyName,
}: EmployeeImportDialogProps) {
  const queryClient = useQueryClient();
  const fileInputRef = useRef<HTMLInputElement>(null);
  
  const [step, setStep] = useState<Step>("format");
  const [importFormat, setImportFormat] = useState<ImportFormat>("padrao");
  
  // Rows for standard format
  const [standardRows, setStandardRows] = useState<EmployeeImportRow[]>([]);
  const [standardErrors, setStandardErrors] = useState<EmployeeImportValidationError[]>([]);
  
  // Rows for Dominio format
  const [dominioRows, setDominioRows] = useState<DominioEmployeeImportRow[]>([]);
  const [dominioErrors, setDominioErrors] = useState<DominioImportValidationError[]>([]);
  
  const [importProgress, setImportProgress] = useState(0);
  const [importResults, setImportResults] = useState({ success: 0, failed: 0 });
  const [isProcessing, setIsProcessing] = useState(false);
  const [dominioDiagnostics, setDominioDiagnostics] = useState<DominioDiagnostics | null>(null);
  const [fileSampleRows, setFileSampleRows] = useState<any[][]>([]);
  const [forceImport, setForceImport] = useState(false);
  const [pastedText, setPastedText] = useState("");
  const pdfInputRef = useRef<HTMLInputElement>(null);

  // Alguns campos do backend têm limite curto (varchar(10)).
  // Quando o parser falha, às vezes ele pega o próximo rótulo (texto longo)
  // e isso estoura o limite na inserção. Aqui garantimos valores seguros.
  const onlyDigits = (v?: string | null) => (v ? String(v).replace(/[^\d]/g, "") : "");
  const digitsOrNullMax10 = (v?: string | null) => {
    const d = onlyDigits(v);
    if (!d) return null;
    return d.length > 10 ? d.slice(0, 10) : d;
  };
  const safeVarchar10 = (v?: string | null) => {
    if (!v) return null;
    const s = String(v).trim();
    if (!s) return null;
    return s.length > 10 ? s.slice(0, 10) : s;
  };

  const handleDownloadTemplate = () => {
    if (importFormat === "dominio") {
      generateDominioTemplateXLSX();
      toast.success("Template Domínio baixado com sucesso!");
    } else {
      generateEmployeeTemplateXLSX();
      toast.success("Template baixado com sucesso!");
    }
  };

  const handleFileSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setIsProcessing(true);
    
    try {
      const reader = new FileReader();
      reader.onload = async (event) => {
        try {
          const data = new Uint8Array(event.target?.result as ArrayBuffer);
          const workbook = XLSX.read(data, { type: "array" });

          if (importFormat === "dominio") {
            // Analisa todas as abas e escolhe a melhor
            console.log("[EmployeeImportDialog] Abas encontradas:", workbook.SheetNames);
            
            let bestResult: DominioParseResult | null = null;
            let bestSheetName = "";
            let bestScore = 0;
            const sheetsAnalyzed: string[] = [];
            
            for (const sheetName of workbook.SheetNames) {
              const worksheet = workbook.Sheets[sheetName];
              const jsonData = XLSX.utils.sheet_to_json(worksheet, { 
                header: 1,
                defval: "",
                raw: false, // Mantém valores formatados
              }) as any[][];
              
              sheetsAnalyzed.push(sheetName);
              console.log(`[EmployeeImportDialog] Aba "${sheetName}": ${jsonData.length} linhas`);
              
              const result = parseDominioEmployeesFromFile(jsonData);
              
              // Score = número de registros * 100 + número de campos extraídos
              const score = result.rows.length * 100 + result.diagnostics.fieldsExtracted;
              console.log(`[EmployeeImportDialog] Aba "${sheetName}" score: ${score} (${result.rows.length} registros, ${result.diagnostics.fieldsExtracted} campos)`);
              
              if (score > bestScore) {
                bestScore = score;
                bestResult = result;
                bestSheetName = sheetName;
              }
            }
            
            if (bestResult) {
              setDominioRows(bestResult.rows);
              setDominioErrors(bestResult.errors);
              setDominioDiagnostics({
                ...bestResult.diagnostics,
                sheetsAnalyzed,
                selectedSheet: bestSheetName,
              });
              
              // Guarda amostra das primeiras linhas para diagnóstico
              const bestWorksheet = workbook.Sheets[bestSheetName];
              const sampleData = XLSX.utils.sheet_to_json(bestWorksheet, { 
                header: 1,
                defval: "",
                raw: false,
              }) as any[][];
              setFileSampleRows(sampleData.slice(0, 30).filter((row: any[]) => 
                row.some((cell: any) => cell !== undefined && cell !== null && cell !== "")
              ));
            } else {
              setDominioRows([]);
              setDominioErrors([]);
              setDominioDiagnostics({
                totalRows: 0,
                labelsFound: [],
                format: "unknown",
                fieldsExtracted: 0,
                sheetsAnalyzed,
                selectedSheet: "",
              });
              setFileSampleRows([]);
            }
          } else {
            const sheetName = workbook.SheetNames[0];
            const worksheet = workbook.Sheets[sheetName];
            const jsonData = XLSX.utils.sheet_to_json(worksheet, { header: 1 }) as any[][];
            const { rows: parsedRows, errors: validationErrors } = parseEmployeesFromFile(jsonData);
            setStandardRows(parsedRows);
            setStandardErrors(validationErrors);
          }
          
          setStep("preview");
        } catch (error: any) {
          toast.error("Erro ao processar arquivo: " + error.message);
        } finally {
          setIsProcessing(false);
        }
      };
      reader.readAsArrayBuffer(file);
    } catch (error: any) {
      toast.error("Erro ao ler arquivo: " + error.message);
      setIsProcessing(false);
    }

    // Reset file input
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  };

  const handleImportDominio = async () => {
    const errors = dominioErrors;
    const rows = dominioRows;
    
    // If forceImport, try all rows; otherwise only valid ones
    const rowsToImport = forceImport 
      ? rows 
      : rows.filter((_, index) => !errors.some((err) => err.row === index + 2));

    if (rowsToImport.length === 0) {
      toast.error("Nenhum registro para importar");
      return;
    }

    setStep("importing");
    setImportProgress(0);
    let successCount = 0;
    let failedCount = 0;

    for (let i = 0; i < rowsToImport.length; i++) {
      const row = rowsToImport[i];
      
      try {
        // Prepare employee data for CLT format
        const employeeData: Record<string, any> = {
          company_id: companyId,
          tipo_colaborador: "clt",
          nome: row.nome,
          cpf: row.cpf?.replace(/[^\d]/g, "") || null,
          rg: row.rg || null,
          rg_orgao_emissor: row.rg_orgao_emissor || null,
          rg_uf: row.rg_uf || null,
          data_nascimento: parseDominioDate(row.data_nascimento || "") || null,
          sexo: normalizeSexo(row.sexo || "") || null,
          estado_civil: normalizeEstadoCivil(row.estado_civil || "") || null,
          nome_pai: row.nome_pai || null,
          nome_mae: row.nome_mae || null,
          nacionalidade: row.nacionalidade || null,
          naturalidade: row.naturalidade || null,
          ctps_numero: row.ctps_numero || null,
          // varchar(10) no banco — manter somente números (ex: "0123")
          ctps_serie: digitsOrNullMax10(row.ctps_serie),
          ctps_uf: row.ctps_uf || null,
          pis_pasep: row.pis_pasep?.replace(/[^\d]/g, "") || null,
          titulo_eleitor: row.titulo_eleitor || null,
          // varchar(10) no banco — manter somente números
          titulo_zona: digitsOrNullMax10(row.titulo_zona),
          titulo_secao: digitsOrNullMax10(row.titulo_secao),
          reservista: row.reservista || null,
          // varchar(10) no banco
          reservista_categoria: safeVarchar10(row.reservista_categoria),
          endereco_rua: row.endereco_rua || null,
          endereco_numero: row.endereco_numero || null,
          endereco_complemento: row.endereco_complemento || null,
          endereco_bairro: row.endereco_bairro || null,
          endereco_cidade: row.endereco_cidade || null,
          endereco_uf: row.endereco_uf || null,
          endereco_cep: row.endereco_cep?.replace(/[^\d]/g, "") || null,
          data_admissao: parseDominioDate(row.data_admissao || "") || new Date().toISOString().split("T")[0],
          cargo: row.cargo || null,
          cbo: row.cbo || null,
          departamento: row.departamento || null,
          salario_base: parseDominioSalary(row.salario_base || "") || null,
          // varchar(10) no banco — manter somente números (código do banco)
          banco_codigo: digitsOrNullMax10(row.banco_codigo),
          banco_agencia: row.banco_agencia || null,
          banco_conta: row.banco_conta || null,
          banco_tipo_conta: row.banco_tipo_conta || null,
          tipo_contrato: "CLT",
          status: "ativo",
        };

        const cpfClean = row.cpf?.replace(/[^\d]/g, "");
        
        // Check if CPF already exists for this company
        const { data: existing } = await supabase
          .from("employees")
          .select("id")
          .eq("company_id", companyId)
          .eq("cpf", cpfClean)
          .maybeSingle();

        if (existing) {
          // Update existing
          const { error } = await supabase
            .from("employees")
            .update(employeeData as any)
            .eq("id", existing.id);
          
          if (error) throw error;
        } else {
          // Insert new
          const { error } = await supabase
            .from("employees")
            .insert(employeeData as any);
          
          if (error) throw error;
        }

        successCount++;
      } catch (error: any) {
        console.error("Error importing row:", row, error);
        failedCount++;
      }

      setImportProgress(Math.round(((i + 1) / rowsToImport.length) * 100));
    }

    setImportResults({ success: successCount, failed: failedCount });
    setStep("done");
    queryClient.invalidateQueries({ queryKey: ["employees", companyId] });
  };

  const handleImportStandard = async () => {
    const errors = standardErrors;
    const rows = standardRows;
    
    // If forceImport, try all rows; otherwise only valid ones
    const rowsToImport = forceImport 
      ? rows 
      : rows.filter((_, index) => !errors.some((err) => err.row === index + 2));

    if (rowsToImport.length === 0) {
      toast.error("Nenhum registro para importar");
      return;
    }

    setStep("importing");
    setImportProgress(0);
    let successCount = 0;
    let failedCount = 0;

    for (let i = 0; i < rowsToImport.length; i++) {
      const row = rowsToImport[i];
      
      try {
        // Parse city/state
        const cidadeUf = parseCidadeUF(row.cidade_uf || "");
        
        // Prepare employee data
        const employeeData: Record<string, any> = {
          company_id: companyId,
          tipo_colaborador: "prestador",
          prestador_tipo: "pj",
          razao_social: row.razao_social,
          cnpj: row.cnpj?.replace(/[^\d]/g, ""),
          nome_fantasia: row.nome_fantasia || null,
          nome: row.nome_responsavel || row.razao_social,
          cpf: row.cpf?.replace(/[^\d]/g, "") || null,
          email: row.email || null,
          telefone: row.telefone || null,
          cargo: row.funcao || null,
          data_inicio_contrato: parseDate(row.data_inicio_contrato || "") || null,
          data_fim_contrato: parseDate(row.data_fim_contrato || "") || null,
          valor_contrato: parseCurrency(row.valor_contrato || "") || null,
          endereco_cep: row.cep?.replace(/[^\d]/g, "") || null,
          endereco_rua: row.rua || null,
          endereco_numero: row.numero || null,
          endereco_complemento: row.complemento || null,
          endereco_bairro: row.bairro || null,
          endereco_cidade: cidadeUf?.cidade || null,
          endereco_uf: cidadeUf?.uf || null,
          data_admissao: parseDate(row.data_inicio_contrato || "") || new Date().toISOString().split("T")[0],
          tipo_contrato: "PJ",
          status: "ativo",
          banco_codigo: row.banco_codigo_nome || null,
          banco_agencia: row.banco_agencia || null,
          banco_conta: row.banco_conta || null,
          banco_tipo_conta: row.banco_tipo_conta || null,
          pix: row.pix || null,
        };

        // Check if CNPJ already exists for this company
        const { data: existing } = await supabase
          .from("employees")
          .select("id")
          .eq("company_id", companyId)
          .eq("cnpj", employeeData.cnpj)
          .maybeSingle();

        if (existing) {
          // Update existing
          const { error } = await supabase
            .from("employees")
            .update(employeeData as any)
            .eq("id", existing.id);
          
          if (error) throw error;
        } else {
          // Insert new
          const { error } = await supabase
            .from("employees")
            .insert(employeeData as any);
          
          if (error) throw error;
        }

        successCount++;
      } catch (error: any) {
        console.error("Error importing row:", row, error);
        failedCount++;
      }

      setImportProgress(Math.round(((i + 1) / rowsToImport.length) * 100));
    }

    setImportResults({ success: successCount, failed: failedCount });
    setStep("done");
    queryClient.invalidateQueries({ queryKey: ["employees", companyId] });
  };

  const handleImport = async () => {
    if (importFormat === "dominio" || importFormat === "dominio_texto" || importFormat === "fortes_texto") {
      await handleImportDominio();
    } else {
      await handleImportStandard();
    }
  };

  const handleProcessText = (textToProcess?: string) => {
    const text = textToProcess || pastedText;
    if (!text.trim()) {
      toast.error("Cole o texto da ficha ou faça upload de um PDF");
      return;
    }

    setIsProcessing(true);
    
    try {
      // Usa o parser correto baseado no formato selecionado
      const result = importFormat === "fortes_texto" 
        ? parseFortesTextInput(text)
        : parseDominioTextInput(text);
      
      setDominioRows(result.rows);
      setDominioErrors(result.errors);
      setDominioDiagnostics({
        ...result.diagnostics,
        sheetsAnalyzed: ["Texto/PDF"],
        selectedSheet: "Texto/PDF",
      });
      
      if (result.rows.length === 0) {
        toast.warning("Nenhum funcionário encontrado. Verifique se o texto contém 'REGISTRO DE EMPREGADO'.");
      } else {
        toast.success(`${result.rows.length} funcionário(s) encontrado(s)!`);
      }
      
      setStep("preview");
    } catch (error: any) {
      toast.error("Erro ao processar texto: " + error.message);
    } finally {
      setIsProcessing(false);
    }
  };

  const handlePdfSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!file.name.toLowerCase().endsWith('.pdf')) {
      toast.error("Por favor, selecione um arquivo PDF");
      return;
    }

    setIsProcessing(true);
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

      console.log("[PDF Import] Extracted text length:", fullText.length);
      console.log("[PDF Import] Sample:", fullText.substring(0, 500));

      if (!fullText.trim()) {
        toast.error("Não foi possível extrair texto do PDF. O arquivo pode ser uma imagem ou estar protegido.");
        setIsProcessing(false);
        return;
      }

      // Set the extracted text and process it
      setPastedText(fullText);
      handleProcessText(fullText);
      
    } catch (error: any) {
      console.error("Error extracting PDF text:", error);
      toast.error("Erro ao processar PDF: " + error.message);
      setIsProcessing(false);
    }

    // Reset file input
    if (pdfInputRef.current) {
      pdfInputRef.current.value = "";
    }
  };

  const handleClose = () => {
    setStep("format");
    setImportFormat("padrao");
    setStandardRows([]);
    setStandardErrors([]);
    setDominioRows([]);
    setDominioErrors([]);
    setDominioDiagnostics(null);
    setFileSampleRows([]);
    setForceImport(false);
    setPastedText("");
    setImportProgress(0);
    setImportResults({ success: 0, failed: 0 });
    onOpenChange(false);
  };

  const getRowErrors = (rowIndex: number) => {
    if (importFormat === "dominio" || importFormat === "dominio_texto" || importFormat === "fortes_texto") {
      return dominioErrors.filter((err) => err.row === rowIndex + 2);
    }
    return standardErrors.filter((err) => err.row === rowIndex + 2);
  };

  const rows = (importFormat === "dominio" || importFormat === "dominio_texto" || importFormat === "fortes_texto") ? dominioRows : standardRows;
  const errors = (importFormat === "dominio" || importFormat === "dominio_texto" || importFormat === "fortes_texto") ? dominioErrors : standardErrors;
  const validRowsCount = rows.filter((_, index) => !errors.some((err) => err.row === index + 2)).length;
  const invalidRowsCount = rows.length - validRowsCount;

  return (
    <Dialog open={open} onOpenChange={handleClose}>
      <DialogContent className="max-w-4xl max-h-[90vh] flex flex-col">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <FileSpreadsheet className="h-5 w-5" />
            Importar Funcionários/Prestadores
            {companyName && (
              <Badge variant="outline" className="ml-2 font-normal">
                {companyName}
              </Badge>
            )}
          </DialogTitle>
        </DialogHeader>

        <div className="flex-1 overflow-hidden">
          {step === "format" && (
            <div className="space-y-6 py-4">
              <div>
                <h3 className="text-lg font-medium mb-4">Selecione o formato de importação</h3>
                <RadioGroup
                  value={importFormat}
                  onValueChange={(value) => setImportFormat(value as ImportFormat)}
                  className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4"
                >
                  <div className="relative">
                    <RadioGroupItem
                      value="padrao"
                      id="format-padrao"
                      className="peer sr-only"
                    />
                    <Label
                      htmlFor="format-padrao"
                      className="flex flex-col items-center justify-between rounded-lg border-2 border-muted bg-popover p-4 hover:bg-accent hover:text-accent-foreground peer-data-[state=checked]:border-primary [&:has([data-state=checked])]:border-primary cursor-pointer h-full"
                    >
                      <Building2 className="mb-3 h-8 w-8 text-muted-foreground" />
                      <div className="text-center">
                        <p className="font-medium">Formato Padrão (PJ)</p>
                        <p className="text-sm text-muted-foreground mt-1">
                          Para importar prestadores de serviço PJ com CNPJ
                        </p>
                      </div>
                    </Label>
                  </div>
                  
                  <div className="relative">
                    <RadioGroupItem
                      value="dominio"
                      id="format-dominio"
                      className="peer sr-only"
                    />
                    <Label
                      htmlFor="format-dominio"
                      className="flex flex-col items-center justify-between rounded-lg border-2 border-muted bg-popover p-4 hover:bg-accent hover:text-accent-foreground peer-data-[state=checked]:border-primary [&:has([data-state=checked])]:border-primary cursor-pointer h-full"
                    >
                      <Users className="mb-3 h-8 w-8 text-muted-foreground" />
                      <div className="text-center">
                        <p className="font-medium">Domínio (XLSX)</p>
                        <p className="text-sm text-muted-foreground mt-1">
                          Upload de planilha do Sistema Domínio
                        </p>
                      </div>
                    </Label>
                  </div>
                  
                  <div className="relative">
                    <RadioGroupItem
                      value="dominio_texto"
                      id="format-dominio-texto"
                      className="peer sr-only"
                    />
                    <Label
                      htmlFor="format-dominio-texto"
                      className="flex flex-col items-center justify-between rounded-lg border-2 border-muted bg-popover p-4 hover:bg-accent hover:text-accent-foreground peer-data-[state=checked]:border-primary [&:has([data-state=checked])]:border-primary cursor-pointer h-full"
                    >
                      <FileText className="mb-3 h-8 w-8 text-muted-foreground" />
                      <div className="text-center">
                        <p className="font-medium">Domínio (PDF)</p>
                        <p className="text-sm text-muted-foreground mt-1">
                          Upload de PDF ou colar texto da ficha
                        </p>
                      </div>
                    </Label>
                  </div>
                  
                  <div className="relative">
                    <RadioGroupItem
                      value="fortes_texto"
                      id="format-fortes-texto"
                      className="peer sr-only"
                    />
                    <Label
                      htmlFor="format-fortes-texto"
                      className="flex flex-col items-center justify-between rounded-lg border-2 border-muted bg-popover p-4 hover:bg-accent hover:text-accent-foreground peer-data-[state=checked]:border-primary [&:has([data-state=checked])]:border-primary cursor-pointer h-full"
                    >
                      <FileText className="mb-3 h-8 w-8 text-muted-foreground" />
                      <div className="text-center">
                        <p className="font-medium">Fortes (PDF)</p>
                        <p className="text-sm text-muted-foreground mt-1">
                          Upload de PDF ou colar texto da ficha
                        </p>
                        <Badge variant="secondary" className="mt-2 text-xs">Novo</Badge>
                      </div>
                    </Label>
                  </div>
                </RadioGroup>
              </div>
              
              <div className="bg-muted/50 rounded-lg p-4">
                <h4 className="font-medium mb-2">
                  {importFormat === "dominio" || importFormat === "dominio_texto" || importFormat === "fortes_texto"
                    ? "Campos do formato CLT:" 
                    : "Campos do formato Padrão:"}
                </h4>
                <div className="grid grid-cols-2 md:grid-cols-3 gap-1 text-sm text-muted-foreground max-h-48 overflow-y-auto">
                  {(importFormat === "dominio" || importFormat === "dominio_texto" || importFormat === "fortes_texto" ? DOMINIO_IMPORT_HEADERS : EMPLOYEE_IMPORT_HEADERS).map((header, index) => (
                    <span key={index}>• {header}</span>
                  ))}
                </div>
              </div>
            </div>
          )}

          {step === "upload" && (
            <div className="space-y-6 py-4">
              <div className="flex items-center gap-2 mb-4">
                <Badge variant="secondary" className="text-sm">
                  {importFormat === "dominio" ? "Formato: Domínio (CLT)" : "Formato: Padrão (PJ)"}
                </Badge>
              </div>
              
              <div className="text-center space-y-4">
                <div className="border-2 border-dashed rounded-lg p-8 hover:border-primary/50 transition-colors">
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept=".xlsx,.xls,.csv"
                    onChange={handleFileSelect}
                    className="hidden"
                    id="employee-file-input"
                  />
                  <label
                    htmlFor="employee-file-input"
                    className="cursor-pointer flex flex-col items-center gap-4"
                  >
                    {isProcessing ? (
                      <Loader2 className="h-12 w-12 text-muted-foreground animate-spin" />
                    ) : (
                      <Upload className="h-12 w-12 text-muted-foreground" />
                    )}
                    <div>
                      <p className="text-lg font-medium">
                        {isProcessing ? "Processando..." : "Clique para selecionar arquivo"}
                      </p>
                      <p className="text-sm text-muted-foreground">
                        Formatos aceitos: XLSX, XLS, CSV
                      </p>
                    </div>
                  </label>
                </div>

                <div className="flex items-center gap-2 justify-center">
                  <div className="h-px bg-border flex-1" />
                  <span className="text-sm text-muted-foreground">ou</span>
                  <div className="h-px bg-border flex-1" />
                </div>

                <Button variant="outline" onClick={handleDownloadTemplate}>
                  <Download className="h-4 w-4 mr-2" />
                  Baixar Template {importFormat === "dominio" ? "Domínio" : "Padrão"}
                </Button>
              </div>

              <div className="bg-muted/50 rounded-lg p-4">
                <h4 className="font-medium mb-2">Colunas esperadas:</h4>
                <div className="grid grid-cols-2 md:grid-cols-3 gap-1 text-sm text-muted-foreground max-h-48 overflow-y-auto">
                  {(importFormat === "dominio" ? DOMINIO_IMPORT_HEADERS : EMPLOYEE_IMPORT_HEADERS).map((header, index) => (
                    <span key={index}>• {header}</span>
                  ))}
                </div>
              </div>
            </div>
          )}

          {step === "paste_text" && (
            <div className="space-y-6 py-4">
              <div className="flex items-center gap-2 mb-4">
                <Badge variant="secondary" className="text-sm">
                  Formato: {importFormat === "fortes_texto" ? "Fortes" : "Domínio"} (PDF/Texto)
                </Badge>
              </div>
              
              {/* Upload PDF Section */}
              <div className="space-y-4">
                <div>
                  <Label className="text-base font-medium">
                    Opção 1: Upload de PDF (Recomendado)
                  </Label>
                  <p className="text-sm text-muted-foreground mt-1 mb-3">
                    Faça upload do PDF da ficha de empregado do Sistema {importFormat === "fortes_texto" ? "Fortes" : "Domínio"}. O texto será extraído automaticamente.
                  </p>
                  <div className="border-2 border-dashed rounded-lg p-6 hover:border-primary/50 transition-colors">
                    <input
                      ref={pdfInputRef}
                      type="file"
                      accept=".pdf"
                      onChange={handlePdfSelect}
                      className="hidden"
                      id="pdf-file-input"
                    />
                    <label
                      htmlFor="pdf-file-input"
                      className="cursor-pointer flex flex-col items-center gap-3"
                    >
                      {isProcessing ? (
                        <Loader2 className="h-10 w-10 text-muted-foreground animate-spin" />
                      ) : (
                        <FileUp className="h-10 w-10 text-muted-foreground" />
                      )}
                      <div className="text-center">
                        <p className="font-medium">
                          {isProcessing ? "Extraindo texto do PDF..." : "Clique para selecionar PDF"}
                        </p>
                        <p className="text-sm text-muted-foreground">
                          Arquivo PDF da ficha de empregado do Domínio
                        </p>
                      </div>
                    </label>
                  </div>
                </div>

                <div className="flex items-center gap-2 justify-center">
                  <div className="h-px bg-border flex-1" />
                  <span className="text-sm text-muted-foreground">ou</span>
                  <div className="h-px bg-border flex-1" />
                </div>

                <div>
                  <Label htmlFor="dominio-text" className="text-base font-medium">
                    Opção 2: Colar texto manualmente
                  </Label>
                  <p className="text-sm text-muted-foreground mt-1 mb-3">
                    Copie o texto da ficha de empregado (da tela ou outro documento) e cole aqui.
                  </p>
                  <Textarea
                    id="dominio-text"
                    placeholder="Cole aqui o texto copiado da ficha do Domínio...

Exemplo:
REGISTRO DE EMPREGADO
EMPRESA EXEMPLO LTDA
JOÃO SILVA
CPF 123.456.789-00
..."
                    value={pastedText}
                    onChange={(e) => setPastedText(e.target.value)}
                    className="min-h-[200px] font-mono text-sm"
                  />
                </div>
                
                {pastedText.length > 0 && (
                  <div className="flex items-center gap-2 text-sm text-muted-foreground">
                    <span>{pastedText.length} caracteres</span>
                    <span>•</span>
                    <span>
                      {(pastedText.match(/REGISTRO DE EMPREGADO/gi) || []).length} registros detectados
                    </span>
                  </div>
                )}
              </div>

              <div className="bg-muted/50 rounded-lg p-4">
                <h4 className="font-medium mb-2">💡 Dicas:</h4>
                <ul className="text-sm text-muted-foreground space-y-1 list-disc list-inside">
                  <li>O PDF ou texto deve conter "REGISTRO DE EMPREGADO" para cada funcionário</li>
                  <li>Campos como CPF, Data de Admissão, Cargo e Salário serão extraídos automaticamente</li>
                  <li>Você pode importar múltiplos funcionários de uma vez</li>
                </ul>
              </div>
            </div>
          )}

          {step === "preview" && (
            <div className="space-y-4">
              <div className="flex items-center gap-4 flex-wrap">
                <Badge variant="secondary" className="text-sm">
                  {importFormat === "fortes_texto" 
                    ? "Formato: Fortes (CLT)"
                    : importFormat === "dominio_texto" 
                      ? "Formato: Domínio (Texto)" 
                      : importFormat === "dominio" 
                        ? "Formato: Domínio (CLT)" 
                        : "Formato: Padrão (PJ)"}
                </Badge>
                <Badge variant="outline" className="text-base py-1 px-3">
                  {rows.length} registros encontrados
                </Badge>
                {validRowsCount > 0 && (
                  <Badge variant="secondary" className="bg-emerald-500/10 text-emerald-600 border-emerald-500/20">
                    <CheckCircle2 className="h-3 w-3 mr-1" />
                    {validRowsCount} válidos
                  </Badge>
                )}
                {invalidRowsCount > 0 && (
                  <Badge variant="secondary" className="bg-amber-500/10 text-amber-600 border-amber-500/20">
                    <AlertTriangle className="h-3 w-3 mr-1" />
                    {invalidRowsCount} com avisos
                  </Badge>
                )}
              </div>

              {/* Diagnóstico quando 0 registros encontrados no formato CLT */}
              {(importFormat === "dominio" || importFormat === "dominio_texto" || importFormat === "fortes_texto") && rows.length === 0 && dominioDiagnostics && (
                <div className="p-4 bg-destructive/10 border border-destructive/20 rounded-lg space-y-3">
                  <div className="flex items-start gap-2">
                    <AlertTriangle className="h-5 w-5 text-destructive mt-0.5 shrink-0" />
                    <div className="flex-1">
                      <p className="font-medium text-destructive">
                        Não foi possível identificar os campos da ficha
                      </p>
                      <p className="text-sm text-muted-foreground mt-1">
                        O arquivo foi lido, mas não conseguimos mapear os dados para os campos esperados.
                      </p>
                    </div>
                  </div>
                  
                  <div className="text-sm space-y-1 bg-background/50 p-3 rounded border">
                    <p><strong>Abas analisadas:</strong> {dominioDiagnostics.sheetsAnalyzed.join(", ") || "Nenhuma"}</p>
                    <p><strong>Aba selecionada:</strong> {dominioDiagnostics.selectedSheet || "N/A"}</p>
                    <p><strong>Formato detectado:</strong> {dominioDiagnostics.format === "vertical" ? "Ficha (vertical)" : dominioDiagnostics.format === "horizontal" ? "Tabela (horizontal)" : "Desconhecido"}</p>
                    <p><strong>Total de linhas:</strong> {dominioDiagnostics.totalRows}</p>
                    <p><strong>Campos extraídos:</strong> {dominioDiagnostics.fieldsExtracted}</p>
                    {dominioDiagnostics.labelsFound.length > 0 && (
                      <p><strong>Rótulos encontrados:</strong> {dominioDiagnostics.labelsFound.slice(0, 10).join(", ")}{dominioDiagnostics.labelsFound.length > 10 ? "..." : ""}</p>
                    )}
                  </div>

                  {fileSampleRows.length > 0 && (
                    <details className="text-sm">
                      <summary className="cursor-pointer text-muted-foreground hover:text-foreground font-medium">
                        Ver amostra do arquivo ({fileSampleRows.length} primeiras linhas)
                      </summary>
                      <div className="mt-2 max-h-48 overflow-auto border rounded bg-muted/30">
                        <table className="text-xs w-full">
                          <tbody>
                            {fileSampleRows.slice(0, 15).map((row, i) => (
                              <tr key={i} className="border-b border-border/50">
                                <td className="px-2 py-1 text-muted-foreground font-mono w-8">{i + 1}</td>
                                {row.slice(0, 6).map((cell: any, j: number) => (
                                  <td key={j} className="px-2 py-1 truncate max-w-[120px]" title={String(cell || "")}>
                                    {String(cell || "").substring(0, 25)}{String(cell || "").length > 25 ? "..." : ""}
                                  </td>
                                ))}
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </details>
                  )}
                  
                  <p className="text-xs text-muted-foreground">
                    💡 Dica: Verifique se o arquivo é uma exportação de "Ficha de Empregado". O importador busca campos como Nome, CPF, Data Admissão, Cargo, etc.
                  </p>
                </div>
              )}

              {invalidRowsCount > 0 && (
                <div className="p-3 bg-amber-500/10 border border-amber-500/20 rounded-lg">
                  <div className="flex items-start gap-2">
                    <AlertTriangle className="h-4 w-4 text-amber-600 mt-0.5 shrink-0" />
                    <div className="flex-1">
                      <p className="text-sm font-medium text-amber-800 dark:text-amber-200">
                        Foram encontrados {invalidRowsCount} registro(s) com avisos de validação
                      </p>
                      <p className="text-xs text-amber-700 dark:text-amber-300 mt-1">
                        Por padrão, apenas registros válidos serão importados. Marque a opção abaixo para tentar importar todos.
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 mt-3 pt-3 border-t border-amber-500/20">
                    <Checkbox
                      id="force-import-employee"
                      checked={forceImport}
                      onCheckedChange={(checked) => setForceImport(checked === true)}
                    />
                    <label
                      htmlFor="force-import-employee"
                      className="text-sm font-medium text-amber-800 dark:text-amber-200 cursor-pointer"
                    >
                      Importar mesmo assim (tentará importar todas as linhas)
                    </label>
                  </div>
                </div>
              )}

              <ScrollArea className="h-[320px] border rounded-lg">
                {(importFormat === "dominio" || importFormat === "dominio_texto" || importFormat === "fortes_texto") ? (
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead className="w-[50px]">Status</TableHead>
                        <TableHead>Nome</TableHead>
                        <TableHead>CPF</TableHead>
                        <TableHead>Cargo</TableHead>
                        <TableHead>Admissão</TableHead>
                        <TableHead>Salário</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {dominioRows.map((row, index) => {
                        const rowErrors = getRowErrors(index);
                        const hasErrors = rowErrors.length > 0;
                        
                        return (
                          <TableRow key={index} className={hasErrors ? "bg-amber-500/5" : ""}>
                            <TableCell>
                              {hasErrors ? (
                                <div className="flex items-center">
                                  <AlertTriangle className="h-4 w-4 text-amber-500" />
                                </div>
                              ) : (
                                <CheckCircle2 className="h-4 w-4 text-emerald-500" />
                              )}
                            </TableCell>
                            <TableCell className="font-medium">
                              <div>
                                {row.nome || "-"}
                                {rowErrors.find((e) => e.field === "nome") && (
                                  <p className="text-xs text-amber-600">
                                    {rowErrors.find((e) => e.field === "nome")?.message}
                                  </p>
                                )}
                              </div>
                            </TableCell>
                            <TableCell className="font-mono text-sm">
                              <div>
                                {row.cpf || "-"}
                                {rowErrors.find((e) => e.field === "cpf") && (
                                  <p className="text-xs text-amber-600">
                                    {rowErrors.find((e) => e.field === "cpf")?.message}
                                  </p>
                                )}
                              </div>
                            </TableCell>
                            <TableCell>{row.cargo || "-"}</TableCell>
                            <TableCell>
                              <div>
                                {row.data_admissao || "-"}
                                {rowErrors.find((e) => e.field === "data_admissao") && (
                                  <p className="text-xs text-amber-600">
                                    {rowErrors.find((e) => e.field === "data_admissao")?.message}
                                  </p>
                                )}
                              </div>
                            </TableCell>
                            <TableCell>
                              <div>
                                {row.salario_base || "-"}
                                {rowErrors.find((e) => e.field === "salario_base") && (
                                  <p className="text-xs text-amber-600">
                                    {rowErrors.find((e) => e.field === "salario_base")?.message}
                                  </p>
                                )}
                              </div>
                            </TableCell>
                          </TableRow>
                        );
                      })}
                    </TableBody>
                  </Table>
                ) : (
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead className="w-[50px]">Status</TableHead>
                        <TableHead>Razão Social</TableHead>
                        <TableHead>CNPJ</TableHead>
                        <TableHead>Responsável</TableHead>
                        <TableHead>Email</TableHead>
                        <TableHead>Função</TableHead>
                        <TableHead>Valor</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {standardRows.map((row, index) => {
                        const rowErrors = getRowErrors(index);
                        const hasErrors = rowErrors.length > 0;
                        
                        return (
                          <TableRow key={index} className={hasErrors ? "bg-amber-500/5" : ""}>
                            <TableCell>
                              {hasErrors ? (
                                <div className="flex items-center">
                                  <AlertTriangle className="h-4 w-4 text-amber-500" />
                                </div>
                              ) : (
                                <CheckCircle2 className="h-4 w-4 text-emerald-500" />
                              )}
                            </TableCell>
                            <TableCell className="font-medium">
                              <div>
                                {row.razao_social || "-"}
                                {rowErrors.find((e) => e.field === "razao_social") && (
                                  <p className="text-xs text-amber-600">
                                    {rowErrors.find((e) => e.field === "razao_social")?.message}
                                  </p>
                                )}
                              </div>
                            </TableCell>
                            <TableCell className="font-mono text-sm">
                              <div>
                                {row.cnpj || "-"}
                                {rowErrors.find((e) => e.field === "cnpj") && (
                                  <p className="text-xs text-amber-600">
                                    {rowErrors.find((e) => e.field === "cnpj")?.message}
                                  </p>
                                )}
                              </div>
                            </TableCell>
                            <TableCell>
                              <div>
                                {row.nome_responsavel || "-"}
                                {rowErrors.find((e) => e.field === "cpf") && (
                                  <p className="text-xs text-amber-600">
                                    {rowErrors.find((e) => e.field === "cpf")?.message}
                                  </p>
                                )}
                              </div>
                            </TableCell>
                            <TableCell>
                              <div>
                                {row.email || "-"}
                                {rowErrors.find((e) => e.field === "email") && (
                                  <p className="text-xs text-amber-600">
                                    {rowErrors.find((e) => e.field === "email")?.message}
                                  </p>
                                )}
                              </div>
                            </TableCell>
                            <TableCell>{row.funcao || "-"}</TableCell>
                            <TableCell>{row.valor_contrato || "-"}</TableCell>
                          </TableRow>
                        );
                      })}
                    </TableBody>
                  </Table>
                )}
              </ScrollArea>
            </div>
          )}

          {step === "importing" && (
            <div className="py-8 space-y-6">
              <div className="text-center">
                <Loader2 className="h-12 w-12 animate-spin mx-auto text-primary" />
                <p className="mt-4 text-lg font-medium">
                  Importando {importFormat === "dominio" ? "funcionários CLT" : "prestadores PJ"}...
                </p>
                <p className="text-sm text-muted-foreground">
                  Por favor, aguarde enquanto os dados são processados.
                </p>
              </div>
              <div className="max-w-md mx-auto">
                <Progress value={importProgress} className="h-2" />
                <p className="text-center text-sm text-muted-foreground mt-2">
                  {importProgress}% concluído
                </p>
              </div>
            </div>
          )}

          {step === "done" && (
            <div className="py-8 text-center space-y-6">
              <div className="flex justify-center">
                {importResults.failed === 0 ? (
                  <div className="rounded-full bg-green-500/10 p-4">
                    <CheckCircle2 className="h-12 w-12 text-green-500" />
                  </div>
                ) : (
                  <div className="rounded-full bg-yellow-500/10 p-4">
                    <AlertTriangle className="h-12 w-12 text-yellow-500" />
                  </div>
                )}
              </div>
              <div>
                <h3 className="text-xl font-semibold">Importação Concluída</h3>
                <p className="text-sm text-muted-foreground mt-1">
                  {importFormat === "dominio" ? "Funcionários CLT" : "Prestadores PJ"}
                </p>
                <div className="flex justify-center gap-6 mt-4">
                  <div className="text-center">
                    <p className="text-3xl font-bold text-green-600">{importResults.success}</p>
                    <p className="text-sm text-muted-foreground">Importados</p>
                  </div>
                  {importResults.failed > 0 && (
                    <div className="text-center">
                      <p className="text-3xl font-bold text-red-600">{importResults.failed}</p>
                      <p className="text-sm text-muted-foreground">Falhas</p>
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}
        </div>

        <DialogFooter>
          {step === "format" && (
            <>
              <Button variant="outline" onClick={handleClose}>
                Cancelar
              </Button>
              <Button onClick={() => setStep((importFormat === "dominio_texto" || importFormat === "fortes_texto") ? "paste_text" : "upload")}>
                Continuar
              </Button>
            </>
          )}
          {step === "upload" && (
            <>
              <Button variant="outline" onClick={() => setStep("format")}>
                <ArrowLeft className="h-4 w-4 mr-2" />
                Voltar
              </Button>
              <Button variant="outline" onClick={handleClose}>
                Cancelar
              </Button>
            </>
          )}
          {step === "paste_text" && (
            <>
              <Button variant="outline" onClick={() => setStep("format")}>
                <ArrowLeft className="h-4 w-4 mr-2" />
                Voltar
              </Button>
              <Button 
                onClick={() => handleProcessText()}
                disabled={!pastedText.trim() || isProcessing}
              >
                {isProcessing ? (
                  <>
                    <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                    Processando...
                  </>
                ) : (
                  "Processar Texto"
                )}
              </Button>
            </>
          )}
          {step === "preview" && (
            <>
              <Button variant="outline" onClick={() => setStep((importFormat === "dominio_texto" || importFormat === "fortes_texto") ? "paste_text" : "upload")}>
                <ArrowLeft className="h-4 w-4 mr-2" />
                Voltar
              </Button>
              <Button 
                onClick={handleImport} 
                disabled={rows.length === 0 || (invalidRowsCount > 0 && !forceImport && validRowsCount === 0)}
              >
                {invalidRowsCount > 0 && !forceImport 
                  ? `Importar ${validRowsCount} Registro${validRowsCount !== 1 ? "s" : ""} Válido${validRowsCount !== 1 ? "s" : ""}`
                  : `Importar ${rows.length} Registro${rows.length !== 1 ? "s" : ""}`
                }
              </Button>
            </>
          )}
          {step === "done" && (
            <Button onClick={handleClose}>Concluir</Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
