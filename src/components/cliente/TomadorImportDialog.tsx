import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useClient } from "@/contexts/ClientContext";
import { toast } from "sonner";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { ScrollArea } from "@/components/ui/scroll-area";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { 
  Upload, 
  FileSpreadsheet, 
  AlertCircle, 
  CheckCircle2,
  Loader2,
  AlertTriangle
} from "lucide-react";
import { Checkbox } from "@/components/ui/checkbox";
import {
  parseTomadoresFromFile,
  parseTomadorRow,
  TomadorValidationError,
  TomadorImportRow,
} from "@/lib/tomador-import-template";

interface TomadorImportDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function TomadorImportDialog({ open, onOpenChange }: TomadorImportDialogProps) {
  const { selectedCompany } = useClient();
  const queryClient = useQueryClient();
  const [file, setFile] = useState<File | null>(null);
  const [parsedData, setParsedData] = useState<Record<string, any>[]>([]);
  const [errors, setErrors] = useState<TomadorValidationError[]>([]);
  const [isParsing, setIsParsing] = useState(false);
  const [isImporting, setIsImporting] = useState(false);
  const [forceImport, setForceImport] = useState(false);

  const validRows = parsedData.filter((_, index) => {
    return !errors.some((e) => e.row === index + 2);
  });

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const selectedFile = e.target.files?.[0];
    if (!selectedFile) return;

    setFile(selectedFile);
    setIsParsing(true);
    setParsedData([]);
    setErrors([]);

    try {
      const result = await parseTomadoresFromFile(selectedFile);
      setParsedData(result.data);
      setErrors(result.errors);
    } catch (error) {
      toast.error("Erro ao ler arquivo. Verifique o formato.");
    } finally {
      setIsParsing(false);
    }
  };

  const importMutation = useMutation({
    mutationFn: async () => {
      if (!selectedCompany?.id) throw new Error("Empresa não selecionada");

      const tomadores: TomadorImportRow[] = validRows.map((row) => parseTomadorRow(row));
      let imported = 0;
      let skipped = 0;

      for (const tomador of tomadores) {
        // Verificar se já existe um tomador com mesmo CPF/CNPJ
        const { data: existing } = await supabase
          .from("tomadores")
          .select("id")
          .eq("company_id", selectedCompany.id)
          .eq("cpf_cnpj", tomador.cpf_cnpj)
          .maybeSingle();

        if (existing) {
          skipped++;
          continue;
        }

        const { error } = await supabase.from("tomadores").insert({
          company_id: selectedCompany.id,
          nome: tomador.nome,
          cpf_cnpj: tomador.cpf_cnpj,
          endereco_cep: tomador.endereco_cep || null,
          endereco_rua: tomador.endereco_rua || null,
          endereco_numero: tomador.endereco_numero || null,
          endereco_bairro: tomador.endereco_bairro || null,
          endereco_cidade: tomador.endereco_cidade || null,
          endereco_uf: tomador.endereco_uf || null,
          email: tomador.email || null,
          telefone: tomador.telefone || null,
          descricao_servico_padrao: tomador.descricao_servico_padrao || null,
          valor_servico_padrao: tomador.valor_servico_padrao || null,
          cnae_servico: tomador.cnae_servico || null,
          sub_cnae_servico: tomador.sub_cnae_servico || null,
          quantidade_servicos: tomador.quantidade_servicos || null,
          tipo_tributacao: tomador.tipo_tributacao || null,
          tipo_recolhimento: tomador.tipo_recolhimento || null,
          observacoes: tomador.observacoes || null,
          ativo: true,
          // Novos campos de tributação
          prestador_simples_nacional: tomador.prestador_simples_nacional ?? null,
          prestador_regime_tributario: tomador.prestador_regime_tributario || null,
          tomador_localizado: tomador.tomador_localizado || "brasil",
          local_prestacao_pais: tomador.local_prestacao_pais || null,
          local_prestacao_municipio: tomador.local_prestacao_municipio || null,
          local_prestacao_uf: tomador.local_prestacao_uf || null,
          possui_reducao_base: tomador.possui_reducao_base ?? false,
          reducao_tipo: tomador.reducao_tipo || null,
          reducao_valor: tomador.reducao_valor || null,
          tributacao_federal_codigo: tomador.tributacao_federal_codigo || null,
          retencao_pis_cofins_csll: tomador.retencao_pis_cofins_csll || null,
          aliquota_pis: tomador.aliquota_pis || null,
          aliquota_cofins: tomador.aliquota_cofins || null,
          aliquota_csll: tomador.aliquota_csll || null,
          issqn_suspenso: tomador.issqn_suspenso ?? false,
          issqn_retido_tomador: tomador.issqn_retido_tomador ?? false,
          issqn_beneficio_municipal: tomador.issqn_beneficio_municipal ?? false,
          aliquota_iss: tomador.aliquota_iss || null,
        });

        if (error) throw error;
        imported++;
      }

      return { imported, skipped };
    },
    onSuccess: ({ imported, skipped }) => {
      let message = `${imported} tomador(es) importado(s)`;
      if (skipped > 0) {
        message += `, ${skipped} ignorado(s) (CPF/CNPJ duplicado)`;
      }
      toast.success(message);
      queryClient.invalidateQueries({ queryKey: ["tomadores"] });
      queryClient.invalidateQueries({ queryKey: ["pdv-customers-unified"] });
      queryClient.invalidateQueries({ queryKey: ["customers"] });
      handleClose();
    },
    onError: (error) => {
      toast.error(error.message || "Erro ao importar tomadores");
    },
  });

  const handleImport = async () => {
    // If forceImport, try all rows; otherwise only valid ones
    const rowsToImport = forceImport ? parsedData : validRows;
    
    if (rowsToImport.length === 0) {
      toast.error("Nenhum registro para importar");
      return;
    }

    setIsImporting(true);
    try {
      await importMutation.mutateAsync();
    } finally {
      setIsImporting(false);
    }
  };

  const handleClose = () => {
    setFile(null);
    setParsedData([]);
    setErrors([]);
    setForceImport(false);
    onOpenChange(false);
  };

  const invalidRowsCount = parsedData.length - validRows.length;

  const getRowErrors = (rowIndex: number) => {
    return errors.filter((e) => e.row === rowIndex + 2);
  };

  return (
    <Dialog open={open} onOpenChange={handleClose}>
      <DialogContent className="max-w-4xl max-h-[90vh] overflow-hidden flex flex-col">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <FileSpreadsheet className="h-5 w-5 text-primary" />
            Importar Tomadores
          </DialogTitle>
        </DialogHeader>

        <div className="space-y-4 flex-1 overflow-hidden flex flex-col">
          {/* Upload */}
          <div>
            <Label htmlFor="file-upload">Selecione a planilha</Label>
            <div className="mt-2">
              <Input
                id="file-upload"
                type="file"
                accept=".xlsx,.xls,.csv"
                onChange={handleFileChange}
                disabled={isParsing || isImporting}
              />
            </div>
          </div>

          {/* Status */}
          {isParsing && (
            <div className="flex items-center gap-2 text-muted-foreground">
              <Loader2 className="h-4 w-4 animate-spin" />
              Processando arquivo...
            </div>
          )}

          {parsedData.length > 0 && (
            <div className="flex flex-wrap gap-2">
              <Badge variant="outline" className="flex items-center gap-1">
                <FileSpreadsheet className="h-3 w-3" />
                {parsedData.length} linha(s)
              </Badge>
              <Badge variant="secondary" className="flex items-center gap-1 bg-emerald-500/10 text-emerald-600 border-emerald-500/20">
                <CheckCircle2 className="h-3 w-3" />
                {validRows.length} válida(s)
              </Badge>
              {invalidRowsCount > 0 && (
                <Badge variant="secondary" className="flex items-center gap-1 bg-amber-500/10 text-amber-600 border-amber-500/20">
                  <AlertTriangle className="h-3 w-3" />
                  {invalidRowsCount} com avisos
                </Badge>
              )}
            </div>
          )}

          {invalidRowsCount > 0 && (
            <div className="p-3 bg-amber-500/10 border border-amber-500/20 rounded-lg">
              <div className="flex items-center gap-2">
                <Checkbox
                  id="force-import-tomador"
                  checked={forceImport}
                  onCheckedChange={(checked) => setForceImport(checked === true)}
                />
                <label
                  htmlFor="force-import-tomador"
                  className="text-sm font-medium text-amber-800 dark:text-amber-200 cursor-pointer"
                >
                  Importar mesmo assim (tentará importar todas as linhas)
                </label>
              </div>
            </div>
          )}

          {/* Tabela de Preview */}
          {parsedData.length > 0 && (
            <ScrollArea className="flex-1 border rounded-md">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="w-16">Status</TableHead>
                    <TableHead>Nome/Razão Social</TableHead>
                    <TableHead>CPF/CNPJ</TableHead>
                    <TableHead>Município/UF</TableHead>
                    <TableHead>E-mail</TableHead>
                    <TableHead className="text-right">Valor Padrão</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {parsedData.map((row, index) => {
                    const rowErrors = getRowErrors(index);
                    const hasError = rowErrors.length > 0;

                    return (
                      <TableRow
                        key={index}
                        className={hasError ? "bg-destructive/10" : ""}
                      >
                        <TableCell>
                          {hasError ? (
                            <AlertCircle className="h-4 w-4 text-destructive" />
                          ) : (
                            <CheckCircle2 className="h-4 w-4 text-green-600" />
                          )}
                        </TableCell>
                        <TableCell>
                          <div>
                            {row["Nome/Razão Social"] || "-"}
                            {rowErrors.find((e) => e.field === "Nome/Razão Social") && (
                              <p className="text-xs text-destructive">
                                {rowErrors.find((e) => e.field === "Nome/Razão Social")?.message}
                              </p>
                            )}
                          </div>
                        </TableCell>
                        <TableCell>
                          <div>
                            {row["CPF/CNPJ"] || "-"}
                            {rowErrors.find((e) => e.field === "CPF/CNPJ") && (
                              <p className="text-xs text-destructive">
                                {rowErrors.find((e) => e.field === "CPF/CNPJ")?.message}
                              </p>
                            )}
                          </div>
                        </TableCell>
                        <TableCell>
                          <div>
                            {row["Município"] ? `${row["Município"]}${row["UF"] ? `/${row["UF"]}` : ""}` : "-"}
                            {rowErrors.find((e) => e.field === "UF") && (
                              <p className="text-xs text-destructive">
                                {rowErrors.find((e) => e.field === "UF")?.message}
                              </p>
                            )}
                          </div>
                        </TableCell>
                        <TableCell>
                          <div>
                            {row["E-mail"] || "-"}
                            {rowErrors.find((e) => e.field === "E-mail") && (
                              <p className="text-xs text-destructive">
                                {rowErrors.find((e) => e.field === "E-mail")?.message}
                              </p>
                            )}
                          </div>
                        </TableCell>
                        <TableCell className="text-right">
                          <div>
                            {row["Valor do Serviço Padrão"] || "-"}
                            {rowErrors.find((e) => e.field === "Valor do Serviço Padrão") && (
                              <p className="text-xs text-destructive">
                                {rowErrors.find((e) => e.field === "Valor do Serviço Padrão")?.message}
                              </p>
                            )}
                          </div>
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </ScrollArea>
          )}

          <div className="flex gap-2 pt-4 border-t">
            <Button variant="outline" onClick={handleClose} className="flex-1">
              Cancelar
            </Button>
            <Button
              onClick={handleImport}
              disabled={(validRows.length === 0 && !forceImport) || isImporting}
              className="flex-1"
            >
              {isImporting ? (
                <>
                  <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                  Importando...
                </>
              ) : (
                <>
                  <Upload className="h-4 w-4 mr-2" />
                  {invalidRowsCount > 0 && !forceImport 
                    ? `Importar ${validRows.length} Válido(s)`
                    : `Importar ${parsedData.length} Tomador(es)`
                  }
                </>
              )}
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
