import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Users, UserCheck, UserX } from "lucide-react";

interface RhPageHeaderProps {
  companyId?: string;
  section: string;
  description?: string;
}

export function RhPageHeader({ companyId, section, description }: RhPageHeaderProps) {
  const { data: counts } = useQuery({
    queryKey: ["rh-employee-counts", companyId],
    enabled: !!companyId,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("employees")
        .select("status")
        .eq("company_id", companyId!);
      if (error) throw error;
      const rows = (data || []) as Array<{ status: string | null }>;
      const ativos = rows.filter((r) => (r.status || "").toLowerCase() === "ativo").length;
      const inativos = rows.filter((r) => (r.status || "").toLowerCase() === "inativo").length;
      return { total: rows.length, ativos, inativos };
    },
  });

  return (
    <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
      <div className="min-w-0">
        <h1 className="text-2xl font-bold tracking-tight text-foreground">RH</h1>
        <p className="text-sm text-muted-foreground truncate">
          {section}
          {description ? ` · ${description}` : ""}
        </p>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <span className="inline-flex items-center gap-1.5 rounded-full border border-border bg-card px-3 py-1 text-xs font-medium text-foreground">
          <Users className="h-3.5 w-3.5 text-primary" />
          {counts?.total ?? 0} cadastrados
        </span>
        <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-3 py-1 text-xs font-medium text-emerald-600 dark:text-emerald-400">
          <UserCheck className="h-3.5 w-3.5" />
          {counts?.ativos ?? 0} ativos
        </span>
        <span className="inline-flex items-center gap-1.5 rounded-full border border-border bg-muted px-3 py-1 text-xs font-medium text-muted-foreground">
          <UserX className="h-3.5 w-3.5" />
          {counts?.inativos ?? 0} inativos
        </span>
      </div>
    </div>
  );
}

export default RhPageHeader;
