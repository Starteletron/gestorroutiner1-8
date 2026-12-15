-- 1. Ampliar visibilidade pública das categorias (incluindo filiais)
DROP POLICY IF EXISTS "Allow public read-only access to categories with active store" ON public.product_categories;
CREATE POLICY "Allow public read-only access to categories with active store" ON public.product_categories
FOR SELECT USING (
  EXISTS (
    SELECT 1 FROM public.company_store_config csc
    WHERE csc.ativo = true AND (
      csc.company_id = product_categories.company_id OR
      EXISTS (
        SELECT 1 FROM public.companies comp 
        WHERE comp.id = product_categories.company_id 
        AND comp.matriz_id = csc.company_id
      )
    )
  )
);

-- 2. Ampliar visibilidade pública dos produtos (incluindo filiais)
DROP POLICY IF EXISTS "Allow public read-only access to products with active store" ON public.products;
CREATE POLICY "Allow public read-only access to products with active store" ON public.products
FOR SELECT USING (
  EXISTS (
    SELECT 1 FROM public.company_store_config csc
    WHERE csc.ativo = true AND (
      csc.company_id = products.company_id OR
      EXISTS (
        SELECT 1 FROM public.companies comp 
        WHERE comp.id = products.company_id 
        AND comp.matriz_id = csc.company_id
      )
    )
  )
);

-- 3. Ampliar visibilidade pública dos kits (incluindo filiais)
DROP POLICY IF EXISTS "Allow public read-only access to kits with active store" ON public.product_kits;
CREATE POLICY "Allow public read-only access to kits with active store" ON public.product_kits
FOR SELECT USING (
  EXISTS (
    SELECT 1 FROM public.company_store_config csc
    WHERE csc.ativo = true AND (
      csc.company_id = product_kits.company_id OR
      EXISTS (
        SELECT 1 FROM public.companies comp 
        WHERE comp.id = product_kits.company_id 
        AND comp.matriz_id = csc.company_id
      )
    )
  )
);

-- 4. Ampliar visibilidade pública dos números de série (incluindo filiais)
DROP POLICY IF EXISTS "Allow public read-only access to serials with active store" ON public.product_serial_numbers;
CREATE POLICY "Allow public read-only access to serials with active store" ON public.product_serial_numbers
FOR SELECT USING (
  EXISTS (
    SELECT 1 FROM public.company_store_config csc
    WHERE csc.ativo = true AND (
      csc.company_id = product_serial_numbers.company_id OR
      EXISTS (
        SELECT 1 FROM public.companies comp 
        WHERE comp.id = product_serial_numbers.company_id 
        AND comp.matriz_id = csc.company_id
      )
    )
  )
);

-- 5. Função RPC para estoque em múltiplas empresas (agora por company_ids)
CREATE OR REPLACE FUNCTION public.get_filtered_product_serial_counts_multi(p_company_ids uuid[])
 RETURNS TABLE(product_id uuid, available_count bigint, in_kit_count bigint)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  SELECT 
    psn.product_id,
    COUNT(*) FILTER (WHERE psn.status = 'disponivel') as available_count,
    COUNT(*) FILTER (WHERE psn.status = 'em_kit') as in_kit_count
  FROM product_serial_numbers psn
  WHERE psn.company_id = ANY(p_company_ids)
    AND psn.status IN ('disponivel', 'em_kit')
  GROUP BY psn.product_id;
$function$;