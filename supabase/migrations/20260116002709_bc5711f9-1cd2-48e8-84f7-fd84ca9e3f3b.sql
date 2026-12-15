-- Fix: Restrict payroll access to only admin clients (cliente_admin role)
-- This prevents regular employees from viewing sensitive salary information

-- Drop existing permissive policy on payroll table
DROP POLICY IF EXISTS "Clientes podem ver folhas da própria empresa" ON public.payroll;

-- Create new restrictive policy for payroll - only internal users and admin clients can view
CREATE POLICY "Admin clients can view company payroll" ON public.payroll
  FOR SELECT USING (
    public.is_internal_user(auth.uid())
    OR
    EXISTS (
      SELECT 1 FROM public.company_members cm
      WHERE cm.company_id = payroll.company_id
      AND cm.user_id = auth.uid()
      AND cm.status = 'ativo'
      AND cm.role_cliente = 'cliente_admin'
    )
  );

-- Drop existing permissive policy on payroll_items table  
DROP POLICY IF EXISTS "Acesso a itens via folha" ON public.payroll_items;

-- Create new restrictive policy for payroll_items - only internal users and admin clients can view
CREATE POLICY "Admin clients can view payroll items" ON public.payroll_items
  FOR SELECT USING (
    public.is_internal_user(auth.uid())
    OR
    EXISTS (
      SELECT 1 FROM public.payroll p
      JOIN public.company_members cm ON cm.company_id = p.company_id
      WHERE p.id = payroll_items.payroll_id
      AND cm.user_id = auth.uid()
      AND cm.status = 'ativo'
      AND cm.role_cliente = 'cliente_admin'
    )
  );