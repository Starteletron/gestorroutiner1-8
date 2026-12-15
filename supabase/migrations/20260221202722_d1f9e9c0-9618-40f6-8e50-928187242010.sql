
-- Fix all FK constraints referencing auth.users to SET NULL on delete
-- This prevents "Database error deleting user" when records exist in these tables

ALTER TABLE public.agenda_custom_options DROP CONSTRAINT agenda_custom_options_created_by_fkey;
ALTER TABLE public.agenda_custom_options ADD CONSTRAINT agenda_custom_options_created_by_fkey FOREIGN KEY (created_by) REFERENCES auth.users(id) ON DELETE SET NULL;

ALTER TABLE public.api_keys DROP CONSTRAINT api_keys_created_by_fkey;
ALTER TABLE public.api_keys ADD CONSTRAINT api_keys_created_by_fkey FOREIGN KEY (created_by) REFERENCES auth.users(id) ON DELETE SET NULL;

ALTER TABLE public.calendar_events DROP CONSTRAINT calendar_events_completed_by_fkey;
ALTER TABLE public.calendar_events ADD CONSTRAINT calendar_events_completed_by_fkey FOREIGN KEY (completed_by) REFERENCES auth.users(id) ON DELETE SET NULL;

ALTER TABLE public.client_notifications DROP CONSTRAINT client_notifications_created_by_fkey;
ALTER TABLE public.client_notifications ADD CONSTRAINT client_notifications_created_by_fkey FOREIGN KEY (created_by) REFERENCES auth.users(id) ON DELETE SET NULL;

ALTER TABLE public.company_strategic_notes DROP CONSTRAINT company_strategic_notes_created_by_fkey;
ALTER TABLE public.company_strategic_notes ADD CONSTRAINT company_strategic_notes_created_by_fkey FOREIGN KEY (created_by) REFERENCES auth.users(id) ON DELETE SET NULL;

ALTER TABLE public.competence_tasks DROP CONSTRAINT competence_tasks_responsavel_id_fkey;
ALTER TABLE public.competence_tasks ADD CONSTRAINT competence_tasks_responsavel_id_fkey FOREIGN KEY (responsavel_id) REFERENCES auth.users(id) ON DELETE SET NULL;

ALTER TABLE public.competence_tasks DROP CONSTRAINT competence_tasks_concluido_por_fkey;
ALTER TABLE public.competence_tasks ADD CONSTRAINT competence_tasks_concluido_por_fkey FOREIGN KEY (concluido_por) REFERENCES auth.users(id) ON DELETE SET NULL;

ALTER TABLE public.competences DROP CONSTRAINT competences_fechada_por_fkey;
ALTER TABLE public.competences ADD CONSTRAINT competences_fechada_por_fkey FOREIGN KEY (fechada_por) REFERENCES auth.users(id) ON DELETE SET NULL;

ALTER TABLE public.dp_pendencies DROP CONSTRAINT dp_pendencies_created_by_fkey;
ALTER TABLE public.dp_pendencies ADD CONSTRAINT dp_pendencies_created_by_fkey FOREIGN KEY (created_by) REFERENCES auth.users(id) ON DELETE SET NULL;

ALTER TABLE public.employee_advances DROP CONSTRAINT employee_advances_created_by_fkey;
ALTER TABLE public.employee_advances ADD CONSTRAINT employee_advances_created_by_fkey FOREIGN KEY (created_by) REFERENCES auth.users(id) ON DELETE SET NULL;

ALTER TABLE public.employee_expenses DROP CONSTRAINT employee_expenses_created_by_fkey;
ALTER TABLE public.employee_expenses ADD CONSTRAINT employee_expenses_created_by_fkey FOREIGN KEY (created_by) REFERENCES auth.users(id) ON DELETE SET NULL;

ALTER TABLE public.employee_registration_tokens DROP CONSTRAINT employee_registration_tokens_created_by_fkey;
ALTER TABLE public.employee_registration_tokens ADD CONSTRAINT employee_registration_tokens_created_by_fkey FOREIGN KEY (created_by) REFERENCES auth.users(id) ON DELETE SET NULL;

ALTER TABLE public.employees DROP CONSTRAINT employees_user_id_fkey;
ALTER TABLE public.employees ADD CONSTRAINT employees_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE SET NULL;

ALTER TABLE public.fiscal_pendencies DROP CONSTRAINT fiscal_pendencies_created_by_fkey;
ALTER TABLE public.fiscal_pendencies ADD CONSTRAINT fiscal_pendencies_created_by_fkey FOREIGN KEY (created_by) REFERENCES auth.users(id) ON DELETE SET NULL;

ALTER TABLE public.member_delegations DROP CONSTRAINT member_delegations_created_by_fkey;
ALTER TABLE public.member_delegations ADD CONSTRAINT member_delegations_created_by_fkey FOREIGN KEY (created_by) REFERENCES auth.users(id) ON DELETE SET NULL;

ALTER TABLE public.partner_logos DROP CONSTRAINT partner_logos_created_by_fkey;
ALTER TABLE public.partner_logos ADD CONSTRAINT partner_logos_created_by_fkey FOREIGN KEY (created_by) REFERENCES auth.users(id) ON DELETE SET NULL;

ALTER TABLE public.pdv_delivery_history DROP CONSTRAINT pdv_delivery_history_created_by_fkey;
ALTER TABLE public.pdv_delivery_history ADD CONSTRAINT pdv_delivery_history_created_by_fkey FOREIGN KEY (created_by) REFERENCES auth.users(id) ON DELETE SET NULL;

ALTER TABLE public.pendency_payment_plans DROP CONSTRAINT pendency_payment_plans_created_by_fkey;
ALTER TABLE public.pendency_payment_plans ADD CONSTRAINT pendency_payment_plans_created_by_fkey FOREIGN KEY (created_by) REFERENCES auth.users(id) ON DELETE SET NULL;

ALTER TABLE public.process_notes DROP CONSTRAINT process_notes_created_by_fkey;
ALTER TABLE public.process_notes ADD CONSTRAINT process_notes_created_by_fkey FOREIGN KEY (created_by) REFERENCES auth.users(id) ON DELETE SET NULL;

ALTER TABLE public.purchases DROP CONSTRAINT purchases_purchased_by_fkey;
ALTER TABLE public.purchases ADD CONSTRAINT purchases_purchased_by_fkey FOREIGN KEY (purchased_by) REFERENCES auth.users(id) ON DELETE SET NULL;

ALTER TABLE public.sales DROP CONSTRAINT sales_sold_by_fkey;
ALTER TABLE public.sales ADD CONSTRAINT sales_sold_by_fkey FOREIGN KEY (sold_by) REFERENCES auth.users(id) ON DELETE SET NULL;

ALTER TABLE public.stock_movements DROP CONSTRAINT stock_movements_created_by_fkey;
ALTER TABLE public.stock_movements ADD CONSTRAINT stock_movements_created_by_fkey FOREIGN KEY (created_by) REFERENCES auth.users(id) ON DELETE SET NULL;
