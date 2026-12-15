CREATE OR REPLACE FUNCTION public.get_product_serial_counts(p_company_id uuid)
RETURNS TABLE(product_id uuid, available_count bigint, in_kit_count bigint)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO 'public'
AS $$
  SELECT 
    psn.product_id,
    COUNT(*) FILTER (WHERE psn.status = 'disponivel') as available_count,
    COUNT(*) FILTER (WHERE psn.status = 'em_kit') as in_kit_count
  FROM product_serial_numbers psn
  WHERE psn.company_id = p_company_id
    AND psn.status IN ('disponivel', 'em_kit')
  GROUP BY psn.product_id;
$$;