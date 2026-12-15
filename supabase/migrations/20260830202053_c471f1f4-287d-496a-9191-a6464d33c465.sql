ALTER TABLE public.sales ADD COLUMN IF NOT EXISTS fiscal_scenario_id UUID REFERENCES public.fiscal_scenarios(id) ON DELETE SET NULL;
ALTER TABLE public.store_orders ADD COLUMN IF NOT EXISTS fiscal_scenario_id UUID REFERENCES public.fiscal_scenarios(id) ON DELETE SET NULL;
ALTER TABLE public.food_orders ADD COLUMN IF NOT EXISTS fiscal_scenario_id UUID REFERENCES public.fiscal_scenarios(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_sales_fiscal_scenario ON public.sales(fiscal_scenario_id);
CREATE INDEX IF NOT EXISTS idx_store_orders_fiscal_scenario ON public.store_orders(fiscal_scenario_id);
CREATE INDEX IF NOT EXISTS idx_food_orders_fiscal_scenario ON public.food_orders(fiscal_scenario_id);
