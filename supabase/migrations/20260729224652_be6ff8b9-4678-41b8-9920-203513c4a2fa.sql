UPDATE public.quote_items qi
SET source_company_id = p.company_id,
    source_company_name = COALESCE(c.nome_fantasia, c.razao_social),
    source_branch_name = CASE WHEN c.matriz_id IS NOT NULL THEN COALESCE(c.nome_fantasia, c.razao_social) ELSE NULL END,
    source_warehouse_id = COALESCE(qi.source_warehouse_id, p.warehouse_id)
FROM public.products p
JOIN public.companies c ON c.id = p.company_id
WHERE qi.product_id = p.id AND qi.source_company_name IS NULL;