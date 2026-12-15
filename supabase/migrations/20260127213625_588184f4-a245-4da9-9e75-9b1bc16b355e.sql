-- Remove o constraint antigo e adiciona o novo com capital_de_giro incluído
ALTER TABLE public.company_financial_goals DROP CONSTRAINT IF EXISTS valid_goal_type;

ALTER TABLE public.company_financial_goals ADD CONSTRAINT valid_goal_type 
CHECK (goal_type = ANY (ARRAY[
  'capital_de_giro'::text,
  'faturamento_diario'::text, 
  'faturamento_mensal'::text, 
  'faturamento_anual'::text, 
  'margem_bruta'::text, 
  'margem_liquida'::text, 
  'custo_aquisicao_cliente'::text, 
  'ticket_medio'::text, 
  'lifetime_value'::text, 
  'limite_despesas_fixas'::text, 
  'limite_custo_pessoal'::text
]));