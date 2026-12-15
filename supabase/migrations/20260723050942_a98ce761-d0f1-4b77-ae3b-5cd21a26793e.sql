ALTER TABLE public.warehouse_expeditions ADD COLUMN IF NOT EXISTS nfe_details JSONB;

-- Re-grant permissions
GRANT ALL ON public.warehouse_expeditions TO authenticated;
GRANT ALL ON public.warehouse_expeditions TO service_role;