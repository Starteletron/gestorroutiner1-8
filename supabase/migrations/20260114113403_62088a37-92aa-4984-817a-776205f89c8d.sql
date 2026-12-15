-- Drop existing policies for sales
DROP POLICY IF EXISTS "Admins can manage all sales" ON public.sales;
DROP POLICY IF EXISTS "Cliente admin can manage sales" ON public.sales;
DROP POLICY IF EXISTS "Users can view sales of their company" ON public.sales;

-- Create new policies for sales that include company_members
CREATE POLICY "Admins can manage all sales"
ON public.sales FOR ALL
USING (is_admin(auth.uid()));

CREATE POLICY "Cliente admin can manage sales"
ON public.sales FOR ALL
USING (
  (company_id IN (
    SELECT profiles.company_id FROM profiles WHERE profiles.id = auth.uid()
  ) OR company_id IN (
    SELECT company_members.company_id FROM company_members 
    WHERE company_members.user_id = auth.uid() AND company_members.status = 'ativo'
  )) 
  AND has_role(auth.uid(), 'cliente_admin'::app_role)
);

CREATE POLICY "Users can view sales of their company"
ON public.sales FOR SELECT
USING (
  company_id IN (SELECT profiles.company_id FROM profiles WHERE profiles.id = auth.uid())
  OR company_id IN (
    SELECT company_members.company_id FROM company_members 
    WHERE company_members.user_id = auth.uid() AND company_members.status = 'ativo'
  )
  OR is_internal_user(auth.uid())
  OR is_admin(auth.uid())
);

-- Drop existing policies for sale_items
DROP POLICY IF EXISTS "Admins can manage all sale items" ON public.sale_items;
DROP POLICY IF EXISTS "Cliente admin can manage sale items" ON public.sale_items;
DROP POLICY IF EXISTS "Users can view sale items of their company" ON public.sale_items;

-- Create new policies for sale_items that include company_members
CREATE POLICY "Admins can manage all sale items"
ON public.sale_items FOR ALL
USING (is_admin(auth.uid()));

CREATE POLICY "Cliente admin can manage sale items"
ON public.sale_items FOR ALL
USING (
  (sale_id IN (
    SELECT sales.id FROM sales 
    WHERE sales.company_id IN (SELECT profiles.company_id FROM profiles WHERE profiles.id = auth.uid())
    OR sales.company_id IN (
      SELECT company_members.company_id FROM company_members 
      WHERE company_members.user_id = auth.uid() AND company_members.status = 'ativo'
    )
  )) 
  AND has_role(auth.uid(), 'cliente_admin'::app_role)
);

CREATE POLICY "Users can view sale items of their company"
ON public.sale_items FOR SELECT
USING (
  sale_id IN (
    SELECT sales.id FROM sales 
    WHERE sales.company_id IN (SELECT profiles.company_id FROM profiles WHERE profiles.id = auth.uid())
    OR sales.company_id IN (
      SELECT company_members.company_id FROM company_members 
      WHERE company_members.user_id = auth.uid() AND company_members.status = 'ativo'
    )
  )
  OR is_internal_user(auth.uid())
  OR is_admin(auth.uid())
);

-- Drop existing policies for purchases
DROP POLICY IF EXISTS "Admins can manage all purchases" ON public.purchases;
DROP POLICY IF EXISTS "Cliente admin can manage purchases" ON public.purchases;
DROP POLICY IF EXISTS "Users can view purchases of their company" ON public.purchases;

-- Create new policies for purchases that include company_members
CREATE POLICY "Admins can manage all purchases"
ON public.purchases FOR ALL
USING (is_admin(auth.uid()));

CREATE POLICY "Cliente admin can manage purchases"
ON public.purchases FOR ALL
USING (
  (company_id IN (
    SELECT profiles.company_id FROM profiles WHERE profiles.id = auth.uid()
  ) OR company_id IN (
    SELECT company_members.company_id FROM company_members 
    WHERE company_members.user_id = auth.uid() AND company_members.status = 'ativo'
  )) 
  AND has_role(auth.uid(), 'cliente_admin'::app_role)
);

CREATE POLICY "Users can view purchases of their company"
ON public.purchases FOR SELECT
USING (
  company_id IN (SELECT profiles.company_id FROM profiles WHERE profiles.id = auth.uid())
  OR company_id IN (
    SELECT company_members.company_id FROM company_members 
    WHERE company_members.user_id = auth.uid() AND company_members.status = 'ativo'
  )
  OR is_internal_user(auth.uid())
  OR is_admin(auth.uid())
);

-- Drop existing policies for purchase_items
DROP POLICY IF EXISTS "Admins can manage all purchase items" ON public.purchase_items;
DROP POLICY IF EXISTS "Cliente admin can manage purchase items" ON public.purchase_items;
DROP POLICY IF EXISTS "Users can view purchase items of their company" ON public.purchase_items;

-- Create new policies for purchase_items that include company_members
CREATE POLICY "Admins can manage all purchase items"
ON public.purchase_items FOR ALL
USING (is_admin(auth.uid()));

CREATE POLICY "Cliente admin can manage purchase items"
ON public.purchase_items FOR ALL
USING (
  (purchase_id IN (
    SELECT purchases.id FROM purchases 
    WHERE purchases.company_id IN (SELECT profiles.company_id FROM profiles WHERE profiles.id = auth.uid())
    OR purchases.company_id IN (
      SELECT company_members.company_id FROM company_members 
      WHERE company_members.user_id = auth.uid() AND company_members.status = 'ativo'
    )
  )) 
  AND has_role(auth.uid(), 'cliente_admin'::app_role)
);

CREATE POLICY "Users can view purchase items of their company"
ON public.purchase_items FOR SELECT
USING (
  purchase_id IN (
    SELECT purchases.id FROM purchases 
    WHERE purchases.company_id IN (SELECT profiles.company_id FROM profiles WHERE profiles.id = auth.uid())
    OR purchases.company_id IN (
      SELECT company_members.company_id FROM company_members 
      WHERE company_members.user_id = auth.uid() AND company_members.status = 'ativo'
    )
  )
  OR is_internal_user(auth.uid())
  OR is_admin(auth.uid())
);