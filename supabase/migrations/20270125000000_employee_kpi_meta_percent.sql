-- Meta de KPI (%) cadastrada por colaborador, usada automaticamente na folha mensal.
-- Benefícios (transport_allowance / food_allowance) e salário_base já existem em employees.
ALTER TABLE public.employees
  ADD COLUMN IF NOT EXISTS kpi_meta_percent numeric NOT NULL DEFAULT 0;

COMMENT ON COLUMN public.employees.kpi_meta_percent IS
  'Meta de KPI (%) do colaborador. Preenche automaticamente o campo kpi_porcentagem_alvo da folha mensal. 0 = sem meta.';

-- Limpa a meta fixa de 30% que era gravada pelo antigo botão "Fórmulas" em lançamentos
-- sem KPI alcançado/valor (não altera nenhum valor monetário da folha).
UPDATE public.payroll_entries
   SET kpi_porcentagem_alvo = 0
 WHERE kpi_porcentagem_alvo = 30
   AND COALESCE(kpi_alcancado, 0) = 0
   AND COALESCE(kpi_valor, 0) = 0;
