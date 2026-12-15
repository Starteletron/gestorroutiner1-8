
-- 1. Add source_branch_id to standalone_serials
ALTER TABLE public.standalone_serials ADD COLUMN IF NOT EXISTS source_branch_id uuid REFERENCES public.companies(id) ON DELETE SET NULL;

-- 2. Create warehouse_returns table
CREATE TABLE IF NOT EXISTS public.warehouse_returns (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    company_id uuid NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
    expedition_id uuid NOT NULL REFERENCES public.warehouse_expeditions(id) ON DELETE CASCADE,
    status text NOT NULL DEFAULT 'pendente',
    reason text,
    observations text,
    created_by uuid REFERENCES auth.users(id),
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now()
);

-- 3. Create warehouse_return_items table
CREATE TABLE IF NOT EXISTS public.warehouse_return_items (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    return_id uuid NOT NULL REFERENCES public.warehouse_returns(id) ON DELETE CASCADE,
    expedition_item_id uuid NOT NULL REFERENCES public.warehouse_expedition_items(id) ON DELETE CASCADE,
    product_id uuid NOT NULL REFERENCES public.products(id) ON DELETE CASCADE,
    quantity numeric NOT NULL DEFAULT 1,
    serial_number_ids uuid[] DEFAULT '{}',
    created_at timestamptz NOT NULL DEFAULT now()
);

-- 4. Grants
GRANT SELECT, INSERT, UPDATE, DELETE ON public.warehouse_returns TO authenticated;
GRANT ALL ON public.warehouse_returns TO service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.warehouse_return_items TO authenticated;
GRANT ALL ON public.warehouse_return_items TO service_role;

-- 5. RLS
ALTER TABLE public.warehouse_returns ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.warehouse_return_items ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Company members can manage warehouse returns" ON public.warehouse_returns
    FOR ALL TO authenticated USING (is_company_member(auth.uid(), company_id));

CREATE POLICY "Company members can manage warehouse return items" ON public.warehouse_return_items
    FOR ALL TO authenticated USING (
        EXISTS (
            SELECT 1 FROM public.warehouse_returns r
            WHERE r.id = warehouse_return_items.return_id
            AND is_company_member(auth.uid(), r.company_id)
        )
    );

-- 6. Trigger for updated_at
DROP TRIGGER IF EXISTS update_warehouse_returns_updated_at ON public.warehouse_returns;
CREATE TRIGGER update_warehouse_returns_updated_at
BEFORE UPDATE ON public.warehouse_returns
FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
