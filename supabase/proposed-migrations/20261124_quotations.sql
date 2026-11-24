-- PROPOSED ONLY. Not applied. Depends on public.sales_opportunities.
create sequence if not exists public.quotation_number_seq;
create or replace function public.next_quotation_number() returns text language sql security definer set search_path=public,pg_temp as $$ select 'QUO-' || to_char(current_date,'YYYY') || '-' || lpad(nextval('public.quotation_number_seq')::text,6,'0') $$;
revoke all on function public.next_quotation_number() from public; grant execute on function public.next_quotation_number() to authenticated;

create table public.quotations (
 id uuid primary key default gen_random_uuid(), quotation_number text unique not null default public.next_quotation_number(),
 opportunity_id uuid references public.sales_opportunities(id) on delete set null, customer_id uuid not null references public.customers(id) on delete restrict,
 project_id uuid references public.projects(id) on delete set null, title text not null check (btrim(title)<>''), issue_date date not null,
 valid_until date not null check(valid_until>=issue_date), status text not null check(status in('Draft','Sent','Accepted','Rejected','Expired')),
 subtotal numeric(14,2) not null default 0 check(subtotal>=0), tax_rate numeric(7,4) not null default 0 check(tax_rate between 0 and 100),
 tax_amount numeric(14,2) not null default 0 check(tax_amount>=0), grand_total numeric(14,2) not null default 0 check(grand_total>=0), notes text,
 owner_id uuid not null references public.profiles(id) on delete restrict, created_by uuid not null references public.profiles(id) on delete restrict,
 created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create table public.quotation_line_items (
 id uuid primary key default gen_random_uuid(), quotation_id uuid not null references public.quotations(id) on delete cascade,
 description text not null check(btrim(description)<>''), quantity numeric(14,3) not null check(quantity>0), unit_price numeric(14,2) not null check(unit_price>=0),
 line_total numeric(14,2) not null check(line_total>=0), sort_order integer not null default 0 check(sort_order>=0), created_at timestamptz not null default now()
);
create index quotations_customer_idx on public.quotations(customer_id); create index quotations_project_idx on public.quotations(project_id) where project_id is not null;
create index quotations_owner_idx on public.quotations(owner_id); create index quotations_status_idx on public.quotations(status); create index quotations_valid_until_idx on public.quotations(valid_until);
create index quotation_lines_quotation_idx on public.quotation_line_items(quotation_id,sort_order);
alter table public.quotations enable row level security; alter table public.quotation_line_items enable row level security;
create policy "quotation admin all" on public.quotations for all to authenticated using(exists(select 1 from public.user_roles r where r.user_id=auth.uid() and r.role='Administrator')) with check(exists(select 1 from public.user_roles r where r.user_id=auth.uid() and r.role='Administrator'));
create policy "quotation sales own select" on public.quotations for select to authenticated using(owner_id=auth.uid() and exists(select 1 from public.user_roles r where r.user_id=auth.uid() and r.role='Sales Executive'));
create policy "quotation sales own insert" on public.quotations for insert to authenticated with check(owner_id=auth.uid() and created_by=auth.uid() and exists(select 1 from public.user_roles r where r.user_id=auth.uid() and r.role='Sales Executive'));
create policy "quotation sales own update" on public.quotations for update to authenticated using(owner_id=auth.uid()) with check(owner_id=auth.uid() and created_by=auth.uid());
create policy "quotation sales own delete" on public.quotations for delete to authenticated using(owner_id=auth.uid() and exists(select 1 from public.user_roles r where r.user_id=auth.uid() and r.role='Sales Executive'));
create policy "quotation lines via parent select" on public.quotation_line_items for select to authenticated using(exists(select 1 from public.quotations q where q.id=quotation_id));
create policy "quotation lines via parent insert" on public.quotation_line_items for insert to authenticated with check(exists(select 1 from public.quotations q where q.id=quotation_id and (q.owner_id=auth.uid() or exists(select 1 from public.user_roles r where r.user_id=auth.uid() and r.role='Administrator'))));
create policy "quotation lines via parent delete" on public.quotation_line_items for delete to authenticated using(exists(select 1 from public.quotations q where q.id=quotation_id and (q.owner_id=auth.uid() or exists(select 1 from public.user_roles r where r.user_id=auth.uid() and r.role='Administrator'))));
grant select,insert,update,delete on public.quotations,public.quotation_line_items to authenticated;
