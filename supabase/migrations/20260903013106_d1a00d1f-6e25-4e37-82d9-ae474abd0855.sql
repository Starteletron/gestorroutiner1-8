ALTER TABLE public.service_catalog
  ADD COLUMN IF NOT EXISTS category TEXT,
  ADD COLUMN IF NOT EXISTS unit TEXT NOT NULL DEFAULT 'UN',
  ADD COLUMN IF NOT EXISTS estimated_minutes INTEGER,
  ADD COLUMN IF NOT EXISTS default_price NUMERIC NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS emits_nfse BOOLEAN NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS modules TEXT[] NOT NULL DEFAULT ARRAY['financeiro']::TEXT[];

UPDATE public.service_catalog
  SET default_price = COALESCE(suggested_amount, 0)
  WHERE default_price = 0 AND suggested_amount IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_service_catalog_modules ON public.service_catalog USING GIN (modules);

ALTER TABLE public.lavajato_services
  ADD COLUMN IF NOT EXISTS service_catalog_id UUID REFERENCES public.service_catalog(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_lavajato_services_catalog ON public.lavajato_services(service_catalog_id);

-- Backfill: cria no catálogo central os serviços de lava-jato ainda não vinculados
WITH inserted AS (
  INSERT INTO public.service_catalog (
    company_id, name, default_description, default_price, suggested_amount,
    estimated_minutes, category, unit, modules, active, emits_nfse
  )
  SELECT ls.company_id, ls.nome, ls.descricao, COALESCE(ls.preco, 0), COALESCE(ls.preco, 0),
         ls.tempo_estimado_min, 'Lava-Jato', 'UN', ARRAY['lavajato']::TEXT[], ls.ativo, true
  FROM public.lavajato_services ls
  WHERE ls.service_catalog_id IS NULL
  RETURNING id, company_id, name
)
UPDATE public.lavajato_services ls
SET service_catalog_id = i.id
FROM inserted i
WHERE ls.service_catalog_id IS NULL
  AND ls.company_id = i.company_id
  AND ls.nome = i.name;