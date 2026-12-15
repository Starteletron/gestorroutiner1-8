-- Recompute saldo_atual for ALL investments based on actual movement history.
-- For each investment: if there is an "ajuste", balance = last ajuste value + sum of subsequent aportes/rendimentos/-resgates.
-- Otherwise: balance = saldo_inicial + sum of all aportes/rendimentos/-resgates.

WITH last_ajuste AS (
  SELECT DISTINCT ON (investment_id)
    investment_id,
    data_movimento AS ajuste_data,
    created_at AS ajuste_created_at,
    valor AS ajuste_valor
  FROM public.company_investment_movements
  WHERE tipo = 'ajuste'
  ORDER BY investment_id, data_movimento DESC, created_at DESC
),
recomputed AS (
  SELECT
    i.id,
    CASE
      WHEN la.investment_id IS NOT NULL THEN
        la.ajuste_valor + COALESCE((
          SELECT SUM(CASE
                       WHEN m.tipo = 'aporte' THEN ABS(m.valor)
                       WHEN m.tipo = 'rendimento' THEN m.valor
                       WHEN m.tipo = 'resgate' THEN -ABS(m.valor)
                       ELSE 0
                     END)
          FROM public.company_investment_movements m
          WHERE m.investment_id = i.id
            AND (
              m.data_movimento > la.ajuste_data
              OR (m.data_movimento = la.ajuste_data AND m.created_at > la.ajuste_created_at)
            )
        ), 0)
      ELSE
        COALESCE(i.saldo_inicial, 0) + COALESCE((
          SELECT SUM(CASE
                       WHEN m.tipo = 'aporte' THEN ABS(m.valor)
                       WHEN m.tipo = 'rendimento' THEN m.valor
                       WHEN m.tipo = 'resgate' THEN -ABS(m.valor)
                       ELSE 0
                     END)
          FROM public.company_investment_movements m
          WHERE m.investment_id = i.id
        ), 0)
    END AS novo_saldo
  FROM public.company_investments i
  LEFT JOIN last_ajuste la ON la.investment_id = i.id
)
UPDATE public.company_investments i
SET saldo_atual = ROUND(r.novo_saldo::numeric, 2),
    updated_at = now()
FROM recomputed r
WHERE r.id = i.id
  AND ROUND(COALESCE(i.saldo_atual,0)::numeric, 2) <> ROUND(r.novo_saldo::numeric, 2);