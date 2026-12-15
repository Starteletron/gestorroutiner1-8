-- Add matriz_id column to companies for subsidiary relationship
ALTER TABLE public.companies 
ADD COLUMN matriz_id UUID REFERENCES public.companies(id) ON DELETE SET NULL;

-- Create index for performance
CREATE INDEX idx_companies_matriz_id ON public.companies(matriz_id);

-- Move salespeople from pdv_salespeople to company level (company_salespeople)
-- Keep the existing pdv_salespeople table but rename it for company-wide use
ALTER TABLE public.pdv_salespeople RENAME TO company_salespeople;

-- Update the foreign key constraint name for clarity
-- The table now represents company-wide salespeople, not just PDV

-- Add comment for documentation
COMMENT ON COLUMN public.companies.matriz_id IS 'ID da empresa matriz. Se preenchido, esta empresa é uma filial';
COMMENT ON TABLE public.company_salespeople IS 'Vendedores vinculados à empresa, gerenciados no cadastro da empresa';