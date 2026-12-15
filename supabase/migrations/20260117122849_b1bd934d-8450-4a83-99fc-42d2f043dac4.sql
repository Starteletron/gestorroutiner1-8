-- Add Taxa de Alvará to tax catalog as annual municipal tax
INSERT INTO public.tax_catalog (codigo, nome, tipo, periodicidade, vencimento_padrao, descricao, ativo)
VALUES ('ALVARA', 'Taxa de Alvará', 'municipal', 'anual', 31, 'Taxa anual de funcionamento - vencimento em Janeiro', true)
ON CONFLICT DO NOTHING;