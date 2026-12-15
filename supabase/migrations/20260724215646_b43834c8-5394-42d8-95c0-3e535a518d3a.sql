CREATE TABLE IF NOT EXISTS public.user_tab_orders (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL DEFAULT auth.uid(),
  group_key text NOT NULL,
  tab_order jsonb NOT NULL DEFAULT '[]'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, group_key)
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.user_tab_orders TO authenticated;
GRANT ALL ON public.user_tab_orders TO service_role;

ALTER TABLE public.user_tab_orders ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users manage their own tab order"
ON public.user_tab_orders FOR ALL
TO authenticated
USING (auth.uid() = user_id)
WITH CHECK (auth.uid() = user_id);

CREATE TRIGGER update_user_tab_orders_updated_at
BEFORE UPDATE ON public.user_tab_orders
FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();