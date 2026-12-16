import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { fetchAllPages } from "@/hooks/useOfficeCompanies";
import { todayBrasilia } from "@/lib/central-rules";
import {
  addDays, monthsBack, officeMonthFinance, pctChange, regimeBreakdown, requestBuckets, sectorOf, teamProgress, weekRange,
  type FeeCompany, type FeeReceivable, type OfficeIncome, type RequestRow, type TeamItem,
} from "@/lib/office-dashboard-rules";

const db = supabase as any;
const ok = <T,>(res: { data: T | null; error: { message: string } | null }): T => {
  if (res.error) throw new Error(res.error.message);
  return (res.data ?? []) as T;
};
const count = (res: { count: number | null; error: { message: string } | null }) => {
  if (res.error) throw new Error(res.error.message);
  return res.count ?? 0;
};

interface DashCompany extends FeeCompany {
  razao_social: string; nome_fantasia: string | null; regime_tributario: string | null; created_at: string;
  certificado_digital_vencimento: string | null;
}
export interface AgendaEvent {
  id: string; title: string; event_type: string | null; start_date: string; end_date: string | null; all_day: boolean | null; status: string | null;
}

/** Dados do painel do escritório. Só é ligado para sócios/administradores. */
export function useOfficeDashboard(month: string, enabled: boolean) {
  const { profile, isSuperAdmin } = useAuth();
  const tenantId = (profile as any)?.tenant_id as string | null | undefined;
  const today = todayBrasilia();
  const week = useMemo(() => weekRange(today), [today]);
  const months12 = useMemo(() => monthsBack(month, 12), [month]);
  const scope = isSuperAdmin ? "all" : tenantId ?? "none";

  const base = useQuery({
    queryKey: ["office-dash-base", scope],
    enabled,
    queryFn: async () => {
      const [companies, clients] = await Promise.all([
        fetchAllPages<DashCompany>((from, to) => {
          let q = db.from("companies")
            .select("id, razao_social, nome_fantasia, regime_tributario, created_at, valor_plano, dia_vencimento_honorario, cliente_desde, certificado_digital_vencimento")
            .eq("status", "ativo");
          if (!isSuperAdmin && tenantId) q = q.eq("tenant_id", tenantId);
          return q.order("razao_social").order("id").range(from, to);
        }),
        fetchAllPages<{ id: string; created_at: string }>((from, to) =>
          db.from("profiles").select("id, created_at").eq("user_type", "external").order("created_at").order("id").range(from, to)),
      ]);
      return { companies, clients };
    },
  });

  const finance = useQuery({
    queryKey: ["office-dash-finance", months12[0], month],
    enabled,
    queryFn: async () => {
      const start = `${months12[0]}-01`;
      const [y, m] = month.split("-").map(Number);
      const end = new Date(Date.UTC(y, m, 1)).toISOString().slice(0, 10); // primeiro dia do mês seguinte
      const [receivables, incomes] = await Promise.all([
        fetchAllPages<FeeReceivable>((from, to) =>
          db.from("accounting_receivables").select("id, company_id, valor_devido, valor_pago, status, proxima_cobranca")
            .gte("proxima_cobranca", start).lt("proxima_cobranca", end).order("proxima_cobranca").order("id").range(from, to)),
        fetchAllPages<OfficeIncome>((from, to) =>
          db.from("accounting_income").select("id, valor, status, data_vencimento")
            .gte("data_vencimento", start).lt("data_vencimento", end).order("data_vencimento").order("id").range(from, to)),
      ]);
      return { receivables, incomes };
    },
  });

  const team = useQuery({
    queryKey: ["office-dash-team", month, scope],
    enabled,
    queryFn: async () => {
      let members = db.from("profiles").select("id, full_name, display_name, avatar_url, departamento").eq("user_type", "internal");
      if (isSuperAdmin) members = members.is("tenant_id", null);
      else if (tenantId) members = members.eq("tenant_id", tenantId);
      const [y, m] = month.split("-").map(Number);
      const monthStart = `${month}-01T00:00:00-03:00`;
      const monthEnd = `${new Date(Date.UTC(y, m, 1)).toISOString().slice(0, 7)}-01T00:00:00-03:00`;
      const [profiles, competences] = await Promise.all([
        members.order("full_name").then(ok) as Promise<any[]>,
        db.from("competences").select("id").eq("ano_mes", month).limit(1).then(ok) as Promise<any[]>,
      ]);
      const ids = profiles.map((p) => p.id);
      const competenceId = competences[0]?.id as string | undefined;
      const none = Promise.resolve([] as any[]);
      const [roles, responsibles, tasks, executions, events] = await Promise.all([
        ids.length ? (db.from("user_roles").select("user_id, role").in("user_id", ids).then(ok) as Promise<any[]>) : none,
        ids.length ? (db.from("company_responsibles").select("user_id, company_id").in("user_id", ids).then(ok) as Promise<any[]>) : none,
        competenceId
          ? fetchAllPages<any>((from, to) => db.from("competence_tasks").select("id, company_id, status, responsavel_id, concluido_por")
              .eq("competence_id", competenceId).order("id").range(from, to))
          : none,
        competenceId
          ? fetchAllPages<any>((from, to) => db.from("fiscal_workflow_executions").select("id, company_id, status, responsavel_id, concluido_por")
              .eq("competence_id", competenceId).order("id").range(from, to))
          : none,
        fetchAllPages<any>((from, to) => db.from("calendar_events").select("id, company_id, status, assigned_to, completed_by")
          .gte("start_date", monthStart).lt("start_date", monthEnd).order("id").range(from, to)),
      ]);
      const items: TeamItem[] = [
        ...[...tasks, ...executions].map((t) => {
          const done = t.status === "concluido";
          return { userId: (done ? t.concluido_por ?? t.responsavel_id : t.responsavel_id) ?? null, companyId: t.company_id ?? null, done };
        }),
        ...events.map((e) => {
          const done = e.status === "concluido";
          return { userId: (done ? e.completed_by ?? e.assigned_to : e.assigned_to) ?? null, companyId: e.company_id ?? null, done };
        }),
      ];
      const members2 = profiles.map((p) => ({
        id: p.id as string,
        name: (p.display_name || p.full_name || "Sem nome") as string,
        avatar: (p.avatar_url ?? null) as string | null,
        sector: sectorOf(roles.filter((r) => r.user_id === p.id).map((r) => r.role), p.departamento),
      }));
      return teamProgress(members2, items, responsibles);
    },
  });

  const weekData = useQuery({
    queryKey: ["office-dash-week", week.start],
    enabled,
    queryFn: async () => {
      const [agenda, tasksDue, guidesDue] = await Promise.all([
        db.from("calendar_events").select("id, title, event_type, start_date, end_date, all_day, status")
          .gte("start_date", `${week.start}T00:00:00-03:00`).lte("start_date", `${week.end}T23:59:59-03:00`)
          .order("start_date").limit(8).then(ok) as Promise<AgendaEvent[]>,
        db.from("competence_tasks").select("id", { count: "exact", head: true })
          .gte("prazo", week.start).lte("prazo", week.end).neq("status", "concluido").then(count),
        db.from("company_tax_documents").select("id", { count: "exact", head: true })
          .gte("data_vencimento", week.start).lte("data_vencimento", week.end).eq("pago", false).then(count),
      ]);
      return { agenda, dueThisWeek: tasksDue + guidesDue };
    },
  });

  const requests = useQuery({
    queryKey: ["office-dash-requests", month],
    enabled,
    queryFn: async () => {
      const rows = await fetchAllPages<RequestRow>((from, to) =>
        db.from("client_requests").select("id, status, user_id, updated_at")
          .or(`status.in.(aberta,aberto,em_andamento),updated_at.gte.${month}-01T00:00:00-03:00`).order("id").range(from, to));
      const open = rows.filter((r) => r.status === "em_andamento").map((r) => r.id);
      const lastAuthor: Record<string, string | null> = {};
      if (open.length) {
        const messages = await fetchAllPages<{ request_id: string; user_id: string | null }>((from, to) =>
          db.from("client_request_messages").select("id, request_id, user_id, created_at")
            .in("request_id", open).order("created_at", { ascending: false }).order("id").range(from, to));
        for (const msg of messages) if (!(msg.request_id in lastAuthor)) lastAuthor[msg.request_id] = msg.user_id;
      }
      return requestBuckets(rows, lastAuthor, month);
    },
  });

  const alerts = useQuery({
    queryKey: ["office-dash-alerts", today],
    enabled,
    queryFn: async () => {
      const [guiasVencidas, certidoes] = await Promise.all([
        db.from("company_tax_documents").select("id", { count: "exact", head: true }).lt("data_vencimento", today).eq("pago", false).then(count),
        db.from("company_documents").select("id", { count: "exact", head: true }).lte("validade", addDays(today, 30)).then(count),
      ]);
      return { guiasVencidas, certidoes };
    },
  });

  const derived = useMemo(() => {
    const companies = base.data?.companies ?? [];
    const clients = base.data?.clients ?? [];
    const receivables = finance.data?.receivables ?? [];
    const incomes = finance.data?.incomes ?? [];
    const series = months12.map((m) => ({ month: m, ...officeMonthFinance({ month: m, today, companies, receivables, incomes }) }));
    const current = series[series.length - 1];
    const previous = series[series.length - 2];
    const limit = addDays(today, 30);
    return {
      activeCompanies: companies.length,
      newCompanies: companies.filter((c) => (c.created_at ?? "").slice(0, 7) === month).length,
      clients: clients.length,
      newClients: clients.filter((c) => (c.created_at ?? "").slice(0, 7) === month).length,
      regimes: regimeBreakdown(companies.map((c) => c.regime_tributario)),
      series,
      finance: current,
      financeChange: previous ? pctChange(current.faturamento, previous.faturamento) : null,
      certificatesToRenew: companies.filter((c) => c.certificado_digital_vencimento && c.certificado_digital_vencimento.slice(0, 10) <= limit).length,
    };
  }, [base.data, finance.data, months12, month, today]);

  return { today, week, base, financeQuery: finance, team, weekData, requests, alerts, ...derived };
}
