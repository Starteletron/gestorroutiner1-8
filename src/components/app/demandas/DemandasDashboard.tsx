import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { format, differenceInDays, differenceInHours, startOfMonth, endOfMonth, subMonths, startOfDay, isAfter, isBefore } from "date-fns";
import { ptBR } from "date-fns/locale";
import {
  ClipboardList,
  AlertTriangle,
  Flame,
  CalendarOff,
  CalendarClock,
  UserX,
  CheckCircle2,
  Timer,
  Target,
  LinkIcon,
  Link2Off,
} from "lucide-react";
import { cn } from "@/lib/utils";
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  PieChart,
  Pie,
  Cell,
  LineChart,
  Line,
  CartesianGrid,
} from "recharts";

interface Props {
  demands: any[];
  companyMap: Record<string, any>;
  internalUserMap: Record<string, any>;
  departamento: string;
  tenantId?: string | null;
  companyId: string;
}

const STATUS_COLORS: Record<string, string> = {
  pendente: "#f59e0b",
  em_andamento: "#3b82f6",
  concluido: "#10b981",
  cancelado: "#6b7280",
};

const PRIORITY_COLORS: Record<string, string> = {
  alta: "#ef4444",
  media: "#f59e0b",
  baixa: "#3b82f6",
};

const PIE_PALETTE = ["#3b82f6", "#10b981", "#f59e0b", "#ef4444", "#8b5cf6", "#06b6d4", "#ec4899", "#84cc16"];

const isOpen = (d: any) => d.status !== "concluido" && d.status !== "cancelado";

export default function DemandasDashboard({
  demands,
  companyMap,
  internalUserMap,
  departamento,
  tenantId,
  companyId,
}: Props) {
  // Fetch calendar events of same departamento (and tenant scope via companies)
  const { data: events = [] } = useQuery({
    queryKey: ["dash-calendar-events", departamento, tenantId, companyId],
    queryFn: async () => {
      let q = supabase
        .from("calendar_events")
        .select("id, subject, title, start_date, end_date, company_id, departamento")
        .eq("departamento", departamento as any);
      if (companyId !== "all") q = q.eq("company_id", companyId);
      const { data, error } = await q;
      if (error) throw error;
      return data || [];
    },
  });

  const now = new Date();
  const in7days = new Date();
  in7days.setDate(now.getDate() + 7);
  const monthStart = startOfMonth(now);
  const monthEnd = endOfMonth(now);

  // ============ EXECUTIVE KPIs ============
  const openDemands = demands.filter(isOpen);
  const overdue = openDemands.filter((d) => d.prazo && new Date(d.prazo) < now);
  const highPriority = openDemands.filter((d) => d.prioridade === "alta");
  const noDeadline = openDemands.filter((d) => !d.prazo);
  const noResponsible = openDemands.filter(
    (d) => !d.responsavel_id && !d.responsavel_internal_id
  );
  const nearDue = openDemands.filter(
    (d) => d.prazo && new Date(d.prazo) >= now && new Date(d.prazo) <= in7days
  );

  const concluded = demands.filter((d) => d.status === "concluido");
  const concludedThisMonth = concluded.filter(
    (d) =>
      d.concluido_em &&
      isAfter(new Date(d.concluido_em), monthStart) &&
      isBefore(new Date(d.concluido_em), monthEnd)
  );

  // Avg resolution time (hours)
  const resolutionTimes = concluded
    .filter((d) => d.concluido_em && d.created_at)
    .map((d) => differenceInHours(new Date(d.concluido_em), new Date(d.created_at)))
    .filter((h) => h >= 0);
  const avgResolutionHours =
    resolutionTimes.length > 0
      ? Math.round(resolutionTimes.reduce((a, b) => a + b, 0) / resolutionTimes.length)
      : 0;
  const avgResolutionLabel =
    avgResolutionHours >= 48
      ? `${Math.round(avgResolutionHours / 24)}d`
      : `${avgResolutionHours}h`;

  // SLA %: concluded with prazo defined, finished on or before prazo
  const concludedWithDeadline = concluded.filter((d) => d.prazo && d.concluido_em);
  const onTime = concludedWithDeadline.filter(
    (d) => new Date(d.concluido_em) <= new Date(d.prazo)
  );
  const slaPct =
    concludedWithDeadline.length > 0
      ? Math.round((onTime.length / concludedWithDeadline.length) * 100)
      : 0;

  // Calendar linkage
  const { eventsWithoutDemand, demandsWithoutEvent } = useMemo(() => {
    const normalize = (s?: string | null) =>
      (s || "").toLowerCase().trim().replace(/\s+/g, " ");
    const demandKeys = new Set<string>();
    demands.forEach((d) => {
      if (d.titulo) demandKeys.add(`${d.company_id}|${normalize(d.titulo)}`);
      if (d.prazo)
        demandKeys.add(`${d.company_id}|date|${format(new Date(d.prazo), "yyyy-MM-dd")}`);
    });
    const eventKeys = new Set<string>();
    events.forEach((e: any) => {
      const t = normalize(e.subject || e.title);
      if (t) eventKeys.add(`${e.company_id}|${t}`);
      if (e.start_date)
        eventKeys.add(
          `${e.company_id}|date|${format(new Date(e.start_date), "yyyy-MM-dd")}`
        );
    });
    const eWithout = events.filter((e: any) => {
      const t = normalize(e.subject || e.title);
      const k1 = `${e.company_id}|${t}`;
      const k2 = e.start_date
        ? `${e.company_id}|date|${format(new Date(e.start_date), "yyyy-MM-dd")}`
        : null;
      return !demandKeys.has(k1) && !(k2 && demandKeys.has(k2));
    });
    const dWithout = openDemands.filter((d: any) => {
      if (!d.prazo) return false;
      const t = normalize(d.titulo);
      const k1 = `${d.company_id}|${t}`;
      const k2 = `${d.company_id}|date|${format(new Date(d.prazo), "yyyy-MM-dd")}`;
      return !eventKeys.has(k1) && !eventKeys.has(k2);
    });
    return { eventsWithoutDemand: eWithout, demandsWithoutEvent: dWithout };
  }, [demands, events, openDemands]);

  // ============ GROUPINGS ============
  const byCategory = useMemo(() => {
    const m = new Map<string, number>();
    demands.forEach((d) => {
      const k = d.categoria || "Sem categoria";
      m.set(k, (m.get(k) || 0) + 1);
    });
    return Array.from(m, ([name, value]) => ({ name, value })).sort((a, b) => b.value - a.value);
  }, [demands]);

  const byPriority = useMemo(() => {
    const m = new Map<string, number>();
    demands.forEach((d) => {
      const k = d.prioridade || "media";
      m.set(k, (m.get(k) || 0) + 1);
    });
    return Array.from(m, ([name, value]) => ({ name, value }));
  }, [demands]);

  const byStatus = useMemo(() => {
    const m = new Map<string, number>();
    demands.forEach((d) => m.set(d.status, (m.get(d.status) || 0) + 1));
    return Array.from(m, ([name, value]) => ({ name, value }));
  }, [demands]);

  const byCompany = useMemo(() => {
    const m = new Map<string, number>();
    demands.forEach((d) => {
      const c = companyMap[d.company_id];
      const name = c?.nome_fantasia || c?.razao_social || "—";
      m.set(name, (m.get(name) || 0) + 1);
    });
    return Array.from(m, ([name, value]) => ({ name, value }))
      .sort((a, b) => b.value - a.value)
      .slice(0, 8);
  }, [demands, companyMap]);

  const byResponsible = useMemo(() => {
    const m = new Map<string, { abertas: number; total: number }>();
    demands.forEach((d) => {
      const uid = d.responsavel_internal_id;
      const member = d.company_members;
      const name = uid
        ? internalUserMap[uid]?.nome || "—"
        : member?.nome || "Sem responsável";
      const cur = m.get(name) || { abertas: 0, total: 0 };
      cur.total += 1;
      if (isOpen(d)) cur.abertas += 1;
      m.set(name, cur);
    });
    return Array.from(m, ([name, v]) => ({ name, ...v }))
      .sort((a, b) => b.total - a.total)
      .slice(0, 8);
  }, [demands, internalUserMap]);

  // Evolution over last 6 months
  const evolution = useMemo(() => {
    const months: { label: string; criadas: number; concluidas: number }[] = [];
    for (let i = 5; i >= 0; i--) {
      const ref = subMonths(now, i);
      const s = startOfMonth(ref);
      const e = endOfMonth(ref);
      const criadas = demands.filter(
        (d) => d.created_at && new Date(d.created_at) >= s && new Date(d.created_at) <= e
      ).length;
      const concluidas = demands.filter(
        (d) =>
          d.concluido_em &&
          new Date(d.concluido_em) >= s &&
          new Date(d.concluido_em) <= e
      ).length;
      months.push({ label: format(ref, "MMM/yy", { locale: ptBR }), criadas, concluidas });
    }
    return months;
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [demands]);

  const exec = [
    { icon: ClipboardList, label: "Abertas", value: openDemands.length, color: "text-slate-200", bg: "bg-white/5" },
    { icon: AlertTriangle, label: "Atrasadas", value: overdue.length, color: "text-red-400", bg: "bg-red-500/10" },
    { icon: Flame, label: "Alta prioridade", value: highPriority.length, color: "text-orange-400", bg: "bg-orange-500/10" },
    { icon: CalendarOff, label: "Sem prazo", value: noDeadline.length, color: "text-amber-400", bg: "bg-amber-500/10" },
    { icon: UserX, label: "Sem responsável", value: noResponsible.length, color: "text-fuchsia-400", bg: "bg-fuchsia-500/10" },
    { icon: CalendarClock, label: "Vencem ≤7d", value: nearDue.length, color: "text-yellow-400", bg: "bg-yellow-500/10" },
    { icon: CheckCircle2, label: "Concluídas no mês", value: concludedThisMonth.length, color: "text-green-400", bg: "bg-green-500/10" },
    { icon: Link2Off, label: "Eventos sem demanda", value: eventsWithoutDemand.length, color: "text-cyan-400", bg: "bg-cyan-500/10" },
  ];

  const Section = ({ title, children, className }: { title: string; children: any; className?: string }) => (
    <div className={cn("p-4 border border-white/10 bg-transparent", className)}>
      <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-400 mb-3">
        {title}
      </h3>
      {children}
    </div>
  );

  const tooltipStyle = {
    backgroundColor: "#0a0a0a",
    border: "1px solid rgba(255,255,255,0.1)",
    borderRadius: 0,
    color: "#fff",
    fontSize: 12,
  };

  return (
    <div className="space-y-6">
      {/* EXECUTIVE KPIs */}
      <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-8 gap-px bg-white/10">
        {exec.map((k) => (
          <div key={k.label} className="p-3 flex items-center gap-2 bg-[#050505]">
            <div className={cn("p-2", k.bg)}>
              <k.icon className={cn("h-4 w-4", k.color)} />
            </div>
            <div className="min-w-0">
              <p className={cn("text-xl font-bold leading-none", k.color)}>{k.value}</p>
              <p className="text-[10px] text-slate-400 mt-1 truncate">{k.label}</p>
            </div>
          </div>
        ))}
      </div>

      {/* Performance row */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-px bg-white/10">
        <div className="p-4 bg-[#050505] flex items-center gap-3">
          <Timer className="h-5 w-5 text-blue-400" />
          <div>
            <p className="text-2xl font-bold text-blue-400">{avgResolutionLabel}</p>
            <p className="text-[11px] text-slate-400">Tempo médio de resolução</p>
          </div>
        </div>
        <div className="p-4 bg-[#050505] flex items-center gap-3">
          <Target className="h-5 w-5 text-green-400" />
          <div>
            <p className="text-2xl font-bold text-green-400">{slaPct}%</p>
            <p className="text-[11px] text-slate-400">
              SLA — concluídas no prazo ({onTime.length}/{concludedWithDeadline.length})
            </p>
          </div>
        </div>
        <div className="p-4 bg-[#050505] flex items-center gap-3">
          <LinkIcon className="h-5 w-5 text-cyan-400" />
          <div>
            <p className="text-2xl font-bold text-cyan-400">{demandsWithoutEvent.length}</p>
            <p className="text-[11px] text-slate-400">Demandas com prazo sem evento no calendário</p>
          </div>
        </div>
      </div>

      {/* Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <Section title="Evolução (últimos 6 meses)">
          <div className="h-56">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={evolution}>
                <CartesianGrid stroke="rgba(255,255,255,0.05)" />
                <XAxis dataKey="label" tick={{ fill: "#94a3b8", fontSize: 11 }} />
                <YAxis tick={{ fill: "#94a3b8", fontSize: 11 }} />
                <Tooltip contentStyle={tooltipStyle} />
                <Line type="monotone" dataKey="criadas" stroke="#3b82f6" strokeWidth={2} dot={false} name="Criadas" />
                <Line type="monotone" dataKey="concluidas" stroke="#10b981" strokeWidth={2} dot={false} name="Concluídas" />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </Section>

        <Section title="Por status">
          <div className="h-56">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie data={byStatus} dataKey="value" nameKey="name" outerRadius={80} label>
                  {byStatus.map((entry, idx) => (
                    <Cell key={idx} fill={STATUS_COLORS[entry.name] || PIE_PALETTE[idx % PIE_PALETTE.length]} />
                  ))}
                </Pie>
                <Tooltip contentStyle={tooltipStyle} />
              </PieChart>
            </ResponsiveContainer>
          </div>
        </Section>

        <Section title="Por prioridade">
          <div className="h-56">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie data={byPriority} dataKey="value" nameKey="name" outerRadius={80} label>
                  {byPriority.map((entry, idx) => (
                    <Cell key={idx} fill={PRIORITY_COLORS[entry.name] || PIE_PALETTE[idx % PIE_PALETTE.length]} />
                  ))}
                </Pie>
                <Tooltip contentStyle={tooltipStyle} />
              </PieChart>
            </ResponsiveContainer>
          </div>
        </Section>

        <Section title="Por categoria">
          <div className="h-56">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={byCategory} layout="vertical" margin={{ left: 20 }}>
                <CartesianGrid stroke="rgba(255,255,255,0.05)" horizontal={false} />
                <XAxis type="number" tick={{ fill: "#94a3b8", fontSize: 11 }} />
                <YAxis type="category" dataKey="name" tick={{ fill: "#94a3b8", fontSize: 11 }} width={120} />
                <Tooltip contentStyle={tooltipStyle} />
                <Bar dataKey="value" fill="#8b5cf6" />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Section>

        <Section title="Ranking — Empresas com mais demandas">
          <div className="h-56">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={byCompany} layout="vertical" margin={{ left: 20 }}>
                <CartesianGrid stroke="rgba(255,255,255,0.05)" horizontal={false} />
                <XAxis type="number" tick={{ fill: "#94a3b8", fontSize: 11 }} />
                <YAxis type="category" dataKey="name" tick={{ fill: "#94a3b8", fontSize: 11 }} width={140} />
                <Tooltip contentStyle={tooltipStyle} />
                <Bar dataKey="value" fill="#06b6d4" />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Section>

        <Section title="Carga de trabalho por responsável">
          <div className="h-56">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={byResponsible} layout="vertical" margin={{ left: 20 }}>
                <CartesianGrid stroke="rgba(255,255,255,0.05)" horizontal={false} />
                <XAxis type="number" tick={{ fill: "#94a3b8", fontSize: 11 }} />
                <YAxis type="category" dataKey="name" tick={{ fill: "#94a3b8", fontSize: 11 }} width={140} />
                <Tooltip contentStyle={tooltipStyle} />
                <Bar dataKey="abertas" stackId="a" fill="#f59e0b" name="Abertas" />
                <Bar dataKey="total" stackId="b" fill="#3b82f6" name="Total" />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Section>
      </div>

      {/* Attention lists */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <AttentionList
          title="Atrasadas"
          icon={AlertTriangle}
          color="text-red-400"
          items={overdue.slice(0, 10).map((d) => ({
            primary: d.titulo,
            secondary: companyMap[d.company_id]?.nome_fantasia || companyMap[d.company_id]?.razao_social,
            badge: `${differenceInDays(now, new Date(d.prazo))}d atraso`,
          }))}
          total={overdue.length}
        />
        <AttentionList
          title="Próximas do vencimento (7 dias)"
          icon={CalendarClock}
          color="text-yellow-400"
          items={nearDue.slice(0, 10).map((d) => ({
            primary: d.titulo,
            secondary: companyMap[d.company_id]?.nome_fantasia || companyMap[d.company_id]?.razao_social,
            badge: format(new Date(d.prazo), "dd/MM"),
          }))}
          total={nearDue.length}
        />
        <AttentionList
          title="Sem prazo definido"
          icon={CalendarOff}
          color="text-amber-400"
          items={noDeadline.slice(0, 10).map((d) => ({
            primary: d.titulo,
            secondary: companyMap[d.company_id]?.nome_fantasia || companyMap[d.company_id]?.razao_social,
          }))}
          total={noDeadline.length}
        />
        <AttentionList
          title="Sem responsável"
          icon={UserX}
          color="text-fuchsia-400"
          items={noResponsible.slice(0, 10).map((d) => ({
            primary: d.titulo,
            secondary: companyMap[d.company_id]?.nome_fantasia || companyMap[d.company_id]?.razao_social,
          }))}
          total={noResponsible.length}
        />
        <AttentionList
          title="Eventos do calendário sem demanda"
          icon={Link2Off}
          color="text-cyan-400"
          items={eventsWithoutDemand.slice(0, 10).map((e: any) => ({
            primary: e.subject || e.title,
            secondary: companyMap[e.company_id]?.nome_fantasia || companyMap[e.company_id]?.razao_social,
            badge: e.start_date ? format(new Date(e.start_date), "dd/MM") : "",
          }))}
          total={eventsWithoutDemand.length}
        />
        <AttentionList
          title="Demandas com prazo sem evento no calendário"
          icon={LinkIcon}
          color="text-blue-400"
          items={demandsWithoutEvent.slice(0, 10).map((d) => ({
            primary: d.titulo,
            secondary: companyMap[d.company_id]?.nome_fantasia || companyMap[d.company_id]?.razao_social,
            badge: format(new Date(d.prazo), "dd/MM"),
          }))}
          total={demandsWithoutEvent.length}
        />
      </div>
    </div>
  );
}

function AttentionList({
  title,
  icon: Icon,
  color,
  items,
  total,
}: {
  title: string;
  icon: any;
  color: string;
  items: { primary: string; secondary?: string; badge?: string }[];
  total: number;
}) {
  return (
    <div className="p-4 border border-white/10 bg-transparent">
      <div className="flex items-center justify-between mb-3">
        <div className="flex items-center gap-2">
          <Icon className={cn("h-4 w-4", color)} />
          <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-300">
            {title}
          </h3>
        </div>
        <span className={cn("text-xs font-bold", color)}>{total}</span>
      </div>
      {items.length === 0 ? (
        <p className="text-[11px] text-slate-500 py-4 text-center">Nenhum item</p>
      ) : (
        <ul className="space-y-1.5 max-h-64 overflow-y-auto">
          {items.map((it, i) => (
            <li
              key={i}
              className="flex items-center justify-between gap-2 text-[11px] py-1.5 px-2 bg-white/[0.02] hover:bg-white/5"
            >
              <div className="min-w-0">
                <p className="truncate text-slate-200">{it.primary}</p>
                {it.secondary && (
                  <p className="truncate text-slate-500 text-[10px]">{it.secondary}</p>
                )}
              </div>
              {it.badge && (
                <span className={cn("shrink-0 px-1.5 py-0.5 text-[10px] font-medium", color, "bg-white/5")}>
                  {it.badge}
                </span>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
