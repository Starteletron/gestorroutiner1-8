
-- Add order_number column
ALTER TABLE public.store_orders ADD COLUMN IF NOT EXISTS order_number TEXT;

-- Create sequence for order numbers
CREATE SEQUENCE IF NOT EXISTS store_order_number_seq START WITH 1;

-- Create trigger function to auto-generate order_number per company
CREATE OR REPLACE FUNCTION public.generate_store_order_number()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  next_num INTEGER;
BEGIN
  -- Get next number for this company
  SELECT COALESCE(MAX(
    CASE WHEN order_number ~ '^\d+$' THEN order_number::integer ELSE 0 END
  ), 0) + 1
  INTO next_num
  FROM store_orders
  WHERE company_id = NEW.company_id;
  
  NEW.order_number := LPAD(next_num::text, 6, '0');
  RETURN NEW;
END;
$$;

-- Create trigger
DROP TRIGGER IF EXISTS trg_store_order_number ON store_orders;
CREATE TRIGGER trg_store_order_number
  BEFORE INSERT ON store_orders
  FOR EACH ROW
  WHEN (NEW.order_number IS NULL)
  EXECUTE FUNCTION generate_store_order_number();

-- Backfill existing orders
WITH numbered AS (
  SELECT id, company_id,
    ROW_NUMBER() OVER (PARTITION BY company_id ORDER BY created_at) as rn
  FROM store_orders
  WHERE order_number IS NULL
)
UPDATE store_orders so
SET order_number = LPAD(n.rn::text, 6, '0')
FROM numbered n
WHERE so.id = n.id;
