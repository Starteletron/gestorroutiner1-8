import { useEffect, useMemo, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import * as XLSX from "xlsx";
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
import {
  Upload,
  Download,
  FileSpreadsheet,
  CheckCircle2,
  AlertCircle,
  Copy,
  ArrowUpCircle,
  ArrowDownCircle,
  Loader2,
} from "lucide-react";
import {
  downloadImportTemplate,
  fetchImportLists,
  normalizeKey,
  type ImportLists,
} from "./transacoesImportTemplate";

interface TransacoesImportDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  companyId: string;
  competencia: string;
  onSuccess: () => void;
}

interface ParsedRow {
  linha: number;
  tipo: "receita" | "despesa";
  descricao: string;
  valor: number;
  data_vencimento: string;
  data_pagamento: string | null;
  status: "pago" | "pendente";
  categoria_id: string | null;
  categoria_label: string;
  cost_center_id: string | null;
  centro_label: string;
  bank_account_id: string | null;
  member_id: string | null;
  numero_nota: string | null;
  sem_documento_fiscal: boolean;
  observacao: string;
  codigo_extrato: string;
  errors: string[];
  duplicated: boolean;
  selected: boolean;
}

type Step = "upload" | "preview" | "importing" | "done";

const formatCurrency = (value: number) =>
  new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(value);

const COLUMN_ALIASES: Record<string, string> = {
  tipo: "tipo",
  descricao: "descricao",
  descricaodolancamento: "descricao",
  valor: "valor",
  datadevencimento: "data_vencimento",
  datavencimento: "data_vencimento",
  data_vencimento: "data_vencimento",
  vencimento: "data_vencimento",
  status: "status",
  datadepagamento: "data_pagamento",
  data_pagamento: "data_pagamento",
  pagamento: "data_pagamento",
  categoria: "categoria",
  centrodecusto: "centro_custo",
  centro_custo: "centro_custo",
  contabancaria: "conta_bancaria",
  conta_bancaria: "conta_bancaria",
  colaboradorvendedor: "colaborador",
  colaborador: "colaborador",
  vendedor: "colaborador",
  numerodanota: "numero_nota",
  numero_nota: "numero_nota",
  semdocumentofiscal: "sem_documento_fiscal",
  sem_documento_fiscal: "sem_documento_fiscal",
  codigodoextrato: "codigo_extrato",
  codigodolancamento: "codigo_extrato",
  codigo_lancamento: "codigo_extrato",
  codigo: "codigo_extrato",
  codigo_extrato: "codigo_extrato",
  observacao: "observacao",
  observacoes: "observacao",
};

const canonicalHeader = (raw: unknown) => {
  const key = normalizeKey(raw).replace(/\*/g, "").replace(/[^a-z0-9_]/g, "");
  return COLUMN_ALIASES[key] || key;
};

const parseValue = (value: unknown): number => {
  if (typeof value === "number") return value;
  if (value === null || value === undefined) return 0;
  let str = String(value).replace(/[R$\s]/gi, "").trim();
  if (!str) return 0;
  const hasComma = str.includes(",");
  const hasDot = str.includes(".");
  if (hasComma && hasDot) {
    // último separador manda
    if (str.lastIndexOf(",") > str.lastIndexOf(".")) {
      str = str.replace(/\./g, "").replace(",", ".");
    } else {
      str = str.replace(/,/g, "");
    }
  } else if (hasComma) {
    str = str.replace(/\./g, "").replace(",", ".");
  } else if (hasDot) {
    const parts = str.split(".");
    // 1.234 (milhar) vs 1500.00 (decimal)
    if (parts.length > 2 || (parts[1] && parts[1].length === 3)) {
      str = parts.join("");
    }
  }
  const parsed = parseFloat(str);
  return Number.isFinite(parsed) ? parsed : 0;
};

const parseDate = (value: unknown): string => {
  if (value === null || value === undefined || value === "") return "";
  if (value instanceof Date && !isNaN(value.getTime())) {
    return `${value.getFullYear()}-${String(value.getMonth() + 1).padStart(2, "0")}-${String(
      value.getDate()
    ).padStart(2, "0")}`;
  }
  if (typeof value === "number") {
    const date = XLSX.SSF.parse_date_code(value);
    if (!date) return "";
    return `${date.y}-${String(date.m).padStart(2, "0")}-${String(date.d).padStart(2, "0")}`;
  }
  const str = String(value).trim();
  const br = str.match(/^(\d{1,2})\/(\d{1,2})\/(\d{2,4})$/);
  if (br) {
    const year = br[3].length === 2 ? `20${br[3]}` : br[3];
    return `${year}-${br[2].padStart(2, "0")}-${br[1].padStart(2, "0")}`;
  }
  if (/^\d{4}-\d{2}-\d{2}$/.test(str)) return str;
  return "";
};

export default function TransacoesImportDialog({
  open,
  onOpenChange,
  companyId,
  competencia,
  onSuccess,
}: TransacoesImportDialogProps) {
  const queryClient = useQueryClient();
  const [step, setStep] = useState<Step>("upload");
  const [rows, setRows] = useState<ParsedRow[]>([]);
  const [importProgress, setImportProgress] = useState({ current: 0, total: 0 });
  const [importResults, setImportResults] = useState({ success: 0, errors: 0 });
  const [forceImport, setForceImport] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [parsing, setParsing] = useState(false);
  const [lists, setLists] = useState<ImportLists | null>(null);
  const [failedLines, setFailedLines] = useState<string[]>([]);

  useEffect(() => {
    if (!open || !companyId) return;
    fetchImportLists(companyId).then(setLists).catch(() => setLists(null));
  }, [open, companyId]);

  const resetDialog = () => {
    setStep("upload");
    setRows([]);
    setImportProgress({ current: 0, total: 0 });
    setImportResults({ success: 0, errors: 0 });
    setForceImport(false);
    setFailedLines([]);
  };

  const handleClose = () => {
    const imported = importResults.success;
    resetDialog();
    onOpenChange(false);
    if (imported > 0) onSuccess();
  };

  const handleDownloadTemplate = async () => {
    if (!companyId) return;
    setDownloading(true);
    try {
      await downloadImportTemplate(companyId);
      toast.success("Modelo baixado com listas da empresa!");
    } catch (err) {
      console.error(err);
      toast.error("Erro ao gerar o modelo");
    } finally {
      setDownloading(false);
    }
  };

  const buildIndex = (items: { id: string; label: string }[]) => {
    const map = new Map<string, string>();
    items.forEach((item) => {
      map.set(normalizeKey(item.label), item.id);
      // também aceita só o nome quando o label tem "código - nome"
      const parts = item.label.split(" - ");
      if (parts.length > 1) map.set(normalizeKey(parts.slice(1).join(" - ")), item.id);
    });
    return map;
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    if (!companyId) {
      toast.error("Selecione uma empresa antes de importar");
      return;
    }

    setParsing(true);
    try {
      const currentLists = lists ?? (await fetchImportLists(companyId));
      if (!lists) setLists(currentLists);

      const buffer = await file.arrayBuffer();
      const workbook = XLSX.read(new Uint8Array(buffer), { type: "array", cellDates: true });
      const sheetName =
        workbook.SheetNames.find((n) => normalizeKey(n).startsWith("lancamento")) ||
        workbook.SheetNames[0];
      const worksheet = workbook.Sheets[sheetName];
      if (!worksheet) {
        toast.error("Não foi possível ler a planilha");
        return;
      }

      const matrix = XLSX.utils.sheet_to_json<any[]>(worksheet, {
        header: 1,
        raw: true,
        defval: "",
        blankrows: false,
      });
      if (matrix.length < 2) {
        toast.error("Arquivo vazio ou sem linhas de dados");
        return;
      }

      const headers = (matrix[0] || []).map(canonicalHeader);
      const dataRows = matrix.slice(1);

      const { data: existingTransactions } = await supabase
        .from("company_financial_transactions")
        .select("codigo_extrato")
        .eq("company_id", companyId)
        .not("codigo_extrato", "is", null)
        .neq("codigo_extrato", "");
      const existingCodes = new Set(
        (existingTransactions || []).map((t: any) => normalizeKey(t.codigo_extrato))
      );

      const categoriaIndex = buildIndex(currentLists.categorias);
      const centroIndex = buildIndex(currentLists.centrosCusto);
      const contaIndex = buildIndex(currentLists.contasBancarias);
      const colaboradorIndex = buildIndex(currentLists.colaboradores);

      const seenCodes = new Set<string>();
      const parsed: ParsedRow[] = [];

      dataRows.forEach((cells, i) => {
        const get = (key: string) => {
          const idx = headers.indexOf(key);
          return idx >= 0 ? cells[idx] : "";
        };
        const isEmpty = (cells || []).every(
          (c) => c === "" || c === null || c === undefined
        );
        if (isEmpty) return;

        const errors: string[] = [];
        const linha = i + 2;

        const tipoRaw = normalizeKey(get("tipo"));
        if (tipoRaw !== "receita" && tipoRaw !== "despesa") {
          errors.push("Tipo deve ser 'Receita' ou 'Despesa'");
        }

        const descricao = String(get("descricao") ?? "").trim();
        if (!descricao) errors.push("Descrição é obrigatória");

        const valor = parseValue(get("valor"));
        if (!(valor > 0)) errors.push("Valor deve ser maior que zero");

        const data_vencimento = parseDate(get("data_vencimento"));
        if (!data_vencimento) errors.push("Data de vencimento inválida");

        const data_pagamento = parseDate(get("data_pagamento")) || null;

        const statusRaw = normalizeKey(get("status"));
        let status: "pago" | "pendente" = "pendente";
        if (statusRaw === "pago") status = "pago";
        else if (statusRaw && statusRaw !== "pendente") {
          errors.push("Status deve ser 'Pago' ou 'Pendente'");
        }

        const resolve = (
          raw: unknown,
          index: Map<string, string>,
          label: string
        ): string | null => {
          const value = String(raw ?? "").trim();
          if (!value) return null;
          const found = index.get(normalizeKey(value));
          if (!found) {
            errors.push(`${label} "${value}" não cadastrado(a)`);
            return null;
          }
          return found;
        };

        const categoria_label = String(get("categoria") ?? "").trim();
        const centro_label = String(get("centro_custo") ?? "").trim();
        const categoria_id = resolve(categoria_label, categoriaIndex, "Categoria");
        const cost_center_id = resolve(centro_label, centroIndex, "Centro de custo");
        const bank_account_id = resolve(get("conta_bancaria"), contaIndex, "Conta bancária");
        const member_id = resolve(get("colaborador"), colaboradorIndex, "Colaborador");

        const semDocRaw = normalizeKey(get("sem_documento_fiscal"));
        const sem_documento_fiscal = semDocRaw === "sim" || semDocRaw === "true" || semDocRaw === "1";

        const codigo_extrato = String(get("codigo_extrato") ?? "").trim();
        const codeKey = normalizeKey(codigo_extrato);
        let duplicated = false;
        if (codeKey) {
          if (existingCodes.has(codeKey)) duplicated = true;
          if (seenCodes.has(codeKey)) duplicated = true;
          seenCodes.add(codeKey);
        }

        parsed.push({
          linha,
          tipo: tipoRaw === "receita" ? "receita" : "despesa",
          descricao,
          valor,
          data_vencimento,
          data_pagamento,
          status,
          categoria_id,
          categoria_label,
          cost_center_id,
          centro_label,
          bank_account_id,
          member_id,
          numero_nota: String(get("numero_nota") ?? "").trim() || null,
          sem_documento_fiscal,
          observacao: String(get("observacao") ?? "").trim(),
          codigo_extrato,
          errors,
          duplicated,
          selected: errors.length === 0 && !duplicated,
        });
      });

      if (parsed.length === 0) {
        toast.error("Nenhuma linha de dados encontrada");
        return;
      }

      setRows(parsed);
      setStep("preview");
    } catch (error) {
      console.error("Erro ao ler arquivo:", error);
      toast.error("Erro ao ler arquivo");
    } finally {
      setParsing(false);
    }
  };

  const toggleRow = (index: number) => {
    setRows((prev) =>
      prev.map((row, i) => (i === index ? { ...row, selected: !row.selected } : row))
    );
  };

  const toggleAll = (selected: boolean) => {
    setRows((prev) =>
      prev.map((row) => ({
        ...row,
        selected: selected && (forceImport || (row.errors.length === 0 && !row.duplicated)),
      }))
    );
  };

  const handleImport = async () => {
    const selectedRows = rows.filter((row) => row.selected);
    if (selectedRows.length === 0) {
      toast.error("Selecione pelo menos um lançamento");
      return;
    }

    setStep("importing");
    setImportProgress({ current: 0, total: selectedRows.length });

    let success = 0;
    let errors = 0;
    const failures: string[] = [];
    const CHUNK = 50;

    for (let i = 0; i < selectedRows.length; i += CHUNK) {
      const chunk = selectedRows.slice(i, i + CHUNK);
      const payload = chunk.map((row) => ({
        company_id: companyId,
        tipo: row.tipo,
        origem: "manual",
        descricao: row.descricao,
        valor: row.valor,
        data_vencimento: row.data_vencimento || null,
        competencia: row.data_vencimento ? row.data_vencimento.slice(0, 7) : competencia,
        categoria_id: row.categoria_id,
        cost_center_id: row.cost_center_id,
        bank_account_id: row.bank_account_id,
        member_id: row.member_id,
        numero_nota: row.numero_nota,
        sem_documento_fiscal: row.sem_documento_fiscal,
        data_pagamento: row.status === "pago" ? row.data_pagamento || row.data_vencimento : row.data_pagamento,
        observacao: row.observacao || null,
        codigo_extrato: row.codigo_extrato || null,
        status: row.status,
      }));

      const { error } = await supabase.from("company_financial_transactions").insert(payload);

      if (error) {
        // tenta linha a linha para identificar as que falharam
        for (const [idx, single] of payload.entries()) {
          const { error: singleError } = await supabase
            .from("company_financial_transactions")
            .insert(single);
          if (singleError) {
            errors++;
            failures.push(`Linha ${chunk[idx].linha}: ${singleError.message}`);
          } else {
            success++;
          }
        }
      } else {
        success += chunk.length;
      }

      setImportProgress({ current: Math.min(i + CHUNK, selectedRows.length), total: selectedRows.length });
    }

    setImportResults({ success, errors });
    setFailedLines(failures.slice(0, 20));
    queryClient.invalidateQueries({ queryKey: ["financial-transactions", companyId] });
    setStep("done");
  };

  const validCount = useMemo(
    () => rows.filter((r) => r.errors.length === 0 && !r.duplicated).length,
    [rows]
  );
  const duplicatedCount = useMemo(() => rows.filter((r) => r.duplicated).length, [rows]);
  const errorCount = useMemo(() => rows.filter((r) => r.errors.length > 0).length, [rows]);
  const selectedCount = rows.filter((r) => r.selected).length;

  return (
    <Dialog open={open} onOpenChange={handleClose}>
      <DialogContent className="max-w-6xl max-h-[90vh]">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <FileSpreadsheet className="h-5 w-5" />
            Importar Lançamentos
          </DialogTitle>
        </DialogHeader>

        {step === "upload" && (
          <div className="space-y-6">
            <div className="border-2 border-dashed rounded-lg p-8 text-center">
              <Upload className="h-12 w-12 mx-auto text-muted-foreground mb-4" />
              <p className="text-lg font-medium mb-2">
                Selecione a planilha preenchida
              </p>
              <p className="text-sm text-muted-foreground mb-4">
                Formatos aceitos: Excel (.xlsx, .xls) ou CSV
              </p>
              <div className="flex justify-center gap-4">
                <Label htmlFor="file-upload" className="cursor-pointer">
                  <Input
                    id="file-upload"
                    type="file"
                    accept=".xlsx,.xls,.csv"
                    onChange={handleFileUpload}
                    className="hidden"
                    disabled={parsing}
                  />
                  <Button asChild disabled={parsing}>
                    <span>
                      {parsing ? (
                        <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                      ) : (
                        <Upload className="h-4 w-4 mr-2" />
                      )}
                      Selecionar Arquivo
                    </span>
                  </Button>
                </Label>
                <Button variant="outline" onClick={handleDownloadTemplate} disabled={downloading}>
                  {downloading ? (
                    <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                  ) : (
                    <Download className="h-4 w-4 mr-2" />
                  )}
                  Baixar Modelo
                </Button>
              </div>
            </div>

            <div className="bg-muted/50 rounded-lg p-4">
              <h4 className="font-medium mb-2">Como funciona:</h4>
              <ul className="text-sm text-muted-foreground space-y-1">
                <li>• O modelo já vem com <strong>listas suspensas</strong> das categorias, centros de custo, contas bancárias e colaboradores cadastrados nesta empresa.</li>
                <li>• Obrigatórios: <strong>Tipo</strong>, <strong>Descrição</strong>, <strong>Valor</strong> e <strong>Data de vencimento</strong>.</li>
                <li>• A competência de cada lançamento é definida pela data de vencimento.</li>
                <li>• Códigos de extrato já existentes são marcados como <strong>duplicados</strong> e não são importados automaticamente.</li>
              </ul>
              {lists && (
                <p className="text-xs text-muted-foreground mt-3">
                  Listas carregadas: {lists.categorias.length} categorias · {lists.centrosCusto.length} centros de custo ·{" "}
                  {lists.contasBancarias.length} contas · {lists.colaboradores.length} colaboradores
                </p>
              )}
            </div>
          </div>
        )}

        {step === "preview" && (
          <div className="space-y-4">
            <div className="flex items-center justify-between flex-wrap gap-2">
              <div className="flex items-center gap-2 flex-wrap">
                <Badge variant="outline" className="text-sm">
                  {rows.length} linhas
                </Badge>
                <Badge variant="outline" className="bg-green-50 text-green-700">
                  {validCount} válidos
                </Badge>
                {duplicatedCount > 0 && (
                  <Badge variant="outline" className="bg-amber-50 text-amber-700">
                    {duplicatedCount} duplicados
                  </Badge>
                )}
                {errorCount > 0 && (
                  <Badge variant="outline" className="bg-red-50 text-red-700">
                    {errorCount} com erros
                  </Badge>
                )}
              </div>
              <div className="flex items-center gap-2">
                <Checkbox
                  id="force-import"
                  checked={forceImport}
                  onCheckedChange={(checked) => setForceImport(!!checked)}
                />
                <Label htmlFor="force-import" className="text-sm cursor-pointer">
                  Permitir importar duplicados/linhas com erro
                </Label>
              </div>
            </div>

            <ScrollArea className="h-[420px] border rounded-md">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="w-10">
                      <Checkbox
                        checked={rows.length > 0 && selectedCount === rows.length}
                        onCheckedChange={(checked) => toggleAll(!!checked)}
                      />
                    </TableHead>
                    <TableHead className="w-12">#</TableHead>
                    <TableHead>Tipo</TableHead>
                    <TableHead>Descrição</TableHead>
                    <TableHead>Categoria</TableHead>
                    <TableHead>Centro de custo</TableHead>
                    <TableHead className="text-right">Valor</TableHead>
                    <TableHead>Vencimento</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Situação</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {rows.map((row, index) => (
                    <TableRow
                      key={index}
                      className={
                        row.errors.length > 0
                          ? "bg-red-50/50"
                          : row.duplicated
                          ? "bg-amber-50/50"
                          : ""
                      }
                    >
                      <TableCell>
                        <Checkbox
                          checked={row.selected}
                          onCheckedChange={() => toggleRow(index)}
                          disabled={(row.errors.length > 0 || row.duplicated) && !forceImport}
                        />
                      </TableCell>
                      <TableCell className="text-xs text-muted-foreground">{row.linha}</TableCell>
                      <TableCell>
                        {row.tipo === "receita" ? (
                          <ArrowUpCircle className="h-5 w-5 text-green-500" />
                        ) : (
                          <ArrowDownCircle className="h-5 w-5 text-red-500" />
                        )}
                      </TableCell>
                      <TableCell className="max-w-[200px] truncate">{row.descricao || "-"}</TableCell>
                      <TableCell className="max-w-[150px] truncate text-xs">
                        {row.categoria_label || "-"}
                      </TableCell>
                      <TableCell className="max-w-[150px] truncate text-xs">
                        {row.centro_label || "-"}
                      </TableCell>
                      <TableCell
                        className={`text-right font-medium ${
                          row.tipo === "receita" ? "text-green-600" : "text-red-600"
                        }`}
                      >
                        {formatCurrency(row.valor)}
                      </TableCell>
                      <TableCell className="text-xs">{row.data_vencimento || "-"}</TableCell>
                      <TableCell className="text-xs capitalize">{row.status}</TableCell>
                      <TableCell>
                        {row.errors.length > 0 ? (
                          <div className="flex items-center gap-1 text-red-600">
                            <AlertCircle className="h-4 w-4 shrink-0" />
                            <span className="text-xs">{row.errors.join(" · ")}</span>
                          </div>
                        ) : row.duplicated ? (
                          <div className="flex items-center gap-1 text-amber-600">
                            <Copy className="h-4 w-4 shrink-0" />
                            <span className="text-xs">Código já existente</span>
                          </div>
                        ) : (
                          <div className="flex items-center gap-1 text-green-600">
                            <CheckCircle2 className="h-4 w-4" />
                            <span className="text-xs">Válido</span>
                          </div>
                        )}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </ScrollArea>

            <div className="flex justify-between pt-2">
              <Button variant="outline" onClick={resetDialog}>
                Voltar
              </Button>
              <Button onClick={handleImport} disabled={selectedCount === 0}>
                Importar {selectedCount} lançamentos
              </Button>
            </div>
          </div>
        )}

        {step === "importing" && (
          <div className="py-8 space-y-4 text-center">
            <FileSpreadsheet className="h-12 w-12 mx-auto text-primary animate-pulse" />
            <p className="text-lg font-medium">Importando lançamentos...</p>
            <Progress
              value={
                importProgress.total
                  ? (importProgress.current / importProgress.total) * 100
                  : 0
              }
              className="w-full"
            />
            <p className="text-sm text-muted-foreground">
              {importProgress.current} de {importProgress.total}
            </p>
          </div>
        )}

        {step === "done" && (
          <div className="py-8 space-y-4 text-center">
            <CheckCircle2 className="h-12 w-12 mx-auto text-green-500" />
            <p className="text-lg font-medium">Importação concluída!</p>
            <div className="flex justify-center gap-4">
              <Badge variant="outline" className="bg-green-50 text-green-700">
                {importResults.success} importados
              </Badge>
              {importResults.errors > 0 && (
                <Badge variant="outline" className="bg-red-50 text-red-700">
                  {importResults.errors} com erro
                </Badge>
              )}
            </div>
            {failedLines.length > 0 && (
              <ScrollArea className="max-h-32 text-left border rounded-md p-3">
                <ul className="text-xs text-red-600 space-y-1">
                  {failedLines.map((line, i) => (
                    <li key={i}>{line}</li>
                  ))}
                </ul>
              </ScrollArea>
            )}
            <Button onClick={handleClose} className="mt-4">
              Fechar
            </Button>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
