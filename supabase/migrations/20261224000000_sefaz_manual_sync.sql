-- Sincronização manual de notas fiscais (Central SEFAZ)
-- Apenas acrescenta estruturas novas; não altera registros nem rotinas existentes.

CREATE TABLE IF NOT EXISTS public.sefaz_sync_jobs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid,
  company_id uuid NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  cnpj text NOT NULL,
  mode text NOT NULL CHECK (mode IN ('completa', 'incremental', 'reprocessamento')),
  competencia_inicial text NOT NULL,
  competencia_final text NOT NULL,
  documento text NOT NULL,
  operacao text NOT NULL CHECK (operacao IN ('ENTRADA', 'SAIDA', 'AMBOS')),
  formato text NOT NULL DEFAULT 'ZIP',
  status text NOT NULL DEFAULT 'na_fila'
    CHECK (status IN ('na_fila', 'aguardando', 'processando', 'finalizado', 'finalizado_pendencias', 'erro', 'cancelado')),
  mensagem text,
  erro text,
  requested_by uuid,
  requested_by_name text,
  started_at timestamptz,
  finished_at timestamptz,
  duracao_ms bigint,
  total_encontrados integer NOT NULL DEFAULT 0,
  total_importados integer NOT NULL DEFAULT 0,
  total_existentes integer NOT NULL DEFAULT 0,
  total_duplicados integer NOT NULL DEFAULT 0,
  total_erros integer NOT NULL DEFAULT 0,
  total_arquivos integer NOT NULL DEFAULT 0,
  runs jsonb NOT NULL DEFAULT '[]'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS sefaz_sync_jobs_company_idx ON public.sefaz_sync_jobs (company_id, created_at DESC);
CREATE INDEX IF NOT EXISTS sefaz_sync_jobs_status_idx ON public.sefaz_sync_jobs (status);

-- Uma única execução ativa por empresa + competência inicial + tipo de documento.
CREATE UNIQUE INDEX IF NOT EXISTS sefaz_sync_jobs_ativa_uidx
  ON public.sefaz_sync_jobs (company_id, competencia_inicial, documento)
  WHERE status IN ('na_fila', 'aguardando', 'processando');

CREATE TABLE IF NOT EXISTS public.sefaz_sync_job_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  job_id uuid NOT NULL REFERENCES public.sefaz_sync_jobs(id) ON DELETE CASCADE,
  company_id uuid NOT NULL,
  competencia text,
  documento text,
  operacao text,
  access_key text,
  document_key text,
  filename text,
  resultado text NOT NULL DEFAULT 'pendente'
    CHECK (resultado IN ('pendente', 'importado', 'atualizado', 'existente', 'duplicado', 'ignorado', 'erro')),
  mensagem text,
  run_id text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS sefaz_sync_job_items_job_idx ON public.sefaz_sync_job_items (job_id);
CREATE UNIQUE INDEX IF NOT EXISTS sefaz_sync_job_items_key_uidx
  ON public.sefaz_sync_job_items (job_id, access_key)
  WHERE access_key IS NOT NULL;

-- Busca rápida pela chave de acesso (a unicidade por empresa já é garantida pelo índice document_key).
CREATE INDEX IF NOT EXISTS sefaz_central_documents_company_access_key_idx
  ON public.sefaz_central_documents (company_id, access_key);

-- Última sincronização incremental por empresa (para consultar somente o que mudou).
CREATE TABLE IF NOT EXISTS public.sefaz_sync_state (
  company_id uuid PRIMARY KEY REFERENCES public.companies(id) ON DELETE CASCADE,
  last_incremental_at timestamptz,
  last_nsu text,
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.sefaz_sync_jobs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sefaz_sync_job_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sefaz_sync_state ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Equipe interna vê sincronizações da Central SEFAZ" ON public.sefaz_sync_jobs;
CREATE POLICY "Equipe interna vê sincronizações da Central SEFAZ"
  ON public.sefaz_sync_jobs FOR SELECT TO authenticated
  USING (public.is_internal_user(auth.uid()) AND public.can_access_company(auth.uid(), company_id));

DROP POLICY IF EXISTS "Equipe interna cria sincronizações da Central SEFAZ" ON public.sefaz_sync_jobs;
CREATE POLICY "Equipe interna cria sincronizações da Central SEFAZ"
  ON public.sefaz_sync_jobs FOR INSERT TO authenticated
  WITH CHECK (public.is_internal_user(auth.uid()) AND public.can_access_company(auth.uid(), company_id));

DROP POLICY IF EXISTS "Equipe interna atualiza sincronizações da Central SEFAZ" ON public.sefaz_sync_jobs;
CREATE POLICY "Equipe interna atualiza sincronizações da Central SEFAZ"
  ON public.sefaz_sync_jobs FOR UPDATE TO authenticated
  USING (public.is_internal_user(auth.uid()) AND public.can_access_company(auth.uid(), company_id))
  WITH CHECK (public.is_internal_user(auth.uid()) AND public.can_access_company(auth.uid(), company_id));

DROP POLICY IF EXISTS "Equipe interna vê itens das sincronizações" ON public.sefaz_sync_job_items;
CREATE POLICY "Equipe interna vê itens das sincronizações"
  ON public.sefaz_sync_job_items FOR SELECT TO authenticated
  USING (public.is_internal_user(auth.uid()) AND public.can_access_company(auth.uid(), company_id));

DROP POLICY IF EXISTS "Equipe interna grava itens das sincronizações" ON public.sefaz_sync_job_items;
CREATE POLICY "Equipe interna grava itens das sincronizações"
  ON public.sefaz_sync_job_items FOR ALL TO authenticated
  USING (public.is_internal_user(auth.uid()) AND public.can_access_company(auth.uid(), company_id))
  WITH CHECK (public.is_internal_user(auth.uid()) AND public.can_access_company(auth.uid(), company_id));

DROP POLICY IF EXISTS "Equipe interna vê estado de sincronização" ON public.sefaz_sync_state;
CREATE POLICY "Equipe interna vê estado de sincronização"
  ON public.sefaz_sync_state FOR SELECT TO authenticated
  USING (public.is_internal_user(auth.uid()) AND public.can_access_company(auth.uid(), company_id));

DROP POLICY IF EXISTS "Equipe interna grava estado de sincronização" ON public.sefaz_sync_state;
CREATE POLICY "Equipe interna grava estado de sincronização"
  ON public.sefaz_sync_state FOR ALL TO authenticated
  USING (public.is_internal_user(auth.uid()) AND public.can_access_company(auth.uid(), company_id))
  WITH CHECK (public.is_internal_user(auth.uid()) AND public.can_access_company(auth.uid(), company_id));

GRANT SELECT, INSERT, UPDATE ON public.sefaz_sync_jobs TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.sefaz_sync_job_items TO authenticated;
GRANT SELECT, INSERT, UPDATE ON public.sefaz_sync_state TO authenticated;

-- Atualiza updated_at automaticamente.
CREATE OR REPLACE FUNCTION public.sefaz_sync_touch_updated_at()
RETURNS trigger LANGUAGE plpgsql SET search_path TO 'public' AS $$
BEGIN NEW.updated_at = now(); RETURN NEW; END $$;

DROP TRIGGER IF EXISTS sefaz_sync_jobs_touch ON public.sefaz_sync_jobs;
CREATE TRIGGER sefaz_sync_jobs_touch BEFORE UPDATE ON public.sefaz_sync_jobs
  FOR EACH ROW EXECUTE FUNCTION public.sefaz_sync_touch_updated_at();

DROP TRIGGER IF EXISTS sefaz_sync_job_items_touch ON public.sefaz_sync_job_items;
CREATE TRIGGER sefaz_sync_job_items_touch BEFORE UPDATE ON public.sefaz_sync_job_items
  FOR EACH ROW EXECUTE FUNCTION public.sefaz_sync_touch_updated_at();

-- A sincronização manual grava os XMLs capturados pelo robô na mesma tabela usada pela rotina automática.
DROP POLICY IF EXISTS "Equipe interna grava notas capturadas na SEFAZ" ON public.sefaz_central_documents;
CREATE POLICY "Equipe interna grava notas capturadas na SEFAZ"
  ON public.sefaz_central_documents FOR INSERT TO authenticated
  WITH CHECK (public.is_internal_user(auth.uid()) AND public.can_access_company(auth.uid(), company_id));

DROP POLICY IF EXISTS "Equipe interna atualiza notas capturadas na SEFAZ" ON public.sefaz_central_documents;
CREATE POLICY "Equipe interna atualiza notas capturadas na SEFAZ"
  ON public.sefaz_central_documents FOR UPDATE TO authenticated
  USING (public.is_internal_user(auth.uid()) AND public.can_access_company(auth.uid(), company_id))
  WITH CHECK (public.is_internal_user(auth.uid()) AND public.can_access_company(auth.uid(), company_id));

GRANT INSERT, UPDATE ON public.sefaz_central_documents TO authenticated;

-- Realtime para acompanhar o andamento sem atualizar a página.
DO $$ BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE public.sefaz_sync_jobs;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE public.sefaz_sync_job_items;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
