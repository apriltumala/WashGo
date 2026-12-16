-- ============================================================================
-- WashGo Database Schema, Triggers, Realtime, and Row Level Security (RLS)
-- Run this in your Supabase SQL Editor (Dashboard -> SQL Editor -> New Query)
-- ============================================================================

-- Extensions
create extension if not exists "pgcrypto";

-- Sequence for human-readable order codes (WG-1001, WG-1002, ...)
create sequence if not exists public.booking_order_seq start 1001;

-- ============================================================================
-- 1. TABLES
-- ============================================================================

create table if not exists public.users (
  id uuid primary key references auth.users(id) on delete cascade,
  email text unique not null,
  full_name text not null default '',
  phone text,
  phone_verified boolean not null default false,
  address text,
  role text not null default 'customer' check (role in ('customer', 'staff', 'admin')),
  expo_push_token text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.users add column if not exists phone_verified boolean not null default false;
create unique index if not exists idx_users_phone_unique on public.users(phone) where phone is not null;

create table if not exists public.otp_codes (
  id uuid primary key default gen_random_uuid(),
  phone text not null,
  code_hash text not null,
  expires_at timestamptz not null,
  verified_at timestamptz,
  attempts integer not null default 0,
  created_at timestamptz not null default now()
);

create index if not exists idx_otp_codes_phone_created on public.otp_codes(phone, created_at desc);

create table if not exists public.services (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  description text not null default '',
  category text not null default 'wash_fold' check (category in ('wash_fold', 'dry_clean', 'ironing', 'express', 'specialty')),
  pricing_unit text not null default 'kg' check (pricing_unit in ('kg', 'item', 'load')),
  price_per_unit numeric(10, 2) not null check (price_per_unit >= 0),
  estimated_hours integer not null default 24 check (estimated_hours > 0),
  turnaround_days integer not null default 1 check (turnaround_days >= 1),
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.services add column if not exists turnaround_days integer not null default 1;
do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conrelid = 'public.services'::regclass
      and contype = 'c'
      and pg_get_constraintdef(oid) like '%turnaround_days%'
  ) then
    alter table public.services add constraint services_turnaround_days_check check (turnaround_days >= 1);
  end if;
end $$;

create table if not exists public.bookings (
  id uuid primary key default gen_random_uuid(),
  order_code text unique not null default ('WG-' || nextval('public.booking_order_seq')::text),
  customer_id uuid not null references public.users(id) on delete cascade,
  service_id uuid not null references public.services(id) on delete restrict,
  service_name text not null,
  unit_price numeric(10, 2) not null check (unit_price >= 0),
  pricing_unit text not null,
  quantity numeric(10, 2) not null check (quantity > 0),
  total_price numeric(10, 2) not null check (total_price >= 0),
  fulfillment_type text not null check (fulfillment_type in ('pickup', 'dropoff')),
  scheduled_at timestamptz not null,
  ready_at timestamptz,
  pickup_address text,
  payment_method text not null default 'Cash at Store',
  payment_status text not null default 'Unpaid' check (payment_status in ('Unpaid', 'Paid', 'Refunded')),
  notes text,
  status text not null default 'Pending' check (status in ('Pending', 'In Progress', 'Partially Picked Up', 'Partially Delivered', 'Washing', 'Drying', 'Ready', 'Completed', 'Cancelled')),
  assigned_staff_id uuid references public.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.bookings add column if not exists ready_at timestamptz;
alter table public.bookings add column if not exists payment_method text not null default 'Cash at Store';
alter table public.bookings add column if not exists payment_status text not null default 'Unpaid';

do $$
declare
  c_name text;
begin
  for c_name in
    select conname from pg_constraint
    where conrelid = 'public.bookings'::regclass
      and contype = 'c'
      and pg_get_constraintdef(oid) like '%status%'
      and pg_get_constraintdef(oid) not like '%payment_status%'
  loop
    execute format('alter table public.bookings drop constraint %I', c_name);
  end loop;

  alter table public.bookings add constraint bookings_status_check
    check (status in ('Pending', 'In Progress', 'Partially Picked Up', 'Partially Delivered', 'Washing', 'Drying', 'Ready', 'Completed', 'Cancelled'));

  if not exists (
    select 1 from pg_constraint
    where conrelid = 'public.bookings'::regclass
      and contype = 'c'
      and pg_get_constraintdef(oid) like '%payment_status%'
  ) then
    alter table public.bookings add constraint bookings_payment_status_check
      check (payment_status in ('Unpaid', 'Paid', 'Refunded'));
  end if;
end $$;

create table if not exists public.order_items (
  id uuid primary key default gen_random_uuid(),
  booking_id uuid not null references public.bookings(id) on delete cascade,
  service_id uuid not null references public.services(id) on delete restrict,
  service_name text not null,
  pricing_unit text not null,
  quantity numeric(10, 2) not null check (quantity > 0),
  unit_price numeric(10, 2) not null check (unit_price >= 0),
  line_total numeric(10, 2) not null check (line_total >= 0),
  turnaround_days integer not null default 1 check (turnaround_days >= 1),
  estimated_delivery_date date not null,
  status text not null default 'Pending' check (status in ('Pending', 'Received', 'Processing', 'Ready for Pickup', 'Picked Up', 'Picked up', 'Ready', 'Out for delivery', 'Delivered', 'Cancelled')),
  delivered_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_order_items_booking_created on public.order_items(booking_id, created_at asc);
create index if not exists idx_order_items_status on public.order_items(status);

create table if not exists public.order_status (
  id uuid primary key default gen_random_uuid(),
  booking_id uuid not null references public.bookings(id) on delete cascade,
  status text not null check (status in ('Pending', 'In Progress', 'Partially Picked Up', 'Partially Delivered', 'Received', 'Processing', 'Ready for Pickup', 'Picked Up', 'Picked up', 'Out for delivery', 'Delivered', 'Washing', 'Drying', 'Ready', 'Completed', 'Cancelled')),
  note text,
  changed_by uuid references public.users(id) on delete set null,
  created_at timestamptz not null default now()
);

do $$
declare
  c_name text;
begin
  for c_name in
    select conname from pg_constraint
    where conrelid = 'public.order_status'::regclass
      and contype = 'c'
      and pg_get_constraintdef(oid) like '%status%'
  loop
    execute format('alter table public.order_status drop constraint %I', c_name);
  end loop;

  alter table public.order_status add constraint order_status_status_check
    check (status in ('Pending', 'In Progress', 'Partially Picked Up', 'Partially Delivered', 'Received', 'Processing', 'Ready for Pickup', 'Picked Up', 'Picked up', 'Out for delivery', 'Delivered', 'Washing', 'Drying', 'Ready', 'Completed', 'Cancelled'));
end $$;

create table if not exists public.reviews (
  id uuid primary key default gen_random_uuid(),
  booking_id uuid unique not null references public.bookings(id) on delete cascade,
  customer_id uuid not null references public.users(id) on delete cascade,
  service_id uuid not null references public.services(id) on delete cascade,
  rating integer not null check (rating >= 1 and rating <= 5),
  comment text,
  created_at timestamptz not null default now()
);

create table if not exists public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users(id) on delete cascade,
  booking_id uuid references public.bookings(id) on delete cascade,
  title text not null,
  body text not null,
  is_read boolean not null default false,
  created_at timestamptz not null default now()
);

-- Daily aggregated reports view (last 14 days, excluding Cancelled from revenue)
create or replace view public.reports
with (security_invoker = true) as
select
  date_trunc('day', created_at)::date as report_date,
  count(*)::integer as total_orders,
  count(*) filter (where status = 'Completed')::integer as completed_orders,
  count(*) filter (where status = 'Cancelled')::integer as cancelled_orders,
  coalesce(sum(total_price) filter (where status <> 'Cancelled'), 0)::numeric(10, 2) as total_revenue
from public.bookings
where created_at >= (current_date - interval '13 days')
group by date_trunc('day', created_at)::date
order by report_date asc;

-- Indexes
create index if not exists idx_bookings_customer_id on public.bookings(customer_id);
create index if not exists idx_bookings_status on public.bookings(status);
create index if not exists idx_bookings_scheduled_at on public.bookings(scheduled_at);
create index if not exists idx_bookings_created_at on public.bookings(created_at);
create index if not exists idx_order_status_booking_id on public.order_status(booking_id);
create index if not exists idx_notifications_user_id on public.notifications(user_id, created_at desc);

-- ============================================================================
-- 2. HELPER FUNCTIONS & TRIGGERS
-- ============================================================================

-- Safe role lookup without triggering RLS recursion
create or replace function public.current_user_role()
returns text
language sql
security definer
stable
set search_path = public
as $$
  select role from public.users where id = auth.uid();
$$;

-- Updated_at timestamp helper
create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists trg_users_updated_at on public.users;
create trigger trg_users_updated_at
  before update on public.users
  for each row execute function public.set_updated_at();

drop trigger if exists trg_services_updated_at on public.services;
create trigger trg_services_updated_at
  before update on public.services
  for each row execute function public.set_updated_at();

drop trigger if exists trg_bookings_updated_at on public.bookings;
create trigger trg_bookings_updated_at
  before update on public.bookings
  for each row execute function public.set_updated_at();

drop trigger if exists trg_order_items_updated_at on public.order_items;
create trigger trg_order_items_updated_at
  before update on public.order_items
  for each row execute function public.set_updated_at();

-- Automatically create public.users profile when a user registers via Supabase Auth
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public, auth, extensions
as $$
declare
  v_phone text := nullif(trim(coalesce(new.raw_user_meta_data->>'phone', '')), '');
  v_verified boolean := false;
begin
  if v_phone is not null then
    select exists (
      select 1 from public.otp_codes
      where phone = v_phone
        and verified_at is not null
        and verified_at >= (now() - interval '15 minutes')
    ) into v_verified;

    if v_verified then
      update auth.users
      set email_confirmed_at = coalesce(email_confirmed_at, now())
      where id = new.id;
    end if;
  end if;

  insert into public.users (id, email, full_name, phone, phone_verified, role)
  values (
    new.id,
    coalesce(new.email, ''),
    coalesce(new.raw_user_meta_data->>'full_name', split_part(coalesce(new.email, 'User'), '@', 1)),
    v_phone,
    v_verified,
    'customer'
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- Prevent non-admins from changing user roles
create or replace function public.prevent_non_admin_role_change()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.role is distinct from old.role and public.current_user_role() <> 'admin' then
    raise exception 'Only admins can change user roles.';
  end if;
  return new;
end;
$$;

drop trigger if exists trg_prevent_non_admin_role_change on public.users;
create trigger trg_prevent_non_admin_role_change
  before update on public.users
  for each row execute function public.prevent_non_admin_role_change();

-- Server-side price snapshot & validation on booking insert
create or replace function public.prepare_booking_before_insert()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  svc public.services%rowtype;
begin
  select * into svc from public.services where id = new.service_id and is_active = true;
  if not found then
    raise exception 'Selected laundry service is unavailable.';
  end if;

  new.service_name := svc.name;
  new.unit_price := svc.price_per_unit;
  new.pricing_unit := svc.pricing_unit;
  new.total_price := round((svc.price_per_unit * new.quantity)::numeric, 2);
  new.status := 'Pending';
  return new;
end;
$$;

drop trigger if exists trg_prepare_booking_before_insert on public.bookings;
create trigger trg_prepare_booking_before_insert
  before insert on public.bookings
  for each row execute function public.prepare_booking_before_insert();

-- Enforce valid order status transitions (derived two-level statuses + legacy fallback)
create or replace function public.validate_booking_status_transition()
returns trigger
language plpgsql
as $$
begin
  if new.status is not distinct from old.status then
    return new;
  end if;

  if new.status in ('Pending', 'In Progress', 'Partially Picked Up', 'Partially Delivered', 'Completed', 'Cancelled') then
    return new;
  elsif old.status = 'Pending' and new.status in ('Washing', 'Cancelled') then
    return new;
  elsif old.status = 'Washing' and new.status = 'Drying' then
    return new;
  elsif old.status = 'Drying' and new.status = 'Ready' then
    return new;
  elsif old.status = 'Ready' and new.status = 'Completed' then
    return new;
  else
    raise exception 'Invalid status transition from % to %', old.status, new.status;
  end if;
end;
$$;

-- Snapshot service price & turnaround_days on order_items insert, and calculate estimated_delivery_date
create or replace function public.prepare_order_item_before_insert()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  svc public.services%rowtype;
  parent_booking public.bookings%rowtype;
  v_turnaround integer;
begin
  select * into svc from public.services where id = new.service_id and is_active = true;
  if not found then
    raise exception 'Selected laundry service is unavailable.';
  end if;

  select * into parent_booking from public.bookings where id = new.booking_id;
  if not found then
    raise exception 'Parent booking not found.';
  end if;

  v_turnaround := coalesce(svc.turnaround_days, greatest(1, ceil(svc.estimated_hours / 24.0)::integer));

  new.service_name := svc.name;
  new.unit_price := svc.price_per_unit;
  new.pricing_unit := svc.pricing_unit;
  new.line_total := round((svc.price_per_unit * new.quantity)::numeric, 2);
  new.turnaround_days := v_turnaround;
  new.estimated_delivery_date := ((parent_booking.scheduled_at at time zone 'Asia/Manila')::date + v_turnaround);
  new.status := 'Pending';
  new.delivered_at := null;
  return new;
end;
$$;

drop trigger if exists trg_prepare_order_item_before_insert on public.order_items;
create trigger trg_prepare_order_item_before_insert
  before insert on public.order_items
  for each row execute function public.prepare_order_item_before_insert();

-- Enforce item status progression (Store Pickup):
-- Pending -> Received | Cancelled
-- Received -> Processing
-- Processing -> Ready for Pickup
-- Ready for Pickup -> Picked Up
create or replace function public.validate_order_item_status_transition()
returns trigger
language plpgsql
as $$
begin
  if new.status is not distinct from old.status then
    return new;
  end if;

  if old.status = 'Pending' and new.status in ('Received', 'Picked up', 'Cancelled') then
    null;
  elsif old.status in ('Received', 'Picked up') and new.status = 'Processing' then
    null;
  elsif old.status = 'Processing' and new.status in ('Ready for Pickup', 'Ready') then
    null;
  elsif old.status in ('Ready for Pickup', 'Ready', 'Out for delivery') and new.status in ('Picked Up', 'Delivered') then
    null;
  else
    raise exception 'Invalid item status transition from % to %', old.status, new.status;
  end if;

  if new.status in ('Picked Up', 'Delivered') then
    new.delivered_at := coalesce(new.delivered_at, now());
  end if;

  return new;
end;
$$;

drop trigger if exists trg_validate_order_item_status_transition on public.order_items;
create trigger trg_validate_order_item_status_transition
  before update of status on public.order_items
  for each row execute function public.validate_order_item_status_transition();

-- Derive parent booking status, total_price, and service_name summary from order_items
create or replace function public.sync_booking_from_order_items(p_booking_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_total_count integer;
  v_cancelled_count integer;
  v_active_count integer;
  v_pending_count integer;
  v_delivered_count integer;
  v_derived_status text;
  v_total_price numeric(10, 2);
  v_first_name text;
  v_second_name text;
  v_summary_name text;
begin
  select
    count(*)::integer,
    count(*) filter (where status = 'Cancelled')::integer,
    count(*) filter (where status <> 'Cancelled')::integer,
    count(*) filter (where status = 'Pending')::integer,
    count(*) filter (where status in ('Picked Up', 'Delivered'))::integer
  into v_total_count, v_cancelled_count, v_active_count, v_pending_count, v_delivered_count
  from public.order_items
  where booking_id = p_booking_id;

  if v_total_count = 0 then
    return;
  end if;

  if v_cancelled_count = v_total_count then
    v_derived_status := 'Cancelled';
    select coalesce(sum(line_total), 0)::numeric(10, 2)
    into v_total_price
    from public.order_items
    where booking_id = p_booking_id;
  elsif v_pending_count = v_active_count then
    v_derived_status := 'Pending';
    select coalesce(sum(line_total), 0)::numeric(10, 2)
    into v_total_price
    from public.order_items
    where booking_id = p_booking_id and status <> 'Cancelled';
  elsif v_delivered_count = v_active_count then
    v_derived_status := 'Completed';
    select coalesce(sum(line_total), 0)::numeric(10, 2)
    into v_total_price
    from public.order_items
    where booking_id = p_booking_id and status <> 'Cancelled';
  elsif v_delivered_count > 0 then
    v_derived_status := 'Partially Picked Up';
    select coalesce(sum(line_total), 0)::numeric(10, 2)
    into v_total_price
    from public.order_items
    where booking_id = p_booking_id and status <> 'Cancelled';
  else
    v_derived_status := 'In Progress';
    select coalesce(sum(line_total), 0)::numeric(10, 2)
    into v_total_price
    from public.order_items
    where booking_id = p_booking_id and status <> 'Cancelled';
  end if;

  select service_name into v_first_name
  from public.order_items
  where booking_id = p_booking_id
  order by created_at asc
  limit 1;

  if v_total_count = 1 then
    v_summary_name := coalesce(v_first_name, 'Laundry Service');
  elsif v_total_count = 2 then
    select service_name into v_second_name
    from public.order_items
    where booking_id = p_booking_id
    order by created_at asc
    offset 1 limit 1;
    v_summary_name := coalesce(v_first_name, 'Laundry') || ' & ' || coalesce(v_second_name, 'Service');
  else
    v_summary_name := coalesce(v_first_name, 'Laundry') || ' + ' || (v_total_count - 1)::text || ' more';
  end if;

  update public.bookings
  set status = v_derived_status,
      total_price = v_total_price,
      service_name = v_summary_name
  where id = p_booking_id;
end;
$$;

-- Log per-item status changes and send per-item customer notifications
create or replace function public.log_order_item_status_and_notify()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  parent_booking public.bookings%rowtype;
  notif_title text;
  notif_body text;
begin
  perform public.sync_booking_from_order_items(new.booking_id);

  if tg_op = 'UPDATE' and new.status is distinct from old.status then
    select * into parent_booking from public.bookings where id = new.booking_id;
    if found then
      insert into public.order_status (booking_id, status, note, changed_by)
      values (new.booking_id, new.status, new.service_name || ': ' || new.status, auth.uid());

      notif_title := new.service_name || ' • ' || new.status || ' (' || parent_booking.order_code || ')';
      notif_body := case new.status
        when 'Received' then 'Your ' || lower(new.service_name) || ' has been received at the shop.'
        when 'Picked up' then 'Your ' || lower(new.service_name) || ' has been received at the shop.'
        when 'Processing' then 'Your ' || lower(new.service_name) || ' is now being processed.'
        when 'Ready for Pickup' then 'Your ' || lower(new.service_name) || ' is ready for pickup at the shop!'
        when 'Ready' then 'Your ' || lower(new.service_name) || ' is ready for pickup at the shop!'
        when 'Picked Up' then 'Your ' || lower(new.service_name) || ' has been picked up.'
        when 'Delivered' then 'Your ' || lower(new.service_name) || ' has been picked up.'
        when 'Cancelled' then 'Your ' || lower(new.service_name) || ' item has been cancelled.'
        else 'Your ' || lower(new.service_name) || ' is now ' || lower(new.status) || '.'
      end;

      insert into public.notifications (user_id, booking_id, title, body)
      values (parent_booking.customer_id, new.booking_id, notif_title, notif_body);
    end if;
  end if;

  return new;
end;
$$;

drop trigger if exists trg_log_order_item_status_and_notify on public.order_items;
create trigger trg_log_order_item_status_and_notify
  after insert or update of status on public.order_items
  for each row execute function public.log_order_item_status_and_notify();

drop trigger if exists trg_validate_booking_status_transition on public.bookings;
create trigger trg_validate_booking_status_transition
  before update of status on public.bookings
  for each row execute function public.validate_booking_status_transition();

-- Log order_status history and create an in-app notification on booking create or status change
create or replace function public.log_booking_status_and_notify()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  notif_title text;
  notif_body text;
begin
  if tg_op = 'INSERT' then
    insert into public.order_status (booking_id, status, note, changed_by)
    values (new.id, new.status, 'Booking submitted', new.customer_id);

    insert into public.notifications (user_id, booking_id, title, body)
    values (
      new.customer_id,
      new.id,
      'Booking Confirmed (' || new.order_code || ')',
      'Your ' || new.service_name || ' order is Pending.'
    );
    return new;
  elsif tg_op = 'UPDATE' and new.status is distinct from old.status then
    insert into public.order_status (booking_id, status, note, changed_by)
    values (new.id, new.status, 'Status updated to ' || new.status, auth.uid());

    notif_title := 'Order ' || new.order_code || ' is ' || new.status;
    notif_body := case new.status
      when 'Washing' then 'Your laundry is now being washed.'
      when 'Drying' then 'Your laundry has moved to the drying stage.'
      when 'Ready' then
        case
          when new.ready_at is not null then
            'Great news! Your laundry is ready. You can get your laundry on ' ||
            to_char(new.ready_at at time zone 'Asia/Manila', 'Mon DD, YYYY "at" HH12:MI AM') || '.'
          else 'Great news! Your laundry is ready for pickup.'
        end
      when 'Completed' then 'Your order is completed. Tap to rate & review your experience!'
      when 'Cancelled' then 'Your pending order has been cancelled.'
      else 'Your order status changed to ' || new.status || '.'
    end;

    insert into public.notifications (user_id, booking_id, title, body)
    values (new.customer_id, new.id, notif_title, notif_body);
    return new;
  elsif tg_op = 'UPDATE' and new.scheduled_at is distinct from old.scheduled_at then
    insert into public.notifications (user_id, booking_id, title, body)
    values (
      new.customer_id,
      new.id,
      'Pickup Schedule Updated (' || new.order_code || ')',
      'Your laundry pickup is now scheduled on ' ||
        to_char(new.scheduled_at at time zone 'Asia/Manila', 'Mon DD, YYYY "at" HH12:MI AM') || '.'
    );
    return new;
  elsif tg_op = 'UPDATE' and new.ready_at is distinct from old.ready_at and new.ready_at is not null then
    insert into public.notifications (user_id, booking_id, title, body)
    values (
      new.customer_id,
      new.id,
      'Laundry Claim Schedule (' || new.order_code || ')',
      'You can get your laundry on ' ||
        to_char(new.ready_at at time zone 'Asia/Manila', 'Mon DD, YYYY "at" HH12:MI AM') || '.'
    );
    return new;
  end if;
  return new;
end;
$$;

drop trigger if exists trg_log_booking_status_and_notify on public.bookings;
create trigger trg_log_booking_status_and_notify
  after insert or update of status, scheduled_at, ready_at on public.bookings
  for each row execute function public.log_booking_status_and_notify();

-- RPC for Admin 14-day reports (returns all 14 days including days with 0 orders)
create or replace function public.get_14_day_reports()
returns table (
  report_date date,
  total_orders integer,
  completed_orders integer,
  cancelled_orders integer,
  total_revenue numeric
)
language plpgsql
security definer
set search_path = public
as $$
begin
  if public.current_user_role() <> 'admin' then
    raise exception 'Access denied: admin role required.';
  end if;

  return query
  with days as (
    select generate_series(current_date - interval '13 days', current_date, interval '1 day')::date as d
  )
  select
    days.d as report_date,
    coalesce(count(b.id), 0)::integer as total_orders,
    coalesce(count(b.id) filter (where b.status = 'Completed'), 0)::integer as completed_orders,
    coalesce(count(b.id) filter (where b.status = 'Cancelled'), 0)::integer as cancelled_orders,
    coalesce(sum(b.total_price) filter (where b.status <> 'Cancelled'), 0)::numeric(10, 2) as total_revenue
  from days
  left join public.bookings b
    on date_trunc('day', b.created_at)::date = days.d
  group by days.d
  order by days.d asc;
end;
$$;

-- RPC for Admin to delete customer or staff accounts (removes from auth.users & cascades)
create or replace function public.admin_delete_user(target_user_id uuid)
returns void
language plpgsql
security definer
set search_path = public, auth
as $$
declare
  target_role text;
begin
  if public.current_user_role() <> 'admin' then
    raise exception 'Access denied: admin role required.';
  end if;

  if target_user_id = auth.uid() then
    raise exception 'You cannot delete your own admin account.';
  end if;

  select role into target_role from public.users where id = target_user_id;
  if not found then
    raise exception 'User not found.';
  end if;

  if target_role not in ('customer', 'staff') then
    raise exception 'Only customer and staff accounts can be deleted.';
  end if;

  delete from auth.users where id = target_user_id;
end;
$$;

-- RPC to generate and store a 6-digit OTP code for mobile registration (valid 10 mins)
create or replace function public.request_phone_otp(p_phone text)
returns text
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_clean text := trim(coalesce(p_phone, ''));
  v_last_sent timestamptz;
  v_code text;
begin
  if v_clean = '' or v_clean !~ '^\+[1-9][0-9]{9,14}$' then
    raise exception 'Please enter a valid mobile number.';
  end if;

  if exists (select 1 from public.users where phone = v_clean) then
    raise exception 'An account with this mobile number already exists.';
  end if;

  select created_at into v_last_sent
  from public.otp_codes
  where phone = v_clean
  order by created_at desc
  limit 1;

  if v_last_sent is not null and v_last_sent > (now() - interval '45 seconds') then
    raise exception 'Please wait 45 seconds before requesting another OTP.';
  end if;

  v_code := lpad((floor(random() * 1000000))::integer::text, 6, '0');

  insert into public.otp_codes (phone, code_hash, expires_at)
  values (
    v_clean,
    encode(digest(v_code, 'sha256'), 'hex'),
    now() + interval '10 minutes'
  );

  return v_code;
end;
$$;

-- RPC to verify a 6-digit OTP code before creating the account
create or replace function public.verify_phone_otp(p_phone text, p_code text)
returns boolean
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_clean text := trim(coalesce(p_phone, ''));
  v_otp public.otp_codes%rowtype;
begin
  select * into v_otp
  from public.otp_codes
  where phone = v_clean
    and verified_at is null
    and expires_at > now()
  order by created_at desc
  limit 1;

  if not found then
    raise exception 'OTP code expired or not found. Please request a new code.';
  end if;

  if v_otp.attempts >= 5 then
    raise exception 'Too many failed attempts. Please request a new OTP code.';
  end if;

  update public.otp_codes
  set attempts = attempts + 1
  where id = v_otp.id;

  if v_otp.code_hash <> encode(digest(trim(coalesce(p_code, '')), 'sha256'), 'hex') then
    raise exception 'Invalid OTP code.';
  end if;

  update public.otp_codes
  set verified_at = now()
  where id = v_otp.id;

  return true;
end;
$$;

-- ============================================================================
-- 3. ROW LEVEL SECURITY (RLS)
-- ============================================================================

alter table public.users enable row level security;
alter table public.services enable row level security;
alter table public.bookings enable row level security;
alter table public.order_items enable row level security;
alter table public.order_status enable row level security;
alter table public.reviews enable row level security;
alter table public.notifications enable row level security;
alter table public.otp_codes enable row level security;

-- Base privileges for Supabase API roles (RLS policies enforce row-level rules)
grant usage on schema public to anon, authenticated;

grant select, update on public.users to authenticated;
grant select, insert, update, delete on public.services to authenticated;
grant select, insert, update on public.bookings to authenticated;
grant select, insert, update on public.order_items to authenticated;
grant select, insert on public.order_status to authenticated;
grant select, insert on public.reviews to authenticated;
grant select, update on public.notifications to authenticated;
grant select on public.reports to authenticated;

grant usage, select on sequence public.booking_order_seq to authenticated;
grant execute on function public.current_user_role() to authenticated;
grant execute on function public.get_14_day_reports() to authenticated;
grant execute on function public.admin_delete_user(uuid) to authenticated;
revoke all on function public.request_phone_otp(text) from public, anon, authenticated;
grant execute on function public.request_phone_otp(text) to service_role;
grant execute on function public.verify_phone_otp(text, text) to anon, authenticated;

-- USERS policies
drop policy if exists "users_select_own_or_staff_or_admin" on public.users;
create policy "users_select_own_or_staff_or_admin"
  on public.users for select
  to authenticated
  using (
    id = auth.uid()
    or public.current_user_role() = 'admin'
    or (public.current_user_role() = 'staff' and role = 'customer')
  );

drop policy if exists "users_update_own_or_admin" on public.users;
create policy "users_update_own_or_admin"
  on public.users for update
  to authenticated
  using (
    id = auth.uid()
    or public.current_user_role() = 'admin'
  )
  with check (
    id = auth.uid()
    or public.current_user_role() = 'admin'
  );

-- SERVICES policies
drop policy if exists "services_select_authenticated" on public.services;
create policy "services_select_authenticated"
  on public.services for select
  to authenticated
  using (
    is_active = true
    or public.current_user_role() = 'admin'
  );

drop policy if exists "services_insert_admin_only" on public.services;
create policy "services_insert_admin_only"
  on public.services for insert
  to authenticated
  with check (public.current_user_role() = 'admin');

drop policy if exists "services_update_admin_only" on public.services;
create policy "services_update_admin_only"
  on public.services for update
  to authenticated
  using (public.current_user_role() = 'admin')
  with check (public.current_user_role() = 'admin');

drop policy if exists "services_delete_admin_only" on public.services;
create policy "services_delete_admin_only"
  on public.services for delete
  to authenticated
  using (public.current_user_role() = 'admin');

-- BOOKINGS policies
-- Customer: own bookings only; Staff: all bookings (read + update); Admin: all bookings (read-only)
drop policy if exists "bookings_select_by_role" on public.bookings;
create policy "bookings_select_by_role"
  on public.bookings for select
  to authenticated
  using (
    customer_id = auth.uid()
    or public.current_user_role() in ('staff', 'admin')
  );

drop policy if exists "bookings_insert_customer_only" on public.bookings;
create policy "bookings_insert_customer_only"
  on public.bookings for insert
  to authenticated
  with check (
    public.current_user_role() = 'customer'
    and customer_id = auth.uid()
  );

drop policy if exists "bookings_update_staff_only" on public.bookings;
create policy "bookings_update_staff_only"
  on public.bookings for update
  to authenticated
  using (public.current_user_role() = 'staff')
  with check (public.current_user_role() = 'staff');

-- ORDER_ITEMS policies
drop policy if exists "order_items_select_by_role" on public.order_items;
create policy "order_items_select_by_role"
  on public.order_items for select
  to authenticated
  using (
    public.current_user_role() in ('staff', 'admin')
    or exists (
      select 1 from public.bookings b
      where b.id = order_items.booking_id
        and b.customer_id = auth.uid()
    )
  );

drop policy if exists "order_items_insert_customer_own_booking" on public.order_items;
create policy "order_items_insert_customer_own_booking"
  on public.order_items for insert
  to authenticated
  with check (
    public.current_user_role() = 'customer'
    and exists (
      select 1 from public.bookings b
      where b.id = order_items.booking_id
        and b.customer_id = auth.uid()
    )
  );

drop policy if exists "order_items_update_staff_only" on public.order_items;
create policy "order_items_update_staff_only"
  on public.order_items for update
  to authenticated
  using (public.current_user_role() = 'staff')
  with check (public.current_user_role() = 'staff');

-- ORDER_STATUS policies
drop policy if exists "order_status_select_by_role" on public.order_status;
create policy "order_status_select_by_role"
  on public.order_status for select
  to authenticated
  using (
    public.current_user_role() in ('staff', 'admin')
    or exists (
      select 1 from public.bookings b
      where b.id = order_status.booking_id
        and b.customer_id = auth.uid()
    )
  );

drop policy if exists "order_status_insert_staff_only" on public.order_status;
create policy "order_status_insert_staff_only"
  on public.order_status for insert
  to authenticated
  with check (public.current_user_role() = 'staff');

-- REVIEWS policies
drop policy if exists "reviews_select_authenticated" on public.reviews;
create policy "reviews_select_authenticated"
  on public.reviews for select
  to authenticated
  using (true);

drop policy if exists "reviews_insert_customer_completed_booking" on public.reviews;
create policy "reviews_insert_customer_completed_booking"
  on public.reviews for insert
  to authenticated
  with check (
    public.current_user_role() = 'customer'
    and customer_id = auth.uid()
    and exists (
      select 1 from public.bookings b
      where b.id = reviews.booking_id
        and b.customer_id = auth.uid()
        and b.status = 'Completed'
    )
  );

-- NOTIFICATIONS policies
drop policy if exists "notifications_select_own" on public.notifications;
create policy "notifications_select_own"
  on public.notifications for select
  to authenticated
  using (user_id = auth.uid());

drop policy if exists "notifications_update_own" on public.notifications;
create policy "notifications_update_own"
  on public.notifications for update
  to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

-- ============================================================================
-- 4. REALTIME PUBLICATION
-- ============================================================================

do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'bookings'
  ) then
    alter publication supabase_realtime add table public.bookings;
  end if;

  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'order_items'
  ) then
    alter publication supabase_realtime add table public.order_items;
  end if;

  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'order_status'
  ) then
    alter publication supabase_realtime add table public.order_status;
  end if;

  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'notifications'
  ) then
    alter publication supabase_realtime add table public.notifications;
  end if;

  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'reviews'
  ) then
    alter publication supabase_realtime add table public.reviews;
  end if;
end $$;

-- ============================================================================
-- 5. SEED LAUNDRY SERVICES
-- ============================================================================

insert into public.services (name, description, category, pricing_unit, price_per_unit, estimated_hours, turnaround_days, is_active)
select v.name, v.description, v.category, v.pricing_unit, v.price_per_unit, v.estimated_hours, v.turnaround_days, v.is_active
from (
  values
    ('Wash & Fold', 'Everyday clothes washed with gentle detergent, tumble-dried, and neatly folded.', 'wash_fold', 'kg', 65.00, 24, 1, true),
    ('Express Wash & Fold', 'Same-day wash, dry, and fold service for urgent laundry loads.', 'express', 'kg', 95.00, 6, 1, true),
    ('Dry Cleaning', 'Delicate solvent cleaning for suits, dresses, coats, and formal wear.', 'dry_clean', 'item', 250.00, 72, 3, true),
    ('Steam & Ironing', 'Crisp steam pressing on hangers or folded, ready to wear.', 'ironing', 'item', 45.00, 18, 1, true),
    ('Comforter & Bedding', 'Deep-clean wash and sanitize for duvets, comforters, and heavy blankets.', 'specialty', 'load', 350.00, 120, 5, true)
) as v(name, description, category, pricing_unit, price_per_unit, estimated_hours, turnaround_days, is_active)
where not exists (
  select 1 from public.services s where s.name = v.name
);

-- Update existing seeded services turnaround_days if still at default 1
update public.services
set turnaround_days = case name
  when 'Dry Cleaning' then 3
  when 'Comforter & Bedding' then 5
  else greatest(1, ceil(estimated_hours / 24.0)::integer)
end
where turnaround_days = 1
  and (name in ('Dry Cleaning', 'Comforter & Bedding') or estimated_hours > 24);

-- Backfill order_items for existing bookings that do not have items yet
insert into public.order_items (
  booking_id,
  service_id,
  service_name,
  pricing_unit,
  quantity,
  unit_price,
  line_total,
  turnaround_days,
  estimated_delivery_date,
  status,
  delivered_at,
  created_at
)
select
  b.id,
  b.service_id,
  b.service_name,
  b.pricing_unit,
  b.quantity,
  b.unit_price,
  b.total_price,
  coalesce(s.turnaround_days, 1),
  ((b.scheduled_at at time zone 'Asia/Manila')::date + coalesce(s.turnaround_days, 1)),
  case b.status
    when 'Washing' then 'Processing'
    when 'Drying' then 'Processing'
    when 'Completed' then 'Picked Up'
    when 'Ready' then 'Ready for Pickup'
    when 'Cancelled' then 'Cancelled'
    else 'Pending'
  end,
  case when b.status = 'Completed' then coalesce(b.updated_at, b.created_at) else null end,
  b.created_at
from public.bookings b
join public.services s on s.id = b.service_id
where not exists (
  select 1 from public.order_items oi where oi.booking_id = b.id
);
