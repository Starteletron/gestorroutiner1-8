import { useCallback, useMemo } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useClient } from "@/contexts/ClientContext";
import {
  defaultConfig,
  normalizeConfig,
  type LabelTemplateConfig,
  type LabelTemplateType,
} from "./labelTemplate";

export interface LabelTemplate {
  id: string;
  company_id: string;
  nome: string;
  tipo: LabelTemplateType;
  is_default: boolean;
  config: LabelTemplateConfig;
}

const TABLE = "receiving_label_templates" as any;

export function useLabelTemplates(tipo?: LabelTemplateType) {
  const { selectedCompany } = useClient();
  const companyId = selectedCompany?.id;
  const qc = useQueryClient();

  const query = useQuery({
    queryKey: ["label-templates", companyId],
    enabled: !!companyId,
    queryFn: async () => {
      if (!companyId) return [];
      const { data, error } = await (supabase.from(TABLE) as any)
        .select("*")
        .eq("company_id", companyId)
        .order("created_at");
      if (error) throw error;
      return ((data ?? []) as any[]).map((t) => ({
        ...t,
        tipo: (t.tipo as LabelTemplateType) || "mercadoria",
        config: normalizeConfig(t.config, (t.tipo as LabelTemplateType) || "mercadoria"),
      })) as LabelTemplate[];
    },
  });

  const all = useMemo(() => query.data ?? [], [query.data]);
  const templates = useMemo(
    () => (tipo ? all.filter((t) => t.tipo === tipo) : all),
    [all, tipo],
  );

  const invalidate = () => qc.invalidateQueries({ queryKey: ["label-templates", companyId] });

  const create = async (nome: string, t: LabelTemplateType, config?: LabelTemplateConfig) => {
    if (!companyId) return null;
    const { data: userData } = await supabase.auth.getUser();
    const { data, error } = await (supabase.from(TABLE) as any)
      .insert({
        company_id: companyId,
        nome,
        tipo: t,
        config: (config ?? defaultConfig(t)) as any,
        is_default: !all.some((x) => x.tipo === t && x.is_default),
        created_by: userData?.user?.id ?? null,
      })
      .select("*")
      .single();
    if (error) throw error;
    await invalidate();
    return data;
  };

  const update = async (id: string, patch: Partial<Pick<LabelTemplate, "nome" | "config">>) => {
    const { error } = await (supabase.from(TABLE) as any).update(patch as any).eq("id", id);
    if (error) throw error;
    await invalidate();
  };

  const remove = async (id: string) => {
    const { error } = await (supabase.from(TABLE) as any).delete().eq("id", id);
    if (error) throw error;
    await invalidate();
  };

  const setDefault = async (id: string, t: LabelTemplateType) => {
    if (!companyId) return;
    await (supabase.from(TABLE) as any)
      .update({ is_default: false })
      .eq("company_id", companyId)
      .eq("tipo", t);
    const { error } = await (supabase.from(TABLE) as any).update({ is_default: true }).eq("id", id);
    if (error) throw error;
    await invalidate();
  };

  const duplicate = async (tpl: LabelTemplate) => create(`${tpl.nome} (cópia)`, tpl.tipo, tpl.config);

  return { templates, all, isLoading: query.isLoading, create, update, remove, setDefault, duplicate };
}

/** Resolve o modelo padrão (ou o de fábrica) para impressão. */
export function useDefaultLabelTemplate(tipo: LabelTemplateType) {
  const { templates } = useLabelTemplates(tipo);
  return useCallback((): LabelTemplateConfig => {
    const def = templates.find((t) => t.is_default) ?? templates[0];
    return def ? def.config : defaultConfig(tipo);
  }, [templates, tipo]);
}
