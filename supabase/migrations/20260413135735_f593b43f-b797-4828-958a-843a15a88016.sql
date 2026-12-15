
CREATE OR REPLACE FUNCTION public.force_delete_product(p_product_id uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $$
DECLARE
  v_company_id uuid;
BEGIN
  -- Get the product's company
  SELECT company_id INTO v_company_id FROM products WHERE id = p_product_id;
  
  IF v_company_id IS NULL THEN
    RAISE EXCEPTION 'Product not found';
  END IF;

  -- Check authorization
  IF NOT (
    public.is_admin(auth.uid())
    OR public.is_internal_user(auth.uid())
    OR public.is_member_of_company_or_parent(auth.uid(), v_company_id)
  ) THEN
    RAISE EXCEPTION 'Access denied';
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
