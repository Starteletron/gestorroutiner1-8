ALTER TABLE public.service_catalog
  ADD COLUMN IF NOT EXISTS is_addon boolean NOT NULL DEFAULT false;

ALTER TABLE public.lavajato_addons
  ADD COLUMN IF NOT EXISTS service_catalog_id uuid REFERENCES public.service_catalog(id) ON DELETE SET NULL;

CREATE UNIQUE INDEX IF NOT EXISTS lavajato_addons_service_catalog_id_uidx
  ON public.lavajato_addons(service_catalog_id)
  WHERE service_catalog_id IS NOT NULL;

CREATE OR REPLACE FUNCTION public.sync_service_catalog_addon()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NEW.is_addon THEN
    INSERT INTO public.lavajato_addons (
      company_id,
      nome,
      descricao,
      preco,
      ativo,
      service_catalog_id,
      updated_at
    ) VALUES (
      NEW.company_id,
      NEW.name,
      NEW.default_description,
      COALESCE(NEW.default_price, NEW.suggested_amount, 0),
      NEW.active,
      NEW.id,
      now()
    )
    ON CONFLICT (service_catalog_id) WHERE service_catalog_id IS NOT NULL
    DO UPDATE SET
      company_id = EXCLUDED.company_id,
      nome = EXCLUDED.nome,
      descricao = EXCLUDED.descricao,
      preco = EXCLUDED.preco,
      ativo = EXCLUDED.ativo,
      updated_at = now();
  ELSE
    UPDATE public.lavajato_addons
       SET ativo = false,
           updated_at = now()
     WHERE service_catalog_id = NEW.id;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS service_catalog_sync_addon ON public.service_catalog;
CREATE TRIGGER service_catalog_sync_addon
AFTER INSERT OR UPDATE OF is_addon, name, default_description, default_price, suggested_amount, active, company_id
ON public.service_catalog
FOR EACH ROW
EXECUTE FUNCTION public.sync_service_catalog_addon();

INSERT INTO public.lavajato_addons (
  company_id,
  nome,
  descricao,
  preco,
  ativo,
  service_catalog_id,
  updated_at
)
SELECT
  service.company_id,
  service.name,
  service.default_description,
  COALESCE(service.default_price, service.suggested_amount, 0),
  service.active,
  service.id,
  now()
FROM public.service_catalog AS service
WHERE service.is_addon
ON CONFLICT (service_catalog_id) WHERE service_catalog_id IS NOT NULL
DO UPDATE SET
  company_id = EXCLUDED.company_id,
  nome = EXCLUDED.nome,
  descricao = EXCLUDED.descricao,
  preco = EXCLUDED.preco,
  ativo = EXCLUDED.ativo,
  updated_at = now();

REVOKE ALL ON FUNCTION public.sync_service_catalog_addon() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.sync_service_catalog_addon() TO service_role;