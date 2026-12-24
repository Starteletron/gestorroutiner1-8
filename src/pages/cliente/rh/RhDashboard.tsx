import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { format } from "date-fns";
import { supabase } from "@/integrations/supabase/client";
import { useClient } from "@/contexts/ClientContext";
import { RhPageHeader } from "@/components/cliente/rh/RhPageHeader";
import { RH_PATH, RH_SUBMENU } from "@/components/cliente/rh/RhSubnav";
import { Card, CardContent } from "@/components/ui/card";
import { ArrowRight, Users, UserCheck, UserX, Wallet } from "lucide-react";

const money = (v: number) =>
  new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(v || 0);

export default function RhDashboard() {
  const { selectedCompany } = useClient();
  const companyId = selectedCompany?.id;
  const month = format(new Date(), "yyyy-MM");

  const { data: counts } = useQuery({
    queryKey: ["rh-dashboard-counts", companyId],
    enabled: !!companyId,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("employees")
        .select("status")
        .eq("company_id", companyId!);
      if (error) throw error;
      const rows = (data || []) as Array<{ status: string | null }>;
      return {
        total: rows.length,
        ativos: rows.filter((r) => (r.status || "").toLowerCase() === "ativo").length,
        inativos: rows.filter((r) => (r.status || "").toLowerCase() === "inativo").length,
      };
    },
  });

  const { data: monthTotal = 0 } = useQuery({
    queryKey: ["rh-dashboard-month-total", companyId, month],
    enabled: !!companyId,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("payroll_entries")
        .select("total")
        .eq("company_id", companyId!)
        .eq("ano_mes", month);
      if (error) throw error;
      return ((data || []) as Array<{ total: number | null }>).reduce(
        (sum, row) => sum + (Number(row.total) || 0),
        0,
      );
    },
  });

  const shortcuts = RH_SUBMENU.filter((s) => s.path !== RH_PATH);

  return (
    <div className="space-y-5">
      <RhPageHeader companyId={companyId} section="Dashboard" description="Visão geral do RH" />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Card>
          <CardContent className="flex items-center gap-3 p-4">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
              <Users className="h-5 w-5" />
            </span>
            <div className="min-w-0">
              <p className="text-xs text-muted-foreground">Cadastrados</p>
              <p className="text-xl font-bold text-foreground">{counts?.total ?? 0}</p>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="flex items-center gap-3 p-4">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
              <UserCheck className="h-5 w-5" />
            </span>
            <div className="min-w-0">
              <p className="text-xs text-muted-foreground">Ativos</p>
              <p className="text-xl font-bold text-foreground">{counts?.ativos ?? 0}</p>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="flex items-center gap-3 p-4">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-muted text-muted-foreground">
              <UserX className="h-5 w-5" />
            </span>
            <div className="min-w-0">
              <p className="text-xs text-muted-foreground">Inativos</p>
              <p className="text-xl font-bold text-foreground">{counts?.inativos ?? 0}</p>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="flex items-center gap-3 p-4">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
              <Wallet className="h-5 w-5" />
            </span>
            <div className="min-w-0">
              <p className="text-xs text-muted-foreground">Folha do mês</p>
              <p className="text-xl font-bold text-foreground truncate">{money(monthTotal)}</p>
            </div>
          </CardContent>
        </Card>
      </div>

      <div>
        <h2 className="mb-3 text-sm font-semibold uppercase tracking-wider text-muted-foreground">
          Acessos rápidos
        </h2>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {shortcuts.map((item) => (
            <Link
              key={item.path}
              to={item.path}
              className="group flex items-center gap-3 rounded-xl border border-border bg-card p-4 transition-all hover:border-primary/40 hover:shadow-sm"
            >
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
                <item.icon className="h-5 w-5" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-semibold text-foreground">{item.title}</span>
                <span className="block text-xs text-muted-foreground">Abrir {item.title.toLowerCase()}</span>
              </span>
              <ArrowRight className="h-4 w-4 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5 group-hover:text-primary" />
            </Link>
          ))}
        </div>
      </div>
    </div>
  );
}
