import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";

export interface SiteSubmoduleConfigRow {
  id: string;
  company_id: string;
  submodule_key: string;
  ativo: boolean;
  slug: string | null;
  identidade: Record<string, any>;
  seo: Record<string, any>;
  contato: Record<string, any>;
  config: Record<string, any>;
  created_at: string;
  updated_at: string;
}

export type SiteSubmoduleConfigInput = Partial<Omit<SiteSubmoduleConfigRow, "id" | "created_at" | "updated_at" | "company_id" | "submodule_key">>;

export const useSiteSubmoduleConfig = (companyId: string | undefined, submoduleKey: string) => {
  const qc = useQueryClient();
  const key = ["site-submodule-config", companyId, submoduleKey];

  const query = useQuery({
    queryKey: key,
    enabled: !!companyId && !!submoduleKey,
    queryFn: async () => {
      const { data, error } = await (supabase as any)
        .from("site_submodule_configs")
        .select("*")
        .eq("company_id", companyId!)
        .eq("submodule_key", submoduleKey)
        .maybeSingle();
      if (error) throw error;
      return data as SiteSubmoduleConfigRow | null;
    },
  });

  const save = useMutation({
    mutationFn: async (input: SiteSubmoduleConfigInput) => {
      if (!companyId) throw new Error("Empresa não selecionada");
      const payload = {
        company_id: companyId,
        submodule_key: submoduleKey,
        ...input,
      };
      const { data, error } = await (supabase as any)
        .from("site_submodule_configs")
        .upsert(payload, { onConflict: "company_id,submodule_key" })
        .select()
        .single();
      if (error) throw error;
      return data as SiteSubmoduleConfigRow;
    },
    onSuccess: (data) => {
      qc.setQueryData(key, data);
      toast.success("Configurações salvas!");
    },
    onError: (err: any) => toast.error(err?.message || "Erro ao salvar"),
  });

  return { ...query, save };
};
