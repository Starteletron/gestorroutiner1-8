ALTER TABLE public.warehouse_stock_movements 
DROP CONSTRAINT IF EXISTS warehouse_stock_movements_company_id_fkey;

ALTER TABLE public.warehouse_stock_movements 
ADD CONSTRAINT warehouse_stock_movements_company_id_fkey 
FOREIGN KEY (company_id) REFERENCES public.companies(id) ON DELETE CASCADE;
