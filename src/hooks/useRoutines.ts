import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";

export type RoutineArea = "geral" | "fiscal" | "financeiro" | "dp" | "contabil" | "processual";
export type RoutinePriority = "baixa" | "media" | "alta" | "urgente";

export interface RoutineTemplate {
  id: string;
  nome: string;
  descricao: string | null;
  area: RoutineArea;
  categoria: string | null;
  prioridade: RoutinePriority;
  is_active: boolean;
}

export interface RoutineSubtaskInput {
  titulo: string;
  descricao?: string;
  ordem: number;
  obrigatoria: boolean;
}

export const useRoutineTemplates = (area?: RoutineArea) =>
  useQuery({
    queryKey: ["routine-templates", area ?? "all"],
    queryFn: async () => {
      let q = supabase
        .from("routine_templates")
        .select("*, routine_template_subtasks(*)")
        .eq("is_active", true)
        .order("nome");
      if (area) q = q.eq("area", area);
      const { data, error } = await q;
      if (error) throw error;
      return data ?? [];
    },
  });

export const useCompanyRoutines = (companyId?: string, area?: RoutineArea) =>
  useQuery({
    queryKey: ["company-routines", companyId, area ?? "all"],
    queryFn: async () => {
      if (!companyId) return [];
      let q = supabase
        .from("company_routines")
        .select("*, company_routine_subtasks(*), company_routine_attachments(*)")
        .eq("company_id", companyId)
        .eq("is_active", true)
        .order("created_at", { ascending: false });
      if (area) q = q.eq("area", area);
      const { data, error } = await q;
      if (error) throw error;
      return data ?? [];
    },
    enabled: !!companyId,
  });

export const useSaveRoutineTemplate = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (payload: {
      id?: string;
      nome: string;
      descricao?: string;
      area: RoutineArea;
      categoria?: string;
      prioridade: RoutinePriority;
      subtasks: RoutineSubtaskInput[];
    }) => {
      const { subtasks, id, ...rest } = payload;
      const { data: user } = await supabase.auth.getUser();
      let templateId = id;
      if (templateId) {
        const { error } = await supabase.from("routine_templates").update(rest).eq("id", templateId);
        if (error) throw error;
        await supabase.from("routine_template_subtasks").delete().eq("template_id", templateId);
      } else {
        const { data, error } = await supabase
          .from("routine_templates")
          .insert({
            ...rest,
            tenant_id: (user.user?.user_metadata as any)?.tenant_id ?? user.user?.id,
            created_by: user.user?.id,
          })
          .select("id")
          .single();
        if (error) throw error;
        templateId = data.id;
      }
      if (subtasks.length) {
        const { error } = await supabase
          .from("routine_template_subtasks")
          .insert(subtasks.map(s => ({ ...s, template_id: templateId })));
        if (error) throw error;
      }
      return templateId!;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["routine-templates"] });
      toast.success("Template salvo!");
    },
    onError: (e: any) => toast.error(e.message ?? "Erro ao salvar template"),
  });
};

export const useDeleteRoutineTemplate = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("routine_templates").update({ is_active: false }).eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["routine-templates"] });
      toast.success("Template removido");
    },
  });
};

export const useSaveCompanyRoutine = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (payload: {
      id?: string;
      company_id: string;
      nome: string;
      descricao?: string;
      area: RoutineArea;
      categoria?: string;
      prioridade: RoutinePriority;
      responsavel_user_id?: string | null;
      subtasks: RoutineSubtaskInput[];
    }) => {
      const { subtasks, id, ...rest } = payload;
      const { data: user } = await supabase.auth.getUser();
      let routineId = id;
      if (routineId) {
        const { error } = await supabase.from("company_routines").update(rest).eq("id", routineId);
        if (error) throw error;
        await supabase.from("company_routine_subtasks").delete().eq("routine_id", routineId);
      } else {
        const { data, error } = await supabase
          .from("company_routines")
          .insert({ ...rest, created_by: user.user?.id })
          .select("id")
          .single();
        if (error) throw error;
        routineId = data.id;
      }
      if (subtasks.length) {
        const { error } = await supabase
          .from("company_routine_subtasks")
          .insert(subtasks.map(s => ({ ...s, routine_id: routineId })));
        if (error) throw error;
      }
      return routineId!;
    },
    onSuccess: (_, vars) => {
      qc.invalidateQueries({ queryKey: ["company-routines", vars.company_id] });
      toast.success("Rotina salva!");
    },
    onError: (e: any) => toast.error(e.message ?? "Erro ao salvar rotina"),
  });
};

export const useApplyTemplate = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ templateId, companyId }: { templateId: string; companyId: string }) => {
      const { data, error } = await supabase.rpc("apply_routine_template_to_company", {
        _template_id: templateId,
        _company_id: companyId,
      });
      if (error) throw error;
      return data;
    },
    onSuccess: (_, vars) => {
      qc.invalidateQueries({ queryKey: ["company-routines", vars.companyId] });
      toast.success("Rotina adicionada à empresa");
    },
    onError: (e: any) => toast.error(e.message ?? "Erro ao aplicar template"),
  });
};

export const useToggleSubtask = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ subtaskId, status }: { subtaskId: string; status: "pendente" | "concluida" }) => {
      const { data: user } = await supabase.auth.getUser();
      const { error } = await supabase
        .from("company_routine_subtasks")
        .update({
          status,
          concluida_em: status === "concluida" ? new Date().toISOString() : null,
          concluida_por: status === "concluida" ? user.user?.id : null,
        })
        .eq("id", subtaskId);
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["company-routines"] });
    },
  });
};

export const useDeleteCompanyRoutine = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("company_routines").update({ is_active: false }).eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["company-routines"] });
      toast.success("Rotina removida");
    },
  });
};

export const useBatchDeleteCompanyRoutines = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (ids: string[]) => {
      if (!ids.length) return;
      const { error } = await supabase
        .from("company_routines")
        .update({ is_active: false })
        .in("id", ids);
      if (error) throw error;
    },
    onSuccess: (_, ids) => {
      qc.invalidateQueries({ queryKey: ["company-routines"] });
      toast.success(`${ids.length} rotina(s) removida(s)`);
    },
    onError: (e: any) => toast.error(e.message ?? "Erro ao remover rotinas"),
  });
};

