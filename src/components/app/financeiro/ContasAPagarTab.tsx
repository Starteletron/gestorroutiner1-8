import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { format, parseISO, isBefore, startOfDay } from "date-fns";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import { toast } from "sonner";
import { useState } from "react";
import { 
  CheckCircle2, 
  Clock, 
  AlertTriangle, 
  Receipt,
  CreditCard,
  Calendar,
  Building,
  FileWarning,
  Landmark,
  ExternalLink,
  Pencil,
  Trash2,
  MessageCircle
} from "lucide-react";
import TransactionEditDialog from "@/components/cliente/TransactionEditDialog";
import PendencyEditDialog from "@/components/app/financeiro/PendencyEditDialog";
import { useMediaViewer } from "@/components/ui/MediaViewer";

interface ContasAPagarTabProps {
  companyId: string;
  competencia: string;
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
  reference_id: string | null;
  reference_type: string | null;
}

interface Installment {
  id: string;
  descricao: string;
  valor_parcela: number;
  dia_vencimento: number;
  status: string;
  parcelas_pagas: number | null;
  total_parcelas: number;
  tipo: string;
  orgao: string;
}

interface InstallmentPayment {
  id: string;
  installment_id: string;
  numero_parcela: number;
  valor: number;
  data_vencimento: string;
  status: string;
}

interface FiscalPendency {
  id: string;
  company_id: string;
  tipo_pendencia: string | null;
  orgao: string | null;
  tributo: string | null;
  valor: number;
  competencia: string | null;
  situacao: string;
  observacoes: string | null;
  arquivo_url: string | null;
  numero_nota: string | null;
  valor_nota: number | null;
  pode_parcelar: boolean | null;
}

interface FixedExpenseItem {
  id: string;
  descricao: string;
  valor: number;
  dia_vencimento: number;
  categoria_id: string | null;
  data_vencimento_str: string;
}

const formatCurrency = (value: number | null | undefined) => {
  const n = Number(value);
  return new Intl.NumberFormat('pt-BR', {
    style: 'currency',
    currency: 'BRL'
  }).format(Number.isFinite(n) ? n : 0);
};

/** Converte "yyyy-MM-dd" em Date local válido; retorna null se inválido. */
const safeDate = (value?: string | null): Date | null => {
  if (!value) return null;
  const d = parseISO(value.length > 10 ? value.slice(0, 10) : value);
  return isNaN(d.getTime()) ? null : d;
};

const safeFormatDate = (value?: string | null) => {
  const d = safeDate(value);
  return d ? format(d, "dd/MM/yyyy") : "-";
};

/** Último dia da competência "yyyy-MM" (evita datas inválidas como 02-31). */
const lastDayOfCompetencia = (competencia: string): Date => {
  const [y, m] = (competencia || "").split("-").map(Number);
  if (!y || !m) return new Date(8640000000000000 / 2);
  return new Date(y, m, 0, 23, 59, 59);
};


const getOrigemIcon = (origem: string) => {
  switch (origem) {
    case 'imposto': return <Receipt className="h-4 w-4" />;
    case 'parcelamento': return <CreditCard className="h-4 w-4" />;
    case 'despesa_fixa': return <Building className="h-4 w-4" />;
    case 'pendencia_fiscal': return <Landmark className="h-4 w-4" />;
    case 'pendencia_financeira': return <FileWarning className="h-4 w-4" />;
    default: return <Calendar className="h-4 w-4" />;
  }
};

const getOrgaoLabel = (orgao: string | null) => {
  if (!orgao) return 'N/A';
  const labels: Record<string, string> = {
    'pgfn': 'PGFN',
    'cadin': 'CADIN',
    'fgts': 'FGTS',
    'receita_federal': 'Receita Federal',
    'receita_estadual': 'Receita Estadual',
    'receita_municipal': 'Receita Municipal',
    'inss': 'INSS',
    'outros': 'Outros'
  };
  return labels[orgao] || orgao;
};

export default function ContasAPagarTab({ companyId, competencia }: ContasAPagarTabProps) {
  const { openMedia } = useMediaViewer();
  const queryClient = useQueryClient();
  const today = startOfDay(new Date());
  const [editingTransaction, setEditingTransaction] = useState<Transaction | null>(null);
  const [editingPendency, setEditingPendency] = useState<FiscalPendency | null>(null);
  const [payingFixed, setPayingFixed] = useState<FixedExpenseItem | null>(null);
  const [payFixedDate, setPayFixedDate] = useState(format(new Date(), "yyyy-MM-dd"));
  const [payFixedReceipt, setPayFixedReceipt] = useState("");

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

  // Mutation para pagar despesa fixa (cria transação como paga)
  const payFixedMutation = useMutation({
    mutationFn: async ({ fe, dataPagamento, comprovante }: { fe: FixedExpenseItem; dataPagamento: string; comprovante: string }) => {
      const { error } = await supabase
        .from("company_financial_transactions")
        .insert({
          company_id: companyId,
          tipo: "despesa",
          origem: "despesa_fixa",
          descricao: fe.descricao,
          valor: fe.valor,
          data_vencimento: fe.data_vencimento_str,
          data_pagamento: dataPagamento,
          competencia,
          status: "pago",
          categoria_id: fe.categoria_id,
          observacao: comprovante ? `Comprovante: ${comprovante}` : null,
        });
      if (error) throw error;
    },
    onSuccess: () => {
      // Refresh all related data
      queryClient.invalidateQueries({ queryKey: ["all-transactions-cp"] });
      queryClient.invalidateQueries({ queryKey: ["financial-transactions"] });
      queryClient.invalidateQueries({ queryKey: ["fixed-expenses-contas-pagar"] });
      
      // Explicitly refetch the main lists
      queryClient.refetchQueries({ queryKey: ["pending-transactions"] });
      queryClient.refetchQueries({ queryKey: ["financial-transactions"] });
      
      toast.success("Pagamento registrado!");
      setPayingFixed(null);
      setPayFixedReceipt("");
    },
    onError: (error: any) => {
      console.error("Error paying fixed expense:", error);
      toast.error(`Erro ao registrar pagamento: ${error.message || "Erro desconhecido"}`);
    }
  });

  // Buscar transações para identificar despesas fixas pagas
  const { data: allTransactions = [], isLoading: loadingTransactions } = useQuery({
    queryKey: ["all-transactions-cp", companyId, competencia],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("company_financial_transactions")
        .select("*")
        .eq("company_id", companyId)
        .eq("competencia", competencia)
        .eq("tipo", "despesa")
        .neq("origem", "extrato");

      if (error) throw error;
      return data as Transaction[];
    }
  });

  const transactions = allTransactions.filter(
    t => ["pendente", "atrasado"].includes(t.status) && !!safeDate(t.data_vencimento)
  );

  // Buscar parcelamentos ativos
  const { data: installments = [], isLoading: loadingInstallments } = useQuery({
    queryKey: ["company-installments-pending", companyId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("company_installments")
        .select("*")
        .eq("company_id", companyId)
        .eq("status", "ativo");

      if (error) throw error;
      return data as Installment[];
    }
  });

  // Buscar parcelas pendentes dos parcelamentos
  const { data: installmentPayments = [] } = useQuery({
    queryKey: ["installment-payments-pending", installments.map(i => i.id)],
    queryFn: async () => {
      if (installments.length === 0) return [];
      
      const { data, error } = await supabase
        .from("installment_payments")
        .select("*")
        .in("installment_id", installments.map(i => i.id))
        .eq("status", "pendente")
        .order("data_vencimento")
        .limit(20);

      if (error) throw error;
      return data as InstallmentPayment[];
    },
    enabled: installments.length > 0
  });

  // Buscar pendências fiscais/financeiras em aberto ou vencidas
  const { data: overduePendencies = [], isLoading: loadingPendencies } = useQuery({
    queryKey: ["overdue-pendencies", companyId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("fiscal_pendencies")
        .select("*")
        .eq("company_id", companyId)
        .in("situacao", ["vencido", "em_aberto"])
        .order("competencia");

      if (error) throw error;
      return data as FiscalPendency[];
    }
  });

  // Buscar despesas fixas ativas
  const { data: fixedExpenses = [], isLoading: loadingFixed } = useQuery({
    queryKey: ["fixed-expenses-contas-pagar", companyId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("company_fixed_expenses")
        .select("id, descricao, valor, dia_vencimento, categoria_id, ativo")
        .eq("company_id", companyId)
        .eq("ativo", true);

      if (error) throw error;
      return data || [];
    }
  });

  // Gerar itens de despesa fixa com data de vencimento baseada na competência
  const fixedExpenseItems: FixedExpenseItem[] = (competencia || "").includes("-")
    ? fixedExpenses.map(fe => {
        const [year, month] = competencia.split("-").map(Number);
        const ultimoDia = new Date(year, month, 0).getDate();
        const dia = Math.min(Math.max(Number(fe.dia_vencimento) || 1, 1), ultimoDia);
        const dataVenc = `${competencia}-${String(dia).padStart(2, '0')}`;
        return {
          id: fe.id,
          descricao: fe.descricao,
          valor: Number(fe.valor) || 0,
          dia_vencimento: fe.dia_vencimento,
          categoria_id: fe.categoria_id,
          data_vencimento_str: dataVenc,
        };
      })
    : [];

  // Não repetir despesas fixas já lançadas como transação nesta competência
  // (qualquer status: paga, pendente ou atrasada — senão a conta aparece duplicada)
  const fixedExpenseDescriptions = new Set(
    (allTransactions || [])
      .filter(t => t.origem === 'despesa_fixa')
      .map(t => (t.descricao || "").trim().toLowerCase())
  );
  const fixedNotLaunched = fixedExpenseItems.filter(
    fe => !fixedExpenseDescriptions.has((fe.descricao || "").trim().toLowerCase())
  );

  const fixedAtrasadas = fixedNotLaunched.filter(fe => {
    const d = safeDate(fe.data_vencimento_str);
    return !!d && isBefore(d, today);
  });
  const fixedAVencer = fixedNotLaunched.filter(fe => {
    const d = safeDate(fe.data_vencimento_str);
    return !!d && !isBefore(d, today);
  });

  // Marcar transação como paga
  const payTransactionMutation = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase
        .from("company_financial_transactions")
        .update({ 
          status: "pago",
          data_pagamento: format(new Date(), "yyyy-MM-dd")
        })
        .eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      // Invalidate all related queries to force refresh
      queryClient.invalidateQueries({ queryKey: ["all-transactions-cp"] });
      queryClient.invalidateQueries({ queryKey: ["financial-transactions"] });
      queryClient.invalidateQueries({ queryKey: ["companies-financeiro-list"] });
      queryClient.invalidateQueries({ queryKey: ["fixed-expenses-contas-pagar"] });
      toast.success("Pagamento confirmado!");
    },
    onError: (error: any) => {
      console.error("Erro ao confirmar pagamento:", error);
      toast.error(`Erro ao confirmar pagamento: ${error?.message || "tente novamente"}`);
    }
  });

  // Excluir transação
  const deleteTransactionMutation = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase
        .from("company_financial_transactions")
        .delete()
        .eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["all-transactions-cp"] });
      queryClient.invalidateQueries({ queryKey: ["financial-transactions"] });
      queryClient.invalidateQueries({ queryKey: ["fixed-expenses-contas-pagar"] });
      toast.success("Conta excluída!");
    },
    onError: (error: any) => {
      console.error("Erro ao excluir conta:", error);
      toast.error(`Erro ao excluir conta: ${error?.message || "tente novamente"}`);
    }
  });

  // Excluir pendência
  const deletePendencyMutation = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase
        .from("fiscal_pendencies")
        .delete()
        .eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["overdue-pendencies"] });
      toast.success("Pendência excluída!");
    },
    onError: (error: any) => {
      console.error("Erro ao excluir pendência:", error);
      toast.error(`Erro ao excluir pendência: ${error?.message || "tente novamente"}`);
    }
  });

  // Separar por status
  const atrasadas = transactions.filter(t => {
    const d = safeDate(t.data_vencimento);
    return !!d && isBefore(d, today);
  });
  const aVencer = transactions.filter(t => {
    const d = safeDate(t.data_vencimento);
    return !!d && !isBefore(d, today);
  });

  // Pendências vencidas (fiscais e financeiras)
  const pendenciasFiscaisVencidas = overduePendencies.filter(p => p.tipo_pendencia === 'fiscal' || !p.tipo_pendencia);
  const pendenciasFinanceirasVencidas = overduePendencies.filter(p => p.tipo_pendencia === 'financeira');
  const totalPendenciasVencidas = overduePendencies.reduce((sum, p) => sum + Number(p.valor || 0), 0);

  // Totais despesas fixas
  const totalFixedAtrasadas = fixedAtrasadas.reduce((sum, fe) => sum + Number(fe.valor || 0), 0);
  const totalFixedAVencer = fixedAVencer.reduce((sum, fe) => sum + Number(fe.valor || 0), 0);

  // Calcular totais
  const totalAtrasadoTransacoes = atrasadas.reduce((sum, t) => sum + Number(t.valor || 0), 0);
  const totalAtrasado = totalAtrasadoTransacoes + totalPendenciasVencidas + totalFixedAtrasadas;
  const totalAVencer = aVencer.reduce((sum, t) => sum + Number(t.valor || 0), 0) + totalFixedAVencer;
  const limiteCompetencia = lastDayOfCompetencia(competencia);
  const parcelasDaCompetencia = installmentPayments.filter(p => {
    const d = safeDate(p.data_vencimento);
    return !!d && !isBefore(limiteCompetencia, d);
  });
  const totalParcelamentos = parcelasDaCompetencia.reduce((sum, p) => sum + Number(p.valor || 0), 0);

  const isLoading = loadingTransactions || loadingInstallments || loadingPendencies || loadingFixed;

  if (isLoading) {
    return <p className="text-center text-muted-foreground py-8">Carregando...</p>;
  }


  return (
    <div className="space-y-6">
      {/* Cards de resumo */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <Card className="border-none shadow-none bg-red-50/50 dark:bg-red-950/20">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium flex items-center gap-2">
              <AlertTriangle className="h-4 w-4 text-red-500" />
              Atrasados
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-red-600">
              {formatCurrency(totalAtrasado)}
            </div>
            <p className="text-xs text-muted-foreground">
              {atrasadas.length + overduePendencies.length + fixedAtrasadas.length} itens
            </p>
          </CardContent>
        </Card>

        <Card className="border-none shadow-none bg-yellow-50/50 dark:bg-yellow-950/20">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium flex items-center gap-2">
              <Clock className="h-4 w-4 text-yellow-500" />
              A Vencer (Data)
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-yellow-600">
              {formatCurrency(totalAVencer)}
            </div>
            <p className="text-xs text-muted-foreground">
              {aVencer.length + fixedAVencer.length} contas
            </p>
          </CardContent>
        </Card>

        <Card className="border-none shadow-none bg-orange-50/50 dark:bg-orange-950/20">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium flex items-center gap-2">
              <CreditCard className="h-4 w-4 text-orange-500" />
              Parcelamentos
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-orange-600">
              {formatCurrency(totalParcelamentos)}
            </div>
            <p className="text-xs text-muted-foreground">
              {parcelasDaCompetencia.length} parcelas pendentes até a competência
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Contas atrasadas e pendências vencidas */}
      {(atrasadas.length > 0 || overduePendencies.length > 0 || fixedAtrasadas.length > 0) && (
        <Card className="border-none shadow-none">
          <CardHeader className="bg-red-50/50 dark:bg-red-950/20 rounded-none-xl">
            <CardTitle className="text-lg text-red-700 dark:text-red-400 flex items-center gap-2">
              <AlertTriangle className="h-5 w-5" />
              Contas e Pendências Atrasadas
            </CardTitle>
            <CardDescription className="text-red-600 dark:text-red-400/80">
              Atenção: estes itens já venceram e precisam de ação imediata
            </CardDescription>
          </CardHeader>
          <CardContent className="p-0">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Tipo</TableHead>
                  <TableHead>Descrição</TableHead>
                  <TableHead>Órgão/Credor</TableHead>
                  <TableHead>Data</TableHead>
                  <TableHead className="text-right">Valor</TableHead>
                  <TableHead className="text-right">Ação</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {/* Transações atrasadas */}
                {atrasadas.map(t => (
                  <TableRow key={`trans-${t.id}`} className="bg-red-50/50 dark:bg-red-950/20">
                    <TableCell>
                      <div className="flex items-center gap-2">
                        {getOrigemIcon(t.origem)}
                        <span className="text-xs text-muted-foreground capitalize">
                          {t.origem.replace('_', ' ')}
                        </span>
                      </div>
                    </TableCell>
                    <TableCell className="font-medium">{t.descricao}</TableCell>
                    <TableCell className="text-muted-foreground">-</TableCell>
                    <TableCell className="text-red-600 dark:text-red-400">
                      {safeFormatDate(t.data_vencimento)}
                    </TableCell>
                    <TableCell className="text-right font-semibold text-red-600 dark:text-red-400">
                      {formatCurrency(t.valor)}
                    </TableCell>
                    <TableCell className="text-right">
                      <div className="flex items-center justify-end gap-1">
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() => setEditingTransaction(t)}
                        >
                          <Pencil className="h-4 w-4" />
                        </Button>
                        <Button
                          size="sm"
                          variant="ghost"
                          className="text-destructive hover:text-destructive"
                          onClick={() => {
                            if (confirm("Tem certeza que deseja excluir esta conta?")) {
                              deleteTransactionMutation.mutate(t.id);
                            }
                          }}
                          disabled={deleteTransactionMutation.isPending}
                        >
                          <Trash2 className="h-4 w-4" />
                        </Button>
                        <Button
                          size="sm"
                          onClick={() => payTransactionMutation.mutate(t.id)}
                          disabled={payTransactionMutation.isPending}
                        >
                          <CheckCircle2 className="h-4 w-4 mr-1" />
                          Pagar
                        </Button>
                        {companyData?.telefone && (
                          <Button
                            size="sm"
                            variant="outline"
                            className="text-green-600 border-green-200 hover:bg-green-50"
                            onClick={() => {
                              const phone = companyData.telefone.replace(/\D/g, "");
                              const name = companyData.nome_fantasia || companyData.razao_social || "Cliente";
                              const message = encodeURIComponent(`Olá ${name}, você ainda não pagou essa dívida: ${t.descricao} no valor de ${formatCurrency(t.valor)}.`);
                              window.open(`https://wa.me/55${phone}?text=${message}`, "_blank");
                            }}
                          >
                            <MessageCircle className="h-4 w-4" />
                          </Button>
                        )}
                      </div>
                    </TableCell>
                  </TableRow>
                ))}

                {/* Despesas Fixas Atrasadas */}
                {fixedAtrasadas.map(fe => (
                  <TableRow key={`fixed-${fe.id}`} className="bg-amber-50/50 dark:bg-amber-950/20">
                    <TableCell>
                      <div className="flex items-center gap-2">
                        <Building className="h-4 w-4 text-amber-600" />
                        <Badge variant="outline" className="text-xs border-amber-300 text-amber-700 dark:text-amber-400">
                          Despesa Fixa
                        </Badge>
                      </div>
                    </TableCell>
                    <TableCell className="font-medium">{fe.descricao}</TableCell>
                    <TableCell className="text-muted-foreground">-</TableCell>
                    <TableCell className="text-red-600 dark:text-red-400">
                      {safeFormatDate(fe.data_vencimento_str)}
                    </TableCell>
                    <TableCell className="text-right font-semibold text-red-600 dark:text-red-400">
                      {formatCurrency(fe.valor)}
                    </TableCell>
                    <TableCell className="text-right">
                      <div className="flex items-center justify-end gap-1">
                        <Badge variant="outline" className="text-xs">Recorrente</Badge>
                        <Button
                          size="sm"
                          onClick={() => { setPayingFixed(fe); setPayFixedDate(format(new Date(), "yyyy-MM-dd")); setPayFixedReceipt(""); }}
                        >
                          <CheckCircle2 className="h-4 w-4 mr-1" />
                          Pagar
                        </Button>
                        {companyData?.telefone && (
                          <Button
                            size="sm"
                            variant="outline"
                            className="text-green-600 border-green-200 hover:bg-green-50"
                            onClick={() => {
                              const phone = companyData.telefone.replace(/\D/g, "");
                              const name = companyData.nome_fantasia || companyData.razao_social || "Cliente";
                              const message = encodeURIComponent(`Olá ${name}, você ainda não pagou essa dívida: ${fe.descricao} no valor de ${formatCurrency(fe.valor)}.`);
                              window.open(`https://wa.me/55${phone}?text=${message}`, "_blank");
                            }}
                          >
                            <MessageCircle className="h-4 w-4" />
                          </Button>
                        )}
                      </div>
                    </TableCell>
                  </TableRow>
                ))}

                {/* Pendências Fiscais Vencidas */}
                {pendenciasFiscaisVencidas.map(p => (
                  <TableRow key={`fiscal-${p.id}`} className="bg-orange-50/50 dark:bg-orange-950/20">
                    <TableCell>
                      <div className="flex items-center gap-2">
                        <Landmark className="h-4 w-4 text-orange-600" />
                        <Badge variant="outline" className="text-xs border-orange-300 text-orange-700 dark:text-orange-400">
                          Fiscal
                        </Badge>
                      </div>
                    </TableCell>
                    <TableCell className="font-medium">
                      {p.tributo || p.observacoes || 'Pendência Fiscal'}
                    </TableCell>
                    <TableCell>
                      <span className="text-sm">{getOrgaoLabel(p.orgao)}</span>
                    </TableCell>
                    <TableCell className="text-muted-foreground text-sm">
                      {p.observacoes || p.competencia || "-"}
                    </TableCell>
                    <TableCell className="text-right font-semibold text-destructive">
                      {formatCurrency(p.valor || 0)}
                    </TableCell>
                    <TableCell className="text-right">
                      <div className="flex items-center justify-end gap-1">
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() => setEditingPendency(p)}
                        >
                          <Pencil className="h-4 w-4" />
                        </Button>
                        <Button
                          size="sm"
                          variant="ghost"
                          className="text-destructive hover:text-destructive"
                          onClick={() => {
                            if (confirm("Tem certeza que deseja excluir esta pendência?")) {
                              deletePendencyMutation.mutate(p.id);
                            }
                          }}
                          disabled={deletePendencyMutation.isPending}
                        >
                          <Trash2 className="h-4 w-4" />
                        </Button>
                        {p.arquivo_url && (
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => openMedia(p.arquivo_url!)}
                          >
                            <ExternalLink className="h-4 w-4 mr-1" />
                            Ver
                          </Button>
                        )}
                      </div>
                    </TableCell>
                  </TableRow>
                ))}

                {/* Pendências Financeiras Vencidas */}
                {pendenciasFinanceirasVencidas.map(p => (
                  <TableRow key={`fin-${p.id}`} className="bg-purple-50/50 dark:bg-purple-950/20">
                    <TableCell>
                      <div className="flex items-center gap-2">
                        <FileWarning className="h-4 w-4 text-purple-600" />
                        <Badge variant="outline" className="text-xs border-purple-300 text-purple-700 dark:text-purple-400">
                          Financeiro
                        </Badge>
                      </div>
                    </TableCell>
                    <TableCell className="font-medium">
                      {p.tributo || p.observacoes || 'Pendência Financeira'}
                    </TableCell>
                    <TableCell>
                      <span className="text-sm">{getOrgaoLabel(p.orgao)}</span>
                    </TableCell>
                    <TableCell className="text-muted-foreground text-sm">
                      {p.observacoes || p.competencia || "-"}
                    </TableCell>
                    <TableCell className="text-right font-semibold text-destructive">
                      {formatCurrency(p.valor || 0)}
                    </TableCell>
                    <TableCell className="text-right">
                      <div className="flex items-center justify-end gap-1">
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() => setEditingPendency(p)}
                        >
                          <Pencil className="h-4 w-4" />
                        </Button>
                        <Button
                          size="sm"
                          variant="ghost"
                          className="text-destructive hover:text-destructive"
                          onClick={() => {
                            if (confirm("Tem certeza que deseja excluir esta pendência?")) {
                              deletePendencyMutation.mutate(p.id);
                            }
                          }}
                          disabled={deletePendencyMutation.isPending}
                        >
                          <Trash2 className="h-4 w-4" />
                        </Button>
                        {p.arquivo_url && (
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => openMedia(p.arquivo_url!)}
                          >
                            <ExternalLink className="h-4 w-4 mr-1" />
                            Ver
                          </Button>
                        )}
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      )}

      {/* Contas a vencer */}
      <Card className="border-none shadow-none bg-muted/20">
        <CardHeader>
          <CardTitle className="text-lg flex items-center gap-2">
            <Clock className="h-5 w-5 text-yellow-500" />
            Contas a Vencer
          </CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          {aVencer.length === 0 && fixedAVencer.length === 0 ? (
            <p className="text-center text-muted-foreground py-8">
              Nenhuma conta pendente para este período
            </p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Origem</TableHead>
                  <TableHead>Descrição</TableHead>
                  <TableHead>Data</TableHead>
                  <TableHead className="text-right">Valor</TableHead>
                  <TableHead className="text-right">Ação</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {/* Despesas Fixas a Vencer */}
                {fixedAVencer.map(fe => (
                  <TableRow key={`fixed-${fe.id}`}>
                    <TableCell>
                      <div className="flex items-center gap-2">
                        <Building className="h-4 w-4 text-amber-600" />
                        <Badge variant="outline" className="text-xs border-amber-300 text-amber-700 dark:text-amber-400">
                          Despesa Fixa
                        </Badge>
                      </div>
                    </TableCell>
                    <TableCell className="font-medium">{fe.descricao}</TableCell>
                    <TableCell>
                      {safeFormatDate(fe.data_vencimento_str)}
                    </TableCell>
                    <TableCell className="text-right font-semibold">
                      {formatCurrency(fe.valor)}
                    </TableCell>
                    <TableCell className="text-right">
                      <div className="flex items-center justify-end gap-1">
                        <Badge variant="outline" className="text-xs">Recorrente</Badge>
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => { setPayingFixed(fe); setPayFixedDate(format(new Date(), "yyyy-MM-dd")); setPayFixedReceipt(""); }}
                        >
                          <CheckCircle2 className="h-4 w-4 mr-1" />
                          Pagar
                        </Button>
                        {companyData?.telefone && (
                          <Button
                            size="sm"
                            variant="outline"
                            className="text-green-600 border-green-200 hover:bg-green-50"
                            onClick={() => {
                              const phone = companyData.telefone.replace(/\D/g, "");
                              const name = companyData.nome_fantasia || companyData.razao_social || "Cliente";
                              const message = encodeURIComponent(`Olá ${name}, você ainda não pagou essa dívida: ${fe.descricao} no valor de ${formatCurrency(fe.valor)}.`);
                              window.open(`https://wa.me/55${phone}?text=${message}`, "_blank");
                            }}
                          >
                            <MessageCircle className="h-4 w-4" />
                          </Button>
                        )}
                      </div>
                    </TableCell>
                  </TableRow>
                ))}

                {/* Transações a vencer */}
                {aVencer.map(t => (
                  <TableRow key={t.id}>
                    <TableCell>
                      <div className="flex items-center gap-2">
                        {getOrigemIcon(t.origem)}
                        <span className="text-xs text-muted-foreground capitalize">
                          {t.origem.replace('_', ' ')}
                        </span>
                      </div>
                    </TableCell>
                    <TableCell className="font-medium">{t.descricao}</TableCell>
                    <TableCell>
                      {safeFormatDate(t.data_vencimento)}
                    </TableCell>
                    <TableCell className="text-right font-semibold">
                      {formatCurrency(t.valor)}
                    </TableCell>
                    <TableCell className="text-right">
                      <div className="flex items-center justify-end gap-1">
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() => setEditingTransaction(t)}
                        >
                          <Pencil className="h-4 w-4" />
                        </Button>
                        <Button
                          size="sm"
                          variant="ghost"
                          className="text-destructive hover:text-destructive"
                          onClick={() => {
                            if (confirm("Tem certeza que deseja excluir esta conta?")) {
                              deleteTransactionMutation.mutate(t.id);
                            }
                          }}
                          disabled={deleteTransactionMutation.isPending}
                        >
                          <Trash2 className="h-4 w-4" />
                        </Button>
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => payTransactionMutation.mutate(t.id)}
                          disabled={payTransactionMutation.isPending}
                        >
                          <CheckCircle2 className="h-4 w-4 mr-1" />
                          Pagar
                        </Button>
                        {companyData?.telefone && (
                          <Button
                            size="sm"
                            variant="outline"
                            className="text-green-600 border-green-200 hover:bg-green-50"
                            onClick={() => {
                              const phone = companyData.telefone.replace(/\D/g, "");
                              const name = companyData.nome_fantasia || companyData.razao_social || "Cliente";
                              const message = encodeURIComponent(`Olá ${name}, você ainda não pagou essa dívida: ${t.descricao} no valor de ${formatCurrency(t.valor)}.`);
                              window.open(`https://wa.me/55${phone}?text=${message}`, "_blank");
                            }}
                          >
                            <MessageCircle className="h-4 w-4" />
                          </Button>
                        )}
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      {/* Parcelamentos */}
      {installments.length > 0 && (
        <Card className="border-none shadow-none">
          <CardHeader>
            <CardTitle className="text-lg flex items-center gap-2">
              <CreditCard className="h-5 w-5 text-orange-500" />
              Parcelamentos Ativos
            </CardTitle>
          </CardHeader>
          <CardContent>
            <Accordion type="single" collapsible className="w-full">
              {installments.map(installment => {
                const payments = installmentPayments.filter(p => p.installment_id === installment.id);
                const progress = ((installment.parcelas_pagas || 0) / installment.total_parcelas) * 100;
                
                return (
                  <AccordionItem key={installment.id} value={installment.id}>
                    <AccordionTrigger className="hover:no-underline">
                      <div className="flex items-center justify-between w-full pr-4">
                        <div className="flex items-center gap-3">
                          <CreditCard className="h-4 w-4 text-orange-500" />
                          <div className="text-left">
                            <p className="font-medium">{installment.descricao}</p>
                            <p className="text-xs text-muted-foreground">
                              {installment.parcelas_pagas || 0}/{installment.total_parcelas} parcelas • {installment.orgao}
                            </p>
                          </div>
                        </div>
                        <div className="text-right">
                          <p className="font-semibold text-orange-600">
                            {formatCurrency(installment.valor_parcela)}/mês
                          </p>
                          <div className="w-24 h-2 bg-gray-200 rounded-none mt-1">
                            <div 
                              className="h-full bg-orange-500 rounded-none" 
                              style={{ width: `${progress}%` }}
                            />
                          </div>
                        </div>
                      </div>
                    </AccordionTrigger>
                    <AccordionContent>
                      {payments.length === 0 ? (
                        <p className="text-sm text-muted-foreground py-2">
                          Nenhuma parcela pendente
                        </p>
                      ) : (
                        <div className="space-y-2 pt-2">
                          {payments.slice(0, 3).map(payment => (
                            <div 
                              key={payment.id}
                              className="flex items-center justify-between p-2 bg-muted/50 rounded"
                            >
                              <div>
                                <p className="text-sm font-medium">
                                  Parcela {payment.numero_parcela}
                                </p>
                                <p className="text-xs text-muted-foreground">
                                  Vence em {safeFormatDate(payment.data_vencimento)}
                                </p>
                              </div>
                              <span className="font-semibold">
                                {formatCurrency(payment.valor)}
                              </span>
                            </div>
                          ))}
                          {payments.length > 3 && (
                            <p className="text-xs text-muted-foreground text-center">
                              + {payments.length - 3} parcelas...
                            </p>
                          )}
                        </div>
                      )}
                    </AccordionContent>
                  </AccordionItem>
                );
              })}
            </Accordion>
          </CardContent>
        </Card>
      )}

      <TransactionEditDialog
        open={!!editingTransaction}
        onOpenChange={(open) => {
          if (!open) {
            setEditingTransaction(null);
            queryClient.invalidateQueries({ queryKey: ["all-transactions-cp"] });
          }
        }}
        transaction={editingTransaction}
      />

      <PendencyEditDialog
        open={!!editingPendency}
        onOpenChange={(open) => {
          if (!open) {
            setEditingPendency(null);
            queryClient.invalidateQueries({ queryKey: ["overdue-pendencies"] });
          }
        }}
        pendency={editingPendency}
      />

      {/* Dialog para pagar despesa fixa */}
      <Dialog open={!!payingFixed} onOpenChange={(open) => { if (!open) setPayingFixed(null); }}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <CheckCircle2 className="h-5 w-5 text-green-600" />
              Registrar Pagamento
            </DialogTitle>
          </DialogHeader>
          {payingFixed && (
            <div className="space-y-4">
              <div className="p-3 bg-muted/50 rounded-none">
                <p className="font-medium">{payingFixed.descricao}</p>
                <p className="text-lg font-bold text-primary mt-1">{formatCurrency(payingFixed.valor)}</p>
                <p className="text-xs text-muted-foreground">
                  Vencimento: {safeFormatDate(payingFixed.data_vencimento_str)}
                </p>
              </div>

              <div className="space-y-2">
                <Label htmlFor="pay-date">Data do Pagamento</Label>
                <Input
                  id="pay-date"
                  type="date"
                  value={payFixedDate}
                  onChange={(e) => setPayFixedDate(e.target.value)}
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="pay-receipt">Link do Comprovante (opcional)</Label>
                <Input
                  id="pay-receipt"
                  type="url"
                  placeholder="https://..."
                  value={payFixedReceipt}
                  onChange={(e) => setPayFixedReceipt(e.target.value)}
                />
              </div>
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setPayingFixed(null)}>
              Cancelar
            </Button>
            <Button
              onClick={() => {
                if (payingFixed) {
                  payFixedMutation.mutate({
                    fe: payingFixed,
                    dataPagamento: payFixedDate,
                    comprovante: payFixedReceipt,
                  });
                }
              }}
              disabled={payFixedMutation.isPending}
            >
              <CheckCircle2 className="h-4 w-4 mr-1" />
              Confirmar Pagamento
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
