-- Garante permissões de acesso (GRANT) para a tabela de pagamentos semanais do RH
-- e para as tabelas consultadas pelo painel lateral do funcionário.
-- Sem GRANT, o PostgREST devolve "permission denied" mesmo com RLS configurada.

GRANT SELECT, INSERT, UPDATE, DELETE ON public.rh_weekly_payments TO authenticated;
GRANT ALL ON public.rh_weekly_payments TO service_role;

GRANT SELECT ON public.employee_bonuses TO authenticated;
GRANT SELECT ON public.payroll_entries TO authenticated;
GRANT SELECT ON public.company_bank_accounts TO authenticated;
GRANT SELECT ON public.company_financial_transactions TO authenticated;
GRANT SELECT ON public.profiles TO authenticated;

-- Recarrega o cache de schema do PostgREST para reconhecer a tabela imediatamente.
NOTIFY pgrst, 'reload schema';
