-- PROPOSED ONLY. Fresh install or upgrade of the exact original Quotations proposal.
-- Diff any existing catalog against the original proposal before approval.
-- Existing mismatches fail validation where possible. Never repair data implicitly.
-- Requires audited Sales Opportunities (including archived_at) and projects(id, customer_id).
begin;

create sequence if not exists public.quotation_number_seq;
create or replace function public.next_quotation_number()
returns text language sql volatile security invoker set search_path = ''
as $$
  select 'QUO-' || pg_catalog.to_char(current_date, 'YYYY') || '-' ||
         pg_catalog.lpad(n, greatest(6, length(n)), '0')
  from (select pg_catalog.nextval('public.quotation_number_seq'::regclass)::text as n) seq;
$$;
revoke all on function public.next_quotation_number() from public, anon, authenticated;
revoke all on sequence public.quotation_number_seq from public, anon, authenticated;

create table if not exists public.quotations (
 id uuid primary key default gen_random_uuid(), quotation_number text unique not null default public.next_quotation_number(),
 opportunity_id uuid references public.sales_opportunities(id) on delete set null, customer_id uuid not null references public.customers(id) on delete restrict,
 project_id uuid references public.projects(id) on delete set null, title text not null check (btrim(title)<>''), issue_date date not null,
 valid_until date not null check(valid_until>=issue_date), status text not null check(status in('Draft','Sent','Accepted','Rejected','Expired')),
 subtotal numeric(14,2) not null default 0 check(subtotal>=0), tax_rate numeric(7,4) not null default 0 check(tax_rate between 0 and 100),
 tax_amount numeric(14,2) not null default 0 check(tax_amount>=0), grand_total numeric(14,2) not null default 0 check(grand_total>=0), notes text,
 owner_id uuid not null references public.profiles(id) on delete restrict, created_by uuid not null references public.profiles(id) on delete restrict,
 created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create table if not exists public.quotation_line_items (
 id uuid primary key default gen_random_uuid(), quotation_id uuid not null references public.quotations(id) on delete cascade,
 description text not null check(btrim(description)<>''), quantity numeric(14,3) not null check(quantity>0), unit_price numeric(14,2) not null check(unit_price>=0),
 line_total numeric(14,2) not null check(line_total>=0), sort_order integer not null default 0 check(sort_order>=0), created_at timestamptz not null default now()
);
create index if not exists quotations_customer_idx on public.quotations(customer_id); create index if not exists quotations_project_idx on public.quotations(project_id) where project_id is not null;
create index if not exists quotations_owner_idx on public.quotations(owner_id); create index if not exists quotations_status_idx on public.quotations(status); create index if not exists quotations_valid_until_idx on public.quotations(valid_until);
create index if not exists quotation_lines_quotation_idx on public.quotation_line_items(quotation_id,sort_order);
alter table public.quotations enable row level security; alter table public.quotation_line_items enable row level security;

alter table public.quotations
  add column revision uuid not null default gen_random_uuid(),
  add constraint quotations_project_customer_fk
    foreign key (project_id, customer_id) references public.projects(id, customer_id)
    on delete set null (project_id);

-- On a legacy install remove the original project FK to avoid duplicate delete actions.
alter table public.quotations drop constraint if exists quotations_project_id_fkey;
create index quotations_opportunity_idx on public.quotations(opportunity_id)
  where opportunity_id is not null;

-- The ledger outlives quotation deletion so a replay cannot recreate a deleted record.
create table public.quotation_save_requests (
  actor_id uuid not null,
  request_id uuid not null,
  fingerprint bytea not null,
  quotation_id uuid not null,
  primary key (actor_id, request_id)
);
alter table public.quotation_save_requests enable row level security;

create function public.touch_quotation()
returns trigger language plpgsql set search_path = ''
as $$
begin
  new.updated_at := pg_catalog.clock_timestamp();
  new.revision := pg_catalog.gen_random_uuid();
  return new;
end;
$$;
revoke all on function public.touch_quotation() from public, anon, authenticated;
create trigger quotations_touch before update on public.quotations
for each row execute function public.touch_quotation();

-- Retire only the original proposal's policies. Stop if other policies exist.
drop policy if exists "quotation admin all" on public.quotations;
drop policy if exists "quotation sales own select" on public.quotations;
drop policy if exists "quotation sales own insert" on public.quotations;
drop policy if exists "quotation sales own update" on public.quotations;
drop policy if exists "quotation sales own delete" on public.quotations;
drop policy if exists "quotation lines via parent select" on public.quotation_line_items;
drop policy if exists "quotation lines via parent insert" on public.quotation_line_items;
drop policy if exists "quotation lines via parent delete" on public.quotation_line_items;
do $$
begin
  if exists (select 1 from pg_catalog.pg_policies
      where schemaname = 'public' and tablename in ('quotations', 'quotation_line_items')) then
    raise exception 'Review existing quotation policies before proceeding';
  end if;
end;
$$;

-- Only SELECT and DELETE are available outside save_quotation.
create policy quotation_read on public.quotations for select to authenticated
using (
  exists (select 1 from public.profiles p where p.id = (select auth.uid()) and p.is_active is true)
  and exists (select 1 from public.user_roles r where r.user_id = (select auth.uid())
    and (r.role = 'Administrator' or (r.role = 'Sales Executive' and owner_id = r.user_id)))
);

create policy quotation_delete on public.quotations for delete to authenticated
using (
  exists (select 1 from public.profiles p where p.id = (select auth.uid()) and p.is_active is true)
  and exists (select 1 from public.user_roles r where r.user_id = (select auth.uid())
    and (r.role = 'Administrator' or (r.role = 'Sales Executive' and owner_id = r.user_id)))
);

create policy quotation_lines_read on public.quotation_line_items for select to authenticated
using (exists (select 1 from public.quotations q where q.id = quotation_id));

revoke all on public.quotations, public.quotation_line_items, public.quotation_save_requests
  from public, anon, authenticated;
grant select, delete on public.quotations to authenticated;
grant select on public.quotation_line_items to authenticated;

create function public.save_quotation(
  p_id uuid, p_expected_revision uuid, p_request_id uuid, p_payload jsonb
)
returns uuid
language plpgsql volatile security definer set search_path = ''
as $$
declare
  actor uuid := auth.uid();
  admin boolean;
  executive boolean;
  all_customers boolean;
  target uuid := coalesce(p_id, pg_catalog.gen_random_uuid());
  existing public.quotations%rowtype;
  opportunity public.sales_opportunities%rowtype;
  previous public.quotation_save_requests%rowtype;
  fingerprint bytea;
  customer uuid;
  project uuid;
  opportunity_id_in uuid;
  line jsonb;
  quantity_in numeric;
  price_in numeric;
  tax_rate_in numeric;
  subtotal_in numeric := 0;
  tax_in numeric;
  issued date;
  valid_to date;
  title_in text;
  status_in text;
begin
  if actor is null or not exists (
    select 1 from public.profiles p where p.id = actor and p.is_active is true
  ) then
    raise exception using errcode = '42501', message = 'Active profile required';
  end if;

  select coalesce(bool_or(role = 'Administrator'), false),
         coalesce(bool_or(role = 'Sales Executive'), false),
         coalesce(bool_or(role in ('Administrator', 'Project Manager')), false)
  into admin, executive, all_customers
  from public.user_roles where user_id = actor;

  if not (admin or executive) then
    raise exception using errcode = '42501', message = 'Quotation role required';
  end if;

  if p_request_id is null or (p_id is null) <> (p_expected_revision is null)
     or jsonb_typeof(p_payload) is distinct from 'object'
     or pg_column_size(p_payload) > 262144 then
    raise exception using errcode = '22023', message = 'Invalid quotation request';
  end if;

  -- Serialize duplicate request IDs. A failed save rolls back its ledger entry.
  fingerprint := sha256(convert_to(jsonb_build_array(p_id, p_expected_revision, p_payload)::text, 'UTF8'));
  insert into public.quotation_save_requests values (actor, p_request_id, fingerprint, target)
    on conflict (actor_id, request_id) do nothing;

  if not found then
    select * into strict previous from public.quotation_save_requests
      where actor_id = actor and request_id = p_request_id;
    if previous.fingerprint is distinct from fingerprint then
      raise exception using errcode = 'PT409', message = 'Request ID reused with different input';
    end if;
    if not exists (select 1 from public.quotations q
      where q.id = previous.quotation_id and (admin or q.owner_id = actor)) then
      raise exception using errcode = '42501', message = 'Quotation unavailable';
    end if;
    return previous.quotation_id;
  end if;

  if p_id is not null then
    select * into existing from public.quotations q
      where q.id = p_id and (admin or q.owner_id = actor) for update;
    if not found then
      raise exception using errcode = '42501', message = 'Quotation unavailable';
    end if;
    if existing.revision is distinct from p_expected_revision then
      raise exception using errcode = 'PT409', message = 'Quotation changed since it was loaded';
    end if;
  end if;

  if (p_payload - array['customer_id','project_id','opportunity_id','title','notes',
                         'issue_date','valid_until','status','tax_rate','line_items']) <> '{}'::jsonb
     or jsonb_typeof(p_payload->'line_items') is distinct from 'array'
     or jsonb_typeof(p_payload->'tax_rate') is distinct from 'number' then
    raise exception using errcode = '22023', message = 'Invalid quotation fields';
  end if;

  customer := (p_payload->>'customer_id')::uuid;
  project := (p_payload->>'project_id')::uuid;
  opportunity_id_in := (p_payload->>'opportunity_id')::uuid;
  title_in := btrim(p_payload->>'title');
  status_in := p_payload->>'status';
  issued := (p_payload->>'issue_date')::date;
  valid_to := (p_payload->>'valid_until')::date;
  tax_rate_in := (p_payload->>'tax_rate')::numeric;

  if title_in is null or title_in = '' or length(title_in) > 500
     or issued is null or valid_to is null or not isfinite(issued) or not isfinite(valid_to)
     or valid_to < issued or status_in is null
     or status_in not in ('Draft','Sent','Accepted','Rejected','Expired')
     or tax_rate_in < 0 or tax_rate_in > 100 or tax_rate_in <> round(tax_rate_in, 4)
     or jsonb_array_length(p_payload->'line_items') not between 1 and 200 then
    raise exception using errcode = '22023', message = 'Invalid quotation header or line count';
  end if;

  perform 1 from public.customers c where c.id = customer
    and (all_customers or c.created_by = actor) for share;
  if not found then
    raise exception using errcode = '42501', message = 'Customer unavailable';
  end if;

  if project is not null then
    perform 1 from public.projects p where p.id = project and p.customer_id = customer for share;
    if not found then
      raise exception using errcode = '22023', message = 'Project must belong to the customer';
    end if;
  end if;

  if opportunity_id_in is not null then
    select * into opportunity from public.sales_opportunities o
      where o.id = opportunity_id_in and (admin or o.owner_id = actor) for share;
    if not found then
      raise exception using errcode = '42501', message = 'Opportunity unavailable';
    end if;
    if opportunity.customer_id is distinct from customer
       or (project is not null and opportunity.project_id is distinct from project)
       or (opportunity.archived_at is not null
           and existing.opportunity_id is distinct from opportunity_id_in) then
      raise exception using errcode = '22023', message = 'Incompatible or archived opportunity';
    end if;
  end if;

  for line in select value from jsonb_array_elements(p_payload->'line_items') loop
    if jsonb_typeof(line) is distinct from 'object'
       or (line - array['description','quantity','unit_price']) <> '{}'::jsonb
       or jsonb_typeof(line->'description') is distinct from 'string'
       or jsonb_typeof(line->'quantity') is distinct from 'number'
       or jsonb_typeof(line->'unit_price') is distinct from 'number'
       or btrim(line->>'description') = '' or length(line->>'description') > 2000 then
      raise exception using errcode = '22023', message = 'Invalid line item';
    end if;
    quantity_in := (line->>'quantity')::numeric;
    price_in := (line->>'unit_price')::numeric;
    if quantity_in <= 0 or quantity_in >= 100000000000 or quantity_in <> round(quantity_in, 3)
       or price_in < 0 or price_in >= 1000000000000 or price_in <> round(price_in, 2) then
      raise exception using errcode = '22023', message = 'Invalid quantity or unit price precision';
    end if;
    subtotal_in := subtotal_in + round(quantity_in * price_in, 2);
  end loop;

  tax_in := round(subtotal_in * tax_rate_in / 100, 2);
  if subtotal_in + tax_in >= 1000000000000 then
    raise exception using errcode = '22023', message = 'Quotation amount exceeds the supported limit';
  end if;

  if p_id is null then
    insert into public.quotations (
      id, opportunity_id, customer_id, project_id, title, issue_date, valid_until,
      status, subtotal, tax_rate, tax_amount, grand_total, notes, owner_id, created_by
    ) values (
      target, opportunity_id_in, customer, project, title_in, issued, valid_to,
      status_in, subtotal_in, tax_rate_in, tax_in, subtotal_in + tax_in, p_payload->>'notes', actor, actor
    );
  else
    update public.quotations set opportunity_id = opportunity_id_in, customer_id = customer,
      project_id = project, title = title_in, issue_date = issued, valid_until = valid_to,
      status = status_in, subtotal = subtotal_in, tax_rate = tax_rate_in, tax_amount = tax_in,
      grand_total = subtotal_in + tax_in, notes = p_payload->>'notes' where id = target;
    delete from public.quotation_line_items where quotation_id = target;
  end if;

  insert into public.quotation_line_items (quotation_id, description, quantity, unit_price, line_total, sort_order)
    select target, btrim(item->>'description'), (item->>'quantity')::numeric,
      (item->>'unit_price')::numeric,
      round((item->>'quantity')::numeric * (item->>'unit_price')::numeric, 2),
      (position - 1)::integer
    from jsonb_array_elements(p_payload->'line_items') with ordinality as lines(item, position);
  return target;
end;
$$;

revoke all on function public.save_quotation(uuid, uuid, uuid, jsonb) from public, anon, authenticated;
grant execute on function public.save_quotation(uuid, uuid, uuid, jsonb) to authenticated;

commit;
