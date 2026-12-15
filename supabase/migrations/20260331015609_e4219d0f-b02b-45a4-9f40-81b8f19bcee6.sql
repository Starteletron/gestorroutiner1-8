
ALTER TABLE public.purchase_items 
ADD COLUMN IF NOT EXISTS received_quantity numeric NOT NULL DEFAULT 0;
