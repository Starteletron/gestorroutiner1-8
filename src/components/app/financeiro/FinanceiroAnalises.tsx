import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { format, parse, getDay, endOfMonth, subMonths } from "date-fns";
import { ResponsiveContainer, ComposedChart, Bar, Line, XAxis, YAxis, CartesianGrid, Tooltip, Cell, LabelList } from "recharts";
import { ptBR } from "date-fns/locale";
import { Card } from "@/components/ui/card";
import { cn } from "@/lib/utils";
import { normalizePaymentMethod } from "@/lib/payment-methods";
import { Banknote, Landmark, Scale, Flame, CalendarDays, Users, Building2, TrendingUp } from "lucide-react";

interface Props {
  companyId: string;
  competencia: string; // YYYY-MM
}

const fmt = (v: number) =>
  new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(v || 0);

const isNotaInvalida = (t: any) =>
  t?.nota_status && ["cancelada", "inutilizada"].includes(String(t.nota_status).toLowerCase());

const WEEKDAYS = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];

function Panel({ title, subtitle, icon: Icon, children, className }: any) {
  return (
    <Card className={cn("rounded-xl border border-border/70 bg-card p-5 shadow-sm", className)}>
      <div className="mb-4 flex items-start gap-3">
        <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
          <Icon className="h-4 w-4" />
        </div>
        <div>
          <h3 className="text-sm font-semibold text-foreground">{title}</h3>
          {subtitle && <p className="text-xs text-muted-foreground">{subtitle}</p>}
        </div>
      </div>
      {children}
    </Card>
  );
}

function Empty({ text }: { text: string }) {
  return <p className="py-6 text-center text-sm text-muted-foreground">{text}</p>;
}

export default function FinanceiroAnalises({ companyId, competencia }: Props) {
  const start = `${competencia}-01`;
  const end = format(endOfMonth(parse(competencia, "yyyy-MM", new Date())), "yyyy-MM-dd");
  const monthName = format(parse(competencia, "yyyy-MM", new Date()), "MMMM/yyyy", { locale: ptBR });

  const { data: txs = [] } = useQuery({
    queryKey: ["fin-analises-tx", companyId, competencia],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("company_financial_transactions")
        .select("id, tipo, valor, descricao, status, nota_status, forma_pagamento, bank_account_id, data_pagamento, data_vencimento, cost_center_id, categoria_id, reference_id, reference_type, financial_categories(nome)")
        .eq("company_id", companyId)
        .eq("competencia", competencia)
        .neq("status", "cancelado");
      if (error) throw error;
      return ((data || []) as any[]).filter((t) => !isNotaInvalida(t));
    },
    enabled: !!companyId,
  });

  const { data: sales = [] } = useQuery({
    queryKey: ["fin-analises-sales", companyId, competencia],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("sales")
        .select("id, total, status, created_at, customer_id, customer_name, revenue_generating")
        .eq("company_id", companyId)
        .gte("created_at", `${start}T00:00:00`)
        .lte("created_at", `${end}T23:59:59`);
      if (error) throw error;
      return ((data || []) as any[]).filter(
        (s) => String(s.status || "").toLowerCase() !== "cancelada" && s.revenue_generating !== false
      );
    },
    enabled: !!companyId,
  });

  const { data: costCenters = [] } = useQuery({
    queryKey: ["fin-analises-cc", companyId],
    queryFn: async () => {
      const { data, error } = await supabase.from("cost_centers").select("id, nome").eq("company_id", companyId);
      if (error) throw error;
      return data || [];
    },
    enabled: !!companyId,
  });

  const { data: balance } = useQuery({
    queryKey: ["fin-analises-balance", companyId, competencia],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("company_monthly_balances")
        .select("caixa_empresa, caixa_dinheiro_inicial")
        .eq("company_id", companyId)
        .eq("competencia", competencia)
        .maybeSingle();
      if (error) throw error;
      return data;
    },
    enabled: !!companyId,
  });

  // Vendas antigas guardam a forma de pagamento na venda/pagamento de origem (mesma regra da aba Produção).
  const { data: sourceMethods = {} } = useQuery({
    queryKey: ["fin-analises-src-methods", companyId, txs.map((t) => `${t.reference_type}:${t.reference_id}`).join("|")],
    queryFn: async () => {
      const result: Record<string, string> = {};
      const saleIds = [...new Set(txs.filter((t) => t.reference_type === "sale" && t.reference_id && !t.forma_pagamento).map((t) => String(t.reference_id)))];
      const payIds = [...new Set(txs.filter((t) => t.reference_type === "sale_payment" && t.reference_id && !t.forma_pagamento).map((t) => String(t.reference_id)))];
      for (let i = 0; i < saleIds.length; i += 500) {
        const { data, error } = await supabase.from("sales").select("id, payment_method, revenue_generating").eq("company_id", companyId).in("id", saleIds.slice(i, i + 500));
        if (error) throw error;
        data?.forEach((s: any) => { if (s.revenue_generating !== false && s.payment_method) result[`sale:${s.id}`] = s.payment_method; });
      }
      for (let i = 0; i < payIds.length; i += 500) {
        const { data, error } = await supabase.from("sale_receivable_payments").select("id, forma_pagamento").eq("company_id", companyId).in("id", payIds.slice(i, i + 500));
        if (error) throw error;
        data?.forEach((p: any) => { if (p.forma_pagamento) result[`sale_payment:${p.id}`] = p.forma_pagamento; });
      }
      return result;
    },
    enabled: !!companyId && txs.some((t) => (t.reference_type === "sale" || t.reference_type === "sale_payment") && t.reference_id && !t.forma_pagamento),
  });
  const methodOf = (t: any) => t.forma_pagamento || (t.reference_id ? sourceMethods[`${t.reference_type}:${t.reference_id}`] : null);

  // Lucro dos últimos 6 meses (receitas lançadas + vendas sem lançamento − despesas)
  const months6 = useMemo(() => {
    const base = parse(competencia, "yyyy-MM", new Date());
    return Array.from({ length: 6 }, (_, i) => format(subMonths(base, 5 - i), "yyyy-MM"));
  }, [competencia]);
  const { data: hist = { txs: [], sales: [] } } = useQuery({
    queryKey: ["fin-analises-lucro6", companyId, months6.join(",")],
    queryFn: async () => {
      const startH = `${months6[0]}-01T00:00:00`;
      const [txRes, salesRes] = await Promise.all([
        supabase.from("company_financial_transactions").select("tipo, valor, competencia, status, nota_status, reference_id").eq("company_id", companyId).in("competencia", months6).neq("status", "cancelado").limit(10000),
        supabase.from("sales").select("id, total, status, created_at, revenue_generating").eq("company_id", companyId).gte("created_at", startH).lte("created_at", `${end}T23:59:59`).limit(10000),
      ]);
      if (txRes.error) throw txRes.error;
      if (salesRes.error) throw salesRes.error;
      return { txs: ((txRes.data || []) as any[]).filter((t) => !isNotaInvalida(t)), sales: (salesRes.data || []) as any[] };
    },
    enabled: !!companyId,
  });
  const lucroSerie = useMemo(() => {
    const linked = new Set(hist.txs.filter((t: any) => t.tipo === "receita" && t.reference_id).map((t: any) => String(t.reference_id)));
    const validSale = (s: any) => String(s.status || "").toLowerCase() !== "cancelada" && s.revenue_generating !== false && !linked.has(String(s.id));
    let prev: number | null = null;
    return months6.map((m) => {
      const r = hist.txs.filter((t: any) => t.competencia === m && t.tipo === "receita").reduce((a: number, t: any) => a + Number(t.valor || 0), 0)
        + hist.sales.filter((s: any) => String(s.created_at).slice(0, 7) === m && validSale(s)).reduce((a: number, s: any) => a + Number(s.total || 0), 0);
      const d = hist.txs.filter((t: any) => t.competencia === m && t.tipo === "despesa").reduce((a: number, t: any) => a + Number(t.valor || 0), 0);
      const lucro = r - d;
      const variacao = prev !== null && prev !== 0 ? ((lucro - prev) / Math.abs(prev)) * 100 : null;
      prev = lucro;
      return { mes: format(parse(m, "yyyy-MM", new Date()), "MMM/yy", { locale: ptBR }), receitas: r, despesas: d, lucro, margem: r > 0 ? (lucro / r) * 100 : 0, variacao };
    });
  }, [hist, months6]);

  const receitas = txs.filter((t) => t.tipo === "receita");
  const despesas = txs.filter((t) => t.tipo === "despesa");
  const totalReceitasTx = receitas.reduce((s, t) => s + Number(t.valor || 0), 0);
  const totalDespesas = despesas.reduce((s, t) => s + Number(t.valor || 0), 0);

  // Caixa físico: apenas lançamentos pagos e explicitamente em dinheiro (sem conta bancária).
  const isCash = (t: any) =>
    t.status === "pago" && !!methodOf(t) && normalizePaymentMethod(methodOf(t)) === "dinheiro" && !t.bank_account_id;
  const cashIn = receitas.filter(isCash).reduce((s, t) => s + Number(t.valor || 0), 0);
  const cashOut = despesas.filter(isCash).reduce((s, t) => s + Number(t.valor || 0), 0);
  const cashInicial = Number(balance?.caixa_dinheiro_inicial || 0);
  const saldoDinheiro = cashInicial + cashIn - cashOut;

  // Banco: lançamentos pagos que não são dinheiro físico.
  const isBank = (t: any) => t.status === "pago" && !isCash(t);
  const bankIn = receitas.filter(isBank).reduce((s, t) => s + Number(t.valor || 0), 0);
  const bankOut = despesas.filter(isBank).reduce((s, t) => s + Number(t.valor || 0), 0);
  const bankInicial = Number(balance?.caixa_empresa || 0);
  const saldoBanco = bankInicial + bankIn - bankOut;

  // Receitas = lançamentos de receita + vendas sem lançamento vinculado
  // Vendas que já possuem lançamento de receita não são somadas de novo.
  const linkedSaleIds = new Set(receitas.filter((t) => t.reference_id).map((t) => String(t.reference_id)));
  const unlinkedSales = sales.filter((s) => !linkedSaleIds.has(String(s.id)));
  const totalVendas = unlinkedSales.reduce((s, v) => s + Number(v.total || 0), 0);
  const totalReceitas = totalReceitasTx + totalVendas;
  const resultado = totalReceitas - totalDespesas;
  const margem = totalReceitas > 0 ? (resultado / totalReceitas) * 100 : 0;
  const maxRD = Math.max(totalReceitas, totalDespesas, 1);

  const centros = useMemo(() => {
    const map = new Map<string, { nome: string; receitas: number; despesas: number }>();
    txs.forEach((t) => {
      const key = t.cost_center_id || "none";
      const nome = costCenters.find((c: any) => c.id === t.cost_center_id)?.nome || "Sem centro de custo";
      const e = map.get(key) || { nome, receitas: 0, despesas: 0 };
      if (t.tipo === "receita") e.receitas += Number(t.valor || 0);
      if (t.tipo === "despesa") e.despesas += Number(t.valor || 0);
      map.set(key, e);
    });
    return Array.from(map.values()).sort((a, b) => b.despesas + b.receitas - (a.despesas + a.receitas));
  }, [txs, costCenters]);

  const maioresGastos = useMemo(
    () => [...despesas].sort((a, b) => Number(b.valor) - Number(a.valor)).slice(0, 8),
    [despesas]
  );

  const vendasPorDia = useMemo(() => {
    const dias = new Map<string, number>();
    const semana = Array(7).fill(0);
    const add = (dateStr: string | null, valor: number) => {
      if (!dateStr) return;
      const d = String(dateStr).slice(0, 10);
      dias.set(d, (dias.get(d) || 0) + valor);
      semana[getDay(parse(d, "yyyy-MM-dd", new Date()))] += valor;
    };
    unlinkedSales.forEach((s) => add(s.created_at, Number(s.total || 0)));
    receitas.forEach((t) => add(t.data_pagamento || t.data_vencimento, Number(t.valor || 0)));
    const top = Array.from(dias.entries()).sort((a, b) => b[1] - a[1]).slice(0, 5);
    return { top, semana };
  }, [unlinkedSales, receitas]);
  const maxSemana = Math.max(...vendasPorDia.semana, 1);

  const topClientes = useMemo(() => {
    const map = new Map<string, { nome: string; total: number; qtd: number }>();
    sales.forEach((s) => {
      const nome = (s.customer_name || "").trim() || "Consumidor não identificado";
      const key = s.customer_id || nome.toLowerCase();
      const e = map.get(key) || { nome, total: 0, qtd: 0 };
      e.total += Number(s.total || 0);
      e.qtd += 1;
      map.set(key, e);
    });
    return Array.from(map.values()).sort((a, b) => b.total - a.total).slice(0, 10);
  }, [sales]);

  return (
    <div className="space-y-4">
      {/* Saldos */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <Panel title="Saldo da conta (banco)" subtitle={`Abertura + movimentos bancários pagos · ${monthName}`} icon={Landmark}>
          <p className={cn("text-2xl font-semibold tabular-nums", saldoBanco >= 0 ? "text-emerald-600" : "text-rose-600")}>{fmt(saldoBanco)}</p>
          <div className="mt-3 grid grid-cols-3 gap-2 text-xs">
            <div><p className="text-muted-foreground">Abertura</p><p className="font-medium tabular-nums">{fmt(bankInicial)}</p></div>
            <div><p className="text-muted-foreground">Entradas</p><p className="font-medium tabular-nums text-emerald-600">+{fmt(bankIn)}</p></div>
            <div><p className="text-muted-foreground">Saídas</p><p className="font-medium tabular-nums text-rose-600">-{fmt(bankOut)}</p></div>
          </div>
        </Panel>
        <Panel title="Saldo em dinheiro (caixa físico)" subtitle="Somente lançamentos pagos em dinheiro" icon={Banknote}>
          <p className={cn("text-2xl font-semibold tabular-nums", saldoDinheiro >= 0 ? "text-emerald-600" : "text-rose-600")}>{fmt(saldoDinheiro)}</p>
          <div className="mt-3 grid grid-cols-3 gap-2 text-xs">
            <div><p className="text-muted-foreground">Abertura</p><p className="font-medium tabular-nums">{fmt(cashInicial)}</p></div>
            <div><p className="text-muted-foreground">Recebido</p><p className="font-medium tabular-nums text-emerald-600">+{fmt(cashIn)}</p></div>
            <div><p className="text-muted-foreground">Gastos debitados</p><p className="font-medium tabular-nums text-rose-600">-{fmt(cashOut)}</p></div>
          </div>
        </Panel>
      </div>

      {/* Crescimento do lucro */}
      <Panel title="Crescimento do lucro" subtitle="Lucro (receitas − despesas) dos últimos 6 meses e variação mensal" icon={TrendingUp}>
        <div className="h-[280px]">
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart data={lucroSerie} margin={{ top: 24, right: 12, left: 0, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" vertical={false} />
              <XAxis dataKey="mes" tick={{ fontSize: 11, fill: "hsl(var(--muted-foreground))" }} axisLine={false} tickLine={false} />
              <YAxis tick={{ fontSize: 10, fill: "hsl(var(--muted-foreground))" }} axisLine={false} tickLine={false} tickFormatter={(v) => new Intl.NumberFormat("pt-BR", { notation: "compact" }).format(v)} />
              <Tooltip
                contentStyle={{ background: "hsl(var(--popover))", border: "1px solid hsl(var(--border))", borderRadius: 8, fontSize: 12 }}
                formatter={(v: number, name: string) => [fmt(v), name === "lucro" ? "Lucro" : name === "receitas" ? "Receitas" : "Despesas"]}
              />
              <Bar dataKey="lucro" radius={[4, 4, 0, 0]}>
                {lucroSerie.map((p, i) => <Cell key={i} fill={p.lucro >= 0 ? "hsl(152 60% 45%)" : "hsl(350 75% 55%)"} />)}
                <LabelList dataKey="lucro" position="top" style={{ fontSize: 10, fill: "hsl(var(--foreground))" }} formatter={(v: number) => new Intl.NumberFormat("pt-BR", { notation: "compact", style: "currency", currency: "BRL" }).format(v)} />
              </Bar>
              <Line type="monotone" dataKey="lucro" stroke="hsl(var(--primary))" strokeWidth={2} dot={{ r: 3 }} />
            </ComposedChart>
          </ResponsiveContainer>
        </div>
        <div className="mt-3 grid grid-cols-3 gap-2 text-xs sm:grid-cols-6">
          {lucroSerie.map((p) => (
            <div key={p.mes} className="rounded-lg border border-border/60 p-2">
              <p className="capitalize text-muted-foreground">{p.mes}</p>
              <p className={cn("font-semibold tabular-nums", p.lucro >= 0 ? "text-emerald-600" : "text-rose-600")}>{fmt(p.lucro)}</p>
              <p className="text-muted-foreground">Margem {p.margem.toFixed(1)}%</p>
              <p className={cn("font-medium", p.variacao === null ? "text-muted-foreground" : p.variacao >= 0 ? "text-emerald-600" : "text-rose-600")}>
                {p.variacao === null ? "—" : `${p.variacao >= 0 ? "▲" : "▼"} ${Math.abs(p.variacao).toFixed(1)}%`}
              </p>
            </div>
          ))}
        </div>
      </Panel>

      {/* Receitas x Despesas */}
      <Panel title="Receitas x Despesas" subtitle={monthName} icon={Scale}>
        <div className="space-y-3">
          {[
            { label: "Receitas", v: totalReceitas, c: "bg-emerald-500" },
            { label: "Despesas", v: totalDespesas, c: "bg-rose-500" },
          ].map((r) => (
            <div key={r.label}>
              <div className="flex justify-between text-xs"><span>{r.label}</span><span className="font-semibold tabular-nums">{fmt(r.v)}</span></div>
              <div className="mt-1 h-2.5 overflow-hidden rounded-full bg-muted"><div className={cn("h-full rounded-full", r.c)} style={{ width: `${(r.v / maxRD) * 100}%` }} /></div>
            </div>
          ))}
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-3 text-sm">
            <span>Resultado do período: <strong className={resultado >= 0 ? "text-emerald-600" : "text-rose-600"}>{fmt(resultado)}</strong></span>
            <span className="text-muted-foreground">Margem: <strong className="text-foreground">{margem.toFixed(1)}%</strong></span>
          </div>
        </div>
      </Panel>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {/* Centros de custo */}
        <Panel title="Centros de custo" subtitle="Receitas, despesas e saldo do período" icon={Building2}>
          {centros.length === 0 ? <Empty text="Nenhum lançamento no período." /> : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead><tr className="text-left text-muted-foreground"><th className="py-1.5">Centro</th><th className="text-right">Receitas</th><th className="text-right">Despesas</th><th className="text-right">Saldo</th></tr></thead>
                <tbody>
                  {centros.map((c) => {
                    const saldo = c.receitas - c.despesas;
                    return (
                      <tr key={c.nome} className="border-t border-border/60">
                        <td className="py-1.5 font-medium">{c.nome}</td>
                        <td className="text-right tabular-nums text-emerald-600">{fmt(c.receitas)}</td>
                        <td className="text-right tabular-nums text-rose-600">{fmt(c.despesas)}</td>
                        <td className={cn("text-right font-semibold tabular-nums", saldo >= 0 ? "text-emerald-600" : "text-rose-600")}>{fmt(saldo)}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </Panel>

        {/* Maiores gastos */}
        <Panel title="Maiores gastos" subtitle="Despesas de maior valor no mês" icon={Flame}>
          {maioresGastos.length === 0 ? <Empty text="Nenhuma despesa no período." /> : (
            <ul className="space-y-2">
              {maioresGastos.map((t, i) => (
                <li key={t.id} className="flex items-center justify-between gap-3 text-xs">
                  <div className="min-w-0">
                    <p className="truncate font-medium">{i + 1}. {t.descricao || "Sem descrição"}</p>
                    <p className="text-muted-foreground">{t.financial_categories?.nome || "Sem categoria"} · {t.data_vencimento ? format(parse(String(t.data_vencimento).slice(0, 10), "yyyy-MM-dd", new Date()), "dd/MM") : "-"}{t.forma_pagamento ? ` · ${t.forma_pagamento}` : ""}</p>
                  </div>
                  <span className="shrink-0 font-semibold tabular-nums text-rose-600">{fmt(Number(t.valor))}</span>
                </li>
              ))}
            </ul>
          )}
        </Panel>

        {/* Dias que mais vendem */}
        <Panel title="Dias que mais vendem" subtitle="Vendas e receitas por dia" icon={CalendarDays}>
          {vendasPorDia.top.length === 0 ? <Empty text="Sem vendas no período." /> : (
            <div className="space-y-4">
              <div className="flex flex-wrap gap-2">
                {vendasPorDia.top.map(([d, v], i) => (
                  <div key={d} className="rounded-lg border border-border px-3 py-2 text-xs">
                    <p className="text-muted-foreground">{i + 1}º · {format(parse(d, "yyyy-MM-dd", new Date()), "dd/MM (EEE)", { locale: ptBR })}</p>
                    <p className="font-semibold tabular-nums">{fmt(v)}</p>
                  </div>
                ))}
              </div>
              <div className="flex h-28 items-end gap-2">
                {vendasPorDia.semana.map((v, i) => (
                  <div key={i} className="flex flex-1 flex-col items-center gap-1">
                    <div className="w-full rounded-t bg-primary/80" style={{ height: `${(v / maxSemana) * 90}px` }} title={fmt(v)} />
                    <span className="text-[10px] text-muted-foreground">{WEEKDAYS[i]}</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </Panel>

        {/* Top 10 clientes */}
        <Panel title="Top 10 clientes" subtitle="Clientes que mais geraram receita" icon={Users}>
          {topClientes.length === 0 ? <Empty text="Sem vendas com cliente no período." /> : (
            <table className="w-full text-xs">
              <thead><tr className="text-left text-muted-foreground"><th className="py-1.5">Cliente</th><th className="text-right">Vendas</th><th className="text-right">Receita</th><th className="text-right">%</th></tr></thead>
              <tbody>
                {topClientes.map((c, i) => (
                  <tr key={c.nome + i} className="border-t border-border/60">
                    <td className="max-w-[180px] truncate py-1.5 font-medium">{i + 1}. {c.nome}</td>
                    <td className="text-right tabular-nums">{c.qtd}</td>
                    <td className="text-right font-semibold tabular-nums">{fmt(c.total)}</td>
                    <td className="text-right tabular-nums text-muted-foreground">{totalVendas > 0 ? ((c.total / totalVendas) * 100).toFixed(0) : 0}%</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </Panel>
      </div>
    </div>
  );
}
