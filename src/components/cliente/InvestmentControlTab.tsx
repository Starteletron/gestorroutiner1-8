import { usePersistentFilter } from "@/hooks/usePersistentFilter";
import { useState, useMemo, useCallback, useEffect } from "react";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useClient } from "@/contexts/ClientContext";
import { useClientThemeClasses } from "@/hooks/useClientThemeClasses";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { toast } from "sonner";
import { format } from "date-fns";
import {
  Plus, TrendingUp, TrendingDown, ArrowUpCircle, ArrowDownCircle,
  Landmark, Wallet, ChevronDown, ChevronUp, Trash2, BarChart3, Copy,
  Link2, Unlink, Check, Search, HelpCircle, Pencil, Settings2
} from "lucide-react";
import { Tooltip as UITooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Checkbox } from "@/components/ui/checkbox";
import {
  ResponsiveContainer, PieChart, Pie, Cell, Tooltip,
  AreaChart, Area, XAxis, YAxis, CartesianGrid, BarChart, Bar, Legend,
  Rectangle, Sector, LineChart, Line, ComposedChart, Scatter
} from "recharts";

const renderActiveShape = (props: any) => {
  const { cx, cy, innerRadius, outerRadius, startAngle, endAngle, fill, payload, percent, value } = props;
  return (
    <g>
      <Sector cx={cx} cy={cy} innerRadius={innerRadius - 2} outerRadius={outerRadius + 6} startAngle={startAngle} endAngle={endAngle} fill={fill} />
      <Sector cx={cx} cy={cy} innerRadius={innerRadius - 2} outerRadius={outerRadius + 10} startAngle={startAngle} endAngle={endAngle} fill={fill} opacity={0.3} />
    </g>
  );
};

function CustomBarShape({ x = 0, y = 0, width = 0, height = 0, fill, dataKey, index, hoveredBar, setHoveredBar }: any) {
  const isHovered = hoveredBar?.dataKey === dataKey && hoveredBar?.index === index;
  const dx = isHovered ? 2 : 0;
  const dy = isHovered ? 4 : 0;
  return (
    <Rectangle
      x={x - dx}
      y={y - dy}
      width={width + dx * 2}
      height={Math.max(height + dy, 0)}
      fill={fill}
      stroke={isHovered ? fill : "none"}
      strokeWidth={isHovered ? 2 : 0}
      radius={[isHovered ? 6 : 4, isHovered ? 6 : 4, 0, 0]}
      style={{ filter: isHovered ? `drop-shadow(0 0 6px ${fill}55)` : "none", transition: "all 0.15s ease" }}
      onMouseEnter={() => setHoveredBar({ dataKey, index })}
      onMouseLeave={() => setHoveredBar(null)}
    />
  );
}

const TIPO_OPTIONS = [
  { value: "renda_fixa", label: "Renda Fixa" },
  { value: "renda_variavel", label: "Renda Variável" },
  { value: "poupanca", label: "Poupança" },
  { value: "tesouro", label: "Tesouro Direto" },
  { value: "fundo", label: "Fundo de Investimento" },
  { value: "crypto", label: "Criptomoedas" },
  { value: "outro", label: "Outro" },
];

const MOVIMENTO_TIPOS = [
  { value: "aporte", label: "Entrada (Aporte)", icon: ArrowUpCircle, color: "text-green-500", help: "" },
  { value: "resgate", label: "Resgate", icon: ArrowDownCircle, color: "text-red-500", help: "" },
  { value: "rendimento", label: "Rendimento", icon: TrendingUp, color: "text-blue-500", help: "" },
  { value: "ajuste", label: "Atualizar Valor (Ajuste)", icon: BarChart3, color: "text-amber-500", help: "Informe o saldo total atual do investimento. O sistema calcula o rendimento como valor atual menos o saldo anterior registrado até a data informada." },
];

const CHART_COLORS = ["#3b82f6", "#10b981", "#f59e0b", "#8b5cf6", "#ef4444", "#06b6d4", "#ec4899"];

const formatCurrency = (v: number) =>
  new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(v);

type InvestmentMovementRecord = {
  id?: string | null;
  investment_id?: string | null;
  tipo: string;
  valor: number | string | null;
  data_movimento: string;
  created_at?: string | null;
};

const sortInvestmentMovements = <T extends InvestmentMovementRecord>(movements: T[]) => {
  return [...movements].sort((a, b) => {
    const dateCompare = (a.data_movimento || "").localeCompare(b.data_movimento || "");
    if (dateCompare !== 0) return dateCompare;

    const createdCompare = (a.created_at || "").localeCompare(b.created_at || "");
    if (createdCompare !== 0) return createdCompare;

    return (a.id || "").localeCompare(b.id || "");
  });
};

const calculateInvestmentBalanceFromHistory = (saldoInicial: number, movements: InvestmentMovementRecord[]) => {
  return Number(
    sortInvestmentMovements(movements)
      .reduce((saldo, mov) => {
        const valor = Number(mov.valor || 0);

        if (mov.tipo === "aporte") return saldo + Math.abs(valor);
        if (mov.tipo === "resgate") return saldo - Math.abs(valor);
        if (mov.tipo === "rendimento") return saldo + valor;
        if (mov.tipo === "ajuste") return valor;

        return saldo;
      }, Number(saldoInicial || 0))
      .toFixed(2)
  );
};

const calculatePreviousRecordedBalance = ({
  saldoInicial,
  movementDate,
  movements,
}: {
  saldoInicial: number;
  movementDate: string;
  movements: InvestmentMovementRecord[];
}) => {
  const previousMovements = movements.filter((mov) => (mov.data_movimento || "") <= movementDate);

  return calculateInvestmentBalanceFromHistory(saldoInicial, previousMovements);
};

const getTooltipStyle = (isDark: boolean) => ({
  contentStyle: {
    backgroundColor: isDark ? "#1e293b" : "#f8fafc",
    border: `1px solid ${isDark ? "#334155" : "#e2e8f0"}`,
    borderRadius: 8,
    color: isDark ? "#e2e8f0" : "#1e293b",
  },
});

function PieChartWithHover({ pieData, isDark }: { pieData: any[]; isDark: boolean }) {
  const [activeIndex, setActiveIndex] = useState(-1);
  return (
    <div className="h-52">
      <ResponsiveContainer width="100%" height="100%">
        <PieChart>
          <Pie
            data={pieData}
            cx="50%"
            cy="50%"
            innerRadius={50}
            outerRadius={80}
            dataKey="value"
            paddingAngle={2}
            activeIndex={activeIndex}
            activeShape={renderActiveShape}
            onMouseEnter={(_, index) => setActiveIndex(index)}
            onMouseLeave={() => setActiveIndex(-1)}
          >
            {pieData.map((_, i) => (
              <Cell key={i} fill={CHART_COLORS[i % CHART_COLORS.length]} />
            ))}
          </Pie>
          <Tooltip formatter={(v: number) => formatCurrency(v)} {...getTooltipStyle(isDark)} cursor={false} />
          <Legend />
        </PieChart>
      </ResponsiveContainer>
    </div>
  );
}

function BarChartWithIndividualHover({ barData, isDark }: { barData: any[]; isDark: boolean }) {
  const [hoveredBar, setHoveredBar] = useState<{ dataKey: string; index: number } | null>(null);
  return (
    <div className="h-52">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={barData}>
          <CartesianGrid strokeDasharray="3 3" stroke={isDark ? "#333" : "#e5e7eb"} />
          <XAxis dataKey="name" tick={{ fontSize: 10, fill: isDark ? "#94a3b8" : "#64748b" }} />
          <YAxis tick={{ fontSize: 9, fill: isDark ? "#94a3b8" : "#64748b" }} tickFormatter={(v: number) => v >= 1000 ? `R$${(v / 1000).toFixed(0)}k` : `R$${v}`} />
          <Tooltip formatter={(v: number) => formatCurrency(v)} {...getTooltipStyle(isDark)} cursor={false} />
          <Bar
            dataKey="investido"
            name="Investido"
            fill="#3b82f6"
            radius={[4, 4, 0, 0]}
            shape={(props: any) => <CustomBarShape {...props} dataKey="investido" hoveredBar={hoveredBar} setHoveredBar={setHoveredBar} />}
          />
          <Bar
            dataKey="atual"
            name="Atual"
            fill="#10b981"
            radius={[4, 4, 0, 0]}
            shape={(props: any) => <CustomBarShape {...props} dataKey="atual" hoveredBar={hoveredBar} setHoveredBar={setHoveredBar} />}
          />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

const InvestmentControlTab = () => {
  const { selectedCompany } = useClient();
  const { isDark, theme } = useClientThemeClasses();
  const queryClient = useQueryClient();
  const companyId = selectedCompany?.id;

  const [showNewInvestment, setShowNewInvestment] = useState(false);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [showMovDialog, setShowMovDialog] = useState(false);
  const [movInvestmentId, setMovInvestmentId] = useState<string | null>(null);
  const [showReconcileDialog, setShowReconcileDialog] = useState(false);
  const [reconcileMovId, setReconcileMovId] = useState<string | null>(null);
  const [reconcileMovValor, setReconcileMovValor] = useState(0);
  const [reconcileMovContext, setReconcileMovContext] = useState({ investmentName: "", obs: "", tipo: "" });
  const [reconcileSearch, setReconcileSearch] = usePersistentFilter("InvestmentControlTab:reconcileSearch", "");

  // Edit investment state
  const [showEditInvestment, setShowEditInvestment] = useState(false);
  const [editingInvestment, setEditingInvestment] = useState<any>(null);
  const [editNome, setEditNome] = useState("");
  const [editTipo, setEditTipo] = useState("outro");
  const [editInstituicao, setEditInstituicao] = useState("");
  const [editTaxaJuros, setEditTaxaJuros] = useState("");
  const [editSaldoInicial, setEditSaldoInicial] = useState("");
  const [editDataInicio, setEditDataInicio] = useState("");
  const [editDataVencimento, setEditDataVencimento] = useState("");
  const [editStatus, setEditStatus] = useState("ativo");

  const [nome, setNome] = useState("");
  const [tipo, setTipo] = useState("outro");
  const [saldoInicial, setSaldoInicial] = useState("");
  const [saldoFinal, setSaldoFinal] = useState("");
  const [dataAtual, setDataAtual] = useState(format(new Date(), "yyyy-MM-dd"));
  const [taxaJuros, setTaxaJuros] = useState("");
  const [instituicao, setInstituicao] = useState("");
  const [dataInicio, setDataInicio] = useState(format(new Date(), "yyyy-MM-dd"));
  const [dataVencimento, setDataVencimento] = useState("");

  const [movTipo, setMovTipo] = useState("aporte");
  const [movValor, setMovValor] = useState("");
  const [movData, setMovData] = useState(format(new Date(), "yyyy-MM-dd"));
  const [movObs, setMovObs] = useState("");

  const { data: investments = [], isLoading } = useQuery({
    queryKey: ["company-investments", companyId],
    queryFn: async () => {
      if (!companyId) return [];
      const { data, error } = await supabase
        .from("company_investments")
        .select("*")
        .eq("company_id", companyId)
        .order("created_at", { ascending: false });
      if (error) throw error;
      return data;
    },
    enabled: !!companyId,
  });

  const { data: movements = [] } = useQuery({
    queryKey: ["investment-movements", expandedId],
    queryFn: async () => {
      if (!expandedId) return [];
      const { data, error } = await supabase
        .from("company_investment_movements")
        .select("*")
        .eq("investment_id", expandedId)
        .order("data_movimento", { ascending: false });
      if (error) throw error;
      return data;
    },
    enabled: !!expandedId,
  });

  // Fetch ALL movements for charts
  const allInvestmentIds = investments.map(i => i.id);
  const { data: allMovements = [] } = useQuery({
    queryKey: ["all-investment-movements", companyId, allInvestmentIds.join(",")],
    queryFn: async () => {
      if (!allInvestmentIds.length) return [];
      const { data, error } = await supabase
        .from("company_investment_movements")
        .select("*")
        .in("investment_id", allInvestmentIds)
        .order("data_movimento", { ascending: true });
      if (error) throw error;
      return data;
    },
    enabled: allInvestmentIds.length > 0,
  });

  // Bank statements for reconciliation
  const { data: bankStatements = [] } = useQuery({
    queryKey: ["bank-statements-for-reconcile", companyId],
    queryFn: async () => {
      if (!companyId) return [];
      const { data, error } = await supabase
        .from("company_bank_statements")
        .select("*")
        .eq("company_id", companyId)
        .order("data_transacao", { ascending: false })
        .limit(500);
      if (error) throw error;
      return data;
    },
    enabled: !!companyId,
  });

  const currentYearForInvestmentChart = new Date().getFullYear();

  // Helper to normalize text for fuzzy matching
  const norm = (t: string) => (t || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");

  // Check if any word from source appears in target (fuzzy name matching)
  const wordsMatch = (source: string, target: string) => {
    const srcWords = norm(source).split(/\s+/).filter(w => w.length > 2);
    const tgt = norm(target);
    return srcWords.some(w => tgt.includes(w));
  };

  // Filtered suggestions for reconciliation
  const reconcileSuggestions = useMemo(() => {
    if (!reconcileMovId) return [];
    const absVal = Math.abs(reconcileMovValor);
    const searchLower = norm(reconcileSearch);
    const { investmentName, obs, tipo } = reconcileMovContext;
    
    return bankStatements
      .map(stmt => {
        let score = 0;
        const stmtVal = Math.abs(Number(stmt.valor));
        const stmtDesc = stmt.descricao || "";
        
        // Value matching
        if (Math.abs(stmtVal - absVal) < 0.01) score += 100;
        else if (absVal > 0 && Math.abs(stmtVal - absVal) / absVal < 0.05) score += 50;
        
        // Name/description similarity (investment name, obs, tipo label)
        if (wordsMatch(investmentName, stmtDesc)) score += 60;
        if (obs && wordsMatch(obs, stmtDesc)) score += 40;
        const tipoLabel = MOVIMENTO_TIPOS.find(m => m.value === tipo)?.label || "";
        if (tipoLabel && wordsMatch(tipoLabel, stmtDesc)) score += 20;
        
        if (searchLower) {
          const desc = norm(stmtDesc);
          const val = stmtVal.toFixed(2);
          const valFormatted = formatCurrency(stmtVal).replace("R$\u00a0", "").replace("R$ ", "").toLowerCase();
          const searchClean = searchLower.replace(/\./g, "").replace(",", ".");
          if (!desc.includes(searchLower) && !val.includes(searchLower) && !valFormatted.includes(searchLower) && !val.includes(searchClean)) return null;
        }
        return { ...stmt, _score: score };
      })
      .filter(Boolean)
      .sort((a: any, b: any) => b._score - a._score);
  }, [bankStatements, reconcileMovId, reconcileMovValor, reconcileSearch, reconcileMovContext]);

  const linkToStatement = useMutation({
    mutationFn: async ({ movId, stmtId }: { movId: string; stmtId: string }) => {
      const { error } = await supabase
        .from("company_investment_movements")
        .update({ statement_id: stmtId } as any)
        .eq("id", movId);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["investment-movements"] });
      queryClient.invalidateQueries({ queryKey: ["all-investment-movements"] });
      setShowReconcileDialog(false);
      toast.success("Movimento vinculado ao extrato!");
    },
    onError: () => toast.error("Erro ao vincular"),
  });

  const unlinkStatement = useMutation({
    mutationFn: async (movId: string) => {
      const { error } = await supabase
        .from("company_investment_movements")
        .update({ statement_id: null } as any)
        .eq("id", movId);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["investment-movements"] });
      queryClient.invalidateQueries({ queryKey: ["all-investment-movements"] });
      toast.success("Vínculo removido!");
    },
  });

  const calcRendimentoPct = () => {
    const si = parseFloat(saldoInicial);
    const sf = parseFloat(saldoFinal);
    if (!si || !sf || si === 0) return null;
    const d1 = new Date(dataInicio);
    const d2 = new Date(dataAtual);
    const diffMs = d2.getTime() - d1.getTime();
    const diffDays = Math.max(diffMs / (1000 * 60 * 60 * 24), 1);
    const totalPct = ((sf - si) / si) * 100;
    const annualPct = (totalPct / diffDays) * 365;
    return { totalPct, annualPct };
  };

  const rendimentoCalc = calcRendimentoPct();

  const getInitialHistoryFallback = (investment: any) => {
    const saldoInicialValor = Number(investment?.saldo_inicial || 0);
    const saldoAtualValor = Number(investment?.saldo_atual || 0);
    const diferenca = Number((saldoAtualValor - saldoInicialValor).toFixed(2));

    if (Math.abs(diferenca) < 0.01) return [];

    const tipoFallback = diferenca >= 0 ? "rendimento" : "resgate";

    return [
      {
        id: `fallback-${investment.id}`,
        tipo: tipoFallback,
        valor: tipoFallback === "resgate" ? Math.abs(diferenca) : diferenca,
        data_movimento: String(investment.created_at || investment.data_inicio || new Date().toISOString()).slice(0, 10),
        observacao: `Saldo atual informado no cadastro: ${formatCurrency(saldoAtualValor)}`,
        statement_id: null,
        __generated: true,
      },
    ];
  };

  // Helper: compute real rendimento by summing actual rendimento movements
  const getRealRendimento = useCallback((invId: string) => {
    const invMovs = allMovements.filter(m => m.investment_id === invId);
    const totalRendimentos = invMovs
      .filter(m => m.tipo === "rendimento")
      .reduce((s, m) => s + Number(m.valor), 0);
    return totalRendimentos;
  }, [allMovements]);

  // Helper: get current balance from DB's saldo_atual (maintained by trigger)
  const getBalance = useCallback((inv: any) => {
    return Number(inv.saldo_atual || 0);
  }, []);

  const getPreviousBalancePreview = useCallback((investmentId: string, movementDate: string) => {
    const investment = investments.find((inv) => inv.id === investmentId);
    if (!investment || !movementDate) return 0;

    return calculatePreviousRecordedBalance({
      saldoInicial: Number(investment.saldo_inicial || 0),
      movementDate,
      movements: allMovements.filter((mov) => mov.investment_id === investmentId),
    });
  }, [investments, allMovements]);

  // Helper: total invested CAPITAL (saldo_inicial + aportes - resgates), excluding rendimentos
  const getCapitalInvestido = useCallback((inv: any) => {
    const invMovs = allMovements.filter(m => m.investment_id === inv.id);
    const aportes = invMovs.filter(m => m.tipo === "aporte").reduce((s, m) => s + Math.abs(Number(m.valor)), 0);
    const resgates = invMovs.filter(m => m.tipo === "resgate").reduce((s, m) => s + Math.abs(Number(m.valor)), 0);
    return Number(inv.saldo_inicial || 0) + aportes - resgates;
  }, [allMovements]);

  // Chart data
  const pieData = useMemo(() => {
    const byType: Record<string, number> = {};
    investments.forEach(inv => {
      const label = getTipoLabel(inv.tipo);
      byType[label] = (byType[label] || 0) + getBalance(inv);
    });
    return Object.entries(byType).map(([name, value]) => ({ name, value }));
  }, [investments, getBalance]);

  const barData = useMemo(() => {
    return investments.map(inv => {
      const rendimento = getRealRendimento(inv.id);
      const bal = getBalance(inv);
      const investido = getCapitalInvestido(inv);
      return {
        name: inv.nome.length > 12 ? inv.nome.slice(0, 12) + "…" : inv.nome,
        investido,
        atual: bal,
        rendimento,
      };
    });
  }, [investments, getRealRendimento, getBalance, getCapitalInvestido]);

  const areaData = useMemo(() => {
    if (!allMovements.length) return [];
    const sorted = [...allMovements].sort((a, b) => a.data_movimento.localeCompare(b.data_movimento));
    // Start from the sum of saldos iniciais
    let cumulative = investments.reduce((s, i) => s + Number(i.saldo_inicial || 0), 0);
    const points: { date: string; valor: number }[] = [];
    sorted.forEach(mov => {
      const v = Number(mov.valor);
      if (mov.tipo === "resgate") cumulative -= Math.abs(v);
      else if (mov.tipo === "aporte") cumulative += Math.abs(v);
      else if (mov.tipo === "rendimento") cumulative += v; // can be negative (loss)
      else if (mov.tipo === "ajuste") cumulative = v; // ajuste sets the balance
      const dateStr = format(new Date(mov.data_movimento + "T12:00:00"), "dd/MM");
      points.push({ date: dateStr, valor: Number(cumulative.toFixed(2)) });
    });
    return points;
  }, [allMovements, investments]);

  const createInvestment = useMutation({
    mutationFn: async () => {
      const saldo = parseFloat(saldoInicial) || 0;
      const sf = parseFloat(saldoFinal);
      const hasSaldoFinal = Number.isFinite(sf) && sf > 0;
      const saldoAtualInformado = hasSaldoFinal ? sf : saldo;
      const diferencaInicial = Number((saldoAtualInformado - saldo).toFixed(2));
      const needsInitialHistory = hasSaldoFinal && Math.abs(diferencaInicial) >= 0.01;
      const taxa = taxaJuros ? parseFloat(taxaJuros) : (rendimentoCalc ? parseFloat(rendimentoCalc.annualPct.toFixed(2)) : null);
      const { data: investment, error } = await supabase.from("company_investments").insert({
        company_id: companyId!,
        nome,
        tipo,
        saldo_inicial: saldo,
        saldo_atual: needsInitialHistory ? saldo : saldoAtualInformado,
        taxa_juros: taxa,
        instituicao: instituicao || null,
        data_inicio: dataInicio,
        data_vencimento: dataVencimento || null,
      }).select("id").single();
      if (error) throw error;

      if (!investment) {
        throw new Error("Não foi possível criar o investimento");
      }

      if (needsInitialHistory) {
        const tipoMovimentoInicial = diferencaInicial >= 0 ? "rendimento" : "resgate";
        const valorMovimentoInicial = tipoMovimentoInicial === "resgate" ? Math.abs(diferencaInicial) : diferencaInicial;

        const { error: movementError } = await supabase.from("company_investment_movements").insert({
          investment_id: investment.id,
          tipo: tipoMovimentoInicial,
          valor: valorMovimentoInicial,
          data_movimento: dataAtual,
          observacao: `Saldo atual informado no cadastro: ${formatCurrency(saldoAtualInformado)}`,
        });

        if (movementError) {
          await supabase.from("company_investments").delete().eq("id", investment.id);
          throw movementError;
        }
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["company-investments"] });
      setShowNewInvestment(false);
      resetInvestmentForm();
      toast.success("Investimento criado com sucesso!");
    },
    onError: () => toast.error("Erro ao criar investimento"),
  });

  const createMovement = useMutation({
    mutationFn: async () => {
      let tipo = movTipo;
      let valor = parseFloat(movValor);
      let saldoAnteriorAjuste: number | null = null;
      let saldoInformadoAjuste: number | null = null;

      if (!Number.isFinite(valor)) {
        throw new Error("Informe um valor válido");
      }

      // For "ajuste", user informs the NEW total balance.
      // We calculate the difference using the current value minus the previous recorded balance.
      if (tipo === "ajuste" && movInvestmentId) {
        saldoInformadoAjuste = valor;

        const [{ data: freshInv, error: fetchInvErr }, { data: historicalMovements, error: fetchMovErr }] = await Promise.all([
          supabase
            .from("company_investments")
            .select("saldo_inicial")
            .eq("id", movInvestmentId)
            .single(),
          supabase
            .from("company_investment_movements")
            .select("id, tipo, valor, data_movimento, created_at")
            .eq("investment_id", movInvestmentId)
            .lte("data_movimento", movData)
            .order("data_movimento", { ascending: true })
            .order("created_at", { ascending: true }),
        ]);

        if (fetchInvErr || !freshInv) throw new Error("Investimento não encontrado");
        if (fetchMovErr) throw fetchMovErr;

        saldoAnteriorAjuste = calculatePreviousRecordedBalance({
          saldoInicial: Number(freshInv.saldo_inicial || 0),
          movementDate: movData,
          movements: historicalMovements || [],
        });

        const diferenca = Number((saldoInformadoAjuste - saldoAnteriorAjuste).toFixed(2));
        if (Math.abs(diferenca) < 0.01) {
          toast.info("O valor informado é igual ao saldo anterior registrado. Nenhum movimento foi salvo.");
          throw new Error("SKIP");
        }

        tipo = "rendimento";
        valor = diferenca;
      }

      const obsText = (() => {
        if (movTipo !== "ajuste") return movObs || null;

        const detalhesAjuste = [
          `Saldo informado: ${formatCurrency(saldoInformadoAjuste ?? valor)}`,
          `Saldo anterior: ${formatCurrency(saldoAnteriorAjuste ?? 0)}`,
        ].join(" · ");

        return movObs ? `${movObs} · ${detalhesAjuste}` : detalhesAjuste;
      })();

      const { error } = await supabase.from("company_investment_movements").insert({
        investment_id: movInvestmentId!,
        tipo,
        valor,
        data_movimento: movData,
        observacao: obsText,
      });
      if (error) {
        console.error("Supabase insert error:", JSON.stringify(error));
        throw new Error(error.message || "Falha ao inserir movimento");
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["investment-movements"] });
      queryClient.invalidateQueries({ queryKey: ["company-investments"] });
      queryClient.invalidateQueries({ queryKey: ["all-investment-movements"] });
      setShowMovDialog(false);
      resetMovForm();
      toast.success("Movimento registrado!");
    },
    onError: (err: any) => {
      console.error("Erro ao registrar movimento:", err);
      if (err?.message === "SKIP") return; // Ajuste with no difference - already toasted
      toast.error("Erro ao registrar movimento: " + (err?.message || "erro desconhecido"));
    },
  });

  const deleteMovement = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("company_investment_movements").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["investment-movements"] });
      queryClient.invalidateQueries({ queryKey: ["company-investments"] });
      queryClient.invalidateQueries({ queryKey: ["all-investment-movements"] });
      toast.success("Movimento removido!");
    },
  });

  const deleteInvestment = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("company_investments").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["company-investments"] });
      setExpandedId(null);
      toast.success("Investimento removido!");
    },
  });

  const openEditDialog = (inv: any) => {
    setEditingInvestment(inv);
    setEditNome(inv.nome || "");
    setEditTipo(inv.tipo || "outro");
    setEditInstituicao(inv.instituicao || "");
    setEditTaxaJuros(inv.taxa_juros ? String(inv.taxa_juros) : "");
    setEditSaldoInicial(inv.saldo_inicial != null ? String(inv.saldo_inicial) : "0");
    setEditDataInicio(inv.data_inicio || "");
    setEditDataVencimento(inv.data_vencimento || "");
    setEditStatus(inv.status || "ativo");
    setShowEditInvestment(true);
  };

  const updateInvestment = useMutation({
    mutationFn: async () => {
      if (!editingInvestment) return;
      const { error } = await supabase
        .from("company_investments")
        .update({
           nome: editNome,
           tipo: editTipo,
           instituicao: editInstituicao || null,
           taxa_juros: editTaxaJuros ? parseFloat(editTaxaJuros) : null,
           saldo_inicial: editSaldoInicial ? parseFloat(editSaldoInicial) : 0,
           data_inicio: editDataInicio,
           data_vencimento: editDataVencimento || null,
           status: editStatus,
        })
        .eq("id", editingInvestment.id);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["company-investments"] });
      setShowEditInvestment(false);
      setEditingInvestment(null);
      toast.success("Investimento atualizado!");
    },
    onError: () => toast.error("Erro ao atualizar investimento"),
  });

  const resetInvestmentForm = () => {
    setNome(""); setTipo("outro"); setSaldoInicial(""); setSaldoFinal(""); setTaxaJuros("");
    setInstituicao(""); setDataInicio(format(new Date(), "yyyy-MM-dd")); setDataVencimento("");
    setDataAtual(format(new Date(), "yyyy-MM-dd"));
  };

  const resetMovForm = () => {
    setMovTipo("aporte"); setMovValor(""); setMovData(format(new Date(), "yyyy-MM-dd")); setMovObs("");
  };

  // Total Investido = capital aportado (saldo_inicial + aportes - resgates), sem incluir rendimentos
  const totalInvestido = investments.reduce((s, i) => s + getCapitalInvestido(i), 0);
  const totalRendimento = investments.reduce((s, i) => s + getRealRendimento(i.id), 0);
  // Saldo total atual (capital + rendimento acumulado)
  const totalSaldoAtual = investments.reduce((s, i) => s + getBalance(i), 0);

  const [aporteMensal, setAporteMensal] = useState(() => {
    if (companyId) return localStorage.getItem(`aporte_mensal_${companyId}`) || "";
    return "";
  });

  // Configuração: quais investimentos são considerados como fonte de "aporte" para a média.
  // Vazio/null => considera todos.
  const [aporteSourceIds, setAporteSourceIds] = useState<string[]>(() => {
    if (!companyId) return [];
    try {
      const raw = localStorage.getItem(`aporte_sources_${companyId}`);
      return raw ? JSON.parse(raw) : [];
    } catch { return []; }
  });
  const isAporteSource = useCallback((invId: string) => {
    if (!aporteSourceIds || aporteSourceIds.length === 0) return true;
    return aporteSourceIds.includes(invId);
  }, [aporteSourceIds]);
  const toggleAporteSource = (invId: string) => {
    setAporteSourceIds(prev => {
      const next = prev.includes(invId) ? prev.filter(x => x !== invId) : [...prev, invId];
      if (companyId) localStorage.setItem(`aporte_sources_${companyId}`, JSON.stringify(next));
      return next;
    });
  };

  // Mês inicial (yyyy-MM) a partir do qual os aportes são considerados. Vazio => desde o início do ano.
  const [aporteFromMonth, setAporteFromMonth] = useState<string>(() => {
    if (!companyId) return "";
    return localStorage.getItem(`aporte_from_month_${companyId}`) || "";
  });
  const updateAporteFromMonth = (v: string) => {
    setAporteFromMonth(v);
    if (companyId) {
      if (v) localStorage.setItem(`aporte_from_month_${companyId}`, v);
      else localStorage.removeItem(`aporte_from_month_${companyId}`);
    }
  };

  const [showAporteList, setShowAporteList] = useState(false);
  const [excludedAporteIds, setExcludedAporteIds] = useState<Set<string>>(() => {
    try {
      const raw = localStorage.getItem(`aporte_excluded_${companyId}`);
      return new Set(raw ? JSON.parse(raw) : []);
    } catch { return new Set(); }
  });
  const toggleExcludedAporte = (id: string) => {
    setExcludedAporteIds(prev => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id); else next.add(id);
      try { localStorage.setItem(`aporte_excluded_${companyId}`, JSON.stringify(Array.from(next))); } catch {}
      return next;
    });
  };

  // Recarrega config ao trocar de empresa (o initializer do useState só roda uma vez).
  useEffect(() => {
    if (!companyId) return;
    try {
      const rawSources = localStorage.getItem(`aporte_sources_${companyId}`);
      setAporteSourceIds(rawSources ? JSON.parse(rawSources) : []);
    } catch { setAporteSourceIds([]); }
    setAporteFromMonth(localStorage.getItem(`aporte_from_month_${companyId}`) || "");
    try {
      const rawEx = localStorage.getItem(`aporte_excluded_${companyId}`);
      setExcludedAporteIds(new Set(rawEx ? JSON.parse(rawEx) : []));
    } catch { setExcludedAporteIds(new Set()); }
  }, [companyId]);

  const mediaRendimentoMes = useMemo(() => {
    if (investments.length === 0 || allMovements.length === 0) return 0;
    const hoje = new Date();
    const currentYear = hoje.getFullYear();
    const currentMonth = hoje.getMonth();
    // Only count closed months (before the current month)
    const monthTotals = new Map<string, number>();
    investments.forEach(inv => {
      const invMovs = allMovements.filter(m => m.investment_id === inv.id && m.tipo === "rendimento");
      invMovs.forEach(m => {
        const d = new Date(m.data_movimento + "T12:00:00");
        if (d.getFullYear() === currentYear && d.getMonth() < currentMonth) {
          const key = `${d.getFullYear()}-${d.getMonth()}`;
          monthTotals.set(key, (monthTotals.get(key) || 0) + Number(m.valor));
        }
      });
    });
    if (monthTotals.size === 0) return 0;
    const totalYield = Array.from(monthTotals.values()).reduce((s, v) => s + v, 0);
    return totalYield / monthTotals.size;
  }, [investments, allMovements]);

  const mediaRendimentoDia = useMemo(() => {
    if (investments.length === 0 || allMovements.length === 0) return 0;
    const hoje = new Date();
    const ano = hoje.getFullYear();
    const mes = hoje.getMonth();
    // Total yield in the current month
    let totalYield = 0;
    investments.forEach(inv => {
      allMovements
        .filter(m => m.investment_id === inv.id && m.tipo === "rendimento")
        .forEach(m => {
          const d = new Date(m.data_movimento + "T12:00:00");
          if (d.getFullYear() === ano && d.getMonth() === mes) {
            totalYield += Number(m.valor);
          }
        });
    });
    if (totalYield === 0) return 0;
    // Count business days from 1st of month until today
    let businessDays = 0;
    for (let d = 1; d <= hoje.getDate(); d++) {
      const day = new Date(ano, mes, d).getDay();
      if (day !== 0 && day !== 6) businessDays++;
    }
    return businessDays > 0 ? totalYield / businessDays : 0;
  }, [investments, allMovements]);

  const provisaoMes = useMemo(() => {
    if (mediaRendimentoDia === 0) return 0;
    const hoje = new Date();
    const ano = hoje.getFullYear();
    const mes = hoje.getMonth();
    const ultimoDia = new Date(ano, mes + 1, 0).getDate();
    let totalDiasUteis = 0;
    for (let d = 1; d <= ultimoDia; d++) {
      const day = new Date(ano, mes, d).getDay();
      if (day !== 0 && day !== 6) totalDiasUteis++;
    }
    return mediaRendimentoDia * totalDiasUteis;
  }, [mediaRendimentoDia]);

  const provisaoAno = useMemo(() => {
    if (mediaRendimentoMes === 0) return 0;
    return mediaRendimentoMes * 12;
  }, [mediaRendimentoMes]);

  const provisaoCurveData = useMemo(() => {
    const meses = ["Jan","Fev","Mar","Abr","Mai","Jun","Jul","Ago","Set","Out","Nov","Dez"];
    const hoje = new Date();
    const currentYear = hoje.getFullYear();
    const currentMonth = hoje.getMonth();
    // Calculate actual yield per month
    const realPorMes = new Array(12).fill(0);
    investments.forEach(inv => {
      allMovements
        .filter(m => m.investment_id === inv.id && m.tipo === "rendimento")
        .forEach(m => {
          const d = new Date(m.data_movimento + "T12:00:00");
          if (d.getFullYear() === currentYear) {
            realPorMes[d.getMonth()] += Number(m.valor);
          }
        });
    });
    let acumReal = 0;
    let acumProvMes = 0;
    const provMensal = mediaRendimentoMes > 0 ? mediaRendimentoMes : (provisaoMes > 0 ? provisaoMes : 0);
    return meses.map((mes, i) => {
      if (i <= currentMonth) {
        acumReal += realPorMes[i];
      }
      acumProvMes += provMensal;
      return {
        mes,
        real: i <= currentMonth ? Math.round(acumReal * 100) / 100 : null,
        provisao: Math.round(acumProvMes * 100) / 100,
      };
    });
  }, [investments, allMovements, mediaRendimentoMes, provisaoMes]);

  const provisaoTotalFimAno = useMemo(() => {
    const hoje = new Date();
    const mesAtual = hoje.getMonth(); // 0-indexed
    const mesesRestantes = 11 - mesAtual; // months after current (current month handled by provisaoMes)
    const aporteNum = Number(aporteMensal) || 0;
    // Saldo atual + previsão do rendimento do mês + aporte médio; próximos meses repetem média + aporte.
    return totalSaldoAtual + provisaoMes + aporteNum + (mesesRestantes * (mediaRendimentoMes + aporteNum));
  }, [totalSaldoAtual, mediaRendimentoMes, aporteMensal, provisaoMes]);

  // Monthly yield breakdown (rendimento by month across all investments)
  const MONTH_NAMES = ["JANEIRO", "FEVEREIRO", "MARÇO", "ABRIL", "MAIO", "JUNHO", "JULHO", "AGOSTO", "SETEMBRO", "OUTUBRO", "NOVEMBRO", "DEZEMBRO"];
  const [yieldYear, setYieldYear] = useState(new Date().getFullYear());

  const monthlyYieldData = useMemo(() => {
    const result = MONTH_NAMES.map((name, i) => ({ name, month: i, value: 0 }));
    allMovements
      .filter(m => m.tipo === "rendimento")
      .forEach(m => {
        const d = new Date(m.data_movimento + "T12:00:00");
        if (d.getFullYear() === yieldYear) {
          result[d.getMonth()].value += Number(m.valor);
        }
      });
    return result;
  }, [allMovements, yieldYear]);

  // Média dos aportes considerados (valores marcados na lista, sem diluir por meses zerados)
  const mediaAporteMes = useMemo(() => {
    const currentYear = new Date().getFullYear();
    const currentMonth = new Date().getMonth();
    let startMonth = 0;
    if (aporteFromMonth) {
      const [fy, fm] = aporteFromMonth.split("-").map(Number);
      if (fy === currentYear) startMonth = Math.max(0, (fm || 1) - 1);
      else if (fy > currentYear) startMonth = 12; // futuro: nada a considerar
    }

    const consideredAportes = allMovements.filter((m: any) => {
      if (m.tipo !== "aporte") return false;
      if (!isAporteSource(m.investment_id)) return false;
      if (excludedAporteIds.has(m.id)) return false;
      const d = new Date(m.data_movimento + "T12:00:00");
      if (d.getFullYear() !== currentYear) return false;
      const mo = d.getMonth();
      return mo >= startMonth && mo < currentMonth;
    });

    if (consideredAportes.length === 0) return 0;
    const somaPorMes = new Map<number, number>();
    consideredAportes.forEach((m: any) => {
      const mo = new Date(m.data_movimento + "T12:00:00").getMonth();
      somaPorMes.set(mo, (somaPorMes.get(mo) || 0) + Math.abs(Number(m.valor)));
    });
    const mesesComAporte = Array.from(somaPorMes.values()).filter(v => v > 0);
    if (mesesComAporte.length === 0) return 0;
    const soma = mesesComAporte.reduce((s, v) => s + v, 0);
    return soma / mesesComAporte.length;
  }, [allMovements, isAporteSource, aporteFromMonth, excludedAporteIds]);

  // Aporte Mensal: por padrão, segue a Média de Aporte (usuário pode sobrescrever)
  useEffect(() => {
    if (!companyId) return;
    const edited = localStorage.getItem(`aporte_mensal_${companyId}_edited`) === "1";
    if (!edited && mediaAporteMes > 0) {
      const v = String(Math.round(mediaAporteMes * 100) / 100);
      setAporteMensal(v);
      localStorage.setItem(`aporte_mensal_${companyId}`, v);
    }
  }, [companyId, mediaAporteMes]);

  // Movimentos considerados no cálculo da média (para exibição em lista)
  const mediaAporteMovements = useMemo(() => {
    const currentYear = new Date().getFullYear();
    const currentMonth = new Date().getMonth();
    let startMonth = 0;
    if (aporteFromMonth) {
      const [fy, fm] = aporteFromMonth.split("-").map(Number);
      if (fy === currentYear) startMonth = Math.max(0, (fm || 1) - 1);
      else if (fy > currentYear) startMonth = 12;
    }
    const invMap = new Map(investments.map((i: any) => [i.id, i.nome || i.tipo]));
    return allMovements
      .filter((m: any) => {
        if (m.tipo !== "aporte") return false;
        if (!isAporteSource(m.investment_id)) return false;
        const d = new Date(m.data_movimento + "T12:00:00");
        if (d.getFullYear() !== currentYear) return false;
        const mo = d.getMonth();
        return mo >= startMonth && mo < currentMonth;
      })
      .map((m: any) => ({
        ...m,
        valorAbs: Math.abs(Number(m.valor)),
        investmentName: invMap.get(m.investment_id) || "—",
      }))
      .sort((a: any, b: any) => a.data_movimento.localeCompare(b.data_movimento));
  }, [allMovements, isAporteSource, aporteFromMonth, investments]);

  // Médias mensais + progressão acumulada (ano corrente) — previsão composta pelos aportes médios
  const mediasProgressaoData = useMemo(() => {
    const meses = ["Jan","Fev","Mar","Abr","Mai","Jun","Jul","Ago","Set","Out","Nov","Dez"];
    const currentYear = new Date().getFullYear();
    const currentMonth = new Date().getMonth();
    const porMes = new Array(12).fill(0);
    allMovements
      .filter(m => m.tipo === "rendimento")
      .forEach(m => {
        const d = new Date(m.data_movimento + "T12:00:00");
        if (d.getFullYear() === currentYear) porMes[d.getMonth()] += Number(m.valor);
      });
    const taxaMes = totalSaldoAtual > 0 && mediaRendimentoMes > 0
      ? mediaRendimentoMes / totalSaldoAtual
      : 0;
    // Saldo (fechado) até o fim de um mês, para calcular a previsão daquele mês
    const saldoFechadoAteMes = (monthIndex: number) => {
      if (monthIndex < 0) return 0;
      const monthEnd = format(new Date(currentYear, monthIndex + 1, 0), "yyyy-MM-dd");
      return investments.reduce((total: number, inv: any) => {
        const startDate = String(inv.data_inicio || inv.created_at || monthEnd).slice(0, 10);
        if (startDate > monthEnd) return total;
        const movs = allMovements.filter((mov: any) => (
          mov.investment_id === inv.id && String(mov.data_movimento || "") <= monthEnd
        ));
        return total + calculateInvestmentBalanceFromHistory(Number(inv.saldo_inicial || 0), movs);
      }, 0);
    };
    let baseProj = totalSaldoAtual;
    let acumPrev = 0;
    let acum = 0;
    let somaMeses = 0;
    let contMeses = 0;
    return meses.map((mes, i) => {
      const isPastOrCurrent = i <= currentMonth;
      const rend = isPastOrCurrent ? porMes[i] : null;
      if (isPastOrCurrent) {
        acum += porMes[i];
        somaMeses += porMes[i];
        contMeses += 1;
      }
      let previsaoMensal: number;
      if (i < currentMonth) {
        // Previsão daquele mês = saldo no fim do mês anterior * taxa média
        const saldoInicioMes = saldoFechadoAteMes(i - 1);
        previsaoMensal = taxaMes > 0 ? saldoInicioMes * taxaMes : provisaoMes;
      } else if (i === currentMonth) {
        previsaoMensal = provisaoMes;
      } else {
        baseProj += mediaAporteMes;
        previsaoMensal = taxaMes > 0 ? baseProj * taxaMes : provisaoMes;
        baseProj += previsaoMensal;
      }
      acumPrev += previsaoMensal;
      const media = contMeses > 0 && isPastOrCurrent ? somaMeses / contMeses : null;
      const mediaProjecao = !isPastOrCurrent && contMeses > 0 ? somaMeses / contMeses : (i === currentMonth && media !== null ? media : null);
      return {
        mes,
        rendimento: rend !== null ? Math.round(rend * 100) / 100 : null,
        media: media !== null ? Math.round(media * 100) / 100 : null,
        mediaProjecao: mediaProjecao !== null ? Math.round(mediaProjecao * 100) / 100 : null,
        acumulado: isPastOrCurrent ? Math.round(acum * 100) / 100 : null,
        previsao: Math.round(acumPrev * 100) / 100,
        previsaoMensal: Math.round(previsaoMensal * 100) / 100,
      };
    });
  }, [allMovements, provisaoMes, mediaAporteMes, totalSaldoAtual, mediaRendimentoMes, investments]);


  // Saldos fechados do ano corrente + saldo atual total + previsão dos próximos meses
  const faturamentoMensalData = useMemo(() => {
    const meses = ["Jan","Fev","Mar","Abr","Mai","Jun","Jul","Ago","Set","Out","Nov","Dez"];
    const now = new Date();
    const currentMonth = now.getMonth();
    const aporteInformado = String(aporteMensal).trim();
    const aporteNum = aporteInformado !== "" && Number.isFinite(Number(aporteInformado))
      ? Number(aporteInformado)
      : mediaAporteMes;
    const rendimentoMesAtual = provisaoMes > 0 ? provisaoMes : mediaRendimentoMes;
    const rendimentoMesFuturo = mediaRendimentoMes > 0 ? mediaRendimentoMes : rendimentoMesAtual;
    const saldoFechadoAteMes = (monthIndex: number) => {
      const monthEnd = format(new Date(currentYearForInvestmentChart, monthIndex + 1, 0), "yyyy-MM-dd");

      return investments.reduce((total, inv: any) => {
        const startDate = String(inv.data_inicio || inv.created_at || monthEnd).slice(0, 10);
        if (startDate > monthEnd) return total;

        const movimentosAteMes = allMovements.filter((mov: any) => (
          mov.investment_id === inv.id && String(mov.data_movimento || "") <= monthEnd
        ));

        return total + calculateInvestmentBalanceFromHistory(Number(inv.saldo_inicial || 0), movimentosAteMes);
      }, 0);
    };

    let saldoAcum = totalSaldoAtual;

    return meses.map((mes, i) => {
      if (i < currentMonth) {
        const saldoFechado = saldoFechadoAteMes(i);
        return {
          mes,
          saldoFechado: Math.round(saldoFechado * 100) / 100,
          saldoAtual: null,
          previsaoSaldo: null,
        };
      }

      if (i === currentMonth) {
        saldoAcum = totalSaldoAtual + rendimentoMesAtual + aporteNum;
        return {
          mes,
          saldoFechado: null,
          saldoAtual: Math.round(totalSaldoAtual * 100) / 100,
          previsaoSaldo: Math.round(saldoAcum * 100) / 100,
        };
      }

      // Meses futuros: previsão anterior + previsão do rendimento do mês + aporte médio.
      saldoAcum = saldoAcum + rendimentoMesFuturo + aporteNum;
      return {
        mes,
        saldoFechado: null,
        saldoAtual: null,
        previsaoSaldo: Math.round(saldoAcum * 100) / 100,
      };
    });
  }, [allMovements, investments, currentYearForInvestmentChart, totalSaldoAtual, provisaoMes, mediaRendimentoMes, aporteMensal, mediaAporteMes]);



  // Aportes mensais + média (ano corrente)
  const aportesMensaisData = useMemo(() => {
    const meses = ["Jan","Fev","Mar","Abr","Mai","Jun","Jul","Ago","Set","Out","Nov","Dez"];
    const currentYear = new Date().getFullYear();
    const currentMonth = new Date().getMonth();
    const porMes = new Array(12).fill(0);
    const qtdPorMes = new Array(12).fill(0);
    allMovements
      .filter((m: any) => m.tipo === "aporte" && isAporteSource(m.investment_id) && !excludedAporteIds.has(m.id))
      .forEach((m: any) => {
        const d = new Date(m.data_movimento + "T12:00:00");
        if (d.getFullYear() === currentYear) {
          porMes[d.getMonth()] += Math.abs(Number(m.valor));
          qtdPorMes[d.getMonth()] += 1;
        }
      });
    let startMonth = 0;
    if (aporteFromMonth) {
      const [fy, fm] = aporteFromMonth.split("-").map(Number);
      if (fy === currentYear) startMonth = Math.max(0, (fm || 1) - 1);
      else if (fy > currentYear) startMonth = 12;
    }
    let soma = 0;
    let mesesComAporte = 0;
    let acum = 0;
    return meses.map((mes, i) => {
      const isPastOrCurrent = i <= currentMonth;
      const isCounted = isPastOrCurrent && i >= startMonth;
      const val = isCounted ? porMes[i] : null;
      if (isCounted) {
        soma += porMes[i];
        if (porMes[i] > 0) mesesComAporte += 1;
        acum += porMes[i];
      }
      const media = isCounted && mesesComAporte > 0 ? soma / mesesComAporte : null;
      return {
        mes,
        aporte: val !== null ? Math.round(val * 100) / 100 : null,
        media: media !== null ? Math.round(media * 100) / 100 : null,
        acumulado: isCounted ? Math.round(acum * 100) / 100 : null,
      };
    });
  }, [allMovements, isAporteSource, aporteFromMonth, excludedAporteIds]);


  const copyValue = (value: string) => {
    navigator.clipboard.writeText(value).then(() => {
      toast.success("Valor copiado!");
    }).catch(() => {
      toast.error("Erro ao copiar");
    });
  };

  if (!companyId) return null;

  return (
    <div className="space-y-6">
      {/* KPIs - no borders */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
        <div className="p-4">
          <div className="flex items-center gap-2 mb-1">
            <Landmark className={cn("h-4 w-4", isDark ? "text-blue-400" : "text-blue-600")} />
            <span className={cn("text-sm", theme.textSecondary)}>Total Investido</span>
            <button
              onClick={() => copyValue(formatCurrency(totalInvestido))}
              className="ml-auto text-muted-foreground hover:text-foreground transition-colors"
              title="Copiar valor"
            >
              <Copy className="h-3.5 w-3.5" />
            </button>
          </div>
          <p className={cn("text-lg font-bold", isDark ? "text-blue-400" : "text-blue-600")}>
            {formatCurrency(totalInvestido)}
          </p>
          <p className={cn("text-[10px] mt-0.5", theme.textSecondary)}>Capital aportado (sem rendimentos)</p>
        </div>
        <div className="p-4">
          <div className="flex items-center gap-2 mb-1">
            <TrendingUp className={cn("h-4 w-4", totalRendimento >= 0 ? "text-green-500" : "text-red-500")} />
            <span className={cn("text-sm", theme.textSecondary)}>Rendimento</span>
            <button
              onClick={() => copyValue(formatCurrency(totalRendimento))}
              className="ml-auto text-muted-foreground hover:text-foreground transition-colors"
              title="Copiar valor"
            >
              <Copy className="h-3.5 w-3.5" />
            </button>
          </div>
          <p className={cn("text-lg font-bold", totalRendimento >= 0 ? "text-green-500" : "text-red-500")}>
            {formatCurrency(totalRendimento)}
          </p>
          <p className={cn("text-[10px] mt-0.5", theme.textSecondary)}>
            {totalInvestido > 0 ? `${((totalRendimento / totalInvestido) * 100).toFixed(2)}% sobre capital` : "—"}
          </p>
        </div>
        <div className="p-4">
          <div className="flex items-center gap-2 mb-1">
            <Wallet className={cn("h-4 w-4", isDark ? "text-emerald-400" : "text-emerald-600")} />
            <span className={cn("text-sm", theme.textSecondary)}>Saldo Atual</span>
            <button
              onClick={() => copyValue(formatCurrency(totalSaldoAtual))}
              className="ml-auto text-muted-foreground hover:text-foreground transition-colors"
              title="Copiar valor"
            >
              <Copy className="h-3.5 w-3.5" />
            </button>
          </div>
          <p className={cn("text-lg font-bold", isDark ? "text-emerald-400" : "text-emerald-600")}>
            {formatCurrency(totalSaldoAtual)}
          </p>
          <p className={cn("text-[10px] mt-0.5", theme.textSecondary)}>Capital + Rendimento</p>
        </div>
        <div className="p-4">
          <div className="flex items-center gap-2 mb-1">
            <BarChart3 className={cn("h-4 w-4", isDark ? "text-amber-400" : "text-amber-600")} />
            <span className={cn("text-sm", theme.textSecondary)}>Média/Mês</span>
            <button
              onClick={() => copyValue(formatCurrency(mediaRendimentoMes))}
              className="ml-auto text-muted-foreground hover:text-foreground transition-colors"
              title="Copiar valor"
            >
              <Copy className="h-3.5 w-3.5" />
            </button>
          </div>
          <p className={cn("text-lg font-bold", mediaRendimentoMes >= 0 ? (isDark ? "text-amber-400" : "text-amber-600") : "text-red-500")}>
            {formatCurrency(mediaRendimentoMes)}
          </p>
        </div>
        <div className="p-4">
          <div className="flex items-center gap-2 mb-1">
            <TrendingUp className={cn("h-4 w-4", isDark ? "text-cyan-400" : "text-cyan-600")} />
            <span className={cn("text-sm", theme.textSecondary)}>Média/Dia</span>
            <button
              onClick={() => copyValue(formatCurrency(mediaRendimentoDia))}
              className="ml-auto text-muted-foreground hover:text-foreground transition-colors"
              title="Copiar valor"
            >
              <Copy className="h-3.5 w-3.5" />
            </button>
          </div>
          <p className={cn("text-lg font-bold", mediaRendimentoDia >= 0 ? (isDark ? "text-cyan-400" : "text-cyan-600") : "text-red-500")}>
            {formatCurrency(mediaRendimentoDia)}
          </p>
        </div>
        <div className="p-4">
          <div className="flex items-center gap-2 mb-1">
            <BarChart3 className={cn("h-4 w-4", isDark ? "text-emerald-400" : "text-emerald-600")} />
            <span className={cn("text-sm", theme.textSecondary)}>Previsão Mês</span>
            <button
              onClick={() => copyValue(formatCurrency(provisaoMes))}
              className="ml-auto text-muted-foreground hover:text-foreground transition-colors"
              title="Copiar valor"
            >
              <Copy className="h-3.5 w-3.5" />
            </button>
          </div>
          <p className={cn("text-lg font-bold", provisaoMes >= 0 ? (isDark ? "text-emerald-400" : "text-emerald-600") : "text-red-500")}>
            {formatCurrency(provisaoMes)}
          </p>
        </div>
        <div className="p-4">
          <div className="flex items-center gap-2 mb-1">
            <TrendingUp className={cn("h-4 w-4", isDark ? "text-indigo-400" : "text-indigo-600")} />
            <span className={cn("text-sm", theme.textSecondary)}>Previsão Ano</span>
            <button
              onClick={() => copyValue(formatCurrency(provisaoAno))}
              className="ml-auto text-muted-foreground hover:text-foreground transition-colors"
              title="Copiar valor"
            >
              <Copy className="h-3.5 w-3.5" />
            </button>
          </div>
          <p className={cn("text-lg font-bold", provisaoAno >= 0 ? (isDark ? "text-indigo-400" : "text-indigo-600") : "text-red-500")}>
            {formatCurrency(provisaoAno)}
          </p>
        </div>
        <div className="p-4">
          <div className="flex items-center gap-2 mb-1">
            <Wallet className={cn("h-4 w-4", isDark ? "text-purple-400" : "text-purple-600")} />
            <span className={cn("text-sm", theme.textSecondary)}>Investimentos Ativos</span>
          </div>
          <p className={cn("text-lg font-bold", theme.textPrimary)}>
            {investments.filter(i => i.status === "ativo").length}
          </p>
        </div>
        <div className="p-4">
          <div className="flex items-center gap-2 mb-1">
            <Landmark className={cn("h-4 w-4", isDark ? "text-orange-400" : "text-orange-600")} />
            <span className={cn("text-sm", theme.textSecondary)}>Aporte Mensal</span>
          </div>
          <Input
            type="number"
            min="0"
            step="0.01"
            placeholder="0,00"
            value={aporteMensal}
            onChange={(e) => {
              const v = e.target.value;
              setAporteMensal(v);
              if (companyId) {
                localStorage.setItem(`aporte_mensal_${companyId}`, v);
                localStorage.setItem(`aporte_mensal_${companyId}_edited`, "1");
              }
            }}
            className="h-8 text-sm font-bold w-full"
          />

        </div>
        <div className="p-4">
          <div className="flex items-center gap-2 mb-1">
            <BarChart3 className={cn("h-4 w-4", isDark ? "text-cyan-400" : "text-cyan-600")} />
            <span className={cn("text-sm", theme.textSecondary)}>Média Aporte</span>
            <Popover>
              <PopoverTrigger asChild>
                <button
                  className="ml-auto text-muted-foreground hover:text-foreground transition-colors"
                  title="Configurar fontes de aporte"
                >
                  <Settings2 className="h-3.5 w-3.5" />
                </button>
              </PopoverTrigger>
              <PopoverContent className="w-72 p-3" align="end">
                <div className="space-y-2">
                  <div className="text-xs font-semibold">Fontes consideradas como aporte</div>
                  <p className="text-[11px] text-muted-foreground">
                    Selecione os investimentos cujos aportes devem entrar no cálculo da média. Se nenhum for marcado, todos serão considerados.
                  </p>
                  <div className="max-h-56 overflow-y-auto space-y-1.5 pt-1">
                    {investments.length === 0 && (
                      <div className="text-xs text-muted-foreground">Nenhum investimento cadastrado.</div>
                    )}
                    {investments.map((inv) => {
                      const checked = aporteSourceIds.length === 0 || aporteSourceIds.includes(inv.id);
                      return (
                        <label key={inv.id} className="flex items-center gap-2 text-xs cursor-pointer">
                          <Checkbox
                            checked={aporteSourceIds.includes(inv.id)}
                            onCheckedChange={() => toggleAporteSource(inv.id)}
                          />
                          <span className="truncate">{inv.nome || inv.tipo}</span>
                        </label>
                      );
                    })}
                  </div>
                  <div className="pt-2 border-t">
                    <div className="text-xs font-semibold mb-1">Considerar aportes a partir de</div>
                    <Input
                      type="month"
                      value={aporteFromMonth}
                      onChange={(e) => updateAporteFromMonth(e.target.value)}
                      className="h-8 text-xs"
                    />
                    {aporteFromMonth && (
                      <Button
                        variant="ghost"
                        size="sm"
                        className="h-7 text-xs w-full mt-1"
                        onClick={() => updateAporteFromMonth("")}
                      >
                        Limpar mês inicial
                      </Button>
                    )}
                  </div>
                  {aporteSourceIds.length > 0 && (
                    <Button
                      variant="ghost"
                      size="sm"
                      className="h-7 text-xs w-full"
                      onClick={() => {
                        setAporteSourceIds([]);
                        if (companyId) localStorage.removeItem(`aporte_sources_${companyId}`);
                      }}
                    >
                      Limpar (usar todos)
                    </Button>
                  )}
                </div>
              </PopoverContent>
            </Popover>
            <button
              onClick={() => copyValue(formatCurrency(mediaAporteMes))}
              className="text-muted-foreground hover:text-foreground transition-colors"
              title="Copiar valor"
            >
              <Copy className="h-3.5 w-3.5" />
            </button>
          </div>
          <button
            onClick={() => setShowAporteList(true)}
            className={cn("text-lg font-bold hover:underline text-left", isDark ? "text-cyan-400" : "text-cyan-600")}
            title="Ver aportes considerados"
          >
            {formatCurrency(mediaAporteMes)}
          </button>
          <p className={cn("text-[10px] mt-0.5", theme.textSecondary)}>
            {aporteSourceIds.length > 0
              ? `Média com base em ${aporteSourceIds.length} fonte(s) selecionada(s)`
              : "Média dos aportes considerados no ano"}
          </p>
        </div>
        <div className="p-4">
          <div className="flex items-center gap-2 mb-1">
            <Landmark className={cn("h-4 w-4", isDark ? "text-rose-400" : "text-rose-600")} />
            <span className={cn("text-sm", theme.textSecondary)}>Previsão Fim Ano</span>
            <button
              onClick={() => copyValue(formatCurrency(provisaoTotalFimAno))}
              className="ml-auto text-muted-foreground hover:text-foreground transition-colors"
              title="Copiar valor"
            >
              <Copy className="h-3.5 w-3.5" />
            </button>
          </div>
          <p className={cn("text-lg font-bold", isDark ? "text-rose-400" : "text-rose-600")}>
            {formatCurrency(provisaoTotalFimAno)}
          </p>
        </div>
      </div>

      <Tabs defaultValue="investimentos">
        <TabsList className={cn("inline-flex gap-1 bg-transparent h-auto p-0 mb-3")}>
          <TabsTrigger
            value="investimentos"
            className={cn(
              "relative flex items-center gap-2 rounded-none px-3 py-2 transition-all",
              "data-[state=active]:shadow-none data-[state=active]:bg-transparent",
              isDark
                ? "text-slate-400 hover:text-white data-[state=active]:text-white"
                : "text-slate-500 hover:text-foreground data-[state=active]:text-foreground"
            )}
          >
            <Landmark className="h-4 w-4" />
            <span className="text-xs font-medium">Investimentos</span>
            <span className={cn("absolute bottom-0 left-1/2 -translate-x-1/2 h-0.5 w-3/4 rounded-none transition-opacity", isDark ? "bg-[#5b9bd5]" : "bg-foreground", "opacity-0 data-[state=active]:opacity-100")} />
          </TabsTrigger>
          <TabsTrigger
            value="analise"
            className={cn(
              "relative flex items-center gap-2 rounded-none px-3 py-2 transition-all",
              "data-[state=active]:shadow-none data-[state=active]:bg-transparent",
              isDark
                ? "text-slate-400 hover:text-white data-[state=active]:text-white"
                : "text-slate-500 hover:text-foreground data-[state=active]:text-foreground"
            )}
          >
            <BarChart3 className="h-4 w-4" />
            <span className="text-xs font-medium">Análise</span>
            <span className={cn("absolute bottom-0 left-1/2 -translate-x-1/2 h-0.5 w-3/4 rounded-none transition-opacity", isDark ? "bg-[#5b9bd5]" : "bg-foreground", "opacity-0 data-[state=active]:opacity-100")} />
          </TabsTrigger>
        </TabsList>

        <TabsContent value="investimentos" className="mt-0 space-y-4">
          {/* Add button */}
          <div className="flex justify-end">
            <Button size="sm" onClick={() => setShowNewInvestment(true)}>
              <Plus className="h-4 w-4 mr-1" /> Novo Investimento
            </Button>
          </div>

      {/* Investment list - no borders */}
      {isLoading ? (
        <p className={cn("text-sm text-center py-8", theme.textSecondary)}>Carregando...</p>
      ) : investments.length === 0 ? (
        <p className={cn("text-sm text-center py-8", theme.textSecondary)}>
          Nenhum investimento cadastrado. Clique em "Novo Investimento" para começar.
        </p>
      ) : (
        <div className="space-y-1">
          {investments.map((inv) => {
            const isExpanded = expandedId === inv.id;
            const rendimento = getRealRendimento(inv.id);
            const computedBal = getBalance(inv);
            const rendimentoPct = Number(inv.saldo_inicial) > 0 ? (rendimento / Number(inv.saldo_inicial)) * 100 : 0;
            const displayedMovements = movements.length > 0 ? movements : getInitialHistoryFallback(inv);

            // % ao mês / ao ano com base nos rendimentos reais lançados
            const rendMovs = allMovements.filter((m: any) => m.investment_id === inv.id && m.tipo === "rendimento");
            const totalRend = rendMovs.reduce((s: number, m: any) => s + Number(m.valor), 0);
            const baseCalc = Number(inv.saldo_inicial) > 0
              ? Number(inv.saldo_inicial)
              : Math.max(computedBal - totalRend, 0);
            const dataInicioStr = String(inv.data_inicio || inv.created_at || "").slice(0, 10);
            let mesesAtivo = 1;
            if (dataInicioStr) {
              const di = new Date(dataInicioStr + "T12:00:00");
              const now = new Date();
              mesesAtivo = Math.max(1, (now.getFullYear() - di.getFullYear()) * 12 + (now.getMonth() - di.getMonth()) + 1);
            }
            const pctMes = baseCalc > 0 && totalRend > 0 ? (totalRend / baseCalc) / mesesAtivo * 100 : 0;
            const pctAno = (Math.pow(1 + pctMes / 100, 12) - 1) * 100;

            return (
              <div key={inv.id} className="overflow-hidden">
                <div
                  className="flex items-center justify-between p-4 cursor-pointer transition-colors"
                  onClick={() => setExpandedId(isExpanded ? null : inv.id)}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className={cn(
                      "w-10 h-10 rounded-none flex items-center justify-center shrink-0",
                      isDark ? "bg-blue-500/20" : "bg-blue-100"
                    )}>
                      <Landmark className={cn("h-5 w-5", isDark ? "text-blue-400" : "text-blue-600")} />
                    </div>
                    <div className="min-w-0">
                      <p className={cn("text-sm font-semibold truncate", theme.textPrimary)}>{inv.nome}</p>
                      <p className={cn("text-xs", theme.textSecondary)}>
                        {getTipoLabel(inv.tipo)} {inv.instituicao ? `· ${inv.instituicao}` : ""}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-4 shrink-0">
                    <div className="text-right">
                      <p className={cn("text-sm font-bold", theme.textPrimary)}>{formatCurrency(computedBal)}</p>
                      <p className={cn("text-xs", rendimento >= 0 ? "text-green-500" : "text-red-500")}>
                        {rendimento >= 0 ? "+" : ""}{formatCurrency(rendimento)} ({rendimentoPct.toFixed(1)}%)
                      </p>
                      <p className={cn("text-[10px]", theme.textSecondary)}>
                        {pctMes.toFixed(2)}% a.m. · {pctAno.toFixed(2)}% a.a.
                      </p>
                    </div>
                    {isExpanded ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
                  </div>
                </div>


                {isExpanded && (
                  <div className="px-4 pb-4 space-y-4">
                    <div className="space-y-3">
                      <div className="grid grid-cols-2 gap-3 text-xs">
                        <div>
                          <span className={theme.textSecondary}>Saldo Inicial</span>
                          <p className={cn("font-medium", theme.textPrimary)}>{formatCurrency(Number(inv.saldo_inicial))}</p>
                        </div>
                        <div>
                          <span className={theme.textSecondary}>Taxa de Juros</span>
                          <p className={cn("font-medium", theme.textPrimary)}>{inv.taxa_juros ? `${inv.taxa_juros}% a.a.` : "—"}</p>
                        </div>
                        <div>
                          <span className={theme.textSecondary}>Início</span>
                          <p className={cn("font-medium", theme.textPrimary)}>
                            {format(new Date(inv.data_inicio + "T12:00:00"), "dd/MM/yyyy")}
                          </p>
                        </div>
                        <div>
                          <span className={theme.textSecondary}>Vencimento</span>
                          <p className={cn("font-medium", theme.textPrimary)}>
                            {inv.data_vencimento ? format(new Date(inv.data_vencimento + "T12:00:00"), "dd/MM/yyyy") : "—"}
                          </p>
                        </div>
                      </div>
                      <div className="flex gap-2">
                        <Button size="sm" variant="outline" className="flex-1 sm:flex-none" onClick={() => {
                          setMovInvestmentId(inv.id);
                          resetMovForm();
                          setShowMovDialog(true);
                        }}>
                          <Plus className="h-3 w-3 mr-1" /> Movimento
                        </Button>
                        <Button size="sm" variant="ghost" onClick={() => openEditDialog(inv)}>
                          <Pencil className="h-3 w-3" />
                        </Button>
                        <Button size="sm" variant="ghost" className="text-destructive" onClick={() => {
                          if (confirm("Excluir este investimento e todos os movimentos?")) deleteInvestment.mutate(inv.id);
                        }}>
                          <Trash2 className="h-3 w-3" />
                        </Button>
                      </div>
                    </div>

                    {displayedMovements.length > 0 ? (
                      <div className="space-y-2">
                        <p className={cn("text-xs font-semibold", theme.textSecondary)}>Histórico de Movimentos</p>
                        <div className="divide-y divide-border">
                          {displayedMovements.map((mov: any) => {
                            const movConfig = MOVIMENTO_TIPOS.find(m => m.value === mov.tipo);
                            const MovIcon = movConfig?.icon || BarChart3;
                            const isGenerated = Boolean((mov as any).__generated);
                            const isLinked = !!(mov as any).statement_id;
                            const numericValue = Number(mov.valor);
                            const absVal = Math.abs(numericValue);
                            const isNegativeMovement = mov.tipo === "resgate" || numericValue < 0;
                            const hasAutoMatch = !isGenerated && !isLinked && bankStatements.some(s => {
                              const sVal = Math.abs(Number(s.valor));
                              const valueMatch = Math.abs(sVal - absVal) < 0.01;
                              const nameMatch = wordsMatch(inv.nome || "", s.descricao || "") || (mov.observacao && wordsMatch(mov.observacao, s.descricao || ""));
                              return valueMatch || (nameMatch && Math.abs(sVal - absVal) / Math.max(absVal, 1) < 0.1);
                            });
                            
                            return (
                              <div key={mov.id} className="py-2 space-y-1">
                                <div className="flex items-center justify-between">
                                  <div className="flex items-center gap-2">
                                    <MovIcon className={cn("h-4 w-4", movConfig?.color)} />
                                    <div>
                                      <p className={cn("text-sm font-medium", theme.textPrimary)}>{movConfig?.label}</p>
                                      <p className={cn("text-xs", theme.textSecondary)}>
                                        {format(new Date(mov.data_movimento + "T12:00:00"), "dd/MM/yyyy")}
                                        {mov.observacao ? ` · ${mov.observacao}` : ""}
                                      </p>
                                    </div>
                                  </div>
                                  <div className="flex items-center gap-2">
                                    <span className={cn("text-sm font-semibold",
                                      isNegativeMovement ? "text-red-500" : "text-green-500"
                                    )}>
                                      {isNegativeMovement ? "-" : "+"}{formatCurrency(absVal)}
                                    </span>
                                    {isGenerated ? (
                                      <Badge variant="secondary" className="text-[10px]">
                                        Histórico inicial
                                      </Badge>
                                    ) : isLinked ? (
                                      <Button size="icon" variant="ghost" className="h-7 w-7" title="Confirmado · Clique para desvincular" onClick={() => unlinkStatement.mutate(mov.id)}>
                                        <Check className="h-4 w-4 text-green-500" />
                                      </Button>
                                    ) : (
                                      <Button size="icon" variant="ghost" className="h-7 w-7" title={hasAutoMatch ? "Valor/nome encontrado no extrato · Confirmar" : "Vincular ao extrato"} onClick={() => {
                                        setReconcileMovId(mov.id);
                                        setReconcileMovValor(Number(mov.valor));
                                        setReconcileMovContext({ investmentName: inv.nome || "", obs: mov.observacao || "", tipo: mov.tipo });
                                        setReconcileSearch(Math.abs(Number(mov.valor)).toFixed(2).replace(".", ","));
                                        setShowReconcileDialog(true);
                                      }}>
                                        <Link2 className={cn("h-4 w-4", hasAutoMatch ? "text-amber-500" : "text-blue-500")} />
                                      </Button>
                                    )}
                                    {!isGenerated && (
                                      <Button size="icon" variant="ghost" className="h-6 w-6" onClick={() => deleteMovement.mutate(mov.id)}>
                                        <Trash2 className="h-3 w-3 text-muted-foreground" />
                                      </Button>
                                    )}
                                  </div>
                                </div>
                                {isLinked && (
                                  <div className="ml-6 flex items-center gap-1">
                                    <Badge variant="secondary" className="text-[10px] bg-green-500/10 text-green-600">
                                      <Check className="h-2.5 w-2.5 mr-0.5" /> Conciliado
                                    </Badge>
                                  </div>
                                )}
                                {hasAutoMatch && !isLinked && (
                                  <div className="ml-6 flex items-center gap-1">
                                    <Badge variant="secondary" className="text-[10px] bg-amber-500/10 text-amber-600">
                                      <Link2 className="h-2.5 w-2.5 mr-0.5" /> Correspondência encontrada no extrato
                                    </Badge>
                                  </div>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    ) : (
                      <p className={cn("text-xs text-center py-3", theme.textSecondary)}>Nenhum movimento registrado</p>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
        </TabsContent>

        <TabsContent value="analise" className="mt-0 space-y-6">
          {/* Charts */}
          {investments.length > 0 && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <div className="p-4">
                <p className={cn("text-sm font-semibold mb-3", theme.textPrimary)}>Distribuição por Tipo</p>
                <PieChartWithHover pieData={pieData} isDark={isDark} />
              </div>
              <div className="p-4">
                <p className={cn("text-sm font-semibold mb-3", theme.textPrimary)}>Investido vs Saldo Atual</p>
                <BarChartWithIndividualHover barData={barData} isDark={isDark} />
              </div>
              {areaData.length > 0 && (
                <div className="p-4 lg:col-span-2">
                  <p className={cn("text-sm font-semibold mb-3", theme.textPrimary)}>Evolução dos Movimentos</p>
                  <div className="h-52">
                    <ResponsiveContainer width="100%" height="100%">
                      <AreaChart data={areaData}>
                        <CartesianGrid strokeDasharray="3 3" stroke={isDark ? "#333" : "#e5e7eb"} />
                        <XAxis dataKey="date" tick={{ fontSize: 10, fill: isDark ? "#94a3b8" : "#64748b" }} />
                        <YAxis tick={{ fontSize: 10, fill: isDark ? "#94a3b8" : "#64748b" }} />
                        <Tooltip formatter={(v: number) => formatCurrency(v)} {...getTooltipStyle(isDark)} cursor={false} />
                        <Area type="monotone" dataKey="valor" name="Acumulado" stroke="#8b5cf6" fill={isDark ? "rgba(139,92,246,0.2)" : "rgba(139,92,246,0.1)"} />
                      </AreaChart>
                    </ResponsiveContainer>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Curva de Previsão */}
          {provisaoCurveData.length > 0 && (
            <div className="p-4">
              <p className={cn("text-sm font-semibold mb-3", theme.textPrimary)}>Curva de Previsão — Rendimentos do Ano</p>
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={provisaoCurveData}>
                    <CartesianGrid strokeDasharray="3 3" stroke={isDark ? "#333" : "#e5e7eb"} />
                    <XAxis dataKey="mes" tick={{ fontSize: 10, fill: isDark ? "#94a3b8" : "#64748b" }} />
                    <YAxis tick={{ fontSize: 10, fill: isDark ? "#94a3b8" : "#64748b" }} />
                    <Tooltip formatter={(v: number | null) => v !== null ? formatCurrency(v) : "—"} {...getTooltipStyle(isDark)} cursor={false} />
                    <Legend />
                    <Line type="monotone" dataKey="provisao" name="Previsão" stroke={isDark ? "#818cf8" : "#6366f1"} strokeDasharray="6 3" strokeWidth={2} dot={false} />
                    <Line type="monotone" dataKey="real" name="Real" stroke="#10b981" strokeWidth={2} dot={{ r: 3 }} connectNulls={false} />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </div>
          )}

          {/* Médias Mensais e Progressão */}
          {mediasProgressaoData.some(d => d.rendimento !== null && d.rendimento !== 0) && (
            <div className="p-4">
              <p className={cn("text-sm font-semibold mb-1", theme.textPrimary)}>Médias Mensais e Progressão — Rendimentos do Ano</p>
              <p className={cn("text-xs mb-3", theme.textSecondary)}>Rendimento por mês, média móvel e evolução acumulada</p>
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <ComposedChart data={mediasProgressaoData}>
                    <CartesianGrid strokeDasharray="3 3" stroke={isDark ? "#333" : "#e5e7eb"} />
                    <XAxis dataKey="mes" tick={{ fontSize: 10, fill: isDark ? "#94a3b8" : "#64748b" }} />
                    <YAxis tick={{ fontSize: 10, fill: isDark ? "#94a3b8" : "#64748b" }} />
                    <Tooltip formatter={(v: number | null) => v !== null ? formatCurrency(v) : "—"} {...getTooltipStyle(isDark)} cursor={false} />
                    <Legend />
                    <Bar dataKey="rendimento" name="Rendimento do mês" fill={isDark ? "#38bdf8" : "#0ea5e9"} radius={[4,4,0,0]} />
                    <Line type="monotone" dataKey="media" name="Média mensal" stroke={isDark ? "#f59e0b" : "#d97706"} strokeWidth={2} dot={{ r: 3 }} connectNulls={false} />
                    <Line type="monotone" dataKey="mediaProjecao" name="Progressão da média" stroke={isDark ? "#f59e0b" : "#d97706"} strokeDasharray="5 4" strokeWidth={2} dot={false} connectNulls />
                    <Line type="monotone" dataKey="previsaoMensal" name="Previsão mensal" stroke={isDark ? "#c084fc" : "#9333ea"} strokeDasharray="3 3" strokeWidth={1.5} dot={false} />

                  </ComposedChart>
                </ResponsiveContainer>
              </div>
            </div>
          )}

          {/* Saldos por mês */}
          {faturamentoMensalData.some(d => (d.saldoFechado ?? d.saldoAtual ?? d.previsaoSaldo ?? 0) > 0) && (
            <div className="p-4">
              <p className={cn("text-sm font-semibold mb-1", theme.textPrimary)}>Saldos por Mês — {currentYearForInvestmentChart}</p>
              <p className={cn("text-xs mb-3", theme.textSecondary)}>Saldos fechados, saldo atual total e previsão dos próximos meses</p>
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <ComposedChart data={faturamentoMensalData}>
                    <CartesianGrid strokeDasharray="3 3" stroke={isDark ? "#333" : "#e5e7eb"} />
                    <XAxis dataKey="mes" tick={{ fontSize: 10, fill: isDark ? "#94a3b8" : "#64748b" }} />
                    <YAxis tick={{ fontSize: 10, fill: isDark ? "#94a3b8" : "#64748b" }} />
                    <Tooltip formatter={(v: number | null) => v !== null ? formatCurrency(v) : "—"} {...getTooltipStyle(isDark)} cursor={false} />
                    <Legend />
                    <Line type="monotone" dataKey="saldoFechado" name="Saldo fechado" stroke={isDark ? "#34d399" : "#059669"} strokeWidth={2} dot={{ r: 3 }} connectNulls={false} />
                    <Line type="monotone" dataKey="previsaoSaldo" name="Previsão de saldo" stroke={isDark ? "#c084fc" : "#9333ea"} strokeDasharray="5 4" strokeWidth={2} dot={false} connectNulls={false} />
                    <Scatter dataKey="saldoAtual" name="Saldo atual" fill={isDark ? "#22d3ee" : "#0891b2"} />
                  </ComposedChart>
                </ResponsiveContainer>
              </div>
            </div>
          )}

          {/* Aportes Mensais */}
          {aportesMensaisData.some(d => (d.aporte ?? 0) > 0) && (
            <div className="p-4">
              <p className={cn("text-sm font-semibold mb-1", theme.textPrimary)}>Aportes Mensais — Média e Evolução</p>
              <p className={cn("text-xs mb-3", theme.textSecondary)}>Valor aportado por mês, média mensal e total acumulado no ano</p>
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <ComposedChart data={aportesMensaisData}>
                    <CartesianGrid strokeDasharray="3 3" stroke={isDark ? "#333" : "#e5e7eb"} />
                    <XAxis dataKey="mes" tick={{ fontSize: 10, fill: isDark ? "#94a3b8" : "#64748b" }} />
                    <YAxis tick={{ fontSize: 10, fill: isDark ? "#94a3b8" : "#64748b" }} />
                    <Tooltip formatter={(v: number | null) => v !== null ? formatCurrency(v) : "—"} {...getTooltipStyle(isDark)} cursor={false} />
                    <Legend />
                    <Bar dataKey="aporte" name="Aporte do mês" fill={isDark ? "#22d3ee" : "#0891b2"} radius={[4,4,0,0]} />
                    <Line type="monotone" dataKey="media" name="Média mensal" stroke={isDark ? "#f59e0b" : "#d97706"} strokeWidth={2} dot={{ r: 3 }} connectNulls={false} />
                    <Line type="monotone" dataKey="acumulado" name="Acumulado no ano" stroke="#10b981" strokeWidth={2} dot={{ r: 3 }} connectNulls={false} />
                  </ComposedChart>
                </ResponsiveContainer>
              </div>
            </div>
          )}


          {/* Monthly Yield Breakdown */}
          {allMovements.some(m => m.tipo === "rendimento") && (
            <div className="p-4 space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Button size="icon" variant="ghost" className="h-7 w-7" onClick={() => setYieldYear(y => y - 1)}>
                    <ChevronDown className="h-4 w-4 rotate-90" />
                  </Button>
                  <span className={cn("text-sm font-semibold min-w-[50px] text-center", theme.textPrimary)}>{yieldYear}</span>
                  <Button size="icon" variant="ghost" className="h-7 w-7" onClick={() => setYieldYear(y => y + 1)}>
                    <ChevronUp className="h-4 w-4 rotate-90" />
                  </Button>
                </div>
              </div>
              <div className="space-y-1">
                {monthlyYieldData.map(item => (
                  <div key={item.month} className="flex items-center justify-between py-1.5 border-b border-border last:border-0">
                    <span className={cn("text-xs font-medium tracking-wide", theme.textSecondary)}>{item.name}</span>
                    <span className={cn(
                      "text-sm font-semibold tabular-nums",
                      item.value > 0 ? "text-green-500" : item.value < 0 ? "text-red-500" : theme.textSecondary
                    )}>
                      {formatCurrency(item.value)}
                    </span>
                  </div>
                ))}
                <div className="flex items-center justify-between pt-2 mt-1 border-t-2 border-border">
                  <span className={cn("text-xs font-bold", theme.textPrimary)}>TOTAL {yieldYear}</span>
                  <span className={cn(
                    "text-sm font-bold tabular-nums",
                    monthlyYieldData.reduce((s, m) => s + m.value, 0) >= 0 ? "text-green-500" : "text-red-500"
                  )}>
                    {formatCurrency(monthlyYieldData.reduce((s, m) => s + m.value, 0))}
                  </span>
                </div>
              </div>
            </div>
          )}
        </TabsContent>
      </Tabs>

      {/* New Investment Dialog */}
      <Dialog open={showNewInvestment} onOpenChange={setShowNewInvestment}>
        <DialogContent className="max-w-[calc(100vw-2rem)] sm:max-w-md mx-auto max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Novo Investimento</DialogTitle>
          </DialogHeader>
          <div className="space-y-3">
            <div>
              <Label>Nome *</Label>
              <Input value={nome} onChange={e => setNome(e.target.value)} placeholder="Ex: CDB Banco X" />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label>Tipo</Label>
                <Select value={tipo} onValueChange={setTipo}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {TIPO_OPTIONS.map(o => <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
              <div>
                <Label>Instituição</Label>
                <Input value={instituicao} onChange={e => setInstituicao(e.target.value)} placeholder="Ex: Nubank" />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label>Saldo Inicial (R$) *</Label>
                <Input type="number" value={saldoInicial} onChange={e => setSaldoInicial(e.target.value)} placeholder="0,00" />
              </div>
              <div>
                <Label>Saldo Final Atual (R$)</Label>
                <Input type="number" value={saldoFinal} onChange={e => setSaldoFinal(e.target.value)} placeholder="Opcional" />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label>Data Início</Label>
                <Input type="date" value={dataInicio} onChange={e => setDataInicio(e.target.value)} />
              </div>
              <div>
                <Label>Data Atual</Label>
                <Input type="date" value={dataAtual} onChange={e => setDataAtual(e.target.value)} />
              </div>
            </div>
            {rendimentoCalc && (
              <div className="p-3 bg-accent/30">
                <p className="text-xs text-muted-foreground mb-1">Rendimento calculado automaticamente</p>
                <div className="flex items-center gap-4">
                  <div>
                    <span className="text-xs text-muted-foreground">Total</span>
                    <p className={cn("text-sm font-bold", rendimentoCalc.totalPct >= 0 ? "text-green-500" : "text-red-500")}>
                      {rendimentoCalc.totalPct >= 0 ? "+" : ""}{rendimentoCalc.totalPct.toFixed(2)}%
                    </p>
                  </div>
                  <div>
                    <span className="text-xs text-muted-foreground">Anualizado</span>
                    <p className={cn("text-sm font-bold", rendimentoCalc.annualPct >= 0 ? "text-green-500" : "text-red-500")}>
                      {rendimentoCalc.annualPct >= 0 ? "+" : ""}{rendimentoCalc.annualPct.toFixed(2)}% a.a.
                    </p>
                  </div>
                </div>
              </div>
            )}
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label>Taxa Juros (% a.a.)</Label>
                <Input type="number" value={taxaJuros} onChange={e => setTaxaJuros(e.target.value)} placeholder={rendimentoCalc ? rendimentoCalc.annualPct.toFixed(2) : "12.5"} />
              </div>
              <div>
                <Label>Data Vencimento</Label>
                <Input type="date" value={dataVencimento} onChange={e => setDataVencimento(e.target.value)} />
              </div>
            </div>
          </div>
          <DialogFooter className="flex-col sm:flex-row gap-2">
            <Button variant="outline" className="w-full sm:w-auto" onClick={() => setShowNewInvestment(false)}>Cancelar</Button>
            <Button className="w-full sm:w-auto" onClick={() => createInvestment.mutate()} disabled={!nome || createInvestment.isPending}>
              Criar Investimento
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* New Movement Dialog */}
      <Dialog open={showMovDialog} onOpenChange={setShowMovDialog}>
        <DialogContent className="max-w-[calc(100vw-2rem)] sm:max-w-sm mx-auto">
          <DialogHeader>
            <DialogTitle>Registrar Movimento</DialogTitle>
          </DialogHeader>
          <div className="space-y-3">
            <div>
              <Label>Tipo</Label>
              <Select value={movTipo} onValueChange={setMovTipo}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  {MOVIMENTO_TIPOS.map(o => (
                    <SelectItem key={o.value} value={o.value}>
                      <span className="flex items-center gap-1">
                        {o.label}
                        {o.help && (
                          <TooltipProvider>
                            <UITooltip>
                              <TooltipTrigger asChild onClick={e => e.stopPropagation()}>
                                <HelpCircle className="h-3.5 w-3.5 text-muted-foreground" />
                              </TooltipTrigger>
                              <TooltipContent side="right" className="max-w-[220px] text-xs">
                                {o.help}
                              </TooltipContent>
                            </UITooltip>
                          </TooltipProvider>
                        )}
                      </span>
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label>{movTipo === "ajuste" ? "Novo saldo total (R$) *" : "Valor (R$) *"}</Label>
              <Input type="number" value={movValor} onChange={e => setMovValor(e.target.value)} placeholder={movTipo === "ajuste" ? "Ex: 1010.00" : "1000.00"} />
              {movTipo === "ajuste" && movInvestmentId && (() => {
                const inv = investments.find(i => i.id === movInvestmentId);
                if (!inv) return null;
                const saldoAnterior = getPreviousBalancePreview(movInvestmentId, movData);
                const novoValor = parseFloat(movValor);
                const diff = Number((novoValor - saldoAnterior).toFixed(2));
                return (
                  <div className="mt-1 text-xs text-muted-foreground space-y-0.5">
                    <p>Saldo anterior: {formatCurrency(saldoAnterior)}</p>
                    {!isNaN(novoValor) && <p className={diff >= 0 ? "text-green-500" : "text-red-500"}>
                      Rendimento calculado (atual - anterior): {diff >= 0 ? "+" : ""}{formatCurrency(diff)}
                    </p>}
                  </div>
                );
              })()}
            </div>
            <div>
              <Label>Data</Label>
              <Input type="date" value={movData} onChange={e => setMovData(e.target.value)} />
            </div>
            <div>
              <Label>Observação</Label>
              <Input value={movObs} onChange={e => setMovObs(e.target.value)} placeholder="Opcional" />
            </div>
          </div>
          <DialogFooter className="flex-col sm:flex-row gap-2">
            <Button variant="outline" className="w-full sm:w-auto" onClick={() => setShowMovDialog(false)}>Cancelar</Button>
            <Button className="w-full sm:w-auto" onClick={() => createMovement.mutate()} disabled={!movValor || createMovement.isPending}>
              Registrar
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Reconciliation Dialog */}
      <Dialog open={showReconcileDialog} onOpenChange={setShowReconcileDialog}>
        <DialogContent className="flex max-h-[80vh] max-w-lg flex-col gap-0 overflow-hidden p-0">
          <DialogHeader className="shrink-0 border-b px-5 pb-4 pt-5">
            <DialogTitle className="flex items-center gap-2 text-base">
              <Link2 className="h-4 w-4" />
              Conciliar com Extrato Bancário
            </DialogTitle>
          </DialogHeader>
          <div className="flex min-h-0 flex-1 flex-col gap-3 px-5 py-4 overflow-hidden">
            <div className="rounded-none border border-border bg-muted/30 p-3 shrink-0">
              <p className="text-xs text-muted-foreground mb-1">Movimento do investimento:</p>
              <p className="text-sm font-semibold">
                {reconcileMovValor >= 0 ? "+" : "-"}
                {formatCurrency(Math.abs(reconcileMovValor))}
              </p>
            </div>

            <div className="relative shrink-0">
              <Search className="absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
              <Input
                placeholder="Buscar por descrição ou valor..."
                value={reconcileSearch}
                onChange={e => setReconcileSearch(e.target.value)}
                className="h-8 pl-8 text-xs"
              />
            </div>

            <p className="text-xs text-muted-foreground shrink-0">
              Selecione a transação do extrato correspondente. O sistema sugere por valor, nome e categoria.
            </p>

            <div className="min-h-0 flex-1 overflow-y-auto pr-1">
              <div className="space-y-1 pb-2">
                {reconcileSuggestions.length === 0 ? (
                  <p className="py-6 text-center text-sm text-muted-foreground">
                    Nenhuma transação encontrada no extrato.
                  </p>
                ) : (
                  (reconcileSuggestions as any[]).map((stmt: any) => {
                    const isExactValue = Math.abs(Math.abs(Number(stmt.valor)) - Math.abs(reconcileMovValor)) < 0.01;
                    const hasNameMatch = wordsMatch(reconcileMovContext.investmentName, stmt.descricao || "") || (reconcileMovContext.obs && wordsMatch(reconcileMovContext.obs, stmt.descricao || ""));
                    const isHighScore = stmt._score >= 120;
                    return (
                      <button
                        key={stmt.id}
                        className={cn(
                          "w-full rounded-none border p-3 text-left transition-colors",
                          isHighScore
                            ? "border-primary/40 bg-primary/10 hover:bg-primary/15"
                            : isExactValue
                              ? "border-primary/30 bg-primary/5 hover:bg-primary/10"
                              : "border-border hover:bg-muted/50"
                        )}
                        onClick={() => {
                          if (reconcileMovId) {
                            linkToStatement.mutate({ movId: reconcileMovId, stmtId: stmt.id });
                          }
                        }}
                      >
                        <div className="flex items-center justify-between gap-3">
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-2 flex-wrap">
                              <p className="truncate text-sm font-medium">{stmt.descricao}</p>
                              {isHighScore && (
                                <Badge variant="outline" className="shrink-0 text-[10px] border-primary/40 text-primary">
                                  Sugerido
                                </Badge>
                              )}
                              {isExactValue && (
                                <Badge variant="secondary" className="shrink-0 text-[10px]">
                                  Valor igual
                                </Badge>
                              )}
                              {hasNameMatch && (
                                <Badge variant="secondary" className="shrink-0 text-[10px] bg-amber-500/10 text-amber-600">
                                  Nome similar
                                </Badge>
                              )}
                            </div>
                            <p className="text-xs text-muted-foreground font-mono mt-0.5">
                              {format(new Date(stmt.data_transacao + "T12:00:00"), "dd/MM/yyyy")}
                            </p>
                          </div>
                          <span className={cn(
                            "shrink-0 font-mono text-sm font-semibold",
                            Number(stmt.valor) < 0 ? "text-destructive" : "text-green-600"
                          )}>
                            {Number(stmt.valor) < 0 ? "-" : "+"}R$ {Math.abs(Number(stmt.valor)).toLocaleString("pt-BR", { minimumFractionDigits: 2 })}
                          </span>
                        </div>
                      </button>
                    );
                  })
                )}
              </div>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* Edit Investment Dialog */}
      <Dialog open={showEditInvestment} onOpenChange={setShowEditInvestment}>
        <DialogContent className="max-w-[calc(100vw-2rem)] sm:max-w-md mx-auto max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Editar Investimento</DialogTitle>
          </DialogHeader>
          <div className="space-y-3">
            <div>
              <Label>Nome *</Label>
              <Input value={editNome} onChange={e => setEditNome(e.target.value)} placeholder="Ex: CDB Banco X" />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label>Tipo</Label>
                <Select value={editTipo} onValueChange={setEditTipo}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {TIPO_OPTIONS.map(o => <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
              <div>
                <Label>Instituição</Label>
                <Input value={editInstituicao} onChange={e => setEditInstituicao(e.target.value)} placeholder="Ex: Nubank" />
              </div>
            </div>
            <div>
              <Label>Saldo Inicial (R$)</Label>
              <Input type="number" step="0.01" min="0" value={editSaldoInicial} onChange={e => setEditSaldoInicial(e.target.value)} placeholder="0.00" />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label>Taxa Juros (% a.a.)</Label>
                <Input type="number" value={editTaxaJuros} onChange={e => setEditTaxaJuros(e.target.value)} placeholder="12.5" />
              </div>
              <div>
                <Label>Status</Label>
                <Select value={editStatus} onValueChange={setEditStatus}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="ativo">Ativo</SelectItem>
                    <SelectItem value="resgatado">Resgatado</SelectItem>
                    <SelectItem value="vencido">Vencido</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label>Data Início</Label>
                <Input type="date" value={editDataInicio} onChange={e => setEditDataInicio(e.target.value)} />
              </div>
              <div>
                <Label>Data Vencimento</Label>
                <Input type="date" value={editDataVencimento} onChange={e => setEditDataVencimento(e.target.value)} />
              </div>
            </div>
          </div>
          <DialogFooter className="flex-col sm:flex-row gap-2">
            <Button variant="outline" className="w-full sm:w-auto" onClick={() => setShowEditInvestment(false)}>Cancelar</Button>
            <Button className="w-full sm:w-auto" onClick={() => updateInvestment.mutate()} disabled={!editNome || updateInvestment.isPending}>
              {updateInvestment.isPending ? "Salvando..." : "Salvar Alterações"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={showAporteList} onOpenChange={setShowAporteList}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>Aportes considerados no cálculo da média</DialogTitle>
          </DialogHeader>
          <div className="max-h-96 overflow-y-auto -mx-2 px-2">
            {mediaAporteMovements.length === 0 ? (
              <p className="text-sm text-muted-foreground py-4 text-center">Nenhum aporte considerado com os filtros atuais.</p>
            ) : (
              <table className="w-full text-xs">
                <thead className="text-muted-foreground border-b">
                  <tr>
                    <th className="text-center py-2 font-medium w-8" title="Considerar no cálculo">✓</th>
                    <th className="text-left py-2 font-medium">Data</th>
                    <th className="text-left py-2 font-medium">Investimento</th>
                    <th className="text-right py-2 font-medium">Valor</th>
                  </tr>
                </thead>
                <tbody>
                  {mediaAporteMovements.map((m: any) => {
                    const excluded = excludedAporteIds.has(m.id);
                    return (
                      <tr key={m.id} className={`border-b last:border-0 ${excluded ? "opacity-40" : ""}`}>
                        <td className="py-1.5 text-center">
                          <input
                            type="checkbox"
                            checked={!excluded}
                            onChange={() => toggleExcludedAporte(m.id)}
                            className="cursor-pointer"
                            title={excluded ? "Incluir no cálculo" : "Excluir do cálculo"}
                          />
                        </td>
                        <td className={`py-1.5 ${excluded ? "line-through" : ""}`}>{format(new Date(m.data_movimento + "T12:00:00"), "dd/MM/yyyy")}</td>
                        <td className={`py-1.5 truncate max-w-[180px] ${excluded ? "line-through" : ""}`}>{m.investmentName}</td>
                        <td className={`py-1.5 text-right font-medium ${excluded ? "line-through" : ""}`}>{formatCurrency(m.valorAbs)}</td>
                      </tr>
                    );
                  })}
                </tbody>
                <tfoot className="border-t">
                  <tr>
                    <td colSpan={3} className="py-2 font-semibold">
                      Total ({mediaAporteMovements.filter((m: any) => !excludedAporteIds.has(m.id)).length} aporte(s))
                    </td>
                    <td className="py-2 text-right font-semibold">
                      {formatCurrency(mediaAporteMovements.filter((m: any) => !excludedAporteIds.has(m.id)).reduce((s: number, m: any) => s + m.valorAbs, 0))}
                    </td>
                  </tr>
                  <tr>
                    <td colSpan={3} className="py-1 text-muted-foreground">Média dos aportes</td>
                    <td className="py-1 text-right font-bold text-cyan-500">{formatCurrency(mediaAporteMes)}</td>
                  </tr>
                </tfoot>
              </table>
            )}
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
};

function getTipoLabel(v: string) {
  return TIPO_OPTIONS.find(o => o.value === v)?.label || v;
}

export default InvestmentControlTab;
