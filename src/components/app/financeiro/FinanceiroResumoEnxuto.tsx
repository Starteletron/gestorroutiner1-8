import { ClientMobileMetric } from "@/components/cliente/ClientMobileOverview";
import { useNavigate } from "react-router-dom";
import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { format, parse, subMonths } from "date-fns";
import { ptBR } from "date-fns/locale";
import { Card } from "@/components/ui/card";
import { cn } from "@/lib/utils";
import {
  TrendingUp,
  TrendingDown,
  Wallet,
  FileCheck,
  ArrowUpRight,
  ArrowDownRight,
} from "lucide-react";
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Cell,
  LabelList,
} from "recharts";
import FinanceiroAnalises from "./FinanceiroAnalises";

interface Props {
  companyId: string;
  competencia: string; // YYYY-MM
  mobileMode?: "finance" | "chart";
}

const fmt = (v: number) =>
  new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(v || 0);

const fmtCompact = (v: number) =>
  new Intl.NumberFormat("pt-BR", { notation: "compact", maximumFractionDigits: 1 }).format(v || 0);

const monthLabel = (competencia: string) => {
  try {
    return format(parse(competencia, "yyyy-MM", new Date()), "MMM/yy", { locale: ptBR });
  } catch {
    return competencia;
  }
};

const isNotaInvalida = (t: { nota_status?: string | null }) =>
  t.nota_status === "cancelada" || t.nota_status === "inutilizada";

/** Somente notas efetivamente emitidas entram no faturamento. */
const INVOICE_VALID_STATUSES = ["authorized", "autorizada", "issued", "emitida", "concluida", "completed"];

/** Competência da nota: data de emissão quando houver, senão a criação. */
const invoiceCompetencia = (inv: { issued_on?: string | null; created_at?: string | null }) =>
  String(inv.issued_on || inv.created_at || "").slice(0, 7);

const PALETTE = [
  "hsl(210 90% 55%)",
  "hsl(190 85% 45%)",
  "hsl(160 70% 42%)",
  "hsl(255 75% 62%)",
  "hsl(25 90% 58%)",
  "hsl(340 75% 58%)",
  "hsl(45 90% 52%)",
  "hsl(220 15% 55%)",
];

export default function FinanceiroResumoEnxuto({ companyId, competencia, mobileMode }: Props) {
  const navigate = useNavigate();
  const last6Months = useMemo(() => {
    const base = parse(competencia, "yyyy-MM", new Date());
    return Array.from({ length: 6 }, (_, i) => format(subMonths(base, 5 - i), "yyyy-MM"));
  }, [competencia]);

  const windowRange = useMemo(() => {
    const base = parse(competencia, "yyyy-MM", new Date());
    return {
      start: `${last6Months[0]}-01T00:00:00`,
      end: `${format(subMonths(base, -1), "yyyy-MM")}-01T00:00:00`,
    };
  }, [competencia, last6Months]);

  const { data: transactions = [], isLoading } = useQuery({
    queryKey: ["resumo-enxuto-transactions", companyId, last6Months],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("company_financial_transactions")
        .select("id, tipo, valor, competencia, categoria_id, origem, nota_status, status, data_pagamento, reference_id, reference_type")
        .eq("company_id", companyId)
        .in("competencia", last6Months);
      if (error) throw error;
      return data || [];
    },
    enabled: !!companyId,
  });

  // Notas fiscais autorizadas dos últimos 6 meses — base real do faturamento.
  const { data: invoices = [] } = useQuery({
    queryKey: ["resumo-enxuto-invoices", companyId, last6Months],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("fiscal_invoices")
        .select("id, status, amount, payment_status, paid_at, issued_on, created_at, financial_record_id, invoice_number")
        .eq("company_id", companyId)
        .or(`and(issued_on.gte.${windowRange.start.slice(0, 10)},issued_on.lt.${windowRange.end.slice(0, 10)}),and(issued_on.is.null,created_at.gte.${windowRange.start},created_at.lt.${windowRange.end})`);
      if (error) throw error;
      return data || [];
    },
    enabled: !!companyId,
  });

  // Vendas concluídas — faturamento que ainda não virou nota autorizada nem receita.
  const { data: sales = [] } = useQuery({
    queryKey: ["resumo-enxuto-sales", companyId, last6Months],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("sales")
        .select("id, total, status, created_at, quote_id, spedy_invoice_number, nota_fiscal_numero")
        .eq("company_id", companyId)
        .gte("created_at", windowRange.start)
        .lt("created_at", windowRange.end);
      if (error) throw error;
      return (data || []).filter((s: any) => String(s.status || "").toLowerCase() === "concluida");
    },
    enabled: !!companyId,
  });


  const { data: categories = [] } = useQuery({
    queryKey: ["resumo-enxuto-categories"],
    queryFn: async () => {
      const { data, error } = await supabase.from("financial_categories").select("id, nome, cor");
      if (error) throw error;
      return data || [];
    },
  });

  const { data: monthlyBalance } = useQuery({
    queryKey: ["resumo-enxuto-balance", companyId, competencia],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("company_monthly_balances")
        .select("caixa_empresa")
        .eq("company_id", companyId)
        .eq("competencia", competencia)
        .maybeSingle();
      if (error) throw error;
      return data;
    },
    enabled: !!companyId,
  });

  /** Notas fiscais válidas (autorizadas/emitidas) agrupadas por competência. */
  const validInvoices = useMemo(
    () =>
      (invoices as any[])
        .filter((inv) => INVOICE_VALID_STATUSES.includes(String(inv.status || "").toLowerCase()))
        .map((inv) => ({
          ...inv,
          competencia: invoiceCompetencia(inv),
          valor: Number(inv.amount || 0),
          pago: String(inv.payment_status || "").toLowerCase() === "paid" || !!inv.paid_at,
        })),
    [invoices]
  );

  /** Lançamentos de receita já representados por uma nota fiscal (evita dobrar). */
  const invoiceLinkedTxIds = useMemo(
    () => new Set(validInvoices.map((inv) => inv.financial_record_id).filter(Boolean)),
    [validInvoices]
  );

  /** Números de nota já contabilizados via fiscal_invoices. */
  const invoiceNumbers = useMemo(
    () =>
      new Set(
        validInvoices
          .map((inv) => String(inv.invoice_number || "").trim())
          .filter(Boolean)
      ),
    [validInvoices]
  );

  /** Vendas já representadas por um lançamento de receita do financeiro. */
  const saleLinkedTxRefs = useMemo(
    () =>
      new Set(
        (transactions as any[])
          .filter((t) => t.tipo === "receita" && t.reference_id)
          .map((t) => String(t.reference_id))
      ),
    [transactions]
  );

  /** Vendas concluídas que ainda não estão representadas por nota nem por receita. */
  const validSales = useMemo(
    () =>
      (sales as any[])
        .filter((s) => {
          const nf = String(s.spedy_invoice_number || s.nota_fiscal_numero || "").trim();
          if (nf && invoiceNumbers.has(nf)) return false;
          return !saleLinkedTxRefs.has(String(s.id));
        })
        .map((s) => ({
          ...s,
          competencia: String(s.created_at || "").slice(0, 7),
          valor: Number(s.total || 0),
        })),
    [sales, invoiceNumbers, saleLinkedTxRefs]
  );

  const notasCount = useMemo(
    () => validInvoices.filter((inv) => inv.competencia === competencia).length,
    [validInvoices, competencia]
  );

  const currentMonth = useMemo(
    () => transactions.filter((t) => t.competencia === competencia && !isNotaInvalida(t)),
    [transactions, competencia]
  );

  const despesas = useMemo(
    () => currentMonth.filter((t) => t.tipo === "despesa").reduce((s, t) => s + Number(t.valor || 0), 0),
    [currentMonth]
  );

  const saldoConta = Number(monthlyBalance?.caixa_empresa || 0);

  const historico = useMemo(() => {
    return last6Months.map((m) => {
      const notasMes = validInvoices.filter((inv) => inv.competencia === m);
      const notasTotal = notasMes.reduce((s, inv) => s + inv.valor, 0);
      const notasPago = notasMes.filter((inv) => inv.pago).reduce((s, inv) => s + inv.valor, 0);

      const receitasMes = transactions.filter(
        (t: any) =>
          t.competencia === m &&
          t.tipo === "receita" &&
          !isNotaInvalida(t) &&
          !invoiceLinkedTxIds.has(t.id)
      );
      const receitasTotal = receitasMes.reduce((s: number, t: any) => s + Number(t.valor || 0), 0);
      const receitasPago = receitasMes
        .filter((t: any) => String(t.status || "").toLowerCase() === "pago" || !!t.data_pagamento)
        .reduce((s: number, t: any) => s + Number(t.valor || 0), 0);

      // Vendas concluídas sem nota/receita vinculada: entram como faturado em aberto.
      const vendasTotal = validSales
        .filter((s) => s.competencia === m)
        .reduce((s: number, v: any) => s + v.valor, 0);

      const receita = notasTotal + receitasTotal + vendasTotal;
      const pago = Math.min(notasPago + receitasPago, receita);
      return {
        mes: monthLabel(m),
        competencia: m,
        receita,
        pago,
        emAberto: Math.max(receita - pago, 0),
        atual: m === competencia,
      };
    });
  }, [transactions, validInvoices, validSales, invoiceLinkedTxIds, last6Months, competencia]);


  const faturamento = historico[historico.length - 1]?.receita || 0;
  const resultado = faturamento - despesas;

  const mesAnterior = historico[historico.length - 2]?.receita || 0;
  const variacao = mesAnterior > 0 ? ((faturamento - mesAnterior) / mesAnterior) * 100 : null;
  const mediaHistorica = useMemo(() => {
    const anteriores = historico.slice(0, -1).filter((h) => h.receita > 0);
    if (!anteriores.length) return 0;
    return anteriores.reduce((s, h) => s + h.receita, 0) / anteriores.length;
  }, [historico]);

  const despesasPorCategoria = useMemo(() => {
    const map = new Map<string, number>();
    currentMonth
      .filter((t) => t.tipo === "despesa")
      .forEach((t) => {
        const cat = categories.find((c) => c.id === t.categoria_id);
        const nome = (cat?.nome || "").trim() || (t.origem === "compra_nf" ? "Compras" : "Sem categoria");
        map.set(nome, (map.get(nome) || 0) + Number(t.valor || 0));
      });
    return Array.from(map.entries())
      .map(([nome, valor], i) => ({ nome, valor, color: PALETTE[i % PALETTE.length] }))
      .sort((a, b) => b.valor - a.valor);
  }, [currentMonth, categories]);

  const maxCategoria = despesasPorCategoria[0]?.valor || 1;

  const kpis = [
    {
      label: "Faturamento do mês",
      value: fmt(faturamento),
      icon: TrendingUp,
      accent: "text-sky-600",
      ring: "bg-sky-50 text-sky-600",
      hint: variacao === null ? "Sem base comparativa" : `${variacao >= 0 ? "+" : ""}${variacao.toFixed(1)}% vs ${historico[historico.length - 2]?.mes ?? "-"}`,
      hintPositive: (variacao ?? 0) >= 0,
    },
    {
      label: "Despesas do mês",
      value: fmt(despesas),
      icon: TrendingDown,
      accent: "text-rose-600",
      ring: "bg-rose-50 text-rose-600",
      hint: `${despesasPorCategoria.length} categoria(s)`,
    },
    {
      label: "Saldo da conta",
      value: fmt(saldoConta),
      icon: Wallet,
      accent: saldoConta >= 0 ? "text-emerald-600" : "text-rose-600",
      ring: "bg-emerald-50 text-emerald-600",
      hint: `Resultado do mês: ${fmt(resultado)}`,
    },
    {
      label: "Notas emitidas",
      value: String(notasCount),
      icon: FileCheck,
      accent: "text-indigo-600",
      ring: "bg-indigo-50 text-indigo-600",
      hint: `Competência ${monthLabel(competencia)}`,
    },
  ];

  if (isLoading) {
    return (
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="h-28 rounded-xl bg-muted animate-pulse" />
        ))}
      </div>
    );
  }

  return (
    <>
    <div className={cn("space-y-4 lg:hidden", !mobileMode && "hidden")}>
      {mobileMode === "finance" && <div className="client-mobile-panel client-mobile-income flex items-center justify-between">
        <div><h2 className="text-sm font-semibold text-foreground">Resultado do Período</h2><p className="mt-1 text-[28px] font-bold tabular-nums text-foreground">{fmt(resultado)}</p><p className="mt-1 text-xs text-muted-foreground">Competência {monthLabel(competencia)}</p></div><Wallet className="h-10 w-10" />
      </div>}
      <div className="client-mobile-panel">
        <h2 className="mb-4 flex items-center gap-2 text-sm font-bold"><TrendingUp className="h-5 w-5 text-primary" />{mobileMode === "chart" ? "Evolução do Resultado" : "Receitas x Despesas"}</h2>
        <div className="h-32 w-full" role="img" aria-label="Gráfico de receitas e despesas dos últimos três meses">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={historico.slice(-3).map(h => ({ ...h, despesa: transactions.filter(t => t.competencia === h.competencia && t.tipo === "despesa" && !isNotaInvalida(t)).reduce((sum, t) => sum + Number(t.valor || 0), 0) }))} margin={{ top: 8, right: 0, left: -15, bottom: 0 }}>
              <CartesianGrid vertical={false} stroke="hsl(var(--border))" />
              <XAxis dataKey="mes" axisLine={false} tickLine={false} tick={{ fontSize: 10, fill: "hsl(var(--foreground))" }} />
              <YAxis width={55} axisLine={false} tickLine={false} tickFormatter={fmtCompact} tick={{ fontSize: 10, fill: "hsl(var(--muted-foreground))" }} />
              <Tooltip formatter={(value: number) => fmt(value)} contentStyle={{ borderRadius: 12, background: "hsl(var(--card))", borderColor: "hsl(var(--border))", color: "hsl(var(--foreground))" }} />
              <Bar name="Receitas" dataKey="receita" fill="hsl(var(--primary))" radius={[5, 5, 0, 0]} maxBarSize={36} />
              <Bar name="Despesas" dataKey="despesa" fill="hsl(var(--destructive))" radius={[5, 5, 0, 0]} maxBarSize={24} />
            </BarChart>
          </ResponsiveContainer>
        </div>
        <div className="mt-2 flex justify-center gap-5 text-[11px]"><span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full bg-primary" />Receitas</span><span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full bg-destructive" />Despesas</span></div>
      </div>
      {mobileMode === "finance" && <div className="space-y-2">
        <ClientMobileMetric label="Receitas" value={faturamento} icon={TrendingUp} tone="income" />
        <ClientMobileMetric label="Despesas" value={despesas} icon={TrendingDown} tone="expense" />
        <div className="client-mobile-panel flex items-center justify-between text-sm"><span>Saldo da conta</span><strong>{fmt(saldoConta)}</strong></div>
        <button onClick={() => navigate("/cliente/financeiro?tab=producao")} className="client-mobile-panel flex w-full items-center justify-between text-sm"><span>Ver movimentações</span><ArrowUpRight className="h-4 w-4 text-primary" /></button>
      </div>}
    </div>
    <div className={cn("space-y-5", mobileMode && "hidden lg:block")}>
      {/* KPIs */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        {kpis.map((k) => (
          <Card
            key={k.label}
            className="rounded-xl border border-border/70 bg-card p-5 shadow-sm transition-shadow hover:shadow-md"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
                  {k.label}
                </p>
                <p className={cn("mt-2 text-2xl font-semibold tabular-nums truncate", k.accent)}>
                  {k.value}
                </p>
              </div>
              <div className={cn("flex h-9 w-9 shrink-0 items-center justify-center rounded-lg", k.ring)}>
                <k.icon className="h-4.5 w-4.5" />
              </div>
            </div>
            {k.hint && (
              <p
                className={cn(
                  "mt-3 flex items-center gap-1 text-xs",
                  k.hintPositive === undefined
                    ? "text-muted-foreground"
                    : k.hintPositive
                    ? "text-emerald-600"
                    : "text-rose-600"
                )}
              >
                {k.hintPositive === undefined ? null : k.hintPositive ? (
                  <ArrowUpRight className="h-3.5 w-3.5" />
                ) : (
                  <ArrowDownRight className="h-3.5 w-3.5" />
                )}
                {k.hint}
              </p>
            )}
          </Card>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {/* Comparativo de faturamento */}
        <Card className="lg:col-span-2 rounded-xl border border-border/70 bg-card p-5 shadow-sm">
          <div className="flex items-start justify-between gap-4">
            <div>
              <h3 className="text-sm font-semibold text-foreground">Faturamento por mês</h3>
              <p className="text-xs text-muted-foreground">Últimos 6 meses — notas emitidas e receitas</p>
              <div className="mt-1.5 flex items-center gap-3 text-[11px] text-muted-foreground">
                <span className="flex items-center gap-1.5">
                  <span className="h-2 w-2 rounded-sm" style={{ background: "hsl(210 90% 55%)" }} />
                  Faturado
                </span>
                <span className="flex items-center gap-1.5">
                  <span className="h-2 w-2 rounded-sm" style={{ background: "hsl(150 55% 62%)" }} />
                  Recebido
                </span>
              </div>
            </div>
            <div className="text-right">
              <p className="text-[11px] uppercase tracking-wider text-muted-foreground">Média anterior</p>
              <p className="text-sm font-semibold tabular-nums text-foreground">{fmt(mediaHistorica)}</p>
            </div>
          </div>

          <div className="mt-4 h-[280px]">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={historico} margin={{ top: 20, right: 8, left: 0, bottom: 0 }}>
                <defs>
                  <linearGradient id="barAtual" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="hsl(210 90% 55%)" stopOpacity={1} />
                    <stop offset="100%" stopColor="hsl(210 90% 55%)" stopOpacity={0.25} />
                  </linearGradient>
                  <linearGradient id="barBase" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="hsl(210 60% 72%)" stopOpacity={0.9} />
                    <stop offset="100%" stopColor="hsl(210 60% 72%)" stopOpacity={0.2} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="hsl(var(--border))" />
                <XAxis
                  dataKey="mes"
                  tickLine={false}
                  axisLine={false}
                  tick={{ fontSize: 12, fill: "hsl(var(--muted-foreground))" }}
                />
                <YAxis
                  tickFormatter={(v) => fmtCompact(Number(v))}
                  tickLine={false}
                  axisLine={false}
                  width={56}
                  tick={{ fontSize: 11, fill: "hsl(var(--muted-foreground))" }}
                />
                <Tooltip
                  cursor={{ fill: "hsl(var(--muted))", opacity: 0.4 }}
                  content={({ active, payload }: any) => {
                    if (!active || !payload?.length) return null;
                    const d = payload[0].payload;
                    const perc = d.receita > 0 ? (d.pago / d.receita) * 100 : 0;
                    return (
                      <div className="rounded-lg border border-border bg-card p-3 text-xs shadow-sm">
                        <p className="mb-1.5 font-semibold text-foreground">{d.mes}</p>
                        <p className="flex justify-between gap-6 text-muted-foreground">
                          <span>Faturado</span>
                          <span className="font-medium tabular-nums text-foreground">{fmt(d.receita)}</span>
                        </p>
                        <p className="flex justify-between gap-6 text-muted-foreground">
                          <span>Recebido</span>
                          <span className="font-medium tabular-nums text-emerald-600">{fmt(d.pago)}</span>
                        </p>
                        <p className="flex justify-between gap-6 text-muted-foreground">
                          <span>Em aberto</span>
                          <span className="font-medium tabular-nums text-sky-600">{fmt(d.emAberto)}</span>
                        </p>
                        <p className="mt-1.5 text-[11px] text-muted-foreground">
                          {perc.toFixed(0)}% recebido
                        </p>
                      </div>
                    );
                  }}
                />
                {/* Parte já recebida (verde) na base e o restante em aberto (azul) acima. */}
                <Bar dataKey="pago" stackId="fat" maxBarSize={54} fill="hsl(150 55% 62%)" />
                <Bar dataKey="emAberto" stackId="fat" radius={[6, 6, 0, 0]} maxBarSize={54}>
                  <LabelList
                    dataKey="receita"
                    position="top"
                    formatter={(v: number) => (Number(v) > 0 ? fmtCompact(Number(v)) : "sem faturamento")}
                    style={{ fontSize: 11, fill: "hsl(var(--muted-foreground))" }}
                  />
                  {historico.map((h, i) => (
                    <Cell key={i} fill={h.atual ? "url(#barAtual)" : "url(#barBase)"} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>

        {/* Despesas por categoria */}
        <Card className="rounded-xl border border-border/70 bg-card p-5 shadow-sm">
          <div className="flex items-start justify-between gap-4">
            <div>
              <h3 className="text-sm font-semibold text-foreground">Despesas por categoria</h3>
              <p className="text-xs text-muted-foreground">{monthLabel(competencia)}</p>
            </div>
            <p className="text-sm font-semibold tabular-nums text-rose-600">{fmt(despesas)}</p>
          </div>

          <div className="mt-4 space-y-3.5 pr-1">
            {despesasPorCategoria.length === 0 && (
              <p className="py-10 text-center text-sm text-muted-foreground">
                Nenhuma despesa lançada no mês.
              </p>
            )}
            {despesasPorCategoria.map((c) => (
              <div key={c.nome}>
                <div className="flex items-baseline justify-between gap-3">
                  <span className="truncate text-xs font-medium text-foreground">{c.nome}</span>
                  <span className="shrink-0 text-xs font-semibold tabular-nums text-foreground">
                    {fmt(c.valor)}
                  </span>
                </div>
                <div className="mt-1.5 flex items-center gap-2">
                  <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-muted">
                    <div
                      className="h-full rounded-full transition-all"
                      style={{ width: `${(c.valor / maxCategoria) * 100}%`, background: c.color }}
                    />
                  </div>
                  <span className="w-10 shrink-0 text-right text-[11px] tabular-nums text-muted-foreground">
                    {despesas > 0 ? ((c.valor / despesas) * 100).toFixed(0) : 0}%
                  </span>
                </div>
              </div>
            ))}
          </div>
        </Card>
      </div>

      <FinanceiroAnalises companyId={companyId} competencia={competencia} />
    </div>
    </>
  );
}
