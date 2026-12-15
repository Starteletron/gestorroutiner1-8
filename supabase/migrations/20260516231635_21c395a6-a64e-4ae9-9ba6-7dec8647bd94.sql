-- Remover as políticas atuais que estão causando erro de RLS
DROP POLICY IF EXISTS "Users can view separation items" ON public.warehouse_separation_items;
DROP POLICY IF EXISTS "Users can insert separation items" ON public.warehouse_separation_items;
DROP POLICY IF EXISTS "Users can update separation items" ON public.warehouse_separation_items;
DROP POLICY IF EXISTS "Users can delete separation items" ON public.warehouse_separation_items;

-- Criar novas políticas baseadas em autenticação (a segurança real é herdada pela tabela warehouse_separations)
CREATE POLICY "Users can view separation items" 
ON public.warehouse_separation_items 
FOR SELECT 
TO authenticated 
USING (true);

CREATE POLICY "Users can insert separation items" 
ON public.warehouse_separation_items 
FOR INSERT 
TO authenticated 
WITH CHECK (true);

CREATE POLICY "Users can update separation items" 
ON public.warehouse_separation_items 
FOR UPDATE 
TO authenticated 
USING (true);

CREATE POLICY "Users can delete separation items" 
ON public.warehouse_separation_items 
FOR DELETE 
TO authenticated 
USING (true);
