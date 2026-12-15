
CREATE OR REPLACE FUNCTION public.check_product_dependencies(p_product_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
STABLE SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  result jsonb := '{}'::jsonb;
  total int := 0;
  cnt int;
BEGIN
  SELECT COUNT(*) INTO cnt FROM stock_movements WHERE product_id = p_product_id;
  IF cnt > 0 THEN result := result || jsonb_build_object('stock_movements', cnt); total := total + cnt; END IF;

  SELECT COUNT(*) INTO cnt FROM sale_items WHERE product_id = p_product_id;
  IF cnt > 0 THEN result := result || jsonb_build_object('sale_items', cnt); total := total + cnt; END IF;

  SELECT COUNT(*) INTO cnt FROM purchase_items WHERE product_id = p_product_id;
  IF cnt > 0 THEN result := result || jsonb_build_object('purchase_items', cnt); total := total + cnt; END IF;

  SELECT COUNT(*) INTO cnt FROM store_orders WHERE product_id = p_product_id;
  IF cnt > 0 THEN result := result || jsonb_build_object('store_orders', cnt); total := total + cnt; END IF;

  SELECT COUNT(*) INTO cnt FROM product_serial_numbers WHERE product_id = p_product_id;
  IF cnt > 0 THEN result := result || jsonb_build_object('serial_numbers', cnt); total := total + cnt; END IF;

  SELECT COUNT(*) INTO cnt FROM product_damages WHERE product_id = p_product_id;
  IF cnt > 0 THEN result := result || jsonb_build_object('damages', cnt); total := total + cnt; END IF;

  SELECT COUNT(*) INTO cnt FROM product_kit_items WHERE product_id = p_product_id;
  IF cnt > 0 THEN result := result || jsonb_build_object('kit_items', cnt); total := total + cnt; END IF;

  SELECT COUNT(*) INTO cnt FROM merchandise_loan_items WHERE product_id = p_product_id;
  IF cnt > 0 THEN result := result || jsonb_build_object('loan_items', cnt); total := total + cnt; END IF;

  SELECT COUNT(*) INTO cnt FROM purchase_receiving WHERE product_id = p_product_id;
  IF cnt > 0 THEN result := result || jsonb_build_object('purchase_receiving', cnt); total := total + cnt; END IF;

  SELECT COUNT(*) INTO cnt FROM kit_instance_serials WHERE product_id = p_product_id;
  IF cnt > 0 THEN result := result || jsonb_build_object('kit_instance_serials', cnt); total := total + cnt; END IF;

  result := result || jsonb_build_object('total', total);
  RETURN result;
END;
$$;

CREATE OR REPLACE FUNCTION public.reassign_and_delete_product(
  p_product_id uuid,
  p_replacement_id uuid
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM products p1
    JOIN products p2 ON p1.company_id = p2.company_id
    WHERE p1.id = p_product_id AND p2.id = p_replacement_id
  ) THEN
    RAISE EXCEPTION 'Products not found or belong to different companies';
  END IF;

  UPDATE stock_movements SET product_id = p_replacement_id WHERE product_id = p_product_id;
  UPDATE sale_items SET product_id = p_replacement_id WHERE product_id = p_product_id;
  UPDATE purchase_items SET product_id = p_replacement_id WHERE product_id = p_product_id;
  UPDATE purchase_receiving SET product_id = p_replacement_id WHERE product_id = p_product_id;
  UPDATE store_orders SET product_id = p_replacement_id WHERE product_id = p_product_id;
  UPDATE product_damages SET product_id = p_replacement_id WHERE product_id = p_product_id;
  UPDATE product_kit_items SET product_id = p_replacement_id WHERE product_id = p_product_id;
  UPDATE product_serial_numbers SET product_id = p_replacement_id WHERE product_id = p_product_id;
  UPDATE kit_instance_serials SET product_id = p_replacement_id WHERE product_id = p_product_id;
  UPDATE merchandise_loan_items SET product_id = p_replacement_id WHERE product_id = p_product_id;
  
  DELETE FROM product_images WHERE product_id = p_product_id;
  DELETE FROM product_model_compatibility WHERE product_id = p_product_id;

  DELETE FROM products WHERE id = p_product_id;
END;
$$;
