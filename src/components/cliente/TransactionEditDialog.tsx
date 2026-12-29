import { useState, useEffect, useRef } from "react";
import { useMutation, useQueryClient, useQuery } from "@tanstack/react-query";
import CostCenterSelect from "@/components/app/financeiro/CostCenterSelect";
import { supabase } from "@/integrations/supabase/client";
import { cn } from "@/lib/utils";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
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
import { Checkbox } from "@/components/ui/checkbox";
import { Paperclip, X, FileText, ExternalLink } from "lucide-react";
import { resolveStorageUrl } from "@/lib/storage-urls";
import ExpensePaymentSplitsField from "@/components/cliente/ExpensePaymentSplitsField";
import {
  expensePaymentPayload,
  expenseSplitsToRows,
  parseExpensePaymentRows,
  validateExpenseSplits,
  type ExpensePaymentRow,
  type ExpensePaymentSplit,
} from "@/lib/expense-payment-splits";

interface Transaction {
  id: string;
  tipo: string;
  origem: string;
  descricao: string;
  valor: number;
  data_vencimento: string;
  data_pagamento: string | null;
  competencia: string;
  status: string;
  categoria_id: string | null;
  observacao: string | null;
  sem_documento_fiscal?: boolean;
  comprovante_url?: string | null;
  company_id?: string;
  forma_pagamento?: string | null;
  forma_pagamento_detalhe?: ExpensePaymentSplit[] | null;
}

interface TransactionEditDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  transaction: Transaction | null;
}

const TransactionEditDialog = ({ open, onOpenChange, transaction }: TransactionEditDialogProps) => {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [descricao, setDescricao] = useState("");
  const [valor, setValor] = useState("");
  const [dataVencimento, setDataVencimento] = useState("");
  const [dataPagamento, setDataPagamento] = useState("");
  const [status, setStatus] = useState("");
  const [categoriaId, setCategoriaId] = useState("");
  const [costCenterId, setCostCenterId] = useState<string | null>(null);
  const [observacao, setObservacao] = useState("");
  const [semDocumentoFiscal, setSemDocumentoFiscal] = useState(false);
  const [existingAttachments, setExistingAttachments] = useState<{ id: string, file_url: string, file_name: string }[]>([]);
  const [anexoFiles, setAnexoFiles] = useState<File[]>([]);
  const [removedAttachmentIds, setRemovedAttachmentIds] = useState<string[]>([]);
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
    queryKey: ["financial-categories-edit"],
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

  useEffect(() => {
    if (transaction) {
      setDescricao(transaction.descricao || "");
      setValor(String(transaction.valor || ""));
      setDataVencimento(transaction.data_vencimento || "");
      setDataPagamento(transaction.data_pagamento || "");
      setStatus(transaction.status || "");
      setCategoriaId(transaction.categoria_id || "none");
      setCostCenterId((transaction as any).cost_center_id || null);
      setObservacao(transaction.observacao || "");
      setSemDocumentoFiscal(transaction.sem_documento_fiscal || false);
      setAnexoFiles([]);
      setRemovedAttachmentIds([]);
      setPaymentRows(expenseSplitsToRows(transaction.forma_pagamento_detalhe, transaction.forma_pagamento));
      setPaymentError(null);
      
      const fetchAttachments = async () => {
        const { data, error } = await supabase
          .from("company_financial_transaction_attachments")
          .select("id, file_url, file_name")
          .eq("transaction_id", transaction.id);
        
        if (!error && data) {
          setExistingAttachments(data);
        } else if (transaction.comprovante_url) {
          // Fallback para o campo legado se não houver registros na nova tabela
          setExistingAttachments([{ 
            id: 'legacy', 
            file_url: transaction.comprovante_url, 
            file_name: 'Documento' 
          }]);
        } else {
          setExistingAttachments([]);
        }
      };
      
      fetchAttachments();
    }
  }, [transaction]);

  const uploadFile = async (file: File, companyId: string): Promise<string> => {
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

  const updateMutation = useMutation({
    mutationFn: async () => {
      if (!transaction) return;
      setUploading(true);

      // Remove attachments
      if (removedAttachmentIds.length > 0) {
        await supabase
          .from("company_financial_transaction_attachments")
          .delete()
          .in("id", removedAttachmentIds.filter(id => id !== 'legacy'));
      }

      // Upload new files
      if (anexoFiles.length > 0 && transaction.company_id) {
        for (const file of anexoFiles) {
          try {
            const url = await uploadFile(file, transaction.company_id!);
            await supabase
              .from("company_financial_transaction_attachments")
              .insert({
                transaction_id: transaction.id,
                file_url: url,
                file_name: file.name,
                content_type: file.type,
              });
          } catch (uploadError) {
            console.error("Erro ao subir arquivo:", file.name, uploadError);
          }
        }
      }

      // Atualiza o comprovante_url legado para o primeiro anexo disponível
      const { data: currentAttachments } = await supabase
        .from("company_financial_transaction_attachments")
        .select("file_url")
        .eq("transaction_id", transaction.id)
        .limit(1);
      
      let newLegacyUrl: string | null = currentAttachments?.[0]?.file_url || null;
      if (!newLegacyUrl && removedAttachmentIds.includes('legacy')) {
        newLegacyUrl = null;
      } else if (!newLegacyUrl && transaction.comprovante_url && !removedAttachmentIds.includes('legacy')) {
        newLegacyUrl = transaction.comprovante_url;
      }

      const totalNum = parseFloat(valor) || 0;
      const splits = parseExpensePaymentRows(paymentRows, totalNum);
      const splitProblem = validateExpenseSplits(splits, totalNum);
      if (splitProblem) throw new Error(splitProblem);
      const payment = expensePaymentPayload(splits, totalNum);

      const { error } = await (supabase as any)
        .from("company_financial_transactions")
        .update({
          descricao,
          valor: totalNum,
          data_vencimento: dataVencimento,
          data_pagamento: dataPagamento || (status === "pago" ? new Date().toISOString().split('T')[0] : null),
          status,
          categoria_id: categoriaId === "none" ? null : categoriaId || null,
          cost_center_id: costCenterId,
          observacao: observacao || null,
          sem_documento_fiscal: semDocumentoFiscal,
          comprovante_url: newLegacyUrl,
          forma_pagamento: payment.forma_pagamento,
          forma_pagamento_detalhe: payment.forma_pagamento_detalhe,
        })
        .eq("id", transaction.id);

      if (error) throw error;
    },
    onSuccess: () => {
      setUploading(false);
      queryClient.invalidateQueries({ queryKey: ["client-financial-transactions"] });
      toast({ title: "Lançamento atualizado com sucesso!" });
      onOpenChange(false);
    },
    onError: (error: any) => {
      setUploading(false);
      toast({
        title: "Erro ao atualizar",
        description: error.message,
        variant: "destructive",
      });
    },
  });

  const hasAttachment = existingAttachments.filter(att => !removedAttachmentIds.includes(att.id)).length > 0 || anexoFiles.length > 0;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Editar Lançamento</DialogTitle>
        </DialogHeader>

        <div className="space-y-4 py-2">
          <div className="space-y-2">
            <Label>Descrição</Label>
            <Input
              value={descricao}
              onChange={(e) => setDescricao(e.target.value)}
              placeholder="Descrição do lançamento"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-2">
              <Label>Valor (R$)</Label>
              <Input
                type="number"
                step="0.01"
                min="0"
                value={valor}
                onChange={(e) => setValor(e.target.value)}
              />
            </div>
            <div className="space-y-2">
              <Label>Status</Label>
              <Select value={status} onValueChange={setStatus}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="pendente">Pendente</SelectItem>
                  <SelectItem value="pago">Pago</SelectItem>
                  <SelectItem value="atrasado">Atrasado</SelectItem>
                  <SelectItem value="cancelado">Cancelado</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-2">
              <Label>Vencimento</Label>
              <Input
                type="date"
                value={dataVencimento}
                onChange={(e) => setDataVencimento(e.target.value)}
              />
            </div>
            <div className="space-y-2">
              <Label>Pagamento</Label>
              <Input
                type="date"
                value={dataPagamento}
                onChange={(e) => setDataPagamento(e.target.value)}
              />
            </div>
          </div>

          <div className="space-y-2">
            <Label>Categoria</Label>
            <Select value={categoriaId} onValueChange={setCategoriaId}>
              <SelectTrigger>
                <SelectValue placeholder="Sem categoria" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="none">Sem categoria</SelectItem>
                {categories.map((cat) => (
                  <SelectItem key={cat.id} value={cat.id}>
                    {cat.nome}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-2">
            <Label>Centro de custo</Label>
            <CostCenterSelect
              companyId={(transaction as any)?.company_id}
              value={costCenterId}
              onChange={setCostCenterId}
            />
          </div>

          <div className="space-y-2">
            <ExpensePaymentSplitsField
              total={parseFloat(valor) || 0}
              rows={paymentRows}
              onChange={(rows) => {
                setPaymentRows(rows);
                setPaymentError(null);
              }}
              hint="Pode dividir a despesa em várias formas de pagamento (ex.: parte em dinheiro, parte no PIX, parte no cartão)."
            />
            {paymentError && (
              <p className="text-xs font-semibold text-rose-600">{paymentError}</p>
            )}
          </div>

          <div className="space-y-2">
            <Label>Observação</Label>
            <Textarea
              value={observacao}
              onChange={(e) => setObservacao(e.target.value)}
              placeholder="Observações"
              rows={2}
            />
          </div>

          {/* Anexo */}
          <div className="space-y-2">
            <Label>Documento / Guia</Label>
            <input
              ref={fileInputRef}
              type="file"
              accept=".pdf,.jpg,.jpeg,.png,.webp"
              className="hidden"
              onChange={(e) => {
                const files = Array.from(e.target.files || []);
                if (files.length > 0) {
                  setAnexoFiles(prev => [...prev, ...files]);
                  // Limpar o valor do input para permitir selecionar o mesmo arquivo novamente
                  if (fileInputRef.current) fileInputRef.current.value = "";
                }
              }}
              multiple
            />
            
            <div className="space-y-2">
              {/* Arquivos já existentes */}
              {existingAttachments.filter(att => !removedAttachmentIds.includes(att.id)).map((att) => (
                <div key={att.id} className="flex items-center gap-2 p-2 rounded-md border border-input bg-muted/30">
                  <FileText className="h-4 w-4 text-muted-foreground shrink-0" />
                  <button
                    type="button"
                    onClick={async () => {
                      const url = await resolveStorageUrl(att.file_url, "company-documents");
                      if (url) window.open(url, "_blank", "noopener,noreferrer");
                    }}
                    className="text-sm text-primary hover:underline truncate flex-1 flex items-center gap-1 text-left"
                  >
                    <ExternalLink className="h-3 w-3" /> {att.file_name || "Documento"}
                  </button>
                  <Button variant="ghost" size="sm" className="h-6 w-6 p-0" onClick={() => setRemovedAttachmentIds(prev => [...prev, att.id])}>
                    <X className="h-3 w-3" />
                  </Button>
                </div>
              ))}

              {/* Novos arquivos selecionados */}
              {anexoFiles.map((file, index) => (
                <div key={index} className="flex items-center gap-2 p-2 rounded-md border border-input bg-emerald-50/50">
                  <FileText className="h-4 w-4 text-emerald-600 shrink-0" />
                  <span className="text-sm truncate flex-1">{file.name}</span>
                  <Button variant="ghost" size="sm" className="h-6 w-6 p-0" onClick={() => setAnexoFiles(prev => prev.filter((_, i) => i !== index))}>
                    <X className="h-3 w-3" />
                  </Button>
                </div>
              ))}

              <div
                onDragOver={handleDragOver}
                onDragLeave={handleDragLeave}
                onDrop={handleDrop}
                className={cn(
                  "relative w-full h-20 border-2 border-dashed border-slate-300 hover:border-primary hover:bg-primary/5 rounded-lg flex flex-col items-center justify-center transition-all cursor-pointer group",
                  isDragging && "border-primary bg-primary/10 scale-[1.01] ring-4 ring-primary/10"
                )}
                onClick={() => fileInputRef.current?.click()}
              >
                <Paperclip className={cn("h-5 w-5 mb-1 text-slate-400 group-hover:text-primary transition-colors", isDragging && "text-primary animate-bounce")} />
                <span className="text-[11px] font-semibold text-center px-4">
                  {isDragging ? "Solte os arquivos aqui" : "Clique para anexar ou arraste as notas aqui"}
                </span>
              </div>
            </div>
          </div>

          <div className="flex items-center space-x-2 py-2">
            <Checkbox 
              id="edit-semDocumentoFiscal" 
              checked={semDocumentoFiscal} 
              onCheckedChange={(checked) => setSemDocumentoFiscal(checked as boolean)}
            />
            <Label 
              htmlFor="edit-semDocumentoFiscal" 
              className="text-sm font-medium leading-none cursor-pointer text-muted-foreground"
            >
              Sem respaldo fiscal
            </Label>
          </div>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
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
              updateMutation.mutate();
            }}
            disabled={updateMutation.isPending || uploading || !descricao.trim() || !valor}
          >
            {updateMutation.isPending || uploading ? "Salvando..." : "Salvar"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};

export default TransactionEditDialog;
