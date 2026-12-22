-- Espelha os serviços do catálogo (service_catalog) habilitados para Vendas / PDV
-- na tabela `products`, para que a tela do PDV (que consulta `products`) encontre
-- os serviços cadastrados (ex.: "Instalação de equipamentos").
--
-- Regras:
-- - Só são espelhados serviços ATIVOS e habilitados para Vendas/PDV/Área do cliente
--   (ou sem restrição de módulos). Serviço só de "cotações" não é espelhado.
-- - O produto espelhado tem `is_service = true`, `service_catalog_id` preenchido,
--   estoque simbólico (999999) e `tipo_item = NULL` (não entra em listas de
--   matéria-prima nem de revenda).
-- - Ao gravar uma venda/cotação com o id do produto espelhado, os gatilhos movem
--   o item para `service_catalog_id` e zeram `product_id` (continua sendo SERVIÇO).

ALTER TABLE public.products
  ADD COLUMN IF NOT EXISTS service_catalog_id uuid;

CREATE UNIQUE INDEX IF NOT EXISTS products_service_catalog_id_uidx
  ON public.products (service_catalog_id)
  WHERE service_catalog_id IS NOT NULL;

CREATE OR REPLACE FUNCTION public.service_catalog_enabled_for_pdv(_modules text[])
RETURNS boolean
LANGUAGE sql
IMMUTABLE
AS $$
  SELECT _modules IS NULL
      OR cardinality(_modules) = 0
      OR _modules && ARRAY['vendas', 'pdv', 'area_cliente', 'cliente']::text[];
$$;

CREATE OR REPLACE FUNCTION public.sync_service_to_products()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  v_enabled boolean;
  v_price numeric;
BEGIN
  v_enabled := COALESCE(NEW.active, true) AND public.service_catalog_enabled_for_pdv(NEW.modules);
  v_price := COALESCE(NEW.default_price, NEW.suggested_amount, 0);

  IF v_enabled THEN
    INSERT INTO public.products (
      company_id, service_catalog_id, name, sku, barcode, unit, description,
      price, cost, stock_quantity, min_stock, reserved_quantity,
      is_service, active, tipo_item
    ) VALUES (
      NEW.company_id, NEW.id, NEW.name, NEW.code, NULL, COALESCE(NEW.unit, 'UN'), NEW.default_description,
      v_price, COALESCE(NEW.unit_cost, 0), 999999, 0, 0,
      true, true, NULL
    )
    ON CONFLICT (service_catalog_id) WHERE service_catalog_id IS NOT NULL
    DO UPDATE SET
      company_id = EXCLUDED.company_id,
      name = EXCLUDED.name,
      sku = EXCLUDED.sku,
      unit = EXCLUDED.unit,
      description = EXCLUDED.description,
      price = EXCLUDED.price,
      cost = EXCLUDED.cost,
      stock_quantity = 999999,
      reserved_quantity = 0,
      is_service = true,
      active = true,
      tipo_item = NULL,
      updated_at = now();
  ELSE
    UPDATE public.products
       SET active = false, updated_at = now()
     WHERE service_catalog_id = NEW.id;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_service_catalog_sync_product ON public.service_catalog;
CREATE TRIGGER trg_service_catalog_sync_product
AFTER INSERT OR UPDATE OF name, code, unit, default_description, default_price, suggested_amount, unit_cost, active, modules, company_id
ON public.service_catalog
FOR EACH ROW EXECUTE FUNCTION public.sync_service_to_products();

CREATE OR REPLACE FUNCTION public.service_catalog_deactivate_product()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
BEGIN
  UPDATE public.products
     SET active = false, updated_at = now()
   WHERE service_catalog_id = OLD.id;
  RETURN OLD;
END;
$$;

DROP TRIGGER IF EXISTS trg_service_catalog_deactivate_product ON public.service_catalog;
CREATE TRIGGER trg_service_catalog_deactivate_product
AFTER DELETE ON public.service_catalog
FOR EACH ROW EXECUTE FUNCTION public.service_catalog_deactivate_product();

-- Backfill: espelha os serviços já cadastrados.
INSERT INTO public.products (
  company_id, service_catalog_id, name, sku, barcode, unit, description,
  price, cost, stock_quantity, min_stock, reserved_quantity,
  is_service, active, tipo_item
)
SELECT
  s.company_id, s.id, s.name, s.code, NULL, COALESCE(s.unit, 'UN'), s.default_description,
  COALESCE(s.default_price, s.suggested_amount, 0), COALESCE(s.unit_cost, 0), 999999, 0, 0,
  true, true, NULL
FROM public.service_catalog s
WHERE COALESCE(s.active, true)
  AND public.service_catalog_enabled_for_pdv(s.modules)
ON CONFLICT (service_catalog_id) WHERE service_catalog_id IS NOT NULL
DO UPDATE SET
  company_id = EXCLUDED.company_id,
  name = EXCLUDED.name,
  sku = EXCLUDED.sku,
  unit = EXCLUDED.unit,
  description = EXCLUDED.description,
  price = EXCLUDED.price,
  cost = EXCLUDED.cost,
  stock_quantity = 999999,
  reserved_quantity = 0,
  is_service = true,
  active = true,
  tipo_item = NULL,
  updated_at = now();

-- Desativa espelhos de serviços que foram desligados/desabilitados.
UPDATE public.products p
   SET active = false, updated_at = now()
 WHERE p.service_catalog_id IS NOT NULL
   AND NOT EXISTS (
     SELECT 1 FROM public.service_catalog s
      WHERE s.id = p.service_catalog_id
        AND COALESCE(s.active, true)
        AND public.service_catalog_enabled_for_pdv(s.modules)
   );

-- Venda: se o item vier com o id do produto espelhado (ou do próprio serviço),
-- grava como serviço (service_catalog_id) e zera product_id.
CREATE OR REPLACE FUNCTION public.sale_items_normalize_service()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  v_service_id uuid;
BEGIN
  IF NEW.service_catalog_id IS NULL AND NEW.product_id IS NOT NULL THEN
    SELECT p.service_catalog_id INTO v_service_id
      FROM public.products p
     WHERE p.id = NEW.product_id;

    IF v_service_id IS NOT NULL THEN
      NEW.service_catalog_id := v_service_id;
      NEW.product_id := NULL;
    ELSIF NOT EXISTS (SELECT 1 FROM public.products WHERE id = NEW.product_id)
       AND EXISTS (SELECT 1 FROM public.service_catalog WHERE id = NEW.product_id) THEN
      NEW.service_catalog_id := NEW.product_id;
      NEW.product_id := NULL;
    END IF;
  END IF;

  IF NEW.service_catalog_id IS NOT NULL THEN
    NEW.product_id := NULL;
  END IF;

  RETURN NEW;
END;
$$;

-- Cotação: mesma normalização para itens de serviço.
CREATE OR REPLACE FUNCTION public.quote_items_normalize_service()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  v_service_id uuid;
BEGIN
  IF NEW.service_catalog_id IS NULL AND NEW.product_id IS NOT NULL THEN
    SELECT p.service_catalog_id INTO v_service_id
      FROM public.products p
     WHERE p.id = NEW.product_id;

    IF v_service_id IS NOT NULL THEN
      NEW.service_catalog_id := v_service_id;
      NEW.product_id := NULL;
    END IF;
  END IF;

  IF NEW.service_catalog_id IS NOT NULL THEN
    NEW.product_id := NULL;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_quote_items_normalize_service ON public.quote_items;
CREATE TRIGGER trg_quote_items_normalize_service
BEFORE INSERT OR UPDATE ON public.quote_items
FOR EACH ROW EXECUTE FUNCTION public.quote_items_normalize_service();
