import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { format, startOfMonth, endOfMonth, parseISO, isAfter, isBefore } from "date-fns";
import { ptBR } from "date-fns/locale";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { 
  TrendingUp, 
  TrendingDown, 
  DollarSign, 
  AlertTriangle,
  ArrowUpCircle,
  ArrowDownCircle,
  Clock,
  CheckCircle2
} from "lucide-react";
import { 
  AreaChart, 
  Area, 
  XAxis, 
  YAxis, 
  CartesianGrid, 
  Tooltip, 
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell
} from "recharts";

interface FinanceiroDashboardProps {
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
  status: string;
  categoria_id: string | null;
}

interface Installment {
  id: string;
  descricao: string;
  valor_parcela: number;
  dia_vencimento: number;
  status: string;
  parcelas_pagas: number | null;
  total_parcelas: number;
}

const COLORS = ['hsl(var(--chart-1))', 'hsl(var(--chart-2))', 'hsl(var(--chart-3))', 'hsl(var(--chart-4))', 'hsl(var(--chart-5))'];

const formatCurrency = (value: number) => {
  return new Intl.NumberFormat('pt-BR', {
    style: 'currency',
    currency: 'BRL'
  }).format(value);
};

export default function FinanceiroDashboard({ companyId, competencia }: FinanceiroDashboardProps) {
  const competenciaDate = parseISO(`${competencia}-01`);
  const startDate = format(startOfMonth(competenciaDate), 'yyyy-MM-dd');
  const endDate = format(endOfMonth(competenciaDate), 'yyyy-MM-dd');

  // Buscar transações do mês
  const { data: transactions = [] } = useQuery({
    queryKey: ["financial-transactions", companyId, competencia],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("company_financial_transactions")
        .select("*")
        .eq("company_id", companyId)
        .eq("competencia", competencia)
        .order("data_vencimento");

      if (error) throw error;
      return data as Transaction[];
    }
  });

  // Buscar parcelamentos ativos
  const { data: installments = [] } = useQuery({
    queryKey: ["company-installments-finance", companyId],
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

  // Buscar categorias
  const { data: categories = [] } = useQuery({
    queryKey: ["financial-categories"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("financial_categories")
        .select("*")
        .eq("ativo", true);

      if (error) throw error;
      return data;
    }
  });

  // Calcular totais
  // Apenas receitas provenientes de nota fiscal
  const NF_ORIGINS = ['fiscal_nfe', 'fiscal_nfce', 'fiscal_extrato', 'fiscal_nfe_imobilizado', 'fiscal_nfe_comercializacao', 'pdv', 'site', 'expedicao_venda'];
  const totalReceitas = transactions
    .filter(t => t.tipo === 'receita' && NF_ORIGINS.includes(t.origem))
    .reduce((sum, t) => sum + Number(t.valor), 0);

  const totalDespesas = transactions
    .filter(t => t.tipo === 'despesa')
    .reduce((sum, t) => sum + Number(t.valor), 0);

  const saldo = totalReceitas - totalDespesas;

  const pendentes = transactions.filter(t => t.status === 'pendente');
  const pagas = transactions.filter(t => t.status === 'pago');
  const atrasadas = transactions.filter(t => 
    t.status === 'pendente' && 
    isBefore(parseISO(t.data_vencimento), new Date())
  );

  const valorPendente = pendentes.reduce((sum, t) => sum + Number(t.valor), 0);
  const valorAtrasado = atrasadas.reduce((sum, t) => sum + Number(t.valor), 0);

  // Valor mensal de parcelamentos
  const valorParcelamentos = installments.reduce((sum, i) => sum + Number(i.valor_parcela), 0);

  // Dados para gráfico de categorias
  const despesasPorCategoria = categories
    .filter(c => c.tipo === 'despesa')
    .map(cat => ({
      name: cat.nome,
      value: transactions
        .filter(t => t.tipo === 'despesa' && t.categoria_id === cat.id)
        .reduce((sum, t) => sum + Number(t.valor), 0)
    }))
    .filter(c => c.value > 0);

  // Próximos lançamentos
  const proximosVencimentos = transactions
    .filter(t => t.status === 'pendente')
    .sort((a, b) => new Date(a.data_vencimento).getTime() - new Date(b.data_vencimento).getTime())
    .slice(0, 5);

  return (
    <div className="space-y-6">
      {/* Cards de resumo */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">
              Receitas
            </CardTitle>
            <ArrowUpCircle className="h-4 w-4 text-green-500" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-green-600">
              {formatCurrency(totalReceitas)}
            </div>
            <p className="text-xs text-muted-foreground mt-1">
              {transactions.filter(t => t.tipo === 'receita').length} lançamentos
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">
              Despesas
            </CardTitle>
            <ArrowDownCircle className="h-4 w-4 text-red-500" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-red-600">
              {formatCurrency(totalDespesas)}
            </div>
            <p className="text-xs text-muted-foreground mt-1">
              {transactions.filter(t => t.tipo === 'despesa').length} lançamentos
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">
              Saldo do Mês
            </CardTitle>
            <DollarSign className={`h-4 w-4 ${saldo >= 0 ? 'text-green-500' : 'text-red-500'}`} />
          </CardHeader>
          <CardContent>
            <div className={`text-2xl font-bold ${saldo >= 0 ? 'text-green-600' : 'text-red-600'}`}>
              {formatCurrency(saldo)}
            </div>
            <div className="flex items-center gap-1 mt-1">
              {saldo >= 0 ? (
                <TrendingUp className="h-3 w-3 text-green-500" />
              ) : (
                <TrendingDown className="h-3 w-3 text-red-500" />
              )}
              <span className="text-xs text-muted-foreground">
                {saldo >= 0 ? 'Positivo' : 'Negativo'}
              </span>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">
              Parcelamentos
            </CardTitle>
            <Clock className="h-4 w-4 text-orange-500" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-orange-600">
              {formatCurrency(valorParcelamentos)}
            </div>
            <p className="text-xs text-muted-foreground mt-1">
              {installments.length} parcelamentos ativos
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Status de pagamentos e próximos vencimentos */}
      <div className="grid grid-cols-1 gap-6">
        <Card>
          <CardHeader>
            <CardTitle className="text-lg">Próximos Lançamentos</CardTitle>
          </CardHeader>
          <CardContent>
            {proximosVencimentos.length === 0 ? (
              <p className="text-sm text-muted-foreground text-center py-4">
                Nenhum vencimento pendente
              </p>
            ) : (
              <div className="space-y-3">
                {proximosVencimentos.map(t => {
                  const vencimento = parseISO(t.data_vencimento);
                  const isAtrasado = isBefore(vencimento, new Date());
                  
                  return (
                    <div 
                      key={t.id} 
                      className={`flex items-center justify-between p-2 rounded-lg ${
                        isAtrasado ? 'bg-red-50' : 'bg-muted/50'
                      }`}
                    >
                      <div>
                        <p className="text-sm font-medium truncate max-w-[200px]">
                          {t.descricao}
                        </p>
                        <p className={`text-xs ${isAtrasado ? 'text-red-600' : 'text-muted-foreground'}`}>
                          {format(vencimento, "dd/MM/yyyy")}
                          {isAtrasado && ' (Atrasado)'}
                        </p>
                      </div>
                      <span className={`text-sm font-semibold ${
                        t.tipo === 'receita' ? 'text-green-600' : 'text-red-600'
                      }`}>
                        {t.tipo === 'receita' ? '+' : '-'}{formatCurrency(Number(t.valor))}
                      </span>
                    </div>
                  );
                })}
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Gráfico de despesas por categoria */}
      {despesasPorCategoria.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle className="text-lg">Despesas por Categoria</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="h-[300px]">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={despesasPorCategoria}
                    cx="50%"
                    cy="50%"
                    innerRadius={60}
                    outerRadius={100}
                    paddingAngle={5}
                    dataKey="value"
                    label={({ name, percent }) => `${name} (${(percent * 100).toFixed(0)}%)`}
                  >
                    {despesasPorCategoria.map((_, index) => (
                      <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip 
                    formatter={(value: number) => formatCurrency(value)}
                  />
                </PieChart>
              </ResponsiveContainer>
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
