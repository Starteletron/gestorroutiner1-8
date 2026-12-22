import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { format, endOfMonth, parse } from "date-fns";
import { AlertTriangle, CalendarClock, HandCoins, Receipt, TrendingDown, Wallet } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent } from "@/components/ui/card";
import FinanceiroShell from "@/components/app/financeiro/FinanceiroShell";
import FinanceiroAnalises from "@/components/app/financeiro/FinanceiroAnalises";
import { useSaleReceivables } from "@/hooks/useSaleReceivables";
import { useManualReceivables, useReceivedReceipts } from "@/hooks/useManualReceivables";
import { cn } from "@/lib/utils";

const brl = (v: number) => (Number(v) || 0).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const todayBr = () => new Date().toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo" });

function Kpi({ label, value, icon: Icon, tone, hint }: { label: string; value: string; icon: any; tone: string; hint?: string }) {
  return (
    <Card className="border-border/70 shadow-sm">
      <CardContent className="flex items-start gap-3 p-4">
        <div className={cn("flex h-10 w-10 shrink-0 items-center justify-center rounded-lg", tone)}>
          <Icon className="h-5 w-5" />
        </div>
        <div className="min-w-0">
          <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">{label}</p>
          <p className="truncate text-lg font-bold tabular-nums text-foreground sm:text-xl">{value}</p>
          {hint && <p className="text-[11px] text-muted-foreground">{hint}</p>}
        </div>
      </CardContent>
    </Card>
  );
}

function VisaoGeralContent({ companyId, competencia }: { companyId: string; competencia: string }) {
  const today = todayBr();
  const monthStart = `${competencia}-01`;
  const monthEnd = format(endOfMonth(parse(competencia, "yyyy-MM", new Date())), "yyyy-MM-dd");

  const { data: sales = [] } = useSaleReceivables([companyId]);
  const { data: manual = [] } = useManualReceivables([companyId]);
  const { data: receipts = [] } = useReceivedReceipts([companyId], monthStart, monthEnd);

  const { data: expenses = [] } = useQuery({
    queryKey: ["fin-overview-expenses", companyId, competencia],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("company_financial_transactions")
        .select("id, valor, status, nota_status, data_pagamento")
        .eq("company_id", companyId)
        .eq("competencia", competencia)
        .eq("tipo", "despesa")
        .neq("status", "cancelado");
      if (error) throw error;
      return ((data || []) as any[]).filter((t) => !["cancelada", "inutilizada"].includes(String(t.nota_status || "").toLowerCase()));
    },
    enabled: !!companyId,
  });

  const { data: balance } = useQuery({
    queryKey: ["fin-overview-balance", companyId, competencia],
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

  const kpis = useMemo(() => {
    const rows = [
      ...sales.map((s: any) => ({ saldo: Number(s.saldo || 0), due: s.due_date || null })),
      ...manual.map((m: any) => ({ saldo: Number(m.valor || 0), due: m.data_vencimento || null })),
    ].filter((r) => r.saldo > 0);
    const total = rows.reduce((s, r) => s + r.saldo, 0);
    const vencido = rows.filter((r) => r.due && r.due < today).reduce((s, r) => s + r.saldo, 0);
    const recebido = receipts.reduce((s, r: any) => s + Number(r.valor || 0), 0);
    const despesas = expenses.reduce((s, t: any) => s + Number(t.valor || 0), 0);
    const despesasPagas = expenses.filter((t: any) => t.status === "pago").reduce((s, t: any) => s + Number(t.valor || 0), 0);
    const saldo = balance ? Number(balance.caixa_empresa || 0) + recebido - despesasPagas : null;
    return { total, vencido, aVencer: total - vencido, recebido, despesas, saldo };
  }, [sales, manual, receipts, expenses, balance, today]);

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
        <Kpi label="Total a receber" value={brl(kpis.total)} icon={HandCoins} tone="bg-primary/10 text-primary" hint="Saldo em aberto de vendas e títulos" />
        <Kpi label="Total vencido" value={brl(kpis.vencido)} icon={AlertTriangle} tone="bg-rose-500/10 text-rose-600" hint="Títulos com vencimento passado" />
        <Kpi label="Total a vencer" value={brl(kpis.aVencer)} icon={CalendarClock} tone="bg-amber-500/10 text-amber-600" hint="Títulos ainda no prazo" />
        <Kpi label="Recebido no mês" value={brl(kpis.recebido)} icon={Wallet} tone="bg-emerald-500/10 text-emerald-600" hint="Baixas registradas na competência" />
        <Kpi label="Total de despesas" value={brl(kpis.despesas)} icon={Receipt} tone="bg-rose-500/10 text-rose-600" hint="Lançamentos de despesa do mês" />
        <Kpi
          label="Saldo financeiro"
          value={kpis.saldo === null ? "—" : brl(kpis.saldo)}
          icon={TrendingDown}
          tone="bg-sky-500/10 text-sky-600"
          hint={kpis.saldo === null ? "Sem saldo inicial cadastrado no mês" : "Saldo inicial + recebimentos − despesas pagas"}
        />
      </div>
      <FinanceiroAnalises companyId={companyId} competencia={competencia} />
    </div>
  );
}

export default function FinanceiroVisaoGeral() {
  return (
    <FinanceiroShell title="Financeiro" subtitle="Visão geral do mês: títulos, recebimentos, despesas e indicadores">
      {({ companyId, competencia }) => <VisaoGeralContent companyId={companyId} competencia={competencia} />}
    </FinanceiroShell>
  );
}
