-- Drop the broken FK and re-add correctly
ALTER TABLE public.employee_expenses DROP CONSTRAINT IF EXISTS employee_expenses_categoria_id_fkey;
UPDATE public.employee_expenses SET categoria_id = NULL WHERE categoria_id IS NOT NULL;
ALTER TABLE public.employee_expenses 
  ADD CONSTRAINT employee_expenses_categoria_id_fkey 
  FOREIGN KEY (categoria_id) REFERENCES public.financial_categories(id) ON DELETE SET NULL;