ALTER TABLE public.fiscal_invoices 
ADD COLUMN transport JSONB,
ADD COLUMN freight_modality TEXT;