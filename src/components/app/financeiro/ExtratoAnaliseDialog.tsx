import { useState, useCallback } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { format } from "date-fns";
import * as XLSX from "xlsx";
import {
  Upload,
  FileSpreadsheet,
  FileText,
  Loader2,
  CheckCircle2,
  AlertCircle,
  Sparkles,
  X,
  ChevronRight,
  Check,
  Settings2,
  Image as ImageIcon,
} from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { Checkbox } from "@/components/ui/checkbox";
import { ScrollArea } from "@/components/ui/scroll-area";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import RegrasCategorizacaoDialog from "./RegrasCategorizacaoDialog";
import { fetchMonthCodes, monthKeyFromISO, resolveCodeForMonth } from "@/lib/financial-codes";


interface ExtratoAnaliseDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  companyId: string;
  companyName?: string;
  competencia: string;
}

interface ParsedTransaction {
  id: string;
  descricao: string;
  valor: number;
  data: string;
  tipo?: "receita" | "despesa";
  categoria_id?: string;
  categoria_nome?: string;
  confianca?: number;
  justificativa?: string;
  selected: boolean;
  linked_id?: string | null;
  codigo_extrato?: string | null;
}

interface Category {
  id: string;
  nome: string;
  tipo: string;
  cor: string | null;
}

interface Rule {
  id: string;
  termo_busca: string;
  categoria_id: string | null;
  categoria_nome?: string;
  tipo: string;
  prioridade: number;
  ativo: boolean;
}

type Step = "upload" | "converting" | "analyzing" | "review" | "importing";

const ExtratoAnaliseDialog = ({
  open,
  onOpenChange,
  companyId,
  companyName = "Empresa",
  competencia,
}: ExtratoAnaliseDialogProps) => {
  const queryClient = useQueryClient();
  const [step, setStep] = useState<Step>("upload");
  const [transactions, setTransactions] = useState<ParsedTransaction[]>([]);
  const [importProgress, setImportProgress] = useState(0);
  const [fileName, setFileName] = useState("");
  const [rulesDialogOpen, setRulesDialogOpen] = useState(false);
  const [pdfImages, setPdfImages] = useState<string[]>([]);

  // Fetch categories
  const { data: categories = [] } = useQuery({
    queryKey: ["financial-categories"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("financial_categories")
        .select("*")
        .eq("ativo", true)
        .order("nome");

      if (error) throw error;
      return data as Category[];
    },
  });

  // Fetch categorization rules for this company
  const { data: rules = [] } = useQuery({
    queryKey: ["categorization-rules", companyId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("company_categorization_rules")
        .select(`
          *,
          financial_categories (nome)
        `)
        .eq("company_id", companyId)
        .eq("ativo", true)
        .order("prioridade", { ascending: false });

      if (error) throw error;
      return data.map((r: any) => ({
        ...r,
        categoria_nome: r.financial_categories?.nome || null,
      })) as Rule[];
    },
    enabled: open,
  });

  const resetDialog = useCallback(() => {
    setStep("upload");
    setTransactions([]);
    setImportProgress(0);
    setFileName("");
    setPdfImages([]);
  }, []);

  const handleClose = (open: boolean) => {
    if (!open) {
      resetDialog();
    }
    onOpenChange(open);
  };

  const parseExcelFile = async (file: File): Promise<ParsedTransaction[]> => {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = (e) => {
        try {
          const data = e.target?.result;
          const workbook = XLSX.read(data, { type: "binary" });
          const sheetName = workbook.SheetNames[0];
          const worksheet = workbook.Sheets[sheetName];
          const jsonData = XLSX.utils.sheet_to_json(worksheet, { header: 1 }) as unknown[][];
          
          // Identify columns
          const headers = (jsonData[0] as string[]).map((h) =>
            String(h).toLowerCase().trim()
          );
          
          const descricaoIdx = headers.findIndex(
            (h) =>
              h.includes("descrição") ||
              h.includes("descricao") ||
              h.includes("historico") ||
              h.includes("histórico") ||
              h.includes("lancamento") ||
              h.includes("lançamento")
          );

          const codigoIdx = headers.findIndex(
            (h) =>
              h.includes("código") ||
              h.includes("codigo") ||
              h.includes("cod.") ||
              h.includes("id") ||
              h.includes("dcto") ||
              h.includes("documento") ||
              h.includes("número") ||
              h.includes("numero") ||
              h.includes("referência") ||
              h.includes("referencia")
          );
          
          const valorIdx = headers.findIndex(
            (h) =>
              h.includes("valor") ||
              h.includes("credito") ||
              h.includes("crédito") ||
              h.includes("debito") ||
              h.includes("débito") ||
              h.includes("quantia")
          );
          
          const dataIdx = headers.findIndex(
            (h) =>
              h.includes("data") ||
              h.includes("date") ||
              h.includes("dt") ||
              h.includes("vencimento")
          );

          if (descricaoIdx === -1 || valorIdx === -1) {
            throw new Error(
              "Não foi possível identificar as colunas de descrição e valor no arquivo."
            );
          }

          const parsed: ParsedTransaction[] = [];
          for (let i = 1; i < jsonData.length; i++) {
            const row = jsonData[i] as (string | number)[];
            if (!row || row.length === 0) continue;

            const descricao = String(row[descricaoIdx] || "").trim();
            const codigo = codigoIdx !== -1 ? String(row[codigoIdx] || "").trim() : "";
            let valor = 0;
            const rawValor = row[valorIdx];
            
            if (typeof rawValor === "number") {
              valor = rawValor;
            } else if (typeof rawValor === "string") {
              valor = parseFloat(
                rawValor.replace(/[^\d,.-]/g, "").replace(",", ".")
              );
            }

            if (!descricao || isNaN(valor) || valor === 0) continue;

            let dataStr = format(new Date(), "yyyy-MM-dd");
            if (dataIdx !== -1 && row[dataIdx]) {
              const rawData = row[dataIdx];
              if (typeof rawData === "number") {
                // Excel serial date
                const date = new Date((rawData - 25569) * 86400 * 1000);
                dataStr = format(date, "yyyy-MM-dd");
              } else if (typeof rawData === "string") {
                // Try to parse date string
                const parts = rawData.split(/[\/\-]/);
                if (parts.length === 3) {
                  const [day, month, year] = parts;
                  dataStr = `${year.length === 2 ? "20" + year : year}-${month.padStart(2, "0")}-${day.padStart(2, "0")}`;
                }
              }
            }

            parsed.push({
              id: `tx-${i}-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
              descricao,
              valor,
              data: dataStr,
              selected: true,
              codigo_extrato: codigo || null,
            });
          }

          resolve(parsed);
        } catch (error) {
          reject(error);
        }
      };
      reader.onerror = () => reject(new Error("Erro ao ler arquivo"));
      reader.readAsBinaryString(file);
    });
  };

  const convertPdfToImages = async (file: File): Promise<string[]> => {
    // Use dynamic script loading for PDF.js to avoid build issues
    return new Promise((resolve, reject) => {
      // Check if already loaded
      if ((window as any).pdfjsLib) {
        processPdf((window as any).pdfjsLib, file).then(resolve).catch(reject);
        return;
      }

      // Load PDF.js from CDN
      const script = document.createElement('script');
      script.src = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js';
      script.onload = () => {
        const pdfjsLib = (window as any).pdfjsLib;
        pdfjsLib.GlobalWorkerOptions.workerSrc = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';
        processPdf(pdfjsLib, file).then(resolve).catch(reject);
      };
      script.onerror = () => reject(new Error('Failed to load PDF.js'));
      document.head.appendChild(script);
    });
  };

  const processPdf = async (pdfjsLib: any, file: File): Promise<string[]> => {
    const arrayBuffer = await file.arrayBuffer();
    const pdf = await pdfjsLib.getDocument({ data: arrayBuffer }).promise;
    
    const images: string[] = [];
    const maxPages = Math.min(pdf.numPages, 10);
    
    for (let i = 1; i <= maxPages; i++) {
      const page = await pdf.getPage(i);
      const scale = 2;
      const viewport = page.getViewport({ scale });
      
      const canvas = document.createElement("canvas");
      const context = canvas.getContext("2d");
      if (!context) continue;
      
      canvas.width = viewport.width;
      canvas.height = viewport.height;
      
      await page.render({
        canvasContext: context,
        viewport,
      }).promise;
      
      const imageData = canvas.toDataURL("image/jpeg", 0.85);
      images.push(imageData);
    }
    
    return images;
  };

  const analyzeWithAI = async (
    txs: Array<{ descricao: string; valor: number; data: string }> | null,
    images: string[] | null
  ) => {
    const { data, error } = await supabase.functions.invoke(
      "analyze-bank-statement",
      {
        body: {
          transactions: txs,
          images: images,
          categories: categories.map((c) => ({
            id: c.id,
            nome: c.nome,
            tipo: c.tipo,
          })),
          rules: rules.map((r: any) => ({
            termo_busca: r.termo_busca,
            categoria_id: r.categoria_id,
            categoria_nome: r.categoria_nome ?? r.financial_categories?.nome ?? null,
            tipo: r.tipo,
            prioridade: r.prioridade,
            ativo: r.ativo,
            condicao_tipo: r.condicao_tipo || 'qualquer',
            condicao_movimento: r.condicao_movimento || 'qualquer',
            condicao_valor: r.condicao_valor || 'qualquer',
            valor_min: r.valor_min ?? null,
            valor_max: r.valor_max ?? null,
            natureza_contabil: r.natureza_contabil || 'operacional',
          })),
        },
      }
    );

    if (error) throw error;
    return data;
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setFileName(file.name);
    const isPdf = file.type === "application/pdf" || file.name.toLowerCase().endsWith(".pdf");

    try {
      if (isPdf) {
        // Handle PDF
        setStep("converting");
        toast.info("Convertendo PDF em imagens...");
        
        const images = await convertPdfToImages(file);
        if (images.length === 0) {
          toast.error("Não foi possível extrair imagens do PDF");
          setStep("upload");
          return;
        }
        
        setPdfImages(images);
        setStep("analyzing");
        toast.info(`Analisando ${images.length} página(s) com IA...`);

        // Analyze with AI using images
        const result = await analyzeWithAI(null, images);
        
        if (result.error) {
          throw new Error(result.error);
        }

        const extracted = result.extractedTransactions || [];
        console.log("Transações extraídas pela IA:", extracted);
        
        if (extracted.length === 0) {
          toast.error("Nenhuma transação encontrada no PDF");
          setStep("upload");
          return;
        }

        // Merge extracted transactions with AI analysis
        // Each existing DB row can only "match" ONE extracted tx (so duplicates remain selectable)
        const usedExistingIds = new Set<string>();
        const analyzed = await Promise.all(extracted.map(async (tx: any, index: number) => {
          const analysis = result.analysis?.[index];
          const valorAbsoluto = Math.abs(tx.valor);
          const tipoTransacao = analysis?.tipo || (tx.valor > 0 ? "receita" : "despesa");
          
          const { data: existingData } = await supabase
            .from("company_financial_transactions")
            .select("id")
            .eq("company_id", companyId)
            .eq("valor", valorAbsoluto)
            .eq("tipo", tipoTransacao)
            .eq("data_vencimento", tx.data)
            .ilike("descricao", tx.descricao);

          const existing = (existingData || []).find((r) => !usedExistingIds.has(r.id)) || null;
          if (existing) usedExistingIds.add(existing.id);

          return {
            id: `tx-${index}-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
            descricao: tx.descricao,
            valor: tx.valor,
            data: tx.data,
            tipo: tipoTransacao,
            categoria_id: analysis?.categoria_id || null,
            categoria_nome: analysis?.categoria_nome || null,
            confianca: analysis?.confianca || 0,
            justificativa: analysis?.justificativa || null,
            selected: !existing,
            linked_id: existing?.id || null,
            codigo_extrato: tx.codigo_extrato || tx.codigo || null,
          };
        }));

        setTransactions(analyzed);
        setStep("review");
        toast.success(`${analyzed.length} transações extraídas e analisadas!`);
        
      } else {
        // Handle Excel/CSV
        const parsed = await parseExcelFile(file);
        if (parsed.length === 0) {
          toast.error("Nenhuma transação encontrada no arquivo");
          return;
        }

        setTransactions(parsed);
        setStep("analyzing");

        // Analyze with AI
        const result = await analyzeWithAI(
          parsed.map((t) => ({
            descricao: t.descricao,
            valor: t.valor,
            data: t.data,
          })),
          null
        );

        if (result.error) {
          throw new Error(result.error);
        }

        // Merge AI analysis with transactions
        // Each existing DB row can only "match" ONE parsed tx (so duplicates remain selectable)
        const usedExistingIdsXlsx = new Set<string>();
        const analyzed = await Promise.all(parsed.map(async (tx, index) => {
          const analysis = result.analysis?.[index];
          const valorAbsoluto = Math.abs(tx.valor);
          const tipoTransacao = analysis?.tipo || (tx.valor > 0 ? "receita" : "despesa");

          const { data: existingData } = await supabase
            .from("company_financial_transactions")
            .select("id")
            .eq("company_id", companyId)
            .eq("valor", valorAbsoluto)
            .eq("tipo", tipoTransacao)
            .eq("data_vencimento", tx.data)
            .ilike("descricao", tx.descricao);

          const existing = (existingData || []).find((r) => !usedExistingIdsXlsx.has(r.id)) || null;
          if (existing) usedExistingIdsXlsx.add(existing.id);

          return {
            ...tx,
            tipo: tipoTransacao,
            categoria_id: analysis?.categoria_id || null,
            categoria_nome: analysis?.categoria_nome || null,
            confianca: analysis?.confianca || 0,
            justificativa: analysis?.justificativa || null,
            selected: !existing,
            linked_id: existing?.id || null,
          };
        }));

        setTransactions(analyzed);
        setStep("review");
        toast.success(`${analyzed.length} transações analisadas com sucesso!`);
      }
    } catch (error: any) {
      console.error("Erro ao processar arquivo:", error);
      toast.error(error.message || "Erro ao processar o arquivo. Verifique o formato.");
      setStep("upload");
    }
  };

  const toggleTransaction = (id: string) => {
    setTransactions((prev) =>
      prev.map((tx) =>
        tx.id === id ? { ...tx, selected: !tx.selected } : tx
      )
    );
  };

  const toggleAll = (selected: boolean) => {
    setTransactions((prev) => 
      prev.map((tx) => ({ 
        ...tx, 
        selected: tx.linked_id ? false : selected 
      }))
    );
  };

  const deleteSelected = () => {
    if (confirm(`Deseja remover ${selectedCount} transações da lista?`)) {
      setTransactions((prev) => prev.filter((tx) => !tx.selected));
    }
  };

  const updateCategory = (id: string, categoryId: string) => {
    const category = categories.find((c) => c.id === categoryId);
    setTransactions((prev) =>
      prev.map((tx) =>
        tx.id === id
          ? {
              ...tx,
              categoria_id: categoryId,
              categoria_nome: category?.nome || null,
              tipo: category?.tipo as "receita" | "despesa" || tx.tipo,
            }
          : tx
      )
    );
  };

  const importMutation = useMutation({
    mutationFn: async () => {
      const selected = transactions.filter((tx) => tx.selected && tx.categoria_id && !tx.linked_id);
      if (selected.length === 0) {
        throw new Error("Nenhum lançamento novo selecionado para importar.");
      }

      // Códigos por mês: gera automático se não houver e deduplica dentro do mês
      const monthCache = new Map<string, Set<string>>();
      const getMonthTaken = async (dateISO: string) => {
        const key = monthKeyFromISO(dateISO);
        if (!monthCache.has(key)) {
          monthCache.set(key, await fetchMonthCodes(companyId, dateISO));
        }
        return monthCache.get(key)!;
      };

      const total = selected.length;
      let processed = 0;
      let newlyImported = 0;
      
      for (const tx of selected) {
        const valorAbsoluto = Math.abs(tx.valor);
        const tipoTransacao = tx.tipo || (tx.valor > 0 ? "receita" : "despesa");

        // Usamos o linked_id calculado na análise para evitar duplicados que já estavam no banco
        // antes de começarmos a importação. Se o usuário explicitamente selecionou vários itens
        // que não estavam vinculados, importamos todos, mesmo que sejam idênticos.
        if (!tx.linked_id) {
          const taken = await getMonthTaken(tx.data);
          let codigoExtrato = resolveCodeForMonth(tx.codigo_extrato, tx.data, taken);


          const { error: insertError } = await supabase.from("company_financial_transactions").insert({
            company_id: companyId,
            competencia,
            descricao: tx.descricao,
            valor: valorAbsoluto,
            tipo: tipoTransacao,
            categoria_id: tx.categoria_id || null,
            data_vencimento: tx.data,
            data_pagamento: tx.data,
            status: "pago",
            origem: "extrato",
            codigo_extrato: codigoExtrato,
          });

          if (insertError) {
            console.error("Erro ao inserir transação:", insertError);
            // Se ainda assim der erro de duplicidade, tentamos novamente com outro código
            if (insertError.message.includes("unique constraint") && codigoExtrato) {
               // Tentativa de recuperação automática (opcional, mas seguro)
               codigoExtrato = resolveCodeForMonth(codigoExtrato, tx.data, taken);
               await supabase.from("company_financial_transactions").insert({
                company_id: companyId,
                competencia,
                descricao: tx.descricao,
                valor: valorAbsoluto,
                tipo: tipoTransacao,
                categoria_id: tx.categoria_id || null,
                data_vencimento: tx.data,
                data_pagamento: tx.data,
                status: "pago",
                origem: "extrato",
                codigo_extrato: codigoExtrato,
              });
            }
          }
          newlyImported++;
        }
        
        processed++;
        setImportProgress(Math.round((processed / total) * 100));
      }

      return newlyImported;
    },
    onSuccess: (count) => {
      queryClient.invalidateQueries({ queryKey: ["company-transactions"] });
      if (count > 0) {
        toast.success(`${count} novos lançamentos salvos com sucesso!`);
      } else {
        toast.info("Todos os lançamentos selecionados já existiam e foram ignorados.");
      }
      handleClose(false);
    },
    onError: (error) => {
      console.error("Erro ao importar:", error);
      toast.error("Erro ao importar transações");
      setStep("review");
    },
  });

  const handleImport = () => {
    setStep("importing");
    importMutation.mutate();
  };

  const selectedCount = transactions.filter((tx) => tx.selected).length;

  const getConfiancaColor = (confianca: number) => {
    if (confianca >= 0.8) return "text-green-600";
    if (confianca >= 0.5) return "text-yellow-600";
    return "text-red-600";
  };

  return (
    <>
      <Dialog open={open} onOpenChange={handleClose}>
        <DialogContent className="max-w-4xl max-h-[90vh]">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Sparkles className="h-5 w-5 text-primary" />
              Análise de Extrato por IA
            </DialogTitle>
            <DialogDescription>
              Importe seu extrato bancário (PDF, Excel ou CSV) e deixe a IA categorizar as transações automaticamente
            </DialogDescription>
          </DialogHeader>

          {/* Upload Step */}
          {step === "upload" && (
            <div className="space-y-4">
              <div className="flex flex-col items-center justify-center py-8">
                <div className="border-2 border-dashed border-muted-foreground/25 rounded-lg p-12 text-center hover:border-primary/50 transition-colors w-full">
                  <Upload className="h-12 w-12 text-muted-foreground mx-auto mb-4" />
                  <h3 className="text-lg font-medium mb-2">
                    Arraste seu arquivo ou clique para selecionar
                  </h3>
                  <p className="text-sm text-muted-foreground mb-4">
                    Formatos aceitos: <strong>PDF</strong>, .xlsx, .xls, .csv
                  </p>
                  <div className="flex items-center justify-center gap-4">
                    <label>
                      <input
                        type="file"
                        accept=".pdf,.xlsx,.xls,.csv"
                        onChange={handleFileUpload}
                        className="hidden"
                      />
                      <Button variant="outline" asChild>
                        <span>
                          <FileText className="h-4 w-4 mr-2" />
                          Selecionar PDF
                        </span>
                      </Button>
                    </label>
                    <label>
                      <input
                        type="file"
                        accept=".xlsx,.xls,.csv"
                        onChange={handleFileUpload}
                        className="hidden"
                      />
                      <Button variant="outline" asChild>
                        <span>
                          <FileSpreadsheet className="h-4 w-4 mr-2" />
                          Selecionar Planilha
                        </span>
                      </Button>
                    </label>
                  </div>
                </div>
              </div>
              
              {/* Rules configuration */}
              <div className="flex items-center justify-between p-4 bg-muted/50 rounded-lg">
                <div>
                  <p className="font-medium">Regras de Categorização</p>
                  <p className="text-sm text-muted-foreground">
                    {rules.length > 0 
                      ? `${rules.length} regra(s) ativa(s) para esta empresa`
                      : "Configure regras para categorização automática"
                    }
                  </p>
                </div>
                <Button variant="outline" onClick={() => setRulesDialogOpen(true)}>
                  <Settings2 className="h-4 w-4 mr-2" />
                  Configurar Regras
                </Button>
              </div>
            </div>
          )}

          {/* Converting Step (PDF to images) */}
          {step === "converting" && (
            <div className="flex flex-col items-center justify-center py-12">
              <ImageIcon className="h-12 w-12 text-primary animate-pulse mb-4" />
              <h3 className="text-lg font-medium mb-2">Convertendo PDF...</h3>
              <p className="text-sm text-muted-foreground">
                Extraindo imagens das páginas do documento
              </p>
            </div>
          )}

          {/* Analyzing Step */}
          {step === "analyzing" && (
            <div className="flex flex-col items-center justify-center py-12">
              <Loader2 className="h-12 w-12 text-primary animate-spin mb-4" />
              <h3 className="text-lg font-medium mb-2">Analisando transações...</h3>
              <p className="text-sm text-muted-foreground">
                {pdfImages.length > 0 
                  ? `A IA está lendo ${pdfImages.length} página(s) do PDF`
                  : `A IA está categorizando ${transactions.length} transações`
                }
              </p>
              {rules.length > 0 && (
                <p className="text-xs text-muted-foreground mt-2">
                  Aplicando {rules.length} regra(s) de categorização
                </p>
              )}
            </div>
          )}

          {/* Review Step */}
          {step === "review" && (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-4">
                  <Badge variant="secondary">{fileName}</Badge>
                  <span className="text-sm text-muted-foreground">
                    {selectedCount} de {transactions.length} selecionadas ({transactions.filter(t => t.selected && !t.categoria_id).length} sem categoria não serão importadas)
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => toggleAll(true)}
                  >
                    Selecionar Todas
                   </Button>
                  {selectedCount > 0 && (
                    <Button
                      variant="ghost"
                      size="sm"
                      className="text-destructive hover:text-destructive hover:bg-destructive/10"
                      onClick={deleteSelected}
                    >
                      <X className="h-4 w-4 mr-2" />
                      Remover Selecionados
                    </Button>
                  )}
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => toggleAll(false)}
                  >
                    Limpar Seleção
                  </Button>
                </div>
              </div>

              <ScrollArea className="h-[400px] border rounded-lg">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead className="w-12">
                        <Checkbox
                          checked={selectedCount === transactions.length}
                          onCheckedChange={(checked) => toggleAll(!!checked)}
                        />
                      </TableHead>
                      <TableHead>Descrição</TableHead>
                      <TableHead className="w-28">Valor</TableHead>
                      <TableHead className="w-28">Data</TableHead>
                      <TableHead className="w-48">Categoria</TableHead>
                      <TableHead className="w-20">Conf.</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {transactions.map((tx) => (
                      <TableRow key={tx.id}>
                        <TableCell>
                          <Checkbox
                            checked={tx.selected}
                            disabled={!!tx.linked_id}
                            onCheckedChange={() => toggleTransaction(tx.id)}
                          />
                        </TableCell>
                        <TableCell className="font-medium max-w-xs truncate" title={tx.descricao}>
                          {tx.descricao}
                        </TableCell>
                        <TableCell
                          className={
                            tx.tipo === "receita"
                              ? "text-green-600 font-medium"
                              : "text-red-600 font-medium"
                          }
                        >
                          {tx.tipo === "receita" ? "+" : "-"} R${" "}
                          {Math.abs(tx.valor).toLocaleString("pt-BR", {
                            minimumFractionDigits: 2,
                          })}
                        </TableCell>
                        <TableCell>
                          {format(new Date(tx.data + "T00:00:00"), "dd/MM/yyyy")}
                        </TableCell>
                        <TableCell>
                          <Select
                            value={tx.categoria_id || ""}
                            onValueChange={(value) => updateCategory(tx.id, value)}
                          >
                            <SelectTrigger className="h-8">
                              <SelectValue placeholder="Selecionar..." />
                            </SelectTrigger>
                            <SelectContent>
                              {categories.map((cat) => (
                                <SelectItem key={cat.id} value={cat.id}>
                                  <span
                                    className={
                                      cat.tipo === "receita"
                                        ? "text-green-600"
                                        : "text-red-600"
                                    }
                                  >
                                    {cat.nome}
                                  </span>
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                        </TableCell>
                        <TableCell>
                          {tx.linked_id ? (
                            <span className="text-xs bg-blue-100 text-blue-800 px-2 py-1 rounded-full font-medium">
                              Vinculado
                            </span>
                          ) : (
                            <span
                              className={`text-sm font-medium ${getConfiancaColor(tx.confianca || 0)}`}
                              title={tx.justificativa || ""}
                            >
                              {Math.round((tx.confianca || 0) * 100)}%
                            </span>
                          )}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </ScrollArea>

              <div className="flex items-center justify-between">
                <Button variant="outline" onClick={() => setStep("upload")}>
                  <X className="h-4 w-4 mr-2" />
                  Cancelar
                </Button>
                <Button
                  onClick={handleImport}
                  disabled={transactions.filter(t => t.selected && t.categoria_id && !t.linked_id).length === 0}
                >
                  <Check className="h-4 w-4 mr-2" />
                  Importar {transactions.filter(t => t.selected && t.categoria_id && !t.linked_id).length} Transações
                </Button>
              </div>
            </div>
          )}

          {/* Importing Step */}
          {step === "importing" && (
            <div className="flex flex-col items-center justify-center py-12">
              <Loader2 className="h-12 w-12 text-primary animate-spin mb-4" />
              <h3 className="text-lg font-medium mb-2">Importando transações...</h3>
              <Progress value={importProgress} className="w-64 mb-2" />
              <p className="text-sm text-muted-foreground">{importProgress}%</p>
            </div>
          )}
        </DialogContent>
      </Dialog>

      <RegrasCategorizacaoDialog
        open={rulesDialogOpen}
        onOpenChange={setRulesDialogOpen}
        companyId={companyId}
        companyName={companyName}
      />
    </>
  );
};

export default ExtratoAnaliseDialog;
