-- Remove as configurações das empresas que tinham essa etapa habilitada
DELETE FROM public.company_fiscal_config WHERE step_id IN (
  SELECT id FROM public.fiscal_routine_steps WHERE codigo = 'FISC002'
);

-- Remove "Conferência de XMLs" do catálogo de rotinas fiscais
DELETE FROM public.fiscal_routine_steps WHERE codigo = 'FISC002';