ALTER TABLE public.purchases ADD COLUMN icms_valor NUMERIC DEFAULT 0;
ALTER TABLE public.purchases ADD COLUMN icms_aliquota NUMERIC DEFAULT 0;