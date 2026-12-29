import { useState, useRef } from "react";
import { useMutation, useQueryClient, useQuery } from "@tanstack/react-query";
import CostCenterSelect from "@/components/app/financeiro/CostCenterSelect";
import { supabase } from "@/integrations/supabase/client";
import { format } from "date-fns";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Checkbox } from "@/components/ui/checkbox";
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
import { useToast } from "@/hooks/use-toast";
import { useClientTheme } from "@/contexts/ClientThemeContext";
import { cn } from "@/lib/utils";
import { Paperclip, X, FileText, ExternalLink } from "lucide-react";
import ExpensePaymentSplitsField from "@/components/cliente/ExpensePaymentSplitsField";
import {
  expensePaymentPayload,
  parseExpensePaymentRows,
  validateExpenseSplits,
  type ExpensePaymentRow,
} from "@/lib/expense-payment-splits";

interface TransactionCreateDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  companyId: string;
  defaultTipo?: "despesa" | "receita";
}

const TransactionCreateDialog = ({ open, onOpenChange, companyId, defaultTipo = "despesa" }: TransactionCreateDialogProps) => {
  const handleOpenChange = (newOpen: boolean) => {
    if (!newOpen) {
      const hasChanges = 
        descricao !== "" || 
        valor !== "" || 
        observacao !== "" || 
        anexoFiles.length > 0;
        
      if (hasChanges) {
        if (!confirm("Deseja mesmo fechar o formulário? As alterações não salvas serão perdidas.")) {
          return;
        }
      }
      onOpenChange(false);
    } else {
      onOpenChange(true);
    }
  };

  const { toast } = useToast();
  const { isDark } = useClientTheme();
  const queryClient = useQueryClient();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [tipo, setTipo] = useState<string>(defaultTipo);
  const [descricao, setDescricao] = useState("");
  const [valor, setValor] = useState("");
  const [dataVencimento, setDataVencimento] = useState(format(new Date(), "yyyy-MM-dd"));
  const [status, setStatus] = useState("pendente");
  const [categoriaId, setCategoriaId] = useState("none");
  const [costCenterId, setCostCenterId] = useState<string | null>(null);
  const [observacao, setObservacao] = useState("");
  const [semDocumentoFiscal, setSemDocumentoFiscal] = useState(false);
  const [anexoFiles, setAnexoFiles] = useState<File[]>([]);
  const [uploading, setUploading] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [paymentRows, setPaymentRows] = useState<ExpensePaymentRow[]>([
    { method: "", amount: "" },
  ]);
  const [paymentError, setPaymentError] = useState<string | null>(null);

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(true);
  };

  const handleDragLeave = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    const files = Array.from(e.dataTransfer.files);
    if (files.length > 0) {
      const validFiles = files.filter(file => 
        ['application/pdf', 'image/jpeg', 'image/jpg', 'image/png', 'image/webp'].includes(file.type)
      );
      if (validFiles.length > 0) {
        setAnexoFiles(prev => [...prev, ...validFiles]);
      } else {
        toast({
          title: "Arquivo inválido",
          description: "Apenas PDF, JPG, PNG e WebP são permitidos.",
          variant: "destructive"
        });
      }
    }
  };

  const { data: categories = [] } = useQuery({
    queryKey: ["financial-categories-create"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("financial_categories")
        .select("id, nome, tipo")
        .eq("ativo", true)
        .order("nome");
      if (error) throw error;
      return data;
    },
  });

  const filteredCategories = categories.filter(c => c.tipo === tipo || c.tipo === "ambos");

  const uploadFile = async (file: File): Promise<string | null> => {
    const ext = file.name.split(".").pop();
    const fileName = `${companyId}/lancamentos/${Date.now()}.${ext}`;
    const { error } = await supabase.storage
      .from("company-documents")
      .upload(fileName, file);
    if (error) throw error;
    const { data: urlData } = await supabase.storage
      .from("company-documents")
      .createSignedUrl(fileName, 60 * 60 * 24 * 365);
    return urlData?.signedUrl ?? "";
  };

  const createMutation = useMutation({
    mutationFn: async () => {
      setUploading(true);
      
      const competencia = dataVencimento.substring(0, 7);
      const totalNum = parseFloat(valor) || 0;
      const splits = parseExpensePaymentRows(paymentRows, totalNum);
      const splitProblem = validateExpenseSplits(splits, totalNum);
      if (splitProblem) throw new Error(splitProblem);
      const payment = expensePaymentPayload(splits, totalNum);
      const { data: transaction, error } = await (supabase as any)
        .from("company_financial_transactions")
        .insert({
          company_id: companyId,
          tipo,
          origem: "manual",
          descricao,
          valor: totalNum,
          data_vencimento: dataVencimento,
          competencia,
          status,
          categoria_id: categoriaId === "none" ? null : categoriaId,
          cost_center_id: costCenterId,
          observacao: observacao || null,
          sem_documento_fiscal: semDocumentoFiscal,
          forma_pagamento: payment.forma_pagamento,
          forma_pagamento_detalhe: payment.forma_pagamento_detalhe,
        })
        .select()
        .single();

      if (error) throw error;

      if (anexoFiles.length > 0 && transaction) {
        // Sequencial para evitar problemas de concorrência ou limites
        for (const file of anexoFiles) {
          try {
            const url = await uploadFile(file);
            if (url) {
              await supabase
                .from("company_financial_transaction_attachments")
                .insert({
                  transaction_id: transaction.id,
                  file_url: url,
                  file_name: file.name,
                  content_type: file.type,
                });
            }
          } catch (uploadError) {
            console.error("Erro ao subir arquivo:", file.name, uploadError);
          }
        }
        
        // Mantemos a primeira URL no campo legacie comprovante_url para compatibilidade
        const { data: firstAttachment } = await supabase
          .from("company_financial_transaction_attachments")
          .select("file_url")
          .eq("transaction_id", transaction.id)
          .limit(1)
          .maybeSingle();

        if (firstAttachment?.file_url) {
          await supabase
            .from("company_financial_transactions")
            .update({ comprovante_url: firstAttachment.file_url })
            .eq("id", transaction.id);
        }
      }
    },
    onSuccess: () => {
      setUploading(false);
      queryClient.invalidateQueries({ queryKey: ["client-financial-transactions"] });
      queryClient.invalidateQueries({ queryKey: ["client-financial-transactions-resumo"] });
      toast({ title: "Lançamento criado com sucesso!" });
      onOpenChange(false);
      resetForm();
    },
    onError: (error: any) => {
      setUploading(false);
      toast({
        title: "Erro ao criar lançamento",
        description: error.message,
        variant: "destructive",
      });
    },
  });

  const resetForm = () => {
    setDescricao("");
    setValor("");
    setDataVencimento(format(new Date(), "yyyy-MM-dd"));
    setStatus("pendente");
    setCategoriaId("none");
    setCostCenterId(null);
    setObservacao("");
    setSemDocumentoFiscal(false);
    setAnexoFiles([]);
    setPaymentRows([{ method: "", amount: "" }]);
    setPaymentError(null);
  };

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className={cn("max-w-2xl p-0 overflow-hidden border-none shadow-2xl rounded-3xl bg-slate-50", isDark && "dark bg-[#0a0a0a] border-white/10 text-white")}>
        <div className={cn(
          "bg-gradient-to-r from-slate-900 to-slate-800 p-8 pb-10 relative overflow-hidden",
          isDark && "from-[#1a2c4e] to-[#0a0a0a]"
        )}>
          <div className="absolute top-0 right-0 w-32 h-32 bg-white/5 rounded-full -mr-16 -mt-16 blur-2xl" />
          <div className="absolute bottom-0 left-0 w-24 h-24 bg-blue-500/10 rounded-full -ml-12 -mb-12 blur-xl" />
          
          <DialogHeader className="relative z-10">
            <div className="flex items-center gap-3 mb-2">
              <div className="w-10 h-10 rounded-xl bg-white/10 backdrop-blur-md flex items-center justify-center border border-white/20">
                <FileText className="h-5 w-5 text-white" />
              </div>
              <DialogTitle className="text-2xl font-bold text-white tracking-tight">Novo Lançamento</DialogTitle>
            </div>
            <p className="text-slate-300 text-sm font-medium">Registre suas movimentações financeiras com precisão.</p>
          </DialogHeader>
        </div>

        <div className="p-8 -mt-6 relative z-20 space-y-6">
          <div className={cn("bg-white p-1.5 rounded-2xl shadow-sm border border-slate-200", isDark && "bg-[#111111] border-white/10")}>
            <Tabs 
              value={tipo} 
              onValueChange={setTipo}
              className="w-full"
            >
              <TabsList className="grid w-full grid-cols-2 bg-transparent h-11">
                <TabsTrigger 
                  value="receita" 
                  className={cn(
                    "rounded-xl transition-all data-[state=active]:bg-emerald-50 data-[state=active]:text-emerald-700 data-[state=active]:shadow-none font-semibold text-xs",
                    isDark && "data-[state=active]:bg-emerald-500/10 data-[state=active]:text-emerald-400"
                  )}
                >
                  Receita
                </TabsTrigger>
                <TabsTrigger 
                  value="despesa" 
                  className={cn(
                    "rounded-xl transition-all data-[state=active]:bg-rose-50 data-[state=active]:text-rose-700 data-[state=active]:shadow-none font-semibold text-xs",
                    isDark && "data-[state=active]:bg-rose-500/10 data-[state=active]:text-rose-400"
                  )}
                >
                  Despesa
                </TabsTrigger>
              </TabsList>
            </Tabs>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="space-y-5">
              <div className="space-y-2">
                <Label className={cn("text-xs font-bold text-slate-500 uppercase tracking-wider ml-1", isDark && "text-slate-400")}>Descrição</Label>
                <Input
                  value={descricao}
                  onChange={(e) => setDescricao(e.target.value)}
                  placeholder="Descrição do lançamento"
                  className={cn("border-slate-200 focus:border-blue-400 focus:ring-blue-400/20 rounded-xl h-12 bg-white text-sm shadow-sm", isDark && "bg-[#0f172a] border-white/10 text-white")}
                />
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label className={cn("text-xs font-bold text-slate-500 uppercase tracking-wider ml-1", isDark && "text-slate-400")}>Valor (R$)</Label>
                  <div className="relative">
                    <span className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 font-medium text-sm">R$</span>
                    <Input
                      type="number"
                      step="0.01"
                      min="0"
                      value={valor}
                      onChange={(e) => setValor(e.target.value)}
                      className={cn("border-slate-200 focus:border-blue-400 focus:ring-blue-400/20 rounded-xl h-12 bg-white pl-10 font-bold shadow-sm", isDark ? "bg-[#0f172a] border-white/10 text-white" : "text-slate-700")}
                    />
                  </div>
                </div>

                <div className="space-y-2">
                  <Label className={cn("text-xs font-bold text-slate-500 uppercase tracking-wider ml-1", isDark && "text-slate-400")}>Status</Label>
                  <Select value={status} onValueChange={setStatus}>
                    <SelectTrigger className={cn("border-slate-200 focus:border-blue-400 focus:ring-blue-400/20 rounded-xl h-12 bg-white shadow-sm", isDark && "bg-[#0f172a] border-white/10 text-white")}>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent className={cn(isDark && "dark bg-[#111111] border-white/10")}>
                      <SelectItem value="pendente">Pendente</SelectItem>
                      <SelectItem value="pago">Pago</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>

              <div className="space-y-2">
                <Label className={cn("text-xs font-bold text-slate-500 uppercase tracking-wider ml-1", isDark && "text-slate-400")}>Vencimento</Label>
                <Input
                  type="date"
                  value={dataVencimento}
                  onChange={(e) => setDataVencimento(e.target.value)}
                  className={cn("border-slate-200 focus:border-blue-400 focus:ring-blue-400/20 rounded-xl h-12 bg-white text-sm shadow-sm", isDark && "bg-[#0f172a] border-white/10 text-white")}
                />
              </div>
            </div>

            <div className="space-y-5">
              <div className="space-y-2">
                <Label className={cn("text-xs font-bold text-slate-500 uppercase tracking-wider ml-1", isDark && "text-slate-400")}>Categoria</Label>
                <Select value={categoriaId} onValueChange={setCategoriaId}>
                  <SelectTrigger className={cn("border-slate-200 focus:border-blue-400 focus:ring-blue-400/20 rounded-xl h-12 bg-white shadow-sm", isDark && "bg-[#0f172a] border-white/10 text-white")}>
                    <SelectValue placeholder="Sem categoria" />
                  </SelectTrigger>
                  <SelectContent className={cn("rounded-2xl shadow-xl", isDark && "dark bg-[#111111] border-white/10 text-white")}>
                    <SelectItem value="none">Sem categoria</SelectItem>
                    {filteredCategories.map((cat) => (
                      <SelectItem key={cat.id} value={cat.id}>
                        {cat.nome}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-2">
                <Label className={cn("text-xs font-bold text-slate-500 uppercase tracking-wider ml-1", isDark && "text-slate-400")}>Centro de custo</Label>
                <CostCenterSelect
                  companyId={companyId}
                  value={costCenterId}
                  onChange={setCostCenterId}
                  className={cn("border-slate-200 rounded-xl h-12 bg-white shadow-sm", isDark && "bg-[#0f172a] border-white/10 text-white")}
                />
              </div>

              <div className="space-y-2">
                <Label className={cn("text-xs font-bold text-slate-500 uppercase tracking-wider ml-1", isDark && "text-slate-400")}>Observações</Label>
                <Textarea
                  value={observacao}
                  onChange={(e) => setObservacao(e.target.value)}
                  placeholder="Observações"
                  className={cn("border-slate-200 focus:border-blue-400 focus:ring-blue-400/20 rounded-xl min-h-[100px] bg-white text-sm shadow-sm", isDark && "bg-[#0f172a] border-white/10 text-white")}
                />
              </div>

              <div className="space-y-2">
                <Label className={cn("text-xs font-bold text-slate-500 uppercase tracking-wider ml-1", isDark && "text-slate-400")}>Documento / Guia</Label>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".pdf,.jpg,.jpeg,.png,.webp"
                  className="hidden"
                  onChange={(e) => {
                    const files = Array.from(e.target.files || []);
                    if (files.length > 0) {
                      setAnexoFiles(prev => [...prev, ...files]);
                      // Limpar o valor do input para permitir selecionar o mesmo arquivo novamente se necessário
                      if (fileInputRef.current) fileInputRef.current.value = "";
                    }
                  }}
                  multiple
                />
                <div className="space-y-2 w-full">
                  {anexoFiles.map((file, index) => (
                    <div key={index} className="flex items-center gap-2 px-4 h-12 rounded-xl border border-emerald-100 bg-emerald-50 text-emerald-700 shadow-sm transition-all">
                      <FileText className="h-4 w-4 shrink-0" />
                      <span className="text-xs font-bold truncate flex-1">{file.name}</span>
                      <Button type="button" variant="ghost" size="sm" className="h-7 w-7 p-0 hover:bg-emerald-100 rounded-full" onClick={() => setAnexoFiles(prev => prev.filter((_, i) => i !== index))}>
                        <X className="h-4 w-4" />
                      </Button>
                    </div>
                  ))}
                  
                  <div
                    onDragOver={handleDragOver}
                    onDragLeave={handleDragLeave}
                    onDrop={handleDrop}
                    className={cn(
                      "relative w-full h-24 border-2 border-dashed border-slate-300 hover:border-blue-400 hover:bg-blue-50/30 rounded-xl flex flex-col items-center justify-center transition-all cursor-pointer group",
                      isDark && "bg-[#0f172a] border-white/10 text-slate-400 hover:bg-white/5",
                      isDragging && "border-blue-500 bg-blue-50/50 scale-[1.01] ring-4 ring-blue-500/10"
                    )}
                    onClick={() => fileInputRef.current?.click()}
                  >
                    <Paperclip className={cn("h-6 w-6 mb-2 text-slate-400 group-hover:text-blue-500 transition-colors", isDragging && "text-blue-500 animate-bounce")} />
                    <span className="text-xs font-bold uppercase tracking-tight text-center px-4">
                      {isDragging ? "Solte os arquivos aqui" : "Clique para anexar ou arraste as notas fiscais aqui"}
                    </span>
                    <span className="text-[10px] text-slate-400 mt-1">PDF, JPG, PNG ou WebP</span>
                  </div>
                </div>
              </div>
            </div>
          </div>

          <div className={cn("rounded-2xl border border-slate-200 bg-white p-4 shadow-sm", isDark && "bg-[#111111] border-white/10")}>
            <ExpensePaymentSplitsField
              total={parseFloat(valor) || 0}
              rows={paymentRows}
              onChange={(rows) => {
                setPaymentRows(rows);
                setPaymentError(null);
              }}
              dark={isDark}
              hint="Pode dividir a despesa em várias formas de pagamento (ex.: parte em dinheiro, parte no PIX, parte no cartão)."
            />
            {paymentError && (
              <p className="mt-2 text-xs font-semibold text-rose-600">{paymentError}</p>
            )}
          </div>

          <div className="flex items-center space-x-2 px-1">
            <Checkbox 
              id="semDocumentoFiscal" 
              checked={semDocumentoFiscal} 
              onCheckedChange={(checked) => setSemDocumentoFiscal(checked as boolean)}
              className={cn(isDark && "border-white/20 data-[state=checked]:bg-blue-500 data-[state=checked]:border-blue-500")}
            />
            <Label 
              htmlFor="semDocumentoFiscal" 
              className={cn("text-sm font-medium leading-none cursor-pointer", isDark ? "text-slate-300" : "text-slate-600")}
            >
              Este lançamento não possui documento que o respalde fiscalmente
            </Label>
          </div>

          <div className="flex gap-4 pt-4">
            <Button 
              variant="ghost" 
              onClick={() => onOpenChange(false)} 
              className={cn("flex-1 h-14 rounded-2xl text-slate-500 hover:bg-slate-200 font-bold transition-all", isDark && "text-slate-400 hover:bg-white/5")}
            >
              Cancelar
            </Button>
            <Button
              onClick={() => {
                const totalNum = parseFloat(valor) || 0;
                const problem = validateExpenseSplits(parseExpensePaymentRows(paymentRows, totalNum), totalNum);
                if (problem) {
                  setPaymentError(problem);
                  toast({ title: "Forma de pagamento", description: problem, variant: "destructive" });
                  return;
                }
                setPaymentError(null);
                createMutation.mutate();
              }}
              disabled={createMutation.isPending || uploading || !descricao.trim() || !valor}
              className="flex-[2] h-14 rounded-2xl bg-slate-900 hover:bg-slate-800 text-white shadow-xl shadow-slate-200 font-bold text-lg transition-all active:scale-[0.98]"
            >
              {createMutation.isPending || uploading ? "Salvando..." : "Criar Lançamento"}
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
};

export default TransactionCreateDialog;
