-- PROPOSED MIGRATION ONLY. Review and approve before applying to any environment.
-- This file has not been executed by the application or by this implementation task.

create sequence if not exists public.sales_opportunity_number_seq;

create or replace function public.next_sales_opportunity_number()
returns text
language sql
security definer
set search_path = public, pg_temp
as $$
  select 'OPP-' || to_char(current_date, 'YYYY') || '-' || lpad(nextval('public.sales_opportunity_number_seq')::text, 6, '0');
$$;

revoke all on function public.next_sales_opportunity_number() from public;
grant execute on function public.next_sales_opportunity_number() to authenticated;

create table public.sales_opportunities (
  id uuid primary key default gen_random_uuid(),
  opportunity_number text unique not null default public.next_sales_opportunity_number(),
  customer_id uuid not null references public.customers(id) on update cascade on delete restrict,
  project_id uuid references public.projects(id) on update cascade on delete set null,
  title text not null constraint sales_opportunities_title_not_blank check (btrim(title) <> ''),
  description text,
  stage text not null constraint sales_opportunities_stage_check check (stage in ('Lead', 'Qualified', 'Proposal', 'Negotiation', 'Won', 'Lost')),
  estimated_value numeric(14,2) not null default 0 constraint sales_opportunities_value_nonnegative check (estimated_value >= 0),
  probability smallint not null default 0 constraint sales_opportunities_probability_range check (probability between 0 and 100),
  expected_close_date date,
  owner_id uuid not null references public.profiles(id) on update cascade on delete restrict,
  created_by uuid not null references public.profiles(id) on update cascade on delete restrict,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index sales_opportunities_customer_id_idx on public.sales_opportunities (customer_id);
create index sales_opportunities_project_id_idx on public.sales_opportunities (project_id) where project_id is not null;
create index sales_opportunities_owner_id_idx on public.sales_opportunities (owner_id);
create index sales_opportunities_stage_idx on public.sales_opportunities (stage);
create index sales_opportunities_expected_close_date_idx on public.sales_opportunities (expected_close_date) where expected_close_date is not null;
create index sales_opportunities_created_at_idx on public.sales_opportunities (created_at desc);

create or replace function public.set_sales_opportunity_updated_at()
returns trigger
language plpgsql
set search_path = public, pg_temp
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create trigger sales_opportunities_set_updated_at
before update on public.sales_opportunities
for each row execute function public.set_sales_opportunity_updated_at();

alter table public.sales_opportunities enable row level security;

create policy "Administrators can read all sales opportunities"
on public.sales_opportunities for select to authenticated
using (exists (select 1 from public.user_roles ur where ur.user_id = auth.uid() and ur.role = 'Administrator'));

create policy "Sales Executives can read their sales opportunities"
on public.sales_opportunities for select to authenticated
using (owner_id = auth.uid() and exists (select 1 from public.user_roles ur where ur.user_id = auth.uid() and ur.role = 'Sales Executive'));

create policy "Administrators can create sales opportunities"
on public.sales_opportunities for insert to authenticated
with check (exists (select 1 from public.user_roles ur where ur.user_id = auth.uid() and ur.role = 'Administrator'));

create policy "Sales Executives can create their sales opportunities"
on public.sales_opportunities for insert to authenticated
with check (owner_id = auth.uid() and created_by = auth.uid() and exists (select 1 from public.user_roles ur where ur.user_id = auth.uid() and ur.role = 'Sales Executive'));

create policy "Administrators can update all sales opportunities"
on public.sales_opportunities for update to authenticated
using (exists (select 1 from public.user_roles ur where ur.user_id = auth.uid() and ur.role = 'Administrator'))
with check (exists (select 1 from public.user_roles ur where ur.user_id = auth.uid() and ur.role = 'Administrator'));

create policy "Sales Executives can update their sales opportunities"
on public.sales_opportunities for update to authenticated
using (owner_id = auth.uid() and exists (select 1 from public.user_roles ur where ur.user_id = auth.uid() and ur.role = 'Sales Executive'))
with check (owner_id = auth.uid() and created_by = auth.uid() and exists (select 1 from public.user_roles ur where ur.user_id = auth.uid() and ur.role = 'Sales Executive'));

create policy "Administrators can delete all sales opportunities"
on public.sales_opportunities for delete to authenticated
using (exists (select 1 from public.user_roles ur where ur.user_id = auth.uid() and ur.role = 'Administrator'));

create policy "Sales Executives can delete their sales opportunities"
on public.sales_opportunities for delete to authenticated
using (owner_id = auth.uid() and exists (select 1 from public.user_roles ur where ur.user_id = auth.uid() and ur.role = 'Sales Executive'));

grant select, insert, update, delete on public.sales_opportunities to authenticated;
