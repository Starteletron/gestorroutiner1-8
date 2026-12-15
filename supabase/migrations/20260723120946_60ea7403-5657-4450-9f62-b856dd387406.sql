
CREATE OR REPLACE FUNCTION public.force_delete_product(p_product_id uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
    v_table record;
BEGIN
    -- Tabelas que SABEMOS que existem e têm product_id
    DELETE FROM public.stock_movements WHERE product_id = p_product_id;
    DELETE FROM public.sale_items WHERE product_id = p_product_id;
    DELETE FROM public.purchase_items WHERE product_id = p_product_id;
    DELETE FROM public.purchase_receiving WHERE product_id = p_product_id;
    DELETE FROM public.product_images WHERE product_id = p_product_id;
    DELETE FROM public.product_serial_numbers WHERE product_id = p_product_id;
    DELETE FROM public.kit_instance_serials WHERE product_id = p_product_id;
    DELETE FROM public.warehouse_expedition_items WHERE product_id = p_product_id;
    DELETE FROM public.warehouse_separation_items WHERE product_id = p_product_id;
    DELETE FROM public.product_kit_items WHERE product_id = p_product_id OR kit_id = p_product_id;
    DELETE FROM public.product_damages WHERE product_id = p_product_id;
    DELETE FROM public.merchandise_loan_items WHERE product_id = p_product_id;
    DELETE FROM public.food_product_addons WHERE product_id = p_product_id;
    DELETE FROM public.food_order_items WHERE product_id = p_product_id;

    -- Verificações dinâmicas para tabelas que podem não existir ou não ter a coluna
    FOR v_table IN 
        SELECT table_name 
        FROM information_schema.columns 
        WHERE table_schema = 'public' 
        AND column_name = 'product_id'
        AND table_name IN ('store_orders', 'store_order_items', 'internal_uses', 'mercadorias_emprestadas', 'warehouse_expedition_unlinked_items')
    LOOP
        EXECUTE format('DELETE FROM public.%I WHERE product_id = $1', v_table.table_name) USING p_product_id;
    END LOOP;

    IF EXISTS (SELECT FROM information_schema.tables WHERE table_name = 'product_model_compatibility' AND table_schema = 'public') THEN
        EXECUTE 'DELETE FROM public.product_model_compatibility WHERE product_id = $1' USING p_product_id;
    END IF;

    -- Finalmente delete o produto
    DELETE FROM public.products WHERE id = p_product_id;
END;
$function$;

CREATE OR REPLACE FUNCTION public.reassign_and_delete_product(p_product_id uuid, p_replacement_id uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
    v_table record;
BEGIN
    -- Atualizações seguras
    UPDATE public.stock_movements SET product_id = p_replacement_id WHERE product_id = p_product_id;
    UPDATE public.sale_items SET product_id = p_replacement_id WHERE product_id = p_product_id;
    UPDATE public.purchase_items SET product_id = p_replacement_id WHERE product_id = p_product_id;
    UPDATE public.purchase_receiving SET product_id = p_replacement_id WHERE product_id = p_product_id;
    UPDATE public.warehouse_expedition_items SET product_id = p_replacement_id WHERE product_id = p_product_id;
    UPDATE public.warehouse_separation_items SET product_id = p_replacement_id WHERE product_id = p_product_id;
    UPDATE public.product_serial_numbers SET product_id = p_replacement_id WHERE product_id = p_product_id;
    UPDATE public.kit_instance_serials SET product_id = p_replacement_id WHERE product_id = p_product_id;
    UPDATE public.food_order_items SET product_id = p_replacement_id WHERE product_id = p_product_id;

    -- Verificações dinâmicas para UPDATEs
    FOR v_table IN 
        SELECT table_name 
        FROM information_schema.columns 
        WHERE table_schema = 'public' 
        AND column_name = 'product_id'
        AND table_name IN ('store_orders', 'store_order_items', 'internal_uses')
    LOOP
        EXECUTE format('UPDATE public.%I SET product_id = $1 WHERE product_id = $2', v_table.table_name) USING p_replacement_id, p_product_id;
    END LOOP;
    
    -- Deleções seguras
    DELETE FROM public.product_images WHERE product_id = p_product_id;
    DELETE FROM public.product_damages WHERE product_id = p_product_id;
    DELETE FROM public.merchandise_loan_items WHERE product_id = p_product_id;
    DELETE FROM public.product_kit_items WHERE product_id = p_product_id OR kit_id = p_product_id;
    DELETE FROM public.food_product_addons WHERE product_id = p_product_id;

    -- Verificações dinâmicas para DELETEs
    FOR v_table IN 
        SELECT table_name 
        FROM information_schema.columns 
        WHERE table_schema = 'public' 
        AND column_name = 'product_id'
        AND table_name IN ('mercadorias_emprestadas', 'warehouse_expedition_unlinked_items')
    LOOP
        EXECUTE format('DELETE FROM public.%I WHERE product_id = $1', v_table.table_name) USING p_product_id;
    END LOOP;

    IF EXISTS (SELECT FROM information_schema.tables WHERE table_name = 'product_model_compatibility' AND table_schema = 'public') THEN
        EXECUTE 'DELETE FROM public.product_model_compatibility WHERE product_id = $1' USING p_product_id;
    END IF;

    -- Finalmente delete o produto original
    DELETE FROM public.products WHERE id = p_product_id;
END;
$function$;
