-- ============================================================================
-- WashGo Demo Accounts Seed (Customer, Staff, Admin) — Mobile Number Login
-- Run this in Supabase SQL Editor AFTER running supabase/schema.sql.
-- Password for all three demo accounts: Password123!
-- ============================================================================

create extension if not exists "pgcrypto";
alter table public.users add column if not exists phone_verified boolean not null default false;

do $$
declare
  v_customer_id uuid := '11111111-1111-4111-8111-111111111111';
  v_staff_id    uuid := '22222222-2222-4222-8222-222222222222';
  v_admin_id    uuid := '33333333-3333-4333-8333-333333333333';
  v_pw_hash     text := crypt('Password123!', gen_salt('bf'));
begin
  -- 1. Demo Customer (+639170000001 / 09170000001)
  insert into auth.users (
    id, instance_id, aud, role, email, encrypted_password,
    email_confirmed_at, raw_app_meta_data, raw_user_meta_data,
    created_at, updated_at, confirmation_token, recovery_token, email_change_token_new, email_change
  ) values (
    v_customer_id, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated',
    '639170000001@mobile.washgo.app', v_pw_hash, now(),
    '{"provider":"email","providers":["email"]}'::jsonb,
    '{"full_name":"Clara Customer","phone":"+639170000001"}'::jsonb,
    now(), now(), '', '', '', ''
  ) on conflict (id) do update
  set email = excluded.email,
      encrypted_password = excluded.encrypted_password,
      email_confirmed_at = coalesce(auth.users.email_confirmed_at, now()),
      raw_user_meta_data = excluded.raw_user_meta_data,
      updated_at = now();

  insert into auth.identities (
    id, user_id, identity_data, provider, provider_id, last_sign_in_at, created_at, updated_at
  ) values (
    v_customer_id, v_customer_id,
    jsonb_build_object('sub', v_customer_id::text, 'email', '639170000001@mobile.washgo.app'),
    'email', v_customer_id::text, now(), now(), now()
  ) on conflict (id) do update
  set identity_data = excluded.identity_data,
      updated_at = now();

  update public.users
  set role = 'customer',
      email = '639170000001@mobile.washgo.app',
      full_name = 'Clara Customer',
      phone = '+639170000001',
      phone_verified = true,
      address = '123 Bluebird Ave, Apt 4B'
  where id = v_customer_id;

  -- 2. Demo Staff (+639170000002 / 09170000002)
  insert into auth.users (
    id, instance_id, aud, role, email, encrypted_password,
    email_confirmed_at, raw_app_meta_data, raw_user_meta_data,
    created_at, updated_at, confirmation_token, recovery_token, email_change_token_new, email_change
  ) values (
    v_staff_id, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated',
    '639170000002@mobile.washgo.app', v_pw_hash, now(),
    '{"provider":"email","providers":["email"]}'::jsonb,
    '{"full_name":"Sam Staff","phone":"+639170000002"}'::jsonb,
    now(), now(), '', '', '', ''
  ) on conflict (id) do update
  set email = excluded.email,
      encrypted_password = excluded.encrypted_password,
      email_confirmed_at = coalesce(auth.users.email_confirmed_at, now()),
      raw_user_meta_data = excluded.raw_user_meta_data,
      updated_at = now();

  insert into auth.identities (
    id, user_id, identity_data, provider, provider_id, last_sign_in_at, created_at, updated_at
  ) values (
    v_staff_id, v_staff_id,
    jsonb_build_object('sub', v_staff_id::text, 'email', '639170000002@mobile.washgo.app'),
    'email', v_staff_id::text, now(), now(), now()
  ) on conflict (id) do update
  set identity_data = excluded.identity_data,
      updated_at = now();

  update public.users
  set role = 'staff',
      email = '639170000002@mobile.washgo.app',
      full_name = 'Sam Staff',
      phone = '+639170000002',
      phone_verified = true
  where id = v_staff_id;

  -- 3. Demo Admin (+639170000003 / 09170000003)
  insert into auth.users (
    id, instance_id, aud, role, email, encrypted_password,
    email_confirmed_at, raw_app_meta_data, raw_user_meta_data,
    created_at, updated_at, confirmation_token, recovery_token, email_change_token_new, email_change
  ) values (
    v_admin_id, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated',
    '639170000003@mobile.washgo.app', v_pw_hash, now(),
    '{"provider":"email","providers":["email"]}'::jsonb,
    '{"full_name":"Alex Admin","phone":"+639170000003"}'::jsonb,
    now(), now(), '', '', '', ''
  ) on conflict (id) do update
  set email = excluded.email,
      encrypted_password = excluded.encrypted_password,
      email_confirmed_at = coalesce(auth.users.email_confirmed_at, now()),
      raw_user_meta_data = excluded.raw_user_meta_data,
      updated_at = now();

  insert into auth.identities (
    id, user_id, identity_data, provider, provider_id, last_sign_in_at, created_at, updated_at
  ) values (
    v_admin_id, v_admin_id,
    jsonb_build_object('sub', v_admin_id::text, 'email', '639170000003@mobile.washgo.app'),
    'email', v_admin_id::text, now(), now(), now()
  ) on conflict (id) do update
  set identity_data = excluded.identity_data,
      updated_at = now();

  update public.users
  set role = 'admin',
      email = '639170000003@mobile.washgo.app',
      full_name = 'Alex Admin',
      phone = '+639170000003',
      phone_verified = true
  where id = v_admin_id;
end $$;
