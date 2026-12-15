CREATE OR REPLACE FUNCTION public.force_delete_product(p_product_id uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
BEGIN
    -- Remove related items in all tables that reference products
    DELETE FROM public.stock_movements WHERE product_id = p_product_id;
    DELETE FROM public.sale_items WHERE product_id = p_product_id;
    DELETE FROM public.purchase_items WHERE product_id = p_product_id;
    DELETE FROM public.purchase_receiving WHERE product_id = p_product_id;
    DELETE FROM public.product_images WHERE product_id = p_product_id;
    DELETE FROM public.product_serial_numbers WHERE product_id = p_product_id;
    DELETE FROM public.kit_instance_serials WHERE product_id = p_product_id;
    DELETE FROM public.warehouse_expedition_items WHERE product_id = p_product_id;
    DELETE FROM public.warehouse_expedition_unlinked_items WHERE product_id = p_product_id;
    DELETE FROM public.warehouse_separation_items WHERE product_id = p_product_id;
    DELETE FROM public.product_kit_items WHERE product_id = p_product_id OR kit_id = p_product_id;
    DELETE FROM public.product_damages WHERE product_id = p_product_id;
    DELETE FROM public.mercadorias_emprestadas WHERE product_id = p_product_id;
    DELETE FROM public.merchandise_loan_items WHERE product_id = p_product_id;
    DELETE FROM public.store_order_items WHERE product_id = p_product_id;
    
    -- Check for column product_id in store_orders before deleting
    IF EXISTS (
        SELECT 1 
        FROM information_schema.columns 
        WHERE table_schema = 'public' 
        AND table_name = 'store_orders' 
        AND column_name = 'product_id'
    ) THEN
        DELETE FROM public.store_orders WHERE product_id = p_product_id;
    END IF;

    DELETE FROM public.internal_uses WHERE product_id = p_product_id;
    DELETE FROM public.food_product_addons WHERE product_id = p_product_id;
    DELETE FROM public.food_order_items WHERE product_id = p_product_id;
    
    IF EXISTS (SELECT FROM information_schema.tables WHERE table_name = 'product_model_compatibility' AND table_schema = 'public') THEN
        EXECUTE 'DELETE FROM public.product_model_compatibility WHERE product_id = $1' USING p_product_id;
    END IF;

    -- Finally delete the product
    DELETE FROM public.products WHERE id = p_product_id;
END;
$function$;

CREATE OR REPLACE FUNCTION public.reassign_and_delete_product(p_product_id uuid, p_replacement_id uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
BEGIN
    -- Update references in all tables that should preserve history/links
    UPDATE public.stock_movements SET product_id = p_replacement_id WHERE product_id = p_product_id;
    UPDATE public.sale_items SET product_id = p_replacement_id WHERE product_id = p_product_id;
    UPDATE public.purchase_items SET product_id = p_replacement_id WHERE product_id = p_product_id;
    UPDATE public.purchase_receiving SET product_id = p_replacement_id WHERE product_id = p_product_id;
    UPDATE public.warehouse_expedition_items SET product_id = p_replacement_id WHERE product_id = p_product_id;
    UPDATE public.warehouse_expedition_unlinked_items SET product_id = p_replacement_id WHERE product_id = p_product_id;
    UPDATE public.warehouse_separation_items SET product_id = p_replacement_id WHERE product_id = p_product_id;
    UPDATE public.product_serial_numbers SET product_id = p_replacement_id WHERE product_id = p_product_id;
    UPDATE public.kit_instance_serials SET product_id = p_replacement_id WHERE product_id = p_product_id;
    UPDATE public.store_order_items SET product_id = p_replacement_id WHERE product_id = p_product_id;
    
    -- Check for column product_id in store_orders before updating
    IF EXISTS (
        SELECT 1 
        FROM information_schema.columns 
        WHERE table_schema = 'public' 
        AND table_name = 'store_orders' 
        AND column_name = 'product_id'
    ) THEN
        UPDATE public.store_orders SET product_id = p_replacement_id WHERE product_id = p_product_id;
    END IF;

    UPDATE public.internal_uses SET product_id = p_replacement_id WHERE product_id = p_product_id;
    UPDATE public.food_order_items SET product_id = p_replacement_id WHERE product_id = p_product_id;
    
    -- Delete references that cannot be reassigned easily
    DELETE FROM public.product_images WHERE product_id = p_product_id;
    DELETE FROM public.product_damages WHERE product_id = p_product_id;
    DELETE FROM public.mercadorias_emprestadas WHERE product_id = p_product_id;
    DELETE FROM public.merchandise_loan_items WHERE product_id = p_product_id;
    DELETE FROM public.product_kit_items WHERE product_id = p_product_id OR kit_id = p_product_id;
    DELETE FROM public.food_product_addons WHERE product_id = p_product_id;

    IF EXISTS (SELECT FROM information_schema.tables WHERE table_name = 'product_model_compatibility' AND table_schema = 'public') THEN
        EXECUTE 'DELETE FROM public.product_model_compatibility WHERE product_id = $1' USING p_product_id;
    END IF;

    -- Finally delete the original product
    DELETE FROM public.products WHERE id = p_product_id;
END;
$function$;