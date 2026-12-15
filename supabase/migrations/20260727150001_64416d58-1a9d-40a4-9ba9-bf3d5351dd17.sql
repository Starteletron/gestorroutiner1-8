-- Products
CREATE INDEX IF NOT EXISTS idx_products_company_active ON public.products (company_id, active);
CREATE INDEX IF NOT EXISTS idx_products_company_service ON public.products (company_id, is_service);
CREATE INDEX IF NOT EXISTS idx_products_company_name ON public.products (company_id, name);
CREATE EXTENSION IF NOT EXISTS pg_trgm WITH SCHEMA extensions;
CREATE INDEX IF NOT EXISTS idx_products_name_trgm ON public.products USING gin (name extensions.gin_trgm_ops);
CREATE INDEX IF NOT EXISTS idx_products_company_sku ON public.products (company_id, sku);
CREATE INDEX IF NOT EXISTS idx_products_codigo_fiscal ON public.products (company_id, codigo_fiscal);
CREATE INDEX IF NOT EXISTS idx_products_category ON public.products (category_id);
CREATE INDEX IF NOT EXISTS idx_products_warehouse ON public.products (warehouse_id);

-- Stock movements
CREATE INDEX IF NOT EXISTS idx_stock_movements_company_created ON public.stock_movements (company_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_stock_movements_product_created ON public.stock_movements (product_id, created_at DESC);

-- Purchases
CREATE INDEX IF NOT EXISTS idx_purchase_items_product ON public.purchase_items (product_id);
CREATE INDEX IF NOT EXISTS idx_purchase_receiving_purchase_created ON public.purchase_receiving (purchase_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_purchase_receiving_product ON public.purchase_receiving (product_id);

-- Warehouse expeditions
CREATE INDEX IF NOT EXISTS idx_warehouse_expeditions_company_created ON public.warehouse_expeditions (company_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_warehouse_expeditions_company_data_venda ON public.warehouse_expeditions (company_id, data_venda DESC);
CREATE INDEX IF NOT EXISTS idx_warehouse_expeditions_warehouse ON public.warehouse_expeditions (warehouse_id);
CREATE INDEX IF NOT EXISTS idx_warehouse_expedition_unlinked_items_expedition ON public.warehouse_expedition_unlinked_items (expedition_id);