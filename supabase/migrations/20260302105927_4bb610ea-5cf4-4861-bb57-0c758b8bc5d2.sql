
-- Table to assign pós-venda members to vendedor members
CREATE TABLE public.seller_posvenda_assignments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  posvenda_member_id UUID NOT NULL REFERENCES public.company_members(id) ON DELETE CASCADE,
  vendedor_member_id UUID NOT NULL REFERENCES public.company_members(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_by UUID REFERENCES auth.users(id),
  UNIQUE(company_id, vendedor_member_id)
);

ALTER TABLE public.seller_posvenda_assignments ENABLE ROW LEVEL SECURITY;

-- Only company members can view
CREATE POLICY "Company members can view assignments"
  ON public.seller_posvenda_assignments FOR SELECT
  TO authenticated
  USING (public.is_company_member(auth.uid(), company_id));

-- Only admin members can manage
CREATE POLICY "Admin members can insert assignments"
  ON public.seller_posvenda_assignments FOR INSERT
  TO authenticated
  WITH CHECK (
    public.is_client_admin_of_company(auth.uid(), company_id)
  );

CREATE POLICY "Admin members can update assignments"
  ON public.seller_posvenda_assignments FOR UPDATE
  TO authenticated
  USING (public.is_client_admin_of_company(auth.uid(), company_id));

CREATE POLICY "Admin members can delete assignments"
  ON public.seller_posvenda_assignments FOR DELETE
  TO authenticated
  USING (public.is_client_admin_of_company(auth.uid(), company_id));
