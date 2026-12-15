import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { normalizeScenario, type ServiceFiscalScenario } from "@/lib/fiscal/serviceScenario";

export function useServiceFiscalScenarios(companyId?: string) {
  const qc = useQueryClient();
  const key = ["service-fiscal-scenarios", companyId];

  const query = useQuery({
    queryKey: key,
    enabled: !!companyId,
    queryFn: async (): Promise<ServiceFiscalScenario[]> => {
      const { data, error } = await supabase
        .from("service_fiscal_scenarios" as any)
        .select("*")
        .eq("company_id", companyId!)
        .order("is_default", { ascending: false })
        .order("nome");
      if (error) throw error;
      return ((data as any[]) || []).map(normalizeScenario);
    },
  });

  const invalidate = () => qc.invalidateQueries({ queryKey: ["service-fiscal-scenarios", companyId] });

  const save = useMutation({
    mutationFn: async (values: Record<string, any> & { id?: string }) => {
      const { data: userData } = await supabase.auth.getUser();
      const uid = userData.user?.id ?? null;
      const payload: Record<string, any> = {
        company_id: companyId,
        nome: values.nome,
        descricao: values.descricao || null,
        regime: values.regime,
        ativo: values.ativo,
        is_default: values.is_default,
        iss: values.iss,
        pis_cofins: values.pis_cofins,
        retencoes: values.retencoes,
        ibs_cbs: values.ibs_cbs,
        updated_by: uid,
      };
      if (values.id) {
        const { error } = await supabase
          .from("service_fiscal_scenarios" as any)
          .update(payload)
          .eq("id", values.id);
        if (error) throw error;
      } else {
        const { error } = await supabase
          .from("service_fiscal_scenarios" as any)
          .insert({ ...payload, created_by: uid });
        if (error) throw error;
      }
      // Apenas um cenário padrão por empresa.
      if (values.is_default) {
        const q = supabase
          .from("service_fiscal_scenarios" as any)
          .update({ is_default: false })
          .eq("company_id", companyId!)
          .eq("is_default", true);
        if (values.id) await q.neq("id", values.id);
        else await q.neq("nome", values.nome);
      }
    },
    onSuccess: () => { invalidate(); toast.success("Cenário fiscal de serviço salvo"); },
    onError: (e: any) => toast.error(e.message || "Erro ao salvar cenário"),
  });

  const remove = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("service_fiscal_scenarios" as any).delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => { invalidate(); toast.success("Cenário excluído"); },
    onError: (e: any) => toast.error(e.message || "Erro ao excluir cenário"),
  });

  return { scenarios: query.data ?? [], isLoading: query.isLoading, save, remove };
}
