-- Persistência de extratos bancários e conciliação com a Produção
-- 1) Índice único para permitir upsert idempotente das linhas do extrato por empresa + hash
CREATE UNIQUE INDEX IF NOT EXISTS company_bank_statements_company_hash_key
  ON public.company_bank_statements (company_id, hash_transacao);

-- 2) Índice para busca por data/empresa
CREATE INDEX IF NOT EXISTS idx_bank_statements_company_data
  ON public.company_bank_statements (company_id, data_transacao);

-- 3) Índice para localizar importações por competência
CREATE INDEX IF NOT EXISTS idx_bank_statement_imports_company_comp
  ON public.company_bank_statement_imports (company_id, competencia, updated_at DESC);

-- 4) Política de escrita para usuários internos/contadores com acesso financeiro à empresa
DROP POLICY IF EXISTS "statement_imports_access" ON public.company_bank_statement_imports;
CREATE POLICY "statement_imports_access" ON public.company_bank_statement_imports
  FOR ALL TO authenticated
  USING (public.can_access_company_financials(auth.uid(), company_id))
  WITH CHECK (public.can_access_company_financials(auth.uid(), company_id));

-- 5) company_bank_statements: permitir INSERT/UPDATE/DELETE para quem tem acesso financeiro à empresa
DROP POLICY IF EXISTS "bank_statements_financial_access" ON public.company_bank_statements;
CREATE POLICY "bank_statements_financial_access" ON public.company_bank_statements
  FOR ALL TO authenticated
  USING (public.can_access_company_financials(auth.uid(), company_id))
  WITH CHECK (public.can_access_company_financials(auth.uid(), company_id));

-- 6) Trigger de updated_at nas importações
CREATE OR REPLACE FUNCTION public.touch_bank_statement_import_updated_at()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_touch_bank_statement_import_updated_at ON public.company_bank_statement_imports;
CREATE TRIGGER trg_touch_bank_statement_import_updated_at
  BEFORE UPDATE ON public.company_bank_statement_imports
  FOR EACH ROW EXECUTE FUNCTION public.touch_bank_statement_import_updated_at();
