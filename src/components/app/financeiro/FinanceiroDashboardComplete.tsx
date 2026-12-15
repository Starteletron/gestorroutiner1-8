import { useState, useEffect } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { format, parseISO, isBefore, startOfMonth, endOfMonth, subMonths, isWithinInterval } from "date-fns";
import { ptBR } from "date-fns/locale";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { Checkbox } from "@/components/ui/checkbox";
import CollapsibleSection from "./CollapsibleSection";
import { ROISimulationData } from "./ROISimulatorSheet";
import { 
  TrendingUp,
  TrendingDown,
  DollarSign, 
  AlertTriangle,
  ArrowDownCircle,
  Clock,
  CheckCircle2,
  Receipt,
  ShoppingCart,
  FileCheck,
  Scale,
  Users,
  Calculator,
  Percent,
  Package,
  Wallet,
  Zap,
  X,
  Calendar,
  Target,
  PiggyBank,
  Maximize2,
  Minimize2,
  Tag
} from "lucide-react";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { useClientThemeClasses } from "@/hooks/useClientThemeClasses";
import { cn } from "@/lib/utils";
import { DatePickerWithRange } from "@/components/ui/date-range-picker";
import { DateRange } from "react-day-picker";

import { 
  XAxis, 
  YAxis, 
  CartesianGrid, 
  Tooltip, 
  ResponsiveContainer,
  BarChart,
  Bar,
  Legend,
  ComposedChart,
  Line,
  Area,
  PieChart,
  Pie,
  Cell,
  Sector,
  Rectangle
} from "recharts";

function FinBarShape({ x = 0, y = 0, width = 0, height = 0, fill, dataKey, index, hoveredBar, setHoveredBar }: any) {
  const isHovered = hoveredBar?.dataKey === dataKey && hoveredBar?.index === index;
  const dx = isHovered ? 2 : 0;
  const dy = isHovered ? 4 : 0;
  return (
    <Rectangle
      x={x - dx / 2}
      y={y - dy}
      width={width + dx}
      height={Math.max(height + dy, 0)}
      fill={fill}
      stroke={isHovered ? fill : "none"}
      strokeWidth={isHovered ? 2 : 0}
      radius={0}
      style={{ filter: isHovered ? `drop-shadow(0 0 6px ${fill}55)` : "none", transition: "all 0.15s ease" }}
      onMouseEnter={() => setHoveredBar({ dataKey, index })}
      onMouseLeave={() => setHoveredBar(null)}
    />
  );
}

const renderExpenseActiveShape = (props: any) => {
  const { cx, cy, innerRadius, outerRadius, startAngle, endAngle, fill, payload, percent, value } = props;
  const fmtValue = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(value);
  return (
    <g>
      <Sector cx={cx} cy={cy} innerRadius={innerRadius - 2} outerRadius={outerRadius + 8} startAngle={startAngle} endAngle={endAngle} fill={fill} />
      <Sector cx={cx} cy={cy} innerRadius={innerRadius - 2} outerRadius={outerRadius + 14} startAngle={startAngle} endAngle={endAngle} fill={fill} opacity={0.25} />
      <text x={cx} y={cy - 10} textAnchor="middle" fill="currentColor" className="fill-foreground" fontSize={13} fontWeight={700}>{payload.name}</text>
      <text x={cx} y={cy + 10} textAnchor="middle" fill="currentColor" className="fill-foreground" fontSize={12}>{fmtValue}</text>
      <text x={cx} y={cy + 28} textAnchor="middle" fill="currentColor" className="fill-foreground dark:fill-white" fontSize={11}>{`${(percent * 100).toFixed(1)}%`}</text>
    </g>
  );
};

function ExpensePieChartWithHover({ pieData, totalG }: { pieData: { name: string; value: number; color: string }[]; totalG: number }) {
  const [activeIndex, setActiveIndex] = useState(-1);
  const [lockedIndex, setLockedIndex] = useState(-1);
  const fmtTotal = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(totalG);
  return (
    <div className="space-y-3">
      <div className="h-[320px]">
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Pie
              data={pieData}
              cx="50%"
              cy="50%"
              innerRadius={75}
              outerRadius={120}
              dataKey="value"
              paddingAngle={2}
              stroke="none"
              activeIndex={lockedIndex >= 0 ? lockedIndex : activeIndex}
              activeShape={renderExpenseActiveShape}
              onMouseEnter={(_, index: number) => { if (lockedIndex < 0) setActiveIndex(index); }}
              onMouseLeave={() => { if (lockedIndex < 0) setActiveIndex(-1); }}
              onClick={(_, index: number) => { setLockedIndex(prev => prev === index ? -1 : index); setActiveIndex(-1); }}
            >
              {pieData.map((entry, i) => (
                <Cell key={i} fill={entry.color} />
              ))}
            </Pie>
            <Tooltip
              formatter={(v: number) => new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(v)}
              contentStyle={{ fontSize: 12, borderRadius: 8, background: 'hsl(var(--card))', border: '1px solid hsl(var(--border))' }}
              cursor={false}
            />
            <Legend
              wrapperStyle={{ paddingTop: '12px' }}
              formatter={(value) => <span style={{ color: 'hsl(var(--foreground))', fontSize: 12 }}>{value}</span>}
            />
          </PieChart>
        </ResponsiveContainer>
      </div>
      <div className="text-center">
        <span className="text-sm text-muted-foreground dark:text-white">Total: </span>
        <span className="text-sm font-bold text-foreground dark:text-white">{fmtTotal}</span>
      </div>
    </div>
  );
}

interface FinanceiroDashboardCompleteProps {
  companyId: string;
  companyName: string;
  competencia: string;
  competencias?: string[];
  roiSimulation?: ROISimulationData | null;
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
  competencia: string;
  member_id: string | null;
  comprovante_url?: string | null;
  sem_documento_fiscal?: boolean | null;
  nota_status?: 'normal' | 'inutilizada' | 'cancelada' | null;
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

interface Sale {
  id: string;
  data_venda: string;
  valor_total: number;
  custo_total: number | null;
}

interface CompanyConfig {
  pdv_habilitado?: boolean;
  financeiro_habilitado?: boolean;
  notas_habilitado?: boolean;
}

interface Employee {
  id: string;
  nome: string;
  razao_social: string | null;
  tipo_colaborador: string;
  prestador_tipo: string | null;
  salario_base: number | null;
  valor_contrato: number | null;
  cargo: string | null;
  status: string;
}

interface InvoiceRequest {
  id: string;
  message: string;
  created_at: string;
}

interface TaxRate {
  id: string;
  nome: string;
  aliquota: number;
  base_calculo: string;
  ativo: boolean;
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
}

const formatCurrency = (value: number) => {
  return new Intl.NumberFormat('pt-BR', {
    style: 'currency',
    currency: 'BRL'
  }).format(value);
};

const formatCurrencyShort = (value: number) => {
  if (value >= 1000000) {
    return `R$ ${(value / 1000000).toFixed(1)}M`;
  }
  if (value >= 1000) {
    return `R$ ${(value / 1000).toFixed(1)}K`;
  }
  return formatCurrency(value);
};

const CustomTooltip = ({ active, payload, label }: any) => {
  if (active && payload && payload.length) {
    return (
      <div className="bg-popover border border-border rounded-none p-3 shadow-lg">
        <p className="font-medium text-foreground dark:text-white mb-2">{label}</p>
        {payload.map((entry: any, index: number) => (
          <div key={index} className="flex items-center gap-2 text-sm">
            <div 
              className="w-3 h-3 rounded-none" 
              style={{ backgroundColor: entry.color }}
            />
            <span className="text-muted-foreground dark:text-white">{entry.name}:</span>
            <span className="font-medium text-foreground dark:text-white">
              {formatCurrency(entry.value)}
            </span>
          </div>
        ))}
      </div>
    );
  }
  return null;
};

// Tooltip customizado para o gráfico de rentabilidade
const RentabilidadeTooltip = ({ active, payload, label }: any) => {
  if (active && payload && payload.length) {
    const financialItems = payload.filter((e: any) => 
      ['faturamento', 'custoTotal', 'lucro'].includes(e.dataKey)
    );
    const percentItems = payload.filter((e: any) => 
      ['margem', 'metaMargem'].includes(e.dataKey)
    );
    
    const lucroItem = payload.find((e: any) => e.dataKey === 'lucro');
    const isProfit = lucroItem && lucroItem.value >= 0;

    return (
      <div className="bg-popover border border-border rounded-none p-4 shadow-lg min-w-[220px]">
        <p className="font-bold text-foreground dark:text-white text-base mb-3 border-b border-border pb-2">{label}</p>
        
        {/* Seção Financeira */}
        <div className="space-y-2 mb-3">
          <p className="text-xs text-muted-foreground dark:text-white font-semibold uppercase tracking-wide">Valores</p>
          {financialItems.map((entry: any, index: number) => (
            <div key={index} className="flex items-center justify-between gap-4">
              <div className="flex items-center gap-2">
                <div 
                  className="w-3 h-3 rounded-none" 
                  style={{ backgroundColor: entry.color }}
                />
                <span className="text-sm text-muted-foreground dark:text-white">{entry.name}</span>
              </div>
              <span className={`font-bold ${
                entry.dataKey === 'lucro' 
                  ? (entry.value >= 0 ? 'text-primary dark:text-blue-400' : 'text-destructive')
                  : 'text-foreground dark:text-white'
              }`}>
                {formatCurrency(entry.value)}
              </span>
            </div>
          ))}
        </div>
        
        {/* Seção Percentual */}
        {percentItems.length > 0 && (
          <div className="space-y-2 pt-2 border-t border-border">
            <p className="text-xs text-muted-foreground dark:text-white font-semibold uppercase tracking-wide">Indicadores</p>
            {percentItems.map((entry: any, index: number) => (
              <div key={index} className="flex items-center justify-between gap-4">
                <div className="flex items-center gap-2">
                  <div 
                    className="w-3 h-3 rounded-none" 
                    style={{ backgroundColor: entry.color }}
                  />
                  <span className="text-sm text-muted-foreground dark:text-white">{entry.name}</span>
                </div>
                <span className={`font-bold ${
                  entry.dataKey === 'margem' 
                    ? (entry.value >= (payload.find((p: any) => p.dataKey === 'metaMargem')?.value || 15) 
                        ? 'text-primary dark:text-blue-400' 
                        : 'text-chart-4')
                    : 'text-foreground dark:text-white'
                }`}>
                  {entry.value.toFixed(1)}%
                </span>
              </div>
            ))}
          </div>
        )}

        {/* Indicador visual de resultado */}
        {lucroItem && (
          <div className={`mt-3 pt-2 border-t border-border text-center text-sm font-medium ${
            isProfit ? 'text-primary dark:text-blue-400' : 'text-destructive'
          }`}>
            {isProfit ? '✅ Lucro no período' : '❌ Prejuízo no período'}
          </div>
        )}
      </div>
    );
  }
  return null;
};

import { useMemo } from "react";

export default function FinanceiroDashboardComplete({ 
  companyId, 
  companyName,
  competencia,
  competencias,
  roiSimulation
}: FinanceiroDashboardCompleteProps) {
  const { isDark } = useClientThemeClasses();
  const competenciaList = useMemo(() => 
    competencias && competencias.length > 0 ? competencias : [competencia],
  [competencia, competencias]);
  
  const competenciaAnchor = competenciaList[competenciaList.length - 1];

  const [showFixedExpensesList, setShowFixedExpensesList] = useState(false);
  const [appliedTaxes, setAppliedTaxes] = useState<string[]>([]);
  const [dateRange, setDateRange] = useState<DateRange | undefined>();
  const queryClient = useQueryClient();

  // Carregar impostos aplicados do localStorage
  useEffect(() => {
    const storageKey = `applied-taxes-${companyId}`;
    const savedTaxes = localStorage.getItem(storageKey);
    if (savedTaxes) {
      try {
        setAppliedTaxes(JSON.parse(savedTaxes));
      } catch {
        setAppliedTaxes([]);
      }
    }
  }, [companyId]);

  // Salvar impostos aplicados no localStorage
  const toggleTaxApplied = (taxName: string) => {
    const storageKey = `applied-taxes-${companyId}`;
    setAppliedTaxes(prev => {
      const newApplied = prev.includes(taxName)
        ? prev.filter(t => t !== taxName)
        : [...prev, taxName];
      localStorage.setItem(storageKey, JSON.stringify(newApplied));
      return newApplied;
    });
  };

  // Estado para gráficos em fullscreen
  const [fullscreenChart, setFullscreenChart] = useState<'faturamento' | 'rentabilidade' | null>(null);
  const [hoveredBar, setHoveredBar] = useState<{ dataKey: string; index: number } | null>(null);
  
  const competenciaDate = parseISO(`${competenciaAnchor}-01`);
  
  const ranges = useMemo(() => {
    return competenciaList.map(c => {
      const date = parseISO(`${c}-01`);
      return { start: startOfMonth(date), end: endOfMonth(date) };
    });
  }, [competenciaList]);

  const minStart = ranges.reduce((min, r) => r.start < min ? r.start : min, ranges[0].start);
  const maxEnd = ranges.reduce((max, r) => r.end > max ? r.end : max, ranges[0].end);

  const startDate = format(minStart, 'yyyy-MM-dd');
  const endDate = format(maxEnd, 'yyyy-MM-dd');

  
  // Mês anterior para cálculo de prejuízo acumulado
  const mesAnterior = format(subMonths(competenciaDate, 1), 'yyyy-MM');

  // Gerar lista de últimos 6 meses para comparação
  const last6Months = Array.from({ length: 6 }, (_, i) => {
    const date = subMonths(competenciaDate, 5 - i);
    return format(date, 'yyyy-MM');
  });

  // Buscar configurações da empresa
  const { data: companyConfig } = useQuery({
    queryKey: ["company-config-dashboard", companyId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("companies")
        .select("configuracoes")
        .eq("id", companyId)
        .single();

      if (error) throw error;
      return (data?.configuracoes as CompanyConfig) || {};
    }
  });

  const hasPDV = companyConfig?.pdv_habilitado ?? false;

  // Buscar transações
  const { data: transactionsRaw = [] } = useQuery({
    queryKey: ["financial-transactions-dashboard", companyId, competenciaList],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("company_financial_transactions")
        .select("*")
        .eq("company_id", companyId)
        .in("competencia", competenciaList)
        .order("data_vencimento");

      if (error) throw error;
      return data as Transaction[];
    }

  });

  const transactions = useMemo(() => {
    if (!dateRange?.from) return transactionsRaw;
    
    return transactionsRaw.filter(t => {
      const date = parseISO(t.data_vencimento);
      return isWithinInterval(date, {
        start: dateRange.from!,
        end: dateRange.to || dateRange.from!
      });
    });
  }, [transactionsRaw, dateRange]);

  // Buscar TODAS as transações de meses anteriores (para cálculo de prejuízo acumulado total)
  const { data: transactionsMesesAnteriores = [] } = useQuery({
    queryKey: ["financial-transactions-meses-anteriores", companyId, competencia],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("company_financial_transactions")
        .select("id, tipo, valor, competencia, nota_status")
        .eq("company_id", companyId)
        .lt("competencia", competencia); // Todos os meses anteriores à competência atual

      if (error) throw error;
      return data as Pick<Transaction, 'id' | 'tipo' | 'valor' | 'competencia' | 'nota_status'>[];
    }
  });

  // Buscar transações dos últimos 6 meses para comparação
  const { data: historicalTransactions = [] } = useQuery({
    queryKey: ["historical-transactions-dashboard", companyId, last6Months],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("company_financial_transactions")
        .select("id, tipo, valor, competencia, origem, status, nota_status")
        .eq("company_id", companyId)
        .in("competencia", last6Months);

      if (error) throw error;
      return data as Pick<Transaction, 'id' | 'tipo' | 'valor' | 'competencia' | 'origem' | 'status' | 'nota_status'>[];
    }
  });

  // Buscar metas financeiras da empresa
  // IMPORTANTE: manter o mesmo queryKey do Planejamento para refletir alterações imediatamente.
  const { data: financialGoals = [] } = useQuery({
    queryKey: ["company-financial-goals", companyId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("company_financial_goals")
        .select("*")
        .eq("company_id", companyId)
        .eq("is_active", true);

      if (error) throw error;
      return data;
    }
  });

  // Obter meta de margem configurada no Planejamento (prioriza Margem Líquida; fallback para Bruta)
  // Padrão histórico do gráfico: 15%
  const metaMargem =
    financialGoals.find((g) => g.goal_type === "margem_liquida")?.target_value ??
    financialGoals.find((g) => g.goal_type === "margem_bruta")?.target_value ??
    15;

  // Buscar despesas de funcionários do mês (employee_expenses)
  const { data: employeeExpenses = [] } = useQuery({
    queryKey: ["employee-expenses-dashboard", companyId, competencia],
    queryFn: async () => {
      const [year, month] = competencia.split("-");
      const startDate = `${year}-${month}-01`;
      const endDate = `${year}-${month}-31`;
      const { data, error } = await supabase
        .from("employee_expenses")
        .select("id, categoria_id, descricao, valor, data_despesa, status")
        .eq("company_id", companyId)
        .gte("data_despesa", startDate)
        .lte("data_despesa", endDate);

      if (error) throw error;
      return data || [];
    }
  });

  // Buscar parcelamentos ativos
  const { data: installments = [] } = useQuery({
    queryKey: ["company-installments-dashboard", companyId],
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

  // Buscar despesas fixas ativas
  const { data: fixedExpenses = [] } = useQuery({
    queryKey: ["company-fixed-expenses-dashboard", companyId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("company_fixed_expenses")
        .select("*")
        .eq("company_id", companyId)
        .eq("ativo", true);

      if (error) throw error;
      return data;
    }
  });

  // Buscar histórico de valores das despesas fixas para cálculos históricos
  const { data: fixedExpenseValues = [] } = useQuery({
    queryKey: ["fixed-expense-values-dashboard", companyId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("company_fixed_expense_values")
        .select("*")
        .in("fixed_expense_id", fixedExpenses.map(e => e.id));

      if (error) throw error;
      return data as { id: string; fixed_expense_id: string; valor: number; vigencia_inicio: string; vigencia_fim: string | null }[];
    },
    enabled: fixedExpenses.length > 0
  });

  // Buscar categorias
  const { data: categories = [] } = useQuery({
    queryKey: ["financial-categories-dashboard-all"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("financial_categories")
        .select("*");

      if (error) throw error;
      return data;
    }
  });

  // Buscar valor total do estoque (produtos ativos)
  const { data: stockValue = 0 } = useQuery({
    queryKey: ["stock-value-dashboard", companyId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("products")
        .select("cost, stock_quantity")
        .eq("company_id", companyId)
        .eq("active", true);

      if (error) throw error;
      return (data || []).reduce((sum, p) => sum + (Number(p.cost) * Number(p.stock_quantity)), 0);
    }
  });

  // Buscar crédito de ICMS acumulado (todas as compras, sem filtro de mês)
  const { data: icmsCreditTotal = 0 } = useQuery({
    queryKey: ["icms-credit-total-dashboard", companyId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("purchases")
        .select("icms_valor")
        .eq("company_id", companyId);

      if (error) throw error;
      return (data || []).reduce((sum, p) => sum + (Number(p.icms_valor) || 0), 0);
    }
  });

  // Buscar saldo em caixa do mês
  const { data: monthlyBalance } = useQuery({
    queryKey: ["monthly-balance-dashboard", companyId, competencia],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("company_monthly_balances")
        .select("caixa_empresa")
        .eq("company_id", companyId)
        .eq("competencia", competencia)
        .maybeSingle();

      if (error) throw error;
      return data;
    }
  });

  const saldoInicialMes = Number(monthlyBalance?.caixa_empresa || 0);

  // Buscar vendas PDV
  const { data: pdvSalesRaw = [] } = useQuery<Sale[]>({
    queryKey: ["pdv-sales-dashboard", companyId, competencia, hasPDV],
    queryFn: async () => {
      if (!hasPDV) return [];
      const { data, error } = await supabase
        .from("pdv_sales" as any)
        .select("id, data_venda, valor_total, custo_total")
        .eq("company_id", companyId)
        .gte("data_venda", startDate)
        .lte("data_venda", endDate);

      if (error) throw error;
      return (data || []) as unknown as Sale[];
    },
    enabled: hasPDV
  });

  const pdvSales = useMemo(() => {
    if (!dateRange?.from) return pdvSalesRaw;
    
    return pdvSalesRaw.filter(s => {
      const date = parseISO(s.data_venda);
      return isWithinInterval(date, {
        start: dateRange.from!,
        end: dateRange.to || dateRange.from!
      });
    });
  }, [pdvSalesRaw, dateRange]);

  // Buscar todas as notas fiscais emitidas (para histórico) - incluindo mensagens para verificar link
  const { data: allInvoiceRequests = [] } = useQuery({
    queryKey: ["all-invoice-requests-dashboard", companyId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("client_requests")
        .select(`
          id, 
          message, 
          created_at,
          updated_at,
          client_request_messages (
            id,
            message
          )
        `)
        .eq("company_id", companyId)
        .eq("category", "nota_fiscal_servico")
        .eq("status", "concluida");

      if (error) throw error;
      
      // Filtrar apenas as notas que têm link de resposta (realmente emitidas)
      const invoicesWithLinks = (data || []).filter(req => {
        const messages = req.client_request_messages || [];
        return messages.some((msg: any) => {
          const text = msg.message?.toLowerCase() || "";
          return text.includes("http") || text.includes("www.") || text.includes("link da nota");
        });
      });
      
      return invoicesWithLinks;
    }
  });

  // Buscar execuções fiscais com valores de notas emitidas (NFe, NFCe, NFS-e)
  const { data: fiscalExecutions = [] } = useQuery({
    queryKey: ["fiscal-executions-notas-dashboard", companyId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("fiscal_workflow_executions")
        .select(`
          id,
          competence_id,
          substage_id,
          valor_saidas,
          valor_notas_emitidas,
          status,
          fiscal_workflow_substages!inner (
            codigo
          ),
          competences!inner (
            ano_mes
          )
        `)
        .eq("company_id", companyId)
        .eq("status", "concluido");

      if (error) throw error;
      return data as unknown as Array<{
        id: string;
        competence_id: string;
        substage_id: string;
        valor_saidas: number | null;
        valor_notas_emitidas: number | null;
        status: string;
        fiscal_workflow_substages: { codigo: string };
        competences: { ano_mes: string };
      }>;
    }
  });

  // Buscar funcionários/prestadores ativos
  const { data: employees = [] } = useQuery({
    queryKey: ["employees-financeiro-dashboard", companyId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("employees")
        .select("id, nome, razao_social, tipo_colaborador, prestador_tipo, salario_base, valor_contrato, cargo, status")
        .eq("company_id", companyId)
        // Muitos cadastros antigos não preenchem status; e também precisamos considerar
        // afastado/férias/pendente como custo fixo recorrente.
        .or("status.is.null,status.in.(ativo,afastado,ferias,pendente)");

      if (error) throw error;
      return data as Employee[];
    }
  });

  // Buscar alíquotas de impostos configuradas
  const { data: taxRates = [] } = useQuery({
    queryKey: ["company-tax-rates-dashboard", companyId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("company_tax_rates")
        .select("*")
        .eq("company_id", companyId)
        .eq("ativo", true)
        .order("nome");

      if (error) throw error;
      return data as TaxRate[];
    }
  });

  // Buscar clientes (tomadores) ativos (para cálculo de custo por cliente)
  const { data: activeClients = [] } = useQuery({
    queryKey: ["active-tomadores-dashboard", companyId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("tomadores")
        .select("id")
        .eq("company_id", companyId)
        .eq("ativo", true);

      if (error) throw error;
      return data || [];
    },
    enabled: !!companyId,
  });

  // Buscar pendências fiscais/financeiras em aberto ou vencidas
  const { data: fiscalPendencies = [] } = useQuery({
    queryKey: ["fiscal-pendencies-dashboard", companyId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("fiscal_pendencies")
        .select("*")
        .eq("company_id", companyId)
        .in("situacao", ["vencido", "em_aberto"]);

      if (error) throw error;
      return data as FiscalPendency[];
    },
    enabled: !!companyId,
  });

  // Buscar planos de pagamento de pendências (simulador de quitação)
  const { data: paymentPlans = [] } = useQuery({
    queryKey: ["pendency-payment-plans-dashboard", companyId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("pendency_payment_plans")
        .select("*")
        .eq("company_id", companyId)
        .in("status", ["planejado", "em_andamento"]);

      if (error) throw error;
      return data as { id: string; monthly_amount: number | null; total_installments: number | null; status: string; priority: number }[];
    },
    enabled: !!companyId,
  });

  // Extrair valores das notas emitidas
  const extractValueFromMessage = (message: string): number => {
    const patterns = [
      /valor[:\s]*R?\$?\s*([\d.,]+)/i,
      /R?\$\s*([\d.,]+)/i
    ];
    for (const pattern of patterns) {
      const match = message.match(pattern);
      if (match) {
        const value = match[1].replace(/\./g, '').replace(',', '.');
        return parseFloat(value) || 0;
      }
    }
    return 0;
  };

  // Processar notas por mês (usando updated_at = data de conclusão/emissão) - NFS-e de solicitações
  const invoicesByMonth = allInvoiceRequests.reduce((acc, req) => {
    const dateStr = req.updated_at || req.created_at;
    if (!dateStr) return acc;
    const month = dateStr.substring(0, 7);
    const valor = extractValueFromMessage(req.message);
    if (!acc[month]) acc[month] = { total: 0, count: 0 };
    acc[month].total += valor;
    acc[month].count += 1;
    return acc;
  }, {} as Record<string, { total: number; count: number }>);

  // Processar notas do fiscal workflow por competência
  // IMPORTANTE: A competência no fiscal refere-se ao mês seguinte dos dados
  // Ex: competência 2024-03 trabalha dados de 2024-02
  // Então para a competência X, buscamos execuções com competência X+1 (pois os dados são de X)
  const fiscalByCompetence = fiscalExecutions.reduce((acc, exec) => {
    // A competência da execução fiscal representa o mês de trabalho
    // Os dados (notas) são do mês anterior
    const execCompetence = exec.competences?.ano_mes;
    if (!execCompetence) return acc;
    
    // Calcular a competência real dos dados (mês anterior)
    const [year, month] = execCompetence.split('-').map(Number);
    const dataDate = new Date(year, month - 2, 1); // month - 2 porque Date usa 0-indexed e queremos o mês anterior
    const dataCompetence = `${dataDate.getFullYear()}-${String(dataDate.getMonth() + 1).padStart(2, '0')}`;
    
    if (!acc[dataCompetence]) acc[dataCompetence] = { nfe_nfce: 0, nfse: 0 };
    
    const codigo = exec.fiscal_workflow_substages?.codigo || '';
    
    // NFe/NFCe = valor_saidas
    if (codigo.includes('NFE') || codigo.includes('NFCE')) {
      acc[dataCompetence].nfe_nfce += Number(exec.valor_saidas || 0);
    }
    
    // NFS-e do fiscal = valor_notas_emitidas
    if (codigo.includes('NFSE')) {
      acc[dataCompetence].nfse += Number(exec.valor_notas_emitidas || 0);
    }
    
    return acc;
  }, {} as Record<string, { nfe_nfce: number; nfse: number }>);

  // Total de notas emitidas = NFe/NFCe do fiscal + NFS-e do fiscal + NFS-e das solicitações
  const notasFiscal = fiscalByCompetence[competencia] || { nfe_nfce: 0, nfse: 0 };
  const notasSolicitacoes = invoicesByMonth[competencia]?.total || 0;
  
  // Usa o maior valor entre NFS-e do fiscal e das solicitações (evita duplicidade)
  const nfseTotal = Math.max(notasFiscal.nfse, notasSolicitacoes);
  
  const totalNotasEmitidas = notasFiscal.nfe_nfce + nfseTotal;
  const qtdNotasEmitidas = (invoicesByMonth[competencia]?.count || 0) + 
    (notasFiscal.nfe_nfce > 0 ? 1 : 0) + 
    (notasFiscal.nfse > 0 && notasFiscal.nfse > notasSolicitacoes ? 1 : 0);

  // Calcular documentos sem anexo
  const docsSemAnexo = transactions.filter(t => 
    t.tipo === 'despesa' && // Focar em despesas que precisam de anexo
    !t.comprovante_url && 
    !t.sem_documento_fiscal
  );
  const totalDocsSemAnexo = docsSemAnexo.length;

  // Calcular lançamentos sem categoria
  const lancamentosSemCategoria = transactions.filter(t => !t.categoria_id);
  const totalSemCategorizar = lancamentosSemCategoria.length;

  const isNotaInvalida = (t: any) => 
    t?.nota_status && ['cancelada', 'inutilizada'].includes(String(t.nota_status).toLowerCase());

  // Calcular totais de transações - TODAS as receitas (NF + vendas lançadas manualmente)
  const NF_ORIGINS = ['fiscal_nfe', 'fiscal_nfce', 'fiscal_extrato', 'fiscal_nfe_imobilizado', 'fiscal_nfe_comercializacao', 'pdv', 'site'];
  const totalReceitas = transactions
    .filter(t => t.tipo === 'receita' && !isNotaInvalida(t))
    .reduce((sum, t) => sum + Number(t.valor), 0);

  // Receitas reais = todas as receitas lançadas (NF + manuais)
  const receitasReais = transactions
    .filter(t => t.tipo === 'receita' && !isNotaInvalida(t))
    .reduce((sum, t) => sum + Number(t.valor), 0);

  const totalDespesasTransacoes = transactions
    .filter(t => t.tipo === 'despesa' && !isNotaInvalida(t))
    .reduce((sum, t) => sum + Number(t.valor), 0);

  const saldo = totalReceitas - totalDespesasTransacoes;

  const pendentes = transactions.filter(t => t.status === 'pendente' && !isNotaInvalida(t));
  const pagas = transactions.filter(t => t.status === 'pago' && !isNotaInvalida(t));
  const atrasadas = transactions.filter(t => 
    t.status === 'pendente' && 
    !isNotaInvalida(t) &&
    isBefore(parseISO(t.data_vencimento), new Date())
  );

  const valorPendenteTransacoes = pendentes.reduce((sum, t) => sum + Number(t.valor), 0);
  const valorAtrasadoTransacoes = atrasadas.reduce((sum, t) => sum + Number(t.valor), 0);

  // Pendências fiscais/financeiras vencidas
  const totalPendenciasVencidas = fiscalPendencies.reduce((sum, p) => sum + Number(p.valor || 0), 0);
  const valorAtrasado = valorAtrasadoTransacoes + totalPendenciasVencidas;
  const qtdPendenciasVencidas = fiscalPendencies.length;

  // Valor mensal de parcelamentos
  const valorParcelamentos = installments.reduce((sum, i) => sum + Number(i.valor_parcela), 0);

  // Valor mensal planejado para quitação de pendências (do simulador)
  const valorMensalQuitacaoPendencias = paymentPlans.reduce((sum, p) => sum + Number(p.monthly_amount || 0), 0);
  const qtdPlanosPendencias = paymentPlans.length;

  // Helper: obter valor da despesa fixa para uma competência específica
  const getFixedExpenseValueForCompetence = (expenseId: string, targetCompetence: string): number => {
    const values = fixedExpenseValues.filter(v => v.fixed_expense_id === expenseId);
    if (values.length === 0) {
      // Fallback para valor da tabela principal
      const expense = fixedExpenses.find(e => e.id === expenseId);
      return expense?.valor || 0;
    }

    // Encontrar valor vigente na competência
    const vigente = values.find(v => {
      const inicioValido = v.vigencia_inicio <= targetCompetence;
      const fimValido = !v.vigencia_fim || v.vigencia_fim >= targetCompetence;
      return inicioValido && fimValido;
    });

    if (vigente) return vigente.valor;

    // Se não encontrou, pegar o mais recente anterior
    const anteriores = values.filter(v => v.vigencia_inicio <= targetCompetence).sort((a, b) => 
      b.vigencia_inicio.localeCompare(a.vigencia_inicio)
    );
    if (anteriores.length > 0) return anteriores[0].valor;

    // Último recurso: primeiro valor registrado
    return values.sort((a, b) => a.vigencia_inicio.localeCompare(b.vigencia_inicio))[0]?.valor || 0;
  };

  // Calcular total de despesas fixas para uma competência
  const getTotalDespesasFixasForCompetence = (targetCompetence: string): number => {
    return fixedExpenses.reduce((sum, e) => sum + getFixedExpenseValueForCompetence(e.id, targetCompetence), 0);
  };

  // Despesas fixas: separar pagas (dia já passou) vs a pagar (dia ainda não chegou)
  const diaAtual = new Date().getDate();
  const mesAtual = new Date().getMonth();
  const anoAtual = new Date().getFullYear();
  const isCompetenciaAtual = useMemo(() => {
    const [cAno, cMes] = competenciaAnchor.split('-').map(Number);
    const hoje = new Date();
    return cAno === hoje.getFullYear() && cMes === hoje.getMonth() + 1;
  }, [competenciaAnchor]);

  
  // Para meses anteriores ao atual, todas as despesas fixas são consideradas pagas
  // Para o mês atual, usa a lógica baseada no dia
  // Usar valores corretos para a competência selecionada
  const despesasFixasPagas = isCompetenciaAtual 
    ? fixedExpenses.filter(e => e.dia_vencimento < diaAtual)
    : fixedExpenses; // Meses passados = todas pagas
  const despesasFixasAPagar = isCompetenciaAtual 
    ? fixedExpenses.filter(e => e.dia_vencimento >= diaAtual)
    : []; // Meses passados = nenhuma a pagar
  
  // Usar valores versionados para a competência atual
  const totalDespesasFixasPagas = despesasFixasPagas.reduce((sum, e) => sum + getFixedExpenseValueForCompetence(e.id, competencia), 0);
  const totalDespesasFixasAPagar = despesasFixasAPagar.reduce((sum, e) => sum + getFixedExpenseValueForCompetence(e.id, competencia), 0);
  const totalDespesasFixasBase = getTotalDespesasFixasForCompetence(competencia);

  // Calcular custos com funcionários/prestadores (movido para antes para usar nos cálculos)
  const prestadoresPJ = employees.filter(e => e.tipo_colaborador === 'prestador');
  // Padrão do app: se não é prestador, trata como CLT.
  const funcionariosCLT = employees.filter(e => e.tipo_colaborador !== 'prestador');
  
  const totalSalariosCLT = funcionariosCLT.reduce((sum, e) => sum + Number(e.salario_base || 0), 0);
  const totalContratosPJ = prestadoresPJ.reduce((sum, e) => sum + Number(e.valor_contrato || 0), 0);
  const totalCustoPessoal = totalSalariosCLT + totalContratosPJ;

  // Incluir custo com pessoal nas despesas fixas (funcionários e prestadores são custos fixos mensais)
  const totalDespesasFixas = totalDespesasFixasBase + totalCustoPessoal;

  // Totais combinados: transações + despesas fixas pagas (custo pessoal já está em despesas fixas)
  const totalDespesas = totalDespesasTransacoes + totalDespesasFixasPagas + totalCustoPessoal;
  const valorPendente = valorPendenteTransacoes + totalDespesasFixasAPagar;

  // Calcular totais PDV
  const totalVendasPDV = pdvSales.reduce((sum, s) => sum + Number(s.valor_total || 0), 0);
  const totalCustoPDV = pdvSales.reduce((sum, s) => sum + Number(s.custo_total || 0), 0);
  const lucroPDV = totalVendasPDV - totalCustoPDV;
  const margemPDV = totalVendasPDV > 0 ? (lucroPDV / totalVendasPDV) * 100 : 0;

  // Dados para gráfico de comparação de meses
  const comparisonData = last6Months.map(month => {
    const monthTransactions = historicalTransactions.filter(t => t.competencia === month);
    const recebida = monthTransactions
      .filter(t => t.tipo === 'receita' && t.status === 'pago' && !isNotaInvalida(t))
      .reduce((sum, t) => sum + Number(t.valor), 0);
    const aReceber = monthTransactions
      .filter(t => t.tipo === 'receita' && t.status === 'pendente' && !isNotaInvalida(t))
      .reduce((sum, t) => sum + Number(t.valor), 0);
    const despesas = monthTransactions
      .filter(t => t.tipo === 'despesa' && !isNotaInvalida(t))
      .reduce((sum, t) => sum + Number(t.valor), 0);
    const notasEmitidas = invoicesByMonth[month]?.total || 0;
    
    const date = parseISO(`${month}-01`);
    
    return {
      month: format(date, "MMM/yy", { locale: ptBR }),
      fullMonth: month,
      recebida,
      aReceber,
      despesas,
      lucro: recebida - despesas,
      notasEmitidas,
    };
  });

  // Dados para gráfico de Análise de Margem e Rentabilidade
  // Calcula faturamento, custos totais, lucro e margem para os últimos 6 meses
  // AGORA USA VALORES HISTÓRICOS CORRETOS DAS DESPESAS FIXAS
  const rentabilidadeData = last6Months.map(month => {
    const monthTransactions = historicalTransactions.filter(t => t.competencia === month);
    
    // Faturamento = todas as receitas lançadas
    const faturamento = monthTransactions
      .filter(t => t.tipo === 'receita' && !isNotaInvalida(t))
      .reduce((sum, t) => sum + Number(t.valor), 0);
    
    // Despesas do mês
    const despesas = monthTransactions
      .filter(t => t.tipo === 'despesa' && !isNotaInvalida(t))
      .reduce((sum, t) => sum + Number(t.valor), 0);
    
    // Despesas fixas - AGORA USA VALOR CORRETO DA COMPETÊNCIA (já inclui custo pessoal)
    const despesasFixasMes = getTotalDespesasFixasForCompetence(month) + totalCustoPessoal;
    
    // Custo total = Despesas + Despesas Fixas (custo pessoal já está em despesas fixas)
    const custoTotal = despesas + despesasFixasMes;
    
    // Lucro = Faturamento - Custo Total
    const lucro = faturamento - custoTotal;
    
    // Margem = (Lucro / Faturamento) * 100
    const margem = faturamento > 0 ? (lucro / faturamento) * 100 : 0;
    
    const date = parseISO(`${month}-01`);
    
    return {
      month: format(date, "MMM/yy", { locale: ptBR }),
      fullMonth: month,
      faturamento,
      custoTotal,
      lucro,
      margem: Number(margem.toFixed(1)),
      metaMargem: metaMargem // Usa meta configurada ou 15% padrão
    };
  });

  // Cálculos de indicadores complementares de rentabilidade
  const mesesComFaturamento = rentabilidadeData.filter(d => d.faturamento > 0);
  const margemMedia = mesesComFaturamento.length > 0
    ? mesesComFaturamento.reduce((sum, d) => sum + d.margem, 0) / mesesComFaturamento.length
    : 0;
  
  const ultimosMeses = rentabilidadeData.slice(-2);
  const tendenciaMargem = ultimosMeses.length === 2 
    ? ultimosMeses[1].margem - ultimosMeses[0].margem 
    : 0;
  
  const melhorMes = mesesComFaturamento.length > 0
    ? mesesComFaturamento.reduce((best, d) => d.margem > best.margem ? d : best, mesesComFaturamento[0])
    : null;
  
  // Ponto de equilíbrio = Custos fixos médios (aproximação)
  const custosFixosMedios = mesesComFaturamento.length > 0
    ? mesesComFaturamento.reduce((sum, d) => sum + d.custoTotal, 0) / mesesComFaturamento.length
    : 0;

  // Próximos lançamentos
  const proximosVencimentos = transactions
    .filter(t => t.status === 'pendente' && !isNotaInvalida(t))
    .sort((a, b) => new Date(a.data_vencimento).getTime() - new Date(b.data_vencimento).getTime())
    .slice(0, 5);

  // =========================================================================
  // REGRA DE NEGÓCIO: FATURAMENTO = EXTRATO BANCÁRIO ou NOTAS FISCAIS
  // =========================================================================
  // O faturamento oficial é preferencialmente o valor do EXTRATO, pois representa 
  // a entrada financeira real. Porém, se não houver extrato mas houver notas 
  // fiscais emitidas (NFe, NFCe, NFS-e), usa-se o valor das notas.
  // =========================================================================
  
  // Faturamento Financeiro = Receitas reais (extrato + manual + vendas NF)
  // Se não houver receitas reais, usa notas fiscais emitidas como fallback
  const faturamentoBase = receitasReais > 0 ? receitasReais : totalNotasEmitidas;
  const faturamentoTotal = faturamentoBase + (hasPDV ? totalVendasPDV : 0);
  const faturamentoLabel = receitasReais > 0 
    ? (hasPDV ? 'Receitas + PDV' : 'Receitas Reais')
    : (totalNotasEmitidas > 0 ? 'Notas Fiscais' : 'Sem dados');

  // Receita Fiscal = Notas Emitidas (para cálculo de impostos)
  const receitaFiscal = totalNotasEmitidas;

  // Diferença a conciliar = Receitas Reais - Notas (receita não fiscalizada)
  // Só calcula se ambos existirem
  const diferencaAConciliar = receitasReais > 0 && totalNotasEmitidas > 0
    ? receitasReais - totalNotasEmitidas
    : 0;
  const labelDiferenca = diferencaAConciliar >= 0 ? 'Receita Não Fiscalizada' : 'Diferença a Conciliar';

  // % Fiscalizado = (Notas / Receitas Reais) * 100
  const percentualFiscalizado = receitasReais > 0 
    ? (totalNotasEmitidas / receitasReais) * 100 
    : (totalNotasEmitidas > 0 ? 100 : 0);

  // =========================================================================
  // CÁLCULO DO PREJUÍZO ACUMULADO COM LÓGICA DE ROLAGEM MÊS A MÊS
  // =========================================================================
  // Para cada mês anterior (em ordem cronológica), calcula o lucro/prejuízo.
  // Se houve prejuízo, ele acumula para o próximo mês.
  // Se houve lucro, ele reduz o prejuízo acumulado (ou zera se suficiente).
  // =========================================================================
  const calcularPrejuizoAcumuladoRolante = () => {
    // Agrupa transações por competência
    const transacoesPorMes = transactionsMesesAnteriores.reduce((acc, t) => {
      if (!acc[t.competencia]) {
        acc[t.competencia] = { receitas: 0, despesas: 0 };
      }
      if (t.tipo === 'receita') {
        // Notas canceladas ou inutilizadas não contam para o faturamento
        if (t.nota_status === 'cancelada' || t.nota_status === 'inutilizada') return acc;
        acc[t.competencia].receitas += Number(t.valor);
      } else {
        acc[t.competencia].despesas += Number(t.valor);
      }
      return acc;
    }, {} as Record<string, { receitas: number; despesas: number }>);

    // Ordena os meses cronologicamente
    const mesesOrdenados = Object.keys(transacoesPorMes).sort();
    
    let prejuizoAcumulado = 0;
    
    for (const mes of mesesOrdenados) {
      const { receitas, despesas } = transacoesPorMes[mes];
      
      // Lucro bruto do mês = Receitas - Despesas - Despesas Fixas (já inclui custo pessoal)
      // AGORA USA O VALOR CORRETO DAS DESPESAS FIXAS PARA CADA MÊS
      const despesasFixasMes = getTotalDespesasFixasForCompetence(mes) + totalCustoPessoal;
      const lucroMes = receitas - despesas - despesasFixasMes;
      
      if (lucroMes > 0) {
        // Lucro positivo: usa para cobrir prejuízo acumulado anterior
        prejuizoAcumulado = Math.max(0, prejuizoAcumulado - lucroMes);
      } else {
        // Prejuízo: adiciona ao acumulado
        prejuizoAcumulado += Math.abs(lucroMes);
      }
    }
    
    return prejuizoAcumulado;
  };
  
  const prejuizoAcumulado = calcularPrejuizoAcumuladoRolante();
  const hasPrejuizoAcumulado = prejuizoAcumulado > 0;

  // Calcular Lucro Bruto = Faturamento - Despesas (já inclui fixas pagas e custo pessoal) - Despesas Fixas a Pagar - Prejuízo Acumulado
  // O custo com pessoal agora está incluído em totalDespesas
  // O prejuízo acumulado é tratado como uma despesa do mês presente
  const lucroBruto = faturamentoTotal - totalDespesas - totalDespesasFixasAPagar;
  const margemLucroBruto = faturamentoTotal > 0 ? (lucroBruto / faturamentoTotal) * 100 : 0;

  // Calcular impostos estimados baseado nas alíquotas configuradas
  // IMPORTANTE: Impostos são calculados sobre NOTAS EMITIDAS (receita fiscal)
  const impostosCalculados = taxRates.map(rate => {
    let baseCalculo = 0;
    switch (rate.base_calculo) {
      case 'faturamento':
        // Para impostos, usar notas emitidas (base fiscal oficial)
        baseCalculo = receitaFiscal;
        break;
      case 'lucro_bruto':
        baseCalculo = lucroBruto > 0 ? lucroBruto : 0;
        break;
      case 'folha':
        baseCalculo = totalCustoPessoal;
        break;
      default:
        // Padrão: impostos sobre notas emitidas
        baseCalculo = receitaFiscal;
    }
    const valorImposto = (baseCalculo * rate.aliquota) / 100;
    return {
      nome: rate.nome,
      aliquota: rate.aliquota,
      base_calculo: rate.base_calculo,
      valor: valorImposto
    };
  });
  
  const totalImpostosEstimados = impostosCalculados.reduce((sum, i) => sum + i.valor, 0);

  // Calcular Lucro Líquido = Lucro Bruto - Impostos Estimados
  const lucroLiquido = lucroBruto - totalImpostosEstimados;
  const margemLucroLiquido = faturamentoTotal > 0 ? (lucroLiquido / faturamentoTotal) * 100 : 0;

  // Calcular Custo por Cliente (custo pessoal já está em totalDespesas)
  const totalClientes = activeClients.length;
  const custoTotalOperacional = totalDespesas;
  const custoPorCliente = totalClientes > 0 ? custoTotalOperacional / totalClientes : 0;
  
  // Meta de Custo por Cliente (CAC)
  const metaCustoPorCliente = financialGoals.find(
    g => g.goal_type === 'custo_aquisicao_cliente'
  )?.target_value || 0;
  
  // Verificar se está dentro da meta
  const custoPorClienteDentroDaMeta = metaCustoPorCliente > 0 && custoPorCliente <= metaCustoPorCliente;

  // Meta diária de faturamento
  const metaFaturamentoDiario = financialGoals.find(
    g => g.goal_type === 'faturamento_diario'
  )?.target_value || 0;
  
  // Calcular progresso diário
  const hoje = new Date();
  const [currentYear, currentMonth] = format(hoje, "yyyy-MM").split("-").map(Number);
  const [selYear, selMonth] = competenciaAnchor.split("-").map(Number);
  const isCompetenciaAtualLocal = selYear === currentYear && selMonth === currentMonth;
  
  const diaAtualDoMes = isCompetenciaAtualLocal ? hoje.getDate() : new Date(selYear, selMonth, 0).getDate();

  const diasNoMes = new Date(selYear, selMonth, 0).getDate();
  
  // Faturamento diário médio (faturamento do período / total de dias no período selecionado)
  const totalDiasNoPeriodo = competenciaList.length * 30; // Aproximação simples para multi-competência
  const faturamentoDiarioMedio = faturamentoTotal / (isCompetenciaAtualLocal ? diaAtualDoMes : totalDiasNoPeriodo);

  
  // Progresso em relação à meta diária
  const progressoMetaDiaria = metaFaturamentoDiario > 0 
    ? (faturamentoDiarioMedio / metaFaturamentoDiario) * 100 
    : 0;

  
  // Meta mensal projetada com base no diário
  const metaMensalProjetada = metaFaturamentoDiario * diasNoMes;
  
  // Faturamento necessário por dia para atingir meta mensal
  const diasRestantes = diasNoMes - diaAtualDoMes;
  const faturamentoNecessarioPorDia = diasRestantes > 0 
    ? Math.max(0, (metaMensalProjetada - faturamentoTotal) / diasRestantes)
    : 0;

  // Cobertura fiscal (mantido para compatibilidade)
  const coberturaNotas = percentualFiscalizado;
  const diferencaExtratoNotas = diferencaAConciliar;

  // =========================================================================
  // CÁLCULO DE IMPOSTOS SOBRE FATURAMENTO (para uso em despesas variáveis)
  // =========================================================================
  const impostosExtrato = taxRates.map(rate => {
    let baseCalculo = 0;
    switch (rate.base_calculo) {
      case 'faturamento':
        baseCalculo = faturamentoTotal;
        break;
      case 'lucro_bruto':
        baseCalculo = lucroBruto > 0 ? lucroBruto : 0;
        break;
      case 'folha':
        baseCalculo = totalCustoPessoal;
        break;
      default:
        baseCalculo = faturamentoTotal;
    }
    const valorImposto = (baseCalculo * rate.aliquota) / 100;
    return {
      nome: rate.nome,
      aliquota: rate.aliquota,
      valor: valorImposto
    };
  });

  // Total de impostos aplicados como custo variável
  const totalImpostosAplicados = impostosExtrato
    .filter(imposto => appliedTaxes.includes(imposto.nome))
    .reduce((sum, imposto) => sum + imposto.valor, 0);

  // =========================================================================
  // ANÁLISE DE DESPESAS: FIXAS VS VARIÁVEIS
  // =========================================================================
  // Despesas Fixas: cadastradas na tabela company_fixed_expenses
  // Despesas Variáveis: transações de despesa (company_financial_transactions) + impostos aplicados
  // =========================================================================
  const totalDespesasVariaveis = totalDespesasTransacoes + totalImpostosAplicados;
  const totalDespesasGeral = totalDespesasFixas + totalDespesasVariaveis;
  
  // Percentuais em relação ao faturamento
  const percentualDespesasFixas = faturamentoTotal > 0 
    ? (totalDespesasFixas / faturamentoTotal) * 100 
    : 0;
  const percentualDespesasVariaveis = faturamentoTotal > 0 
    ? (totalDespesasVariaveis / faturamentoTotal) * 100 
    : 0;
  const percentualDespesasTotal = faturamentoTotal > 0 
    ? (totalDespesasGeral / faturamentoTotal) * 100 
    : 0;

  // Cálculos com simulação ROI aplicada
  const isSimulationActive = roiSimulation?.isApplied ?? false;
  const faturamentoComSimulacao = isSimulationActive 
    ? faturamentoTotal + (roiSimulation?.faturamentoPotencialMes || 0)
    : faturamentoTotal;
  const despesasComSimulacao = isSimulationActive
    ? totalDespesas + (roiSimulation?.investimentoMensal || 0)
    : totalDespesas;
  // Simulação também deve considerar o prejuízo acumulado e despesas fixas a pagar
  // Custo pessoal já está incluído em totalDespesas
  const lucroBrutoComSimulacao = faturamentoComSimulacao - despesasComSimulacao - totalDespesasFixasAPagar;
  const margemLucroBrutoComSimulacao = faturamentoComSimulacao > 0 ? (lucroBrutoComSimulacao / faturamentoComSimulacao) * 100 : 0;

  return (
    <div className={`space-y-4 ${isDark ? "dark text-white" : ""}`}>
      {/* Filtro de Datas removido — agora controlado pelo seletor de múltiplas competências no topo */}


      {/* Banner de simulação ativa */}
      {isSimulationActive && (
        <div className="p-3 rounded-none bg-emerald-500/10 border border-emerald-500/30 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="p-2 bg-emerald-500/20 rounded-none">
              <Zap className="h-5 w-5 text-emerald-600" />
            </div>
            <div>
              <p className="font-medium text-emerald-700 dark:text-emerald-400">
                Simulação ROI Ativa
              </p>
              <p className="text-sm text-emerald-600/80 dark:text-emerald-400/80">
                Projeção com investimento de {formatCurrency(roiSimulation?.investimentoMensal || 0)}/mês em tráfego pago
              </p>
            </div>
          </div>
          <Badge variant="outline" className="border-emerald-500/50 text-emerald-600">
            +{formatCurrency(roiSimulation?.faturamentoPotencialMes || 0)}/mês
          </Badge>
        </div>
      )}

      {/* ========== CAIXA DO MÊS ========== */}
      <div className="p-4 rounded-none bg-card border border-l-4 border-l-primary shadow-sm">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-4 md:gap-6 min-w-0">
            <div className="flex items-center gap-2 min-w-0">
              <div className="p-1.5 bg-chart-2/10 rounded-none shrink-0">
                <PiggyBank className="h-4 w-4 text-chart-2" />
              </div>
              <div className="min-w-0">
                <p className="text-[10px] text-muted-foreground dark:text-white uppercase font-bold tracking-wider">Saldo Inicial</p>
                <div className="flex flex-wrap items-center gap-2">
                  <p className="text-xl font-bold" style={{ color: 'hsl(var(--chart-2))' }}>{formatCurrency(saldoInicialMes)}</p>
                  {totalDocsSemAnexo > 0 && (
                    <div className="flex items-center gap-1.5 px-2 py-0.5 rounded-none bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900/50">
                      <AlertTriangle className="h-3 w-3 text-amber-600 dark:text-amber-500" />
                      <span className="text-[10px] font-bold text-amber-700 dark:text-amber-400">
                        {totalDocsSemAnexo} docs sem anexo
                      </span>
                    </div>
                  )}
                  {totalSemCategorizar > 0 && (
                    <div className="flex items-center gap-1.5 px-2 py-0.5 rounded-none bg-blue-50 dark:bg-blue-950/30 border border-blue-200 dark:border-blue-900/50">
                      <Tag className="h-3 w-3 text-blue-600 dark:text-blue-400 dark:text-blue-500" />
                      <span className="text-[10px] font-bold text-blue-700 dark:text-blue-400">
                        {totalSemCategorizar} sem categoria
                      </span>
                    </div>
                  )}
                </div>
              </div>
            </div>

            <div className="h-8 w-px bg-border hidden md:block" />

            <div className="flex items-center gap-2">
              <div className="p-1.5 bg-primary/10 rounded-none">
                <Wallet className="h-4 w-4 text-primary dark:text-blue-400" />
              </div>
              <div>
                <p className="text-[10px] text-muted-foreground dark:text-white uppercase font-bold tracking-wider">Saldo Atual</p>
                <p className={`text-xl font-bold ${(saldoInicialMes + faturamentoTotal - totalDespesas) >= 0 ? 'text-primary dark:text-blue-400' : 'text-destructive'}`}>
                  {formatCurrency(saldoInicialMes + faturamentoTotal - totalDespesas)}
                </p>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-3">
            {/* Espaço para ações rápidas se necessário */}
          </div>
        </div>
      </div>

      {/* ========== SEÇÃO 1: INDICADORES PRINCIPAIS ========== */}
      <div>
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          {/* Faturamento Total */}
          <div className={`p-4 ${isSimulationActive ? 'ring-1 ring-emerald-500/40' : ''}`}>
            <div className="flex items-center justify-between mb-2">
              <p className="text-xs font-medium text-muted-foreground dark:text-white uppercase tracking-wide">Faturamento</p>
              <DollarSign className="h-4 w-4 text-primary dark:text-blue-400" />
            </div>
            <p className="text-xl font-bold text-foreground dark:text-white">{formatCurrency(faturamentoComSimulacao)}</p>
            <div className="flex items-center gap-2 mt-1.5">
              <div className="relative h-1.5 rounded-none bg-muted overflow-hidden flex-1">
                <div 
                  className="absolute inset-y-0 left-0 rounded-none bg-primary transition-all duration-500"
                  style={{ width: `${Math.min((faturamentoComSimulacao / (faturamentoComSimulacao + despesasComSimulacao)) * 100 || 0, 100)}%` }}
                />
              </div>
              <span className="text-[10px] text-muted-foreground dark:text-white">{faturamentoLabel}</span>
            </div>
            {isSimulationActive && (
              <p className="text-[10px] text-emerald-600 mt-1">+{formatCurrency(roiSimulation?.faturamentoPotencialMes || 0)} simulado</p>
            )}
          </div>

          {/* Despesas */}
          <div className={`p-4 ${isSimulationActive ? 'ring-1 ring-emerald-500/40' : ''}`}>
            <div className="flex items-center justify-between mb-2">
              <p className="text-xs font-medium text-muted-foreground dark:text-white uppercase tracking-wide">Despesas</p>
              <ArrowDownCircle className="h-4 w-4 text-destructive" />
            </div>
            <p className="text-xl font-bold text-foreground dark:text-white">{formatCurrency(despesasComSimulacao)}</p>
            <div className="flex items-center gap-2 mt-1.5">
              <div className="relative h-1.5 rounded-none bg-muted overflow-hidden flex-1">
                <div 
                  className="absolute inset-y-0 left-0 rounded-none bg-destructive/70 transition-all duration-500"
                  style={{ width: `${Math.min((despesasComSimulacao / faturamentoComSimulacao) * 100 || 0, 100)}%` }}
                />
              </div>
              <span className="text-[10px] text-muted-foreground dark:text-white">{transactions.filter(t => t.tipo === 'despesa').length} lçtos</span>
            </div>
            {isSimulationActive && (
              <p className="text-[10px] text-amber-600 mt-1">+{formatCurrency(roiSimulation?.investimentoMensal || 0)} invest.</p>
            )}
          </div>

          {/* Lucro/Prejuízo Bruto */}
          <div className={`p-4 ${isSimulationActive ? 'ring-1 ring-emerald-500/40' : ''}`}>
            <div className="flex items-center justify-between mb-2">
              <p className="text-xs font-medium text-muted-foreground dark:text-white uppercase tracking-wide">
                {lucroBrutoComSimulacao >= 0 ? 'Lucro Bruto' : 'Prejuízo'}
              </p>
              {lucroBrutoComSimulacao >= 0 ? (
                <TrendingUp className="h-4 w-4 text-emerald-600" />
              ) : (
                <TrendingDown className="h-4 w-4 text-destructive" />
              )}
            </div>
            <p className={`text-xl font-bold ${lucroBrutoComSimulacao >= 0 ? 'text-emerald-600' : 'text-destructive'}`}>
              {formatCurrency(Math.abs(lucroBrutoComSimulacao))}
            </p>
            <div className="flex items-center gap-2 mt-1.5">
              <div className="relative h-1.5 rounded-none bg-muted overflow-hidden flex-1">
                <div 
                  className={`absolute inset-y-0 left-0 rounded-none transition-all duration-500 ${
                    lucroBrutoComSimulacao >= 0 ? 'bg-emerald-500' : 'bg-destructive'
                  }`}
                  style={{ width: `${Math.min(Math.abs(margemLucroBrutoComSimulacao), 100)}%` }}
                />
              </div>
              <span className="text-[10px] text-muted-foreground dark:text-white">{margemLucroBrutoComSimulacao.toFixed(1)}%</span>
            </div>
            {isSimulationActive && lucroBrutoComSimulacao > lucroBruto && (
              <p className="text-[10px] text-emerald-600 mt-1">+{formatCurrency(lucroBrutoComSimulacao - lucroBruto)} vs original</p>
            )}
          </div>

          {/* Capital de Giro - só aparece se tiver meta configurada no planejamento */}
          {(() => {
            const capitalDeGiroConfig = financialGoals.find(g => g.goal_type === 'capital_de_giro');
            const capitalDeGiro = capitalDeGiroConfig?.target_value || 0;
            const hasCapitalConfig = capitalDeGiroConfig && capitalDeGiro > 0;
            
            if (!hasCapitalConfig) return null;
            
            const capitalAtualizado = capitalDeGiro + lucroBruto;
            const variacao = lucroBruto;
            const percentualVariacao = capitalDeGiro > 0 ? (variacao / capitalDeGiro) * 100 : 0;
            
            return (
              <div className="p-4">
                <div className="flex items-center justify-between mb-2">
                  <p className="text-xs font-medium text-muted-foreground dark:text-white uppercase tracking-wide">Capital de Giro</p>
                  <Wallet className={`h-4 w-4 ${capitalAtualizado >= 0 ? 'text-primary dark:text-blue-400' : 'text-destructive'}`} />
                </div>
                <p className={`text-xl font-bold ${capitalAtualizado >= 0 ? 'text-primary dark:text-blue-400' : 'text-destructive'}`}>
                  {formatCurrency(capitalAtualizado)}
                </p>
                <div className="flex items-center gap-2 mt-1.5">
                  <div className="relative h-1.5 rounded-none bg-muted overflow-hidden flex-1">
                    <div 
                      className={`absolute inset-y-0 left-0 rounded-none transition-all duration-500 ${
                        capitalAtualizado >= capitalDeGiro ? 'bg-primary' : 'bg-amber-500'
                      }`}
                      style={{ width: `${Math.min((capitalAtualizado / capitalDeGiro) * 100, 100)}%` }}
                    />
                  </div>
                  <span className="text-[10px] text-muted-foreground dark:text-white">
                    Base: {formatCurrencyShort(capitalDeGiro)}
                  </span>
                </div>
                {variacao !== 0 && (
                  <p className={`text-[10px] mt-1 ${variacao >= 0 ? 'text-emerald-600' : 'text-destructive'}`}>
                    {variacao >= 0 ? '+' : ''}{formatCurrency(variacao)} ({percentualVariacao >= 0 ? '+' : ''}{percentualVariacao.toFixed(1)}%)
                  </p>
                )}
              </div>
            );
          })()}
        </div>

        {/* Grid de Metas */}
        {(metaFaturamentoDiario > 0 || valorMensalQuitacaoPendencias > 0) && (
          <div className="mt-3 grid gap-3 grid-cols-2">
            {metaFaturamentoDiario > 0 && (
              <div className="p-4">
                <div className="flex items-center justify-between mb-2">
                  <p className="text-xs font-medium text-muted-foreground dark:text-white uppercase tracking-wide">Meta Diária</p>
                  <Target className={`h-4 w-4 ${progressoMetaDiaria >= 100 ? 'text-primary dark:text-blue-400' : 'text-chart-4'}`} />
                </div>
                <p className={`text-xl font-bold ${progressoMetaDiaria >= 100 ? 'text-primary dark:text-blue-400' : 'text-chart-4'}`}>
                  {formatCurrency(faturamentoDiarioMedio)}<span className="text-xs font-normal text-muted-foreground dark:text-white">/dia</span>
                </p>
                <div className="flex items-center gap-2 mt-1.5">
                  <div className="relative h-1.5 rounded-none bg-muted overflow-hidden flex-1">
                    <div 
                      className={`absolute inset-y-0 left-0 rounded-none transition-all duration-500 ${progressoMetaDiaria >= 100 ? 'bg-primary' : 'bg-amber-500'}`}
                      style={{ width: `${Math.min(progressoMetaDiaria, 100)}%` }}
                    />
                  </div>
                  <span className="text-[10px] text-muted-foreground dark:text-white">{progressoMetaDiaria.toFixed(0)}%</span>
                </div>
              </div>
            )}
            {valorMensalQuitacaoPendencias > 0 && (
              <div className="p-4">
                <div className="flex items-center justify-between mb-2">
                  <p className="text-xs font-medium text-muted-foreground dark:text-white uppercase tracking-wide">Quitação</p>
                  <PiggyBank className="h-4 w-4 text-chart-5" />
                </div>
                <p className="text-xl font-bold text-chart-5">
                  {formatCurrency(valorMensalQuitacaoPendencias)}<span className="text-xs font-normal text-muted-foreground dark:text-white">/mês</span>
                </p>
                <div className="flex items-center gap-2 mt-1.5">
                  <div className="relative h-1.5 rounded-none bg-muted overflow-hidden flex-1">
                    <div 
                      className="absolute inset-y-0 left-0 rounded-none bg-violet-500 transition-all duration-500"
                      style={{ width: `${Math.min((valorMensalQuitacaoPendencias / totalPendenciasVencidas) * 100 || 0, 100)}%` }}
                    />
                  </div>
                  <span className="text-[10px] text-muted-foreground dark:text-white">{qtdPlanosPendencias} planos</span>
                </div>
              </div>
            )}
          </div>
        )}
      </div>
      {/* ========== SEÇÃO 3: CUSTO POR CLIENTE + ESTOQUE + ICMS ========== */}
      {(() => {
        const showCustoCliente = totalClientes > 0 && custoPorCliente > 0;
        const showEstoque = stockValue > 0;
        const showIcms = icmsCreditTotal > 0;
        const visibleCount = [showCustoCliente, showEstoque, showIcms].filter(Boolean).length;
        if (visibleCount === 0) return null;
        const colsClass = visibleCount === 1 ? 'grid-cols-1' : visibleCount === 2 ? 'grid-cols-2' : 'grid-cols-3';
        return (
      <div className={`grid gap-2 px-4 ${colsClass} md:gap-3`}>
        {showCustoCliente && (
          <div className="p-4">
            <div className="flex items-center justify-between mb-2">
              <p className="text-xs font-medium text-muted-foreground dark:text-white uppercase tracking-wide">Custo por Cliente</p>
              <Users className={`h-4 w-4 ${metaCustoPorCliente > 0 ? (custoPorClienteDentroDaMeta ? 'text-primary dark:text-blue-400' : 'text-destructive') : 'text-chart-5'}`} />
            </div>
            <p className={`text-xl font-bold ${metaCustoPorCliente > 0 ? (custoPorClienteDentroDaMeta ? 'text-primary dark:text-blue-400' : 'text-destructive') : ''}`} style={!(metaCustoPorCliente > 0) ? { color: 'hsl(var(--chart-5))' } : undefined}>
              {formatCurrency(custoPorCliente)}
            </p>
            <p className="text-[10px] text-muted-foreground dark:text-white mt-1">
              {totalClientes} cliente{totalClientes !== 1 ? 's' : ''}{metaCustoPorCliente > 0 ? ` • Meta: ${formatCurrency(metaCustoPorCliente)}` : ''}
            </p>
          </div>
        )}

        {/* Valor do Estoque */}
        {showEstoque && (
        <div className="p-4">
          <div className="flex items-center justify-between mb-2">
            <p className="text-xs font-medium text-muted-foreground dark:text-white uppercase tracking-wide">Valor em Estoque</p>
            <Package className="h-4 w-4 text-chart-3" />
          </div>
          <p className="text-xl font-bold" style={{ color: 'hsl(var(--chart-3))' }}>
            {formatCurrency(stockValue)}
          </p>
          <p className="text-[10px] text-muted-foreground dark:text-white mt-1">
            Custo total dos produtos em estoque
          </p>
        </div>
        )}

        {/* Crédito de ICMS */}
        {showIcms && (
        <div className="p-4">
          <div className="flex items-center justify-between mb-2">
            <p className="text-xs font-medium text-muted-foreground dark:text-white uppercase tracking-wide">Crédito de ICMS</p>
            <Receipt className="h-4 w-4 text-chart-4" />
          </div>
          <p className="text-xl font-bold" style={{ color: 'hsl(var(--chart-4))' }}>
            {formatCurrency(icmsCreditTotal)}
          </p>
          <p className="text-[10px] text-muted-foreground dark:text-white mt-1">
            Total acumulado de todas as compras
          </p>
        </div>
        )}
      </div>
        );
      })()}

      {/* ========== SEÇÃO: DOCUMENTOS SEM ANEXO ========== */}
      {totalDocsSemAnexo > 0 && (
        <div className="px-4">
          <div className="p-4 bg-amber-50 dark:bg-amber-950/20 border border-amber-200 dark:border-amber-900/50 rounded-none">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="p-2 bg-amber-100 dark:bg-amber-900/30 rounded-none">
                  <AlertTriangle className="h-5 w-5 text-amber-600 dark:text-amber-500" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-amber-900 dark:text-amber-100">
                    {totalDocsSemAnexo} documento{totalDocsSemAnexo !== 1 ? 's' : ''} sem anexo
                  </h3>
                  <p className="text-xs text-amber-700 dark:text-amber-400">
                    Lançamentos que precisam de comprovante para respaldo fiscal
                  </p>
                </div>
              </div>
              <Button 
                variant="outline" 
                size="sm" 
                className="bg-white dark:bg-amber-900/20 border-amber-200 dark:border-amber-800 text-amber-700 dark:text-amber-300 hover:bg-amber-100 dark:hover:bg-amber-900/40"
                onClick={() => {
                  // Dispatch custom event to change tab in parent if needed or just inform user
                  const event = new CustomEvent('filter-no-docs');
                  window.dispatchEvent(event);
                }}
              >
                Ver Lançamentos
              </Button>
            </div>
          </div>
        </div>
      )}
      {/* ========== SEÇÃO: LANÇAMENTOS SEM CATEGORIA ========== */}
      {totalSemCategorizar > 0 && (
        <div className="px-4 mt-4">
          <div className="p-4 bg-blue-50 dark:bg-blue-950/20 border border-blue-200 dark:border-blue-900/50 rounded-none">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="p-2 bg-blue-100 dark:bg-blue-900/30 rounded-none">
                  <Tag className="h-5 w-5 text-blue-600 dark:text-blue-400 dark:text-blue-500" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-blue-900 dark:text-blue-100">
                    {totalSemCategorizar} lançamento{totalSemCategorizar !== 1 ? 's' : ''} sem categoria
                  </h3>
                  <p className="text-xs text-blue-700 dark:text-blue-400">
                    Lançamentos que precisam ser categorizados para análise correta
                  </p>
                </div>
              </div>
              <Button 
                variant="outline" 
                size="sm" 
                className="bg-white dark:bg-blue-900/20 border-blue-200 dark:border-blue-800 text-blue-700 dark:text-blue-300 hover:bg-blue-100 dark:hover:bg-blue-900/40"
                onClick={() => {
                  const event = new CustomEvent('filter-no-category');
                  window.dispatchEvent(event);
                }}
              >
                Categorizar
              </Button>
            </div>
          </div>
        </div>
      )}


      {installments.length > 0 && (
        <CollapsibleSection
          id="parcelamentos"
          title="Parcelamentos Ativos"
          icon={<Wallet className="h-4 w-4 text-chart-5" />}
          storageKey="financeiro-dashboard-sections"
        >
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
            {installments.map(inst => {
              const progress = inst.parcelas_pagas 
                ? (inst.parcelas_pagas / inst.total_parcelas) * 100 
                : 0;
              return (
                <div key={inst.id} className="p-3 bg-muted/30">
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-sm font-medium truncate">{inst.descricao}</span>
                    <Badge variant="outline" className="ml-2 shrink-0 text-[10px]">Dia {inst.dia_vencimento}</Badge>
                  </div>
                  <div className="flex items-center justify-between text-xs mb-1.5">
                    <span className="text-muted-foreground dark:text-white">{inst.parcelas_pagas || 0}/{inst.total_parcelas}</span>
                    <span className="font-bold text-primary dark:text-blue-400">{formatCurrency(inst.valor_parcela)}/mês</span>
                  </div>
                </div>
              );
            })}
          </div>
        </CollapsibleSection>
      )}

      {/* ========== SEÇÃO: ANÁLISE DESPESAS FIXAS VS VARIÁVEIS ========== */}
      {faturamentoTotal > 0 && (totalDespesasFixas > 0 || totalDespesasVariaveis > 0) && (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          {/* Fixas */}
          <div 
            className="p-3 cursor-pointer hover:bg-muted/30 transition-colors border-l-4 border-destructive bg-card"
            onClick={() => setShowFixedExpensesList(!showFixedExpensesList)}
          >
            <div className="flex items-center justify-between mb-1.5">
              <span className="text-xs font-medium text-muted-foreground dark:text-white uppercase tracking-wide">Fixas</span>
              <Calendar className="h-3.5 w-3.5 text-destructive" />
            </div>
            <p className="text-lg font-bold text-destructive">{formatCurrency(totalDespesasFixas)}</p>
            <div className="flex items-center gap-1.5 mt-1">
              <span className="text-[10px] text-muted-foreground dark:text-white">{percentualDespesasFixas.toFixed(1)}%</span>
            </div>
            {showFixedExpensesList && (fixedExpenses.length > 0 || employees.length > 0) && (
              <div className="mt-2 pt-2 border-t border-border/50 space-y-1 max-h-40 overflow-y-auto">
                {fixedExpenses.map(expense => {
                  const valor = getFixedExpenseValueForCompetence(expense.id, competencia);
                  return (
                    <div key={expense.id} className="flex items-center justify-between text-[10px]">
                      <span className="text-muted-foreground dark:text-white truncate max-w-[100px]">{expense.descricao}</span>
                      <span className="font-medium text-destructive">{formatCurrency(valor)}</span>
                    </div>
                  );
                })}
                {employees.length > 0 && (
                  <>
                    {fixedExpenses.length > 0 && <div className="border-t border-border/30" />}
                    <div className="text-[10px] text-muted-foreground dark:text-white font-medium flex items-center gap-1">
                      <Users className="h-2.5 w-2.5" /> Pessoal
                    </div>
                    {employees.map(emp => {
                      const isPrestador = emp.tipo_colaborador === 'prestador';
                      const valor = isPrestador ? (emp.valor_contrato || 0) : (emp.salario_base || 0);
                      const nome = isPrestador ? (emp.razao_social || emp.nome) : emp.nome;
                      return (
                        <div key={emp.id} className="flex items-center justify-between text-[10px]">
                          <span className="text-muted-foreground dark:text-white truncate max-w-[100px]">{nome}</span>
                          <span className="font-medium text-destructive">{formatCurrency(valor)}</span>
                        </div>
                      );
                    })}
                  </>
                )}
              </div>
            )}
          </div>

          {/* Variáveis */}
          <div className="p-3 border-l-4 border-orange-500 bg-card">
            <div className="flex items-center justify-between mb-1.5">
              <span className="text-xs font-medium text-muted-foreground dark:text-white uppercase tracking-wide">Variáveis</span>
              <TrendingDown className="h-3.5 w-3.5 text-orange-500" />
            </div>
            <p className="text-lg font-bold text-orange-600 dark:text-orange-400">{formatCurrency(totalDespesasVariaveis)}</p>
            <div className="flex items-center gap-1.5 mt-1">
              <span className="text-[10px] text-muted-foreground dark:text-white">{percentualDespesasVariaveis.toFixed(1)}%</span>
            </div>
          </div>

          {/* Faturamento */}
          <div className="p-3 border-l-4 border-emerald-500 bg-card">
            <div className="flex items-center justify-between mb-1.5">
              <span className="text-xs font-medium text-muted-foreground dark:text-white uppercase tracking-wide">Faturamento</span>
              <TrendingUp className="h-3.5 w-3.5 text-emerald-600" />
            </div>
            <p className="text-lg font-bold text-emerald-600">{formatCurrency(faturamentoTotal)}</p>
            <div className="flex items-center gap-1.5 mt-1">
              <span className="text-[10px] text-muted-foreground dark:text-white">100%</span>
            </div>
          </div>

          {/* Comprometimento */}
          <div className={`p-3 border-l-4 bg-card ${percentualDespesasTotal > 80 ? 'border-destructive' : percentualDespesasTotal > 60 ? 'border-warning' : 'border-primary'}`}>
            <div className="flex items-center justify-between mb-1.5">
              <span className="text-xs font-medium text-muted-foreground dark:text-white uppercase tracking-wide">Comprom.</span>
              {percentualDespesasTotal > 80 ? (
                <AlertTriangle className="h-3.5 w-3.5 text-destructive" />
              ) : percentualDespesasTotal > 60 ? (
                <Scale className="h-3.5 w-3.5 text-warning" />
              ) : (
                <CheckCircle2 className="h-3.5 w-3.5 text-primary dark:text-blue-400" />
              )}
            </div>
            <p className={`text-lg font-bold ${percentualDespesasTotal > 80 ? 'text-destructive' : percentualDespesasTotal > 60 ? 'text-warning' : 'text-primary dark:text-blue-400'}`}>
              {percentualDespesasTotal.toFixed(1)}%
            </p>
            <div className="flex items-center gap-1.5 mt-1">
              <span className="text-[10px] text-muted-foreground dark:text-white">
                {percentualDespesasTotal <= 60 ? "✅" : percentualDespesasTotal <= 80 ? "⚠️" : "🚨"}
              </span>
            </div>
          </div>
        </div>
      )}


      {/* ========== SEÇÃO 5: GRÁFICOS ========== */}
      <div>
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
          {/* Gráfico de comparação de faturamento */}
          <div className="bg-card border-l-4 border-l-primary border border-l-primary/80 shadow-sm">
            <CardContent className="p-4">
              <div className="flex items-center justify-between mb-3">
                <div>
                  <h3 className="text-sm font-semibold text-foreground dark:text-white uppercase tracking-wide">
                    Evolução Financeira
                  </h3>
                  <p className="text-sm text-muted-foreground dark:text-white">Últimos 6 meses</p>
                </div>
                <Button
                  variant="ghost"
                  size="icon"
                  onClick={() => setFullscreenChart('faturamento')}
                  className="h-8 w-8"
                >
                  <Maximize2 className="h-4 w-4" />
                </Button>
              </div>
              <div className="h-[240px]">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={comparisonData} margin={{ top: 10, right: 10, left: 0, bottom: 0 }}>
                    <defs>
                      <linearGradient id="recebidaGradient" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor="#22c55e" stopOpacity={1}/>
                        <stop offset="100%" stopColor="#16a34a" stopOpacity={0.8}/>
                      </linearGradient>
                      <linearGradient id="aReceberGradient" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor="#3b82f6" stopOpacity={1}/>
                        <stop offset="100%" stopColor="#2563eb" stopOpacity={0.8}/>
                      </linearGradient>
                      <linearGradient id="despesasGradient" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor="#ef4444" stopOpacity={1}/>
                        <stop offset="100%" stopColor="#dc2626" stopOpacity={0.8}/>
                      </linearGradient>
                      <linearGradient id="lucroGradient" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor="#06b6d4" stopOpacity={1}/>
                        <stop offset="100%" stopColor="#0891b2" stopOpacity={0.8}/>
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(0,0,0,0.08)" />
                    <XAxis 
                      dataKey="month" 
                      tick={{ fill: 'hsl(var(--foreground))', fontSize: 11 }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <YAxis 
                      tickFormatter={formatCurrencyShort}
                      tick={{ fill: 'hsl(var(--foreground))', fontSize: 11 }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <Tooltip content={<CustomTooltip />} cursor={false} />
                    <Legend 
                      wrapperStyle={{ paddingTop: '10px' }}
                      formatter={(value) => <span className="text-foreground dark:text-white text-sm">{value}</span>}
                    />
                    <Bar 
                      dataKey="recebida" 
                      name="Recebida" 
                      fill="url(#recebidaGradient)" 
                      radius={[4, 4, 0, 0]}
                      shape={(props: any) => <FinBarShape {...props} dataKey="recebida" hoveredBar={hoveredBar} setHoveredBar={setHoveredBar} />}
                    />
                    <Bar 
                      dataKey="aReceber" 
                      name="A receber" 
                      fill="url(#aReceberGradient)" 
                      radius={[4, 4, 0, 0]}
                      shape={(props: any) => <FinBarShape {...props} dataKey="aReceber" hoveredBar={hoveredBar} setHoveredBar={setHoveredBar} />}
                    />
                    <Bar 
                      dataKey="despesas" 
                      name="Despesas" 
                      fill="url(#despesasGradient)" 
                      radius={[4, 4, 0, 0]}
                      shape={(props: any) => <FinBarShape {...props} dataKey="despesas" hoveredBar={hoveredBar} setHoveredBar={setHoveredBar} />}
                    />
                    <Bar 
                      dataKey="lucro" 
                      name="Lucro" 
                      fill="url(#lucroGradient)" 
                      radius={[4, 4, 0, 0]}
                      shape={(props: any) => <FinBarShape {...props} dataKey="lucro" hoveredBar={hoveredBar} setHoveredBar={setHoveredBar} />}
                    />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </CardContent>
          </div>

          {/* Gastos por Categoria - Lista ao lado do gráfico */}
          <div className="bg-card border-l-4 border-l-primary border border-l-primary/80 shadow-sm">
            <CardContent className="p-4">
              <div className="flex items-center gap-2 mb-3">
                <Wallet className="h-4 w-4 text-primary dark:text-blue-400" />
                <h3 className="text-sm font-semibold text-foreground dark:text-white uppercase tracking-wide">
                  Gastos por Categoria
                </h3>
              </div>
              {(() => {
                const allExpenses = transactions.filter(t => t.tipo === 'despesa' && t.origem !== 'despesa_funcionario');
                const categoryMap = new Map<string, { nome: string; cor: string; total: number }>();

                const ORIGEM_LABELS: Record<string, string> = {
                  folha_pagamento: 'Salários',
                  despesa_funcionario: 'Adiantamentos',
                  fiscal_nfe: 'Compras (NFe)',
                  fiscal_nfce: 'Compras (NFCe)',
                  fiscal_extrato: 'Extrato Fiscal',
                  manual: 'Manual',
                  parcelamento: 'Parcelamentos',
                };

                allExpenses.forEach(t => {
                  const catId = t.categoria_id;
                  const cat = catId ? categories.find((c: any) => c.id === catId) : null;
                  const groupKey = cat ? catId! : `origem_${t.origem || 'outros'}`;
                  const nome = cat?.nome || ORIGEM_LABELS[t.origem] || t.origem || 'Sem Categoria';
                  const existing = categoryMap.get(groupKey);
                  const valor = Number(t.valor);
                  if (existing) {
                    existing.total += valor;
                  } else {
                    categoryMap.set(groupKey, { nome, cor: cat?.cor || 'gray', total: valor });
                  }
                });

                // Incluir despesas de funcionários (employee_expenses)
                employeeExpenses.forEach((exp: any) => {
                  const catId = exp.categoria_id;
                  const cat = catId ? categories.find((c: any) => c.id === catId) : null;
                  const groupKey = cat ? catId : 'emp_sem_categoria';
                  const nome = cat?.nome || 'Despesas RH';
                  const existing = categoryMap.get(groupKey);
                  const valor = Number(exp.valor);
                  if (existing) {
                    existing.total += valor;
                  } else {
                    categoryMap.set(groupKey, { nome, cor: cat?.cor || 'gray', total: valor });
                  }
                });

                // Incluir despesas fixas
                fixedExpenses.forEach((fe: any) => {
                  const valor = getFixedExpenseValueForCompetence(fe.id, competencia);
                  if (valor > 0) {
                    const groupKey = `fixed_${fe.id}`;
                    const existing = categoryMap.get(groupKey);
                    if (existing) {
                      existing.total += valor;
                    } else {
                      categoryMap.set(groupKey, { nome: fe.descricao || 'Despesa Fixa', cor: 'blue', total: valor });
                    }
                  }
                });

                // Incluir impostos aplicados
                impostosExtrato.forEach((imp: any) => {
                  if (appliedTaxes.includes(imp.nome) && imp.valor > 0) {
                    const groupKey = `imposto_${imp.nome}`;
                    categoryMap.set(groupKey, { nome: imp.nome, cor: 'red', total: imp.valor });
                  }
                });

                // Incluir custo com pessoal (folha)
                if (totalCustoPessoal > 0 && !categoryMap.has('166433b9-452a-4ccd-994d-522956c0e608')) {
                  categoryMap.set('custo_pessoal', { nome: 'Custo com Pessoal', cor: 'orange', total: totalCustoPessoal });
                }

                const PIE_PALETTE = [
                  '#3b82f6', '#ef4444', '#22c55e', '#f97316', '#a855f7',
                  '#ec4899', '#06b6d4', '#eab308', '#6366f1', '#14b8a6',
                  '#f43f5e', '#84cc16', '#8b5cf6', '#0ea5e9', '#d946ef',
                  '#fb923c', '#2dd4bf', '#facc15', '#e879f9', '#34d399',
                  '#f87171', '#60a5fa', '#a78bfa', '#fbbf24', '#4ade80',
                ];

                const sorted = Array.from(categoryMap.values())
                  .filter(c => c.total > 0)
                  .sort((a, b) => b.total - a.total);
                const totalGeral = sorted.reduce((s, c) => s + c.total, 0);

                if (sorted.length === 0) {
                  return (
                    <div className="text-center py-6">
                      <CheckCircle2 className="h-10 w-10 text-primary dark:text-blue-400/30 mx-auto mb-2" />
                      <p className="text-sm text-muted-foreground dark:text-white">Nenhuma despesa registrada</p>
                    </div>
                  );
                }

                return (
                  <div className="space-y-2">
                    <div className="flex items-center justify-between p-2 rounded-none bg-muted/50">
                      <span className="text-xs font-medium text-muted-foreground dark:text-white">Total de Despesas</span>
                      <span className="text-sm font-bold text-foreground dark:text-white">{formatCurrency(totalGeral)}</span>
                    </div>
                    <div className="space-y-1 max-h-[220px] overflow-y-auto pr-1">
                      {sorted.map((cat, idx) => {
                        const pct = totalGeral > 0 ? (cat.total / totalGeral) * 100 : 0;
                        const barColor = PIE_PALETTE[idx % PIE_PALETTE.length];
                        return (
                          <div key={idx} className="flex items-center justify-between gap-2 py-1.5 px-2 rounded-none hover:bg-muted/50 transition-colors">
                            <div className="flex items-center gap-2 min-w-0 flex-1">
                              <div className="w-2.5 h-2.5 rounded-none shrink-0" style={{ backgroundColor: barColor }} />
                              <span className="text-xs text-foreground dark:text-white truncate">{cat.nome}</span>
                            </div>
                            <div className="flex items-center gap-2 shrink-0">
                              <span className="text-[10px] text-muted-foreground dark:text-white min-w-[28px] text-right">{pct.toFixed(0)}%</span>
                              <span className="text-xs font-semibold text-foreground dark:text-white min-w-[68px] text-right">{formatCurrency(cat.total)}</span>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                );
              })()}
            </CardContent>
          </div>

        </div>
      </div>

      {/* ========== GRÁFICO PIZZA DE DESPESAS POR CATEGORIA ========== */}
      {(() => {
        const allExp = transactions.filter(t => t.tipo === 'despesa' && t.origem !== 'despesa_funcionario');
        const catMap = new Map<string, { nome: string; total: number }>();

        const OL: Record<string, string> = {
          folha_pagamento: 'Salários',
          despesa_funcionario: 'Adiantamentos',
          fiscal_nfe: 'Compras (NFe)',
          fiscal_nfce: 'Compras (NFCe)',
          fiscal_extrato: 'Extrato Fiscal',
          manual: 'Manual',
          parcelamento: 'Parcelamentos',
        };

        allExp.forEach(t => {
          const catId = t.categoria_id;
          const cat = catId ? categories.find((c: any) => c.id === catId) : null;
          const key = cat ? catId! : `origem_${t.origem || 'outros'}`;
          const nome = cat?.nome || OL[t.origem] || t.origem || 'Sem Categoria';
          const ex = catMap.get(key);
          const v = Number(t.valor);
          if (ex) ex.total += v;
          else catMap.set(key, { nome, total: v });
        });

        employeeExpenses.forEach((exp: any) => {
          const catId = exp.categoria_id;
          const cat = catId ? categories.find((c: any) => c.id === catId) : null;
          const key = cat ? catId : 'emp_sem_categoria';
          const nome = cat?.nome || 'Despesas RH';
          const ex = catMap.get(key);
          const v = Number(exp.valor);
          if (ex) ex.total += v;
          else catMap.set(key, { nome, total: v });
        });

        // Incluir despesas fixas
        fixedExpenses.forEach((fe: any) => {
          const valor = getFixedExpenseValueForCompetence(fe.id, competencia);
          if (valor > 0) {
            const key = `fixed_${fe.id}`;
            const ex = catMap.get(key);
            if (ex) ex.total += valor;
            else catMap.set(key, { nome: fe.descricao || 'Despesa Fixa', total: valor });
          }
        });

        // Incluir impostos aplicados
        impostosExtrato.forEach((imp: any) => {
          if (appliedTaxes.includes(imp.nome) && imp.valor > 0) {
            catMap.set(`imposto_${imp.nome}`, { nome: imp.nome, total: imp.valor });
          }
        });

        // Incluir custo com pessoal
        if (totalCustoPessoal > 0 && !catMap.has('166433b9-452a-4ccd-994d-522956c0e608')) {
          catMap.set('custo_pessoal', { nome: 'Custo com Pessoal', total: totalCustoPessoal });
        }

        const PP = [
          '#3b82f6', '#ef4444', '#22c55e', '#f97316', '#a855f7',
          '#ec4899', '#06b6d4', '#eab308', '#6366f1', '#14b8a6',
          '#f43f5e', '#84cc16', '#8b5cf6', '#0ea5e9', '#d946ef',
          '#fb923c', '#2dd4bf', '#facc15', '#e879f9', '#34d399',
        ];

        const sorted = Array.from(catMap.values()).filter(c => c.total > 0).sort((a, b) => b.total - a.total);
        const totalG = sorted.reduce((s, c) => s + c.total, 0);

        if (sorted.length === 0) return null;

        const pieData = sorted.map((c, i) => ({
          name: c.nome,
          value: c.total,
          color: PP[i % PP.length],
        }));

        return (
          <div className="p-4 rounded-none">
            <h3 className="text-sm font-semibold text-foreground dark:text-white uppercase tracking-wide text-center mb-4">
              Distribuição de Despesas por Categoria
            </h3>
            <ExpensePieChartWithHover pieData={pieData} totalG={totalG} />
          </div>
        );
      })()}

      {/* Dialog Fullscreen para Gráficos */}
      <Dialog open={fullscreenChart !== null} onOpenChange={(open) => !open && setFullscreenChart(null)}>
        <DialogContent className={cn("max-w-[95vw] w-[95vw] h-[90vh] max-h-[90vh] p-6", isDark && "dark bg-[#111d33] border-white/10 text-white")}>
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="text-xl font-bold text-foreground dark:text-white">
                {fullscreenChart === 'faturamento' ? 'Evolução Financeira' : 'Análise de Rentabilidade'}
              </h2>
              <p className="text-sm text-muted-foreground dark:text-white">
                {fullscreenChart === 'faturamento' ? 'Últimos 6 meses' : 'Evolução do lucro e margem'}
              </p>
            </div>
            <Button
              variant="ghost"
              size="icon"
              onClick={() => setFullscreenChart(null)}
              className="h-8 w-8"
            >
              <Minimize2 className="h-4 w-4" />
            </Button>
          </div>

          <div className="h-[calc(90vh-120px)]">
            {fullscreenChart === 'faturamento' && (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={comparisonData} margin={{ top: 20, right: 30, left: 20, bottom: 20 }}>
                  <defs>
                    <linearGradient id="recebidaGradientFull" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#22c55e" stopOpacity={1}/>
                      <stop offset="100%" stopColor="#16a34a" stopOpacity={0.8}/>
                    </linearGradient>
                    <linearGradient id="aReceberGradientFull" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#3b82f6" stopOpacity={1}/>
                      <stop offset="100%" stopColor="#2563eb" stopOpacity={0.8}/>
                    </linearGradient>
                    <linearGradient id="despesasGradientFull" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#ef4444" stopOpacity={1}/>
                      <stop offset="100%" stopColor="#dc2626" stopOpacity={0.8}/>
                    </linearGradient>
                    <linearGradient id="lucroGradientFull" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#06b6d4" stopOpacity={1}/>
                      <stop offset="100%" stopColor="#0891b2" stopOpacity={0.8}/>
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(0,0,0,0.08)" />
                  <XAxis 
                    dataKey="month" 
                    tick={{ fill: 'hsl(var(--foreground))', fontSize: 14 }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <YAxis 
                    tickFormatter={formatCurrencyShort}
                    tick={{ fill: 'hsl(var(--foreground))', fontSize: 14 }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip content={<CustomTooltip />} cursor={false} />
                  <Legend 
                    wrapperStyle={{ paddingTop: '20px' }}
                    formatter={(value) => <span className="text-foreground dark:text-white text-base">{value}</span>}
                  />
                  <Bar 
                    dataKey="recebida" 
                    name="Recebida" 
                    fill="url(#recebidaGradientFull)" 
                    radius={[8, 8, 0, 0]}
                    shape={(props: any) => <FinBarShape {...props} dataKey="recebida" hoveredBar={hoveredBar} setHoveredBar={setHoveredBar} />}
                  />
                  <Bar 
                    dataKey="aReceber" 
                    name="A receber" 
                    fill="url(#aReceberGradientFull)" 
                    radius={[8, 8, 0, 0]}
                    shape={(props: any) => <FinBarShape {...props} dataKey="aReceber" hoveredBar={hoveredBar} setHoveredBar={setHoveredBar} />}
                  />
                  <Bar 
                    dataKey="despesas" 
                    name="Despesas" 
                    fill="url(#despesasGradientFull)" 
                    radius={[8, 8, 0, 0]}
                    shape={(props: any) => <FinBarShape {...props} dataKey="despesas" hoveredBar={hoveredBar} setHoveredBar={setHoveredBar} />}
                  />
                  <Bar 
                    dataKey="lucro" 
                    name="Lucro" 
                    fill="url(#lucroGradientFull)" 
                    radius={[8, 8, 0, 0]}
                    shape={(props: any) => <FinBarShape {...props} dataKey="lucro" hoveredBar={hoveredBar} setHoveredBar={setHoveredBar} />}
                  />
                </BarChart>
              </ResponsiveContainer>
            )}

            {fullscreenChart === 'rentabilidade' && (
              <ResponsiveContainer width="100%" height="100%">
                <ComposedChart data={rentabilidadeData} margin={{ top: 20, right: 30, left: 20, bottom: 20 }}>
                  <defs>
                    <linearGradient id="faturamentoGradientFull" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#60a5fa" stopOpacity={1}/>
                      <stop offset="100%" stopColor="#a78bfa" stopOpacity={0.8}/>
                    </linearGradient>
                    <linearGradient id="custoGradientFull" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#fb7185" stopOpacity={1}/>
                      <stop offset="100%" stopColor="#f472b6" stopOpacity={0.8}/>
                    </linearGradient>
                    <linearGradient id="lucroGradientFull" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#4ade80" stopOpacity={1}/>
                      <stop offset="100%" stopColor="#22d3ee" stopOpacity={0.8}/>
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(0,0,0,0.08)" />
                  <XAxis 
                    dataKey="month" 
                    tick={{ fill: 'hsl(var(--foreground))', fontSize: 14 }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <YAxis 
                    yAxisId="left"
                    tickFormatter={formatCurrencyShort}
                    tick={{ fill: 'hsl(var(--foreground))', fontSize: 14 }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <YAxis 
                    yAxisId="right"
                    orientation="right"
                    tickFormatter={(v) => `${v}%`}
                    tick={{ fill: 'hsl(var(--foreground))', fontSize: 14 }}
                    axisLine={false}
                    tickLine={false}
                    domain={[-50, 100]}
                  />
                  <Tooltip content={<RentabilidadeTooltip />} cursor={false} />
                  <Legend 
                    wrapperStyle={{ paddingTop: '20px' }}
                    formatter={(value) => <span className="text-foreground dark:text-white text-base">{value}</span>}
                  />
                  <Bar 
                    yAxisId="left"
                    dataKey="faturamento" 
                    name="Faturamento" 
                    fill="url(#faturamentoGradientFull)" 
                    radius={[8, 8, 0, 0]}
                    shape={(props: any) => <FinBarShape {...props} dataKey="faturamento" hoveredBar={hoveredBar} setHoveredBar={setHoveredBar} />}
                  />
                  <Bar 
                    yAxisId="left"
                    dataKey="custoTotal" 
                    name="Custo Total" 
                    fill="url(#custoGradientFull)" 
                    radius={[8, 8, 0, 0]}
                    shape={(props: any) => <FinBarShape {...props} dataKey="custoTotal" hoveredBar={hoveredBar} setHoveredBar={setHoveredBar} />}
                  />
                  <Bar 
                    yAxisId="left"
                    dataKey="lucro" 
                    name="Lucro/Prejuízo" 
                    fill="url(#lucroGradientFull)" 
                    radius={[8, 8, 0, 0]}
                    shape={(props: any) => <FinBarShape {...props} dataKey="lucro" hoveredBar={hoveredBar} setHoveredBar={setHoveredBar} />}
                  />
                  <Line 
                    yAxisId="right"
                    type="monotone" 
                    dataKey="margem" 
                    name="Margem (%)" 
                    stroke="#fbbf24"
                    strokeWidth={4}
                    dot={{ fill: '#fbbf24', strokeWidth: 3, r: 6 }}
                  />
                  <Line 
                    yAxisId="right"
                    type="monotone" 
                    dataKey="metaMargem" 
                    name={`Meta (${metaMargem}%)`}
                    stroke="hsl(var(--muted-foreground))"
                    strokeWidth={3}
                    strokeDasharray="5 5"
                    dot={false}
                  />
                </ComposedChart>
              </ResponsiveContainer>
            )}
          </div>
        </DialogContent>
      </Dialog>

    </div>
  );
}
