import { useState, useRef } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useClient } from "@/contexts/ClientContext";
import { useToast } from "@/hooks/use-toast";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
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
import { Progress } from "@/components/ui/progress";
import { 
  Upload, 
  Download, 
  FileSpreadsheet, 
  CheckCircle2, 
  AlertCircle,
  Loader2,
  AlertTriangle
} from "lucide-react";
import {
  generateProductTemplateXLSX,
  parseProductsFromFile,
  validateProductRow,
  parseProductRow,
  parseProductRowForUpdate,
  ProductImportRow,
  ProductValidationError,
} from "@/lib/product-import-template";

type ImportMode = "create_only" | "create_update" | "update_only";

interface ProductImportDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSuccess: () => void;
}

export function ProductImportDialog({
  open,
  onOpenChange,
  onSuccess,
}: ProductImportDialogProps) {
  const { selectedCompany } = useClient();
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [step, setStep] = useState<"upload" | "preview" | "importing" | "done">("upload");
  const [parsedData, setParsedData] = useState<ProductImportRow[]>([]);
  const [errors, setErrors] = useState<ProductValidationError[]>([]);
  const [importProgress, setImportProgress] = useState(0);
  const [importResults, setImportResults] = useState({ success: 0, updated: 0, failed: 0 });
  const [importErrors, setImportErrors] = useState<string[]>([]);
  const [forceImport, setForceImport] = useState(false);
  const [mode, setMode] = useState<ImportMode>("create_update");


  const handleDownloadTemplate = () => {
    const blob = generateProductTemplateXLSX();
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "template_produtos.xlsx";
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleFileSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    try {
      const data = await parseProductsFromFile(file);
      setParsedData(data);

      // Validate all rows
      const allErrors: ProductValidationError[] = [];
      data.forEach((row, index) => {
        const rowErrors = validateProductRow(row, index);
        allErrors.push(...rowErrors);
      });
      setErrors(allErrors);
      setStep("preview");
    } catch (error) {
      toast({
        title: "Erro ao ler arquivo",
        description: "Verifique se o arquivo está no formato correto.",
        variant: "destructive",
      });
    }

    // Reset input
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  };

  const handleImport = async () => {
    if (!selectedCompany?.id) return;

    setStep("importing");
    setImportProgress(0);
    setImportErrors([]);
    let created = 0;
    let updated = 0;
    let failed = 0;
    let skipped = 0;
    const failedMessages: string[] = [];

    // If forceImport, try all rows; otherwise only valid ones
    const rowsToImport = forceImport
      ? parsedData
      : parsedData.filter((_, i) => !errors.some((e) => e.row === i + 2));

    // Fetch ALL existing products (paginate to avoid 1000-row limit)
    type ExistingProduct = {
      id: string;
      name: string | null;
      sku: string | null;
      barcode: string | null;
      gtin: string | null;
      codigo_fiscal: string | null;
    };
    let existingProducts: ExistingProduct[] = [];
    let offset = 0;
    const pageSize = 1000;
    while (true) {
      const { data: batch } = await supabase
        .from("products")
        .select("id, name, sku, barcode, gtin, codigo_fiscal")
        .eq("company_id", selectedCompany.id)
        .range(offset, offset + pageSize - 1);
      if (!batch || batch.length === 0) break;
      existingProducts = existingProducts.concat(batch as ExistingProduct[]);
      if (batch.length < pageSize) break;
      offset += pageSize;
    }

    const norm = (v: any) => String(v ?? "").trim().toLowerCase();
    const byCodigoFiscal = new Map<string, string>();
    const bySku = new Map<string, string>();
    const byBarcode = new Map<string, string>();
    const byName = new Map<string, string>();
    for (const p of existingProducts) {
      if (p.codigo_fiscal) byCodigoFiscal.set(norm(p.codigo_fiscal), p.id);
      if (p.sku) bySku.set(norm(p.sku), p.id);
      if (p.barcode) byBarcode.set(norm(p.barcode), p.id);
      if (p.gtin) byBarcode.set(norm(p.gtin), p.id);
      if (p.name) byName.set(norm(p.name), p.id);
    }

    const findExistingId = (row: ProductImportRow): string | null => {
      if (row.codigo_fiscal && byCodigoFiscal.has(norm(row.codigo_fiscal)))
        return byCodigoFiscal.get(norm(row.codigo_fiscal))!;
      if (row.sku && bySku.has(norm(row.sku))) return bySku.get(norm(row.sku))!;
      if (row.codigo_barras && byBarcode.has(norm(row.codigo_barras)))
        return byBarcode.get(norm(row.codigo_barras))!;
      if (row.gtin && byBarcode.has(norm(row.gtin))) return byBarcode.get(norm(row.gtin))!;
      if (row.nome && byName.has(norm(row.nome))) return byName.get(norm(row.nome))!;
      return null;
    };

    for (let i = 0; i < rowsToImport.length; i++) {
      const row = rowsToImport[i];
      const label = row.nome || row.codigo_fiscal || row.sku || "";

      try {
        const existingId = findExistingId(row);

        if (existingId) {
          if (mode === "create_only") {
            skipped++;
            failedMessages.push(`Linha ${i + 2} (${label}): Produto já existe — ignorado (modo somente criar)`);
            setImportProgress(Math.round(((i + 1) / rowsToImport.length) * 100));
            continue;
          }
          const updateData = parseProductRowForUpdate(row);
          if (Object.keys(updateData).length === 0) {
            skipped++;
            setImportProgress(Math.round(((i + 1) / rowsToImport.length) * 100));
            continue;
          }
          const { error } = await supabase
            .from("products")
            .update(updateData as any)
            .eq("id", existingId)
            .eq("company_id", selectedCompany.id);
          if (error) throw error;
          updated++;
        } else {
          if (mode === "update_only") {
            skipped++;
            failedMessages.push(`Linha ${i + 2} (${label}): Produto não encontrado — ignorado (modo somente atualizar)`);
            setImportProgress(Math.round(((i + 1) / rowsToImport.length) * 100));
            continue;
          }
          const productData = {
            ...parseProductRow(row),
            company_id: selectedCompany.id,
          };
          const { data: inserted, error } = await supabase
            .from("products")
            .insert(productData)
            .select("id")
            .single();
          if (error) throw error;
          created++;
          // Evita duplicar o mesmo produto repetido dentro da própria planilha
          if (inserted?.id) {
            if (productData.codigo_fiscal) byCodigoFiscal.set(norm(productData.codigo_fiscal), inserted.id);
            if (productData.sku) bySku.set(norm(productData.sku), inserted.id);
            if (productData.barcode) byBarcode.set(norm(productData.barcode), inserted.id);
            if (productData.gtin) byBarcode.set(norm(productData.gtin), inserted.id);
            if (productData.name) byName.set(norm(productData.name), inserted.id);
          }
        }
      } catch (error: any) {
        failed++;
        const msg = error?.message || String(error);
        failedMessages.push(`Linha ${i + 2} (${label}): ${msg}`);
        console.error(`Import error row ${i + 2}:`, error);
      }

      setImportProgress(Math.round(((i + 1) / rowsToImport.length) * 100));
    }

    setImportResults({ success: created, updated, failed: failed + skipped });
    setImportErrors(failedMessages);
    setStep("done");
    queryClient.invalidateQueries({ queryKey: ["pdv-all-products"] });
    queryClient.invalidateQueries({ queryKey: ["pdv-products"] });
  };

  const handleClose = () => {
    const hadChanges = importResults.success > 0 || importResults.updated > 0;
    setStep("upload");
    setParsedData([]);
    setErrors([]);
    setForceImport(false);
    setImportProgress(0);
    setImportResults({ success: 0, updated: 0, failed: 0 });
    setImportErrors([]);
    onOpenChange(false);
    if (hadChanges) {
      onSuccess();
    }
  };


  const invalidRowsCount = errors.length > 0 ? parsedData.filter((_, i) => errors.some((e) => e.row === i + 2)).length : 0;

  const validRows = parsedData.filter((_, i) => {
    return !errors.some((e) => e.row === i + 2);
  });

  return (
    <Dialog open={open} onOpenChange={handleClose}>
      <DialogContent className="max-w-3xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Importar / Atualizar Produtos</DialogTitle>
          <DialogDescription>
            Use a mesma planilha Excel/CSV para cadastrar novos produtos e atualizar os existentes
          </DialogDescription>
        </DialogHeader>

        {step === "upload" && (
          <div className="space-y-6">
            <div className="grid gap-4 sm:grid-cols-2">
              <div
                className="border-2 border-dashed rounded-lg p-6 text-center hover:bg-muted/50 cursor-pointer transition-colors"
                onClick={() => fileInputRef.current?.click()}
              >
                <Upload className="h-10 w-10 mx-auto text-muted-foreground mb-3" />
                <p className="font-medium">Carregar Planilha</p>
                <p className="text-sm text-muted-foreground">
                  Clique ou arraste um arquivo .xlsx ou .csv
                </p>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".xlsx,.xls,.csv"
                  className="hidden"
                  onChange={handleFileSelect}
                />
              </div>

              <div
                className="border-2 border-dashed rounded-lg p-6 text-center hover:bg-muted/50 cursor-pointer transition-colors"
                onClick={handleDownloadTemplate}
              >
                <Download className="h-10 w-10 mx-auto text-muted-foreground mb-3" />
                <p className="font-medium">Baixar Template</p>
                <p className="text-sm text-muted-foreground">
                  Modelo com listas de opções fiscais
                </p>
              </div>
            </div>

            <div className="p-4 bg-muted/50 rounded-lg space-y-3">
              <h4 className="font-medium flex items-center gap-2">
                <FileSpreadsheet className="h-4 w-4" />
                Modo da planilha
              </h4>
              <div className="grid gap-2 sm:grid-cols-3">
                {[
                  { v: "create_only", t: "Somente criar", d: "Ignora produtos já existentes" },
                  { v: "create_update", t: "Criar e atualizar", d: "Cria novos e atualiza existentes" },
                  { v: "update_only", t: "Somente atualizar", d: "Não cria produtos novos" },
                ].map((o) => (
                  <button
                    key={o.v}
                    type="button"
                    onClick={() => setMode(o.v as ImportMode)}
                    className={`text-left rounded-lg border p-3 transition-colors ${
                      mode === o.v ? "border-primary bg-primary/10" : "hover:bg-muted"
                    }`}
                  >
                    <p className="text-sm font-medium">{o.t}</p>
                    <p className="text-xs text-muted-foreground">{o.d}</p>
                  </button>
                ))}
              </div>
              <ul className="text-sm text-muted-foreground space-y-1 pt-1">
                <li>• A planilha contém 3 abas: Produtos, Listas e Instruções</li>
                <li>• A mesma planilha serve para cadastrar e para atualizar produtos</li>
                <li>• Identificação do produto: código fiscal → SKU → código de barras/GTIN → nome</li>
                <li>• Ao atualizar, células vazias não apagam os dados já existentes</li>
                <li>• Campo obrigatório ao criar: nome do produto</li>
                <li>• Valores numéricos devem usar ponto como decimal</li>
              </ul>
            </div>

          </div>
        )}

        {step === "preview" && (
          <div className="space-y-4">
            <div className="flex items-center gap-4 flex-wrap">
              <Badge variant="outline">
                {parsedData.length} produtos encontrados
              </Badge>
              {errors.length > 0 && (
                <Badge variant="secondary" className="bg-amber-500/10 text-amber-600 border-amber-500/20">
                  <AlertTriangle className="h-3 w-3 mr-1" />
                  {invalidRowsCount} com avisos
                </Badge>
              )}
              <Badge variant="secondary" className="bg-emerald-500/10 text-emerald-600 border-emerald-500/20">
                <CheckCircle2 className="h-3 w-3 mr-1" />
                {validRows.length} válidos
              </Badge>
            </div>

            {errors.length > 0 && (
              <div className="p-3 bg-amber-500/10 border border-amber-500/20 rounded-lg">
                <div className="flex items-start gap-2">
                  <AlertTriangle className="h-4 w-4 text-amber-600 mt-0.5 shrink-0" />
                  <div className="flex-1">
                    <p className="text-sm font-medium text-amber-800 dark:text-amber-200">
                      Foram encontrados {errors.length} aviso(s) de validação
                    </p>
                    <ul className="text-xs text-amber-700 dark:text-amber-300 mt-1 space-y-0.5 max-h-20 overflow-y-auto">
                      {errors.slice(0, 5).map((err, i) => (
                        <li key={i}>Linha {err.row}: {err.field} - {err.message}</li>
                      ))}
                      {errors.length > 5 && (
                        <li className="text-muted-foreground">... e mais {errors.length - 5} avisos</li>
                      )}
                    </ul>
                  </div>
                </div>
                <div className="flex items-center gap-2 mt-3 pt-3 border-t border-amber-500/20">
                  <Checkbox
                    id="force-import-product"
                    checked={forceImport}
                    onCheckedChange={(checked) => setForceImport(checked === true)}
                  />
                  <label
                    htmlFor="force-import-product"
                    className="text-sm font-medium text-amber-800 dark:text-amber-200 cursor-pointer"
                  >
                    Importar mesmo assim (tentará importar todas as linhas)
                  </label>
                </div>
              </div>
            )}

            <div className="max-h-52 overflow-auto border rounded-lg">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Status</TableHead>
                    <TableHead>Nome</TableHead>
                    <TableHead>SKU</TableHead>
                    <TableHead>Preço</TableHead>
                    <TableHead>Estoque</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {parsedData.slice(0, 20).map((row, i) => {
                    const rowErrors = errors.filter((e) => e.row === i + 2);
                    return (
                      <TableRow key={i} className={rowErrors.length > 0 ? "bg-amber-500/5" : ""}>
                        <TableCell>
                          {rowErrors.length > 0 ? (
                            <AlertTriangle className="h-4 w-4 text-amber-500" />
                          ) : (
                            <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                          )}
                        </TableCell>
                        <TableCell className="font-medium">{row.nome || "-"}</TableCell>
                        <TableCell>{row.sku || "-"}</TableCell>
                        <TableCell>R$ {Number(row.preco_venda || 0).toFixed(2)}</TableCell>
                        <TableCell>{row.estoque || 0}</TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
              {parsedData.length > 20 && (
                <p className="text-sm text-muted-foreground text-center py-2">
                  ... e mais {parsedData.length - 20} produtos
                </p>
              )}
            </div>

            <div className="flex justify-end gap-3">
              <Button variant="outline" onClick={() => setStep("upload")}>
                Voltar
              </Button>
              <Button
                onClick={handleImport}
                disabled={parsedData.length === 0 || (errors.length > 0 && !forceImport && validRows.length === 0)}
              >
                {mode === "update_only" ? "Atualizar" : "Processar"}{" "}
                {errors.length > 0 && !forceImport ? validRows.length : parsedData.length} linha
                {(errors.length > 0 && !forceImport ? validRows.length : parsedData.length) !== 1 ? "s" : ""}
              </Button>

            </div>
          </div>
        )}

        {step === "importing" && (
          <div className="py-8 text-center space-y-4">
            <Loader2 className="h-12 w-12 mx-auto animate-spin text-primary" />
            <div>
              <p className="font-medium">Importando produtos...</p>
              <p className="text-sm text-muted-foreground">
                {importProgress}% concluído
              </p>
            </div>
            <Progress value={importProgress} className="w-full max-w-md mx-auto" />
          </div>
        )}

        {step === "done" && (
          <div className="py-8 text-center space-y-4">
            <CheckCircle2 className="h-12 w-12 mx-auto text-green-600" />
            <div>
              <p className="font-medium text-lg">Importação Concluída!</p>
              <div className="flex justify-center gap-4 mt-2 flex-wrap">
                <Badge className="bg-green-100 text-green-800">
                  {importResults.success} criados
                </Badge>
                <Badge className="bg-blue-100 text-blue-800">
                  {importResults.updated} atualizados
                </Badge>

                {importResults.failed > 0 && (
                  <Badge variant="destructive">
                    {importResults.failed} com erro
                  </Badge>
                )}
              </div>
            </div>
            {importErrors.length > 0 && (
              <div className="text-left max-w-lg mx-auto mt-4 p-3 rounded-md bg-destructive/10 border border-destructive/20 max-h-40 overflow-y-auto">
                <p className="text-sm font-medium text-destructive mb-2">Detalhes dos erros:</p>
                {importErrors.map((err, i) => (
                  <p key={i} className="text-xs text-destructive/80 mb-1">• {err}</p>
                ))}
              </div>
            )}
            <Button onClick={handleClose}>Fechar</Button>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
