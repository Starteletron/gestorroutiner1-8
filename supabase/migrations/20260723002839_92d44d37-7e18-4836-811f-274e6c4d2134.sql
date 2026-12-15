CREATE OR REPLACE FUNCTION public.force_delete_product(p_product_id UUID)
RETURNS VOID AS $$
BEGIN
    -- Remove related items in all tables that reference products
    DELETE FROM public.stock_movements WHERE product_id = p_product_id;
    DELETE FROM public.sale_items WHERE product_id = p_product_id;
    DELETE FROM public.purchase_items WHERE product_id = p_product_id;
    DELETE FROM public.product_images WHERE product_id = p_product_id;
    DELETE FROM public.product_serial_numbers WHERE product_id = p_product_id;
    DELETE FROM public.warehouse_expedition_items WHERE product_id = p_product_id;
    DELETE FROM public.product_kit_items WHERE product_id = p_product_id OR kit_id = p_product_id;
    DELETE FROM public.product_damages WHERE product_id = p_product_id;
    DELETE FROM public.mercadorias_emprestadas WHERE product_id = p_product_id;
    DELETE FROM public.store_order_items WHERE product_id = p_product_id;
    
    -- Finally delete the product
    DELETE FROM public.products WHERE id = p_product_id;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

GRANT EXECUTE ON FUNCTION public.force_delete_product(uuid) TO authenticated;