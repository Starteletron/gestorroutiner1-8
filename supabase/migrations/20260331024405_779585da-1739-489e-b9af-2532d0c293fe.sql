ALTER TABLE public.purchase_receiving
ADD COLUMN IF NOT EXISTS serial_numbers text[] NOT NULL DEFAULT '{}';