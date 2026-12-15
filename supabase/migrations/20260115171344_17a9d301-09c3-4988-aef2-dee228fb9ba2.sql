-- Adicionar nova etapa "Solicitar extrato" na rotina fiscal
INSERT INTO public.fiscal_routine_steps (codigo, nome, descricao, ordem, prazo_dias, ativo)
VALUES ('SOLICITAR_EXTRATO', 'Solicitar extrato', 'Solicitar extrato bancário ao cliente para análise financeira', 0, 5, true);

-- Atualizar a ordem das etapas existentes para que "Solicitar extrato" seja a primeira
UPDATE public.fiscal_routine_steps SET ordem = ordem + 1 WHERE codigo != 'SOLICITAR_EXTRATO';