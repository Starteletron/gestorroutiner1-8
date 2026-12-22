-- Busca inteligente de cotações: localiza cotações pelo código ou descrição dos
-- produtos vinculados aos itens (quote_items + products), além dos campos já
-- pesquisados (número da cotação, cliente, documento e vendedor).
-- SECURITY INVOKER: respeita as policies de RLS (permissão do usuário, empresa e filial).

CREATE OR REPLACE FUNCTION public.search_quote_ids(p_company_id uuid, p_term text)
RETURNS TABLE (quote_id uuid, matched_products text[])
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = public
AS $$
  WITH params AS (
    SELECT
      lower(btrim(coalesce(p_term, ''))) AS term,
      replace(replace(replace(lower(btrim(coalesce(p_term, ''))), '\', '\\'), '%', '\%'), '_', '\_') AS pattern
  ),
  base AS (
    SELECT q.id, q.created_at, q.quote_number, q.customer_name, q.customer_document, q.salesperson_name
    FROM public.quotes q
    WHERE q.company_id = p_company_id
      AND q.deleted_at IS NULL
  ),
  item_hits AS (
    SELECT
      b.id AS quote_id,
      ARRAY(
        SELECT DISTINCT COALESCE(NULLIF(btrim(qi.product_name), ''), NULLIF(btrim(p.name), ''), 'Produto')
        FROM public.quote_items qi
        LEFT JOIN public.products p ON p.id = qi.product_id
        CROSS JOIN params pr
        WHERE qi.quote_id = b.id
          AND (
            lower(coalesce(qi.product_name, '')) LIKE '%' || pr.pattern || '%' ESCAPE '\'
            OR lower(coalesce(qi.product_code, '')) LIKE '%' || pr.pattern || '%' ESCAPE '\'
            OR lower(coalesce(qi.sku, '')) LIKE '%' || pr.pattern || '%' ESCAPE '\'
            OR lower(coalesce(qi.description, '')) LIKE '%' || pr.pattern || '%' ESCAPE '\'
            OR lower(coalesce(p.name, '')) LIKE '%' || pr.pattern || '%' ESCAPE '\'
            OR lower(coalesce(p.sku, '')) LIKE '%' || pr.pattern || '%' ESCAPE '\'
            OR lower(coalesce(p.codigo_fiscal, '')) LIKE '%' || pr.pattern || '%' ESCAPE '\'
            OR lower(coalesce(p.barcode, '')) LIKE '%' || pr.pattern || '%' ESCAPE '\'
            OR lower(coalesce(p.description, '')) LIKE '%' || pr.pattern || '%' ESCAPE '\'
          )
        LIMIT 5
      ) AS matched_products
    FROM base b
    CROSS JOIN params pr
    WHERE pr.term <> ''
      AND EXISTS (
        SELECT 1
        FROM public.quote_items qi
        LEFT JOIN public.products p ON p.id = qi.product_id
        WHERE qi.quote_id = b.id
          AND (
            lower(coalesce(qi.product_name, '')) LIKE '%' || pr.pattern || '%' ESCAPE '\'
            OR lower(coalesce(qi.product_code, '')) LIKE '%' || pr.pattern || '%' ESCAPE '\'
            OR lower(coalesce(qi.sku, '')) LIKE '%' || pr.pattern || '%' ESCAPE '\'
            OR lower(coalesce(qi.description, '')) LIKE '%' || pr.pattern || '%' ESCAPE '\'
            OR lower(coalesce(p.name, '')) LIKE '%' || pr.pattern || '%' ESCAPE '\'
            OR lower(coalesce(p.sku, '')) LIKE '%' || pr.pattern || '%' ESCAPE '\'
            OR lower(coalesce(p.codigo_fiscal, '')) LIKE '%' || pr.pattern || '%' ESCAPE '\'
            OR lower(coalesce(p.barcode, '')) LIKE '%' || pr.pattern || '%' ESCAPE '\'
            OR lower(coalesce(p.description, '')) LIKE '%' || pr.pattern || '%' ESCAPE '\'
          )
      )
  )
  SELECT
    b.id AS quote_id,
    COALESCE(h.matched_products, ARRAY[]::text[]) AS matched_products
  FROM base b
  CROSS JOIN params pr
  LEFT JOIN item_hits h ON h.quote_id = b.id
  WHERE pr.term <> ''
    AND (
      h.quote_id IS NOT NULL
      OR lower(coalesce(b.quote_number, '')) LIKE '%' || pr.pattern || '%' ESCAPE '\'
      OR lower(coalesce(b.customer_name, '')) LIKE '%' || pr.pattern || '%' ESCAPE '\'
      OR lower(coalesce(b.customer_document, '')) LIKE '%' || pr.pattern || '%' ESCAPE '\'
      OR lower(coalesce(b.salesperson_name, '')) LIKE '%' || pr.pattern || '%' ESCAPE '\'
    )
  ORDER BY b.created_at DESC
  LIMIT 500;
$$;

GRANT EXECUTE ON FUNCTION public.search_quote_ids(uuid, text) TO authenticated;

CREATE INDEX IF NOT EXISTS idx_quote_items_product ON public.quote_items (product_id);
