-- Fazer a subetapa "Verificar NFC-e" depender do seu próprio toggle
UPDATE public.fiscal_workflow_substages
SET requires_fiscal_step_code = 'VERIFICAR_NFCE'
WHERE codigo = 'VERIFICAR_NFCE';