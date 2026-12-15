ALTER TABLE public.company_financial_transactions
  ADD COLUMN IF NOT EXISTS cost_center_id uuid REFERENCES public.cost_centers(id) ON DELETE SET NULL;

ALTER TABLE public.company_fixed_expenses
  ADD COLUMN IF NOT EXISTS cost_center_id uuid REFERENCES public.cost_centers(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_cft_company_cost_center
  ON public.company_financial_transactions (company_id, cost_center_id);

CREATE INDEX IF NOT EXISTS idx_cfe_company_cost_center
  ON public.company_fixed_expenses (company_id, cost_center_id);

CREATE OR REPLACE FUNCTION public.get_cost_center_summary(
  _company_ids uuid[],
  _date_from date,
  _date_to date
)
RETURNS TABLE (
  cost_center_id uuid,
  cost_center_nome text,
  mes date,
  origem text,
  total numeric
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  WITH allowed AS (
    SELECT c.id
    FROM public.companies c
    WHERE c.id = ANY(_company_ids)
      AND public.can_access_company(auth.uid(), c.id)
  ),
  compras AS (
    SELECT
      COALESCE(a.cost_center_id, pi.cost_center_id) AS cc_id,
      date_trunc('month', COALESCE(p.data_pedido, p.created_at::date))::date AS mes,
      CASE
        WHEN a.id IS NOT NULL THEN pi.quantity * pi.unit_cost * (a.percentual / 100.0)
        ELSE pi.quantity * pi.unit_cost
      END AS valor
    FROM public.purchase_items pi
    JOIN public.purchases p ON p.id = pi.purchase_id
    JOIN allowed al ON al.id = p.company_id
    LEFT JOIN public.purchase_item_cost_allocations a ON a.purchase_item_id = pi.id
    WHERE COALESCE(p.data_pedido, p.created_at::date) BETWEEN _date_from AND _date_to
  ),
  lancamentos AS (
    SELECT
      t.cost_center_id AS cc_id,
      date_trunc('month', COALESCE(t.data_vencimento, t.created_at::date))::date AS mes,
      t.valor AS valor
    FROM public.company_financial_transactions t
    JOIN allowed al ON al.id = t.company_id
    WHERE t.tipo = 'despesa'
      AND COALESCE(t.data_vencimento, t.created_at::date) BETWEEN _date_from AND _date_to
  ),
  unioned AS (
    SELECT cc_id, mes, 'compras'::text AS origem, valor FROM compras
    UNION ALL
    SELECT cc_id, mes, 'lancamentos'::text AS origem, valor FROM lancamentos
  )
  SELECT
    u.cc_id,
    COALESCE(cc.nome, 'Sem centro de custo') AS cost_center_nome,
    u.mes,
    u.origem,
    SUM(COALESCE(u.valor, 0))::numeric AS total
  FROM unioned u
  LEFT JOIN public.cost_centers cc ON cc.id = u.cc_id
  GROUP BY u.cc_id, cc.nome, u.mes, u.origem;
$$;

GRANT EXECUTE ON FUNCTION public.get_cost_center_summary(uuid[], date, date) TO authenticated;