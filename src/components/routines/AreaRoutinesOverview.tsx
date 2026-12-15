import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { RoutineArea } from "@/hooks/useRoutines";
import { RoutineCard } from "./RoutineCard";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";
import { Badge } from "@/components/ui/badge";

interface Props {
  area: RoutineArea;
}

export const AreaRoutinesOverview = ({ area }: Props) => {
  const { data = [], isLoading } = useQuery({
    queryKey: ["area-routines-overview", area],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("company_routines")
        .select("*, company_routine_subtasks(*), companies:company_id(id, razao_social, nome_fantasia)")
        .eq("area", area)
        .eq("is_active", true)
        .order("created_at", { ascending: false });
      if (error) throw error;
      return data ?? [];
    },
  });

  if (isLoading) return <p className="text-sm text-muted-foreground">Carregando…</p>;
  if (data.length === 0)
    return (
      <div className="rounded-md border border-dashed p-8 text-center text-sm text-muted-foreground">
        Nenhuma rotina cadastrada para esta área.
      </div>
    );

  const byCompany = new Map<string, { name: string; routines: any[] }>();
  for (const r of data as any[]) {
    const key = r.company_id;
    const name = r.companies?.nome_fantasia || r.companies?.razao_social || "Empresa";
    if (!byCompany.has(key)) byCompany.set(key, { name, routines: [] });
    byCompany.get(key)!.routines.push(r);
  }

  return (
    <Accordion type="multiple" className="space-y-2">
      {Array.from(byCompany.entries()).map(([id, { name, routines }]) => (
        <AccordionItem key={id} value={id} className="border rounded-md px-4">
          <AccordionTrigger className="hover:no-underline">
            <div className="flex items-center gap-2">
              <span className="font-medium">{name}</span>
              <Badge variant="secondary">{routines.length}</Badge>
            </div>
          </AccordionTrigger>
          <AccordionContent>
            <div className="grid gap-3 md:grid-cols-2 pt-2">
              {routines.map(r => (
                <RoutineCard key={r.id} routine={r} />
              ))}
            </div>
          </AccordionContent>
        </AccordionItem>
      ))}
    </Accordion>
  );
};
