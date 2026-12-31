import { usePersistentFilter } from "@/hooks/usePersistentFilter";
import { useState, useRef, useEffect, useMemo } from "react";
import { useSearchParams } from "react-router-dom";
import CostCenterSelect from "@/components/app/financeiro/CostCenterSelect";

import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { format, parseISO, isWithinInterval, startOfDay, endOfDay } from "date-fns";
import { ptBR } from "date-fns/locale";
import * as XLSX from "xlsx";
import JSZip from "jszip";
import { saveAs } from "file-saver";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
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
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
  DialogFooter,
} from "@/components/ui/dialog";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { toast } from "sonner";
import { 
  Plus, 
  Pencil, 
  Wallet,
  Trash2, 
  CheckCircle2, 
  XCircle,
  ArrowUpCircle,
  ArrowDownCircle,
  Filter,
  Search,
  Upload,
  Download,
  Trash,
  Eye,
  FileText,
  CheckSquare,
  Tag,
  MoreHorizontal,
  ChevronDown,
  ChevronUp,
  Users,
  Paperclip,
  ExternalLink,
  X,
  Image as ImageIcon,
  AlertCircle,
  Clock,
  Hash,
  Receipt,
  Gavel,
  Slash,
  Ban,
  Calendar,
  Settings2,
  MessageCircle,
} from "lucide-react";

import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
  DropdownMenuCheckboxItem,
  DropdownMenuLabel,
} from "@/components/ui/dropdown-menu";

import { Checkbox } from "@/components/ui/checkbox";
import { getIconComponent, getColorClass } from "@/lib/category-icons";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { Separator } from "@/components/ui/separator";
import TransacoesImportDialog from "./TransacoesImportDialog";
import {
  Pagination,
  PaginationContent,
  PaginationItem,
  PaginationLink,
  PaginationNext,
  PaginationPrevious,
  PaginationEllipsis,
} from "@/components/ui/pagination";
import { useMediaViewer } from "@/components/ui/MediaViewer";
import { useClientThemeClasses } from "@/hooks/useClientThemeClasses";
import { cn } from "@/lib/utils";
import { DatePickerWithRange } from "@/components/ui/date-range-picker";
import { DateRange } from "react-day-picker";
import { resolveCodeAsync } from "@/lib/financial-codes";
import { PAYMENT_METHOD_CATALOG, normalizePaymentMethod } from "@/lib/payment-methods";
import ExpensePaymentSplitsField from "@/components/cliente/ExpensePaymentSplitsField";
import {
  expensePaymentPayload,
  expenseSplitsToRows,
  formatExpenseSplits,
  parseExpensePaymentRows,
  readExpensePaymentSplits,
  validateExpenseSplits,
  type ExpensePaymentRow,
  type ExpensePaymentSplit,
} from "@/lib/expense-payment-splits";


interface TransacoesTabProps {
  companyId: string;
  competencia: string;
  competencias?: string[];
}


interface CompanyMember {
  id: string;
  nome: string;
}

interface TransactionAttachment {
  id: string;
  file_url: string;
  file_name: string | null;
  content_type: string | null;
  isLegacy?: boolean;
}

interface Transaction {
  id: string;
  tipo: string;
  origem: string;
  descricao: string;
  valor: number;
  data_vencimento: string;
  hora_lancamento?: string | null;
  data_pagamento: string | null;
  competencia: string;
  status: string;
  categoria_id: string | null;
  _categoryName?: string | null;
  reference_id: string | null;
  reference_type: string | null;
  bank_account_id?: string | null;
  forma_pagamento?: string | null;
  forma_pagamento_detalhe?: ExpensePaymentSplit[] | null;
  observacao: string | null;
  member_id?: string | null;
  _memberName?: string | null;
  numero_nota?: string | null;
  numero_processo?: string | null;
  numero_processo_final?: string[] | null;
  comprovante_url?: string | null;
  attachments?: TransactionAttachment[];
  sem_documento_fiscal?: boolean;
  codigo_extrato?: string | null;
  aguardando_nota_fiscal?: boolean;
  nota_status?: 'normal' | 'inutilizada' | 'cancelada';
  revisado?: boolean;
  revisado_em?: string | null;
  revisado_por?: string | null;
  fiscal_invoice?: {
    id: string;
    status: string;
    spedy_invoice_id: string;
    invoice_number: string | null;
  } | null;
}

interface Category {
  id: string;
  nome: string;
  tipo: string;
  icone: string | null;
  cor: string | null;
}

interface ExpenseCategory {
  id: string;
  nome: string;
}

const formatCurrency = (value: number) => {
  return new Intl.NumberFormat('pt-BR', {
    style: 'currency',
    currency: 'BRL'
  }).format(value);
};

const getTransactionDocuments = (transaction: Transaction): TransactionAttachment[] => {
  const attachments = transaction.attachments || [];
  const urls = new Set(attachments.map((attachment) => attachment.file_url));

  if (transaction.comprovante_url && !urls.has(transaction.comprovante_url)) {
    return [
      ...attachments,
      {
        id: `legacy-${transaction.comprovante_url}`,
        file_url: transaction.comprovante_url,
        file_name: "Documento atual",
        content_type: null,
        isLegacy: true,
      },
    ];
  }

  return attachments;
};

const getOrigemLabel = (origem: string) => {
  const labels: Record<string, string> = {
    manual: "Manual",
    imposto: "Imposto",
    parcelamento: "Parcelamento",
    despesa_fixa: "Despesa Fixa",
    extrato: "Extrato",
    fiscal_nfe: "NFe",
    fiscal_nfce: "NFCe",
    fiscal_extrato: "Extrato Fiscal",
    fiscal_nfe_imobilizado: "Imobilizado",
    fiscal_nfe_comercializacao: "Compra Produtos",
    despesa_funcionario: "Prestação de Contas",
    complemento_adiantamento: "Compl. Adiantamento",
    adiantamento: "Adiantamento",
    nfse_cliente: "NFS-e Cliente",
    pdv: "PDV",
    site: "Site",
    salario: "Salário",
    folha_pagamento: "Folha de Pagamento",
    bonificacao: "Bonificação",
    producao: "Produção",
  };
  return labels[origem] || origem;
};


const getStatusBadge = (status: string) => {
  switch (status) {
    case "pago":
      return <Badge className="bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-400">Pago</Badge>;
    case "pendente":
      return <Badge className="bg-yellow-100 text-yellow-700 dark:bg-yellow-900/30 dark:text-yellow-400">Pendente</Badge>;
    case "atrasado":
      return <Badge variant="destructive">Atrasado</Badge>;
    case "cancelado":
      return <Badge variant="secondary">Cancelado</Badge>;
    default:
      return <Badge variant="outline">{status}</Badge>;
  }
};

const formatCurrencyInput = (raw: string) => {
  const digits = (raw || "").replace(/\D/g, "");
  if (!digits) return "";
  const numeric = parseInt(digits, 10) / 100;
  return numeric.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
};

export default function TransacoesTab({ companyId, competencia, competencias }: TransacoesTabProps) {
  const competenciaList = competencias && competencias.length > 0 ? competencias : [competencia];
  const competenciaAnchor = competenciaList[competenciaList.length - 1];

  const queryClient = useQueryClient();
  const { isDark, theme: clientTheme } = useClientThemeClasses();
  const { openMedia } = useMediaViewer();
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [isImportDialogOpen, setIsImportDialogOpen] = useState(false);
  const [isExportDialogOpen, setIsExportDialogOpen] = useState(false);
  const [exportColumns, setExportColumns] = useState<Record<string, boolean>>({
    "Tipo": true,
    "Descrição": true,
    "Valor": true,
    "Data": true,
    "Hora": true,
    "Competência": true,
    "Categoria": true,
    "Origem": true,
    "Forma de Pagamento": true,
    "Status": true,
    "Nº Nota Fiscal": true,
    "N° do Processo": true,
    "Colaborador": true,
    "Sem Doc. Fiscal": true,
    "Observações": true,
    "Documentos": true
  });
  const [editingTransaction, setEditingTransaction] = useState<Transaction | null>(null);
  const [filterType, setFilterType] = useState<string>("all");
  const [filterCategoryId, setFilterCategoryId] = useState<string>("all");
  const [filterMemberId, setFilterMemberId] = useState<string>("all");
  const [viewingTransaction, setViewingTransaction] = useState<Transaction | null>(null);
  const [currentPage, setCurrentPage] = useState(1);
  const [isPayrollDialogOpen, setIsPayrollDialogOpen] = useState(false);
  const [isPrestacaoContasOpen, setIsPrestacaoContasOpen] = useState(false);
  const [prestacaoData, setPrestacaoData] = useState({
    data_pagamento: "",
    valor_pendente: 0,
    valor_pago: "",
    numero_processo: "",
    numero_processo_final: [] as string[],
    transaction_id: "",
  });
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [searchTerm, setSearchTerm] = usePersistentFilter("TransacoesTab:searchTerm", "");
  const [isBatchEditOpen, setIsBatchEditOpen] = useState(false);
  const [batchEditData, setBatchEditData] = useState({
    categoria_id: "",
    status: "",
    data_vencimento: "",
    sem_documento_fiscal: null as boolean | null,
    aguardando_nota_fiscal: null as boolean | null,
    observacao: "",
    numero_nota: "",
    numero_processo: "",
    numero_processo_final: [] as string[],
  });
  const [filterDoc, setFilterDoc] = useState<string>("all");
  const [saldoInicialInput, setSaldoInicialInput] = useState("");
  const [isEditingSaldo, setIsEditingSaldo] = useState(false);
  const [cashInitialInput, setCashInitialInput] = useState("");
  const [isEditingCash, setIsEditingCash] = useState(false);
  const itemsPerPage = 25;
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [anexoFiles, setAnexoFiles] = useState<File[]>([]);
  const [existingAnexos, setExistingAnexos] = useState<TransactionAttachment[]>([]);
  const [removedAttachmentIds, setRemovedAttachmentIds] = useState<string[]>([]);
  const [removeAnexo, setRemoveAnexo] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [sortConfig, setSortConfig] = useState<{ key: string; direction: 'asc' | 'desc' } | null>({
    key: 'data_vencimento',
    direction: 'asc'
  });
  const [dateRange, setDateRange] = useState<DateRange | undefined>(undefined);
  const [visibleColumns, setVisibleColumns] = useState<Record<string, boolean>>({
    "tipo": true,
    "descricao": true,
    "codigo_extrato": true,
    "numero_nota": true,
    "numero_processo": true,
    "numero_processo_final": true,
    "origem": true,
    "categoria": true,
    "data": true,
    "hora": true,
    "forma_pagamento": true,
    "valor": true,
    "saldo": true,
    "status": true,
    "doc_fiscal": true,
    "anexos": true,
    "acoes": true
  });
  const [filterStatus, setFilterStatus] = usePersistentFilter<string>("TransacoesTab:filterStatus:v2", "all");

  const [formData, setFormData] = useState({
    tipo: "despesa" as "receita" | "despesa" | "prestacao_contas" | "adiantamento" | "complemento_adiantamento",
    descricao: "",
    valor: "",
    data_vencimento: "",
    hora_lancamento: "",
    categoria_id: "",
    observacao: "",
    member_id: "",
    numero_nota: "",
    numero_processo: "",
    numero_processo_final: [] as string[],
    sem_documento_fiscal: false,
    codigo_extrato: "",
    aguardando_nota_fiscal: false,
    nota_status: 'normal' as 'normal' | 'inutilizada' | 'cancelada',
    data_pagamento: "", // Campo para prestação de contas
    status: "pago",
    forma_pagamento: "",
    bank_account_id: "",
    cost_center_id: "" as string | null,
  });
  const [showReferencias, setShowReferencias] = useState(false);
  const [formErrors, setFormErrors] = useState<{ descricao?: string; valor?: string }>({});
  const [paymentRows, setPaymentRows] = useState<ExpensePaymentRow[]>([{ method: "", amount: "" }]);
  const [paymentError, setPaymentError] = useState<string | null>(null);

  const { data: bankAccounts = [] } = useQuery({
    queryKey: ["company-bank-accounts-select", companyId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("company_bank_accounts")
        .select("id, banco, agencia, conta, tipo_conta, ativo")
        .eq("company_id", companyId)
        .order("banco");
      if (error) throw error;
      return (data || []).filter((a: any) => a.ativo !== false);
    },
    enabled: !!companyId,
  });


  useEffect(() => {
    const handleFilterNoDocs = () => {
      setFilterDoc("without");
      setCurrentPage(1);
    };

    window.addEventListener('filter-no-docs', handleFilterNoDocs);
    return () => window.removeEventListener('filter-no-docs', handleFilterNoDocs);
  }, []);

  // Função para exportar lançamentos
  const handleExport = () => {
    if (transactions.length === 0) {
      toast.error("Nenhum lançamento para exportar");
      return;
    }

    const exportData = transactions.filter(t => t.status !== 'cancelado').map(t => {
      const transactionDocs = getTransactionDocuments(t);
      const docLinks: Record<string, string> = {};
      
      if (exportColumns["Documentos"]) {
        transactionDocs.forEach((doc, index) => {
          docLinks[`Documento ${index + 1}`] = doc.file_url;
        });
      }

      const row: Record<string, any> = {};
      if (exportColumns["Tipo"]) row["Tipo"] = t.tipo === 'receita' ? 'Receita' : (t.origem === 'prestacao_contas' ? 'Prestação de Contas' : 'Despesa');
      if (exportColumns["Descrição"]) row["Descrição"] = t.descricao;
      if (exportColumns["Valor"]) row["Valor"] = Number(t.valor).toFixed(2).replace('.', ',');
      if (exportColumns["Data"]) row["Data"] = format(parseISO(t.data_vencimento), "dd/MM/yyyy");
      if (exportColumns["Hora"]) row["Hora"] = t.hora_lancamento?.slice(0, 5) || "";
      if (exportColumns["Competência"]) row["Competência"] = t.competencia;
      if (exportColumns["Categoria"]) row["Categoria"] = getCategoryName(t);
      if (exportColumns["Origem"]) row["Origem"] = getOrigemLabel(t.origem);
      if (exportColumns["Forma de Pagamento"]) row["Forma de Pagamento"] = resolvePaymentMethodLabel(t);
      if (exportColumns["Status"]) row["Status"] = t.status === 'pago' ? 'Pago' : (t.status === 'atrasado' ? 'Atrasado' : 'Pendente');
      if (exportColumns["Nº Nota Fiscal"]) row["Nº Nota Fiscal"] = t.numero_nota || "-";
      if (exportColumns["N° do Processo"]) row["N° do Processo"] = t.numero_processo || "-";
      if (exportColumns["Colaborador"]) row["Colaborador"] = (t as any)._memberName || "-";
      if (exportColumns["Sem Doc. Fiscal"]) row["Sem Doc. Fiscal"] = t.sem_documento_fiscal ? "Sim" : "Não";
      if (exportColumns["Observações"]) row["Observações"] = t.observacao || "";
      
      return { ...row, ...docLinks };
    });

    const ws = XLSX.utils.json_to_sheet(exportData);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Lançamentos");
    
    const competenciaFormatted = format(parseISO(`${competencia}-01`), "MM-yyyy");
    XLSX.writeFile(wb, `lancamentos_${competenciaFormatted}.xlsx`);
    toast.success("Lançamentos exportados com sucesso!");
  };

  // Função para exportar documentos anexados
  const handleExportDocuments = async () => {
    const allTransactions = [...transactions, ...employeeExpenseTransactions].filter(t => t.status !== 'cancelado');
    const withDocs = allTransactions.flatMap(t => getTransactionDocuments(t).map((doc, index) => ({ transaction: t, doc, index })));
    
    if (withDocs.length === 0) {
      toast.error("Nenhum documento anexado para exportar");
      return;
    }

    toast.info(`Preparando ${withDocs.length} documento(s) em um arquivo ZIP...`);
    const zip = new JSZip();

    for (const { transaction: t, doc, index } of withDocs) {
      try {
        const url = doc.file_url;
        const response = await fetch(url);
        if (!response.ok) throw new Error("Falha ao baixar arquivo");
        const blob = await response.blob();
        
        const ext = (doc.file_name || url).split(".").pop()?.split("?")[0] || "pdf";
        const safeName = t.descricao.replace(/[^a-zA-Z0-9À-ÿ\s-]/g, "").trim().replace(/\s+/g, "_").substring(0, 50);
        const fileName = `${safeName}_${t.id.substring(0, 8)}_${index + 1}.${ext}`;
        
        zip.file(fileName, blob);
      } catch (error) {
        console.error("Erro ao processar documento:", t.descricao, error);
      }
    }

    try {
      const content = await zip.generateAsync({ type: "blob" });
      const competenciaFormatted = format(parseISO(`${competencia}-01`), "MM-yyyy");
      saveAs(content, `documentos_${competenciaFormatted}.zip`);
      toast.success("Arquivo ZIP gerado com sucesso!");
    } catch (error) {
      console.error("Erro ao gerar ZIP:", error);
      toast.error("Erro ao gerar arquivo compactado");
    }
  };

  // Buscar transações
  const { data: transactions = [], isLoading } = useQuery({
    queryKey: ["financial-transactions", companyId, competenciaList],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("company_financial_transactions")
        .select("*, company_members(nome), company_financial_transaction_attachments(*), fiscal_invoices(id, status, spedy_invoice_id, invoice_number)")
        .eq("company_id", companyId)
        .in("competencia", competenciaList)
        .order("data_vencimento")
        .order("hora_lancamento", { nullsFirst: false });


      if (error) throw error;
      return (data || []).map((t: any) => ({
        ...t,
        _memberName: t.company_members?.nome || null,
        attachments: t.company_financial_transaction_attachments || [],
        fiscal_invoice: t.fiscal_invoices?.[0] || null,
      })) as (Transaction & { _memberName?: string | null })[];
    }
  });

  // Older sales and installments kept the payment method on their source record,
  // not on the financial transaction. Read it without changing historical data.
  const { data: sourcePaymentMethods = {}, isPending: isLoadingSourcePaymentMethods, isError: sourcePaymentMethodsError } = useQuery({
    queryKey: ["financial-cash-source-methods", companyId, transactions.map(t => `${t.reference_type}:${t.reference_id}:${t.id}`).join("|")],
    queryFn: async () => {
      const result: Record<string, string> = {};
      const saleIds = [...new Set(transactions.filter(t => t.reference_type === "sale" && t.reference_id && !t.forma_pagamento).map(t => t.reference_id as string))];
      const paymentIds = [...new Set(transactions.filter(t => t.reference_type === "sale_payment" && t.reference_id && !t.forma_pagamento).map(t => t.reference_id as string))];
      for (let i = 0; i < saleIds.length; i += 500) {
        const { data, error } = await supabase.from("sales").select("id, payment_method, revenue_generating").eq("company_id", companyId).in("id", saleIds.slice(i, i + 500));
        if (error) throw error;
        data?.forEach(sale => { if (sale.revenue_generating !== false && sale.payment_method) result[`sale:${sale.id}`] = sale.payment_method; });
      }
      for (let i = 0; i < paymentIds.length; i += 500) {
        const { data, error } = await supabase.from("sale_receivable_payments").select("id, forma_pagamento").eq("company_id", companyId).in("id", paymentIds.slice(i, i + 500));
        if (error) throw error;
        data?.forEach(payment => { if (payment.forma_pagamento) result[`sale_payment:${payment.id}`] = payment.forma_pagamento; });
      }
      return result;
    },
    enabled: !!companyId && transactions.some(t => (t.reference_type === "sale" || t.reference_type === "sale_payment") && t.reference_id && !t.forma_pagamento),
  });

  // Buscar dados da empresa para contato
  const { data: companyData } = useQuery({
    queryKey: ["company", companyId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("companies")
        .select("razao_social, nome_fantasia, telefone")
        .eq("id", companyId)
        .single();
      if (error) throw error;
      return data;
    },
  });

  // Saldos iniciais de banco e dinheiro para a competência
  const { data: monthlyBalance } = useQuery({
    queryKey: ["monthly-balance", companyId, competencia],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("company_monthly_balances")
        .select("*")
        .eq("company_id", companyId)
        .eq("competencia", competencia)
        .maybeSingle();

      if (error) throw error;
      return data;
    }
  });

  // Salvar saldo bancário inicial já existente
  const saveSaldoMutation = useMutation({
    mutationFn: async (valor: number) => {
      if (monthlyBalance) {
        const { data, error } = await supabase
          .from("company_monthly_balances")
          .update({ caixa_empresa: valor, updated_at: new Date().toISOString() })
          .eq("id", monthlyBalance.id).eq("company_id", companyId).select("id").single();
        if (error || !data) throw error || new Error("Saldo não atualizado");
      } else {
        const { error } = await supabase
          .from("company_monthly_balances")
          .insert({
            company_id: companyId,
            competencia,
            caixa_empresa: valor,
          });
        if (error) throw error;
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["monthly-balance", companyId, competencia] });
      toast.success("Saldo inicial em banco atualizado!");
      setIsEditingSaldo(false);
    },
    onError: () => {
      toast.error("Erro ao salvar saldo inicial em banco");
    }
  });

  const saveCashMutation = useMutation({
    mutationFn: async (valor: number) => {
      if (monthlyBalance) {
        const { data, error } = await supabase.from("company_monthly_balances")
          .update({ caixa_dinheiro_inicial: valor }).eq("id", monthlyBalance.id)
          .eq("company_id", companyId).select("id").single();
        if (error || !data) throw error || new Error("Saldo não atualizado");
      } else {
        const { error } = await supabase.from("company_monthly_balances")
          .insert({ company_id: companyId, competencia, caixa_dinheiro_inicial: valor });
        if (error) throw error;
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["monthly-balance", companyId, competencia] });
      toast.success("Dinheiro inicial atualizado!");
      setIsEditingCash(false);
    },
    onError: () => toast.error("Erro ao salvar dinheiro inicial"),
  });

  const saveBalanceBankMutation = useMutation({
    mutationFn: async (bankAccountId: string | null) => {
      if (monthlyBalance) {
        const { data, error } = await supabase.from("company_monthly_balances")
          .update({ bank_account_id: bankAccountId }).eq("id", monthlyBalance.id)
          .eq("company_id", companyId).select("id").single();
        if (error || !data) throw error || new Error("Conta não atualizada");
      } else {
        const { error } = await supabase.from("company_monthly_balances")
          .insert({ company_id: companyId, competencia, bank_account_id: bankAccountId });
        if (error) throw error;
      }
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["monthly-balance", companyId, competencia] }),
    onError: () => toast.error("Erro ao selecionar o banco"),
  });

  // Buscar categorias
  const { data: categories = [] } = useQuery({
    queryKey: ["financial-categories"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("financial_categories")
        .select("id, nome, tipo, icone, cor, ativo")
        .eq("ativo", true)
        .order("nome");

      if (error) throw error;
      return (data || []) as Category[];
    }
  });

  // Categorias de despesas operacionais (prestação de contas) - uses same financial_categories
  const { data: expenseCategories = [] } = useQuery({
    queryKey: ["financial-categories-for-expenses"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("financial_categories")
        .select("id, nome, icone, cor")
        .eq("ativo", true)
        .order("nome");

      if (error) throw error;
      return data as (ExpenseCategory & { icone?: string | null; cor?: string | null })[];
    }
  });

  // Fetch company members (employees) for linking advances
  const { data: companyMembers = [] } = useQuery({
    queryKey: ["company-members-list", companyId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("company_members")
        .select("id, nome")
        .eq("company_id", companyId)
        .eq("status", "ativo")
        .order("nome");
      if (error) throw error;
      return data as CompanyMember[];
    }
  });

  const { data: includeAppExpenses = false } = useQuery({
    queryKey: ["company-financial-settings", companyId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("company_financial_settings")
        .select("include_app_expenses_in_transactions")
        .eq("company_id", companyId)
        .maybeSingle();

      if (error) throw error;
      return data?.include_app_expenses_in_transactions ?? false;
    },
    enabled: !!companyId,
  });

  // Fetch employee expenses for this company and competence
  const { data: employeeExpenses = [] } = useQuery({
    queryKey: ["employee-expenses-for-transactions", companyId, competencia],
    queryFn: async () => {
      const [year, month] = competencia.split("-");
      const lastDay = new Date(Number(year), Number(month), 0).getDate();
      const startDate = `${competencia}-01`;
      const endDate = `${competencia}-${String(lastDay).padStart(2, "0")}`;

        const { data, error } = await supabase
          .from("employee_expenses")
          .select("*, company_members!employee_expenses_member_id_fkey(nome), financial_categories:categoria_id(id, nome)")
          .eq("company_id", companyId)
        .gte("data_despesa", startDate)
        .lte("data_despesa", endDate)
        .order("data_despesa");

      if (error) throw error;
      return data || [];
    },
    enabled: !!companyId && includeAppExpenses,
  });

  // Fetch fixed expenses for this company
  const { data: fixedExpensesData = [] } = useQuery({
    queryKey: ["fixed-expenses-for-transactions", companyId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("company_fixed_expenses")
        .select("id, descricao, valor, dia_vencimento, categoria_id, ativo")
        .eq("company_id", companyId)
        .eq("ativo", true);
      if (error) throw error;
      return data || [];
    },
  });

  // Fetch fixed expense values
  const fixedExpenseIds = fixedExpensesData.map((e: any) => e.id);
  const { data: fixedExpenseValues = [] } = useQuery({
    queryKey: ["fixed-expense-values-for-transactions", companyId, fixedExpenseIds.join(",")],
    queryFn: async () => {
      if (fixedExpenseIds.length === 0) return [];
      const { data, error } = await supabase
        .from("company_fixed_expense_values")
        .select("*")
        .in("fixed_expense_id", fixedExpenseIds)
        .order("vigencia_inicio", { ascending: false });
      if (error) throw error;
      return data || [];
    },
    enabled: fixedExpenseIds.length > 0,
  });

  // Helper to get fixed expense value for competence
  const getFixedExpenseValueForCompetence = (expenseId: string, expense: any): number => {
    const values = fixedExpenseValues.filter((v: any) => v.fixed_expense_id === expenseId);
    if (values.length === 0) return expense.valor || 0;
    const vigentes = values.filter((v: any) => {
      const inicioValido = v.vigencia_inicio <= competencia;
      const fimValido = !v.vigencia_fim || v.vigencia_fim >= competencia;
      return inicioValido && fimValido;
    });
    if (vigentes.length > 0) {
      vigentes.sort((a: any, b: any) => b.vigencia_inicio.localeCompare(a.vigencia_inicio));
      return vigentes[0].valor;
    }
    return expense.valor || 0;
  };

  // Automatic salary suggestions query removed as requested by user

  // Fetch employee bonuses for this competence
  const { data: employeeBonusesForTx = [] } = useQuery({
    queryKey: ["employee-bonuses-for-transactions", companyId, competencia],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("employee_bonuses")
        .select("*, employees:employee_id(nome)")
        .eq("company_id", companyId)
        .eq("competencia", competencia);
      if (error) throw error;
      return data || [];
    },
  });


  const { data: issuedInvoices = [] } = useQuery({
    queryKey: ["nfse-invoices-for-transactions", companyId, competencia],
    queryFn: async () => {
      const { data: requests, error } = await supabase
        .from("client_requests")
        .select(`
          id,
          protocol,
          subject,
          message,
          created_at,
          updated_at,
          client_request_messages (
            id,
            message,
            created_at
          )
        `)
        .eq("company_id", companyId)
        .eq("category", "nota_fiscal_servico")
        .eq("status", "concluida")
        .order("updated_at", { ascending: false });

      if (error) throw error;

      const invoices = (requests || []).filter(req => {
        const reqCompetencia = format(parseISO(req.updated_at), "yyyy-MM");
        if (reqCompetencia !== competencia) return false;
        const messages = req.client_request_messages || [];
        return messages.some((msg: any) => {
          const text = msg.message?.toLowerCase() || "";
          return text.includes("http") || text.includes("www.");
        });
      }).map(req => {
        let tomadorName = "";
        const tomadorMatch = req.message?.match(/Tomador:\s*(.+?)(?:\n|$)/i);
        if (tomadorMatch) tomadorName = tomadorMatch[1].trim();

        let valorNota = 0;
        const valorMatch = req.message?.match(/Valor(?:\s+do\s+Serviço)?:\s*R?\$?\s*([\d.,]+)/i);
        if (valorMatch) {
          valorNota = parseFloat(valorMatch[1].replace(/\./g, "").replace(",", ".")) || 0;
        }

        let nfNumber = "";
        const messages = req.client_request_messages || [];
        for (const msg of messages) {
          const nfMatch = (msg as any).message?.match(/(?:NFS-?e?|Nota\s*(?:Fiscal)?)\s*(?:n[°ºo.]?\s*)?#?\s*(\d+)/i);
          if (nfMatch) { nfNumber = nfMatch[1]; break; }
        }

        return {
          id: req.id,
          protocol: req.protocol,
          subject: req.subject,
          tomador: tomadorName,
          valor: valorNota,
          date: req.updated_at,
          nfNumber,
        };
      });

      return invoices;
    },
    enabled: !!companyId,
  });

  // Fetch store/PDV sales that already have NF issued
  const { data: issuedOrderSales = [] } = useQuery({
    queryKey: ["issued-order-sales-for-transactions", companyId, competencia],
    queryFn: async () => {
      const [year, month] = competencia.split("-");
      const lastDay = new Date(Number(year), Number(month), 0).getDate();
      const startDate = `${competencia}-01T00:00:00`;
      const endDate = `${competencia}-${String(lastDay).padStart(2, "0")}T23:59:59`;

      const { data, error } = await supabase
        .from("store_orders")
        .select("id, order_number, produto_nome, preco_total, created_at, customer_id, status, nota_fiscal_numero, nota_fiscal_url")
        .eq("company_id", companyId)
        .not("nota_fiscal_numero", "is", null)
        .not("nota_fiscal_url", "is", null)
        .neq("status", "cancelado")
        .gte("created_at", startDate)
        .lte("created_at", endDate)
        .order("created_at", { ascending: false });

      if (error) throw error;

      const grouped = new Map<string, {
        id: string;
        orderNumber: string | null;
        createdAt: string;
        total: number;
        nfNumber: string | null;
        items: string[];
      }>();

      for (const order of data || []) {
        const key = order.order_number || order.id;
        const existing = grouped.get(key);

        if (existing) {
          existing.total += Number(order.preco_total || 0);
          existing.items.push(order.produto_nome || "Item");
          if (!existing.nfNumber && order.nota_fiscal_numero) existing.nfNumber = order.nota_fiscal_numero;
        } else {
          grouped.set(key, {
            id: order.id,
            orderNumber: order.order_number,
            createdAt: order.created_at,
            total: Number(order.preco_total || 0),
            nfNumber: order.nota_fiscal_numero,
            items: [order.produto_nome || "Item"],
          });
        }
      }

      return Array.from(grouped.values());
    },
    enabled: !!companyId,
  });

  // Upload file helper
  const uploadTransactionFile = async (file: File, index = 0): Promise<string> => {
    const ext = file.name.split(".").pop();
    const safeBaseName = file.name.replace(/[^a-zA-Z0-9._-]/g, "_");
    const fileName = `${companyId}/lancamentos/${Date.now()}_${index}_${safeBaseName || `documento.${ext}`}`;
    const { error } = await supabase.storage.from("company-documents").upload(fileName, file);
    if (error) throw error;
    const { data: urlData } = await supabase.storage.from("company-documents").createSignedUrl(fileName, 60 * 60 * 24 * 365);
    return urlData?.signedUrl ?? "";
  };

  // Criar/Atualizar transação
  const saveMutation = useMutation({
    mutationFn: async (data: typeof formData) => {
      // Função para gerar código único se já existir (adiciona (2), (3), etc)
      const getUniqueCode = async (code: string, column: string, idToExclude?: string) => {
        let currentCode = code;
        let counter = 1;
        let isUnique = false;

        while (!isUnique) {
          const { data: existing } = await supabase
            .from("company_financial_transactions")
            .select("id")
            .eq("company_id", companyId)
            .filter(column, 'eq', currentCode)
            .maybeSingle();
          // If editing and the existing ID is the one we're editing, it's unique
          if (existing && idToExclude && existing.id === idToExclude) {
            isUnique = true;
          } else if (existing) {
            counter++;
            currentCode = `${code} (${counter})`;
          } else {
            isUnique = true;
          }
        }
        return currentCode;
      };

      const dataRef = data.data_vencimento || new Date().toISOString().slice(0, 10);

      let finalCodigoExtrato = data.codigo_extrato || null;
      let finalNumeroNota = data.numero_nota || null;

      if (editingTransaction?.codigo_extrato && !data.codigo_extrato) {
        finalCodigoExtrato = editingTransaction.codigo_extrato;
      } else if (editingTransaction?.codigo_extrato === data.codigo_extrato) {
        finalCodigoExtrato = editingTransaction.codigo_extrato;
      } else {
        // Único dentro do mês (mesmo código em outro mês é permitido)
        finalCodigoExtrato = await resolveCodeAsync(
          companyId,
          data.codigo_extrato,
          dataRef,
          editingTransaction?.codigo_extrato ?? null
        );
      }


      if (data.numero_nota) {
        finalNumeroNota = await getUniqueCode(data.numero_nota, "numero_nota", editingTransaction?.id);
      }

      const uploadedAttachments = await Promise.all(
        anexoFiles.map(async (file, index) => ({
          file_url: await uploadTransactionFile(file, index),
          file_name: file.name,
          content_type: file.type || null,
        }))
      );
      const keptExistingAnexos = existingAnexos.filter((attachment) => !removedAttachmentIds.includes(attachment.id));
      const allDocumentUrls = [
        ...keptExistingAnexos.map((attachment) => attachment.file_url),
        ...uploadedAttachments.map((attachment) => attachment.file_url),
      ];
      const comprovanteUrl = removeAnexo ? null : allDocumentUrls[0] || null;

      const isPrestacaoContas = data.tipo === 'prestacao_contas';
      const isAdiantamento = data.tipo === 'adiantamento';
      const isComplemento = data.tipo === 'complemento_adiantamento';
      
      // Use competencia explicitly from the context or calculate from data_vencimento
      // If we are editing, we usually want to keep the current competencia unless the user changed the date significantly
      let calculatedCompetencia = competencia;
      if (data.data_vencimento) {
        const date = parseISO(data.data_vencimento);
        calculatedCompetencia = format(date, "yyyy-MM");
      }

      
      const totalNum = parseFloat(data.valor.replace(/[^\d,]/g, '').replace(',', '.')) || 0;
      const splits = parseExpensePaymentRows(paymentRows, totalNum);
      const splitProblem = validateExpenseSplits(splits, totalNum);
      if (splitProblem) throw new Error(splitProblem);
      const payment = expensePaymentPayload(splits, totalNum);

      const payload: any = {
        company_id: companyId,
        tipo: (isPrestacaoContas || isAdiantamento || isComplemento) ? "despesa" : data.tipo,
        origem: isPrestacaoContas ? "prestacao_contas" : (isAdiantamento ? "adiantamento" : (isComplemento ? "complemento_adiantamento" : (editingTransaction?.origem === 'site' ? "site" : "manual"))),
        descricao: data.descricao,
        valor: totalNum,
        data_vencimento: data.data_vencimento,
        hora_lancamento: data.hora_lancamento || null,
        competencia: calculatedCompetencia,
        categoria_id: data.categoria_id || null,
        observacao: data.observacao || null,
        status: (data as any).status || (editingTransaction ? editingTransaction.status : "pendente"),
        member_id: data.member_id || null,
        numero_nota: finalNumeroNota,
        numero_processo: data.numero_processo || null,
        numero_processo_final: data.numero_processo_final || null,
        comprovante_url: comprovanteUrl,
        sem_documento_fiscal: data.sem_documento_fiscal,
        codigo_extrato: finalCodigoExtrato,
        aguardando_nota_fiscal: data.aguardando_nota_fiscal,
        nota_status: data.nota_status || 'normal',
        data_pagamento: data.data_pagamento || null,
        forma_pagamento: payment.forma_pagamento || data.forma_pagamento || null,
        forma_pagamento_detalhe: payment.forma_pagamento_detalhe,
        bank_account_id: (data as any).bank_account_id || null,
        cost_center_id: (data as any).cost_center_id || null,

      };

      if (editingTransaction) {
        // Despesas de funcionário são editadas na tabela employee_expenses
        if (editingTransaction.origem === 'despesa_funcionario' && editingTransaction.reference_id) {
          const { data: updatedExpense, error } = await (supabase as any)
            .from("employee_expenses")
            .update({
              descricao: data.descricao,
              valor: parseFloat(data.valor.replace(/[^\d,]/g, '').replace(',', '.')),
              data_despesa: data.data_vencimento,
              observacao: data.observacao || null,
              categoria_id: data.categoria_id || null,
              comprovante_url: comprovanteUrl,
              forma_pagamento: payment.forma_pagamento || data.forma_pagamento || null,
              forma_pagamento_detalhe: payment.forma_pagamento_detalhe,
            })
            .eq("id", editingTransaction.reference_id)
            .select("id");
          if (error) throw error;
          const expenseUpdated = (updatedExpense?.length ?? 0) > 0;
          if (!expenseUpdated && editingTransaction.id.startsWith("emp_")) throw new Error("A despesa não foi atualizada. Verifique sua permissão e tente novamente.");

          // Uma despesa já lançada possui uma linha financeira real, que também precisa ser atualizada.
          if (!editingTransaction.id.startsWith("emp_")) {
            const { data: updatedTransaction, error: transactionError } = await supabase
              .from("company_financial_transactions")
              .update({
                ...payload,
                origem: "despesa_funcionario",
              })
              .eq("id", editingTransaction.id)
              .eq("company_id", companyId)
              .select("id");
            if (transactionError) throw transactionError;
            if (!updatedTransaction?.length) throw new Error("O lançamento financeiro não foi atualizado. Verifique sua permissão e tente novamente.");

            const attachmentIdsToDelete = removedAttachmentIds.filter((id) => !id.startsWith("legacy-"));
            if (attachmentIdsToDelete.length > 0) {
              const { error: deleteError } = await supabase
                .from("company_financial_transaction_attachments")
                .delete()
                .in("id", attachmentIdsToDelete);
              if (deleteError) throw deleteError;
            }

            if (uploadedAttachments.length > 0) {
              const { error: attachmentError } = await supabase
                .from("company_financial_transaction_attachments")
                .insert(uploadedAttachments.map((attachment) => ({
                  transaction_id: editingTransaction.id,
                  ...attachment,
                })));
              if (attachmentError) throw attachmentError;
            }
          }
        } else if (editingTransaction.id.startsWith("order_nf_") || editingTransaction.id.startsWith("nfse_")) {
          // Se for uma transação virtual (venda ou NFSe), criamos um lançamento real no financeiro
          // Isso "promove" a transação virtual para uma real, permitindo edições permanentes
          const { data: inserted, error } = await supabase
            .from("company_financial_transactions")
            .insert({
              ...payload,
              reference_id: editingTransaction.reference_id,
              reference_type: editingTransaction.reference_type
            })
            .select("id")
            .single();
          if (error) throw error;

          if (inserted?.id && uploadedAttachments.length > 0) {
            const { error: attachmentError } = await supabase
              .from("company_financial_transaction_attachments")
              .insert(uploadedAttachments.map((attachment) => ({
                transaction_id: inserted.id,
                ...attachment,
              })));
            if (attachmentError) throw attachmentError;
          }
        } else {
          const { error } = await supabase
            .from("company_financial_transactions")
            .update(payload)
            .eq("id", editingTransaction.id);
          if (error) throw error;

          const attachmentIdsToDelete = removedAttachmentIds.filter((id) => !id.startsWith("legacy-"));
          if (attachmentIdsToDelete.length > 0) {
            const { error: deleteError } = await supabase
              .from("company_financial_transaction_attachments")
              .delete()
              .in("id", attachmentIdsToDelete);
            if (deleteError) throw deleteError;
          }

          if (uploadedAttachments.length > 0) {
            const { error: attachmentError } = await supabase
              .from("company_financial_transaction_attachments")
              .insert(uploadedAttachments.map((attachment) => ({
                transaction_id: editingTransaction.id,
                ...attachment,
              })));
            if (attachmentError) throw attachmentError;
          }
        }
      } else {
        const { data: inserted, error } = await supabase
          .from("company_financial_transactions")
          .insert(payload)
          .select("id")
          .single();
        if (error) throw error;

        if (inserted?.id && uploadedAttachments.length > 0) {
          const { error: attachmentError } = await supabase
            .from("company_financial_transaction_attachments")
            .insert(uploadedAttachments.map((attachment) => ({
              transaction_id: inserted.id,
              ...attachment,
            })));
          if (attachmentError) throw attachmentError;
        }

        // Auto-create advance confirmation if transaction has a member_id
        if (payload.member_id && inserted?.id) {
          await supabase.from("advance_confirmations").insert({
            company_id: companyId,
            member_id: payload.member_id,
            transaction_id: inserted.id,
            valor: payload.valor,
            descricao: payload.descricao,
          });
        }
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["financial-transactions", companyId, competenciaList] });
      queryClient.invalidateQueries({ queryKey: ["financial-transactions-dashboard", companyId] });
      queryClient.invalidateQueries({ queryKey: ["employee-expenses-financial"] });
      queryClient.invalidateQueries({ queryKey: ["saved-transactions", companyId] });
      toast.success(editingTransaction ? "Transação atualizada!" : "Transação criada!");
      handleCloseDialog();
    },
    onError: (error: any) => {
      console.error("Erro ao salvar transação:", error);
      let message = error?.message || "Erro ao salvar transação";
      if (message.includes("codigo_extrato")) {
        message = `Já existe um lançamento com o Código do Lançamento informado.`;
      }
      toast.error(message);
    }
  });

  // Atualizar status
  const updateStatusMutation = useMutation({
    mutationFn: async ({
      id,
      status,
      isEmployeeExpense,
      employeeExpenseId,
      referenceType,
      referenceId,
    }: {
      id: string;
      status: string;
      isEmployeeExpense?: boolean;
      employeeExpenseId?: string;
      referenceType?: string | null;
      referenceId?: string | null;
    }) => {
      if (isEmployeeExpense) {
        // Extract actual expense ID: from employeeExpenseId or from emp_-prefixed id
        const actualExpenseId = employeeExpenseId || id.replace(/^emp_/, '');
        const expenseStatus = status === "pago" ? "aprovada" : "pendente";
        const { error } = await supabase
          .from("employee_expenses")
          .update({ status: expenseStatus })
          .eq("id", actualExpenseId);
        if (error) throw error;
        if (!id.startsWith("emp_")) {
          const { error: txError } = await supabase
            .from("company_financial_transactions")
            .update({ status, data_pagamento: status === "pago" ? format(new Date(), "yyyy-MM-dd") : null })
            .eq("id", id);
          if (txError) throw txError;
        }
      } else if (status === "pago" && (id.startsWith("fix_") || id.startsWith("bonus_"))) {
        // Para despesas fixas ou bonificações virtuais, criamos um lançamento real ao marcar como pago
        const isFixed = id.startsWith("fix_");
        const actualId = isFixed ? id.replace("fix_", "") : id.replace("bonus_", "");
        
        // Buscar os dados da despesa ou bonificação para criar o lançamento
        let descricao = "";
        let valor = 0;
        let categoria_id = null;
        let origem = isFixed ? "despesa_fixa" : "bonificacao";

        if (isFixed) {
          const fe = fixedExpensesData.find((f: any) => f.id === actualId);
          if (fe) {
            descricao = fe.descricao;
            valor = getFixedExpenseValueForCompetence(fe.id, fe);
            categoria_id = fe.categoria_id;
          } else {
            throw new Error("Despesa fixa não encontrada");
          }
        } else {
          const bonus = employeeBonusesForTx.find((b: any) => b.id === actualId);
          if (bonus) {
            const empName = bonus.employees ? (Array.isArray(bonus.employees) ? bonus.employees[0]?.nome : (bonus.employees as any).nome) : "";
            descricao = `${bonus.descricao}${empName ? ` - ${empName}` : ""}`;
            valor = Number(bonus.valor);
          } else {
            throw new Error("Bonificação não encontrada");
          }
        }

        const { error } = await supabase
          .from("company_financial_transactions")
          .insert({
            company_id: companyId,
            tipo: "despesa",
            origem,
            descricao,
            valor,
            data_vencimento: format(new Date(), "yyyy-MM-dd"),
            data_pagamento: format(new Date(), "yyyy-MM-dd"),
            competencia,
            status: "pago",
            categoria_id,
            reference_id: actualId,
            reference_type: referenceType
          });
        if (error) throw error;
      } else {
        const updateData: { status: string; data_pagamento?: string | null } = { status };
        if (status === "pago") {
          updateData.data_pagamento = format(new Date(), "yyyy-MM-dd");
        } else {
          updateData.data_pagamento = null;
        }

        // Se for uma transação virtual (venda ou NFSe), não tentamos atualizar no banco de dados principal
        // a menos que seja para promover para um lançamento real
        if (!id.startsWith('order_nf_') && !id.startsWith('nfse_') && !id.startsWith('sal_')) {
          const { error } = await supabase
            .from("company_financial_transactions")
            .update(updateData)
            .eq("id", id);
          if (error) throw error;
        }

        // Lógica específica para estornar pedidos do site (cancelar o pedido original)
        if (status === 'cancelado' && (referenceType === 'store_order_nf' || referenceType === 'venda_nf_site' || referenceType === 'venda_nf_pdv')) {
          if (referenceId) {
            // Tenta buscar o order_number para cancelar todos os itens do mesmo pedido
            const { data: orderData } = await supabase
              .from("store_orders")
              .select("order_number")
              .eq("id", referenceId)
              .maybeSingle();

            if (orderData?.order_number) {
              await supabase
                .from("store_orders")
                .update({ status: 'cancelado' })
                .eq("order_number", orderData.order_number)
                .eq("company_id", companyId);
            } else {
              await supabase
                .from("store_orders")
                .update({ status: 'cancelado' })
                .eq("id", referenceId);
            }
          }
        }



        // Keep fiscal tax document in sync when transaction references an imposto
        if (referenceType === "tax_document" && referenceId) {
          const taxDocumentUpdate =
            status === "pago"
              ? {
                  pago: true,
                  data_pagamento: updateData.data_pagamento || format(new Date(), "yyyy-MM-dd"),
                  sem_imposto: false,
                  updated_at: new Date().toISOString(),
                }
              : {
                  pago: false,
                  data_pagamento: null,
                  comprovante_url: null,
                  updated_at: new Date().toISOString(),
                };

          const { error: taxDocumentError } = await supabase
            .from("company_tax_documents")
            .update(taxDocumentUpdate)
            .eq("id", referenceId);

          if (taxDocumentError) throw taxDocumentError;
        }
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["financial-transactions", companyId, competenciaList] });
      queryClient.invalidateQueries({ queryKey: ["financial-transactions-dashboard", companyId] });
      queryClient.invalidateQueries({ queryKey: ["employee-expenses-for-transactions", companyId, competenciaList] });
      queryClient.invalidateQueries({ queryKey: ["saved-transactions", companyId] });
      queryClient.invalidateQueries({ queryKey: ["company-tax-documents", companyId] });
      queryClient.invalidateQueries({ queryKey: ["company-tax-documents-progress", companyId] });
      queryClient.invalidateQueries({ queryKey: ["company-tax-documents-january-progress", companyId] });
      queryClient.invalidateQueries({ queryKey: ["pending-annual-taxes", companyId] });
      queryClient.invalidateQueries({ queryKey: ["overdue-monthly-taxes", companyId] });
      toast.success("Status atualizado!");
    },
    onError: () => {
      toast.error("Erro ao atualizar status");
    }
  });

  const updateReviewMutation = useMutation({
    mutationFn: async ({ id, revisado }: { id: string; revisado: boolean }) => {
      const { data: authData, error: authError } = await supabase.auth.getUser();
      if (authError) throw authError;
      if (!authData.user) throw new Error("Usuário não identificado");

      const { error } = await supabase
        .from("company_financial_transactions")
        .update({
          revisado,
          revisado_em: revisado ? new Date().toISOString() : null,
          revisado_por: revisado ? authData.user.id : null,
        })
        .eq("id", id)
        .eq("company_id", companyId);

      if (error) throw error;
    },
    onSuccess: (_, variables) => {
      queryClient.invalidateQueries({ queryKey: ["financial-transactions", companyId, competenciaList] });
      toast.success(variables.revisado ? "Lançamento marcado como revisado!" : "Revisão removida!");
    },
    onError: () => {
      toast.error("Não foi possível atualizar a revisão");
    },
  });

  const batchReviewMutation = useMutation({
    mutationFn: async ({ ids, revisado }: { ids: string[]; revisado: boolean }) => {
      const realIds = ids.filter(id => !id.startsWith("emp_") && !id.includes("_"));
      if (realIds.length === 0) throw new Error("Nenhum lançamento revisável selecionado");
      const { data: authData } = await supabase.auth.getUser();
      if (!authData.user) throw new Error("Usuário não identificado");
      const { error } = await supabase
        .from("company_financial_transactions")
        .update({
          revisado,
          revisado_em: revisado ? new Date().toISOString() : null,
          revisado_por: revisado ? authData.user.id : null,
        } as any)
        .in("id", realIds)
        .eq("company_id", companyId);
      if (error) throw error;
      return realIds.length;
    },
    onSuccess: (count, variables) => {
      queryClient.invalidateQueries({ queryKey: ["financial-transactions", companyId, competenciaList] });
      setSelectedIds(new Set());
      toast.success(variables.revisado ? `${count} lançamento(s) revisado(s)!` : `Revisão removida de ${count} lançamento(s)`);
    },
    onError: (err: any) => toast.error(err?.message || "Não foi possível revisar em lote"),
  });

  // Deletar transação
  const deleteMutation = useMutation({
    mutationFn: async ({ id, isEmployeeExpense }: { id: string; isEmployeeExpense?: boolean }) => {
      if (isEmployeeExpense) {
        const actualId = id.replace(/^emp_/, '');
        const { error } = await supabase
          .from("employee_expenses")
          .delete()
          .eq("id", actualId);
        if (error) throw error;
      } else if (id.startsWith('sal_') || id.startsWith('order_nf_') || id.startsWith('nfse_')) {
        // Sugestão de salário ou transação virtual (venda/nfse) sem registro no financeiro
        // Nenhuma ação necessária no banco de dados
        return;
      } else {
        const { error } = await supabase
          .from("company_financial_transactions")
          .delete()
          .eq("id", id);
        if (error) throw error;
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["financial-transactions", companyId, competencia] });
      queryClient.invalidateQueries({ queryKey: ["employee-expenses-for-transactions", companyId, competencia] });
      toast.success("Transação removida!");
    },
    onError: () => {
      toast.error("Erro ao remover transação");
    }
  });

  // Limpar transações baseadas em filtros
  const clearFilteredMutation = useMutation({
    mutationFn: async (filters: { 
      tipo?: string, 
      categoria_id?: string, 
      member_id?: string, 
      origem?: string,
      periodo?: boolean
    }) => {
      let query = supabase
        .from("company_financial_transactions")
        .delete()
        .eq("company_id", companyId)
        .eq("competencia", competencia);

      if (filters.tipo && filters.tipo !== "all") query = query.eq("tipo", filters.tipo);
      if (filters.categoria_id && filters.categoria_id !== "all") {
        if (filters.categoria_id === "sem_categoria") {
          query = query.is("categoria_id", null);
        } else {
          query = query.eq("categoria_id", filters.categoria_id);
        }
      }
      if (filters.member_id && filters.member_id !== "all") query = query.eq("member_id", filters.member_id);
      if (filters.origem && filters.origem !== "all") query = query.eq("origem", filters.origem);

      const { error } = await query;
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["financial-transactions", companyId, competencia] });
      toast.success("Lançamentos removidos com sucesso!");
    },
    onError: (error) => {
      console.error("Erro ao limpar lançamentos:", error);
      toast.error("Erro ao limpar lançamentos");
    }
  });

  // Post payroll net salaries as financial transactions
  const postPayrollMutation = useMutation({
    mutationFn: async () => {
      // Check if payroll transactions already exist for this competence
      const { data: existing } = await supabase
        .from("company_financial_transactions")
        .select("id")
        .eq("company_id", companyId)
        .eq("competencia", competencia)
        .eq("origem", "folha_pagamento")
        .limit(1);
      
      if (existing && existing.length > 0) {
        throw new Error("Já existem lançamentos de folha de pagamento para esta competência. Remova-os antes de lançar novamente.");
      }

      // Fetch payroll for this company + competence
      const { data: payrolls } = await supabase
        .from("payroll")
        .select("id, ano_mes, status")
        .eq("company_id", companyId)
        .eq("ano_mes", competencia);

      if (!payrolls || payrolls.length === 0) {
        throw new Error("Nenhuma folha de pagamento encontrada para esta competência. Processe a folha no módulo DP primeiro.");
      }

      const payrollIds = payrolls.map(p => p.id);

      // Fetch payroll items with employee names
      const { data: items } = await supabase
        .from("payroll_items")
        .select("*, employees:employee_id(nome, tipo_colaborador, razao_social)")
        .in("payroll_id", payrollIds);

      if (!items || items.length === 0) {
        throw new Error("Nenhum item de folha encontrado. Verifique se a folha foi processada.");
      }

      // Create transactions for each payroll item
      const txPayload = items
        .filter((item: any) => (item.salario_liquido || 0) > 0)
        .map((item: any) => {
          const emp = Array.isArray(item.employees) ? item.employees[0] : item.employees;
          const empName = emp?.tipo_colaborador === "prestador" 
            ? (emp?.razao_social || emp?.nome || "Funcionário") 
            : (emp?.nome || "Funcionário");
          return {
            company_id: companyId,
            tipo: "despesa",
            origem: "folha_pagamento",
            descricao: `Salário Líquido - ${empName}`,
            valor: item.salario_liquido,
            data_vencimento: `${competencia}-05`,
            competencia: competencia,
            status: "pendente",
            reference_id: item.id,
            reference_type: "payroll_item",
          };
        });

      if (txPayload.length === 0) {
        throw new Error("Nenhum salário líquido encontrado na folha.");
      }

      const { error } = await supabase
        .from("company_financial_transactions")
        .insert(txPayload);
      if (error) throw error;

      return txPayload.length;
    },
    onSuccess: (count) => {
      queryClient.invalidateQueries({ queryKey: ["financial-transactions", companyId, competencia] });
      toast.success(`${count} lançamento(s) de folha de pagamento criado(s) com sucesso!`);
      setIsPayrollDialogOpen(false);
    },
    onError: (error: any) => {
      toast.error(error?.message || "Erro ao lançar folha de pagamento");
      setIsPayrollDialogOpen(false);
    }
  });

  // Batch update status
  const batchUpdateStatusMutation = useMutation({
    mutationFn: async ({ ids, status }: { ids: string[]; status: string }) => {
      const VIRTUAL_PREFIXES = ["emp_", "sal_", "nfse_", "bonus_", "fix_", "fixed_", "order_nf_", "order_"];
      const isVirtual = (id: string) => VIRTUAL_PREFIXES.some(p => id.startsWith(p));
      const regularIds = ids.filter(id => !isVirtual(id));
      const employeeIds = ids.filter(id => id.startsWith("emp_")).map(id => id.replace(/^emp_/, ""));
      const selectedTransactions = allTransactions.filter(t => ids.includes(t.id));
      const insertedRows: Transaction[] = [];

      const BATCH_SIZE = 200;
      const chunk = <T,>(arr: T[]) => {
        const out: T[][] = [];
        for (let i = 0; i < arr.length; i += BATCH_SIZE) out.push(arr.slice(i, i + BATCH_SIZE));
        return out;
      };

      if (regularIds.length > 0) {
        const updateData: { status: string; data_pagamento?: string | null } = { status };
        updateData.data_pagamento = status === "pago" ? format(new Date(), "yyyy-MM-dd") : null;
        for (const batch of chunk(regularIds)) {
          const { data: updatedRows, error } = await supabase
            .from("company_financial_transactions")
            .update(updateData)
            .in("id", batch)
            .select("id");
          if (error) throw error;
          if ((updatedRows || []).length !== batch.length) {
            throw new Error("Alguns lançamentos reais não foram atualizados. Atualize a página e tente novamente.");
          }
        }
      }
      if (employeeIds.length > 0) {
        const expenseStatus = status === "pago" ? "aprovada" : "pendente";
        for (const batch of chunk(employeeIds)) {
          const { error } = await supabase
            .from("employee_expenses")
            .update({ status: expenseStatus })
            .in("id", batch);
          if (error) throw error;
        }
      }

      const taxDocumentIds = selectedTransactions
        .filter(t => !t.id.startsWith("emp_") && t.reference_type === "tax_document" && t.reference_id)
        .map(t => t.reference_id as string);

      if (taxDocumentIds.length > 0) {
        const taxDocumentUpdate = status === "pago"
          ? {
              pago: true,
              data_pagamento: format(new Date(), "yyyy-MM-dd"),
              sem_imposto: false,
              updated_at: new Date().toISOString(),
            }
          : {
              pago: false,
              data_pagamento: null,
              comprovante_url: null,
              updated_at: new Date().toISOString(),
            };

        for (const batch of chunk([...new Set(taxDocumentIds)])) {
          const { error } = await supabase
            .from("company_tax_documents")
            .update(taxDocumentUpdate)
            .in("id", batch);
          if (error) throw error;
        }
      }

      // Promover despesas fixas e bonificações virtuais para lançamentos reais quando status = pago
      if (status === "pago") {
        const fixedIds = ids.filter(id => id.startsWith("fix_")).map(id => id.replace(/^fix_/, ""));
        const bonusIds = ids.filter(id => id.startsWith("bonus_")).map(id => id.replace(/^bonus_/, ""));
        const today = format(new Date(), "yyyy-MM-dd");
        const rowsToInsert: any[] = [];
        const hasRealFixedExpense = (fixedId: string, descricao: string) => transactions.some(t =>
          t.status !== "cancelado" &&
          t.competencia === competencia &&
          t.origem === "despesa_fixa" &&
          (
            t.reference_id === fixedId ||
            t.descricao.toLowerCase() === descricao.toLowerCase()
          )
        );
        const hasRealBonus = (bonusId: string) => transactions.some(t =>
          t.status !== "cancelado" &&
          t.competencia === competencia &&
          t.origem === "bonificacao" &&
          t.reference_id === bonusId
        );

        for (const fid of fixedIds) {
          const fe = fixedExpensesData.find((f: any) => f.id === fid);
          if (!fe) continue;
          if (hasRealFixedExpense(fid, fe.descricao)) continue;
          const dia = String(fe.dia_vencimento || 10).padStart(2, "0");
          rowsToInsert.push({
            company_id: companyId,
            tipo: "despesa",
            origem: "despesa_fixa",
            descricao: fe.descricao,
            valor: getFixedExpenseValueForCompetence(fe.id, fe),
            data_vencimento: `${competencia}-${dia}`,
            data_pagamento: today,
            competencia,
            status: "pago",
            categoria_id: fe.categoria_id,
            reference_id: fid,
            reference_type: "fixed_expense",
          });
        }
        for (const bid of bonusIds) {
          const bonus: any = employeeBonusesForTx.find((b: any) => b.id === bid);
          if (!bonus) continue;
          if (hasRealBonus(bid)) continue;
          const empName = bonus.employees
            ? (Array.isArray(bonus.employees) ? bonus.employees[0]?.nome : bonus.employees.nome)
            : "";
          rowsToInsert.push({
            company_id: companyId,
            tipo: "despesa",
            origem: "bonificacao",
            descricao: `${bonus.descricao}${empName ? ` - ${empName}` : ""}`,
            valor: Number(bonus.valor),
            data_vencimento: today,
            data_pagamento: today,
            competencia,
            status: "pago",
            reference_id: bid,
            reference_type: "employee_bonus",
          });
        }
        if (rowsToInsert.length > 0) {
          for (const batch of chunk(rowsToInsert)) {
            const { data: inserted, error } = await supabase
              .from("company_financial_transactions")
              .insert(batch)
              .select("*");
            if (error) throw error;
            insertedRows.push(...(inserted || []).map((row) => ({
              ...row,
              forma_pagamento_detalhe: readExpensePaymentSplits(row.forma_pagamento_detalhe),
            })));
          }
        }
      }

      return { insertedRows };
    },
    onSuccess: (result, variables) => {
      const selected = new Set(variables.ids);
      const paymentDate = variables.status === "pago" ? format(new Date(), "yyyy-MM-dd") : null;
      queryClient.setQueryData<any[]>(["financial-transactions", companyId, competenciaList], (old) =>
        old
          ? [
              ...old.map(t => selected.has(t.id) ? { ...t, status: variables.status, data_pagamento: paymentDate } : t),
              ...((result?.insertedRows || []).filter(row => !old.some(t => t.id === row.id))),
            ]
          : old
      );
      queryClient.setQueryData<any[]>(["employee-expenses-for-transactions", companyId, competencia], (old) =>
        old?.map(exp => selected.has(`emp_${exp.id}`) ? { ...exp, status: variables.status === "pago" ? "aprovada" : "pendente" } : exp) ?? old
      );
      queryClient.invalidateQueries({ queryKey: ["financial-transactions", companyId, competenciaList] });
      queryClient.invalidateQueries({ queryKey: ["financial-transactions-dashboard", companyId] });
      queryClient.invalidateQueries({ queryKey: ["employee-expenses-for-transactions", companyId, competencia] });
      queryClient.invalidateQueries({ queryKey: ["saved-transactions", companyId] });
      queryClient.invalidateQueries({ queryKey: ["fixed-expenses-for-transactions", companyId] });
      queryClient.invalidateQueries({ queryKey: ["employee-bonuses-for-transactions", companyId, competencia] });
      queryClient.invalidateQueries({ queryKey: ["company-tax-documents", companyId] });
      queryClient.invalidateQueries({ queryKey: ["company-tax-documents-progress", companyId] });
      setSelectedIds(new Set());
      toast.success("Status atualizado em lote!");
    },

    onError: (err: any) => {
      console.error("[batchUpdateStatus] erro:", err);
      toast.error(`Erro ao atualizar em lote: ${err?.message || "erro desconhecido"}`);
    }
  });


  // Batch delete
  const batchDeleteMutation = useMutation({
    mutationFn: async (ids: string[]) => {
      const virtualPrefixes = ["emp_", "sal_", "nfse_", "bonus_", "fixed_", "order_"];
      const regularIds = ids.filter(id => !virtualPrefixes.some(p => id.startsWith(p)));
      const employeeIds = ids.filter(id => id.startsWith("emp_")).map(id => id.replace(/^emp_/, ""));
      
      if (regularIds.length > 0) {
        const { error } = await supabase
          .from("company_financial_transactions")
          .delete()
          .in("id", regularIds);
        if (error) throw error;
      }
      if (employeeIds.length > 0) {
        const { error } = await supabase
          .from("employee_expenses")
          .delete()
          .in("id", employeeIds);
        if (error) throw error;
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["financial-transactions", companyId, competenciaList] });
      queryClient.invalidateQueries({ queryKey: ["financial-transactions-dashboard", companyId] });
      queryClient.invalidateQueries({ queryKey: ["employee-expenses-for-transactions", companyId, competenciaList] });
      queryClient.invalidateQueries({ queryKey: ["saved-transactions", companyId] });
      setSelectedIds(new Set());
      toast.success("Lançamentos removidos em lote!");
    },
    onError: () => {
      toast.error("Erro ao remover em lote");
    }
  });

  // Batch edit fields
  const batchEditMutation = useMutation({
    mutationFn: async (data: typeof batchEditData) => {
      const ids = Array.from(selectedIds);
      const VIRTUAL_PREFIXES = ["emp_", "sal_", "nfse_", "bonus_", "fix_", "fixed_", "order_nf_", "order_"];
      const isVirtual = (id: string) => VIRTUAL_PREFIXES.some(prefix => id.startsWith(prefix));
      const regularIds = ids.filter(id => !isVirtual(id));
      const employeeIds = ids.filter(id => id.startsWith("emp_")).map(id => id.replace(/^emp_/, ""));
      const selectedTransactions = allTransactions.filter(t => ids.includes(t.id));
      const insertedRows: Transaction[] = [];

      const updatePayload: Record<string, any> = {};
      if (data.categoria_id) updatePayload.categoria_id = data.categoria_id;
      if (data.status) {
        updatePayload.status = data.status;
        if (data.status === "pago") updatePayload.data_pagamento = format(new Date(), "yyyy-MM-dd");
        else updatePayload.data_pagamento = null;
      }
      if (data.data_vencimento) updatePayload.data_vencimento = data.data_vencimento;
      if (data.sem_documento_fiscal !== null) updatePayload.sem_documento_fiscal = data.sem_documento_fiscal;
      if (data.aguardando_nota_fiscal !== null) updatePayload.aguardando_nota_fiscal = data.aguardando_nota_fiscal;
      if (data.observacao) updatePayload.observacao = data.observacao;
      if (data.numero_nota) updatePayload.numero_nota = data.numero_nota;
      if (data.numero_processo) updatePayload.numero_processo = data.numero_processo;
      if (data.numero_processo_final && data.numero_processo_final.length > 0) updatePayload.numero_processo_final = data.numero_processo_final;

      if (Object.keys(updatePayload).length === 0) return;

      if (regularIds.length > 0) {
        const { data: updatedRows, error } = await supabase
          .from("company_financial_transactions")
          .update(updatePayload as any)
          .in("id", regularIds)
          .select("id");
        if (error) throw error;
        if ((updatedRows || []).length !== regularIds.length) {
          throw new Error("Alguns lançamentos reais não foram atualizados. Atualize a página e tente novamente.");
        }
      }
      if (employeeIds.length > 0) {
        const empUpdate: Record<string, any> = {};
        if (data.categoria_id) empUpdate.categoria_id = data.categoria_id;
        if (data.status) empUpdate.status = data.status === "pago" ? "aprovada" : "pendente";
        if (data.data_vencimento) empUpdate.data_despesa = data.data_vencimento;
        if (data.observacao) empUpdate.observacao = data.observacao;
        if (Object.keys(empUpdate).length > 0) {
          const { error } = await supabase
            .from("employee_expenses")
            .update(empUpdate as any)
            .in("id", employeeIds);
          if (error) throw error;
        }
      }

      if (data.status) {
        const taxDocumentIds = selectedTransactions
          .filter(t => !t.id.startsWith("emp_") && t.reference_type === "tax_document" && t.reference_id)
          .map(t => t.reference_id as string);

        if (taxDocumentIds.length > 0) {
          const taxDocumentUpdate = data.status === "pago"
            ? {
                pago: true,
                data_pagamento: format(new Date(), "yyyy-MM-dd"),
                sem_imposto: false,
                updated_at: new Date().toISOString(),
              }
            : {
                pago: false,
                data_pagamento: null,
                comprovante_url: null,
                updated_at: new Date().toISOString(),
              };

          const uniqueTaxDocumentIds = [...new Set(taxDocumentIds)];
          const { error } = await supabase
            .from("company_tax_documents")
            .update(taxDocumentUpdate)
            .in("id", uniqueTaxDocumentIds);
          if (error) throw error;
        }
      }

      if (data.status === "pago") {
        const fixedIds = ids.filter(id => id.startsWith("fix_")).map(id => id.replace(/^fix_/, ""));
        const bonusIds = ids.filter(id => id.startsWith("bonus_")).map(id => id.replace(/^bonus_/, ""));
        const today = format(new Date(), "yyyy-MM-dd");
        const rowsToInsert: any[] = [];

        for (const fid of fixedIds) {
          const fe = fixedExpensesData.find((f: any) => f.id === fid);
          if (!fe) continue;
          const alreadyExists = transactions.some(t =>
            t.status !== "cancelado" &&
            t.competencia === competencia &&
            t.origem === "despesa_fixa" &&
            (t.reference_id === fid || t.descricao.toLowerCase() === fe.descricao.toLowerCase())
          );
          if (alreadyExists) continue;
          const dia = String(fe.dia_vencimento || 10).padStart(2, "0");
          rowsToInsert.push({
            company_id: companyId,
            tipo: "despesa",
            origem: "despesa_fixa",
            descricao: fe.descricao,
            valor: getFixedExpenseValueForCompetence(fe.id, fe),
            data_vencimento: `${competencia}-${dia}`,
            data_pagamento: today,
            competencia,
            status: "pago",
            categoria_id: fe.categoria_id,
            reference_id: fid,
            reference_type: "fixed_expense",
          });
        }

        for (const bid of bonusIds) {
          const bonus: any = employeeBonusesForTx.find((b: any) => b.id === bid);
          if (!bonus) continue;
          const alreadyExists = transactions.some(t =>
            t.status !== "cancelado" &&
            t.competencia === competencia &&
            t.origem === "bonificacao" &&
            t.reference_id === bid
          );
          if (alreadyExists) continue;
          const empName = bonus.employees
            ? (Array.isArray(bonus.employees) ? bonus.employees[0]?.nome : bonus.employees.nome)
            : "";
          rowsToInsert.push({
            company_id: companyId,
            tipo: "despesa",
            origem: "bonificacao",
            descricao: `${bonus.descricao}${empName ? ` - ${empName}` : ""}`,
            valor: Number(bonus.valor),
            data_vencimento: today,
            data_pagamento: today,
            competencia,
            status: "pago",
            reference_id: bid,
            reference_type: "employee_bonus",
          });
        }

        if (rowsToInsert.length > 0) {
          const { data: inserted, error } = await supabase
            .from("company_financial_transactions")
            .insert(rowsToInsert)
            .select("*");
          if (error) throw error;
          insertedRows.push(...(inserted || []).map((row) => ({
            ...row,
            forma_pagamento_detalhe: readExpensePaymentSplits(row.forma_pagamento_detalhe),
          })));
        }
      }

      return { insertedRows, status: data.status };
    },
    onSuccess: (result) => {
      if (result?.status) {
        const selected = new Set(selectedIds);
        const paymentDate = result.status === "pago" ? format(new Date(), "yyyy-MM-dd") : null;
        queryClient.setQueryData<any[]>(["financial-transactions", companyId, competenciaList], (old) =>
          old
            ? [
                ...old.map(t => selected.has(t.id) ? { ...t, status: result.status, data_pagamento: paymentDate } : t),
                ...((result.insertedRows || []).filter(row => !old.some(t => t.id === row.id))),
              ]
            : old
        );
        queryClient.setQueryData<any[]>(["employee-expenses-for-transactions", companyId, competencia], (old) =>
          old?.map(exp => selected.has(`emp_${exp.id}`) ? { ...exp, status: result.status === "pago" ? "aprovada" : "pendente" } : exp) ?? old
        );
      }
      queryClient.invalidateQueries({ queryKey: ["financial-transactions", companyId, competenciaList] });
      queryClient.invalidateQueries({ queryKey: ["financial-transactions-dashboard", companyId] });
      queryClient.invalidateQueries({ queryKey: ["employee-expenses-for-transactions", companyId, competencia] });
      queryClient.invalidateQueries({ queryKey: ["saved-transactions", companyId] });
      queryClient.invalidateQueries({ queryKey: ["fixed-expenses-for-transactions", companyId] });
      queryClient.invalidateQueries({ queryKey: ["employee-bonuses-for-transactions", companyId, competencia] });
      queryClient.invalidateQueries({ queryKey: ["company-tax-documents", companyId] });
      queryClient.invalidateQueries({ queryKey: ["company-tax-documents-progress", companyId] });
      setSelectedIds(new Set());
      setIsBatchEditOpen(false);
      setBatchEditData({
        categoria_id: "",
        status: "",
        data_vencimento: "",
        sem_documento_fiscal: null as any,
        aguardando_nota_fiscal: null as any,
        observacao: "",
        numero_nota: "",
        numero_processo: "",
        numero_processo_final: [],
      });
      toast.success("Lançamentos editados em lote!");
    },
    onError: () => {
      toast.error("Erro ao editar em lote");
    }
  });

  const selectByCurrentCategory = () => {
    if (filterCategoryId === "all") {
      toast.error("Selecione uma categoria no filtro primeiro");
      return;
    }
    
    const transactionsInView = paginatedTransactions.filter(t => 
      filterCategoryId === "sem_categoria" ? !t.categoria_id : t.categoria_id === filterCategoryId
    );
    
    if (transactionsInView.length === 0) {
      toast.error("Nenhum lançamento encontrado para esta categoria nesta página");
      return;
    }

    setSelectedIds(prev => {
      const next = new Set(prev);
      transactionsInView.forEach(t => next.add(t.id));
      return next;
    });
    
    toast.info(`${transactionsInView.length} lançamentos da categoria selecionados`);
  };

  const selectAllInCategory = () => {
    if (filterCategoryId === "all") {
      toast.error("Selecione uma categoria no filtro primeiro");
      return;
    }
    
    const filteredTxs = allTransactions.filter(t => 
      filterCategoryId === "sem_categoria" ? !t.categoria_id : t.categoria_id === filterCategoryId
    );
    
    if (filteredTxs.length === 0) {
      toast.error("Nenhum lançamento encontrado para esta categoria");
      return;
    }

    setSelectedIds(prev => {
      const next = new Set(prev);
      filteredTxs.forEach(t => next.add(t.id));
      return next;
    });
    
    toast.info(`Todos os ${filteredTxs.length} lançamentos da categoria selecionados`);
  };

  const toggleSelection = (id: string) => {
    setSelectedIds(prev => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const toggleAllOnPage = () => {
    const pageIds = paginatedTransactions.map(t => t.id);
    const allSelected = pageIds.every(id => selectedIds.has(id));
    setSelectedIds(prev => {
      const next = new Set(prev);
      pageIds.forEach(id => allSelected ? next.delete(id) : next.add(id));
      return next;
    });
  };

  const addAnexoFiles = (files: File[]) => {
    if (files.length === 0) return;
    setAnexoFiles(prev => [...prev, ...files]);
    setRemoveAnexo(false);
    toast.success(`${files.length} arquivo(s) adicionado(s)`);
  };

  const handleOpenDialog = (transaction?: Transaction) => {
    if (transaction) {
      setEditingTransaction(transaction);
      setFormData({
        tipo: (transaction.origem === 'adiantamento' ? 'adiantamento' : 
               transaction.origem === 'complemento_adiantamento' ? 'complemento_adiantamento' : 
               transaction.origem === 'prestacao_contas' ? 'prestacao_contas' : 
               transaction.tipo) as any,
        descricao: transaction.descricao,
        valor: transaction.valor.toString().replace('.', ','),
        data_vencimento: transaction.data_vencimento,
        hora_lancamento: transaction.hora_lancamento?.slice(0, 5) || "",
        categoria_id: transaction.categoria_id || "",
        observacao: transaction.observacao || "",
        member_id: transaction.member_id || "",
        numero_nota: transaction.numero_nota || "",
        numero_processo: transaction.numero_processo || "",
        numero_processo_final: Array.isArray(transaction.numero_processo_final) ? transaction.numero_processo_final : (transaction.numero_processo_final ? [transaction.numero_processo_final] : []),
        sem_documento_fiscal: transaction.sem_documento_fiscal || false,
        codigo_extrato: transaction.codigo_extrato || "",
        aguardando_nota_fiscal: transaction.aguardando_nota_fiscal || false,
        nota_status: transaction.nota_status || 'normal',
        data_pagamento: transaction.data_pagamento || "",
        status: transaction.status,
        bank_account_id: (transaction as any).bank_account_id || "",
        forma_pagamento: transaction.forma_pagamento || "",
        cost_center_id: (transaction as any).cost_center_id || "",

      });
      setExistingAnexos(getTransactionDocuments(transaction));
      setPaymentRows(expenseSplitsToRows(transaction.forma_pagamento_detalhe, transaction.forma_pagamento));
      setPaymentError(null);
    } else {
      setEditingTransaction(null);
      setFormData({
        tipo: "despesa",
        descricao: "",
        valor: "",
        data_vencimento: (() => {
          const today = format(new Date(), "yyyy-MM-dd");
          if (!competencia || !/^\d{4}-\d{2}$/.test(competencia) || today.startsWith(competencia)) return today;
          return `${competencia}-01`;
        })(),
        hora_lancamento: "",
        categoria_id: "",
        observacao: "",
        member_id: "",
        numero_nota: "",
        numero_processo: "",
        numero_processo_final: [],
        sem_documento_fiscal: false,
        codigo_extrato: "",
        aguardando_nota_fiscal: false,
        nota_status: 'normal',
        data_pagamento: "",
        status: "pago",
        bank_account_id: "",
        forma_pagamento: "",
        cost_center_id: "",

      });
      setExistingAnexos([]);
      setPaymentRows([{ method: "", amount: "" }]);
      setPaymentError(null);
    }
    setAnexoFiles([]);
    setRemovedAttachmentIds([]);
    setRemoveAnexo(false);
    setIsDialogOpen(true);
  };

  const handleOpenPrestacaoContas = (transaction: Transaction) => {
    setEditingTransaction(transaction);
    setPrestacaoData({
      data_pagamento: format(new Date(), "yyyy-MM-dd"),
      valor_pendente: transaction.valor,
      valor_pago: transaction.valor.toString().replace('.', ','),
      numero_processo: transaction.numero_processo || "",
      numero_processo_final: Array.isArray(transaction.numero_processo_final) ? transaction.numero_processo_final : (transaction.numero_processo_final ? [transaction.numero_processo_final as any] : []),
      transaction_id: transaction.id,
    });
    setFormData({
      tipo: 'prestacao_contas',
      descricao: transaction.descricao,
      valor: transaction.valor.toString().replace('.', ','),
      data_vencimento: transaction.data_vencimento,
      hora_lancamento: transaction.hora_lancamento?.slice(0, 5) || "",
      categoria_id: transaction.categoria_id || "",
      observacao: transaction.observacao || "",
      member_id: transaction.member_id || "",
      numero_nota: transaction.numero_nota || "",
      numero_processo: transaction.numero_processo || "",
      numero_processo_final: Array.isArray(transaction.numero_processo_final) ? transaction.numero_processo_final : (transaction.numero_processo_final ? [transaction.numero_processo_final as any] : []),
      sem_documento_fiscal: transaction.sem_documento_fiscal || false,
      codigo_extrato: transaction.codigo_extrato || "",
      aguardando_nota_fiscal: transaction.aguardando_nota_fiscal || false,
      nota_status: transaction.nota_status || 'normal',
      data_pagamento: format(new Date(), "yyyy-MM-dd"),
      status: transaction.status,
      bank_account_id: (transaction as any).bank_account_id || "",
      forma_pagamento: transaction.forma_pagamento || "",
      cost_center_id: (transaction as any).cost_center_id || "",

    });
    setExistingAnexos(getTransactionDocuments(transaction));
    setAnexoFiles([]);
    setRemovedAttachmentIds([]);
    setIsPrestacaoContasOpen(true);
  };

  const handleClosePrestacaoContas = () => {
    setIsPrestacaoContasOpen(false);
    setPrestacaoData({
      data_pagamento: "",
      valor_pendente: 0,
      valor_pago: "",
      numero_processo: "",
      numero_processo_final: [],
      transaction_id: "",
    });
    setEditingTransaction(null);
  };

  const handleCloseDialog = () => {
    setIsDialogOpen(false);
    setEditingTransaction(null);
    setAnexoFiles([]);
    setExistingAnexos([]);
    setRemovedAttachmentIds([]);
    setRemoveAnexo(false);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.descricao || !formData.valor || !formData.data_vencimento) {
      toast.error("Preencha os campos obrigatórios");
      return;
    }
    const totalNum = parseFloat(String(formData.valor).replace(/[^\d,]/g, '').replace(',', '.')) || 0;
    const problem = validateExpenseSplits(parseExpensePaymentRows(paymentRows, totalNum), totalNum);
    if (problem) {
      setPaymentError(problem);
      toast.error(problem);
      return;
    }
    setPaymentError(null);
    saveMutation.mutate(formData);
  };

  const getCategoryName = (transaction: Transaction) => {
    if (transaction._categoryName) return transaction._categoryName;
    if (!transaction.categoria_id) return "-";
    const category = categories.find(c => c.id === transaction.categoria_id);
    return category?.nome || "-";
  };

  const resolvePaymentMethodLabel = (transaction: Transaction): string => {
    const splitText = formatExpenseSplits(transaction.forma_pagamento_detalhe);
    if (splitText) return splitText;
    const raw = transaction.forma_pagamento
      || (transaction.reference_id ? sourcePaymentMethods[`${transaction.reference_type}:${transaction.reference_id}`] : null)
      || "";
    if (!raw) return "—";
    const match = PAYMENT_METHOD_CATALOG.find(p => p.value === normalizePaymentMethod(raw));
    return match ? match.label : raw;
  };

  const isEmployeeExpenseContext = editingTransaction?.origem === 'despesa_funcionario';
  const filteredCategories = isEmployeeExpenseContext
    ? expenseCategories
    : categories.filter(c => {
        return true;
        return true;
      });

  // Convert employee expenses to transaction-like objects (prestação de contas - não impacta caixa)
  const employeeExpenseTransactions: Transaction[] = (includeAppExpenses ? employeeExpenses : []).map((exp: any) => ({
    id: `emp_${exp.id}`,
    tipo: "prestacao_contas",
    origem: "despesa_funcionario",
    descricao: exp.descricao,
    valor: Number(exp.valor),
    data_vencimento: exp.data_despesa,
    data_pagamento: exp.data_despesa,
    competencia,
    status: exp.status === "aprovada" ? "pago" : "pendente",
    categoria_id: exp.categoria_id || null,
    _categoryName: exp.financial_categories?.nome || null,
    _memberName: exp.company_members?.nome || null,
    reference_id: exp.id,
    reference_type: "employee_expense",
    observacao: exp.observacao,
    member_id: exp.member_id,
    comprovante_url: exp.comprovante_url || exp.foto_url || null,
    forma_pagamento: exp.forma_pagamento || null,
    forma_pagamento_detalhe: exp.forma_pagamento_detalhe || null,
  }));

  // Convert NFS-e issued invoices to transaction-like objects (receita)
  const nfseTransactions: Transaction[] = issuedInvoices.map((inv: any) => ({
    id: `nfse_${inv.id}`,
    tipo: "receita",
    origem: "nfse_cliente",
    descricao: `NFS-e ${inv.nfNumber ? `#${inv.nfNumber}` : inv.protocol}${inv.tomador ? ` - ${inv.tomador}` : ""}`,
    valor: Number(inv.valor),
    data_vencimento: format(parseISO(inv.date), "yyyy-MM-dd"),
    data_pagamento: format(parseISO(inv.date), "yyyy-MM-dd"),
    competencia,
    status: "pago",
    categoria_id: null,
    _categoryName: null,
    reference_id: inv.id,
    reference_type: "nfse_cliente",
    observacao: inv.subject,
    member_id: null,
    _memberName: null,
    numero_nota: inv.nfNumber || null,
  }));

  // Convert store/PDV sales with issued NF to transaction-like objects (receita)
  const issuedOrderTransactions: Transaction[] = issuedOrderSales.map((sale: any) => ({
    id: `order_nf_${sale.orderNumber || sale.id}`,
    tipo: "receita",
    origem: "site",
    descricao: `Venda ${sale.orderNumber ? `Pedido #${sale.orderNumber}` : "com NF"}${sale.items?.length ? ` - ${sale.items[0]}` : ""}`,
    valor: Number(sale.total),
    data_vencimento: format(parseISO(sale.createdAt), "yyyy-MM-dd"),
    data_pagamento: format(parseISO(sale.createdAt), "yyyy-MM-dd"),
    competencia,
    status: "pago",
    categoria_id: null,
    _categoryName: null,
    reference_id: sale.id,
    reference_type: "store_order_nf",
    observacao: sale.orderNumber ? `Pedido #${sale.orderNumber}` : "Venda com nota fiscal emitida",
    member_id: null,
    _memberName: null,
    numero_nota: sale.nfNumber || null,
  }));


  // Convert fixed expenses to virtual transactions
  const [compYear, compMonth] = competencia.split("-");
  const fixedExpenseTransactions: Transaction[] = fixedExpensesData
    .filter((fe: any) => {
      // Exclude if already exists as a real transaction with origem 'despesa_fixa'
      return !transactions.some(t => t.origem === "despesa_fixa" && t.descricao.toLowerCase() === fe.descricao.toLowerCase());
    })
    .map((fe: any) => {
      const valor = getFixedExpenseValueForCompetence(fe.id, fe);
      const dia = String(fe.dia_vencimento || 10).padStart(2, "0");
      const dataVencimento = `${competencia}-${dia}`;
      return {
        id: `fix_${fe.id}`,
        tipo: "despesa",
        origem: "despesa_fixa",
        descricao: fe.descricao,
        valor,
        data_vencimento: dataVencimento,
        data_pagamento: null,
        competencia,
        status: "pendente",
        categoria_id: fe.categoria_id || null,
        _categoryName: null,
        reference_id: fe.id,
        reference_type: "fixed_expense",
        observacao: null,
        member_id: null,
        _memberName: null,
      };
    })
    .filter((t: Transaction) => t.valor > 0);

  // Salary transactions (Disabled as requested)
  const salaryTransactions: Transaction[] = [];

  // Convert bonuses to virtual transactions
  const bonusTransactions: Transaction[] = employeeBonusesForTx
    .filter((bonus: any) => {
      return !transactions.some(t =>
        t.status !== "cancelado" &&
        t.competencia === competencia &&
        t.origem === "bonificacao" &&
        t.reference_id === bonus.id
      );
    })
    .map((bonus: any) => {
      const empName = bonus.employees ? (Array.isArray(bonus.employees) ? bonus.employees[0]?.nome : bonus.employees.nome) : "";
      return {
        id: `bonus_${bonus.id}`,
        tipo: "despesa",
        origem: "bonificacao",
        descricao: `${bonus.descricao}${empName ? ` - ${empName}` : ""}`,
        valor: Number(bonus.valor),
        data_vencimento: `${competencia}-05`,
        data_pagamento: null,
        competencia,
        status: "pendente",
        categoria_id: null,
        _categoryName: null,
        reference_id: bonus.id,
        reference_type: "employee_bonus",
        observacao: bonus.observacao,
        member_id: null,
        _memberName: null,
      };
    });

  const isNotaInvalida = (t: any) => 
    t?.nota_status && ['cancelada', 'inutilizada'].includes(String(t.nota_status).toLowerCase());

  const compareTransactionDateTime = (a: Transaction, b: Transaction, direction: 'asc' | 'desc' = 'asc') => {
    const dateComparison = (a.data_vencimento || "").localeCompare(b.data_vencimento || "");
    if (dateComparison !== 0) return direction === 'asc' ? dateComparison : -dateComparison;

    const timeA = a.hora_lancamento?.slice(0, 8) || "";
    const timeB = b.hora_lancamento?.slice(0, 8) || "";
    if (!timeA && !timeB) return 0;
    if (!timeA) return 1;
    if (!timeB) return -1;

    const timeComparison = timeA.localeCompare(timeB);
    return direction === 'asc' ? timeComparison : -timeComparison;
  };

  // Merge all transactions and filter out canceled ones
  const allTransactions = [
    ...transactions, 
    ...employeeExpenseTransactions.filter(expense =>
      !transactions.some(transaction =>
        transaction.reference_type === "employee_expense" &&
        transaction.reference_id === expense.reference_id
      )
    ), 
    ...nfseTransactions.filter(nfse => !transactions.some(t => t.reference_id === nfse.reference_id && t.reference_type === nfse.reference_type)), 
    ...issuedOrderTransactions.filter(order => !transactions.some(t => t.reference_id === order.reference_id && t.reference_type === order.reference_type)), 
    ...fixedExpenseTransactions, 
    ...bonusTransactions
  ]
    .filter(t => t.status !== 'cancelado');

  // Aplicar ordenação se configurada
  if (sortConfig) {
    allTransactions.sort((a, b) => {
      if (sortConfig.key === 'data_vencimento') {
        return compareTransactionDateTime(a, b, sortConfig.direction);
      }

      let valA: any = (a as any)[sortConfig.key];
      let valB: any = (b as any)[sortConfig.key];

      // Caso especial para nomes de categorias e colaboradores que são nomes virtuais/extraídos
      if (sortConfig.key === '_categoryName') {
        valA = getCategoryName(a);
        valB = getCategoryName(b);
      } else if (sortConfig.key === '_memberName') {
        valA = (a as any)._memberName || "";
        valB = (b as any)._memberName || "";
      } else if (sortConfig.key === '_formaPagamento') {
        valA = resolvePaymentMethodLabel(a);
        valB = resolvePaymentMethodLabel(b);
      } else if (sortConfig.key === 'origem') {
        valA = getOrigemLabel(a.origem);
        valB = getOrigemLabel(b.origem);
      }

      // Tratamento nulos/vazios
      if (valA === null || valA === undefined) valA = "";
      if (valB === null || valB === undefined) valB = "";

      if (typeof valA === 'string' && typeof valB === 'string') {
        return sortConfig.direction === 'asc' 
          ? valA.localeCompare(valB, 'pt-BR', { sensitivity: 'base' })
          : valB.localeCompare(valA, 'pt-BR', { sensitivity: 'base' });
      }

      if (valA < valB) return sortConfig.direction === 'asc' ? -1 : 1;
      if (valA > valB) return sortConfig.direction === 'asc' ? 1 : -1;
      return 0;
    });
  } else {
    // Ordenação padrão se nada configurado
    allTransactions.sort((a, b) => compareTransactionDateTime(a, b));
  }


  const filteredTransactions = allTransactions.filter(t => {
    const typeMatch = filterType === "all" || t.tipo === filterType;
    const memberMatch = filterMemberId === "all" || t.member_id === filterMemberId;
    const categoryMatch = filterCategoryId === "all" || t.categoria_id === filterCategoryId || (filterCategoryId === "sem_categoria" && !t.categoria_id);
    const documentCount = getTransactionDocuments(t).length;
    const docMatch = filterDoc === "all" || (filterDoc === "without" && documentCount === 0 && !t.sem_documento_fiscal) || (filterDoc === "with" && documentCount > 0);
    const statusMatch = filterStatus === "all" || t.status === filterStatus;
    
    // Date range filter
    let dateMatch = true;
    if (dateRange?.from) {
      const transactionDate = parseISO(t.data_vencimento);
      const start = startOfDay(dateRange.from);
      const end = dateRange.to ? endOfDay(dateRange.to) : endOfDay(dateRange.from);
      dateMatch = isWithinInterval(transactionDate, { start, end });
    }

    if (!typeMatch || !memberMatch || !categoryMatch || !docMatch || !dateMatch || !statusMatch) return false;
    if (searchTerm.trim()) {
      const term = searchTerm.toLowerCase();
      const catName = getCategoryName(t).toLowerCase();
      const memberName = (t as any)._memberName?.toLowerCase() || "";
      const valorStr = formatCurrency(Number(t.valor)).toLowerCase();
      const dateStr = format(parseISO(t.data_vencimento), "dd/MM/yyyy");
      const origemStr = getOrigemLabel(t.origem).toLowerCase();
      return (
        t.descricao.toLowerCase().includes(term) ||
        catName.includes(term) ||
        memberName.includes(term) ||
        valorStr.includes(term) ||
        dateStr.includes(term) ||
        t.status.toLowerCase().includes(term) ||
        t.tipo.toLowerCase().includes(term) ||
        origemStr.includes(term) ||
        (t.observacao || "").toLowerCase().includes(term) ||
        (t.numero_processo || "").toLowerCase().includes(term) ||
        (Array.isArray(t.numero_processo_final) ? t.numero_processo_final.join(", ") : (t.numero_processo_final || "")).toLowerCase().includes(term) ||
        (t.numero_nota || "").toLowerCase().includes(term) ||
        (t.codigo_extrato || "").toLowerCase().includes(term) ||
        resolvePaymentMethodLabel(t).toLowerCase().includes(term) ||
        (t.forma_pagamento || "").toLowerCase().includes(term)
      );
    }
    return true;
  });

  // Calcular saldo acumulado (sempre em ordem cronológica ascendente,
  // independentemente da ordenação/exibição da tabela)
  const saldoInicial = monthlyBalance?.caixa_empresa || 0;
  const chronological = [...filteredTransactions].sort((a, b) => compareTransactionDateTime(a, b));
  let runningBalance = saldoInicial;
  const balanceById = new Map<string, number>();
  for (const t of chronological) {
    if (t.tipo === 'receita') {
      runningBalance += Number(t.valor);
    } else if (t.tipo === 'despesa' && t.origem !== 'despesa_funcionario') {
      runningBalance -= Number(t.valor);
    }
    balanceById.set(t.id, runningBalance);
  }
  const transactionsWithBalance = filteredTransactions.map((t) => ({
    ...t,
    _saldoAcumulado: balanceById.get(t.id) ?? saldoInicial,
  }));


  const totalPages = Math.ceil(transactionsWithBalance.length / itemsPerPage);
  const paginatedTransactions = transactionsWithBalance.slice(
    (currentPage - 1) * itemsPerPage,
    currentPage * itemsPerPage
  );

  // Highlight/scroll to a specific transaction when arriving via ?highlight=<id>
  const [searchParams, setSearchParams] = useSearchParams();
  const highlightId = searchParams.get("highlight");
  const [highlightedRow, setHighlightedRow] = useState<string | null>(null);
  const highlightIndex = useMemo(
    () => (highlightId ? transactionsWithBalance.findIndex(t => t.id === highlightId) : -1),
    [highlightId, transactionsWithBalance]
  );
  useEffect(() => {
    if (!highlightId || highlightIndex < 0) return;
    const targetPage = Math.floor(highlightIndex / itemsPerPage) + 1;
    if (targetPage !== currentPage) setCurrentPage(targetPage);
    const t = setTimeout(() => {
      const el = document.querySelector(`[data-tx-id="${highlightId}"]`) as HTMLElement | null;
      if (el) {
        el.scrollIntoView({ behavior: "smooth", block: "center" });
        setHighlightedRow(highlightId);
        setTimeout(() => setHighlightedRow(null), 3000);
      }
      searchParams.delete("highlight");
      setSearchParams(searchParams, { replace: true });
    }, 200);
    return () => clearTimeout(t);
  }, [highlightId, highlightIndex, currentPage]);


  // Reset page when filter changes
  const handleFilterChange = (value: string) => {
    setFilterType(value);
    setCurrentPage(1);
  };

  const handleSort = (key: string) => {
    let direction: 'asc' | 'desc' = 'asc';
    
    if (sortConfig && sortConfig.key === key) {
      direction = sortConfig.direction === 'asc' ? 'desc' : 'asc';
    }
    
    setSortConfig({ key, direction });
    setCurrentPage(1);
  };

  const SortIndicator = ({ columnKey }: { columnKey: string }) => {
    if (!sortConfig || sortConfig.key !== columnKey) return <ChevronDown className="ml-1 h-3 w-3 opacity-20" />;
    return sortConfig.direction === 'asc' ? <ChevronUp className="ml-1 h-3 w-3" /> : <ChevronDown className="ml-1 h-3 w-3" />;
  };

  const handleMemberFilterChange = (value: string) => {
    setFilterMemberId(value);
    setCurrentPage(1);
  };

  const handleCategoryFilterChange = (value: string) => {
    setFilterCategoryId(value);
    setCurrentPage(1);
  };

  // Membros que possuem transações vinculadas
  const membersWithTransactions = companyMembers.filter(m =>
    allTransactions.some(t => t.member_id === m.id)
  );

  // Prestação de contas não impacta fluxo de caixa (adiantamento já foi a saída real)
  const isFiltered = filterType !== "all" || filterMemberId !== "all" || filterCategoryId !== "all" || searchTerm.trim() !== "";
  const sourceForTotals = isFiltered ? filteredTransactions : allTransactions;

  const totais = {
    receitas: sourceForTotals.filter(t => t.tipo === 'receita' && !isNotaInvalida(t)).reduce((sum, t) => sum + Number(t.valor), 0),
    despesas: sourceForTotals.filter(t => t.tipo === 'despesa' && !isNotaInvalida(t)).reduce((sum, t) => sum + Number(t.valor), 0),
    prestacaoContas: sourceForTotals.filter(t => (t.tipo === 'prestacao_contas' || t.origem === 'despesa_funcionario') && !isNotaInvalida(t)).reduce((sum, t) => sum + Number(t.valor), 0),
    comAnexo: sourceForTotals.filter(t => getTransactionDocuments(t).length > 0 && !isNotaInvalida(t)).length,
    semAnexo: sourceForTotals.filter(t => getTransactionDocuments(t).length === 0 && !isNotaInvalida(t)).length,
  };

  const saldoFinal = chronological.length > 0
    ? runningBalance
    : (Number(monthlyBalance?.caixa_empresa) || 0);
  // Only settled, explicitly classified cash movements can affect physical cash.
  // Never guess the medium of legacy transactions without a payment method.
  const cashMovements = transactions.filter(t => {
    const method = t.forma_pagamento || (t.reference_id ? sourcePaymentMethods[`${t.reference_type}:${t.reference_id}`] : null);
    return t.competencia === competencia && t.status === "pago" &&
      !!method && normalizePaymentMethod(method) === "dinheiro" &&
      !t.bank_account_id && !isNotaInvalida(t);
  });
  const saldoFinalDinheiro = Number(monthlyBalance?.caixa_dinheiro_inicial || 0) +
    cashMovements.reduce((sum, t) => sum + (t.tipo === "receita" ? 1 : t.tipo === "despesa" ? -1 : 0) * Number(t.valor), 0);


  return (
    <div className={cn("space-y-6", isDark && "dark text-white")}>
      <div className="grid gap-4 md:grid-cols-2">
      <div className={cn(
        "flex items-center gap-3 p-3 rounded-none border bg-card text-card-foreground border-border"
      )}>
        <div className="w-9 h-9 rounded-none bg-primary/10 flex items-center justify-center shrink-0">
          <Wallet className="h-4 w-4 text-primary dark:text-blue-400" />
        </div>
        <div className="flex-1 min-w-0">
          <p className="text-xs font-medium text-muted-foreground">Saldo em banco (início do mês)</p>
          <Select value={monthlyBalance?.bank_account_id || "none"} onValueChange={value => saveBalanceBankMutation.mutate(value === "none" ? null : value)}>
            <SelectTrigger className="h-7 w-full max-w-64 border-0 px-0 text-xs text-foreground"><SelectValue placeholder="Escolher banco" /></SelectTrigger>
            <SelectContent>
              <SelectItem value="none">Banco não definido</SelectItem>
              {bankAccounts.filter(a => a.tipo_conta !== "caixa").map(a => <SelectItem key={a.id} value={a.id}>{a.banco}{a.conta ? ` · ${a.conta}` : ""}</SelectItem>)}
            </SelectContent>
          </Select>
          {isEditingSaldo ? (
            <div className="flex items-center gap-2 mt-1">
              <Input
                type="number"
                step="0.01"
                placeholder="0,00"
                value={saldoInicialInput}
                onChange={(e) => setSaldoInicialInput(e.target.value)}
                className="h-8 w-40 text-sm"
              />
              <Button
                size="sm"
                variant="default"
                className="h-8 text-xs"
                onClick={() => {
                  const val = parseFloat(saldoInicialInput);
                  if (isNaN(val)) {
                    toast.error("Informe um valor válido");
                    return;
                  }
                  saveSaldoMutation.mutate(val);
                }}
                disabled={saveSaldoMutation.isPending}
              >
                {saveSaldoMutation.isPending ? "..." : "Salvar"}
              </Button>
              <Button
                size="sm"
                variant="ghost"
                className="h-8 text-xs"
                onClick={() => setIsEditingSaldo(false)}
              >
                Cancelar
              </Button>
            </div>
          ) : (
            <div className="flex items-center gap-2">
              <p className="text-lg font-bold text-primary dark:text-blue-400">
                {monthlyBalance?.caixa_empresa != null
                  ? formatCurrency(Number(monthlyBalance.caixa_empresa))
                  : "Não informado"}
              </p>
              <Button
                size="sm"
                variant="ghost"
                className="h-6 text-xs px-2"
                onClick={() => {
                  setSaldoInicialInput(monthlyBalance?.caixa_empresa?.toString() || "");
                  setIsEditingSaldo(true);
                }}
              >
                <Pencil className="h-3 w-3 mr-1" />
                {monthlyBalance?.caixa_empresa != null ? "Editar" : "Informar"}
              </Button>
            </div>
          )}
        </div>
      </div>
      <div className="flex items-center gap-3 border border-border bg-card p-3 text-card-foreground">
        <div className="flex h-9 w-9 shrink-0 items-center justify-center bg-primary/10"><Wallet className="h-4 w-4 text-primary" /></div>
        <div className="min-w-0 flex-1">
          <p className="text-xs font-medium text-muted-foreground">Dinheiro em caixa (início do mês)</p>
          {isEditingCash ? <div className="mt-1 flex flex-wrap items-center gap-2">
            <Input aria-label="Dinheiro inicial em caixa" type="number" step="0.01" value={cashInitialInput} onChange={e => setCashInitialInput(e.target.value)} className="h-8 w-36" />
            <Button size="sm" disabled={saveCashMutation.isPending} onClick={() => {
              const value = Number(cashInitialInput);
              if (!cashInitialInput.trim() || !Number.isFinite(value)) { toast.error("Informe um valor válido"); return; }
              saveCashMutation.mutate(value);
            }}>Salvar</Button>
            <Button size="sm" variant="ghost" onClick={() => setIsEditingCash(false)}>Cancelar</Button>
          </div> : <div className="flex items-center gap-2">
            <p className="text-lg font-bold text-primary">{formatCurrency(Number(monthlyBalance?.caixa_dinheiro_inicial || 0))}</p>
            <Button size="sm" variant="ghost" onClick={() => { setCashInitialInput(String(monthlyBalance?.caixa_dinheiro_inicial ?? 0)); setIsEditingCash(true); }}><Pencil className="mr-1 h-3 w-3" />Editar</Button>
          </div>}
        </div>
      </div>
      </div>

      {/* Resumo rápido */}
       <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-4">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-none bg-green-500/10 flex items-center justify-center shrink-0">
            <ArrowUpCircle className="h-4 w-4 text-green-500" />
          </div>
          <div>
            <p className={cn("text-xs font-medium", isDark ? "text-white" : "text-muted-foreground dark:text-white")}>Receitas</p>
            <p className="text-lg font-bold text-green-600 dark:text-green-400">{formatCurrency(totais.receitas)}</p>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-none bg-red-500/10 flex items-center justify-center shrink-0">
            <ArrowDownCircle className="h-4 w-4 text-red-500" />
          </div>
          <div>
            <p className={cn("text-xs font-medium", isDark ? "text-white" : "text-muted-foreground dark:text-white")}>Despesas</p>
            <p className="text-lg font-bold text-red-600 dark:text-red-400">{formatCurrency(totais.despesas)}</p>
          </div>
        </div>


        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-none bg-purple-500/10 flex items-center justify-center shrink-0">
            <Paperclip className="h-4 w-4 text-purple-500" />
          </div>
          <div>
            <p className={cn("text-xs font-medium", isDark ? "text-white" : "text-muted-foreground dark:text-white")}>Documentos</p>
            <p className={cn("text-lg font-bold", isDark ? "text-white" : "")}>
              <span className="text-green-600 dark:text-green-400" title="Com anexo">{totais.comAnexo}</span>
              <span className={cn("mx-1", isDark ? "text-white" : "text-muted-foreground dark:text-white")}>/</span>
              <span className="text-red-600 dark:text-red-400" title="Sem anexo">{totais.semAnexo}</span>
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3">
           <div className="flex h-9 w-9 shrink-0 items-center justify-center bg-primary/10">
             <Wallet className="h-4 w-4 text-primary" />
          </div>
          <div>
            <p className="text-xs font-medium text-muted-foreground">Saldo final geral</p>
             <p className="text-lg font-bold text-primary">
               {formatCurrency(saldoFinal)}
            </p>
          </div>
        </div>
         <div className="flex items-center gap-3">
           <div className="flex h-9 w-9 shrink-0 items-center justify-center bg-primary/10"><Wallet className="h-4 w-4 text-primary" /></div>
           <div>
             <p className="text-xs font-medium text-muted-foreground">Saldo final de caixa (dinheiro)</p>
              <p className="text-lg font-bold text-primary">
                {sourcePaymentMethodsError ? "Indisponível" : isLoadingSourcePaymentMethods && transactions.some(t => (t.reference_type === "sale" || t.reference_type === "sale_payment") && t.reference_id && !t.forma_pagamento) ? "Calculando…" : formatCurrency(saldoFinalDinheiro)}
              </p>
           </div>
         </div>
      </div>

      <div>
        <div className="flex items-center justify-between flex-wrap gap-2 mb-4">
          <h3 className={cn("text-lg font-semibold", isDark ? "text-white" : "text-slate-900")}>Lançamentos</h3>
          <div className="relative flex-1 max-w-xs">
            <Search className={cn("absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4", isDark ? "text-white" : "text-muted-foreground dark:text-white")} />
            <Input
              placeholder="Pesquisar lançamentos..."
              value={searchTerm}
              onChange={(e) => { setSearchTerm(e.target.value); setCurrentPage(1); }}
              className="pl-9 h-8 text-xs bg-background text-foreground border-border placeholder:text-muted-foreground"
            />
          </div>
          <div className="flex items-center gap-1.5 flex-wrap">
            <Select value={filterType} onValueChange={handleFilterChange}>
              <SelectTrigger className={cn("w-auto h-8 text-xs gap-1 border-none bg-muted/50 rounded-none px-2", isDark && "text-white bg-white/10")}>
                <Filter className="h-3.5 w-3.5" />
                <SelectValue />
              </SelectTrigger>
              <SelectContent className={cn(isDark && "bg-[#111d33] border-white/10 text-white")}>
                <SelectItem value="all">Todos</SelectItem>
                <SelectItem value="receita">Receitas</SelectItem>
                <SelectItem value="despesa">Despesas</SelectItem>
                
              </SelectContent>
            </Select>
            
            <Select value={filterStatus} onValueChange={(val) => { setFilterStatus(val); setCurrentPage(1); }}>
              <SelectTrigger className={cn("w-auto h-8 text-xs gap-1 border-none bg-muted/50 rounded-none px-2", isDark && "text-white bg-white/10")}>
                <SelectValue placeholder="Status" />
              </SelectTrigger>
              <SelectContent className={cn(isDark && "bg-[#111d33] border-white/10 text-white")}>
                <SelectItem value="all">Todos Status</SelectItem>
                <SelectItem value="pago">Pago</SelectItem>
                <SelectItem value="pendente">Pendente</SelectItem>
                <SelectItem value="atrasado">Atrasado</SelectItem>
              </SelectContent>
            </Select>

            {membersWithTransactions.length > 0 && (
              <Select value={filterMemberId} onValueChange={handleMemberFilterChange}>
                <SelectTrigger className={cn("w-auto h-8 text-xs border-none bg-muted/50 rounded-none px-2", isDark && "text-white bg-white/10")}>
                  <SelectValue placeholder="Todos Funcionários" />
                </SelectTrigger>
                <SelectContent className={cn(isDark && "bg-[#111d33] border-white/10 text-white")}>
                  <SelectItem value="all">Todos Funcionários</SelectItem>
                  {membersWithTransactions.map(m => (
                    <SelectItem key={m.id} value={m.id}>{m.nome}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}

            <Select value={filterCategoryId} onValueChange={handleCategoryFilterChange}>
              <SelectTrigger className={cn("w-auto h-8 text-xs border-none bg-muted/50 rounded-none px-2", isDark && "text-white bg-white/10")}>
                <Tag className="h-3.5 w-3.5 mr-1" />
                <SelectValue placeholder="Todas Categorias" />
              </SelectTrigger>
              <SelectContent
                position="popper"
                sideOffset={4}
                className={cn(
                  "z-50 min-w-[240px] max-w-[320px] max-h-[320px] overflow-y-auto",
                  isDark ? "bg-[#111d33] border-white/10 text-white" : "bg-popover"
                )}
              >
                <SelectItem value="all">Todas Categorias</SelectItem>
                <SelectItem value="sem_categoria">Sem Categoria</SelectItem>
                {categories.map(c => (
                  <SelectItem key={c.id} value={c.id} className="pr-2">
                    <span className="block truncate" title={c.nome}>{c.nome}</span>
                  </SelectItem>
                ))}
            </SelectContent>
          </Select>

            <Select value={filterDoc} onValueChange={(val) => { setFilterDoc(val); setCurrentPage(1); }}>
              <SelectTrigger className={cn("w-auto h-8 text-xs border-none bg-muted/50 rounded-none px-2", isDark && "text-white bg-white/10")}>
                <Paperclip className="h-3.5 w-3.5 mr-1" />
                <SelectValue placeholder="Todos Documentos" />
              </SelectTrigger>
              <SelectContent className={cn(isDark && "bg-[#111d33] border-white/10 text-white")}>
                <SelectItem value="all">Todos Docs</SelectItem>
                <SelectItem value="without">Sem Documento</SelectItem>
                <SelectItem value="with">Com Documento</SelectItem>
              </SelectContent>
            </Select>

            {/* Filtro de data removido — usar seletor de múltiplas competências no topo */}



            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="outline" size="sm" className={cn("h-8 text-xs gap-1 border-slate-200 shadow-sm hover:bg-slate-50", isDark ? "text-white hover:text-white border-white/10 bg-white/5" : "text-slate-700 bg-white")}>
                  <Settings2 className="h-3.5 w-3.5" />
                  Colunas
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className={cn("w-48 max-h-[400px] overflow-y-auto", isDark ? "bg-[#111d33] border-white/10" : "")}>
                <DropdownMenuLabel className={cn(isDark && "text-white")}>Visibilidade das Colunas</DropdownMenuLabel>
                <DropdownMenuSeparator />
                <DropdownMenuCheckboxItem
                  checked={visibleColumns.tipo}
                  onCheckedChange={(checked) => setVisibleColumns(prev => ({ ...prev, tipo: !!checked }))}
                  className={cn(isDark && "text-white focus:bg-white/10 focus:text-white")}
                >
                  Tipo
                </DropdownMenuCheckboxItem>
                <DropdownMenuCheckboxItem
                  checked={visibleColumns.descricao}
                  onCheckedChange={(checked) => setVisibleColumns(prev => ({ ...prev, descricao: !!checked }))}
                  className={cn(isDark && "text-white focus:bg-white/10 focus:text-white")}
                >
                  Descrição
                </DropdownMenuCheckboxItem>
                <DropdownMenuCheckboxItem
                  checked={visibleColumns.codigo_extrato}
                  onCheckedChange={(checked) => setVisibleColumns(prev => ({ ...prev, codigo_extrato: !!checked }))}
                  className={cn(isDark && "text-white focus:bg-white/10 focus:text-white")}
                >
                  Código Extrato
                </DropdownMenuCheckboxItem>
                <DropdownMenuCheckboxItem
                  checked={visibleColumns.numero_nota}
                  onCheckedChange={(checked) => setVisibleColumns(prev => ({ ...prev, numero_nota: !!checked }))}
                  className={cn(isDark && "text-white focus:bg-white/10 focus:text-white")}
                >
                  Nº Nota
                </DropdownMenuCheckboxItem>
                <DropdownMenuCheckboxItem
                  checked={visibleColumns.numero_processo}
                  onCheckedChange={(checked) => setVisibleColumns(prev => ({ ...prev, numero_processo: !!checked }))}
                  className={cn(isDark && "text-white focus:bg-white/10 focus:text-white")}
                >
                  Nº Processo
                </DropdownMenuCheckboxItem>
                <DropdownMenuCheckboxItem
                  checked={visibleColumns.numero_processo_final}
                  onCheckedChange={(checked) => setVisibleColumns(prev => ({ ...prev, numero_processo_final: !!checked }))}
                  className={cn(isDark && "text-white focus:bg-white/10 focus:text-white")}
                >
                  Nº Processo Final
                </DropdownMenuCheckboxItem>
                <DropdownMenuCheckboxItem
                  checked={visibleColumns.origem}
                  onCheckedChange={(checked) => setVisibleColumns(prev => ({ ...prev, origem: !!checked }))}
                  className={cn(isDark && "text-white focus:bg-white/10 focus:text-white")}
                >
                  Origem
                </DropdownMenuCheckboxItem>
                <DropdownMenuCheckboxItem
                  checked={visibleColumns.categoria}
                  onCheckedChange={(checked) => setVisibleColumns(prev => ({ ...prev, categoria: !!checked }))}
                  className={cn(isDark && "text-white focus:bg-white/10 focus:text-white")}
                >
                  Categoria
                </DropdownMenuCheckboxItem>
                <DropdownMenuCheckboxItem
                  checked={visibleColumns.data}
                  onCheckedChange={(checked) => setVisibleColumns(prev => ({ ...prev, data: !!checked }))}
                  className={cn(isDark && "text-white focus:bg-white/10 focus:text-white")}
                >
                  Data
                </DropdownMenuCheckboxItem>
                <DropdownMenuCheckboxItem
                  checked={visibleColumns.hora}
                  onCheckedChange={(checked) => setVisibleColumns(prev => ({ ...prev, hora: !!checked }))}
                  className={cn(isDark && "text-white focus:bg-white/10 focus:text-white")}
                >
                  Hora
                </DropdownMenuCheckboxItem>
                <DropdownMenuCheckboxItem
                  checked={visibleColumns.forma_pagamento}
                  onCheckedChange={(checked) => setVisibleColumns(prev => ({ ...prev, forma_pagamento: !!checked }))}
                  className={cn(isDark && "text-white focus:bg-white/10 focus:text-white")}
                >
                  Forma de pagamento
                </DropdownMenuCheckboxItem>
                <DropdownMenuCheckboxItem
                  checked={visibleColumns.valor}
                  onCheckedChange={(checked) => setVisibleColumns(prev => ({ ...prev, valor: !!checked }))}
                  className={cn(isDark && "text-white focus:bg-white/10 focus:text-white")}
                >
                  Valor
                </DropdownMenuCheckboxItem>
                <DropdownMenuCheckboxItem
                  checked={visibleColumns.saldo}
                  onCheckedChange={(checked) => setVisibleColumns(prev => ({ ...prev, saldo: !!checked }))}
                  className={cn(isDark && "text-white focus:bg-white/10 focus:text-white")}
                >
                  Saldo
                </DropdownMenuCheckboxItem>
                <DropdownMenuCheckboxItem
                  checked={visibleColumns.status}
                  onCheckedChange={(checked) => setVisibleColumns(prev => ({ ...prev, status: !!checked }))}
                  className={cn(isDark && "text-white focus:bg-white/10 focus:text-white")}
                >
                  Status
                </DropdownMenuCheckboxItem>
                <DropdownMenuCheckboxItem
                  checked={visibleColumns.acoes}
                  onCheckedChange={(checked) => setVisibleColumns(prev => ({ ...prev, acoes: !!checked }))}
                  className={cn(isDark && "text-white focus:bg-white/10 focus:text-white")}
                >
                  Ações
                </DropdownMenuCheckboxItem>
                <DropdownMenuCheckboxItem
                  checked={visibleColumns.doc_fiscal}
                  onCheckedChange={(checked) => setVisibleColumns(prev => ({ ...prev, doc_fiscal: !!checked }))}
                  className={cn(isDark && "text-white focus:bg-white/10 focus:text-white")}
                >
                  Fiscal (Ícones)
                </DropdownMenuCheckboxItem>
              </DropdownMenuContent>
            </DropdownMenu>

            <Button variant="ghost" size="sm" className={cn("h-8 text-xs gap-1", isDark ? "text-white hover:text-white" : "text-muted-foreground dark:text-white")} onClick={() => setIsImportDialogOpen(true)}>
              <Upload className="h-3.5 w-3.5" />
              Importar
            </Button>

            <Button variant="ghost" size="sm" className={cn("h-8 text-xs gap-1", isDark ? "text-white hover:text-white" : "text-muted-foreground dark:text-white")} onClick={() => setIsExportDialogOpen(true)} disabled={transactions.length === 0}>
              <Download className="h-3.5 w-3.5" />
              Relatório
            </Button>

            <Button variant="ghost" size="sm" className={cn("h-8 text-xs gap-1", isDark ? "text-white hover:text-white" : "text-muted-foreground dark:text-white")} onClick={handleExportDocuments}>
              <Paperclip className="h-3.5 w-3.5" />
              Exportar Docs
            </Button>

            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="ghost" size="icon" className={cn("h-8 w-8 hover:text-destructive", isDark ? "text-white" : "text-muted-foreground dark:text-white/50")} disabled={transactions.length === 0} title="Limpar lançamentos">
                  <Trash className="h-3.5 w-3.5" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className={cn("w-56", isDark ? "bg-[#111d33] border-white/10" : "")}>
                <div className={cn("p-2 text-xs font-semibold uppercase tracking-wider", isDark ? "text-white" : "text-muted-foreground dark:text-white")}>Limpar Período</div>
                <DropdownMenuItem 
                  className="text-destructive focus:text-destructive cursor-pointer"
                  onClick={() => {
                    if (confirm(`Tem certeza que deseja remover TODOS os ${transactions.length} lançamentos deste mês?`)) {
                      clearFilteredMutation.mutate({});
                    }
                  }}
                >
                  <Trash className="h-4 w-4 mr-2" />
                  Tudo (este mês)
                </DropdownMenuItem>
                
                <DropdownMenuSeparator />
                <div className={cn("p-2 text-xs font-semibold uppercase tracking-wider", isDark ? "text-white" : "text-muted-foreground dark:text-white")}>Por Filtro Atual</div>
                
                <DropdownMenuItem 
                  disabled={filterType === "all"}
                  onClick={() => {
                    if (confirm(`Remover todos os lançamentos do tipo "${filterType}"?`)) {
                      clearFilteredMutation.mutate({ tipo: filterType });
                    }
                  }}
                >
                  Pelo tipo: {filterType === "all" ? "Nenhum selecionado" : filterType}
                </DropdownMenuItem>

                <DropdownMenuItem 
                  disabled={filterCategoryId === "all"}
                  onClick={() => {
                    const catName = filterCategoryId === "sem_categoria" ? "Sem Categoria" : categories.find(c => c.id === filterCategoryId)?.nome;
                    if (confirm(`Remover todos os lançamentos da categoria "${catName}"?`)) {
                      clearFilteredMutation.mutate({ categoria_id: filterCategoryId });
                    }
                  }}
                >
                  Pela categoria: {filterCategoryId === "all" ? "Nenhuma selecionada" : (filterCategoryId === "sem_categoria" ? "Sem Categoria" : categories.find(c => c.id === filterCategoryId)?.nome)}
                </DropdownMenuItem>

                {membersWithTransactions.length > 0 && (
                  <DropdownMenuItem 
                    disabled={filterMemberId === "all"}
                    onClick={() => {
                      const memberName = companyMembers.find(m => m.id === filterMemberId)?.nome;
                      if (confirm(`Remover todos os lançamentos vinculados a "${memberName}"?`)) {
                        clearFilteredMutation.mutate({ member_id: filterMemberId });
                      }
                    }}
                  >
                    Pelo funcionário: {filterMemberId === "all" ? "Nenhum selecionado" : companyMembers.find(m => m.id === filterMemberId)?.nome}
                  </DropdownMenuItem>
                )}

                <DropdownMenuSeparator />
                <div className="p-2 text-xs font-semibold text-muted-foreground dark:text-white uppercase tracking-wider">Por Origem</div>
                <DropdownMenuItem onClick={() => {
                  if (confirm("Remover todos os lançamentos que vieram de Extrato?")) {
                    clearFilteredMutation.mutate({ origem: "extrato" });
                  }
                }}>
                  Limpar todos de: Extrato
                </DropdownMenuItem>
                <DropdownMenuItem onClick={() => {
                  if (confirm("Remover todos os lançamentos de Folha de Pagamento?")) {
                    clearFilteredMutation.mutate({ origem: "folha_pagamento" });
                  }
                }}>
                  Limpar todos de: Folha
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>

            <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
              <DialogTrigger asChild>
                <Button size="sm" className="h-8 text-xs gap-1" onClick={() => handleOpenDialog()}>
                  <Plus className="h-3.5 w-3.5" />
                  Novo Lançamento
                </Button>
              </DialogTrigger>
              <DialogContent className={cn("max-w-[1000px] w-[96vw] p-0 gap-0 overflow-hidden border shadow-2xl max-h-[90vh] flex flex-col", isDark ? "bg-[#0b1426] text-white border-white/10" : "bg-slate-50 border-slate-200")}>
                <div className={cn("px-6 py-4 border-b shrink-0", isDark ? "bg-[#111d33] border-white/10" : "bg-white border-slate-200")}>
                  <DialogHeader>
                    <div className="flex items-center gap-3">
                      <div className={cn("w-9 h-9 flex items-center justify-center border", isDark ? "bg-white/5 border-white/10" : "bg-slate-100 border-slate-200")}>
                        <Wallet className={cn("h-4.5 w-4.5", isDark ? "text-white" : "text-slate-700")} />
                      </div>
                      <div>
                        <DialogTitle className={cn("text-lg font-bold tracking-tight", isDark ? "text-white" : "text-slate-900")}>
                          {editingTransaction ? "Editar Lançamento" : "Novo Lançamento"}
                        </DialogTitle>
                        <p className={cn("text-xs", isDark ? "text-white/60" : "text-slate-500")}>Registre suas movimentações financeiras no fluxo de caixa.</p>
                      </div>
                    </div>
                  </DialogHeader>
                </div>

                <form
                  id="transacao-form"
                  onSubmit={(e) => {
                    const errs: { descricao?: string; valor?: string } = {};
                    if (!formData.descricao.trim()) errs.descricao = "Informe uma descrição";
                    const parsed = parseFloat((formData.valor || "").replace(/\./g, "").replace(",", "."));
                    if (!formData.valor || isNaN(parsed) || parsed <= 0) errs.valor = "Informe um valor válido";
                    if (Object.keys(errs).length > 0) {
                      e.preventDefault();
                      setFormErrors(errs);
                      return;
                    }
                    setFormErrors({});
                    handleSubmit(e);
                  }}
                  className="flex-1 overflow-y-auto px-6 py-5 space-y-5"
                >
                  <div className="flex items-center gap-2 text-xs">
                    <span className={cn("font-semibold", isDark ? "text-white/70" : "text-slate-500")}>Tipo (definido pela categoria):</span>
                    {formData.tipo === 'receita' ? (
                      <Badge variant="outline" className="rounded-none gap-1 border-emerald-500/40 text-emerald-500"><ArrowUpCircle className="h-3 w-3" />Receita</Badge>
                    ) : (
                      <Badge variant="outline" className="rounded-none gap-1 border-rose-500/40 text-rose-500"><ArrowDownCircle className="h-3 w-3" />Despesa</Badge>
                    )}
                  </div>

                  {/* Seção 1 - Dados principais */}
                  <div className={cn("border p-4 space-y-4", isDark ? "bg-[#111d33] border-white/10" : "bg-white border-slate-200")}>
                    <p className={cn("text-[11px] font-bold uppercase tracking-wider", isDark ? "text-white/70" : "text-slate-500")}>Dados principais</p>

                    <div className="space-y-1.5">
                      <Label htmlFor="descricao" className={cn("text-xs font-semibold", isDark ? "text-white" : "text-slate-600")}>O que é este lançamento?</Label>
                      <Input
                        id="descricao"
                        value={formData.descricao}
                        onChange={(e) => setFormData(prev => ({ ...prev, descricao: e.target.value }))}
                        placeholder="Ex: Venda de mercadoria, Aluguel, etc"
                        className={cn("rounded-none h-11 text-sm", isDark ? "bg-[#162440] border-white/10 text-white placeholder:text-white/40" : "border-slate-200 bg-white text-slate-700", formErrors.descricao && "border-red-500")}
                      />
                      {formErrors.descricao && <p className="text-[11px] text-red-500 font-medium">{formErrors.descricao}</p>}
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
                      <div className="space-y-1.5">
                        <Label htmlFor="valor" className={cn("text-xs font-semibold", isDark ? "text-white" : "text-slate-600")}>Valor (R$)</Label>
                        <div className="relative">
                          <span className={cn("absolute left-3 top-1/2 -translate-y-1/2 text-xs font-medium", isDark ? "text-white/50" : "text-slate-400")}>R$</span>
                          <Input
                            id="valor"
                            inputMode="numeric"
                            value={formData.valor}
                            onChange={(e) => setFormData(prev => ({ ...prev, valor: formatCurrencyInput(e.target.value) }))}
                            placeholder="0,00"
                            className={cn("rounded-none h-11 pl-9 font-bold", isDark ? "bg-[#162440] border-white/10 text-white placeholder:text-white/40" : "border-slate-200 bg-white text-slate-700", formErrors.valor && "border-red-500")}
                          />
                        </div>
                        {formErrors.valor && <p className="text-[11px] text-red-500 font-medium">{formErrors.valor}</p>}
                      </div>

                      <div className="space-y-1.5">
                        <Label htmlFor="hora_lancamento" className={cn("text-xs font-semibold", isDark ? "text-white" : "text-slate-600")}>Hora (opcional)</Label>
                        <Input
                          id="hora_lancamento"
                          type="time"
                          value={formData.hora_lancamento}
                          onChange={(e) => setFormData(prev => ({ ...prev, hora_lancamento: e.target.value }))}
                          className={cn("rounded-none h-11 text-sm", isDark ? "bg-[#162440] border-white/10 text-white" : "border-slate-200 bg-white text-slate-700")}
                        />
                      </div>

                      <div className="space-y-1.5">
                        <Label htmlFor="data_vencimento" className={cn("text-xs font-semibold", isDark ? "text-white" : "text-slate-600")}>Data</Label>
                        <Input
                          id="data_vencimento"
                          type="date"
                          value={formData.data_vencimento}
                          onChange={(e) => setFormData(prev => ({ ...prev, data_vencimento: e.target.value }))}
                          className={cn("rounded-none h-11 text-sm", isDark ? "bg-[#162440] border-white/10 text-white" : "border-slate-200 bg-white text-slate-700")}
                        />
                        <div className="flex gap-1">
                          {[
                            { label: "Hoje", value: format(new Date(), "yyyy-MM-dd") },
                            { label: "Ontem", value: format(new Date(Date.now() - 86400000), "yyyy-MM-dd") },
                            { label: "1º do mês", value: format(new Date(new Date().getFullYear(), new Date().getMonth(), 1), "yyyy-MM-dd") },
                          ].map(opt => (
                            <button
                              key={opt.label}
                              type="button"
                              onClick={() => setFormData(prev => ({ ...prev, data_vencimento: opt.value }))}
                              className={cn("text-[10px] px-2 py-0.5 border transition-colors", isDark ? "border-white/10 text-white/70 hover:bg-white/10" : "border-slate-200 text-slate-500 hover:bg-slate-100")}
                            >
                              {opt.label}
                            </button>
                          ))}
                        </div>
                      </div>

                      <div className="space-y-1.5">
                        <Label htmlFor="status" className={cn("text-xs font-semibold", isDark ? "text-white" : "text-slate-600")}>Status</Label>
                        <Select
                          value={formData.status}
                          onValueChange={(value) => setFormData(prev => ({ ...prev, status: value }))}
                        >
                          <SelectTrigger className={cn("rounded-none h-11", isDark ? "bg-[#162440] border-white/10 text-white" : "border-slate-200 bg-white")}>
                            <SelectValue placeholder="Selecione o status" />
                          </SelectTrigger>
                          <SelectContent className={cn("rounded-none", isDark && "bg-[#111d33] border-white/10 text-white")}>
                            <SelectItem value="pago" className="rounded-none">Pago</SelectItem>
                            <SelectItem value="pendente" className="rounded-none">Pendente</SelectItem>
                            <SelectItem value="atrasado" className="rounded-none">Atrasado</SelectItem>
                          </SelectContent>
                        </Select>
                      </div>
                    </div>
                  </div>

                  {/* Seção 2 - Classificação */}
                  <div className={cn("border p-4 space-y-4", isDark ? "bg-[#111d33] border-white/10" : "bg-white border-slate-200")}>
                    <p className={cn("text-[11px] font-bold uppercase tracking-wider", isDark ? "text-white/70" : "text-slate-500")}>Classificação</p>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div className="space-y-1.5">
                        <Label className={cn("text-xs font-semibold", isDark ? "text-white" : "text-slate-600")}>Categoria contábil</Label>
                        <Select
                          value={formData.categoria_id}
                          onValueChange={(value) => setFormData(prev => {
                            const cat = categories.find(c => c.id === value) as any;
                            const catTipo = cat?.tipo;
                            const keepTipo = prev.tipo === 'adiantamento' || prev.tipo === 'complemento_adiantamento' || prev.tipo === 'prestacao_contas';
                            const tipo = !keepTipo && (catTipo === 'receita' || catTipo === 'despesa') ? catTipo : prev.tipo;
                            return { ...prev, categoria_id: value, tipo };
                          })}
                        >
                          <SelectTrigger className={cn("rounded-none h-11 overflow-hidden", isDark ? "bg-[#162440] border-white/10 text-white" : "border-slate-200 bg-white")}>
                            <SelectValue placeholder="Selecione a categoria" />
                          </SelectTrigger>
                          <SelectContent className={cn("rounded-none max-h-[300px]", isDark ? "bg-[#111d33] border-white/10" : "border-slate-100")}>
                            {filteredCategories.map(cat => {
                              const IconComp = getIconComponent((cat as any).icone || null);
                              const colorCls = getColorClass((cat as any).cor || null);
                              return (
                                <SelectItem key={cat.id} value={cat.id} className="rounded-none">
                                  <div className="flex items-center gap-3 py-0.5">
                                    <div className={`w-7 h-7 ${colorCls} flex items-center justify-center shrink-0`}>
                                      <IconComp className="h-3.5 w-3.5 text-white" />
                                    </div>
                                    <span className={cn("font-semibold text-sm", isDark ? "text-white" : "text-slate-700")}>{cat.nome}</span>
                                  </div>
                                </SelectItem>
                              );
                            })}
                          </SelectContent>
                        </Select>
                      </div>

                      <div className="space-y-1.5">
                        <Label className={cn("text-xs font-semibold", isDark ? "text-white" : "text-slate-600")}>Centro de custo</Label>
                        <CostCenterSelect
                          companyId={companyId}
                          value={formData.cost_center_id || null}
                          onChange={(value) => setFormData(prev => ({ ...prev, cost_center_id: value || "" }))}
                          className={cn("rounded-none h-11", isDark ? "bg-[#162440] border-white/10 text-white" : "border-slate-200 bg-white")}
                        />
                      </div>

                      <div className="space-y-1.5">
                        <Label className={cn("text-xs font-semibold", isDark ? "text-white" : "text-slate-600")}>Banco / conta</Label>
                        <Select
                          value={formData.bank_account_id || "none"}
                          onValueChange={(value) => setFormData(prev => ({ ...prev, bank_account_id: value === "none" ? "" : value, forma_pagamento: value !== "none" && prev.forma_pagamento === "dinheiro" ? "" : prev.forma_pagamento }))}
                        >
                          <SelectTrigger className={cn("rounded-none h-11", isDark ? "bg-[#162440] border-white/10 text-white" : "border-slate-200 bg-white")}>
                            <SelectValue placeholder="Selecione o banco" />
                          </SelectTrigger>
                          <SelectContent className={cn("rounded-none max-h-[300px]", isDark && "bg-[#111d33] border-white/10 text-white")}>
                            <SelectItem value="none" className="rounded-none">Sem banco definido</SelectItem>
                            {bankAccounts.map((acc: any) => (
                              <SelectItem key={acc.id} value={acc.id} className="rounded-none">
                                {acc.banco}
                                {acc.conta ? ` — Ag. ${acc.agencia || "-"} / CC ${acc.conta}` : ""}
                              </SelectItem>
                            ))}
                            {bankAccounts.length === 0 && (
                              <div className="px-3 py-2 text-xs text-muted-foreground">
                                Nenhuma conta cadastrada em Financeiro → Configurações
                              </div>
                            )}
                          </SelectContent>
                        </Select>
                      </div>

                       <div className="space-y-1.5">
                         <ExpensePaymentSplitsField
                           total={parseFloat(String(formData.valor).replace(/[^\d,]/g, '').replace(',', '.')) || 0}
                           rows={paymentRows}
                           onChange={(rows) => {
                             setPaymentRows(rows);
                             setPaymentError(null);
                             const first = rows.find((r) => r.method)?.method || "";
                             setFormData(prev => ({
                               ...prev,
                               forma_pagamento: first,
                               bank_account_id: first === "dinheiro" ? "" : prev.bank_account_id,
                             }));
                           }}
                           dark={isDark}
                           hint="Pode dividir a despesa em várias formas de pagamento (ex.: parte em dinheiro, parte no PIX, parte no cartão)."
                         />
                         {paymentError && <p className="text-[11px] text-red-500 font-medium">{paymentError}</p>}
                       </div>

                      <div className="space-y-1.5">
                        <Label className={cn("text-xs font-semibold", isDark ? "text-white" : "text-slate-600")}>Vincular colaborador</Label>
                        <Select
                          value={formData.member_id || "none"}
                          onValueChange={(value) => setFormData(prev => ({ ...prev, member_id: value === "none" ? "" : value }))}
                        >
                          <SelectTrigger className={cn("rounded-none h-11", isDark ? "bg-[#162440] border-white/10 text-white" : "border-slate-200 bg-white")}>
                            <SelectValue placeholder="Selecione um colaborador" />
                          </SelectTrigger>
                          <SelectContent className={cn("rounded-none", isDark && "bg-[#111d33] border-white/10 text-white")}>
                            <SelectItem value="none" className="rounded-none">Nenhum colaborador</SelectItem>
                            {companyMembers.map(member => (
                              <SelectItem key={member.id} value={member.id} className="rounded-none">
                                <div className="flex items-center gap-2">
                                  <Users className="h-3.5 w-3.5 opacity-60" />
                                  <span>{member.nome}</span>
                                </div>
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>
                    </div>

                    <div className="space-y-1.5">
                      <Label htmlFor="observacao" className={cn("text-xs font-semibold", isDark ? "text-white" : "text-slate-600")}>Observações</Label>
                      <Textarea
                        id="observacao"
                        value={formData.observacao}
                        onChange={(e) => setFormData(prev => ({ ...prev, observacao: e.target.value }))}
                        placeholder="Detalhes adicionais do lançamento..."
                        className={cn("rounded-none min-h-[80px] text-sm", isDark ? "bg-[#162440] border-white/10 text-white placeholder:text-white/40" : "border-slate-200 bg-white text-slate-700")}
                      />
                    </div>
                  </div>

                  {/* Seção 3 - Referências (recolhível) */}
                  <div className={cn("border", isDark ? "bg-[#111d33] border-white/10" : "bg-white border-slate-200")}>
                    <button
                      type="button"
                      onClick={() => setShowReferencias(v => !v)}
                      className={cn("w-full flex items-center justify-between px-4 py-3 transition-colors", isDark ? "hover:bg-white/5" : "hover:bg-slate-50")}
                    >
                      <span className={cn("text-[11px] font-bold uppercase tracking-wider", isDark ? "text-white/70" : "text-slate-500")}>
                        Referências (extrato, nota fiscal, processos)
                      </span>
                      {showReferencias ? <ChevronUp className="h-4 w-4 opacity-60" /> : <ChevronDown className="h-4 w-4 opacity-60" />}
                    </button>

                    {showReferencias && (
                      <div className={cn("px-4 pb-4 pt-1 space-y-4 border-t", isDark ? "border-white/10" : "border-slate-200")}>
                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                          <div className="space-y-1.5">
                            <Label className={cn("text-xs font-semibold", isDark ? "text-white" : "text-slate-600")}>Código do lançamento</Label>
                            <Input value={formData.codigo_extrato} onChange={(e) => setFormData(prev => ({ ...prev, codigo_extrato: e.target.value }))} className={cn("rounded-none h-11", isDark ? "bg-[#162440] border-white/10 text-white" : "border-slate-200 bg-white")} />
                          </div>
                          <div className="space-y-1.5">
                            <Label className={cn("text-xs font-semibold", isDark ? "text-white" : "text-slate-600")}>Nº nota fiscal</Label>
                            <Input value={formData.numero_nota} onChange={(e) => setFormData(prev => ({ ...prev, numero_nota: e.target.value }))} className={cn("rounded-none h-11", isDark ? "bg-[#162440] border-white/10 text-white" : "border-slate-200 bg-white")} />
                          </div>
                          <div className="space-y-1.5">
                            <Label className={cn("text-xs font-semibold", isDark ? "text-white" : "text-slate-600")}>Proc. inicial</Label>
                            <Input value={formData.numero_processo} onChange={(e) => setFormData(prev => ({ ...prev, numero_processo: e.target.value }))} className={cn("rounded-none h-11", isDark ? "bg-[#162440] border-white/10 text-white" : "border-slate-200 bg-white")} />
                          </div>
                          <div className="space-y-1.5">
                            <Label className={cn("text-xs font-semibold", isDark ? "text-white" : "text-slate-600")}>Proc. final</Label>
                            <Input
                              value={Array.isArray(formData.numero_processo_final) ? formData.numero_processo_final.join(", ") : (formData.numero_processo_final || "")}
                              onChange={(e) => {
                                const val = e.target.value;
                                setFormData(prev => ({ ...prev, numero_processo_final: val.split(",").map(v => v.trim()).filter(v => v !== "") }));
                              }}
                              className={cn("rounded-none h-11", isDark ? "bg-[#162440] border-white/10 text-white" : "border-slate-200 bg-white")}
                            />
                          </div>
                        </div>

                        {formData.tipo === 'receita' && (
                          <div className="space-y-1.5">
                            <Label className={cn("text-xs font-semibold", isDark ? "text-white" : "text-slate-600")}>Status da nota</Label>
                            <div className="grid grid-cols-3 gap-2">
                              {['normal', 'inutilizada', 'cancelada'].map(id => (
                                <Button key={id} type="button" size="sm" className="rounded-none" variant={formData.nota_status === id ? "default" : "outline"} onClick={() => setFormData(p => ({ ...p, nota_status: id as any }))}>
                                  {id.charAt(0).toUpperCase() + id.slice(1)}
                                </Button>
                              ))}
                            </div>
                          </div>
                        )}
                      </div>
                    )}
                  </div>

                  {/* Seção 4 - Documentos */}
                  <div className={cn("border p-4 space-y-3", isDark ? "bg-[#111d33] border-white/10" : "bg-white border-slate-200")}>
                    <p className={cn("text-[11px] font-bold uppercase tracking-wider", isDark ? "text-white/70" : "text-slate-500")}>Documentos e comprovantes</p>
                    <input
                      ref={fileInputRef}
                      type="file"
                      multiple
                      accept=".pdf,.jpg,.jpeg,.png,.webp"
                      className="hidden"
                      onChange={(e) => {
                        addAnexoFiles(Array.from(e.target.files || []));
                        e.target.value = "";
                      }}
                    />
                    <div
                      className={cn(
                        "border-2 border-dashed p-3 transition-all",
                        isDragging
                          ? (isDark ? "border-blue-400 bg-blue-500/10" : "border-blue-500 bg-blue-50")
                          : (isDark ? "border-white/10 bg-[#162440] hover:border-blue-400" : "border-slate-300 bg-white hover:border-blue-400")
                      )}
                      onDragOver={(e) => { e.preventDefault(); e.stopPropagation(); setIsDragging(true); }}
                      onDragEnter={(e) => { e.preventDefault(); e.stopPropagation(); setIsDragging(true); }}
                      onDragLeave={(e) => { e.preventDefault(); e.stopPropagation(); setIsDragging(false); }}
                      onDrop={(e) => {
                        e.preventDefault(); e.stopPropagation(); setIsDragging(false);
                        const files = Array.from(e.dataTransfer.files || []);
                        if (files.length > 0) addAnexoFiles(files);
                      }}
                    >
                      <Button type="button" variant="outline" className={cn("w-full h-10 border-dashed rounded-none", isDark ? "bg-[#162440] text-white" : "text-slate-500 bg-white")} onClick={() => fileInputRef.current?.click()}>
                        <Paperclip className="h-4 w-4 mr-2" />
                        <span className="text-xs font-bold uppercase">Adicionar documentos</span>
                      </Button>
                      <p className={cn("mt-2 text-[11px] text-center", isDark ? "text-white/50" : "text-slate-400")}>
                        Arraste arquivos aqui — PDF, JPG, PNG ou WebP
                      </p>
                      <div className="mt-3 space-y-2 max-h-32 overflow-y-auto pr-1">
                        {existingAnexos.filter((a) => !removedAttachmentIds.includes(a.id)).map((attachment, index) => (
                          <div key={attachment.id} className="flex items-center gap-2 px-3 py-2 border border-blue-200 bg-blue-50 text-blue-700">
                            <FileText className="h-4 w-4 shrink-0" />
                            <a href={attachment.file_url} target="_blank" rel="noopener noreferrer" className="text-xs font-bold truncate flex-1 hover:underline">
                              {attachment.file_name || `Documento ${index + 1}`}
                            </a>
                            <Button type="button" variant="ghost" size="sm" className="h-6 w-6 p-0" onClick={() => setRemovedAttachmentIds(prev => [...prev, attachment.id])}>
                              <X className="h-3 w-3" />
                            </Button>
                          </div>
                        ))}
                        {anexoFiles.map((file, index) => (
                          <div key={`${file.name}-${index}`} className="flex items-center gap-2 px-3 py-2 border border-emerald-200 bg-emerald-50 text-emerald-700">
                            <FileText className="h-4 w-4 shrink-0" />
                            <span className="text-xs font-bold truncate flex-1">{file.name}</span>
                            <Button type="button" variant="ghost" size="sm" className="h-6 w-6 p-0" onClick={() => setAnexoFiles(prev => prev.filter((_, i) => i !== index))}>
                              <X className="h-3 w-3" />
                            </Button>
                          </div>
                        ))}
                      </div>
                    </div>
                    <div className="flex flex-col sm:flex-row gap-4">
                      <div className="flex items-center space-x-2">
                        <Checkbox
                          id="aguardando_nota_fiscal"
                          checked={formData.aguardando_nota_fiscal}
                          onCheckedChange={(checked) => setFormData(prev => ({ ...prev, aguardando_nota_fiscal: checked as boolean }))}
                        />
                        <Label htmlFor="aguardando_nota_fiscal" className={cn("text-xs font-medium cursor-pointer", isDark ? "text-white" : "text-slate-600")}>Aguardando Nota Fiscal</Label>
                      </div>
                      <div className="flex items-center space-x-2">
                        <Checkbox
                          id="sem_documento_fiscal"
                          checked={formData.sem_documento_fiscal}
                          onCheckedChange={(checked) => setFormData(prev => ({
                            ...prev,
                            sem_documento_fiscal: checked as boolean,
                            numero_nota: checked ? (prev.numero_nota || "SNF") : (prev.numero_nota === "SNF" ? "" : prev.numero_nota)
                          }))}
                        />
                        <Label htmlFor="sem_documento_fiscal" className={cn("text-xs font-medium cursor-pointer", isDark ? "text-white" : "text-slate-600")}>Sem documento fiscal</Label>
                      </div>
                    </div>
                  </div>
                </form>

                <div className={cn("shrink-0 border-t px-6 py-4 flex gap-3", isDark ? "bg-[#111d33] border-white/10" : "bg-white border-slate-200")}>
                  <Button
                    type="button"
                    variant="ghost"
                    className={cn("flex-1 h-11 rounded-none font-semibold", isDark ? "text-white hover:bg-white/5" : "text-slate-500 hover:bg-slate-100")}
                    onClick={handleCloseDialog}
                  >
                    Cancelar
                  </Button>
                  <Button
                    type="submit"
                    form="transacao-form"
                    disabled={saveMutation.isPending}
                    className={cn("flex-[2] h-11 rounded-none font-bold", isDark ? "bg-[#2563eb] hover:bg-blue-600 text-white" : "bg-slate-900 hover:bg-slate-800 text-white")}
                  >
                    {saveMutation.isPending ? "Processando..." : editingTransaction ? "Atualizar Dados" : "Salvar Lançamento"}
                  </Button>
                </div>
              </DialogContent>
            </Dialog>
          </div>
        </div>
        <div>
          <div className="mb-3 flex min-h-[48px] items-center gap-3 border border-border bg-muted/40 px-3 py-2 text-foreground shadow-sm dark:bg-muted/20">
            {selectedIds.size > 0 ? (
              <div className="flex flex-wrap items-center gap-2 w-full">
                <Badge variant="secondary" className="h-8 px-3 bg-blue-100 text-blue-700 border-blue-200 rounded-none font-semibold shrink-0">
                  {selectedIds.size} selecionado(s)
                </Badge>
                <div className="h-6 w-px bg-slate-200 mx-1 hidden sm:block" />
                <Button 
                  variant="outline" 
                  size="sm" 
                  className="h-8 text-xs gap-1.5 border-slate-200 bg-white text-slate-700 hover:bg-green-50 hover:text-green-700 hover:border-green-200 transition-colors" 
                  onClick={() => batchUpdateStatusMutation.mutate({ ids: Array.from(selectedIds), status: "pago" })}
                >
                  <CheckCircle2 className="h-4 w-4 text-green-600 dark:text-green-400" />
                  Marcar Pago
                </Button>
                <Button 
                  variant="outline" 
                  size="sm" 
                  className="h-8 text-xs gap-1.5 border-slate-200 bg-white text-slate-700 hover:bg-yellow-50 hover:text-yellow-700 hover:border-yellow-200 transition-colors" 
                  onClick={() => batchUpdateStatusMutation.mutate({ ids: Array.from(selectedIds), status: "pendente" })}
                >
                  <XCircle className="h-4 w-4 text-yellow-600" />
                  Marcar Pendente
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  className="h-8 text-xs gap-1.5 border-slate-200 bg-white text-slate-700 hover:bg-emerald-50 hover:text-emerald-700"
                  disabled={batchReviewMutation.isPending}
                  onClick={() => batchReviewMutation.mutate({ ids: Array.from(selectedIds), revisado: true })}
                >
                  <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                  Revisar
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  className="h-8 text-xs gap-1.5 border-slate-200 bg-white text-slate-700"
                  disabled={batchReviewMutation.isPending}
                  onClick={() => batchReviewMutation.mutate({ ids: Array.from(selectedIds), revisado: false })}
                >
                  Desfazer revisão
                </Button>
                <Button 
                  variant="outline" 
                  size="sm" 
                  className="h-8 text-xs gap-1.5 border-slate-200 bg-white text-slate-700 hover:bg-blue-50 hover:text-blue-700 hover:border-blue-200 transition-colors" 
                  onClick={() => { 
                    setBatchEditData({ 
                      categoria_id: "", 
                      status: "", 
                      data_vencimento: "",
                      sem_documento_fiscal: null as any,
                      aguardando_nota_fiscal: null as any,
                      observacao: "",
                      numero_nota: "",
                      numero_processo: "",
                      numero_processo_final: [],
                    }); 
                    setIsBatchEditOpen(true); 
                  }}
                >
                  <Pencil className="h-4 w-4 text-blue-600 dark:text-blue-400" />
                  Editar
                </Button>
                <AlertDialog>
                  <AlertDialogTrigger asChild>
                    <Button 
                      variant="outline" 
                      size="sm" 
                      className="h-8 text-xs gap-1.5 border-slate-200 bg-white text-red-600 dark:text-red-400 hover:bg-red-50 hover:text-red-700 hover:border-red-200 transition-colors"
                    >
                      <Trash2 className="h-4 w-4 text-red-600 dark:text-red-400" />
                      Excluir
                    </Button>
                  </AlertDialogTrigger>
                  <AlertDialogContent>
                    <AlertDialogHeader>
                      <AlertDialogTitle>Excluir {selectedIds.size} lançamento(s)?</AlertDialogTitle>
                      <AlertDialogDescription>Esta ação não pode ser desfeita.</AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                      <AlertDialogCancel>Cancelar</AlertDialogCancel>
                      <AlertDialogAction className="bg-destructive text-destructive-foreground hover:bg-destructive/90" onClick={() => batchDeleteMutation.mutate(Array.from(selectedIds))}>
                        Sim, excluir
                      </AlertDialogAction>
                    </AlertDialogFooter>
                  </AlertDialogContent>
                </AlertDialog>
                <Button 
                  variant="ghost" 
                  size="sm" 
                  className={cn("h-8 text-xs ml-auto font-medium", isDark ? "text-white hover:text-white" : "text-slate-500 hover:text-slate-800")} 
                  onClick={() => setSelectedIds(new Set())}
                >
                  Limpar seleção
                </Button>
              </div>
            ) : (
              <div className="flex w-full flex-wrap items-center gap-2">
                <Button 
                  variant="ghost" 
                  size="sm" 
                  className="h-8 px-3 text-xs font-semibold text-foreground hover:bg-accent hover:text-accent-foreground disabled:text-muted-foreground"
                  onClick={selectByCurrentCategory}
                  disabled={filterCategoryId === "all"}
                >
                  Selecionar Categoria (Página)
                </Button>
                <Button 
                  variant="ghost" 
                  size="sm" 
                  className="h-8 px-3 text-xs font-semibold text-foreground hover:bg-accent hover:text-accent-foreground disabled:text-muted-foreground"
                  onClick={selectAllInCategory}
                  disabled={filterCategoryId === "all"}
                >
                  Selecionar Tudo da Categoria
                </Button>
                {totalPages > 1 && (
                  <div className="ml-auto flex items-center gap-1 border-l border-border pl-3" aria-label="Páginas dos lançamentos">
                    {Array.from({ length: Math.min(totalPages, 5) }, (_, index) => index + 1).map((page) => (
                      <Button
                        key={page}
                        type="button"
                        variant={currentPage === page ? "default" : "ghost"}
                        size="icon"
                        className="h-8 w-8 text-xs font-semibold"
                        aria-label={`Ir para a página ${page}`}
                        aria-current={currentPage === page ? "page" : undefined}
                        onClick={() => setCurrentPage(page)}
                      >
                        {page}
                      </Button>
                    ))}
                    {totalPages > 5 && <span className="px-1 text-sm text-muted-foreground">…</span>}
                  </div>
                )}
              </div>
            )}
          </div>
          {isLoading ? (
            <p className="text-center text-muted-foreground dark:text-white py-8">Carregando...</p>
          ) : filteredTransactions.length === 0 ? (
            <p className="text-center text-muted-foreground dark:text-white py-8">
              Nenhum lançamento encontrado
            </p>
          ) : (
            <Table>
              <TableHeader className="bg-secondary text-secondary-foreground [&_th]:text-secondary-foreground">
                <TableRow className="border-border hover:bg-accent/60">
                  <TableHead className={cn("w-8", isDark && "text-white")}>
                    <Checkbox
                      checked={paginatedTransactions.length > 0 && paginatedTransactions.every(t => selectedIds.has(t.id))}
                      onCheckedChange={toggleAllOnPage}
                    />
                  </TableHead>
                  {visibleColumns.tipo && (
                    <TableHead className={cn("cursor-pointer hover:bg-muted/50 transition-colors", isDark && "text-white")} onClick={() => handleSort('tipo')}>
                      <div className="flex items-center">Tipo <SortIndicator columnKey="tipo" /></div>
                    </TableHead>
                  )}
                  {visibleColumns.numero_processo && (
                    <TableHead className={cn("cursor-pointer hover:bg-muted/50 transition-colors", isDark && "text-white")} onClick={() => handleSort('numero_processo')}>
                      <div className="flex items-center text-xs">Proc. Inicial <SortIndicator columnKey="numero_processo" /></div>
                    </TableHead>
                  )}
                  {visibleColumns.numero_processo_final && (
                    <TableHead className={cn("cursor-pointer hover:bg-muted/50 transition-colors", isDark && "text-white")} onClick={() => handleSort('numero_processo_final')}>
                      <div className="flex items-center text-xs">Proc. Final <SortIndicator columnKey="numero_processo_final" /></div>
                    </TableHead>
                  )}
                  {visibleColumns.descricao && (
                    <TableHead className={cn("cursor-pointer hover:bg-muted/50 transition-colors", isDark && "text-white")} onClick={() => handleSort('descricao')}>
                      <div className="flex items-center">Descrição <SortIndicator columnKey="descricao" /></div>
                    </TableHead>
                  )}
                  {visibleColumns.codigo_extrato && (
                    <TableHead className={cn("cursor-pointer hover:bg-muted/50 transition-colors", isDark && "text-white")} onClick={() => handleSort('codigo_extrato')}>
                      <div className="flex items-center">Código <SortIndicator columnKey="codigo_extrato" /></div>
                    </TableHead>
                  )}
                  {visibleColumns.numero_nota && (
                    <TableHead className={cn("cursor-pointer hover:bg-muted/50 transition-colors", isDark && "text-white")} onClick={() => handleSort('numero_nota')}>
                      <div className="flex items-center">Nº Nota <SortIndicator columnKey="numero_nota" /></div>
                    </TableHead>
                  )}
                  {visibleColumns.origem && (
                    <TableHead className={cn("cursor-pointer hover:bg-muted/50 transition-colors", isDark && "text-white")} onClick={() => handleSort('origem')}>
                      <div className="flex items-center">Origem <SortIndicator columnKey="origem" /></div>
                    </TableHead>
                  )}
                  {visibleColumns.categoria && (
                    <TableHead className={cn("cursor-pointer hover:bg-muted/50 transition-colors", isDark && "text-white")} onClick={() => handleSort('_categoryName')}>
                      <div className="flex items-center">Categoria <SortIndicator columnKey="_categoryName" /></div>
                    </TableHead>
                  )}
                  {visibleColumns.data && (
                    <TableHead className={cn("cursor-pointer hover:bg-muted/50 transition-colors", isDark && "text-white")} onClick={() => handleSort('data_vencimento')}>
                      <div className="flex items-center">Data <SortIndicator columnKey="data_vencimento" /></div>
                    </TableHead>
                  )}
                  {visibleColumns.hora && (
                    <TableHead className={cn("cursor-pointer hover:bg-muted/50 transition-colors", isDark && "text-white")} onClick={() => handleSort('hora_lancamento')}>
                      <div className="flex items-center">Hora <SortIndicator columnKey="hora_lancamento" /></div>
                    </TableHead>
                  )}
                  {visibleColumns.forma_pagamento && (
                    <TableHead className={cn("cursor-pointer hover:bg-muted/50 transition-colors", isDark && "text-white")} onClick={() => handleSort('_formaPagamento')}>
                      <div className="flex items-center">Forma de pagamento <SortIndicator columnKey="_formaPagamento" /></div>
                    </TableHead>
                  )}
                  {visibleColumns.valor && (
                    <TableHead className={cn("text-right cursor-pointer hover:bg-muted/50 transition-colors", isDark && "text-white")} onClick={() => handleSort('valor')}>
                      <div className="flex items-center justify-end">Valor <SortIndicator columnKey="valor" /></div>
                    </TableHead>
                  )}
                  {visibleColumns.saldo && (
                    <TableHead className={cn("text-right", isDark && "text-white")}>Saldo</TableHead>
                  )}
                  {visibleColumns.status && (
                    <TableHead className={cn("cursor-pointer hover:bg-muted/50 transition-colors", isDark && "text-white")} onClick={() => handleSort('status')}>
                      <div className="flex items-center">Status <SortIndicator columnKey="status" /></div>
                    </TableHead>
                  )}
                  {visibleColumns.doc_fiscal && (
                    <TableHead className={cn("text-center", isDark && "text-white")}>
                      <div className="flex items-center justify-center gap-1.5">
                        Fisc.
                      </div>
                    </TableHead>
                  )}
                  {visibleColumns.acoes && (
                    <TableHead className={cn("text-right", isDark && "text-white")}>Ações</TableHead>
                  )}
                </TableRow>
              </TableHeader>


              <TableBody>
                {paginatedTransactions.map(transaction => (
                  <TableRow key={transaction.id} data-tx-id={transaction.id} className={cn(selectedIds.has(transaction.id) ? "bg-muted/30" : "", transaction.revisado && "bg-green-500/5", highlightedRow === transaction.id && "ring-2 ring-primary bg-primary/10 transition-all")}>
                    <TableCell className="w-8">
                      <Checkbox
                        checked={selectedIds.has(transaction.id)}
                        onCheckedChange={() => toggleSelection(transaction.id)}
                      />
                    </TableCell>
                    {visibleColumns.tipo && (
                      <TableCell>
                        {transaction.tipo === 'receita' ? (
                          <ArrowUpCircle className="h-5 w-5 text-green-500" />
                        ) : transaction.tipo === 'prestacao_contas' ? (
                          <FileText className="h-5 w-5 text-blue-500" />
                        ) : (
                          <ArrowDownCircle className="h-5 w-5 text-red-500" />
                        )}
                      </TableCell>
                    )}
                    {visibleColumns.numero_processo && (
                      <TableCell>
                        <span className={cn("text-xs", isDark ? "text-white" : "text-muted-foreground dark:text-white")}>{transaction.numero_processo || "—"}</span>
                      </TableCell>
                    )}
                      <TableCell>
                        <div className="flex flex-col gap-1">
                          {Array.isArray(transaction.numero_processo_final) && transaction.numero_processo_final.length > 0 ? (
                            transaction.numero_processo_final.map((num, i) => (
                              <span key={i} className={cn("text-[10px]", isDark ? "text-white" : "text-muted-foreground")}>{num}</span>
                            ))
                          ) : (
                            <span className={cn("text-xs", isDark ? "text-white" : "text-muted-foreground")}>—</span>
                          )}
                        </div>
                      </TableCell>
                    {visibleColumns.descricao && (
                      <TableCell className="font-medium max-w-[250px]">
                        <div className="flex items-start gap-1">
                          <span className="text-[11px] leading-snug line-clamp-3 whitespace-normal break-words" title={transaction.descricao}>{transaction.descricao}</span>
                          {getTransactionDocuments(transaction).length > 0 && (
                            <button 
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                openMedia(getTransactionDocuments(transaction)[0].file_url, transaction.descricao);
                              }} 
                              title={`${getTransactionDocuments(transaction).length} documento(s) anexo(s)`} 
                              className="inline-flex items-center gap-0.5 hover:opacity-80 transition-opacity cursor-pointer"
                            >
                              {/\.(jpg|jpeg|png|gif|webp)(\?|$)/i.test(getTransactionDocuments(transaction)[0].file_url) ? (
                                <ImageIcon className="h-4 w-4 text-green-600 dark:text-green-400 shrink-0" />
                              ) : (
                                <Paperclip className="h-4 w-4 text-primary dark:text-blue-400 shrink-0" />
                              )}
                              {getTransactionDocuments(transaction).length > 1 && (
                                <span className="text-[10px] font-bold text-primary dark:text-blue-400">{getTransactionDocuments(transaction).length}</span>
                              )}
                            </button>
                          )}
                        </div>
                        {transaction._memberName && (
                          <div className={cn("text-xs truncate", isDark ? "text-white" : "text-muted-foreground dark:text-white")}>
                            👤 {transaction._memberName}
                          </div>
                        )}
                      </TableCell>
                    )}
                    {visibleColumns.codigo_extrato && (
                      <TableCell>
                        <span className={cn("text-xs", isDark ? "text-white" : "text-muted-foreground dark:text-white")}>{transaction.codigo_extrato || "—"}</span>
                      </TableCell>
                    )}
                    {visibleColumns.numero_nota && (
                      <TableCell>
                        <span className={cn("text-xs", isDark ? "text-white" : "text-muted-foreground dark:text-white")}>{transaction.numero_nota || "—"}</span>
                      </TableCell>
                    )}
                    {visibleColumns.origem && (
                      <TableCell>
                        <Badge variant="outline">{getOrigemLabel(transaction.origem)}</Badge>
                      </TableCell>
                    )}
                    {visibleColumns.categoria && (
                      <TableCell>
                        {(() => {
                          const catName = getCategoryName(transaction);
                          const cat = transaction.categoria_id 
                            ? categories.find(c => c.id === transaction.categoria_id)
                            : null;
                          if (cat) {
                            const IconComp = getIconComponent(cat.icone);
                            const colorCls = getColorClass(cat.cor);
                            return (
                              <div className="flex items-center gap-1.5">
                                <div className={`w-5 h-5 rounded-none ${colorCls} flex items-center justify-center shrink-0`}>
                                  <IconComp className="h-3 w-3 text-white" />
                                </div>
                                <span className="text-xs truncate max-w-[140px]">{cat.nome}</span>
                              </div>
                            );
                          }
                          return <span className={cn("text-xs", isDark ? "text-white" : "text-muted-foreground dark:text-white")}>{catName}</span>;
                        })()}
                      </TableCell>
                    )}
                    {visibleColumns.data && (
                      <TableCell>
                        <span>{format(parseISO(transaction.data_vencimento), "dd/MM/yyyy")}</span>
                      </TableCell>
                    )}
                    {visibleColumns.hora && (
                      <TableCell>
                        <span className={cn("text-xs", isDark ? "text-white" : "text-muted-foreground dark:text-white")}>
                          {transaction.hora_lancamento?.slice(0, 5) || "—"}
                        </span>
                      </TableCell>
                    )}
                    {visibleColumns.forma_pagamento && (
                      <TableCell>
                        <span className={cn("text-xs", isDark ? "text-white" : "text-muted-foreground dark:text-white")}>
                          {resolvePaymentMethodLabel(transaction)}
                        </span>
                      </TableCell>
                    )}
                    {visibleColumns.valor && (
                      <TableCell className={`text-right font-semibold ${
                        transaction.tipo === 'receita' ? 'text-green-600 dark:text-green-400' : (transaction.tipo === 'prestacao_contas' || transaction.origem === 'despesa_funcionario') ? 'text-blue-600 dark:text-blue-400' : 'text-red-600 dark:text-red-400'
                      }`}>
                        {transaction.tipo === 'receita' ? '+' : (transaction.tipo === 'prestacao_contas' || transaction.origem === 'despesa_funcionario') ? '' : '-'}
                        {formatCurrency(transaction.valor)}
                      </TableCell>
                    )}
                    {visibleColumns.saldo && (
                      <TableCell className={cn("text-right font-medium", (transaction as any)._saldoAcumulado < 0 ? "text-red-500" : "text-slate-600 dark:text-slate-300")}>
                        {formatCurrency((transaction as any)._saldoAcumulado)}
                      </TableCell>
                    )}
                    {visibleColumns.status && (
                      <TableCell>{getStatusBadge(transaction.status)}</TableCell>
                    )}
                    {visibleColumns.doc_fiscal && (
                      <TableCell className="text-center">
                        <div className="flex items-center justify-center gap-1.5">
                          {transaction.nota_status === 'cancelada' && (
                            <div title="Nota Fiscal Cancelada">
                              <Slash className="h-4 w-4 text-destructive" />
                            </div>
                          )}
                          {transaction.nota_status === 'inutilizada' && (
                            <div title="Nota Fiscal Inutilizada">
                              <Ban className="h-4 w-4 text-amber-500" />
                            </div>
                          )}
                          {(transaction.sem_documento_fiscal || transaction.aguardando_nota_fiscal) && (
                            <div title={transaction.aguardando_nota_fiscal ? "Aguardando nota fiscal" : "Sem documento fiscal"}>
                              {transaction.aguardando_nota_fiscal ? (
                                <Clock className="h-4 w-4 text-blue-500" />
                              ) : (
                                <AlertCircle className="h-4 w-4 text-amber-500" />
                              )}
                            </div>
                          )}
                        </div>
                      </TableCell>
                    )}
                    {visibleColumns.acoes && (
                      <TableCell className="text-right">
                        <div className="flex justify-end gap-1">

                          {/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(transaction.id) && (
                            <Button
                              variant={transaction.revisado ? "secondary" : "ghost"}
                              size="icon"
                              disabled={updateReviewMutation.isPending}
                              onClick={() => updateReviewMutation.mutate({
                                id: transaction.id,
                                revisado: !transaction.revisado,
                              })}
                              title={transaction.revisado
                                ? `Revisado${transaction.revisado_em ? ` em ${format(parseISO(transaction.revisado_em), "dd/MM/yyyy 'às' HH:mm")}` : ""}. Clique para desfazer.`
                                : "Marcar como revisado"}
                              aria-label={transaction.revisado ? "Desmarcar lançamento como revisado" : "Marcar lançamento como revisado"}
                            >
                              <CheckSquare className={cn("h-4 w-4", transaction.revisado ? "text-green-600 dark:text-green-400" : "text-muted-foreground")} />
                            </Button>
                          )}

                          <Button
                          variant="ghost"
                          size="icon"
                          onClick={() => setViewingTransaction(transaction)}
                          title="Visualizar detalhes"
                        >
                          <Eye className="h-4 w-4 text-muted-foreground dark:text-white" />
                        </Button>
                        {transaction.status === 'pendente' && (
                          <div className="flex items-center gap-1">
                            <Button
                              variant="ghost"
                              size="icon"
                              onClick={() => updateStatusMutation.mutate({ 
                                id: transaction.id, 
                                status: 'pago',
                                isEmployeeExpense: transaction.origem === 'despesa_funcionario',
                                employeeExpenseId: transaction.reference_id || undefined,
                                referenceType: transaction.reference_type,
                                referenceId: transaction.reference_id,
                              })}
                              title="Marcar como pago"
                            >
                              <CheckCircle2 className="h-4 w-4 text-green-600 dark:text-green-400" />
                            </Button>
                          </div>
                        )}
                        {transaction.status === 'pago' && (
                          <Button
                            variant="ghost"
                            size="icon"
                            onClick={() => updateStatusMutation.mutate({ 
                              id: transaction.id, 
                              status: 'pendente',
                              isEmployeeExpense: transaction.origem === 'despesa_funcionario',
                              employeeExpenseId: transaction.reference_id || undefined,
                              referenceType: transaction.reference_type,
                              referenceId: transaction.reference_id,
                            })}
                            title="Reverter pagamento"
                          >
                            <XCircle className="h-4 w-4 text-yellow-600" />
                          </Button>
                        )}
                        {transaction.origem === 'site' && transaction.status !== 'cancelado' && (
                          <Button
                            variant="ghost"
                            size="icon"
                            onClick={() => {
                              if (confirm("Deseja estornar este lançamento do site? Esta ação também cancelará o pedido original.")) {
                                updateStatusMutation.mutate({ 
                                  id: transaction.id, 
                                  status: 'cancelado',
                                  referenceType: transaction.reference_type,
                                  referenceId: transaction.reference_id,
                                });
                              }
                            }}
                            title="Estornar lançamento"
                          >
                            <Ban className="h-4 w-4 text-orange-500" />
                          </Button>
                        )}
                        {(!transaction.id.startsWith('nfse_') &&
                          !transaction.id.startsWith('order_') &&
                          !transaction.id.startsWith('fix_') && 
                          !transaction.id.startsWith('bonus_') ||
                          transaction.origem === 'site') && (

                          <>
                            {!transaction.id.startsWith('sal_') && (
                              <Button
                                variant="ghost"
                                size="icon"
                                onClick={() => handleOpenDialog(transaction)}
                                title="Editar lançamento"
                              >
                                <Pencil className="h-4 w-4" />
                              </Button>
                            )}
                            <Button
                              variant="ghost"
                              size="icon"
                              onClick={() => {
                                if (confirm("Remover este lançamento?")) {
                                  deleteMutation.mutate({
                                    id: transaction.id,
                                    isEmployeeExpense: transaction.origem === 'despesa_funcionario',
                                  });
                                }
                              }}
                            >
                              <Trash2 className="h-4 w-4 text-destructive" />
                            </Button>
                          </>
                        )}
                      </div>
                    </TableCell>
                  )}
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
          {totalPages > 1 && (
            <div className="flex items-center justify-between pt-4">
              <p className="text-sm text-muted-foreground dark:text-white">
                Mostrando {((currentPage - 1) * itemsPerPage) + 1}-{Math.min(currentPage * itemsPerPage, filteredTransactions.length)} de {filteredTransactions.length} lançamentos
              </p>
              <Pagination>
                <PaginationContent>
                  <PaginationItem>
                    <PaginationPrevious
                      onClick={() => setCurrentPage(p => Math.max(1, p - 1))}
                      className={currentPage === 1 ? "pointer-events-none opacity-50" : "cursor-pointer"}
                    />
                  </PaginationItem>
                  {Array.from({ length: totalPages }, (_, i) => i + 1)
                    .filter(page => {
                      if (totalPages <= 7) return true;
                      if (page === 1 || page === totalPages) return true;
                      if (Math.abs(page - currentPage) <= 1) return true;
                      return false;
                    })
                    .map((page, idx, arr) => {
                      const elements = [];
                      if (idx > 0 && page - arr[idx - 1] > 1) {
                        elements.push(
                          <PaginationItem key={`ellipsis-${page}`}>
                            <PaginationEllipsis />
                          </PaginationItem>
                        );
                      }
                      elements.push(
                        <PaginationItem key={page}>
                          <PaginationLink
                            isActive={currentPage === page}
                            onClick={() => setCurrentPage(page)}
                            className="cursor-pointer"
                          >
                            {page}
                          </PaginationLink>
                        </PaginationItem>
                      );
                      return elements;
                    })}
                  <PaginationItem>
                    <PaginationNext
                      onClick={() => setCurrentPage(p => Math.min(totalPages, p + 1))}
                      className={currentPage === totalPages ? "pointer-events-none opacity-50" : "cursor-pointer"}
                    />
                  </PaginationItem>
                </PaginationContent>
              </Pagination>
            </div>
          )}
        </div>
      </div>

      {/* Dialog de importação */}
      <TransacoesImportDialog
        open={isImportDialogOpen}
        onOpenChange={setIsImportDialogOpen}
        companyId={companyId}
        competencia={competencia}
        onSuccess={() => {
          queryClient.invalidateQueries({ queryKey: ["financial-transactions", companyId, competencia] });
        }}
      />

      {/* Dialog de relatório */}
      <Dialog open={isExportDialogOpen} onOpenChange={setIsExportDialogOpen}>
        <DialogContent className={cn("max-w-md", isDark && "bg-[#111d33] border-white/10 text-white")}>
          <DialogHeader>
            <DialogTitle>Exportar Relatório</DialogTitle>
          </DialogHeader>
          <div className="py-4">
            <p className="text-sm text-muted-foreground dark:text-white mb-4">
              Selecione as informações que deseja incluir na planilha:
            </p>
            <div className="grid grid-cols-2 gap-4">
              {Object.keys(exportColumns).map((col) => (
                <div key={col} className="flex items-center space-x-2">
                  <Checkbox 
                    id={`export-${col}`} 
                    checked={exportColumns[col]} 
                    onCheckedChange={(checked) => 
                      setExportColumns(prev => ({ ...prev, [col]: !!checked }))
                    }
                  />
                  <Label htmlFor={`export-${col}`} className="text-sm cursor-pointer">
                    {col}
                  </Label>
                </div>
              ))}
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setIsExportDialogOpen(false)}>
              Cancelar
            </Button>
            <Button onClick={() => {
              handleExport();
              setIsExportDialogOpen(false);
            }}>
              Gerar Planilha
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Sheet de visualização de transação */}
      <Sheet open={!!viewingTransaction} onOpenChange={(open) => !open && setViewingTransaction(null)}>
        <SheetContent className={cn(isDark && "bg-card border-border text-card-foreground")}>
          <SheetHeader>
            <SheetTitle className="flex items-center gap-2 text-card-foreground">
              {viewingTransaction?.tipo === 'receita' ? (
                <ArrowUpCircle className="h-5 w-5 text-green-500" />
              ) : (
                <ArrowDownCircle className="h-5 w-5 text-red-500" />
              )}
              Detalhes do Lançamento
            </SheetTitle>
          </SheetHeader>
          {viewingTransaction && (
            <div className="mt-6 space-y-4">
              <div>
                <p className="text-sm font-medium text-foreground/75">Descrição</p>
                <p className="font-medium">{viewingTransaction.descricao}</p>
              </div>
              <Separator />
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <p className="text-sm font-medium text-foreground/75">Tipo</p>
                  <Badge variant={viewingTransaction.tipo === 'receita' ? 'default' : 'destructive'}>
                    {viewingTransaction.tipo === 'receita' ? 'Receita' : 'Despesa'}
                  </Badge>
                </div>
                <div>
                  <p className="text-sm font-medium text-foreground/75">Status</p>
                  {getStatusBadge(viewingTransaction.status)}
                </div>
              </div>
              <Separator />
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <p className="text-sm font-medium text-foreground/75">Valor</p>
                  <p className={`text-lg font-bold ${viewingTransaction.tipo === 'receita' ? 'text-green-600 dark:text-green-400' : 'text-red-600 dark:text-red-400'}`}>
                    {formatCurrency(viewingTransaction.valor)}
                  </p>
                </div>
                <div>
                  <p className="text-sm font-medium text-foreground/75">Data e hora</p>
                  <p className="font-medium">
                    {format(parseISO(viewingTransaction.data_vencimento), "dd/MM/yyyy")}
                    {viewingTransaction.hora_lancamento ? ` às ${viewingTransaction.hora_lancamento.slice(0, 5)}` : ""}
                  </p>
                </div>
              </div>
              <Separator />
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <p className="text-sm font-medium text-foreground/75">Origem</p>
                  <Badge variant="outline">{getOrigemLabel(viewingTransaction.origem)}</Badge>
                </div>
                <div>
                  <p className="text-sm font-medium text-foreground/75">Categoria</p>
                  <p className="font-medium">{getCategoryName(viewingTransaction)}</p>
                </div>
              </div>
              {viewingTransaction.codigo_extrato && (
                <>
                  <Separator />
                  <div>
                    <p className="text-sm font-medium text-foreground/75">Código do Lançamento</p>
                    <p className="font-medium">{viewingTransaction.codigo_extrato}</p>
                  </div>
                </>
              )}
              {viewingTransaction.numero_nota && (
                <>
                  <Separator />
                  <div>
                    <p className="text-sm font-medium text-foreground/75">Nº Nota Fiscal</p>
                    <p className="font-medium">{viewingTransaction.numero_nota}</p>
                  </div>
                </>
              )}
              {viewingTransaction.numero_processo && (
                <>
                  <Separator />
                  <div>
                    <p className="text-sm font-medium text-foreground/75">N° do Processo</p>
                    <p className="font-medium">{viewingTransaction.numero_processo}</p>
                  </div>
                </>
              )}
              {viewingTransaction.numero_processo_final && Array.isArray(viewingTransaction.numero_processo_final) && viewingTransaction.numero_processo_final.length > 0 && (
                <>
                  <Separator />
                  <div>
                    <p className="text-sm font-medium text-foreground/75">N° Processo Final</p>
                    <div className="flex flex-wrap gap-2 mt-1">
                      {viewingTransaction.numero_processo_final.map((num, i) => (
                        <Badge key={i} variant="secondary" className="text-xs">{num}</Badge>
                      ))}
                    </div>
                  </div>
                </>
              )}
              {viewingTransaction.data_pagamento && (
                <>
                  <Separator />
                  <div>
                    <p className="text-sm font-medium text-foreground/75">Data do Pagamento</p>
                    <p className="font-medium">{format(parseISO(viewingTransaction.data_pagamento), "dd/MM/yyyy")}</p>
                  </div>
                </>
              )}
              {getTransactionDocuments(viewingTransaction).length > 0 && (
                <>
                  <Separator />
                  <div>
                    <p className="text-sm font-medium text-foreground/75">Documentos Anexos</p>
                    <div className="mt-2 space-y-2">
                      {getTransactionDocuments(viewingTransaction).map((document, index) => (
                         /\.(jpg|jpeg|png|gif|webp)(\?|$)/i.test(document.file_url) ? (
                          <div 
                            key={document.id} 
                            className="block cursor-pointer"
                            onClick={() => openMedia(document.file_url, document.file_name || `Comprovante ${index + 1}`)}
                          >
                            <img
                              src={document.file_url}
                              alt={document.file_name || `Comprovante ${index + 1}`}
                              className="max-w-full max-h-64 rounded-none border border-border object-contain hover:opacity-90 transition-opacity"
                            />
                          </div>
                        ) : (
                          <button 
                            key={document.id} 
                            type="button"
                            onClick={() => openMedia(document.file_url, document.file_name || `Documento ${index + 1}`)}
                            className="inline-flex items-center gap-1 text-primary dark:text-blue-400 hover:underline text-sm"
                          >
                            <Paperclip className="h-4 w-4" />
                            {document.file_name || `Ver documento ${index + 1}`}
                            <ExternalLink className="h-3 w-3" />
                          </button>
                        )
                      ))}
                    </div>
                  </div>
                </>
              )}
              {viewingTransaction.observacao && (
                <>
                  <Separator />
                  <div>
                    <p className="text-sm text-muted-foreground dark:text-white">Observação</p>
                    <p>{viewingTransaction.observacao}</p>
                  </div>
                </>
              )}
              {viewingTransaction.sem_documento_fiscal && (
                <>
                  <Separator />
                  <div className="flex items-center gap-2 text-amber-600 dark:text-amber-400">
                    <AlertCircle className="h-4 w-4" />
                    <p className="text-sm font-medium">Sem documento fiscal</p>
                  </div>
                </>
              )}
              {viewingTransaction.aguardando_nota_fiscal && (
                <>
                  <Separator />
                  <div className="flex items-center gap-2 text-blue-600 dark:text-blue-400">
                    <Clock className="h-4 w-4" />
                    <p className="text-sm font-medium">Aguardando Nota Fiscal</p>
                  </div>
                </>
              )}
            </div>
          )}
        </SheetContent>
      </Sheet>

      {/* Sheet para Prestação de Contas */}
      <Sheet open={isPrestacaoContasOpen} onOpenChange={setIsPrestacaoContasOpen}>
        <SheetContent side="right" className={cn("w-full sm:max-w-[600px] p-0 border-none overflow-y-auto", isDark ? "bg-[#0b1221]" : "bg-slate-50")}>
          <div className="relative h-40 overflow-hidden bg-gradient-to-br from-blue-600 to-indigo-800">
            <div className="absolute inset-0 bg-grid-white/10 [mask-image:linear-gradient(0deg,transparent,black)]"></div>
            <SheetHeader className="relative z-10 p-8 h-full flex flex-col justify-end text-left">
              <div className="flex items-center gap-4 mb-2">
                <div className="w-10 h-10 rounded-none bg-white/10 backdrop-blur-md flex items-center justify-center border border-white/20">
                  <Receipt className="h-5 w-5 text-white" />
                </div>
                <SheetTitle className="text-2xl font-bold text-white tracking-tight">
                  Prestação de Contas
                </SheetTitle>
              </div>
              <p className="text-white text-sm font-medium">Informe os detalhes da prestação de contas do colaborador.</p>
            </SheetHeader>
          </div>

          <form onSubmit={(e) => {
            e.preventDefault();
            // Reuse saveMutation logic but adapted for prestacaoData
            const adaptedFormData = {
              ...formData,
              valor: prestacaoData.valor_pago,
              data_pagamento: prestacaoData.data_pagamento,
              numero_processo: prestacaoData.numero_processo,
              numero_processo_final: prestacaoData.numero_processo_final,
              status: 'pago' as const,
              tipo: 'prestacao_contas' as const,
            };
            saveMutation.mutate(adaptedFormData as any);
          }} className="p-8 -mt-6 relative z-20 space-y-6">
            <div className={cn("p-6 rounded-none2xl shadow-sm border space-y-8", isDark ? "bg-[#111d33] border-white/10" : "bg-white border-slate-200")}>

              {/* Seção: Detalhes do Pagamento */}
              <div className="space-y-4">
                <div className="flex items-center gap-2">
                  <span className="w-1 h-5 bg-blue-500 rounded-none" />
                  <h3 className={cn("text-sm font-bold uppercase tracking-wider", isDark ? "text-white" : "text-slate-700")}>Detalhes do Pagamento</h3>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                  <div className="space-y-2">
                    <Label className={cn("text-xs font-bold uppercase tracking-wider ml-1", isDark ? "text-white" : "text-slate-500")}>Quando foi pago</Label>
                    <Input
                      type="date"
                      value={prestacaoData.data_pagamento}
                      onChange={(e) => setPrestacaoData(prev => ({ ...prev, data_pagamento: e.target.value }))}
                      className={cn("focus:border-blue-400 focus:ring-blue-400/20 rounded-none h-12 text-sm shadow-sm", isDark ? "bg-[#162440] border-white/10 text-white" : "border-slate-200 bg-white text-slate-700")}
                      required
                    />
                  </div>

                  <div className="space-y-2">
                    <Label className={cn("text-xs font-bold uppercase tracking-wider ml-1", isDark ? "text-white" : "text-slate-500")}>Valor que estava pendente</Label>
                    <div className="relative">
                      <span className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 dark:text-white/60 font-medium text-sm">R$</span>
                      <Input
                        disabled
                        value={formatCurrency(prestacaoData.valor_pendente).replace('R$', '').trim()}
                        className={cn("focus:border-blue-400 focus:ring-blue-400/20 rounded-none h-12 pl-10 font-bold shadow-sm opacity-70 cursor-not-allowed", isDark ? "bg-[#162440]/50 border-white/10 text-white" : "border-slate-200 bg-slate-100 text-slate-700")}
                      />
                    </div>
                  </div>

                  <div className="space-y-2 md:col-span-2">
                    <Label className={cn("text-xs font-bold uppercase tracking-wider ml-1", isDark ? "text-white" : "text-slate-500")}>Valor Pago</Label>
                    <div className="relative">
                      <span className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 dark:text-white font-medium text-sm">R$</span>
                      <Input
                        value={prestacaoData.valor_pago}
                        onChange={(e) => setPrestacaoData(prev => ({ ...prev, valor_pago: e.target.value }))}
                        placeholder="0,00"
                        className={cn("focus:border-blue-400 focus:ring-blue-400/20 rounded-none h-12 pl-10 font-bold text-base shadow-sm", isDark ? "bg-[#162440] border-white/10 text-white" : "border-slate-200 bg-white text-slate-700")}
                        required
                      />
                    </div>
                  </div>
                </div>
              </div>

              {/* Seção: Processos Vinculados */}
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <span className="w-1 h-5 bg-blue-500 rounded-none" />
                    <h3 className={cn("text-sm font-bold uppercase tracking-wider", isDark ? "text-white" : "text-slate-700")}>Processos Vinculados</h3>
                  </div>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="h-8 text-[11px] font-bold uppercase tracking-tight text-blue-500 hover:text-blue-400 hover:bg-blue-500/10 px-2"
                    onClick={() => setPrestacaoData(prev => ({ ...prev, numero_processo_final: [...(prev.numero_processo_final.length === 0 ? [""] : prev.numero_processo_final), ""] }))}
                  >
                    <Plus className="h-4 w-4 mr-1" /> Adicionar Processo
                  </Button>
                </div>

                <div className="space-y-2">
                  <Label className={cn("text-[11px] font-bold uppercase tracking-wider ml-1", isDark ? "text-white/70" : "text-slate-500")}>Nº Processo Inicial</Label>
                  <Input
                    value={prestacaoData.numero_processo}
                    onChange={(e) => setPrestacaoData(prev => ({ ...prev, numero_processo: e.target.value }))}
                    placeholder="Ex: PROC-2024-001"
                    className={cn("focus:border-blue-400 focus:ring-blue-400/20 rounded-none h-12 text-sm shadow-sm", isDark ? "bg-[#162440] border-white/10 text-white" : "border-slate-200 bg-white text-slate-700")}
                  />
                </div>

                <div className="space-y-2">
                  <Label className={cn("text-[11px] font-bold uppercase tracking-wider ml-1", isDark ? "text-white/70" : "text-slate-500")}>
                    Nº Processo{prestacaoData.numero_processo_final.length > 1 ? "s" : ""} Final{prestacaoData.numero_processo_final.length > 1 ? "is" : ""}
                  </Label>
                  <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
                    {(prestacaoData.numero_processo_final.length === 0 ? [""] : prestacaoData.numero_processo_final).map((num, index, list) => (
                      <div key={index} className="flex items-center gap-2">
                        <div className="relative flex-1">
                          <span className={cn("absolute left-3 top-1/2 -translate-y-1/2 text-[10px] font-bold uppercase tracking-wider", isDark ? "text-white/30" : "text-slate-300")}>
                            {String(index + 1).padStart(2, "0")}
                          </span>
                          <Input
                            value={num}
                            onChange={(e) => {
                              const base = prestacaoData.numero_processo_final.length === 0 ? [""] : [...prestacaoData.numero_processo_final];
                              base[index] = e.target.value;
                              setPrestacaoData(prev => ({ ...prev, numero_processo_final: base }));
                            }}
                            placeholder={`Ex: PROC-2024-00${index + 2}`}
                            className={cn("focus:border-blue-400 focus:ring-blue-400/20 rounded-none h-12 pl-10 text-sm shadow-sm", isDark ? "bg-[#162440] border-white/10 text-white" : "border-slate-200 bg-white text-slate-700")}
                          />
                        </div>
                        {list.length > 1 && (
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            className="h-12 w-12 shrink-0 rounded-none text-slate-400 hover:text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-900/20"
                            onClick={() => {
                              const newNums = prestacaoData.numero_processo_final.filter((_, i) => i !== index);
                              setPrestacaoData(prev => ({ ...prev, numero_processo_final: newNums }));
                            }}
                          >
                            <X className="h-4 w-4" />
                          </Button>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              <div className="space-y-4">
                <Label className={cn("text-xs font-bold uppercase tracking-wider ml-1", isDark ? "text-white" : "text-slate-500")}>Anexar Documentos</Label>
                <div
                  className={cn(
                    "min-h-32 rounded-none border-2 border-dashed p-4 transition-all flex flex-col items-center justify-center gap-2",
                    isDragging
                      ? (isDark ? "border-blue-400 bg-blue-500/10" : "border-blue-500 bg-blue-50")
                      : (isDark ? "border-white/10 bg-[#162440] hover:border-blue-400" : "border-slate-300 bg-white hover:border-blue-400")
                  )}
                  onDragOver={(e) => { e.preventDefault(); e.stopPropagation(); setIsDragging(true); }}
                  onDragEnter={(e) => { e.preventDefault(); e.stopPropagation(); setIsDragging(true); }}
                  onDragLeave={(e) => { e.preventDefault(); e.stopPropagation(); setIsDragging(false); }}
                  onDrop={(e) => {
                    e.preventDefault(); e.stopPropagation(); setIsDragging(false);
                    const files = Array.from(e.dataTransfer.files || []);
                    if (files.length > 0) addAnexoFiles(files);
                  }}
                >
                  <Button type="button" variant="outline" className={cn("border-dashed rounded-none px-8", isDark ? "bg-[#162440] text-white" : "text-slate-500 bg-white")} onClick={() => fileInputRef.current?.click()}>
                    <Upload className="h-4 w-4 mr-2" />
                    <span className="text-xs font-bold uppercase text-nowrap">Selecionar Arquivos</span>
                  </Button>
                  <p className="text-[10px] text-muted-foreground uppercase font-bold tracking-widest mt-1 text-center">Ou arraste e solte os documentos aqui</p>
                </div>

                <div className="space-y-2 max-h-48 overflow-y-auto pr-1">
                  {existingAnexos.filter((a) => !removedAttachmentIds.includes(a.id)).map((attachment, index) => (
                    <div key={attachment.id} className="flex items-center gap-2 px-3 py-2 rounded-none border border-blue-100 bg-blue-50/50 text-blue-700">
                      <FileText className="h-4 w-4 shrink-0" />
                      <a href={attachment.file_url} target="_blank" rel="noopener noreferrer" className="text-xs font-bold truncate flex-1 hover:underline">
                        {attachment.file_name || `Documento ${index + 1}`}
                      </a>
                      <Button type="button" variant="ghost" size="sm" className="h-6 w-6 p-0 hover:bg-rose-100 hover:text-rose-600" onClick={() => setRemovedAttachmentIds(prev => [...prev, attachment.id])}>
                        <X className="h-3 w-3" />
                      </Button>
                    </div>
                  ))}
                  {anexoFiles.map((file, index) => (
                    <div key={`${file.name}-${index}`} className="flex items-center gap-2 px-3 py-2 rounded-none border border-emerald-100 bg-emerald-50/50 text-emerald-700">
                      <FileText className="h-4 w-4 shrink-0" />
                      <span className="text-xs font-bold truncate flex-1">{file.name}</span>
                      <Button type="button" variant="ghost" size="sm" className="h-6 w-6 p-0 hover:bg-rose-100 hover:text-rose-600" onClick={() => setAnexoFiles(prev => prev.filter((_, i) => i !== index))}>
                        <X className="h-3 w-3" />
                      </Button>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            <div className="flex flex-col sm:flex-row gap-3 pt-4 pb-8">
              <Button
                type="submit"
                className="flex-1 h-14 rounded-none2xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-base shadow-lg shadow-blue-500/20 transition-all active:scale-95"
                disabled={saveMutation.isPending}
              >
                {saveMutation.isPending ? "Processando..." : "Salvar Prestação de Contas"}
              </Button>
              <Button
                type="button"
                variant="outline"
                onClick={handleClosePrestacaoContas}
                className={cn("h-14 px-8 rounded-none2xl font-bold border-2 transition-all active:scale-95", isDark ? "border-white/10 text-white hover:bg-white/5" : "border-slate-200 text-slate-500 hover:bg-slate-50")}
              >
                Cancelar
              </Button>
            </div>
          </form>
        </SheetContent>
      </Sheet>

      {/* Dialog de edição em lote */}
      <Dialog open={isBatchEditOpen} onOpenChange={setIsBatchEditOpen}>
        <DialogContent className={cn(isDark && "bg-[#111d33] border-white/10 text-white")}>
          <DialogHeader>
            <DialogTitle>Editar {selectedIds.size} lançamento(s) em lote</DialogTitle>
          </DialogHeader>
          <p className="text-sm text-muted-foreground dark:text-white">Preencha apenas os campos que deseja alterar. Campos vazios serão mantidos.</p>
          <div className="space-y-4 pt-2">
            <div className="space-y-2">
              <Label>Categoria</Label>
              <Select value={batchEditData.categoria_id} onValueChange={(v) => setBatchEditData(prev => ({ ...prev, categoria_id: v }))}>
                <SelectTrigger>
                  <SelectValue placeholder="Manter atual" />
                </SelectTrigger>
                <SelectContent>
                  {categories.map(cat => {
                    const IconComp = getIconComponent(cat.icone);
                    const colorCls = getColorClass(cat.cor);
                    return (
                      <SelectItem key={cat.id} value={cat.id}>
                        <div className="flex items-center gap-2">
                          <div className={`w-4 h-4 rounded-none ${colorCls} flex items-center justify-center shrink-0`}>
                            <IconComp className="h-2.5 w-2.5 text-white" />
                          </div>
                          {cat.nome}
                        </div>
                      </SelectItem>
                    );
                  })}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-2">
              <Label>Status</Label>
              <Select value={batchEditData.status} onValueChange={(v) => setBatchEditData(prev => ({ ...prev, status: v }))}>
                <SelectTrigger>
                  <SelectValue placeholder="Manter atual" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="pendente">Pendente</SelectItem>
                  <SelectItem value="pago">Pago</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-2">
              <Label>Data de Vencimento</Label>
              <Input
                type="date"
                value={batchEditData.data_vencimento}
                onChange={(e) => setBatchEditData(prev => ({ ...prev, data_vencimento: e.target.value }))}
              />
            </div>

            <div className="space-y-2">
              <Label>Número da Nota</Label>
              <Input
                placeholder="Número da nota fiscal"
                value={batchEditData.numero_nota}
                onChange={(e) => setBatchEditData(prev => ({ ...prev, numero_nota: e.target.value }))}
              />
            </div>

            <div className="space-y-2">
              <Label>Número do Processo</Label>
              <Input
                placeholder="Número do processo"
                value={batchEditData.numero_processo}
                onChange={(e) => setBatchEditData(prev => ({ ...prev, numero_processo: e.target.value }))}
              />
            </div>

            <div className="space-y-2">
              <Label>Observação</Label>
              <Textarea
                placeholder="Adicione uma observação..."
                value={batchEditData.observacao}
                onChange={(e) => setBatchEditData(prev => ({ ...prev, observacao: e.target.value }))}
                className="min-h-[80px]"
              />
            </div>

            <div className="grid grid-cols-2 gap-4 pt-2">
              <div className="flex items-center space-x-2">
                <Checkbox 
                  id="batch-aguardando-nf" 
                  checked={batchEditData.aguardando_nota_fiscal === true}
                  onCheckedChange={(checked) => {
                    const isChecked = checked === 'indeterminate' ? null : (checked as boolean);
                    setBatchEditData(prev => ({ ...prev, aguardando_nota_fiscal: isChecked }));
                  }}
                />
                <Label 
                  htmlFor="batch-aguardando-nf"
                  className="text-sm font-medium leading-none"
                >
                  Aguardando Nota Fiscal
                </Label>
              </div>

              <div className="flex items-center space-x-2">
                <Checkbox 
                  id="batch-no-doc" 
                  checked={batchEditData.sem_documento_fiscal === true}
                  onCheckedChange={(checked) => {
                    const isChecked = checked === 'indeterminate' ? null : (checked as boolean);
                    setBatchEditData(prev => ({ 
                      ...prev, 
                      sem_documento_fiscal: isChecked,
                      numero_nota: isChecked ? (prev.numero_nota || "SNF") : (prev.numero_nota === "SNF" ? "" : prev.numero_nota)
                    }));
                  }}
                />
                <Label 
                  htmlFor="batch-no-doc"
                  className="text-sm font-medium leading-none"
                >
                  Sem respaldo fiscal
                </Label>
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-4">
              <Button variant="outline" onClick={() => setIsBatchEditOpen(false)}>Cancelar</Button>
              <Button 
                onClick={() => batchEditMutation.mutate(batchEditData)}
                disabled={batchEditMutation.isPending || (!batchEditData.categoria_id && !batchEditData.status && !batchEditData.data_vencimento && batchEditData.sem_documento_fiscal === null && batchEditData.aguardando_nota_fiscal === null && !batchEditData.observacao && !batchEditData.numero_nota)}
              >
                {batchEditMutation.isPending ? "Salvando..." : "Aplicar alterações"}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
