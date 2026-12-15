import { useMemo } from "react";
import { Card, CardContent } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  Cell,
  PieChart,
  Pie,
} from "recharts";
import { Building, TrendingUp, AlertTriangle, DollarSign } from "lucide-react";

export interface ExtendedPendency {
  id: string;
  tipo_pendencia: string;
  orgao: string;
  competencia: string;
  tributo: string;
  valor: number;
  situacao: string;
  observacoes: string | null;
  numero_nota: string | null;
  valor_nota: number | null;
  pode_parcelar: boolean | null;
  arquivo_url: string | null;
  created_at: string;
  // Origin of the item: manual pendency, tax guide or installment parcel
  origem?: "manual" | "imposto" | "parcelamento";
  // Due date (yyyy-MM-dd) when known
  dueDate?: string | null;
  pago?: boolean;
  dataPagamento?: string | null;
  comprovanteUrl?: string | null;
  clientInformedPayment?: boolean;
  semImposto?: boolean;
  // Flag to indicate if this is an overdue installment (virtual pendency)

  isOverdueInstallment?: boolean;
  // Installment info when isOverdueInstallment is true
  installmentInfo?: {
    installmentId: string;
    parcelaNum: number;
    totalParcelas: number;
    descricao: string;
    guiaUrl?: string | null;
    orgao?: string | null;
    numeroProcesso?: string | null;
    paymentId?: string | null;
    documentId?: string | null;
    competenceId?: string | null;
  };

  // Flag to indicate if this is an overdue tax (virtual pendency)
  isOverdueTax?: boolean;
  // Tax info when isOverdueTax is true
  taxInfo?: {
    taxId: string;
    taxName: string;
    competenceId: string;
    competenceAnoMes: string;
    docId: string;
    guiaUrl: string | null;
  };
}

interface PendenciesDashboardProps {
  pendencies: ExtendedPendency[];
}

const ORGAO_CATEGORIES = {
  federal: { 
    label: "Federal", 
    orgaos: ["pgfn", "receita_federal", "cadin"],
    gradient: "from-rose-500 to-orange-400",
    bgGradient: "from-rose-500/10 to-orange-400/5",
    textColor: "text-rose-600"
  },
  estadual: { 
    label: "Estadual", 
    orgaos: ["estado"],
    gradient: "from-violet-500 to-purple-400",
    bgGradient: "from-violet-500/10 to-purple-400/5",
    textColor: "text-violet-600"
  },
  municipal: { 
    label: "Municipal", 
    orgaos: ["prefeitura"],
    gradient: "from-cyan-500 to-blue-400",
    bgGradient: "from-cyan-500/10 to-blue-400/5",
    textColor: "text-cyan-600"
  },
  financeiro: { 
    label: "Financeiro", 
    orgaos: ["banco", "cartao_credito", "fornecedor", "financeira", "concessionaria", "outros"],
    gradient: "from-amber-500 to-yellow-400",
    bgGradient: "from-amber-500/10 to-yellow-400/5",
    textColor: "text-amber-600"
  },
};

const SITUACAO_COLORS: Record<string, string> = {
  em_aberto: "#ef4444",
  parcelado: "#3b82f6",
  suspenso: "#eab308",
  a_vencer: "#f97316",
  pago: "#22c55e",
  informado: "#3b82f6",
  sem_imposto: "#64748b",

};

// Gradient colors for taxes
const TAX_GRADIENTS = [
  "from-rose-500 to-pink-400",
  "from-violet-500 to-purple-400",
  "from-cyan-500 to-blue-400",
  "from-amber-500 to-yellow-400",
  "from-emerald-500 to-green-400",
  "from-indigo-500 to-blue-400",
  "from-orange-500 to-red-400",
  "from-teal-500 to-cyan-400",
];

export function PendenciesDashboard({ pendencies }: PendenciesDashboardProps) {
  const formatCurrency = (value: number) => {
    return new Intl.NumberFormat("pt-BR", {
      style: "currency",
      currency: "BRL",
      minimumFractionDigits: 0,
      maximumFractionDigits: 0,
    }).format(value);
  };

  const formatCurrencyFull = (value: number) => {
    return new Intl.NumberFormat("pt-BR", {
      style: "currency",
      currency: "BRL",
    }).format(value);
  };

  // Calculate metrics
  const metrics = useMemo(() => {
    const activePendencies = pendencies.filter(p => p.situacao !== "pago" && p.situacao !== "sem_imposto");
    const totalValue = activePendencies.reduce((sum, p) => sum + p.valor, 0);
    
    // Group by category (Federal, Estadual, Municipal, Financeiro)
    const byCategory = Object.entries(ORGAO_CATEGORIES).map(([key, config]) => {
      const categoryPendencies = activePendencies.filter(p => 
        config.orgaos.includes(p.orgao) || 
        (key === "financeiro" && p.tipo_pendencia === "financeira")
      );
      const total = categoryPendencies.reduce((sum, p) => sum + p.valor, 0);
      const count = categoryPendencies.length;
      const percentage = totalValue > 0 ? (total / totalValue) * 100 : 0;
      
      return {
        key,
        ...config,
        total,
        count,
        percentage,
      };
    }).filter(c => c.count > 0);

    // Group by tributo (tax type)
    const tributoMap = new Map<string, { total: number; count: number }>();
    activePendencies.forEach(p => {
      const tributo = p.tributo || "Outros";
      const existing = tributoMap.get(tributo) || { total: 0, count: 0 };
      tributoMap.set(tributo, {
        total: existing.total + p.valor,
        count: existing.count + 1,
      });
    });

    const byTributo = Array.from(tributoMap.entries())
      .map(([tributo, data], index) => ({
        tributo,
        total: data.total,
        count: data.count,
        percentage: totalValue > 0 ? (data.total / totalValue) * 100 : 0,
        gradient: TAX_GRADIENTS[index % TAX_GRADIENTS.length],
      }))
      .sort((a, b) => b.total - a.total);

    // Group by situacao for pie chart
    const bySituacao = [
      { name: "Em Aberto", value: 0, color: SITUACAO_COLORS.em_aberto },
      { name: "Parcelado", value: 0, color: SITUACAO_COLORS.parcelado },
      { name: "Suspenso", value: 0, color: SITUACAO_COLORS.suspenso },
      { name: "A Vencer", value: 0, color: SITUACAO_COLORS.a_vencer },
      { name: "Pago", value: 0, color: SITUACAO_COLORS.pago },
      { name: "Informado", value: 0, color: SITUACAO_COLORS.informado },
      { name: "Sem imposto", value: 0, color: SITUACAO_COLORS.sem_imposto },
    ];

    pendencies.forEach(p => {
      const idx = bySituacao.findIndex(s => 
        (s.name === "Em Aberto" && p.situacao === "em_aberto") ||
        (s.name === "Parcelado" && p.situacao === "parcelado") ||
        (s.name === "Suspenso" && p.situacao === "suspenso") ||
        (s.name === "A Vencer" && p.situacao === "a_vencer") ||
        (s.name === "Pago" && p.situacao === "pago")
        || (s.name === "Informado" && p.situacao === "informado")
        || (s.name === "Sem imposto" && p.situacao === "sem_imposto")
      );
      if (idx >= 0) bySituacao[idx].value += p.valor;
    });


    // Bar chart data by category
    const barData = byCategory.map(c => ({
      name: c.label,
      valor: c.total,
      fill: c.key === "federal" ? "#f43f5e" : 
            c.key === "estadual" ? "#8b5cf6" : 
            c.key === "municipal" ? "#06b6d4" : "#f59e0b",
    }));

    return {
      totalValue,
      totalCount: activePendencies.length,
      byCategory,
      byTributo,
      bySituacao: bySituacao.filter(s => s.value > 0),
      barData,
    };
  }, [pendencies]);

  if (metrics.totalCount === 0) {
    return null;
  }

  return (
    <div className="space-y-6">
      {/* Top Value Cards - Gradient Style */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {/* Total Geral */}
        <Card className="relative overflow-hidden border-0 bg-gradient-to-br from-rose-500 to-orange-400 text-white shadow-lg">
          <div className="absolute inset-0 bg-[url('data:image/svg+xml;base64,PHN2ZyB3aWR0aD0iMjAwIiBoZWlnaHQ9IjIwMCIgeG1sbnM9Imh0dHA6Ly93d3cudzMub3JnLzIwMDAvc3ZnIj48ZGVmcz48cGF0dGVybiBpZD0iZ3JpZCIgd2lkdGg9IjQwIiBoZWlnaHQ9IjQwIiBwYXR0ZXJuVW5pdHM9InVzZXJTcGFjZU9uVXNlIj48cGF0aCBkPSJNIDQwIDAgTCAwIDAgMCA0MCIgZmlsbD0ibm9uZSIgc3Ryb2tlPSJ3aGl0ZSIgc3Ryb2tlLW9wYWNpdHk9IjAuMDUiIHN0cm9rZS13aWR0aD0iMSIvPjwvcGF0dGVybj48L2RlZnM+PHJlY3Qgd2lkdGg9IjEwMCUiIGhlaWdodD0iMTAwJSIgZmlsbD0idXJsKCNncmlkKSIvPjwvc3ZnPg==')] opacity-50" />
          <CardContent className="relative p-5">
            <p className="text-sm font-medium text-white/80 uppercase tracking-wider">Total em Débitos</p>
            <p className="text-3xl font-bold mt-2">{formatCurrency(metrics.totalValue)}</p>
            <div className="flex items-center gap-2 mt-2 text-white/70 text-sm">
              <AlertTriangle className="h-4 w-4" />
              <span>{metrics.totalCount} pendências ativas</span>
            </div>
          </CardContent>
        </Card>

        {/* Category Cards */}
        {metrics.byCategory.slice(0, 3).map((category) => (
          <Card 
            key={category.key} 
            className={`relative overflow-hidden border-0 bg-gradient-to-br ${category.gradient} text-white shadow-lg`}
          >
            <div className="absolute inset-0 bg-[url('data:image/svg+xml;base64,PHN2ZyB3aWR0aD0iMjAwIiBoZWlnaHQ9IjIwMCIgeG1sbnM9Imh0dHA6Ly93d3cudzMub3JnLzIwMDAvc3ZnIj48ZGVmcz48cGF0dGVybiBpZD0iZ3JpZCIgd2lkdGg9IjQwIiBoZWlnaHQ9IjQwIiBwYXR0ZXJuVW5pdHM9InVzZXJTcGFjZU9uVXNlIj48cGF0aCBkPSJNIDQwIDAgTCAwIDAgMCA0MCIgZmlsbD0ibm9uZSIgc3Ryb2tlPSJ3aGl0ZSIgc3Ryb2tlLW9wYWNpdHk9IjAuMDUiIHN0cm9rZS13aWR0aD0iMSIvPjwvcGF0dGVybj48L2RlZnM+PHJlY3Qgd2lkdGg9IjEwMCUiIGhlaWdodD0iMTAwJSIgZmlsbD0idXJsKCNncmlkKSIvPjwvc3ZnPg==')] opacity-50" />
            <CardContent className="relative p-5">
              <p className="text-sm font-medium text-white/80 uppercase tracking-wider">{category.label}</p>
              <p className="text-3xl font-bold mt-2">{formatCurrency(category.total)}</p>
              <div className="flex items-center gap-2 mt-2 text-white/70 text-sm">
                <Building className="h-4 w-4" />
                <span>{category.count} {category.count === 1 ? "débito" : "débitos"}</span>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>

      {/* Tax Overview Cards - Organized by Tributo */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {metrics.byTributo.map((tax) => (
          <Card 
            key={tax.tributo} 
            className="border-0 shadow-lg bg-gradient-to-br from-white to-slate-50 dark:from-slate-900 dark:to-slate-800 overflow-hidden"
          >
            <CardContent className="p-5 space-y-4">
              {/* Progress Bar Gradient */}
              <div className="relative h-2 rounded-full bg-muted overflow-hidden">
                <div 
                  className={`absolute inset-y-0 left-0 rounded-full bg-gradient-to-r ${tax.gradient} transition-all duration-500`}
                  style={{ width: `${tax.percentage}%` }}
                />
              </div>
              
              {/* Label and Subtitle */}
              <div>
                <p className="text-sm font-semibold text-foreground uppercase tracking-wider">
                  {tax.tributo}
                </p>
                <p className="text-xs text-muted-foreground">
                  {tax.count} {tax.count === 1 ? "débito" : "débitos"} • {Math.round(tax.percentage)}% do total
                </p>
              </div>
              
              {/* Large Value */}
              <p className="text-2xl font-bold text-foreground">
                {formatCurrencyFull(tax.total).replace("R$", "R$ ")}
              </p>
            </CardContent>
          </Card>
        ))}
      </div>

      {/* Charts Row */}
      <div className="grid gap-6 lg:grid-cols-2">
        {/* Bar Chart - Débitos por Esfera */}
        <Card className="border-0 shadow-lg bg-gradient-to-br from-white to-slate-50 dark:from-slate-900 dark:to-slate-800">
          <CardContent className="p-6">
            <h3 className="text-sm font-semibold text-muted-foreground uppercase tracking-wider mb-4">
              Débitos por Esfera
            </h3>
            <div className="h-[250px]">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={metrics.barData} layout="vertical" margin={{ left: 0, right: 20 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--muted))" opacity={0.3} />
                  <XAxis 
                    type="number" 
                    tickFormatter={(v) => formatCurrency(v)} 
                    fontSize={12}
                    stroke="hsl(var(--muted-foreground))"
                  />
                  <YAxis 
                    dataKey="name" 
                    type="category" 
                    width={80}
                    fontSize={12}
                    stroke="hsl(var(--muted-foreground))"
                  />
                  <Tooltip 
                    formatter={(value: number) => [formatCurrencyFull(value), "Valor"]}
                    contentStyle={{
                      backgroundColor: "hsl(var(--popover))",
                      border: "1px solid hsl(var(--border))",
                      borderRadius: "8px",
                    }}
                    labelStyle={{ color: "hsl(var(--popover-foreground))" }}
                  />
                  <Bar dataKey="valor" radius={[0, 6, 6, 0]}>
                    {metrics.barData.map((entry, index) => (
                      <Cell key={`cell-${index}`} fill={entry.fill} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          </CardContent>
        </Card>

        {/* Pie Chart - Status */}
        <Card className="border-0 shadow-lg bg-gradient-to-br from-white to-slate-50 dark:from-slate-900 dark:to-slate-800">
          <CardContent className="p-6">
            <h3 className="text-sm font-semibold text-muted-foreground uppercase tracking-wider mb-4">
              Situação dos Débitos
            </h3>
            <div className="h-[250px] flex items-center justify-center">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={metrics.bySituacao}
                    cx="50%"
                    cy="50%"
                    innerRadius={50}
                    outerRadius={90}
                    paddingAngle={2}
                    dataKey="value"
                    label={({ name, percent }) => `${name} ${(percent * 100).toFixed(0)}%`}
                    labelLine={false}
                  >
                    {metrics.bySituacao.map((entry, index) => (
                      <Cell key={`cell-${index}`} fill={entry.color} />
                    ))}
                  </Pie>
                  <Tooltip 
                    formatter={(value: number) => [formatCurrencyFull(value), "Valor"]}
                    contentStyle={{
                      backgroundColor: "hsl(var(--popover))",
                      border: "1px solid hsl(var(--border))",
                      borderRadius: "8px",
                    }}
                  />
                </PieChart>
              </ResponsiveContainer>
            </div>
            {/* Legend */}
            <div className="flex flex-wrap justify-center gap-4 mt-4">
              {metrics.bySituacao.map((item) => (
                <div key={item.name} className="flex items-center gap-2">
                  <div 
                    className="w-3 h-3 rounded-full" 
                    style={{ backgroundColor: item.color }}
                  />
                  <span className="text-xs text-muted-foreground">{item.name}</span>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
