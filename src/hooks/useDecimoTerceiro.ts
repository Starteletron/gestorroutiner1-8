import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import {
  DEFAULT_DECIMO_CONFIG,
  type DecimoColaboradorRow,
  type DecimoConfig,
  type DecimoModalidade,
} from "@/lib/decimo-terceiro";

/** Configuração do 13º salário por empresa (duas parcelas ou integral). */
export function useDecimoConfig(companyId?: string | null) {
  const queryClient = useQueryClient();

  const query = useQuery({
    queryKey: ["decimo-config", companyId],
    enabled: !!companyId,
    queryFn: async (): Promise<DecimoConfig> => {
      const { data, error } = await supabase
        .from("decimo_terceiro_config")
        .select("company_id, modalidade, mes_pagamento_integral, ativo")
        .eq("company_id", companyId!)
        .maybeSingle();
      // Tabela ainda não migrada: usa o padrão (duas parcelas) sem quebrar a tela
      if (error) {
        if ((error as any).code === "42P01" || (error as any).code === "PGRST205") {
          return { company_id: companyId!, ...DEFAULT_DECIMO_CONFIG };
        }
        throw error;
      }
      if (!data) return { company_id: companyId!, ...DEFAULT_DECIMO_CONFIG };
      return data as DecimoConfig;
    },
  });

  const save = useMutation({
    mutationFn: async (patch: Partial<Omit<DecimoConfig, "company_id">>) => {
      if (!companyId) throw new Error("Empresa não selecionada");
      const current = query.data || { company_id: companyId, ...DEFAULT_DECIMO_CONFIG };
      const payload = {
        company_id: companyId,
        modalidade: (patch.modalidade ?? current.modalidade) as DecimoModalidade,
        mes_pagamento_integral: patch.mes_pagamento_integral ?? current.mes_pagamento_integral,
        ativo: patch.ativo ?? current.ativo,
      };
      const { error } = await supabase
        .from("decimo_terceiro_config")
        .upsert(payload, { onConflict: "company_id" });
      if (error) throw error;
      return payload;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["decimo-config", companyId] });
      toast.success("Configuração do 13º salário salva");
    },
    onError: (error: any) => {
      toast.error(`Erro ao salvar configuração do 13º: ${error?.message || "tente novamente"}`);
    },
  });

  return { config: query.data || (companyId ? { company_id: companyId, ...DEFAULT_DECIMO_CONFIG } : null), isLoading: query.isLoading, save };
}

/** Valores de 13º por colaborador (informados pelo escritório a partir da folha). */
export function useDecimoColaboradores(companyId?: string | null, ano?: number) {
  const queryClient = useQueryClient();

  const query = useQuery({
    queryKey: ["decimo-colaboradores", companyId, ano],
    enabled: !!companyId && !!ano,
    queryFn: async (): Promise<DecimoColaboradorRow[]> => {
      const { data, error } = await supabase
        .from("decimo_terceiro_colaboradores")
        .select("id, company_id, ano, employee_id, valor_primeira_parcela, valor_segunda_parcela, valor_integral, situacao_pagamento, observacao")
        .eq("company_id", companyId!)
        .eq("ano", ano!);
      if (error) {
        if ((error as any).code === "42P01" || (error as any).code === "PGRST205") return [];
        throw error;
      }
      return (data || []) as DecimoColaboradorRow[];
    },
  });

  const save = useMutation({
    mutationFn: async (row: Omit<DecimoColaboradorRow, "id">) => {
      const { error } = await supabase
        .from("decimo_terceiro_colaboradores")
        .upsert(row, { onConflict: "company_id,ano,employee_id" });
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["decimo-colaboradores", companyId, ano] });
    },
    onError: (error: any) => {
      toast.error(`Erro ao salvar valores do 13º: ${error?.message || "tente novamente"}`);
    },
  });

  return { rows: query.data || [], isLoading: query.isLoading, save };
}
