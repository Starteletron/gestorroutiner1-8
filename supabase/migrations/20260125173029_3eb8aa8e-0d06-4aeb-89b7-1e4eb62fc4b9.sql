-- Allow client portal users to read tax data for companies they can access
-- (covers both company_members-based access and legacy profile.company_id access)

-- company_tax_documents
ALTER TABLE public.company_tax_documents ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Clients can view accessible company tax documents" ON public.company_tax_documents;
CREATE POLICY "Clients can view accessible company tax documents"
ON public.company_tax_documents
FOR SELECT
TO authenticated
USING (public.can_access_company(auth.uid(), company_id));

-- company_taxes
ALTER TABLE public.company_taxes ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Clients can view accessible company taxes" ON public.company_taxes;
CREATE POLICY "Clients can view accessible company taxes"
ON public.company_taxes
FOR SELECT
TO authenticated
USING (public.can_access_company(auth.uid(), company_id));
