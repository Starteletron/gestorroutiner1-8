
CREATE OR REPLACE FUNCTION public.auto_stock_entry_on_purchase_received()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
BEGIN
  -- Only trigger when status changes to 'recebido'
  IF NEW.status = 'recebido' AND (OLD.status IS NULL OR OLD.status != 'recebido') THEN
    INSERT INTO public.stock_movements (company_id, product_id, type, quantity, unit_cost, reference_id, created_by, notes)
    SELECT 
      NEW.company_id,
      pi.product_id,
      CASE WHEN NEW.tipo = 'importacao' THEN 'importacao' ELSE 'compra' END,
      pi.quantity - COALESCE(pi.received_quantity, 0),
      pi.unit_cost,
      NEW.id,
      NEW.purchased_by,
      'Entrada automática - ' || CASE WHEN NEW.tipo = 'importacao' THEN 'Importação' ELSE 'Compra' END || ' #' || LEFT(NEW.id::text, 8)
    FROM public.purchase_items pi
    WHERE pi.purchase_id = NEW.id
      AND pi.quantity > COALESCE(pi.received_quantity, 0);
  END IF;
  RETURN NEW;
END;
$function$;
