ALTER TABLE public.financial_categories
  ADD COLUMN IF NOT EXISTS slug text,
  ADD COLUMN IF NOT EXISTS is_system boolean NOT NULL DEFAULT false;

-- Reaproveita as categorias globais existentes
UPDATE public.financial_categories
   SET slug = 'receita_servico', is_system = true, nome = 'Receita de Serviço'
 WHERE company_id IS NULL AND tipo = 'receita' AND nome = 'Serviços';

UPDATE public.financial_categories
   SET slug = 'receita_venda', is_system = true, nome = 'Receita de Venda'
 WHERE company_id IS NULL AND tipo = 'receita' AND nome = 'Vendas';

-- Garante existência dos dois padrões globais
INSERT INTO public.financial_categories (nome, tipo, slug, is_system, ativo)
SELECT 'Receita de Serviço', 'receita', 'receita_servico', true, true
WHERE NOT EXISTS (
  SELECT 1 FROM public.financial_categories WHERE company_id IS NULL AND slug = 'receita_servico'
);

INSERT INTO public.financial_categories (nome, tipo, slug, is_system, ativo)
SELECT 'Receita de Venda', 'receita', 'receita_venda', true, true
WHERE NOT EXISTS (
  SELECT 1 FROM public.financial_categories WHERE company_id IS NULL AND slug = 'receita_venda'
);

CREATE UNIQUE INDEX IF NOT EXISTS financial_categories_scope_slug_uidx
  ON public.financial_categories (COALESCE(company_id, '00000000-0000-0000-0000-000000000000'::uuid), slug)
  WHERE slug IS NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS cft_company_codigo_uidx
  ON public.company_financial_transactions (company_id, codigo_extrato)
  WHERE codigo_extrato IS NOT NULL AND codigo_extrato <> '';