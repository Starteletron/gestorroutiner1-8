-- Create warehouse_separations table
CREATE TABLE IF NOT EXISTS public.warehouse_separations (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
    title TEXT NOT NULL,
    destination TEXT,
    notes TEXT,
    priority TEXT NOT NULL DEFAULT 'normal',
    status TEXT NOT NULL DEFAULT 'pendente',
    source_scope TEXT DEFAULT 'matriz',
    source_branch_id UUID REFERENCES public.companies(id) ON DELETE SET NULL,
    created_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL,
    separated_at TIMESTAMP WITH TIME ZONE,
    expedited_at TIMESTAMP WITH TIME ZONE
);

-- Create warehouse_separation_items table
CREATE TABLE IF NOT EXISTS public.warehouse_separation_items (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    separation_id UUID NOT NULL REFERENCES public.warehouse_separations(id) ON DELETE CASCADE,
    product_id UUID NOT NULL REFERENCES public.products(id) ON DELETE CASCADE,
    product_name TEXT NOT NULL,
    product_sku TEXT,
    quantity INTEGER NOT NULL CHECK (quantity > 0),
    source_company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL
);

-- Enable RLS
ALTER TABLE public.warehouse_separations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.warehouse_separation_items ENABLE ROW LEVEL SECURITY;

-- Create policies for warehouse_separations
CREATE POLICY "Users can view separations for their companies"
ON public.warehouse_separations FOR SELECT
USING (
    company_id IN (
        SELECT company_id FROM public.profiles WHERE id = auth.uid()
        UNION
        SELECT id FROM public.companies WHERE matriz_id IN (SELECT company_id FROM public.profiles WHERE id = auth.uid())
    )
);

CREATE POLICY "Users can insert separations for their companies"
ON public.warehouse_separations FOR INSERT
WITH CHECK (
    company_id IN (
        SELECT company_id FROM public.profiles WHERE id = auth.uid()
        UNION
        SELECT id FROM public.companies WHERE matriz_id IN (SELECT company_id FROM public.profiles WHERE id = auth.uid())
    )
);

CREATE POLICY "Users can update separations for their companies"
ON public.warehouse_separations FOR UPDATE
USING (
    company_id IN (
        SELECT company_id FROM public.profiles WHERE id = auth.uid()
        UNION
        SELECT id FROM public.companies WHERE matriz_id IN (SELECT company_id FROM public.profiles WHERE id = auth.uid())
    )
);

CREATE POLICY "Users can delete separations for their companies"
ON public.warehouse_separations FOR DELETE
USING (
    company_id IN (
        SELECT company_id FROM public.profiles WHERE id = auth.uid()
        UNION
        SELECT id FROM public.companies WHERE matriz_id IN (SELECT company_id FROM public.profiles WHERE id = auth.uid())
    )
);

-- Create policies for warehouse_separation_items
CREATE POLICY "Users can view separation items"
ON public.warehouse_separation_items FOR SELECT
USING (
    separation_id IN (
        SELECT id FROM public.warehouse_separations
    )
);

CREATE POLICY "Users can insert separation items"
ON public.warehouse_separation_items FOR INSERT
WITH CHECK (
    separation_id IN (
        SELECT id FROM public.warehouse_separations
    )
);

CREATE POLICY "Users can update separation items"
ON public.warehouse_separation_items FOR UPDATE
USING (
    separation_id IN (
        SELECT id FROM public.warehouse_separations
    )
);

CREATE POLICY "Users can delete separation items"
ON public.warehouse_separation_items FOR DELETE
USING (
    separation_id IN (
        SELECT id FROM public.warehouse_separations
    )
);

-- Add update trigger for warehouse_separations
CREATE TRIGGER update_warehouse_separations_updated_at
    BEFORE UPDATE ON public.warehouse_separations
    FOR EACH ROW
    EXECUTE FUNCTION public.update_updated_at_column();
