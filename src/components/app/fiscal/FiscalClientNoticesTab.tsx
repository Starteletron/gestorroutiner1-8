import { useQuery } from "@tanstack/react-query";
import { useSearchParams } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { ClientNoticesTab } from "@/components/app/mensagens/ClientNoticesTab";

/** Quantos avisos da empresa ainda estão sendo enviados ao cliente. */
export function useOpenClientNotices(companyId: string) {
  return useQuery({
    queryKey: ["fiscal-client-messages", "open-count", companyId],
    enabled: !!companyId,
    queryFn: async () => {
      const { count, error } = await supabase.from("fiscal_client_messages")
        .select("id", { count: "exact", head: true }).eq("company_id", companyId).eq("status", "aberta");
      if (error) throw new Error(error.message);
      return count ?? 0;
    },
  });
}

/** Avisos recorrentes ao cliente, já presos à empresa aberta no Fiscal. */
export function FiscalClientNoticesTab({ companyId }: { companyId: string }) {
  const [params, setParams] = useSearchParams();
  const set = (p: Record<string, string | null>) =>
    setParams((prev) => {
      const next = new URLSearchParams(prev);
      for (const [k, v] of Object.entries(p)) { if (v) next.set(k, v); else next.delete(k); }
      return next;
    }, { replace: true });
  return <ClientNoticesTab company={companyId} lockedCompany status={params.get("aviso") ?? ""} q="" set={set} />;
}
