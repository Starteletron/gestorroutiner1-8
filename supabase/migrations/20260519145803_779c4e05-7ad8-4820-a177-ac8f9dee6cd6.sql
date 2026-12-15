CREATE OR REPLACE FUNCTION public.get_public_kit_data(p_company_id uuid)
 RETURNS TABLE(id uuid, name text, description text, price numeric, sku text, mounted_count bigint, image_url text, price_bronze numeric, price_prata numeric, price_ouro numeric, fixed_discount_percentage numeric)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
BEGIN
  RETURN QUERY
  SELECT
    pk.id,
    pk.name,
    pk.description,
    pk.price,
    pk.sku,
    COALESCE(cnt.mounted, 0)::bigint AS mounted_count,
    pk.image_url,
    pk.price_bronze,
    pk.price_prata,
    pk.price_ouro,
    pk.fixed_discount_percentage
  FROM product_kits pk
  LEFT JOIN (
    SELECT kit_id, COUNT(*) AS mounted
    FROM kit_instances
    WHERE company_id = p_company_id AND status = 'montado'
    GROUP BY kit_id
  ) cnt ON cnt.kit_id = pk.id
  WHERE pk.company_id = p_company_id AND pk.active = true;
END;
$function$;