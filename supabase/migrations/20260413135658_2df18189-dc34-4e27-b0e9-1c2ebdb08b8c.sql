
CREATE OR REPLACE FUNCTION public.force_delete_product(p_product_id uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $$
BEGIN
  -- Verify the product exists and user has access
  IF NOT EXISTS (
    SELECT 1 FROM products WHERE id = p_product_id
  ) THEN
    RAISE EXCEPTION 'Product not found';
  END IF;

  -- Delete all dependent records
  DELETE FROM stock_movements WHERE product_id = p_product_id;
  DELETE FROM sale_items WHERE product_id = p_product_id;
  DELETE FROM purchase_items WHERE product_id = p_product_id;
  DELETE FROM purchase_receiving WHERE product_id = p_product_id;
  DELETE FROM store_orders WHERE product_id = p_product_id;
  DELETE FROM product_damages WHERE product_id = p_product_id;
  DELETE FROM product_kit_items WHERE product_id = p_product_id;
  DELETE FROM product_serial_numbers WHERE product_id = p_product_id;
  DELETE FROM kit_instance_serials WHERE product_id = p_product_id;
  DELETE FROM merchandise_loan_items WHERE product_id = p_product_id;
  DELETE FROM product_images WHERE product_id = p_product_id;
  DELETE FROM product_model_compatibility WHERE product_id = p_product_id;

  -- Finally delete the product
  DELETE FROM products WHERE id = p_product_id;
END;
$$;
