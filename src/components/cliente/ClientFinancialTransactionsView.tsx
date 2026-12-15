import { usePersistentFilter } from "@/hooks/usePersistentFilter";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { format, startOfMonth, endOfMonth, subMonths } from "date-fns";
import { ptBR } from "date-fns/locale";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { 
  TrendingUp, 
  TrendingDown, 
  DollarSign,
  ArrowUpCircle,
  ArrowDownCircle,
  Receipt,
  CreditCard,
  FileText,
  Pencil,
  Plus,
  Search,
  AlertCircle
} from "lucide-react";
import { useState } from "react";
import { Input } from "@/components/ui/input";
import TransactionEditDialog from "./TransactionEditDialog";
import TransactionCreateDialog from "./TransactionCreateDialog";
import { useClientThemeClasses } from "@/hooks/useClientThemeClasses";
import { cn } from "@/lib/utils";

interface ClientFinancialTransactionsViewProps {
  companyId: string;
}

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
}

interface Category {
  id: string;
  nome: string;
  tipo: string;
  icone: string | null;
  cor: string | null;
}

const formatCurrency = (value: number) => {
  return new Intl.NumberFormat('pt-BR', {
    style: 'currency',
    currency: 'BRL'
  }).format(value);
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
  };
  return labels[origem] || origem;
};

const getOrigemIcon = (origem: string) => {
  switch (origem) {
    case "imposto":
      return <Receipt className="h-4 w-4" />;
    case "parcelamento":
      return <CreditCard className="h-4 w-4" />;
    default:
      return <FileText className="h-4 w-4" />;
  }
};

export function ClientFinancialTransactionsView({ companyId }: ClientFinancialTransactionsViewProps) {
  const { isDark, theme } = useClientThemeClasses();
  const [period, setPeriod] = useState("current");
  const [filterType, setFilterType] = useState<string>("all");
  const [filterDoc, setFilterDoc] = useState<string>("all");
  const [editingTransaction, setEditingTransaction] = useState<Transaction | null>(null);
  const [createDialogOpen, setCreateDialogOpen] = useState(false);
  const [searchTerm, setSearchTerm] = usePersistentFilter("ClientFinancialTransactionsView:searchTerm", "");

  const getStatusBadge = (status: string) => {
    switch (status) {
      case "pago":
        return <Badge className={cn(isDark ? "bg-green-500/20 text-green-400 border-green-500/30" : "bg-green-100 text-green-700 hover:bg-green-100")}>Pago</Badge>;
      case "pendente":
        return <Badge className={cn(isDark ? "bg-yellow-500/20 text-yellow-400 border-yellow-500/30" : "bg-yellow-100 text-yellow-700 hover:bg-yellow-100")}>Pendente</Badge>;
      case "atrasado":
        return <Badge className={cn(isDark ? "bg-red-500/20 text-red-400 border-red-500/30" : "bg-red-100 text-red-700")}>Atrasado</Badge>;
      case "cancelado":
        return <Badge variant="secondary" className={isDark ? "bg-gray-500/20 text-gray-400" : ""}>Cancelado</Badge>;
      default:
        return <Badge variant="outline" className={isDark ? "border-white/10 text-gray-400" : ""}>{status}</Badge>;
    }
  };

  const getDateRange = () => {
    const now = new Date();
    switch (period) {
      case "current":
        return { start: startOfMonth(now), end: endOfMonth(now) };
      case "last":
        const lastMonth = subMonths(now, 1);
        return { start: startOfMonth(lastMonth), end: endOfMonth(lastMonth) };
      case "last3":
        return { start: startOfMonth(subMonths(now, 2)), end: endOfMonth(now) };
      default:
        return { start: startOfMonth(now), end: endOfMonth(now) };
    }
  };

  const { start, end } = getDateRange();
  const competenciaStart = format(start, "yyyy-MM");
  const competenciaEnd = format(end, "yyyy-MM");

  // Fetch transactions
  const { data: transactions = [], isLoading } = useQuery({
    queryKey: ["client-financial-transactions", companyId, period],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("company_financial_transactions")
        .select("*")
        .eq("company_id", companyId)
        .neq("status", "cancelado")
        .gte("competencia", competenciaStart)
        .lte("competencia", competenciaEnd)
        .order("data_vencimento", { ascending: false });

      if (error) throw error;
      return data as Transaction[];
    },
    enabled: !!companyId,
  });

  // Fetch categories
  const { data: categories = [] } = useQuery({
    queryKey: ["financial-categories-client"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("financial_categories")
        .select("*")
        .eq("ativo", true);

      if (error) throw error;
      return data as Category[];
    },
  });

  const getCategoryName = (categoryId: string | null) => {
    if (!categoryId) return "-";
    const category = categories.find(c => c.id === categoryId);
    return category?.nome || "-";
  };

  const filteredTransactions = transactions.filter(t => {
    if (filterType !== "all" && t.tipo !== filterType) return false;
    if (filterDoc === "without" && t.observacao && t.observacao.includes("comprovante_url")) {
      // This is a bit tricky since Transaction interface doesn't have comprovante_url
      // but the actual data might have it if it's in the DB.
      // Let's check if the interface should be updated.
    }
    
    // For now, let's assume we need to update the interface first to be safe
    // but I'll implement the logic assuming the field exists in the data returned by supabase.
    if (filterDoc === "without") {
      const hasDoc = (t as any).comprovante_url || (t as any).documento_url;
      const isJustified = (t as any).sem_documento_fiscal;
      if (hasDoc || isJustified) return false;
    } else if (filterDoc === "with") {
      const hasDoc = (t as any).comprovante_url || (t as any).documento_url;
      if (!hasDoc) return false;
    }

    if (searchTerm.trim()) {
      const term = searchTerm.toLowerCase();
      const categoryName = getCategoryName(t.categoria_id).toLowerCase();
      const origemLabel = getOrigemLabel(t.origem).toLowerCase();
      const statusLabel = t.status.toLowerCase();
      const valorStr = formatCurrency(Number(t.valor)).toLowerCase();
      const dateStr = format(new Date(t.data_vencimento + 'T12:00:00'), "dd/MM/yyyy");
      return (
        t.descricao.toLowerCase().includes(term) ||
        categoryName.includes(term) ||
        origemLabel.includes(term) ||
        statusLabel.includes(term) ||
        valorStr.includes(term) ||
        dateStr.includes(term) ||
        t.tipo.toLowerCase().includes(term) ||
        (t.observacao && t.observacao.toLowerCase().includes(term))
      );
    }
    return true;
  });

  const isNotaInvalida = (t: any) =>
    t?.nota_status && ['cancelada', 'inutilizada'].includes(String(t.nota_status).toLowerCase());

  const totais = {
    receitas: transactions.filter(t => t.tipo === 'receita' && !isNotaInvalida(t)).reduce((sum, t) => sum + Number(t.valor), 0),
    despesas: transactions.filter(t => t.tipo === 'despesa' && !isNotaInvalida(t)).reduce((sum, t) => sum + Number(t.valor), 0),
    pendentes: transactions.filter(t => t.status === 'pendente' && !isNotaInvalida(t)).reduce((sum, t) => sum + Number(t.valor), 0),
    pagos: transactions.filter(t => t.status === 'pago' && !isNotaInvalida(t)).reduce((sum, t) => sum + Number(t.valor), 0),
  };

  const saldo = totais.receitas - totais.despesas;

  if (isLoading) {
    return (
      <div className="flex items-center justify-center py-8">
        <p className={theme.textMuted}>Carregando...</p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Filters */}
      <div className="flex flex-wrap gap-4 items-center justify-between">
        <div className="flex flex-wrap gap-4 items-center flex-1">
          <div className="relative flex-1 min-w-[200px] max-w-[400px]">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <Input
              placeholder="Pesquisar lançamentos..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className={cn("pl-9", isDark && "bg-[#21262d] border-white/10 text-gray-300 placeholder:text-gray-500")}
            />
          </div>


          <Select value={filterType} onValueChange={setFilterType}>
            <SelectTrigger className={cn("w-[150px]", isDark && "bg-[#21262d] border-white/10 text-gray-300")}>
              <SelectValue placeholder="Tipo" />
            </SelectTrigger>
            <SelectContent className={isDark ? "bg-[#21262d] border-white/10" : ""}>
              <SelectItem value="all">Todos</SelectItem>
              <SelectItem value="receita">Receitas</SelectItem>
              <SelectItem value="despesa">Despesas</SelectItem>
            </SelectContent>
          </Select>

          <Select value={filterDoc} onValueChange={setFilterDoc}>
            <SelectTrigger className={cn("w-[180px]", isDark && "bg-[#21262d] border-white/10 text-gray-300")}>
              <SelectValue placeholder="Documentos" />
            </SelectTrigger>
            <SelectContent className={isDark ? "bg-[#21262d] border-white/10" : ""}>
              <SelectItem value="all">Todos Docs</SelectItem>
              <SelectItem value="without">Sem Documento</SelectItem>
              <SelectItem value="with">Com Documento</SelectItem>
            </SelectContent>
          </Select>
        </div>

        <Button
          onClick={() => setCreateDialogOpen(true)}
          className="gap-2"
          size="sm"
        >
          <Plus className="h-4 w-4" />
          Novo Lançamento
        </Button>
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <Card className={cn(theme.cardClass)}>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className={cn("text-sm font-medium", theme.textSecondary)}>Receitas</CardTitle>
            <div className={cn("p-1.5 rounded-lg", isDark ? "bg-green-500/20" : "bg-green-50")}>
              <TrendingUp className={cn("h-4 w-4", isDark ? "text-green-400" : "text-green-600")} />
            </div>
          </CardHeader>
          <CardContent>
            <div className={cn("text-xl font-bold", isDark ? "text-green-400" : "text-green-600")}>
              {formatCurrency(totais.receitas)}
            </div>
          </CardContent>
        </Card>

        <Card className={cn(theme.cardClass)}>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className={cn("text-sm font-medium", theme.textSecondary)}>Despesas</CardTitle>
            <div className={cn("p-1.5 rounded-lg", isDark ? "bg-red-500/20" : "bg-red-50")}>
              <TrendingDown className={cn("h-4 w-4", isDark ? "text-red-400" : "text-red-600")} />
            </div>
          </CardHeader>
          <CardContent>
            <div className={cn("text-xl font-bold", isDark ? "text-red-400" : "text-red-600")}>
              {formatCurrency(totais.despesas)}
            </div>
          </CardContent>
        </Card>

        <Card className={cn(theme.cardClass)}>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className={cn("text-sm font-medium", theme.textSecondary)}>Saldo</CardTitle>
            <div className={cn("p-1.5 rounded-lg", saldo >= 0 ? (isDark ? "bg-blue-500/20" : "bg-blue-50") : (isDark ? "bg-orange-500/20" : "bg-orange-50"))}>
              <DollarSign className={cn("h-4 w-4", saldo >= 0 ? (isDark ? "text-blue-400" : "text-blue-600") : (isDark ? "text-orange-400" : "text-orange-600"))} />
            </div>
          </CardHeader>
          <CardContent>
            <div className={cn("text-xl font-bold", saldo >= 0 ? (isDark ? "text-blue-400" : "text-blue-600") : (isDark ? "text-orange-400" : "text-orange-600"))}>
              {formatCurrency(saldo)}
            </div>
          </CardContent>
        </Card>

        <Card className={cn(theme.cardClass)}>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className={cn("text-sm font-medium", theme.textSecondary)}>Pendentes</CardTitle>
            <div className={cn("p-1.5 rounded-lg", isDark ? "bg-yellow-500/20" : "bg-yellow-50")}>
              <Receipt className={cn("h-4 w-4", isDark ? "text-yellow-400" : "text-yellow-600")} />
            </div>
          </CardHeader>
          <CardContent>
            <div className={cn("text-xl font-bold", isDark ? "text-yellow-400" : "text-yellow-600")}>
              {formatCurrency(totais.pendentes)}
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Transactions Table */}
      <Card className={cn(theme.cardClass)}>
        <CardHeader className={cn("border-b", isDark ? "border-white/5" : "")}>
          <CardTitle className={cn("text-lg flex items-center gap-2", theme.textPrimary)}>
            <div className={cn("p-1.5 rounded-lg", isDark ? "bg-[#9b8a54]/20" : "bg-primary/10")}>
              <DollarSign className={cn("h-4 w-4", isDark ? "text-[#9b8a54]" : "text-primary")} />
            </div>
            Lançamentos Financeiros
          </CardTitle>
        </CardHeader>
        <CardContent className="pt-4">
          {filteredTransactions.length === 0 ? (
            <div className={cn("text-center py-8", theme.textMuted)}>
              Nenhum lançamento encontrado no período
            </div>
          ) : (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow className={cn("border-b", theme.border, isDark ? "bg-[#21262d]" : "bg-muted/30")}>
                    <TableHead className={theme.textSecondary}>Tipo</TableHead>
                    <TableHead className={theme.textSecondary}>Descrição</TableHead>
                    <TableHead className={theme.textSecondary}>Origem</TableHead>
                    <TableHead className={theme.textSecondary}>Categoria</TableHead>
                    <TableHead className={theme.textSecondary}>Vencimento</TableHead>
                    <TableHead className={cn("text-right", theme.textSecondary)}>Valor</TableHead>
                    <TableHead className={theme.textSecondary}>Status</TableHead>
                    <TableHead className={cn("text-center", theme.textSecondary)}>Fisc.</TableHead>
                    <TableHead className={cn("text-center", theme.textSecondary)}>Ações</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filteredTransactions.map(transaction => (
                    <TableRow key={transaction.id} className={cn("border-b", theme.border, theme.tableRowHover)}>
                      <TableCell>
                        {transaction.tipo === 'receita' ? (
                          <ArrowUpCircle className={cn("h-5 w-5", isDark ? "text-green-400" : "text-green-500")} />
                        ) : (
                          <ArrowDownCircle className={cn("h-5 w-5", isDark ? "text-red-400" : "text-red-500")} />
                        )}
                      </TableCell>
                      <TableCell className={cn("font-medium max-w-[200px] truncate", theme.textPrimary)}>
                        {transaction.descricao}
                      </TableCell>
                      <TableCell>
                        <div className={cn("flex items-center gap-1", theme.textSecondary)}>
                          {getOrigemIcon(transaction.origem)}
                          <span className="text-sm">{getOrigemLabel(transaction.origem)}</span>
                        </div>
                      </TableCell>
                      <TableCell className={cn("text-sm", theme.textSecondary)}>
                        {getCategoryName(transaction.categoria_id)}
                      </TableCell>
                      <TableCell className={cn("whitespace-nowrap", theme.textSecondary)}>
                        {format(new Date(transaction.data_vencimento + 'T12:00:00'), "dd/MM/yyyy")}
                      </TableCell>
                      <TableCell className={cn("text-right font-medium", 
                        transaction.tipo === 'receita' 
                          ? (isDark ? "text-green-400" : "text-green-600") 
                          : (isDark ? "text-red-400" : "text-red-600")
                      )}>
                        {formatCurrency(Number(transaction.valor))}
                      </TableCell>
                      <TableCell>
                        {getStatusBadge(transaction.status)}
                      </TableCell>
                      <TableCell className="text-center">
                        {transaction.sem_documento_fiscal && (
                          <div title="Sem documento fiscal">
                            <AlertCircle className="h-4 w-4 text-amber-500 mx-auto" />
                          </div>
                        )}
                      </TableCell>
                      <TableCell className="text-center">
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-8 w-8"
                          onClick={() => setEditingTransaction(transaction)}
                        >
                          <Pencil className="h-4 w-4" />
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>
      <TransactionEditDialog
        open={!!editingTransaction}
        onOpenChange={(open) => !open && setEditingTransaction(null)}
        transaction={editingTransaction}
      />
      <TransactionCreateDialog
        open={createDialogOpen}
        onOpenChange={setCreateDialogOpen}
        companyId={companyId}
      />
    </div>
  );
}

export default ClientFinancialTransactionsView;
