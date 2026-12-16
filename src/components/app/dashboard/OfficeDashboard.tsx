import { useEffect, useState, type ReactNode } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import {
  AlertTriangle, ArrowRight, Bell, Building2, CalendarClock, CalendarDays, CheckCircle2, ChevronRight, CircleDollarSign, Clock,
  FileText, FileWarning, Headset, HelpCircle, Landmark, LineChart, Loader, PieChart as PieIcon, Search, ShieldAlert, TrendingDown,
  TrendingUp, UserRound, Users, Wrench, type LucideIcon,
} from "lucide-react";
import { Bar, CartesianGrid, Cell, ComposedChart, Line, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { CommandDialog, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command";
import { Progress } from "@/components/ui/progress";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useOfficeDashboard, type AgendaEvent } from "@/hooks/useOfficeDashboard";
import { TONE_CLASS, money } from "@/lib/central-rules";
import {
  competenceLabel, filterObligations, monthShort, obligationSituation, overdueDeliveries,
  type ObligationRow, type ObligationTab, type RegimeKey,
} from "@/lib/office-dashboard-rules";
import { cn } from "@/lib/utils";

export interface DashboardObligation extends ObligationRow { missingCompanies: string[] }
interface Props {
  userName: string;
  month: string;
  monthLabel: string;
  picker: ReactNode;
  rows: DashboardObligation[];
  totalObrigacoes: number;
  totalConcluidas: number;
  totalPendentes: number;
  onOpenPending: () => void;
  shortcuts: Array<{ title: string; path: string }>;
}

const REGIME_COLOR: Record<RegimeKey, string> = {
  simples_nacional: "hsl(var(--primary))",
  mei: "hsl(var(--success))",
  lucro_presumido: "hsl(var(--warning))",
  lucro_real: "hsl(var(--info))",
  outros: "hsl(var(--muted-foreground))",
};
const TZ = "America/Sao_Paulo";
const part = (iso: string, opts: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat("pt-BR", { timeZone: TZ, ...opts }).format(new Date(iso));
const hour = (iso: string) => part(iso, { hour: "2-digit", minute: "2-digit" });

type KpiTone = "solid" | "neutral" | "success" | "warning" | "accent" | "info";
// O fundo do cartão fica opaco (bg-card) e a cor entra por cima, para o texto ter contraste em qualquer tema.
const KPI_TONE: Record<KpiTone, { card: string; fill: string; icon: string }> = {
  solid: { card: "border-transparent bg-primary text-primary-foreground", fill: "bg-gradient-to-br from-primary-foreground/0 to-primary-foreground/15", icon: "bg-primary-foreground/15 text-primary-foreground" },
  neutral: { card: "bg-card", fill: "", icon: "bg-primary/10 text-primary" },
  success: { card: "border-success/30 bg-card", fill: "bg-success/10", icon: "bg-success/20 text-success" },
  warning: { card: "border-warning/35 bg-card", fill: "bg-warning/10", icon: "bg-warning/20 text-warning" },
  accent: { card: "border-accent/30 bg-card", fill: "bg-accent/10", icon: "bg-accent/20 text-accent" },
  info: { card: "border-info/30 bg-card", fill: "bg-info/10", icon: "bg-info/20 text-info" },
};

function Kpi({ tone, icon: Icon, label, value, sub, testId, onClick }: {
  tone: KpiTone; icon: LucideIcon; label: string; value: ReactNode; sub?: ReactNode; testId: string; onClick?: () => void;
}) {
  const t = KPI_TONE[tone];
  const body = (
    <CardContent className={cn("flex h-full items-center gap-3 rounded-[inherit] p-4", t.fill)}>
      <span className={cn("flex h-11 w-11 shrink-0 items-center justify-center rounded-xl", t.icon)}><Icon className="h-5 w-5" /></span>
      <span className="min-w-0 text-left">
        <span className={cn("block text-xs font-medium", tone === "solid" ? "text-primary-foreground/80" : "text-muted-foreground")}>{label}</span>
        <span className="block truncate text-2xl font-bold leading-tight tabular-nums" data-testid={testId}>{value}</span>
        {sub && <span className={cn("mt-0.5 block text-xs", tone === "solid" ? "text-primary-foreground/80" : "text-muted-foreground")}>{sub}</span>}
      </span>
    </CardContent>
  );
  return (
    <Card className={cn("overflow-hidden shadow-sm", t.card, onClick && "transition-shadow hover:shadow-md")}>
      {onClick ? <button type="button" onClick={onClick} className="h-full w-full rounded-[inherit] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">{body}</button> : body}
    </Card>
  );
}

function Panel({ icon: Icon, title, action, children, className, id }: {
  icon: LucideIcon; title: string; action?: ReactNode; children: ReactNode; className?: string; id?: string;
}) {
  return (
    <Card id={id} className={cn("shadow-sm", className)}>
      <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2 space-y-0 p-4 pb-3">
        <CardTitle className="flex items-center gap-2 text-base"><Icon className="h-4 w-4 text-primary" />{title}</CardTitle>
        {action}
      </CardHeader>
      <CardContent className="p-4 pt-0">{children}</CardContent>
    </Card>
  );
}

function Guard({ query, children, rows = 3 }: { query: { isLoading: boolean; isError: boolean }; children: ReactNode; rows?: number }) {
  if (query.isLoading) return <div className="space-y-2">{Array.from({ length: rows }, (_, i) => <Skeleton key={i} className="h-8 w-full" />)}</div>;
  if (query.isError) return <p className="py-4 text-sm text-destructive">Não foi possível carregar estes dados.</p>;
  return <>{children}</>;
}

function Ring({ pct }: { pct: number | null }) {
  const r = 26, c = 2 * Math.PI * r;
  const color = pct === null ? "text-muted-foreground" : pct >= 90 ? "text-success" : pct >= 75 ? "text-info" : pct >= 50 ? "text-warning" : "text-destructive";
  return (
    <span className="relative flex h-16 w-16 shrink-0 items-center justify-center">
      <svg viewBox="0 0 64 64" className="h-16 w-16 -rotate-90" aria-hidden>
        <circle cx="32" cy="32" r={r} fill="none" strokeWidth="6" className="stroke-muted" />
        {pct !== null && <circle cx="32" cy="32" r={r} fill="none" strokeWidth="6" strokeLinecap="round" stroke="currentColor" className={color} strokeDasharray={c} strokeDashoffset={c * (1 - pct / 100)} />}
      </svg>
      <span className="absolute text-sm font-bold tabular-nums">{pct === null ? "—" : `${pct}%`}</span>
    </span>
  );
}

const moreLink = "inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline";
const SITUATION = {
  concluida: { label: "Concluída", tone: TONE_CLASS.success },
  andamento: { label: "Em andamento", tone: TONE_CLASS.warning },
  pendente: { label: "Pendente", tone: TONE_CLASS.danger },
} as const;
const TABS: Array<{ key: ObligationTab; label: string }> = [
  { key: "todas", label: "Todas" }, { key: "a_vencer", label: "A vencer" }, { key: "andamento", label: "Em andamento" }, { key: "concluidas", label: "Concluídas" },
];

function AgendaRow({ event }: { event: AgendaEvent }) {
  const done = event.status === "concluido";
  const time = event.all_day ? "Dia todo"
    : event.event_type === "prazo" ? `Até ${hour(event.start_date)}`
    : event.end_date ? `${hour(event.start_date)} – ${hour(event.end_date)}` : hour(event.start_date);
  return (
    <li className="flex items-center gap-3 rounded-lg bg-muted/40 p-2">
      <span className="flex w-11 shrink-0 flex-col items-center rounded-md bg-card py-1 text-primary shadow-sm">
        <span className="text-base font-bold leading-none">{part(event.start_date, { day: "2-digit" })}</span>
        <span className="text-[10px] font-semibold uppercase">{part(event.start_date, { month: "short" }).replace(".", "")}</span>
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm font-medium">{event.title}</span>
        <span className="flex items-center gap-1 text-xs text-muted-foreground"><Clock className="h-3 w-3" />{time}</span>
      </span>
      {done ? <CheckCircle2 className="h-4 w-4 shrink-0 text-success" aria-label="Concluído" /> : <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden />}
    </li>
  );
}

export function OfficeDashboard({ userName, month, monthLabel, picker, rows, totalObrigacoes, totalConcluidas, totalPendentes, onOpenPending, shortcuts }: Props) {
  const d = useOfficeDashboard(month, true);
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const set = (key: string, value: string | null) =>
    setParams((prev) => { const next = new URLSearchParams(prev); if (value) next.set(key, value); else next.delete(key); return next; }, { replace: true });
  const tab = (TABS.find((t) => t.key === params.get("ob"))?.key ?? "todas") as ObligationTab;
  const sector = params.get("setor") ?? "todos";
  const span = params.get("meses") === "12" ? 12 : 6;
  const [searchOpen, setSearchOpen] = useState(false);
  const [showAll, setShowAll] = useState(false);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") { e.preventDefault(); setSearchOpen((v) => !v); }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const pctGeral = totalObrigacoes > 0 ? Math.round((totalConcluidas / totalObrigacoes) * 100) : 0;
  const filtered = filterObligations(rows, tab, d.today);
  const visible = showAll ? filtered : filtered.slice(0, 8);
  const overdue = overdueDeliveries(rows, d.today);
  const team = d.team.data ?? [];
  const sectors = Array.from(new Set(team.map((m) => m.sector))).sort();
  const teamShown = team.filter((m) => sector === "todos" || m.sector === sector);
  const series = d.series.slice(-span).map((s) => ({ ...s, label: monthShort(s.month) }));
  const regimesWithData = d.regimes.filter((r) => r.count > 0);
  const alerts = [
    { key: "obrigacoes", icon: AlertTriangle, tone: "text-destructive", count: overdue, one: "obrigação vencida", many: "obrigações vencidas", onClick: onOpenPending },
    { key: "guias", icon: FileWarning, tone: "text-warning", count: d.alerts.data?.guiasVencidas ?? 0, one: "guia vencida sem pagamento", many: "guias vencidas sem pagamento", to: "/app/fiscal" },
    { key: "certificados", icon: ShieldAlert, tone: "text-warning", count: d.certificatesToRenew + (d.alerts.data?.certidoes ?? 0), one: "certificado ou certidão a renovar", many: "certificados e certidões a renovar", to: "/app/certificados" },
    { key: "honorarios", icon: CircleDollarSign, tone: "text-info", count: d.finance.emAtraso > 0 ? 1 : 0, text: d.finance.emAtraso > 0 ? `${money(d.finance.emAtraso)} em honorários atrasados` : "Nenhum honorário em atraso", to: "/app/gestao-financeira-interna" },
  ];
  const alertTotal = overdue + (d.alerts.data?.guiasVencidas ?? 0) + d.certificatesToRenew + (d.alerts.data?.certidoes ?? 0);
  const change = d.financeChange;

  return (
    <div className="space-y-4">
      {/* Cabeçalho */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-foreground">Olá, {userName}!</h1>
          <p className="text-sm text-muted-foreground">Bem-vindo(a) à central do escritório de contabilidade.</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="outline" onClick={() => setSearchOpen(true)} className="h-10 w-full justify-start gap-2 bg-card text-muted-foreground sm:w-80">
            <Search className="h-4 w-4" />
            <span className="flex-1 truncate text-left font-normal">Buscar empresa ou área do sistema…</span>
            <kbd className="hidden rounded border bg-muted px-1.5 text-[10px] font-medium sm:inline">Ctrl + K</kbd>
          </Button>
          <Button variant="outline" size="icon" className="relative h-10 w-10 bg-card" aria-label={`Alertas e pendências: ${alertTotal}`}
            onClick={() => document.getElementById("alertas-pendencias")?.scrollIntoView({ behavior: "smooth", block: "center" })}>
            <Bell className="h-4 w-4" />
            {alertTotal > 0 && <span className="absolute -right-1 -top-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-destructive px-1 text-[10px] font-bold text-destructive-foreground">{alertTotal > 99 ? "99+" : alertTotal}</span>}
          </Button>
          <Button asChild variant="outline" size="icon" className="h-10 w-10 bg-card"><Link to="/app/manual" aria-label="Manual do sistema"><HelpCircle className="h-4 w-4" /></Link></Button>
          <Button asChild variant="outline" size="icon" className="h-10 w-10 bg-card"><Link to="/app/ferramentas" aria-label="Ferramentas"><Wrench className="h-4 w-4" /></Link></Button>
          <div className="rounded-md border bg-card">{picker}</div>
        </div>
      </div>

      {/* Indicadores */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-6">
        <Kpi tone="solid" icon={Building2} label="Empresas ativas" testId="kpi-empresas" value={d.base.isLoading ? "…" : d.activeCompanies}
          sub={<span className="inline-flex items-center gap-1"><TrendingUp className="h-3 w-3" />+{d.newCompanies} no mês</span>} />
        <Kpi tone="neutral" icon={Users} label="Clientes com acesso" testId="kpi-clientes" value={d.base.isLoading ? "…" : d.clients}
          sub={<span className="inline-flex items-center gap-1 text-success"><TrendingUp className="h-3 w-3" />+{d.newClients} no mês</span>} />
        <Kpi tone="success" icon={CheckCircle2} label="Obrigações em dia" testId="kpi-em-dia" value={`${pctGeral}%`} sub={`${totalConcluidas} de ${totalObrigacoes}`} />
        <Kpi tone="warning" icon={AlertTriangle} label="Pendentes" testId="kpi-pendentes" value={totalPendentes} sub="Ver empresas" onClick={onOpenPending} />
        <Kpi tone="accent" icon={CalendarClock} label="Vencem esta semana" testId="kpi-semana" value={d.weekData.isLoading ? "…" : d.weekData.data?.dueThisWeek ?? 0} sub="Tarefas e guias" />
        <Kpi tone="info" icon={CircleDollarSign} label="Faturamento do mês" testId="kpi-faturamento" value={d.financeQuery.isLoading ? "…" : money(d.finance.faturamento)}
          sub={change === null ? "Sem mês anterior para comparar" : (
            <span className={cn("inline-flex items-center gap-1", change >= 0 ? "text-success" : "text-destructive")}>
              {change >= 0 ? <TrendingUp className="h-3 w-3" /> : <TrendingDown className="h-3 w-3" />}
              {change >= 0 ? "+" : ""}{change.toLocaleString("pt-BR")}% vs. mês anterior
            </span>
          )} />
      </div>

      {/* Equipe */}
      <Panel icon={Users} title="Desempenho da Equipe" action={
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs capitalize text-muted-foreground">{monthLabel}</span>
          <Select value={sector} onValueChange={(v) => set("setor", v === "todos" ? null : v)}>
            <SelectTrigger className="h-8 w-44" aria-label="Setor"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="todos">Todos os setores</SelectItem>
              {sectors.map((s) => <SelectItem key={s} value={s}>{s}</SelectItem>)}
            </SelectContent>
          </Select>
          <Link to="/app/usuarios" className={moreLink}>Ver equipe <ArrowRight className="h-3 w-3" /></Link>
        </div>
      }>
        <Guard query={d.team}>
          {teamShown.length === 0 ? <p className="py-4 text-sm text-muted-foreground">Nenhum colaborador neste setor.</p> : (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-5">
              {teamShown.map((m) => (
                <div key={m.id} className="rounded-xl border bg-card p-3" data-testid={`equipe-${m.name}`}>
                  <div className="flex items-center gap-3">
                    <Avatar className="h-10 w-10">
                      {m.avatar && <AvatarImage src={m.avatar} alt="" />}
                      <AvatarFallback className="bg-primary/10 text-sm font-semibold text-primary">{m.name.split(" ").slice(0, 2).map((p) => p[0]).join("").toUpperCase()}</AvatarFallback>
                    </Avatar>
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold">{m.name}</p>
                      <Badge variant="secondary" className={cn("px-1.5 py-0 text-[10px]", TONE_CLASS.info)}>{m.sector}</Badge>
                    </div>
                  </div>
                  <div className="mt-3 flex items-center gap-3">
                    <Ring pct={m.pct} />
                    <dl className="min-w-0 space-y-1 text-xs">
                      <div className="flex items-center gap-1.5"><UserRound className="h-3.5 w-3.5 text-muted-foreground" /><dt className="text-muted-foreground">Empresas:</dt><dd className="font-semibold">{m.empresas}</dd></div>
                      <div className="flex items-center gap-1.5"><CheckCircle2 className="h-3.5 w-3.5 text-success" /><dt className="text-muted-foreground">Concluídas:</dt><dd className="font-semibold">{m.concluidas}</dd></div>
                      <div className="flex items-center gap-1.5"><Loader className="h-3.5 w-3.5 text-info" /><dt className="text-muted-foreground">Em progresso:</dt><dd className="font-semibold">{m.emProgresso}</dd></div>
                    </dl>
                  </div>
                </div>
              ))}
            </div>
          )}
        </Guard>
      </Panel>

      {/* Obrigações, agenda e resumo */}
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
        <Panel icon={FileText} title="Obrigações Fiscais e Acessórias do Mês" className="xl:col-span-7 2xl:col-span-6"
          action={<span className="text-xs capitalize text-muted-foreground">{monthLabel}</span>}>
          <div className="mb-3 flex flex-wrap gap-1.5" role="tablist" aria-label="Situação das obrigações">
            {TABS.map((t) => {
              const n = filterObligations(rows, t.key, d.today).length;
              return (
                <button key={t.key} type="button" role="tab" aria-selected={tab === t.key} onClick={() => { set("ob", t.key === "todas" ? null : t.key); setShowAll(false); }}
                  className={cn("inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium transition-colors",
                    tab === t.key ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground hover:text-foreground")}>
                  {t.label}
                  <span className={cn("rounded px-1 text-[10px] tabular-nums", tab === t.key ? "bg-primary-foreground/20" : "bg-background")}>{n}</span>
                </button>
              );
            })}
          </div>
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Obrigação</TableHead><TableHead>Competência</TableHead><TableHead className="text-center">Empresas</TableHead>
                  <TableHead className="min-w-[180px]">Progresso</TableHead><TableHead className="text-right">Status</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {visible.length === 0 ? (
                  <TableRow><TableCell colSpan={5} className="py-6 text-center text-muted-foreground">Nenhuma obrigação nesta situação.</TableCell></TableRow>
                ) : visible.map((ob) => {
                  const pct = ob.total > 0 ? Math.round((ob.concluido / ob.total) * 100) : 0;
                  const s = SITUATION[obligationSituation(ob)];
                  return (
                    <TableRow key={ob.nome}>
                      <TableCell className="text-sm font-medium">{ob.nome}</TableCell>
                      <TableCell className="text-sm tabular-nums">{competenceLabel(month)}</TableCell>
                      <TableCell className="text-center text-sm tabular-nums">{ob.total}</TableCell>
                      <TableCell>
                        <div className="flex items-center gap-2">
                          <Progress value={pct} className="h-2 flex-1" />
                          <span className="whitespace-nowrap text-xs tabular-nums text-muted-foreground">{ob.concluido}/{ob.total} ({pct}%)</span>
                        </div>
                      </TableCell>
                      <TableCell className="text-right"><Badge variant="secondary" className={cn("whitespace-nowrap", s.tone)}>{s.label}</Badge></TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </div>
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
            {filtered.length > 8
              ? <button type="button" className={moreLink} onClick={() => setShowAll((v) => !v)}>{showAll ? "Mostrar menos" : `Ver todas as obrigações (${filtered.length})`}</button>
              : <span />}
            <Link to="/app/fiscal" className={moreLink}>Abrir o Fiscal <ArrowRight className="h-3 w-3" /></Link>
          </div>
        </Panel>

        <Panel icon={CalendarDays} title="Agenda da Semana" className="xl:col-span-5 2xl:col-span-3"
          action={<Link to="/app/agenda" className={moreLink}>Ver agenda <ArrowRight className="h-3 w-3" /></Link>}>
          <Guard query={d.weekData} rows={4}>
            {(d.weekData.data?.agenda.length ?? 0) === 0
              ? <p className="py-6 text-center text-sm text-muted-foreground">Nenhum compromisso nesta semana.</p>
              : <ul className="space-y-2">{d.weekData.data!.agenda.map((e) => <AgendaRow key={e.id} event={e} />)}</ul>}
          </Guard>
        </Panel>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:col-span-12 2xl:col-span-3 2xl:grid-cols-1">
          <Panel icon={Landmark} title="Resumo do Escritório">
            <p className="mb-2 text-xs text-muted-foreground">Empresas por regime</p>
            <Guard query={d.base} rows={5}>
              <ul className="space-y-2">
                {d.regimes.map((r) => (
                  <li key={r.key} className="grid grid-cols-[minmax(0,1fr)_2rem_minmax(3rem,1fr)_2.5rem] items-center gap-2 text-xs">
                    <span className="truncate">{r.label}</span>
                    <span className="text-right font-semibold tabular-nums">{r.count}</span>
                    <Progress value={r.pct} className="h-1.5" />
                    <span className="text-right tabular-nums text-muted-foreground">{r.pct}%</span>
                  </li>
                ))}
              </ul>
            </Guard>
          </Panel>
          <Panel icon={CircleDollarSign} title="Faturamento e Financeiro">
            <Guard query={d.financeQuery} rows={4}>
              <dl className="space-y-2 text-sm">
                <div className="flex items-center justify-between gap-2"><dt className="text-muted-foreground">Faturamento do mês</dt><dd className="font-bold tabular-nums" data-testid="fin-faturamento">{money(d.finance?.faturamento)}</dd></div>
                <div className="flex items-center justify-between gap-2"><dt className="text-muted-foreground">A receber</dt><dd className="font-bold tabular-nums" data-testid="fin-a-receber">{money(d.finance?.aReceber)}</dd></div>
                <div className="flex items-center justify-between gap-2"><dt className="text-muted-foreground">Recebido</dt><dd className="font-bold tabular-nums text-success" data-testid="fin-recebido">{money(d.finance?.recebido)}</dd></div>
                <div className="flex items-center justify-between gap-2"><dt className="text-muted-foreground">Em atraso</dt><dd className="font-bold tabular-nums text-destructive" data-testid="fin-em-atraso">{money(d.finance?.emAtraso)}</dd></div>
              </dl>
              <Link to="/app/gestao-financeira-interna" className={cn(moreLink, "mt-3")}>Abrir gestão financeira <ArrowRight className="h-3 w-3" /></Link>
            </Guard>
          </Panel>
        </div>
      </div>

      {/* Gráficos, atendimentos e alertas */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 2xl:grid-cols-4">
        <Panel icon={LineChart} title="Evolução do Faturamento" action={
          <div className="flex rounded-md bg-muted p-0.5" role="group" aria-label="Período do gráfico">
            {[6, 12].map((n) => (
              <button key={n} type="button" aria-pressed={span === n} onClick={() => set("meses", n === 12 ? "12" : null)}
                className={cn("rounded px-2 py-1 text-xs font-medium", span === n ? "bg-primary text-primary-foreground" : "text-muted-foreground")}>{n} meses</button>
            ))}
          </div>
        }>
          <Guard query={d.financeQuery} rows={5}>
            <div className="h-56" data-testid="grafico-faturamento">
              <ResponsiveContainer width="100%" height="100%">
                <ComposedChart data={series} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                  <CartesianGrid vertical={false} stroke="hsl(var(--border))" />
                  <XAxis dataKey="label" tickLine={false} axisLine={false} tick={{ fontSize: 11, fill: "hsl(var(--muted-foreground))" }} />
                  <YAxis width={48} tickLine={false} axisLine={false} tick={{ fontSize: 11, fill: "hsl(var(--muted-foreground))" }}
                    tickFormatter={(v: number) => (v >= 1000 ? `${Math.round(v / 100) / 10} mil` : String(v))} />
                  <Tooltip formatter={(v: number, name: string) => [money(v), name]} cursor={{ fill: "hsl(var(--muted))" }}
                    contentStyle={{ background: "hsl(var(--popover))", border: "1px solid hsl(var(--border))", borderRadius: 8, fontSize: 12, color: "hsl(var(--popover-foreground))" }} />
                  <Bar dataKey="faturamento" name="Faturado" fill="hsl(var(--primary))" radius={[4, 4, 0, 0]} maxBarSize={36} isAnimationActive={false} />
                  <Line dataKey="recebido" name="Recebido" stroke="hsl(var(--success))" strokeWidth={2} dot={{ r: 3 }} isAnimationActive={false} />
                </ComposedChart>
              </ResponsiveContainer>
            </div>
            <p className="mt-2 flex gap-4 text-xs text-muted-foreground">
              <span className="inline-flex items-center gap-1.5"><span className="h-2 w-2 rounded-sm bg-primary" />Faturado</span>
              <span className="inline-flex items-center gap-1.5"><span className="h-2 w-2 rounded-full bg-success" />Recebido</span>
            </p>
          </Guard>
        </Panel>

        <Panel icon={PieIcon} title="Empresas por Regime Tributário">
          <Guard query={d.base} rows={5}>
            <div className="flex flex-wrap items-center gap-4">
              <div className="relative h-40 w-40 shrink-0">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie data={regimesWithData.length ? regimesWithData : [{ key: "outros", count: 1 }]} dataKey="count" nameKey="label" innerRadius={50} outerRadius={76} paddingAngle={2} stroke="none" isAnimationActive={false}>
                      {(regimesWithData.length ? regimesWithData : [{ key: "outros" as RegimeKey }]).map((r) => <Cell key={r.key} fill={regimesWithData.length ? REGIME_COLOR[r.key] : "hsl(var(--muted))"} />)}
                    </Pie>
                  </PieChart>
                </ResponsiveContainer>
                <span className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
                  <span className="text-2xl font-bold tabular-nums" data-testid="regime-total">{d.activeCompanies}</span>
                  <span className="text-xs text-muted-foreground">Empresas</span>
                </span>
              </div>
              <ul className="min-w-[10rem] flex-1 space-y-1.5 text-xs">
                {d.regimes.map((r) => (
                  <li key={r.key} className="flex items-center gap-2">
                    <span className="h-2.5 w-2.5 shrink-0 rounded-sm" style={{ background: REGIME_COLOR[r.key] }} />
                    <span className="flex-1 truncate">{r.label}</span>
                    <span className="font-semibold tabular-nums">{r.count} ({r.pct}%)</span>
                  </li>
                ))}
              </ul>
            </div>
          </Guard>
        </Panel>

        <Panel icon={Headset} title="Atendimentos (Chamados)" action={<Link to="/app/conversas" className={moreLink}>Ver todos <ArrowRight className="h-3 w-3" /></Link>}>
          <Guard query={d.requests} rows={4}>
            <ul className="space-y-2">
              {[
                { label: "Abertos", value: d.requests.data?.abertos ?? 0, tone: TONE_CLASS.danger, id: "abertos" },
                { label: "Em atendimento", value: d.requests.data?.emAtendimento ?? 0, tone: TONE_CLASS.info, id: "em-atendimento" },
                { label: "Aguardando cliente", value: d.requests.data?.aguardandoCliente ?? 0, tone: TONE_CLASS.warning, id: "aguardando" },
                { label: "Concluídos (mês)", value: d.requests.data?.concluidosMes ?? 0, tone: TONE_CLASS.success, id: "concluidos" },
              ].map((r) => (
                <li key={r.id} className="flex items-center justify-between rounded-lg border px-3 py-2 text-sm">
                  <span>{r.label}</span>
                  <Badge variant="secondary" className={cn("tabular-nums", r.tone)} data-testid={`chamados-${r.id}`}>{r.value}</Badge>
                </li>
              ))}
            </ul>
          </Guard>
        </Panel>

        <Panel icon={Bell} title="Alertas e Pendências" id="alertas-pendencias">
          <ul className="space-y-2">
            {alerts.map((a) => {
              const text = a.text ?? `${a.count} ${a.count === 1 ? a.one : a.many}`;
              const inner = (
                <>
                  <a.icon className={cn("h-4 w-4 shrink-0", a.count > 0 ? a.tone : "text-muted-foreground")} />
                  <span className={cn("flex-1 text-left text-sm", a.count === 0 && "text-muted-foreground")}>{text}</span>
                  <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground" />
                </>
              );
              const cls = "flex w-full items-center gap-2 rounded-lg border px-3 py-2 transition-colors hover:bg-muted/60";
              return (
                <li key={a.key} data-testid={`alerta-${a.key}`}>
                  {a.to ? <Link to={a.to} className={cls}>{inner}</Link> : <button type="button" onClick={a.onClick} className={cls}>{inner}</button>}
                </li>
              );
            })}
          </ul>
        </Panel>
      </div>

      <CommandDialog open={searchOpen} onOpenChange={setSearchOpen}>
        <CommandInput placeholder="Buscar empresa ou área do sistema…" />
        <CommandList>
          <CommandEmpty>Nada encontrado.</CommandEmpty>
          <CommandGroup heading="Empresas">
            {(d.base.data?.companies ?? []).map((c) => (
              <CommandItem key={c.id} value={`${c.razao_social} ${c.nome_fantasia ?? ""} ${c.id}`} onSelect={() => { setSearchOpen(false); navigate(`/app/empresas/${c.id}`); }}>
                <Building2 className="mr-2 h-4 w-4" />{c.nome_fantasia || c.razao_social}
              </CommandItem>
            ))}
          </CommandGroup>
          <CommandGroup heading="Áreas do sistema">
            {shortcuts.map((s) => (
              <CommandItem key={s.path} value={s.title} onSelect={() => { setSearchOpen(false); navigate(s.path); }}>
                <ArrowRight className="mr-2 h-4 w-4" />{s.title}
              </CommandItem>
            ))}
          </CommandGroup>
        </CommandList>
      </CommandDialog>
    </div>
  );
}
