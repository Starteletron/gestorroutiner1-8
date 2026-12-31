import { useCallback, useEffect, useMemo } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { usePersistentFilter } from "@/hooks/usePersistentFilter";

export interface CompetenceOption {
  id: string;
  ano_mes: string;
  status: string;
}

const currentAnoMes = () => {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
};

const shiftAnoMes = (anoMes: string, delta: number) => {
  const [y, m] = anoMes.split("-").map(Number);
  const d = new Date(y, m - 1 + delta, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
};

/**
 * Seleção de competência compartilhada (Fiscal / DP / Contábil):
 * lista as competências, permite navegar mês a mês, cria o mês sob demanda
 * e memoriza a escolha durante a sessão.
 */
export function useCompetenceSelector(storageKey: string) {
  const queryClient = useQueryClient();
  const [selectedId, setSelectedId] = usePersistentFilter<string>(storageKey, "");

  const { data: competences = [] } = useQuery({
    queryKey: ["competences-selector"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("competences")
        .select("id, ano_mes, status")
        .order("ano_mes", { ascending: false });
      if (error) throw error;
      return (data || []) as CompetenceOption[];
    },
  });

  // Seleção padrão: mês atual (ou o mais recente disponível)
  useEffect(() => {
    if (competences.length === 0) return;
    const stillExists = competences.some((c) => c.id === selectedId);
    if (stillExists) return;
    const current = competences.find((c) => c.ano_mes === currentAnoMes());
    setSelectedId(current?.id || competences[0].id);
  }, [competences, selectedId, setSelectedId]);

  const selected = useMemo(
    () => competences.find((c) => c.id === selectedId),
    [competences, selectedId],
  );

  const ensureCompetence = useMutation({
    mutationFn: async (anoMes: string) => {
      const existing = competences.find((c) => c.ano_mes === anoMes);
      if (existing) return existing;

      const { data: found } = await supabase
        .from("competences")
        .select("id, ano_mes, status")
        .eq("ano_mes", anoMes)
        .maybeSingle();
      if (found) return found as CompetenceOption;

      // Cria (ou recupera) a competência via função SECURITY DEFINER,
      // evitando bloqueio de RLS para usuários internos e clientes.
      const { data, error } = await supabase.rpc("ensure_competence", {
        _ano_mes: anoMes,
      });
      if (error) throw error;
      const row = Array.isArray(data) ? data[0] : data;
      if (!row) throw new Error("Não foi possível criar a competência");
      return row as CompetenceOption;
    },
    onSuccess: (competence) => {
      queryClient.invalidateQueries({ queryKey: ["competences-selector"] });
      setSelectedId(competence.id);
    },
    onError: (error: any) => {
      toast.error(`Não foi possível abrir esta competência: ${error?.message || "tente novamente"}`);
    },
  });

  const goToAnoMes = useCallback(
    (anoMes: string) => {
      const existing = competences.find((c) => c.ano_mes === anoMes);
      if (existing) {
        setSelectedId(existing.id);
        return;
      }
      ensureCompetence.mutate(anoMes);
    },
    [competences, ensureCompetence, setSelectedId],
  );

  const goPrev = useCallback(() => {
    const base = selected?.ano_mes || currentAnoMes();
    goToAnoMes(shiftAnoMes(base, -1));
  }, [selected, goToAnoMes]);

  const goNext = useCallback(() => {
    const base = selected?.ano_mes || currentAnoMes();
    goToAnoMes(shiftAnoMes(base, 1));
  }, [selected, goToAnoMes]);

  return {
    competences,
    selectedId,
    setSelectedId,
    selectedCompetence: selected,
    selectedAnoMes: selected?.ano_mes || "",
    goPrev,
    goNext,
    goToAnoMes,
    isChanging: ensureCompetence.isPending,
  };
}
