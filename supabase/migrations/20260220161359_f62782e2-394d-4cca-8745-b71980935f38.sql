-- Add vendedor_id column to pdv_customers
ALTER TABLE public.pdv_customers 
ADD COLUMN vendedor_id UUID REFERENCES public.company_members(id) ON DELETE SET NULL;

-- Create index for faster lookups
CREATE INDEX idx_pdv_customers_vendedor_id ON public.pdv_customers(vendedor_id);