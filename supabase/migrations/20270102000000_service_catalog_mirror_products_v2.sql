-- ============================================================================
-- Espelha os SERVIÇOS do catálogo (service_catalog) na tabela `products`
-- para que apareçam na busca do PDV / Vendas (que consulta `products`).
--
-- v2: versão simplificada e idempotente. A v1 (20270101000000) falhou e nada
-- dela foi aplicado, então esta migration cria tudo do zero com segurança.
--
-- Regras:
--  * Só espelha serviços ATIVOS e habilitados para Vendas/PDV/Cotações/Cliente
--    (ou sem restrição de módulos).
--  * O espelho tem is_service = true, service_catalog_id preenchido, estoque
--    simbólico (999999) e tipo_item = 'revenda' (valor padrão da tabela, aceito
--    pelo filtro do PDV).
--  * Ao vender o espelho, o gatilho de sale_items/quote_items move o id para
--    service_catalog_id e zera product_id (continua sendo SERVIÇO, nunca mercadoria).
-- ============================================================================

-- 1) Coluna de vínculo + índice único parcial
ALTER TABLE public.products ADD COLUMN IF NOT EXISTS service_catalog_id uuid;

CREATE UNIQUE INDEX IF NOT EXISTS uq_products_service_catalog_id
  ON public.products (service_catalog_id)
  WHERE service_catalog_id IS NOT NULL;

-- 2) Função de sincronização (gatilho em service_catalog)
CREATE OR REPLACE FUNCTION public.service_catalog_mirror_to_product()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  v_enabled boolean;
  v_price numeric;
BEGIN
  IF TG_OP = 'DELETE' THEN
    UPDATE public.products
       SET active = false, updated_at = now()
     WHERE service_catalog_id = OLD.id;
    RETURN OLD;
  END IF;

  v_enabled := COALESCE(NEW.active, true)
    AND (
      NEW.modules IS NULL
      OR array_length(NEW.modules, 1) IS NULL
      OR NEW.modules && ARRAY['vendas', 'pdv', 'cotacoes', 'area_cliente', 'cliente']::text[]
    );

  v_price := COALESCE(NEW.default_price, NEW.suggested_amount, 0);

  IF v_enabled THEN
    INSERT INTO public.products (
      company_id, service_catalog_id, name, nome_fiscal, sku, codigo_fiscal,
      unit, description, price, cost, stock_quantity, reserved_quantity,
      min_stock, active, is_service
    ) VALUES (
      NEW.company_id, NEW.id, NEW.name, NEW.name, NEW.code, NEW.code,
      COALESCE(NEW.unit, 'UN'), NEW.default_description, v_price, COALESCE(NEW.unit_cost, 0),
      999999, 0, 0, true, true
    )
    ON CONFLICT (service_catalog_id) WHERE service_catalog_id IS NOT NULL
    DO UPDATE SET
      company_id = EXCLUDED.company_id,
      name = EXCLUDED.name,
      nome_fiscal = EXCLUDED.nome_fiscal,
      sku = EXCLUDED.sku,
      codigo_fiscal = EXCLUDED.codigo_fiscal,
      unit = EXCLUDED.unit,
      description = EXCLUDED.description,
      price = EXCLUDED.price,
      cost = EXCLUDED.cost,
      stock_quantity = 999999,
      active = true,
      is_service = true,
      updated_at = now();
  ELSE
    UPDATE public.products
       SET active = false, updated_at = now()
     WHERE service_catalog_id = NEW.id;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_service_catalog_mirror_product ON public.service_catalog;
CREATE TRIGGER trg_service_catalog_mirror_product
AFTER INSERT OR UPDATE OR DELETE ON public.service_catalog
FOR EACH ROW EXECUTE FUNCTION public.service_catalog_mirror_to_product();

-- 3) Backfill: espelha todos os serviços já cadastrados (inclui
--    "Instalação de equipamentos", R$ 200,00, módulos cliente/vendas/cotacoes).
DO $$
DECLARE
  s record;
BEGIN
  FOR s IN
    SELECT * FROM public.service_catalog
     WHERE COALESCE(active, true) = true
       AND (
         modules IS NULL
         OR array_length(modules, 1) IS NULL
         OR modules && ARRAY['vendas', 'pdv', 'cotacoes', 'area_cliente', 'cliente']::text[]
       )
  LOOP
    BEGIN
      INSERT INTO public.products (
        company_id, service_catalog_id, name, nome_fiscal, sku, codigo_fiscal,
        unit, description, price, cost, stock_quantity, reserved_quantity,
        min_stock, active, is_service
      ) VALUES (
        s.company_id, s.id, s.name, s.name, s.code, s.code,
        COALESCE(s.unit, 'UN'), s.default_description,
        COALESCE(s.default_price, s.suggested_amount, 0), COALESCE(s.unit_cost, 0),
        999999, 0, 0, true, true
      )
      ON CONFLICT (service_catalog_id) WHERE service_catalog_id IS NOT NULL
      DO UPDATE SET
        company_id = EXCLUDED.company_id,
        name = EXCLUDED.name,
        nome_fiscal = EXCLUDED.nome_fiscal,
        sku = EXCLUDED.sku,
        codigo_fiscal = EXCLUDED.codigo_fiscal,
        unit = EXCLUDED.unit,
        description = EXCLUDED.description,
        price = EXCLUDED.price,
        cost = EXCLUDED.cost,
        stock_quantity = 999999,
        active = true,
        is_service = true,
        updated_at = now();
    EXCEPTION WHEN OTHERS THEN
      -- Não interrompe o backfill por causa de um serviço específico.
      RAISE NOTICE 'Falha ao espelhar serviço % (%): %', s.id, s.name, SQLERRM;
    END;
  END LOOP;
END;
$$;

-- 4) Vendas: se o item chegar com o id do produto ESPELHADO em product_id,
--    move para service_catalog_id e zera product_id (continua sendo serviço).
CREATE OR REPLACE FUNCTION public.sale_items_normalize_service()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  v_mirror uuid;
BEGIN
  IF NEW.service_catalog_id IS NULL AND NEW.product_id IS NOT NULL THEN
    SELECT p.service_catalog_id INTO v_mirror
      FROM public.products p
     WHERE p.id = NEW.product_id;

    IF v_mirror IS NOT NULL THEN
      NEW.service_catalog_id := v_mirror;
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

-- 5) Cotações: mesmo tratamento para quote_items
DROP TRIGGER IF EXISTS trg_quote_items_normalize_service ON public.quote_items;
CREATE TRIGGER trg_quote_items_normalize_service
BEFORE INSERT OR UPDATE OF product_id, service_catalog_id ON public.quote_items
FOR EACH ROW EXECUTE FUNCTION public.sale_items_normalize_service();
