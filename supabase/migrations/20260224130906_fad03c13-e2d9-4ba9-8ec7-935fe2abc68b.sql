
-- Table for merchandise loans
CREATE TABLE public.merchandise_loans (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  company_id UUID NOT NULL REFERENCES public.companies(id),
  sale_id UUID REFERENCES public.sales(id),
  customer_name TEXT,
  customer_document TEXT,
  notes TEXT,
  status TEXT NOT NULL DEFAULT 'emprestado', -- emprestado, devolvido
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  returned_at TIMESTAMPTZ,
  returned_by UUID,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Loan items (individual products loaned)
CREATE TABLE public.merchandise_loan_items (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  loan_id UUID NOT NULL REFERENCES public.merchandise_loans(id) ON DELETE CASCADE,
  product_id UUID NOT NULL REFERENCES public.products(id),
  serial_number_id UUID REFERENCES public.product_serial_numbers(id),
  quantity INTEGER NOT NULL DEFAULT 1,
  returned_quantity INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Enable RLS
ALTER TABLE public.merchandise_loans ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.merchandise_loan_items ENABLE ROW LEVEL SECURITY;

-- Policies for merchandise_loans
CREATE POLICY "Users can view loans of their companies" ON public.merchandise_loans
  FOR SELECT USING (public.can_access_company(auth.uid(), company_id));

CREATE POLICY "Users can insert loans" ON public.merchandise_loans
  FOR INSERT WITH CHECK (public.can_access_company(auth.uid(), company_id));

CREATE POLICY "Users can update loans" ON public.merchandise_loans
  FOR UPDATE USING (public.can_access_company(auth.uid(), company_id));

CREATE POLICY "Users can delete loans" ON public.merchandise_loans
  FOR DELETE USING (public.can_access_company(auth.uid(), company_id));

-- Policies for merchandise_loan_items
CREATE POLICY "Users can view loan items" ON public.merchandise_loan_items
  FOR SELECT USING (EXISTS (
    SELECT 1 FROM public.merchandise_loans ml 
    WHERE ml.id = loan_id AND public.can_access_company(auth.uid(), ml.company_id)
  ));

CREATE POLICY "Users can insert loan items" ON public.merchandise_loan_items
  FOR INSERT WITH CHECK (EXISTS (
    SELECT 1 FROM public.merchandise_loans ml 
    WHERE ml.id = loan_id AND public.can_access_company(auth.uid(), ml.company_id)
  ));

CREATE POLICY "Users can update loan items" ON public.merchandise_loan_items
  FOR UPDATE USING (EXISTS (
    SELECT 1 FROM public.merchandise_loans ml 
    WHERE ml.id = loan_id AND public.can_access_company(auth.uid(), ml.company_id)
  ));

CREATE POLICY "Users can delete loan items" ON public.merchandise_loan_items
  FOR DELETE USING (EXISTS (
    SELECT 1 FROM public.merchandise_loans ml 
    WHERE ml.id = loan_id AND public.can_access_company(auth.uid(), ml.company_id)
  ));

-- Trigger for updated_at
CREATE TRIGGER update_merchandise_loans_updated_at
  BEFORE UPDATE ON public.merchandise_loans
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
