ALTER TABLE public.warehouse_expeditions 
ADD COLUMN warehouse_id UUID REFERENCES public.warehouses(id) ON DELETE SET NULL;

COMMENT ON COLUMN public.warehouse_expeditions.warehouse_id IS 'ID do armazém de onde o estoque está sendo retirado (Matriz, Filial, etc)';