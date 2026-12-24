-- Pagamentos semanais de diárias e comissões do RH (área do cliente)
-- Permite ao RH controlar, semana a semana, o que cada vendedor e cada lavador
-- tem a receber de comissão e diária, marcar como pago e guardar o histórico.

create table if not exists public.rh_weekly_payments (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  employee_id uuid references public.employees(id) on delete set null,
  beneficiary_key text not null,
  beneficiary_name text not null,
  beneficiary_type text not null default 'lavador',
  week_start date not null,
  week_end date not null,
  commission_amount numeric not null default 0,
  diaria_days integer not null default 0,
  diaria_amount numeric not null default 0,
  extra_amount numeric not null default 0,
  discount_amount numeric not null default 0,
  total_amount numeric not null default 0,
  status text not null default 'pendente',
  paid_at timestamptz,
  paid_by uuid,
  payment_method text,
  notes text,
  created_by uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint rh_weekly_payments_status_check check (status in ('pendente', 'pago')),
  constraint rh_weekly_payments_unique_week unique (company_id, beneficiary_key, week_start)
);

create index if not exists idx_rh_weekly_payments_company_week
  on public.rh_weekly_payments (company_id, week_start);

alter table public.rh_weekly_payments enable row level security;

drop policy if exists "rh_weekly_payments_select" on public.rh_weekly_payments;
create policy "rh_weekly_payments_select" on public.rh_weekly_payments
  for select to authenticated
  using (
    is_admin(auth.uid())
    or is_internal_user(auth.uid())
    or is_company_rh(auth.uid(), company_id)
  );

drop policy if exists "rh_weekly_payments_insert" on public.rh_weekly_payments;
create policy "rh_weekly_payments_insert" on public.rh_weekly_payments
  for insert to authenticated
  with check (
    is_admin(auth.uid())
    or is_internal_user(auth.uid())
    or is_company_rh(auth.uid(), company_id)
  );

drop policy if exists "rh_weekly_payments_update" on public.rh_weekly_payments;
create policy "rh_weekly_payments_update" on public.rh_weekly_payments
  for update to authenticated
  using (
    is_admin(auth.uid())
    or is_internal_user(auth.uid())
    or is_company_rh(auth.uid(), company_id)
  )
  with check (
    is_admin(auth.uid())
    or is_internal_user(auth.uid())
    or is_company_rh(auth.uid(), company_id)
  );

drop policy if exists "rh_weekly_payments_delete" on public.rh_weekly_payments;
create policy "rh_weekly_payments_delete" on public.rh_weekly_payments
  for delete to authenticated
  using (
    is_admin(auth.uid())
    or is_internal_user(auth.uid())
    or is_company_rh(auth.uid(), company_id)
  );
