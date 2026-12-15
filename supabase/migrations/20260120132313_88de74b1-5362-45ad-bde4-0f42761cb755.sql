-- Fazer a subetapa "Verificar NF-e emitida" depender do seu próprio toggle
UPDATE public.fiscal_workflow_substages
SET requires_fiscal_step_code = 'VERIFICAR_NFE'
WHERE codigo = 'VERIFICAR_NFE';