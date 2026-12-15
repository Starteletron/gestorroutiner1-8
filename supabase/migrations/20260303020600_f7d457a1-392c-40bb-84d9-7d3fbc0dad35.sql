
-- Drop and recreate all tenant_id foreign keys with ON DELETE CASCADE

-- profiles
ALTER TABLE public.profiles DROP CONSTRAINT profiles_tenant_id_fkey;
ALTER TABLE public.profiles ADD CONSTRAINT profiles_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES public.tenants(id) ON DELETE CASCADE;

-- companies
ALTER TABLE public.companies DROP CONSTRAINT companies_tenant_id_fkey;
ALTER TABLE public.companies ADD CONSTRAINT companies_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES public.tenants(id) ON DELETE CASCADE;

-- certificate_stock
ALTER TABLE public.certificate_stock DROP CONSTRAINT certificate_stock_tenant_id_fkey;
ALTER TABLE public.certificate_stock ADD CONSTRAINT certificate_stock_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES public.tenants(id) ON DELETE CASCADE;

-- certificate_sales
ALTER TABLE public.certificate_sales DROP CONSTRAINT certificate_sales_tenant_id_fkey;
ALTER TABLE public.certificate_sales ADD CONSTRAINT certificate_sales_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES public.tenants(id) ON DELETE CASCADE;

-- certificate_stock_movements
ALTER TABLE public.certificate_stock_movements DROP CONSTRAINT certificate_stock_movements_tenant_id_fkey;
ALTER TABLE public.certificate_stock_movements ADD CONSTRAINT certificate_stock_movements_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES public.tenants(id) ON DELETE CASCADE;

-- accounting_income
ALTER TABLE public.accounting_income DROP CONSTRAINT accounting_income_tenant_id_fkey;
ALTER TABLE public.accounting_income ADD CONSTRAINT accounting_income_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES public.tenants(id) ON DELETE CASCADE;

-- accounting_expenses
ALTER TABLE public.accounting_expenses DROP CONSTRAINT accounting_expenses_tenant_id_fkey;
ALTER TABLE public.accounting_expenses ADD CONSTRAINT accounting_expenses_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES public.tenants(id) ON DELETE CASCADE;

-- accounting_receivables
ALTER TABLE public.accounting_receivables DROP CONSTRAINT accounting_receivables_tenant_id_fkey;
ALTER TABLE public.accounting_receivables ADD CONSTRAINT accounting_receivables_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES public.tenants(id) ON DELETE CASCADE;

-- partner_logos
ALTER TABLE public.partner_logos DROP CONSTRAINT partner_logos_tenant_id_fkey;
ALTER TABLE public.partner_logos ADD CONSTRAINT partner_logos_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES public.tenants(id) ON DELETE CASCADE;

-- user_access_logs
ALTER TABLE public.user_access_logs DROP CONSTRAINT user_access_logs_tenant_id_fkey;
ALTER TABLE public.user_access_logs ADD CONSTRAINT user_access_logs_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES public.tenants(id) ON DELETE CASCADE;

-- expense_categories
ALTER TABLE public.expense_categories DROP CONSTRAINT expense_categories_tenant_id_fkey;
ALTER TABLE public.expense_categories ADD CONSTRAINT expense_categories_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES public.tenants(id) ON DELETE CASCADE;

-- access_requests
ALTER TABLE public.access_requests DROP CONSTRAINT access_requests_tenant_id_fkey;
ALTER TABLE public.access_requests ADD CONSTRAINT access_requests_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES public.tenants(id) ON DELETE CASCADE;
