-- Add DASN to tax catalog as annual declaration (no payment required)
INSERT INTO public.tax_catalog (codigo, nome, tipo, periodicidade, vencimento_padrao, descricao, ativo)
VALUES ('DASN', 'DASN-SIMEI', 'federal', 'anual', 31, 'Declaração Anual do Simples Nacional para MEI - vencimento em Maio', true)
ON CONFLICT DO NOTHING;

-- Add column to identify if it's a declaration (no payment control) vs tax
ALTER TABLE public.tax_catalog 
ADD COLUMN IF NOT EXISTS is_declaracao BOOLEAN DEFAULT false;

-- Mark DASN as declaration
UPDATE public.tax_catalog SET is_declaracao = true WHERE codigo = 'DASN';