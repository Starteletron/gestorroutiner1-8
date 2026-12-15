CREATE OR REPLACE FUNCTION public.check_product_dependencies(p_product_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  result jsonb := '{}'::jsonb;
  total int := 0;
  cnt int;
BEGIN
  SELECT COUNT(*) INTO cnt FROM public.stock_movements WHERE product_id = p_product_id;
  IF cnt > 0 THEN result := result || jsonb_build_object('stock_movements', cnt); total := total + cnt; END IF;

  SELECT COUNT(*) INTO cnt FROM public.sale_items WHERE product_id = p_product_id;
  IF cnt > 0 THEN result := result || jsonb_build_object('sale_items', cnt); total := total + cnt; END IF;

  SELECT COUNT(*) INTO cnt FROM public.purchase_items WHERE product_id = p_product_id;
  IF cnt > 0 THEN result := result || jsonb_build_object('purchase_items', cnt); total := total + cnt; END IF;

  SELECT COUNT(*) INTO cnt FROM public.store_orders WHERE product_id = p_product_id;
  IF cnt > 0 THEN result := result || jsonb_build_object('store_orders', cnt); total := total + cnt; END IF;

  SELECT COUNT(*) INTO cnt FROM public.product_serial_numbers WHERE product_id = p_product_id;
  IF cnt > 0 THEN result := result || jsonb_build_object('serial_numbers', cnt); total := total + cnt; END IF;

  SELECT COUNT(*) INTO cnt FROM public.product_damages WHERE product_id = p_product_id;
  IF cnt > 0 THEN result := result || jsonb_build_object('damages', cnt); total := total + cnt; END IF;

  SELECT COUNT(*) INTO cnt FROM public.product_kit_items WHERE product_id = p_product_id;
  IF cnt > 0 THEN result := result || jsonb_build_object('kit_items', cnt); total := total + cnt; END IF;

  SELECT COUNT(*) INTO cnt FROM public.merchandise_loan_items WHERE product_id = p_product_id;
  IF cnt > 0 THEN result := result || jsonb_build_object('loan_items', cnt); total := total + cnt; END IF;

  SELECT COUNT(*) INTO cnt FROM public.purchase_receiving WHERE product_id = p_product_id;
  IF cnt > 0 THEN result := result || jsonb_build_object('purchase_receiving', cnt); total := total + cnt; END IF;

  SELECT COUNT(*) INTO cnt FROM public.kit_instance_serials WHERE product_id = p_product_id;
  IF cnt > 0 THEN result := result || jsonb_build_object('kit_instance_serials', cnt); total := total + cnt; END IF;

  SELECT COUNT(*) INTO cnt FROM public.warehouse_separation_items WHERE product_id = p_product_id;
  IF cnt > 0 THEN result := result || jsonb_build_object('separation_items', cnt); total := total + cnt; END IF;

  SELECT COUNT(*) INTO cnt FROM public.food_order_items WHERE product_id = p_product_id;
  IF cnt > 0 THEN result := result || jsonb_build_object('food_order_items', cnt); total := total + cnt; END IF;

  result := result || jsonb_build_object('total', total);
  RETURN result;
END;
$function$;