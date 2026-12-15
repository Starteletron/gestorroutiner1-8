
-- Atualizar foreign keys para CASCADE DELETE em tabelas relacionadas a companies

-- accounting_income
ALTER TABLE public.accounting_income DROP CONSTRAINT IF EXISTS accounting_income_company_id_fkey;
ALTER TABLE public.accounting_income ADD CONSTRAINT accounting_income_company_id_fkey 
  FOREIGN KEY (company_id) REFERENCES public.companies(id) ON DELETE CASCADE;

-- accounting_receivables
ALTER TABLE public.accounting_receivables DROP CONSTRAINT IF EXISTS accounting_receivables_company_id_fkey;
ALTER TABLE public.accounting_receivables ADD CONSTRAINT accounting_receivables_company_id_fkey 
  FOREIGN KEY (company_id) REFERENCES public.companies(id) ON DELETE CASCADE;

-- calendar_events
ALTER TABLE public.calendar_events DROP CONSTRAINT IF EXISTS calendar_events_company_id_fkey;
ALTER TABLE public.calendar_events ADD CONSTRAINT calendar_events_company_id_fkey 
  FOREIGN KEY (company_id) REFERENCES public.companies(id) ON DELETE CASCADE;

-- certificate_sales
ALTER TABLE public.certificate_sales DROP CONSTRAINT IF EXISTS certificate_sales_company_id_fkey;
ALTER TABLE public.certificate_sales ADD CONSTRAINT certificate_sales_company_id_fkey 
  FOREIGN KEY (company_id) REFERENCES public.companies(id) ON DELETE CASCADE;

-- client_notifications
ALTER TABLE public.client_notifications DROP CONSTRAINT IF EXISTS client_notifications_company_id_fkey;
ALTER TABLE public.client_notifications ADD CONSTRAINT client_notifications_company_id_fkey 
  FOREIGN KEY (company_id) REFERENCES public.companies(id) ON DELETE CASCADE;

-- client_requests (company_id pode não ter FK, mas vamos garantir)
DO $$ BEGIN
  ALTER TABLE public.client_requests ADD CONSTRAINT client_requests_company_id_fkey 
    FOREIGN KEY (company_id) REFERENCES public.companies(id) ON DELETE CASCADE;
EXCEPTION WHEN duplicate_object THEN 
  ALTER TABLE public.client_requests DROP CONSTRAINT client_requests_company_id_fkey;
  ALTER TABLE public.client_requests ADD CONSTRAINT client_requests_company_id_fkey 
    FOREIGN KEY (company_id) REFERENCES public.companies(id) ON DELETE CASCADE;
END $$;

-- company_action_plans
ALTER TABLE public.company_action_plans DROP CONSTRAINT IF EXISTS company_action_plans_company_id_fkey;
ALTER TABLE public.company_action_plans ADD CONSTRAINT company_action_plans_company_id_fkey 
  FOREIGN KEY (company_id) REFERENCES public.companies(id) ON DELETE CASCADE;

-- company_bank_accounts
ALTER TABLE public.company_bank_accounts DROP CONSTRAINT IF EXISTS company_bank_accounts_company_id_fkey;
ALTER TABLE public.company_bank_accounts ADD CONSTRAINT company_bank_accounts_company_id_fkey 
  FOREIGN KEY (company_id) REFERENCES public.companies(id) ON DELETE CASCADE;

-- company_bank_statements
ALTER TABLE public.company_bank_statements DROP CONSTRAINT IF EXISTS company_bank_statements_company_id_fkey;
ALTER TABLE public.company_bank_statements ADD CONSTRAINT company_bank_statements_company_id_fkey 
  FOREIGN KEY (company_id) REFERENCES public.companies(id) ON DELETE CASCADE;

-- company_categorization_rules
ALTER TABLE public.company_categorization_rules DROP CONSTRAINT IF EXISTS company_categorization_rules_company_id_fkey;
ALTER TABLE public.company_categorization_rules ADD CONSTRAINT company_categorization_rules_company_id_fkey 
  FOREIGN KEY (company_id) REFERENCES public.companies(id) ON DELETE CASCADE;

-- company_documents
ALTER TABLE public.company_documents DROP CONSTRAINT IF EXISTS company_documents_company_id_fkey;
ALTER TABLE public.company_documents ADD CONSTRAINT company_documents_company_id_fkey 
  FOREIGN KEY (company_id) REFERENCES public.companies(id) ON DELETE CASCADE;

-- company_financial_goals
ALTER TABLE public.company_financial_goals DROP CONSTRAINT IF EXISTS company_financial_goals_company_id_fkey;
ALTER TABLE public.company_financial_goals ADD CONSTRAINT company_financial_goals_company_id_fkey 
  FOREIGN KEY (company_id) REFERENCES public.companies(id) ON DELETE CASCADE;

-- company_financial_transactions
ALTER TABLE public.company_financial_transactions DROP CONSTRAINT IF EXISTS company_financial_transactions_company_id_fkey;
ALTER TABLE public.company_financial_transactions ADD CONSTRAINT company_financial_transactions_company_id_fkey 
  FOREIGN KEY (company_id) REFERENCES public.companies(id) ON DELETE CASCADE;

-- company_fiscal_config
ALTER TABLE public.company_fiscal_config DROP CONSTRAINT IF EXISTS company_fiscal_config_company_id_fkey;
ALTER TABLE public.company_fiscal_config ADD CONSTRAINT company_fiscal_config_company_id_fkey 
  FOREIGN KEY (company_id) REFERENCES public.companies(id) ON DELETE CASCADE;

-- company_fixed_expenses
ALTER TABLE public.company_fixed_expenses DROP CONSTRAINT IF EXISTS company_fixed_expenses_company_id_fkey;
ALTER TABLE public.company_fixed_expenses ADD CONSTRAINT company_fixed_expenses_company_id_fkey 
  FOREIGN KEY (company_id) REFERENCES public.companies(id) ON DELETE CASCADE;

-- company_installments
ALTER TABLE public.company_installments DROP CONSTRAINT IF EXISTS company_installments_company_id_fkey;
ALTER TABLE public.company_installments ADD CONSTRAINT company_installments_company_id_fkey 
  FOREIGN KEY (company_id) REFERENCES public.companies(id) ON DELETE CASCADE;

-- company_members
ALTER TABLE public.company_members DROP CONSTRAINT IF EXISTS company_members_company_id_fkey;
ALTER TABLE public.company_members ADD CONSTRAINT company_members_company_id_fkey 
  FOREIGN KEY (company_id) REFERENCES public.companies(id) ON DELETE CASCADE;

-- company_modules
ALTER TABLE public.company_modules DROP CONSTRAINT IF EXISTS company_modules_company_id_fkey;
ALTER TABLE public.company_modules ADD CONSTRAINT company_modules_company_id_fkey 
  FOREIGN KEY (company_id) REFERENCES public.companies(id) ON DELETE CASCADE;

-- company_monthly_balances
ALTER TABLE public.company_monthly_balances DROP CONSTRAINT IF EXISTS company_monthly_balances_company_id_fkey;
ALTER TABLE public.company_monthly_balances ADD CONSTRAINT company_monthly_balances_company_id_fkey 
  FOREIGN KEY (company_id) REFERENCES public.companies(id) ON DELETE CASCADE;

-- company_obligations
ALTER TABLE public.company_obligations DROP CONSTRAINT IF EXISTS company_obligations_company_id_fkey;
ALTER TABLE public.company_obligations ADD CONSTRAINT company_obligations_company_id_fkey 
  FOREIGN KEY (company_id) REFERENCES public.companies(id) ON DELETE CASCADE;

-- company_processes
ALTER TABLE public.company_processes DROP CONSTRAINT IF EXISTS company_processes_company_id_fkey;
ALTER TABLE public.company_processes ADD CONSTRAINT company_processes_company_id_fkey 
  FOREIGN KEY (company_id) REFERENCES public.companies(id) ON DELETE CASCADE;

-- company_responsibles
ALTER TABLE public.company_responsibles DROP CONSTRAINT IF EXISTS company_responsibles_company_id_fkey;
ALTER TABLE public.company_responsibles ADD CONSTRAINT company_responsibles_company_id_fkey 
  FOREIGN KEY (company_id) REFERENCES public.companies(id) ON DELETE CASCADE;

-- company_salespeople
ALTER TABLE public.company_salespeople DROP CONSTRAINT IF EXISTS company_salespeople_company_id_fkey;
ALTER TABLE public.company_salespeople ADD CONSTRAINT company_salespeople_company_id_fkey 
  FOREIGN KEY (company_id) REFERENCES public.companies(id) ON DELETE CASCADE;

-- company_strategic_notes
ALTER TABLE public.company_strategic_notes DROP CONSTRAINT IF EXISTS company_strategic_notes_company_id_fkey;
ALTER TABLE public.company_strategic_notes ADD CONSTRAINT company_strategic_notes_company_id_fkey 
  FOREIGN KEY (company_id) REFERENCES public.companies(id) ON DELETE CASCADE;

-- company_tax_documents
ALTER TABLE public.company_tax_documents DROP CONSTRAINT IF EXISTS company_tax_documents_company_id_fkey;
ALTER TABLE public.company_tax_documents ADD CONSTRAINT company_tax_documents_company_id_fkey 
  FOREIGN KEY (company_id) REFERENCES public.companies(id) ON DELETE CASCADE;

-- company_tax_rates
ALTER TABLE public.company_tax_rates DROP CONSTRAINT IF EXISTS company_tax_rates_company_id_fkey;
ALTER TABLE public.company_tax_rates ADD CONSTRAINT company_tax_rates_company_id_fkey 
  FOREIGN KEY (company_id) REFERENCES public.companies(id) ON DELETE CASCADE;

-- company_taxes
ALTER TABLE public.company_taxes DROP CONSTRAINT IF EXISTS company_taxes_company_id_fkey;
ALTER TABLE public.company_taxes ADD CONSTRAINT company_taxes_company_id_fkey 
  FOREIGN KEY (company_id) REFERENCES public.companies(id) ON DELETE CASCADE;

-- company_workflow_config
ALTER TABLE public.company_workflow_config DROP CONSTRAINT IF EXISTS company_workflow_config_company_id_fkey;
ALTER TABLE public.company_workflow_config ADD CONSTRAINT company_workflow_config_company_id_fkey 
  FOREIGN KEY (company_id) REFERENCES public.companies(id) ON DELETE CASCADE;

-- competence_tasks
ALTER TABLE public.competence_tasks DROP CONSTRAINT IF EXISTS competence_tasks_company_id_fkey;
ALTER TABLE public.competence_tasks ADD CONSTRAINT competence_tasks_company_id_fkey 
  FOREIGN KEY (company_id) REFERENCES public.companies(id) ON DELETE CASCADE;

-- dp_pendencies
ALTER TABLE public.dp_pendencies DROP CONSTRAINT IF EXISTS dp_pendencies_company_id_fkey;
ALTER TABLE public.dp_pendencies ADD CONSTRAINT dp_pendencies_company_id_fkey 
  FOREIGN KEY (company_id) REFERENCES public.companies(id) ON DELETE CASCADE;

-- employee_leaves
ALTER TABLE public.employee_leaves DROP CONSTRAINT IF EXISTS employee_leaves_company_id_fkey;
ALTER TABLE public.employee_leaves ADD CONSTRAINT employee_leaves_company_id_fkey 
  FOREIGN KEY (company_id) REFERENCES public.companies(id) ON DELETE CASCADE;

-- employee_lifecycle
ALTER TABLE public.employee_lifecycle DROP CONSTRAINT IF EXISTS employee_lifecycle_company_id_fkey;
ALTER TABLE public.employee_lifecycle ADD CONSTRAINT employee_lifecycle_company_id_fkey 
  FOREIGN KEY (company_id) REFERENCES public.companies(id) ON DELETE CASCADE;

-- employee_registration_tokens
ALTER TABLE public.employee_registration_tokens DROP CONSTRAINT IF EXISTS employee_registration_tokens_company_id_fkey;
ALTER TABLE public.employee_registration_tokens ADD CONSTRAINT employee_registration_tokens_company_id_fkey 
  FOREIGN KEY (company_id) REFERENCES public.companies(id) ON DELETE CASCADE;

-- employee_vacations
ALTER TABLE public.employee_vacations DROP CONSTRAINT IF EXISTS employee_vacations_company_id_fkey;
ALTER TABLE public.employee_vacations ADD CONSTRAINT employee_vacations_company_id_fkey 
  FOREIGN KEY (company_id) REFERENCES public.companies(id) ON DELETE CASCADE;

-- employees
ALTER TABLE public.employees DROP CONSTRAINT IF EXISTS employees_company_id_fkey;
ALTER TABLE public.employees ADD CONSTRAINT employees_company_id_fkey 
  FOREIGN KEY (company_id) REFERENCES public.companies(id) ON DELETE CASCADE;

-- financeiro_extrato_executions
ALTER TABLE public.financeiro_extrato_executions DROP CONSTRAINT IF EXISTS financeiro_extrato_executions_company_id_fkey;
ALTER TABLE public.financeiro_extrato_executions ADD CONSTRAINT financeiro_extrato_executions_company_id_fkey 
  FOREIGN KEY (company_id) REFERENCES public.companies(id) ON DELETE CASCADE;

-- fiscal_pendencies
ALTER TABLE public.fiscal_pendencies DROP CONSTRAINT IF EXISTS fiscal_pendencies_company_id_fkey;
ALTER TABLE public.fiscal_pendencies ADD CONSTRAINT fiscal_pendencies_company_id_fkey 
  FOREIGN KEY (company_id) REFERENCES public.companies(id) ON DELETE CASCADE;

-- fiscal_routine_executions
ALTER TABLE public.fiscal_routine_executions DROP CONSTRAINT IF EXISTS fiscal_routine_executions_company_id_fkey;
ALTER TABLE public.fiscal_routine_executions ADD CONSTRAINT fiscal_routine_executions_company_id_fkey 
  FOREIGN KEY (company_id) REFERENCES public.companies(id) ON DELETE CASCADE;

-- fiscal_workflow_executions
ALTER TABLE public.fiscal_workflow_executions DROP CONSTRAINT IF EXISTS fiscal_workflow_executions_company_id_fkey;
ALTER TABLE public.fiscal_workflow_executions ADD CONSTRAINT fiscal_workflow_executions_company_id_fkey 
  FOREIGN KEY (company_id) REFERENCES public.companies(id) ON DELETE CASCADE;

-- mei_annual_declarations
ALTER TABLE public.mei_annual_declarations DROP CONSTRAINT IF EXISTS mei_annual_declarations_company_id_fkey;
ALTER TABLE public.mei_annual_declarations ADD CONSTRAINT mei_annual_declarations_company_id_fkey 
  FOREIGN KEY (company_id) REFERENCES public.companies(id) ON DELETE CASCADE;

-- payroll
ALTER TABLE public.payroll DROP CONSTRAINT IF EXISTS payroll_company_id_fkey;
ALTER TABLE public.payroll ADD CONSTRAINT payroll_company_id_fkey 
  FOREIGN KEY (company_id) REFERENCES public.companies(id) ON DELETE CASCADE;

-- pdv_branches
ALTER TABLE public.pdv_branches DROP CONSTRAINT IF EXISTS pdv_branches_company_id_fkey;
ALTER TABLE public.pdv_branches ADD CONSTRAINT pdv_branches_company_id_fkey 
  FOREIGN KEY (company_id) REFERENCES public.companies(id) ON DELETE CASCADE;

-- pdv_customers
ALTER TABLE public.pdv_customers DROP CONSTRAINT IF EXISTS pdv_customers_company_id_fkey;
ALTER TABLE public.pdv_customers ADD CONSTRAINT pdv_customers_company_id_fkey 
  FOREIGN KEY (company_id) REFERENCES public.companies(id) ON DELETE CASCADE;

-- pdv_deliveries
ALTER TABLE public.pdv_deliveries DROP CONSTRAINT IF EXISTS pdv_deliveries_company_id_fkey;
ALTER TABLE public.pdv_deliveries ADD CONSTRAINT pdv_deliveries_company_id_fkey 
  FOREIGN KEY (company_id) REFERENCES public.companies(id) ON DELETE CASCADE;

-- pdv_delivery_drivers
ALTER TABLE public.pdv_delivery_drivers DROP CONSTRAINT IF EXISTS pdv_delivery_drivers_company_id_fkey;
ALTER TABLE public.pdv_delivery_drivers ADD CONSTRAINT pdv_delivery_drivers_company_id_fkey 
  FOREIGN KEY (company_id) REFERENCES public.companies(id) ON DELETE CASCADE;

-- pendency_payment_plans
ALTER TABLE public.pendency_payment_plans DROP CONSTRAINT IF EXISTS pendency_payment_plans_company_id_fkey;
ALTER TABLE public.pendency_payment_plans ADD CONSTRAINT pendency_payment_plans_company_id_fkey 
  FOREIGN KEY (company_id) REFERENCES public.companies(id) ON DELETE CASCADE;

-- products
ALTER TABLE public.products DROP CONSTRAINT IF EXISTS products_company_id_fkey;
ALTER TABLE public.products ADD CONSTRAINT products_company_id_fkey 
  FOREIGN KEY (company_id) REFERENCES public.companies(id) ON DELETE CASCADE;

-- purchases
ALTER TABLE public.purchases DROP CONSTRAINT IF EXISTS purchases_company_id_fkey;
ALTER TABLE public.purchases ADD CONSTRAINT purchases_company_id_fkey 
  FOREIGN KEY (company_id) REFERENCES public.companies(id) ON DELETE CASCADE;

-- push_subscriptions
ALTER TABLE public.push_subscriptions DROP CONSTRAINT IF EXISTS push_subscriptions_company_id_fkey;
ALTER TABLE public.push_subscriptions ADD CONSTRAINT push_subscriptions_company_id_fkey 
  FOREIGN KEY (company_id) REFERENCES public.companies(id) ON DELETE CASCADE;

-- sales
ALTER TABLE public.sales DROP CONSTRAINT IF EXISTS sales_company_id_fkey;
ALTER TABLE public.sales ADD CONSTRAINT sales_company_id_fkey 
  FOREIGN KEY (company_id) REFERENCES public.companies(id) ON DELETE CASCADE;

-- stock_movements
ALTER TABLE public.stock_movements DROP CONSTRAINT IF EXISTS stock_movements_company_id_fkey;
ALTER TABLE public.stock_movements ADD CONSTRAINT stock_movements_company_id_fkey 
  FOREIGN KEY (company_id) REFERENCES public.companies(id) ON DELETE CASCADE;

-- tomadores
ALTER TABLE public.tomadores DROP CONSTRAINT IF EXISTS tomadores_company_id_fkey;
ALTER TABLE public.tomadores ADD CONSTRAINT tomadores_company_id_fkey 
  FOREIGN KEY (company_id) REFERENCES public.companies(id) ON DELETE CASCADE;

-- user_access_logs - não tem FK direta mas vamos limpar na exclusão também
DO $$ BEGIN
  ALTER TABLE public.user_access_logs ADD CONSTRAINT user_access_logs_company_id_fkey 
    FOREIGN KEY (company_id) REFERENCES public.companies(id) ON DELETE CASCADE;
EXCEPTION WHEN duplicate_object THEN 
  ALTER TABLE public.user_access_logs DROP CONSTRAINT user_access_logs_company_id_fkey;
  ALTER TABLE public.user_access_logs ADD CONSTRAINT user_access_logs_company_id_fkey 
    FOREIGN KEY (company_id) REFERENCES public.companies(id) ON DELETE CASCADE;
WHEN others THEN NULL;
END $$;

-- Atualizar profiles para SET NULL quando empresa for deletada (profiles não deve ser deletado em cascata)
ALTER TABLE public.profiles DROP CONSTRAINT IF EXISTS profiles_company_id_fkey;
ALTER TABLE public.profiles ADD CONSTRAINT profiles_company_id_fkey 
  FOREIGN KEY (company_id) REFERENCES public.companies(id) ON DELETE SET NULL;
