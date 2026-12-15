-- Criar tabela para armazenar guias de impostos por competência
CREATE TABLE public.company_tax_documents (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  competence_id UUID NOT NULL REFERENCES public.competences(id) ON DELETE CASCADE,
  tax_id UUID NOT NULL REFERENCES public.tax_catalog(id) ON DELETE CASCADE,
  guia_url TEXT,
  guia_nome TEXT,
  valor_apurado NUMERIC(12,2),
  observacao TEXT,
  created_by UUID,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  UNIQUE(company_id, competence_id, tax_id)
);

-- Enable RLS
ALTER TABLE public.company_tax_documents ENABLE ROW LEVEL SECURITY;

-- RLS policies for internal users
CREATE POLICY "Internal users can view all tax documents"
ON public.company_tax_documents
FOR SELECT
USING (
  EXISTS (
    SELECT 1 FROM public.profiles p
    WHERE p.id = auth.uid() AND p.user_type = 'internal'
  )
);

CREATE POLICY "Internal users can insert tax documents"
ON public.company_tax_documents
FOR INSERT
WITH CHECK (
  EXISTS (
    SELECT 1 FROM public.profiles p
    WHERE p.id = auth.uid() AND p.user_type = 'internal'
  )
);

CREATE POLICY "Internal users can update tax documents"
ON public.company_tax_documents
FOR UPDATE
USING (
  EXISTS (
    SELECT 1 FROM public.profiles p
    WHERE p.id = auth.uid() AND p.user_type = 'internal'
  )
);

CREATE POLICY "Internal users can delete tax documents"
ON public.company_tax_documents
FOR DELETE
USING (
  EXISTS (
    SELECT 1 FROM public.profiles p
    WHERE p.id = auth.uid() AND p.user_type = 'internal'
  )
);

-- Clients can view their company tax documents
CREATE POLICY "Clients can view their company tax documents"
ON public.company_tax_documents
FOR SELECT
USING (
  EXISTS (
    SELECT 1 FROM public.company_members cm
    WHERE cm.company_id = company_tax_documents.company_id
    AND cm.user_id = auth.uid()
    AND cm.status = 'ativo'
  )
);

-- Create indexes for performance
CREATE INDEX idx_company_tax_documents_company_competence 
ON public.company_tax_documents(company_id, competence_id);

CREATE INDEX idx_company_tax_documents_tax 
ON public.company_tax_documents(tax_id);