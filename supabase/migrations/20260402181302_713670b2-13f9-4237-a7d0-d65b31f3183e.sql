
-- Helper function: check if user is member of the parent company of a given company
CREATE OR REPLACE FUNCTION public.is_member_of_company_or_parent(_user_id uuid, _company_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE SECURITY DEFINER
SET search_path TO 'public'
AS $$
  SELECT EXISTS (
    -- Direct member of the company
    SELECT 1 FROM public.company_members
    WHERE user_id = _user_id AND company_id = _company_id AND status = 'ativo'
  ) OR EXISTS (
    -- Member of the parent (matriz) company
    SELECT 1 FROM public.companies c
    JOIN public.company_members cm ON cm.company_id = c.matriz_id AND cm.user_id = _user_id AND cm.status = 'ativo'
    WHERE c.id = _company_id AND c.matriz_id IS NOT NULL
  ) OR EXISTS (
    -- Profile company_id matches
    SELECT 1 FROM public.profiles p WHERE p.id = _user_id AND p.company_id = _company_id
  )
$$;

-- Update products SELECT policy to include branch access via parent membership
DROP POLICY IF EXISTS "Users can view products of their company" ON public.products;
CREATE POLICY "Users can view products of their company"
ON public.products FOR SELECT
USING (
  is_internal_user(auth.uid())
  OR is_admin(auth.uid())
  OR public.is_member_of_company_or_parent(auth.uid(), company_id)
);

-- Update products ALL policy for company members to include branch access
DROP POLICY IF EXISTS "Company members can manage products" ON public.products;
CREATE POLICY "Company members can manage products"
ON public.products FOR ALL
USING (
  public.is_member_of_company_or_parent(auth.uid(), company_id)
)
WITH CHECK (
  public.is_member_of_company_or_parent(auth.uid(), company_id)
);

-- Update stock_movements policies
DROP POLICY IF EXISTS "Members can view stock movements" ON public.stock_movements;
CREATE POLICY "Members can view stock movements"
ON public.stock_movements FOR SELECT
USING (
  is_internal_user(auth.uid())
  OR is_admin(auth.uid())
  OR public.is_member_of_company_or_parent(auth.uid(), company_id)
);

DROP POLICY IF EXISTS "Members can insert stock movements" ON public.stock_movements;
CREATE POLICY "Members can insert stock movements"
ON public.stock_movements FOR INSERT
WITH CHECK (
  is_internal_user(auth.uid())
  OR is_admin(auth.uid())
  OR public.is_member_of_company_or_parent(auth.uid(), company_id)
);

-- Update product_serial_numbers policies
DROP POLICY IF EXISTS "Company members can view serial numbers" ON public.product_serial_numbers;
CREATE POLICY "Company members can view serial numbers"
ON public.product_serial_numbers FOR SELECT
USING (
  is_internal_user(auth.uid())
  OR is_admin(auth.uid())
  OR public.is_member_of_company_or_parent(auth.uid(), company_id)
);

DROP POLICY IF EXISTS "Company members can manage serial numbers" ON public.product_serial_numbers;
CREATE POLICY "Company members can manage serial numbers"
ON public.product_serial_numbers FOR ALL
USING (
  is_internal_user(auth.uid())
  OR is_admin(auth.uid())
  OR public.is_member_of_company_or_parent(auth.uid(), company_id)
)
WITH CHECK (
  is_internal_user(auth.uid())
  OR is_admin(auth.uid())
  OR public.is_member_of_company_or_parent(auth.uid(), company_id)
);

-- Update product_categories policies
DROP POLICY IF EXISTS "Company members can view categories" ON public.product_categories;
CREATE POLICY "Company members can view categories"
ON public.product_categories FOR SELECT
USING (
  is_internal_user(auth.uid())
  OR is_admin(auth.uid())
  OR public.is_member_of_company_or_parent(auth.uid(), company_id)
);

DROP POLICY IF EXISTS "Company members can manage categories" ON public.product_categories;
CREATE POLICY "Company members can manage categories"
ON public.product_categories FOR ALL
USING (
  is_internal_user(auth.uid())
  OR is_admin(auth.uid())
  OR public.is_member_of_company_or_parent(auth.uid(), company_id)
)
WITH CHECK (
  is_internal_user(auth.uid())
  OR is_admin(auth.uid())
  OR public.is_member_of_company_or_parent(auth.uid(), company_id)
);
