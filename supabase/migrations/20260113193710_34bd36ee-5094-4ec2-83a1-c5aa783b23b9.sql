-- Tabela para regras de categorização automática por empresa
CREATE TABLE public.company_categorization_rules (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  termo_busca TEXT NOT NULL,
  categoria_id UUID REFERENCES public.financial_categories(id) ON DELETE SET NULL,
  tipo TEXT NOT NULL CHECK (tipo IN ('receita', 'despesa')),
  prioridade INTEGER NOT NULL DEFAULT 0,
  ativo BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Enable RLS
ALTER TABLE public.company_categorization_rules ENABLE ROW LEVEL SECURITY;

-- RLS Policies
CREATE POLICY "Authenticated users can view categorization rules"
  ON public.company_categorization_rules FOR SELECT
  TO authenticated
  USING (true);

CREATE POLICY "Authenticated users can create categorization rules"
  ON public.company_categorization_rules FOR INSERT
  TO authenticated
  WITH CHECK (true);

CREATE POLICY "Authenticated users can update categorization rules"
  ON public.company_categorization_rules FOR UPDATE
  TO authenticated
  USING (true);

CREATE POLICY "Authenticated users can delete categorization rules"
  ON public.company_categorization_rules FOR DELETE
  TO authenticated
  USING (true);

-- Trigger for updated_at
CREATE TRIGGER update_company_categorization_rules_updated_at
  BEFORE UPDATE ON public.company_categorization_rules
  FOR EACH ROW
  EXECUTE FUNCTION public.update_updated_at_column();

-- Index para busca eficiente
CREATE INDEX idx_categorization_rules_company ON public.company_categorization_rules(company_id);
CREATE INDEX idx_categorization_rules_termo ON public.company_categorization_rules(termo_busca);