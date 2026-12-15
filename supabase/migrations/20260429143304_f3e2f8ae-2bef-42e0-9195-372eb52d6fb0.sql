CREATE OR REPLACE FUNCTION public.get_filtered_product_serial_counts(p_company_id uuid, p_warehouse_ids text[] DEFAULT NULL::text[])
 RETURNS TABLE(product_id uuid, available_count bigint, in_kit_count bigint)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path = 'public'
AS $function$
BEGIN
    RETURN QUERY
    WITH latest_movements AS (
        -- Encontrar o armazém atual de cada número de série pegando a movimentação mais recente
        SELECT DISTINCT ON (psn.id)
            psn.id as serial_id,
            psn.product_id,
            psn.status,
            sm.reference_id as warehouse_id
        FROM product_serial_numbers psn
        LEFT JOIN stock_movements sm ON sm.product_id = psn.product_id 
            AND sm.notes LIKE '%' || psn.serial_number || '%'
        WHERE psn.company_id = p_company_id
        ORDER BY psn.id, sm.created_at DESC
    )
    SELECT 
        lm.product_id,
        COUNT(*) FILTER (WHERE lm.status = 'disponivel') as available_count,
        COUNT(*) FILTER (WHERE lm.status = 'em_kit') as in_kit_count
    FROM latest_movements lm
    LEFT JOIN warehouses w ON lm.warehouse_id = w.id
    WHERE (
          p_warehouse_ids IS NULL 
          OR array_length(p_warehouse_ids, 1) IS NULL 
          OR lm.warehouse_id::text = ANY(p_warehouse_ids)
          OR w.nome = ANY(p_warehouse_ids)
          -- Fallback para produtos que tem warehouse_id direto no cadastro (legado/simples)
          OR EXISTS (
              SELECT 1 FROM products p 
              WHERE p.id = lm.product_id 
              AND (p.warehouse_id::text = ANY(p_warehouse_ids) OR EXISTS (SELECT 1 FROM warehouses w2 WHERE w2.id = p.warehouse_id AND w2.nome = ANY(p_warehouse_ids)))
          )
      )
    GROUP BY lm.product_id;
END;
$function$;