-- Drop existing policies for warehouse_separation_items
DROP POLICY IF EXISTS "Users can view separation items" ON public.warehouse_separation_items;
DROP POLICY IF EXISTS "Users can insert separation items" ON public.warehouse_separation_items;
DROP POLICY IF EXISTS "Users can update separation items" ON public.warehouse_separation_items;
DROP POLICY IF EXISTS "Users can delete separation items" ON public.warehouse_separation_items;

-- Create more reliable policies for warehouse_separation_items
-- Use EXISTS for better performance and reliability in RLS subqueries

CREATE POLICY "Users can view separation items"
ON public.warehouse_separation_items
FOR SELECT
USING (
  EXISTS (
    SELECT 1 FROM public.warehouse_separations
    WHERE warehouse_separations.id = warehouse_separation_items.separation_id
  )
);

CREATE POLICY "Users can insert separation items"
ON public.warehouse_separation_items
FOR INSERT
WITH CHECK (
  EXISTS (
    SELECT 1 FROM public.warehouse_separations
    WHERE warehouse_separations.id = separation_id
  )
);

CREATE POLICY "Users can update separation items"
ON public.warehouse_separation_items
FOR UPDATE
USING (
  EXISTS (
    SELECT 1 FROM public.warehouse_separations
    WHERE warehouse_separations.id = warehouse_separation_items.separation_id
  )
);

CREATE POLICY "Users can delete separation items"
ON public.warehouse_separation_items
FOR DELETE
USING (
  EXISTS (
    SELECT 1 FROM public.warehouse_separations
    WHERE warehouse_separations.id = warehouse_separation_items.separation_id
  )
);
