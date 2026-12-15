import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";

export interface FiscalScenario {
  id: string;
  company_id: string;
  nome: string;
  descricao: string | null;
  info_complementar: string | null;
  tipos_atividade: string[];
  natureza_operacao: string | null;
  finalidade: string;
  ativo: boolean;
  created_by: string | null;
  updated_by: string | null;
  created_at: string;
  updated_at: string;
}

export interface FiscalScenarioWithUsers extends FiscalScenario {
  criado_por_nome?: string | null;
  alterado_por_nome?: string | null;
}

export function useFiscalScenarios(companyId: string) {
  return useQuery({
    queryKey: ["fiscal-scenarios", companyId],
    enabled: !!companyId,
    queryFn: async (): Promise<FiscalScenarioWithUsers[]> => {
      const { data, error } = await supabase
        .from("fiscal_scenarios")
        .select("*")
        .eq("company_id", companyId)
        .order("created_at", { ascending: false });
      if (error) throw error;

      const scenarios = (data || []) as unknown as FiscalScenario[];
      const userIds = Array.from(
        new Set(scenarios.flatMap((s) => [s.created_by, s.updated_by]).filter(Boolean) as string[]),
      );

      let nameById: Record<string, string> = {};
      if (userIds.length) {
        const { data: profiles } = await supabase
          .from("profiles")
          .select("id, full_name")
          .in("id", userIds);
        nameById = Object.fromEntries((profiles || []).map((p: any) => [p.id, p.full_name]));
      }

      return scenarios.map((s) => ({
        ...s,
        criado_por_nome: s.created_by ? nameById[s.created_by] ?? null : null,
        alterado_por_nome: s.updated_by ? nameById[s.updated_by] ?? null : null,
      }));
    },
  });
}

export function useFiscalScenario(scenarioId: string | null) {
  return useQuery({
    queryKey: ["fiscal-scenario", scenarioId],
    enabled: !!scenarioId,
    queryFn: async (): Promise<FiscalScenario> => {
      const { data, error } = await supabase
        .from("fiscal_scenarios")
        .select("*")
        .eq("id", scenarioId!)
        .single();
      if (error) throw error;
      return data as unknown as FiscalScenario;
    },
  });
}

export function useFiscalScenarioMutations(companyId: string) {
  const qc = useQueryClient();
  const invalidate = () => {
    qc.invalidateQueries({ queryKey: ["fiscal-scenarios", companyId] });
    qc.invalidateQueries({ queryKey: ["fiscal-scenario"] });
  };

  const create = useMutation({
    mutationFn: async (values: {
      nome: string;
      descricao?: string;
      info_complementar?: string | null;
      tipos_atividade: string[];
      natureza_operacao?: string | null;
      finalidade?: string;
    }) => {
      const { data: userData } = await supabase.auth.getUser();
      const uid = userData.user?.id ?? null;
      const { data, error } = await supabase
        .from("fiscal_scenarios")
        .insert({
          company_id: companyId,
          nome: values.nome,
          descricao: values.descricao ?? null,
          info_complementar: values.info_complementar ?? null,
          tipos_atividade: values.tipos_atividade,
          natureza_operacao: values.natureza_operacao ?? null,
          finalidade: values.finalidade ?? "normal",
          created_by: uid,
          updated_by: uid,
        } as any)
        .select()
        .single();
      if (error) throw error;
      return data as unknown as FiscalScenario;
    },
    onSuccess: () => { invalidate(); toast.success("Cenário criado"); },
    onError: (e: any) => toast.error(e.message || "Erro ao criar cenário"),
  });

  const update = useMutation({
    mutationFn: async ({ id, ...values }: Partial<FiscalScenario> & { id: string }) => {
      const { data: userData } = await supabase.auth.getUser();
      const { error } = await supabase
        .from("fiscal_scenarios")
        .update({ ...values, updated_by: userData.user?.id ?? null } as any)
        .eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => { invalidate(); toast.success("Cenário atualizado"); },
    onError: (e: any) => toast.error(e.message || "Erro ao atualizar cenário"),
  });

  const remove = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("fiscal_scenarios").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => { invalidate(); toast.success("Cenário excluído"); },
    onError: (e: any) => toast.error(e.message || "Erro ao excluir cenário"),
  });

  return { create, update, remove };
}
