-- Add column to link substages to required obligations from catalog
ALTER TABLE public.fiscal_workflow_substages 
ADD COLUMN requires_obligation_code TEXT;

-- Update substages that require the financial/bank statement obligation (FIN001)
UPDATE public.fiscal_workflow_substages 
SET requires_obligation_code = 'FIN001'
WHERE codigo IN (
  'COBRAR_EXTRATO',           -- Solicitar extrato bancário
  'SALVAR_EXTRATO',           -- Salvar extrato na pasta
  'CONFERIR_EXTRATO',         -- Conferir extrato
  'SALVAR_ARQUIVOS_COMPETENCIA', -- Salvar arquivos na pasta
  'INFORMAR_OBRIGATORIEDADE_NOTA' -- Informar obrigatoriedade de NF
);

-- Add index for faster lookups
CREATE INDEX idx_fiscal_substages_obligation ON public.fiscal_workflow_substages(requires_obligation_code) WHERE requires_obligation_code IS NOT NULL;