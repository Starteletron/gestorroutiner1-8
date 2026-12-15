ALTER TABLE public.purchase_items 
ADD COLUMN icms_aliquota NUMERIC DEFAULT 0,
ADD COLUMN icms_valor NUMERIC DEFAULT 0;