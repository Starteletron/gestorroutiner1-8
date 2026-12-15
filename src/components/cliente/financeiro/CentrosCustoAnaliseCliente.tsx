import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import CentroCustoAnalisePanel from "@/components/app/financeiro/CentroCustoAnalisePanel";

interface Props {
  companyId: string;
}

export default function CentrosCustoAnaliseCliente({ companyId }: Props) {
  const { data: unidades = [] } = useQuery({
    queryKey: ["cc-analise-branches", companyId],
    queryFn: async () => {
      const { data, error } = await supabase.rpc("get_company_branches", {
        p_company_id: companyId,
      });
      if (error) throw error;
      const rows = (data ?? []) as any[];
      return rows.map((r) => ({
        id: r.id as string,
        label: `${r.nome_fantasia || r.razao_social || "Unidade"}${r.is_matriz ? " (Matriz)" : ""}`,
      }));
    },
    enabled: !!companyId,
  });

  const companyIds = unidades.length ? unidades.map((u) => u.id) : [companyId];

  return <CentroCustoAnalisePanel companyIds={companyIds} unidades={unidades.length > 1 ? unidades : undefined} />;
}
