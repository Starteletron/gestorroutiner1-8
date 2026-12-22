-- Garante que itens de serviço vendidos pelo PDV/cotações sejam sempre gravados
-- como serviço: `product_id = NULL` e `service_catalog_id` preenchido.
--
-- Se alguma tela enviar o UUID do serviço em `product_id` (porque o item veio do
-- catálogo de serviços e não de `products`), o gatilho move o valor para
-- `service_catalog_id` e zera `product_id`, evitando violação de chave
-- estrangeira em `products` e mantendo a venda identificada como serviço.

CREATE OR REPLACE FUNCTION public.sale_items_normalize_service()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NEW.service_catalog_id IS NULL AND NEW.product_id IS NOT NULL THEN
    IF NOT EXISTS (SELECT 1 FROM public.products WHERE id = NEW.product_id)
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

DROP TRIGGER IF EXISTS trg_sale_items_normalize_service ON public.sale_items;

CREATE TRIGGER trg_sale_items_normalize_service
BEFORE INSERT OR UPDATE OF product_id, service_catalog_id ON public.sale_items
FOR EACH ROW
EXECUTE FUNCTION public.sale_items_normalize_service();

-- Índice para localizar rapidamente os itens de serviço de uma venda.
CREATE INDEX IF NOT EXISTS idx_sale_items_service_catalog_id
  ON public.sale_items (service_catalog_id)
  WHERE service_catalog_id IS NOT NULL;
