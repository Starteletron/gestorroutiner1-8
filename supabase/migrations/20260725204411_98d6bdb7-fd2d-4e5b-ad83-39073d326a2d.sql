
-- Registros oficiais
CREATE TABLE public.ncm_database_versions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  nome_versao TEXT NOT NULL,
  origem TEXT NOT NULL DEFAULT 'Receita Federal - Sistema Classif',
  url_fonte TEXT,
  hash_arquivo TEXT,
  quantidade_registros INTEGER NOT NULL DEFAULT 0,
  quantidade_novos INTEGER NOT NULL DEFAULT 0,
  quantidade_alterados INTEGER NOT NULL DEFAULT 0,
  quantidade_ausentes INTEGER NOT NULL DEFAULT 0,
  quantidade_erros INTEGER NOT NULL DEFAULT 0,
  tipo_execucao TEXT NOT NULL DEFAULT 'manual',
  status TEXT NOT NULL DEFAULT 'em_andamento',
  iniciado_em TIMESTAMPTZ NOT NULL DEFAULT now(),
  finalizado_em TIMESTAMPTZ,
  executado_por UUID,
  mensagem TEXT,
  is_ativa BOOLEAN NOT NULL DEFAULT false,
  snapshot JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE public.ncm_official_records (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  codigo TEXT NOT NULL UNIQUE,
  codigo_formatado TEXT,
  descricao TEXT NOT NULL DEFAULT '',
  descricao_completa TEXT,
  nivel INTEGER,
  tipo TEXT,
  codigo_pai TEXT,
  capitulo TEXT,
  posicao TEXT,
  subposicao TEXT,
  item TEXT,
  subitem TEXT,
  ato_legal TEXT,
  inicio_vigencia DATE,
  fim_vigencia DATE,
  situacao TEXT NOT NULL DEFAULT 'VIGENTE',
  fonte TEXT NOT NULL DEFAULT 'Receita Federal - Sistema Classif',
  hash_registro TEXT,
  versao_id UUID REFERENCES public.ncm_database_versions(id) ON DELETE SET NULL,
  criado_em TIMESTAMPTZ NOT NULL DEFAULT now(),
  atualizado_em TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_ncm_official_codigo ON public.ncm_official_records (codigo);
CREATE INDEX idx_ncm_official_situacao ON public.ncm_official_records (situacao);
CREATE INDEX idx_ncm_official_pai ON public.ncm_official_records (codigo_pai);

CREATE TABLE public.ncm_import_errors (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  versao_id UUID REFERENCES public.ncm_database_versions(id) ON DELETE CASCADE,
  linha INTEGER,
  codigo TEXT,
  tipo_erro TEXT,
  mensagem TEXT,
  dados_recebidos JSONB,
  criado_em TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE public.ncm_change_history (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  versao_id UUID REFERENCES public.ncm_database_versions(id) ON DELETE CASCADE,
  codigo TEXT NOT NULL,
  tipo_alteracao TEXT NOT NULL,
  valor_anterior JSONB,
  valor_novo JSONB,
  criado_em TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_ncm_change_versao ON public.ncm_change_history (versao_id);

CREATE TABLE public.ncm_source_settings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  nome_fonte TEXT NOT NULL DEFAULT 'Receita Federal - Sistema Classif',
  tipo TEXT NOT NULL DEFAULT 'JSON',
  url_fonte TEXT NOT NULL DEFAULT 'https://portalunico.siscomex.gov.br/classif/api/publico/nomenclatura/download/json',
  status_fonte TEXT NOT NULL DEFAULT 'desconhecido',
  auto_update_enabled BOOLEAN NOT NULL DEFAULT true,
  frequencia TEXT NOT NULL DEFAULT 'diaria',
  horario TIME NOT NULL DEFAULT '03:00',
  tentativas INTEGER NOT NULL DEFAULT 3,
  intervalo_tentativas_min INTEGER NOT NULL DEFAULT 15,
  notificar_admins BOOLEAN NOT NULL DEFAULT true,
  limite_reducao_percentual NUMERIC NOT NULL DEFAULT 5,
  ultima_consulta TIMESTAMPTZ,
  ultima_atualizacao TIMESTAMPTZ,
  proxima_atualizacao TIMESTAMPTZ,
  ultimo_etag TEXT,
  ultimo_last_modified TEXT,
  ultimo_hash TEXT,
  lock_ativo BOOLEAN NOT NULL DEFAULT false,
  lock_iniciado_em TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE public.ncm_manager_grants (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL UNIQUE,
  granted_by UUID,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

GRANT SELECT ON public.ncm_official_records TO authenticated;
GRANT SELECT ON public.ncm_database_versions TO authenticated;
GRANT SELECT ON public.ncm_import_errors TO authenticated;
GRANT SELECT ON public.ncm_change_history TO authenticated;
GRANT SELECT ON public.ncm_source_settings TO authenticated;
GRANT SELECT, INSERT, DELETE ON public.ncm_manager_grants TO authenticated;
GRANT UPDATE ON public.ncm_source_settings TO authenticated;
GRANT ALL ON public.ncm_official_records TO service_role;
GRANT ALL ON public.ncm_database_versions TO service_role;
GRANT ALL ON public.ncm_import_errors TO service_role;
GRANT ALL ON public.ncm_change_history TO service_role;
GRANT ALL ON public.ncm_source_settings TO service_role;
GRANT ALL ON public.ncm_manager_grants TO service_role;

CREATE OR REPLACE FUNCTION public.can_manage_ncm(_user_id UUID)
RETURNS BOOLEAN
LANGUAGE SQL
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.user_roles
    WHERE user_id = _user_id AND role IN ('super_admin','socio_admin')
  ) OR EXISTS (
    SELECT 1 FROM public.ncm_manager_grants WHERE user_id = _user_id
  );
$$;

ALTER TABLE public.ncm_official_records ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ncm_database_versions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ncm_import_errors ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ncm_change_history ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ncm_source_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ncm_manager_grants ENABLE ROW LEVEL SECURITY;

CREATE POLICY "ncm records readable by authenticated" ON public.ncm_official_records
  FOR SELECT TO authenticated USING (true);
CREATE POLICY "ncm versions readable by authenticated" ON public.ncm_database_versions
  FOR SELECT TO authenticated USING (true);
CREATE POLICY "ncm errors readable by managers" ON public.ncm_import_errors
  FOR SELECT TO authenticated USING (public.can_manage_ncm(auth.uid()));
CREATE POLICY "ncm changes readable by authenticated" ON public.ncm_change_history
  FOR SELECT TO authenticated USING (true);
CREATE POLICY "ncm settings readable by authenticated" ON public.ncm_source_settings
  FOR SELECT TO authenticated USING (true);
CREATE POLICY "ncm settings updatable by managers" ON public.ncm_source_settings
  FOR UPDATE TO authenticated USING (public.can_manage_ncm(auth.uid())) WITH CHECK (public.can_manage_ncm(auth.uid()));
CREATE POLICY "ncm grants readable by managers" ON public.ncm_manager_grants
  FOR SELECT TO authenticated USING (public.can_manage_ncm(auth.uid()));
CREATE POLICY "ncm grants managed by super admins" ON public.ncm_manager_grants
  FOR INSERT TO authenticated WITH CHECK (public.has_role(auth.uid(), 'super_admin'::app_role));
CREATE POLICY "ncm grants deletable by super admins" ON public.ncm_manager_grants
  FOR DELETE TO authenticated USING (public.has_role(auth.uid(), 'super_admin'::app_role));

INSERT INTO public.ncm_source_settings (id) VALUES (gen_random_uuid());

CREATE TRIGGER trg_ncm_records_updated BEFORE UPDATE ON public.ncm_official_records
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
