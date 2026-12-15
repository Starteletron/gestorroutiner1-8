
CREATE TABLE public.branch_modules (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  branch_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  module_key TEXT NOT NULL,
  enabled BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  UNIQUE(branch_id, module_key)
);

ALTER TABLE public.branch_modules ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view branch modules"
ON public.branch_modules FOR SELECT TO authenticated
USING (public.can_access_company(auth.uid(), company_id));

CREATE POLICY "Users can insert branch modules"
ON public.branch_modules FOR INSERT TO authenticated
WITH CHECK (public.can_access_company(auth.uid(), company_id));

CREATE POLICY "Users can update branch modules"
ON public.branch_modules FOR UPDATE TO authenticated
USING (public.can_access_company(auth.uid(), company_id));

CREATE POLICY "Users can delete branch modules"
ON public.branch_modules FOR DELETE TO authenticated
USING (public.can_access_company(auth.uid(), company_id));
