import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import type { FiscalRuleRecord } from "@/lib/fiscal/resolveFiscalRule";
import type { TaxType } from "@/lib/fiscal/catalogs";

export interface CompanyNcm {
  ncm: string;
  produtos: { id: string; nome: string; sku: string | null }[];
}

/** NCMs derivados dos produtos já cadastrados no estoque da empresa. */
export function useCompanyNcms(companyId: string) {
  return useQuery({
    queryKey: ["company-ncms", companyId],
    enabled: !!companyId,
    queryFn: async (): Promise<CompanyNcm[]> => {
      const { data, error } = await supabase
        .from("products")
        .select("id, name, sku, ncm")
        .eq("company_id", companyId)
        .not("ncm", "is", null)
        .limit(5000);
      if (error) throw error;

      const map = new Map<string, CompanyNcm>();
      for (const p of (data || []) as any[]) {
        const ncm = String(p.ncm || "").trim();
        if (!ncm) continue;
        if (!map.has(ncm)) map.set(ncm, { ncm, produtos: [] });
        map.get(ncm)!.produtos.push({ id: p.id, nome: p.name, sku: p.sku ?? null });
      }
      return Array.from(map.values()).sort((a, b) => a.ncm.localeCompare(b.ncm));
    },
  });
}

/** Todas as regras de um cenário (opcionalmente de um imposto). */
export function useFiscalRules(scenarioId: string | null, taxType?: TaxType) {
  return useQuery({
    queryKey: ["fiscal-rules", scenarioId, taxType ?? "all"],
    enabled: !!scenarioId,
    queryFn: async (): Promise<FiscalRuleRecord[]> => {
      let q = supabase.from("fiscal_rules").select("*").eq("scenario_id", scenarioId!);
      if (taxType) q = q.eq("tax_type", taxType);
      const { data, error } = await q;
      if (error) throw error;
      return (data || []) as unknown as FiscalRuleRecord[];
    },
  });
}

export interface SaveRuleInput {
  id?: string;
  scenario_id: string;
  tax_type: TaxType;
  ncm?: string | null;
  product_id?: string | null;
  uf?: string | null;
  is_general_rule?: boolean;
  params: Record<string, any>;
}

export function useFiscalRuleMutations(scenarioId: string | null) {
  const qc = useQueryClient();
  const invalidate = () => qc.invalidateQueries({ queryKey: ["fiscal-rules", scenarioId] });

  const save = useMutation({
    mutationFn: async (input: SaveRuleInput) => {
      const { data: userData } = await supabase.auth.getUser();
      const uid = userData.user?.id ?? null;
      const payload = {
        scenario_id: input.scenario_id,
        tax_type: input.tax_type,
        ncm: input.ncm ?? null,
        product_id: input.product_id ?? null,
        uf: input.uf ?? null,
        is_general_rule: input.is_general_rule ?? false,
        params: input.params,
        updated_by: uid,
      };

      if (input.id) {
        const { error } = await supabase.from("fiscal_rules").update(payload as any).eq("id", input.id);
        if (error) throw error;
        return;
      }

      // O índice único usa expressões COALESCE, então ON CONFLICT não é utilizável.
      // Procuramos a regra existente pelo alvo e decidimos entre update e insert.
      let q = supabase
        .from("fiscal_rules")
        .select("id")
        .eq("scenario_id", input.scenario_id)
        .eq("tax_type", input.tax_type)
        .eq("is_general_rule", input.is_general_rule ?? false);
      q = input.ncm ? q.eq("ncm", input.ncm) : q.is("ncm", null);
      q = input.uf ? q.eq("uf", input.uf) : q.is("uf", null);
      q = input.product_id ? q.eq("product_id", input.product_id) : q.is("product_id", null);

      const { data: existing, error: findErr } = await q.maybeSingle();
      if (findErr) throw findErr;

      if (existing?.id) {
        const { error: upErr } = await supabase
          .from("fiscal_rules").update(payload as any).eq("id", existing.id);
        if (upErr) throw upErr;
        return;
      }

      const { error: insErr } = await supabase
        .from("fiscal_rules")
        .insert({ ...payload, created_by: uid } as any);
      if (insErr) throw insErr;
    },
    onSuccess: () => { invalidate(); toast.success("Configuração salva"); },
    onError: (e: any) => toast.error(e.message || "Erro ao salvar configuração"),
  });

  const remove = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("fiscal_rules").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => { invalidate(); toast.success("Configuração removida"); },
    onError: (e: any) => toast.error(e.message || "Erro ao remover configuração"),
  });

  return { save, remove };
}
