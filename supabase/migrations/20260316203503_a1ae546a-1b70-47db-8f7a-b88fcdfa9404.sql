-- Remove the overly permissive anon SELECT policy that lets anyone read ALL orders
DROP POLICY IF EXISTS "Anon can select recent orders" ON public.store_orders;

-- Create a secure function for store customers to fetch their own orders
CREATE OR REPLACE FUNCTION public.get_store_customer_orders(p_company_id uuid, p_customer_id uuid)
RETURNS SETOF public.store_orders
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = 'public'
AS $$
  SELECT * FROM public.store_orders
  WHERE company_id = p_company_id
    AND customer_id = p_customer_id
  ORDER BY created_at DESC;
$$;