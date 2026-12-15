import { useCallback, useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";

const db = supabase as any;

export interface NcmSettings {
  id: string;
  nome_fonte: string;
  tipo: string;
  url_fonte: string;
  status_fonte: string;
  auto_update_enabled: boolean;
  frequencia: string;
  horario: string;
  tentativas: number;
  intervalo_tentativas_min: number;
  notificar_admins: boolean;
  limite_reducao_percentual: number;
  ultima_consulta: string | null;
  ultima_atualizacao: string | null;
  proxima_atualizacao: string | null;
  ultimo_hash: string | null;
  lock_ativo: boolean;
}

export interface NcmVersion {
  id: string;
  nome_versao: string;
  origem: string;
  url_fonte: string | null;
  hash_arquivo: string | null;
  quantidade_registros: number;
  quantidade_novos: number;
  quantidade_alterados: number;
  quantidade_ausentes: number;
  quantidade_erros: number;
  tipo_execucao: string;
  status: string;
  iniciado_em: string;
  finalizado_em: string | null;
  mensagem: string | null;
  is_ativa: boolean;
}

export function useNcmBase() {
  const { user } = useAuth();
  const [canManage, setCanManage] = useState(false);
  const [settings, setSettings] = useState<NcmSettings | null>(null);
  const [versions, setVersions] = useState<NcmVersion[]>([]);
  const [counts, setCounts] = useState({ total: 0, vigentes: 0, ausentes: 0, revogadas: 0, hierarquicos: 0 });
  const [loading, setLoading] = useState(true);

  const refresh = useCallback(async () => {
    setLoading(true);
    try {
      const [{ data: perm }, { data: cfg }, { data: vers }] = await Promise.all([
        user ? db.rpc("can_manage_ncm", { _user_id: user.id }) : Promise.resolve({ data: false }),
        db.from("ncm_source_settings").select("*").limit(1).maybeSingle(),
        db.from("ncm_database_versions").select("*").order("iniciado_em", { ascending: false }).limit(50),
      ]);

      const total = await db.from("ncm_official_records").select("id", { count: "exact", head: true });
      const vigentes = await db
        .from("ncm_official_records")
        .select("id", { count: "exact", head: true })
        .eq("situacao", "VIGENTE");
      const ausentes = await db
        .from("ncm_official_records")
        .select("id", { count: "exact", head: true })
        .eq("situacao", "AUSENTE_NA_BASE_VIGENTE");
      const revogadas = await db
        .from("ncm_official_records")
        .select("id", { count: "exact", head: true })
        .eq("situacao", "REVOGADA");
      const hierarquicos = await db
        .from("ncm_official_records")
        .select("id", { count: "exact", head: true })
        .neq("tipo", "SUBITEM");

      setCanManage(Boolean(perm));
      setSettings(cfg ?? null);
      setVersions(vers ?? []);
      setCounts({
        total: total.count ?? 0,
        vigentes: vigentes.count ?? 0,
        ausentes: ausentes.count ?? 0,
        revogadas: revogadas.count ?? 0,
        hierarquicos: hierarquicos.count ?? 0,
      });
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  return { canManage, settings, versions, counts, loading, refresh };
}

export async function callNcmFunction(action: string, payload: Record<string, unknown> = {}) {
  const { data, error } = await supabase.functions.invoke("ncm-database", {
    body: { action, ...payload },
  });
  if (error) {
    let details = error.message;
    try {
      const ctx = (error as any).context;
      if (ctx?.text) details = await ctx.text();
    } catch {
      /* ignore */
    }
    try {
      const parsed = JSON.parse(details);
      throw new Error(parsed.error ?? details);
    } catch (e) {
      throw e instanceof Error && e.message !== details ? new Error(details) : (e as Error);
    }
  }
  if (data?.error) throw new Error(data.error);
  return data;
}
