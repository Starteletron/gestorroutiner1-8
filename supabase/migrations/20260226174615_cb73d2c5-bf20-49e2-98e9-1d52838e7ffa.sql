
-- Add new columns to purchases table for import support
ALTER TABLE public.purchases 
  ADD COLUMN IF NOT EXISTS tipo TEXT NOT NULL DEFAULT 'nacional',
  ADD COLUMN IF NOT EXISTS status TEXT NOT NULL DEFAULT 'recebido',
  ADD COLUMN IF NOT EXISTS fornecedor_pais TEXT,
  ADD COLUMN IF NOT EXISTS data_pedido DATE DEFAULT CURRENT_DATE,
  ADD COLUMN IF NOT EXISTS previsao_chegada DATE;

-- Create purchase status history table
CREATE TABLE IF NOT EXISTS public.purchase_status_history (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  purchase_id UUID NOT NULL REFERENCES public.purchases(id) ON DELETE CASCADE,
  status TEXT NOT NULL,
  observacao TEXT,
  changed_by UUID REFERENCES auth.users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Enable RLS
ALTER TABLE public.purchase_status_history ENABLE ROW LEVEL SECURITY;

-- RLS policies for purchase_status_history
CREATE POLICY "Members can view purchase status history"
ON public.purchase_status_history
FOR SELECT TO authenticated
USING (
  EXISTS (
    SELECT 1 FROM public.purchases p
    WHERE p.id = purchase_status_history.purchase_id
    AND public.is_company_member(auth.uid(), p.company_id)
  )
);

CREATE POLICY "Members can insert purchase status history"
ON public.purchase_status_history
FOR INSERT TO authenticated
WITH CHECK (
  EXISTS (
    SELECT 1 FROM public.purchases p
    WHERE p.id = purchase_status_history.purchase_id
    AND public.is_company_member(auth.uid(), p.company_id)
  )
);

-- Create function to auto-create stock movements when purchase is received
CREATE OR REPLACE FUNCTION public.auto_stock_entry_on_purchase_received()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
BEGIN
  -- Only trigger when status changes to 'recebido'
  IF NEW.status = 'recebido' AND (OLD.status IS NULL OR OLD.status != 'recebido') THEN
    INSERT INTO public.stock_movements (company_id, product_id, type, quantity, unit_cost, reference_id, created_by, notes)
    SELECT 
      NEW.company_id,
      pi.product_id,
      CASE WHEN NEW.tipo = 'importacao' THEN 'importacao' ELSE 'compra' END,
      pi.quantity,
      pi.unit_cost,
      NEW.id,
      NEW.purchased_by,
      'Entrada automática - ' || CASE WHEN NEW.tipo = 'importacao' THEN 'Importação' ELSE 'Compra' END || ' #' || LEFT(NEW.id::text, 8)
    FROM public.purchase_items pi
    WHERE pi.purchase_id = NEW.id;
  END IF;
  RETURN NEW;
END;
$$;

-- Create trigger
DROP TRIGGER IF EXISTS trigger_auto_stock_on_purchase_received ON public.purchases;
CREATE TRIGGER trigger_auto_stock_on_purchase_received
  AFTER UPDATE OF status ON public.purchases
  FOR EACH ROW
  EXECUTE FUNCTION public.auto_stock_entry_on_purchase_received();

-- Update the update_product_stock function to handle 'importacao' type
CREATE OR REPLACE FUNCTION public.update_product_stock()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    IF NEW.type IN ('entrada', 'compra', 'importacao', 'ajuste') AND NEW.quantity > 0 THEN
      UPDATE public.products 
      SET stock_quantity = stock_quantity + ABS(NEW.quantity),
          updated_at = now()
      WHERE id = NEW.product_id;
    ELSIF NEW.type IN ('saida', 'venda') OR (NEW.type = 'ajuste' AND NEW.quantity < 0) THEN
      UPDATE public.products 
      SET stock_quantity = stock_quantity - ABS(NEW.quantity),
          updated_at = now()
      WHERE id = NEW.product_id;
    END IF;
  END IF;
  RETURN NEW;
END;
$$;
