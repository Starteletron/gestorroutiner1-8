import React, { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";

const ExtratoWorkspace = React.lazy(() => import("@/components/app/financeiro/ExtratoWorkspace"));

interface Props {
  companyId: string;
  companyName: string;
  competencia: string;
}

export default function ClienteExtratoTab({ companyId, companyName, competencia }: Props) {
  const [competenceId, setCompetenceId] = useState("");
  const [resetKey, setResetKey] = useState(0);

  const { data: competences = [] } = useQuery({
    queryKey: ["competences-list-extrato"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("competences")
        .select("id, ano_mes, status")
        .order("ano_mes", { ascending: false });
      if (error) throw error;
      return (data || []) as { id: string; ano_mes: string; status: string }[];
    },
  });

  useEffect(() => {
    const match = competences.find((c) => c.ano_mes === competencia);
    setCompetenceId(match?.id || "");
  }, [competences, competencia]);

  const current = competences.find((c) => c.id === competenceId);

  return (
    <div className="flex h-[calc(100vh-180px)] min-h-[600px] overflow-hidden border border-border bg-background">
      <React.Suspense fallback={<div className="flex h-full w-full items-center justify-center text-sm text-muted-foreground">Carregando…</div>}>
        <ExtratoWorkspace
          key={`${companyId}-${competenceId}-${resetKey}`}
          companyId={companyId}
          companyName={companyName}
          competencia={current?.ano_mes || competencia}
          competences={competences}
          selectedCompetenceId={competenceId}
          onCompetenceChange={setCompetenceId}
          onBack={() => setResetKey((k) => k + 1)}
        />
      </React.Suspense>
    </div>
  );
}
