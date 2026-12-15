-- Remover o constraint antigo e adicionar um novo que inclui faturamento_diario
ALTER TABLE public.company_financial_goals DROP CONSTRAINT IF EXISTS valid_goal_type;

ALTER TABLE public.company_financial_goals ADD CONSTRAINT valid_goal_type CHECK (
  goal_type IN (
    'faturamento_diario',
    'faturamento_mensal', 
    'faturamento_anual', 
    'margem_bruta', 
    'margem_liquida', 
    'custo_aquisicao_cliente', 
    'ticket_medio', 
    'lifetime_value', 
    'limite_despesas_fixas', 
    'limite_custo_pessoal'
  )
);