import { useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { PROCESS_TYPES } from "@/lib/process-constants";
import { toast } from "sonner";

interface ProcessData {
  id: string;
  titulo: string;
  tipo: string;
  subtype?: string | null;
  company_id?: string | null;
  prioridade?: string | null;
  prazo_legal?: string | null;
  prazo_interno?: string | null;
  data_previsao?: string | null;
  responsavel_id?: string | null;
}

export function useProcessToAgenda() {
  const { user } = useAuth();
  const queryClient = useQueryClient();

  const createEventsForProcess = async (process: ProcessData, userId: string) => {
    const eventsToCreate: any[] = [];
    const processTypeLabel = PROCESS_TYPES.find(t => t.value === process.tipo)?.label || process.tipo;

    // Create event for prazo_legal
    if (process.prazo_legal) {
      eventsToCreate.push({
        title: `📋 Prazo Legal: ${process.titulo}`,
        description: `Prazo legal do processo de ${processTypeLabel}.\n\nTipo: ${processTypeLabel}${process.subtype ? `\nSubtipo: ${process.subtype}` : ''}`,
        event_type: "prazo",
        subject: "processual",
        start_date: `${process.prazo_legal}T09:00:00`,
        all_day: true,
        company_id: process.company_id || null,
        assigned_to: process.responsavel_id || null,
        created_by: userId,
        priority: "alta",
        status: "pendente",
        color: "#ef4444",
        departamento: "processual",
      });
    }

    // Create event for prazo_interno
    if (process.prazo_interno) {
      eventsToCreate.push({
        title: `⏰ Prazo Interno: ${process.titulo}`,
        description: `Prazo interno do processo de ${processTypeLabel}.\n\nTipo: ${processTypeLabel}${process.subtype ? `\nSubtipo: ${process.subtype}` : ''}`,
        event_type: "prazo",
        subject: "processual",
        start_date: `${process.prazo_interno}T09:00:00`,
        all_day: true,
        company_id: process.company_id || null,
        assigned_to: process.responsavel_id || null,
        created_by: userId,
        priority: process.prioridade === "urgente" ? "alta" : "media",
        status: "pendente",
        color: "#f97316",
        departamento: "processual",
      });
    }

    // Create event for data_previsao
    if (process.data_previsao) {
      eventsToCreate.push({
        title: `🎯 Previsão: ${process.titulo}`,
        description: `Data prevista para conclusão do processo de ${processTypeLabel}.\n\nTipo: ${processTypeLabel}${process.subtype ? `\nSubtipo: ${process.subtype}` : ''}`,
        event_type: "lembrete",
        subject: "processual",
        start_date: `${process.data_previsao}T09:00:00`,
        all_day: true,
        company_id: process.company_id || null,
        assigned_to: process.responsavel_id || null,
        created_by: userId,
        priority: "baixa",
        status: "pendente",
        color: "#3b82f6",
        departamento: "processual",
      });
    }

    return eventsToCreate;
  };

  const syncProcessToAgenda = useMutation({
    mutationFn: async (process: ProcessData) => {
      if (!user?.id) throw new Error("Usuário não autenticado");

      const eventsToCreate = await createEventsForProcess(process, user.id);

      if (eventsToCreate.length === 0) {
        return { created: 0 };
      }

      // First, remove any existing events for this process
      await supabase
        .from("calendar_events")
        .delete()
        .eq("subject", "processual")
        .ilike("title", `%${process.titulo}%`);

      // Insert new events
      const { error } = await supabase
        .from("calendar_events")
        .insert(eventsToCreate);

      if (error) throw error;

      return { created: eventsToCreate.length };
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["calendar-events"] });
      queryClient.invalidateQueries({ queryKey: ["agenda-alert-events"] });
    },
  });

  const syncAllProcessesToAgenda = useMutation({
    mutationFn: async () => {
      if (!user?.id) throw new Error("Usuário não autenticado");

      // Fetch all processes with dates that are not concluded
      const { data: processes, error: fetchError } = await supabase
        .from("company_processes")
        .select("id, titulo, tipo, subtype, company_id, prioridade, prazo_legal, prazo_interno, data_previsao, responsavel_id")
        .neq("status", "concluido")
        .neq("status", "cancelado")
        .or("prazo_legal.not.is.null,prazo_interno.not.is.null,data_previsao.not.is.null");

      if (fetchError) throw fetchError;

      if (!processes || processes.length === 0) {
        return { synced: 0 };
      }

      // Delete all existing processual events
      await supabase
        .from("calendar_events")
        .delete()
        .eq("subject", "processual");

      // Create events for all processes
      const allEvents: any[] = [];
      for (const process of processes) {
        const events = await createEventsForProcess(process, user.id);
        allEvents.push(...events);
      }

      if (allEvents.length > 0) {
        const { error } = await supabase
          .from("calendar_events")
          .insert(allEvents);

        if (error) throw error;
      }

      return { synced: allEvents.length, processes: processes.length };
    },
    onSuccess: (result) => {
      queryClient.invalidateQueries({ queryKey: ["calendar-events"] });
      queryClient.invalidateQueries({ queryKey: ["agenda-alert-events"] });
      toast.success(`${result.synced} eventos sincronizados de ${result.processes} processos!`);
    },
    onError: (error: any) => {
      toast.error(error.message || "Erro ao sincronizar processos");
    },
  });

  const removeProcessFromAgenda = useMutation({
    mutationFn: async (processTitle: string) => {
      const { error } = await supabase
        .from("calendar_events")
        .delete()
        .eq("subject", "processual")
        .ilike("title", `%${processTitle}%`);

      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["calendar-events"] });
    },
  });

  return {
    syncProcessToAgenda,
    syncAllProcessesToAgenda,
    removeProcessFromAgenda,
    isSyncing: syncProcessToAgenda.isPending || syncAllProcessesToAgenda.isPending,
  };
}
