-- Cotações com serviços do catálogo (service_catalog) misturados a produtos.
-- quote_items passa a guardar a referência do serviço, permitindo orçamentos
-- combinados (peças + mão de obra/instalação) e a emissão posterior de NFS-e.

ALTER TABLE public.quote_items
  ADD COLUMN IF NOT EXISTS service_catalog_id uuid REFERENCES public.service_catalog(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_quote_items_service_catalog_id
  ON public.quote_items (service_catalog_id);
