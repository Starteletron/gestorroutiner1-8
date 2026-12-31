-- Sincroniza as comissões semanais dos lavadores (lavajato_orders) em rh_weekly_payments.
-- A tabela estava vazia (0 linhas), por isso a aba "Comissões semanais" do detalhamento
-- não mostrava nada. Esta migration cria a função de sincronização, o gatilho nas lavagens
-- e faz a carga inicial do histórico. Não altera lavajato_orders nem duplica lançamentos:
-- a chave única (company_id, beneficiary_key, week_start) garante um registro por semana.

create or replace function public.rh_sync_weekly_commission(p_company uuid default null)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.rh_weekly_payments (
    company_id,
    employee_id,
    beneficiary_key,
    beneficiary_name,
    beneficiary_type,
    week_start,
    week_end,
    commission_amount,
    diaria_days,
    diaria_amount,
    extra_amount,
    discount_amount,
    total_amount,
    status,
    notes,
    updated_at
  )
  select
    o.company_id,
    o.washer_employee_id,
    'lavador:' || o.washer_employee_id::text,
    coalesce(max(e.nome), max(o.washer_name), 'Lavador'),
    'lavador',
    date_trunc('week', (o.fim_at at time zone 'America/Sao_Paulo'))::date,
    (date_trunc('week', (o.fim_at at time zone 'America/Sao_Paulo'))::date + 6),
    round(sum(coalesce(o.washer_commission_amount, 0)), 2),
    0,
    0,
    0,
    0,
    round(sum(coalesce(o.washer_commission_amount, 0)), 2),
    'pendente',
    'Sincronizado das lavagens concluídas (' || count(*) || ' lavagem(ns))',
    now()
  from public.lavajato_orders o
  left join public.employees e on e.id = o.washer_employee_id
  where o.washer_employee_id is not null
    and o.status in ('aguardando_retirada', 'finalizada')
    and o.fim_at is not null
    and coalesce(o.washer_commission_amount, 0) > 0
    and (p_company is null or o.company_id = p_company)
  group by
    o.company_id,
    o.washer_employee_id,
    date_trunc('week', (o.fim_at at time zone 'America/Sao_Paulo'))::date
  on conflict (company_id, beneficiary_key, week_start) do update
    set commission_amount = excluded.commission_amount,
        total_amount = excluded.total_amount,
        beneficiary_name = excluded.beneficiary_name,
        notes = excluded.notes,
        updated_at = now()
    where public.rh_weekly_payments.status = 'pendente';
end;
$$;

create or replace function public.rh_weekly_commission_trigger()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  perform public.rh_sync_weekly_commission(coalesce(new.company_id, old.company_id));
  return null;
end;
$$;

drop trigger if exists trg_rh_weekly_commission_sync on public.lavajato_orders;
create trigger trg_rh_weekly_commission_sync
  after insert or update or delete on public.lavajato_orders
  for each row execute function public.rh_weekly_commission_trigger();

-- Carga inicial de todo o histórico de lavagens concluídas.
select public.rh_sync_weekly_commission();
