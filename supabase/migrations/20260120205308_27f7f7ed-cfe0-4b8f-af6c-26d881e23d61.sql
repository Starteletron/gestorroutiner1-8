-- Tabela para armazenar configuração de alíquotas de impostos por empresa
CREATE TABLE public.company_tax_rates (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  nome TEXT NOT NULL, -- Nome do imposto (ex: "ISS", "ICMS", "PIS", "COFINS", etc.)
  tipo TEXT NOT NULL DEFAULT 'percentual', -- 'percentual' ou 'valor_fixo'
  aliquota NUMERIC(10, 4) NOT NULL DEFAULT 0, -- Alíquota em percentual (ex: 5.00 = 5%)
  base_calculo TEXT NOT NULL DEFAULT 'faturamento', -- 'faturamento', 'lucro_bruto', 'folha'
  ativo BOOLEAN NOT NULL DEFAULT true,
  observacao TEXT,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  UNIQUE(company_id, nome)
);

-- Índice para busca rápida por empresa
CREATE INDEX idx_company_tax_rates_company_id ON public.company_tax_rates(company_id);

-- Trigger para atualizar updated_at
CREATE TRIGGER update_company_tax_rates_updated_at
  BEFORE UPDATE ON public.company_tax_rates
  FOR EACH ROW
  EXECUTE FUNCTION public.update_updated_at_column();

-- Enable RLS
ALTER TABLE public.company_tax_rates ENABLE ROW LEVEL SECURITY;

-- Políticas RLS
CREATE POLICY "Internal users can manage company tax rates"
  ON public.company_tax_rates
  FOR ALL
  USING (public.is_internal_user(auth.uid()) OR public.is_admin(auth.uid()))
  WITH CHECK (public.is_internal_user(auth.uid()) OR public.is_admin(auth.uid()));

CREATE POLICY "Company members can view their tax rates"
  ON public.company_tax_rates
  FOR SELECT
  USING (public.is_company_member(auth.uid(), company_id));

-- Comentário na tabela
COMMENT ON TABLE public.company_tax_rates IS 'Configuração de alíquotas de impostos por empresa para simulação no financeiro';