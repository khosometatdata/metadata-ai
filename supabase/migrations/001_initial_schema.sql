-- MetaForge AI production foundation
-- Run this entire file in Supabase SQL Editor.
-- Creates the cloud database used by the existing MVP.

create extension if not exists pgcrypto;

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text,
  email text,
  role text not null default 'customer' check (role in ('customer','admin')),
  status text not null default 'active' check (status in ('active','suspended')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.plans (
  id text primary key,
  name text not null,
  price_monthly numeric(10,2) not null default 0,
  daily_limit integer not null default 10,
  batch_limit integer not null default 3,
  history_limit integer not null default 25,
  features jsonb not null default '[]'::jsonb,
  enabled boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  plan_id text not null references public.plans(id),
  status text not null default 'active' check (status in ('active','pending','expired','cancelled','suspended')),
  start_date timestamptz,
  expiry_date timestamptz,
  daily_limit integer,
  batch_limit integer,
  assigned_by text,
  payment_reference text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.usage (
  user_id uuid primary key references auth.users(id) on delete cascade,
  total_images_processed integer not null default 0,
  total_metadata_generated integer not null default 0,
  batches_completed integer not null default 0,
  daily jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

create table if not exists public.generation_history (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  filename text,
  title text,
  keywords jsonb not null default '[]'::jsonb,
  thumb_key text,
  created_at timestamptz not null default now()
);

create table if not exists public.payments (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  plan_id text not null references public.plans(id),
  plan_name text,
  amount numeric(10,2) not null default 0,
  currency text not null default 'USD',
  method text,
  status text not null default 'pending' check (status in ('pending','approved','rejected')),
  mode text not null default 'manual',
  payment_reference text,
  proof_url text,
  admin_note text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.user_settings (
  user_id uuid primary key references auth.users(id) on delete cascade,
  theme text not null default 'light',
  language text not null default 'English',
  default_keyword_count integer not null default 25,
  notifications boolean not null default true,
  primary_key_state jsonb not null default '{}'::jsonb,
  secondary_key_state jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.app_data (
  id uuid not null references auth.users(id) on delete cascade,
  key text not null,
  value jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now(),
  primary key (id, key)
);

create table if not exists public.admin_notes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  note text not null,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);

-- Seed the plans from the existing MVP configuration.
insert into public.plans (id,name,price_monthly,daily_limit,batch_limit,history_limit,features)
values
('free','Free',0,10,3,25,'["3 images per batch","10 daily generation credits","Up to 50 keywords & 100-char title","Basic metadata generation","CSV & TXT export"]'::jsonb),
('pro','Pro',19,200,25,500,'["25 images per batch","200 daily generation credits","Full batch processing & retry","30-day generation history","CSV & TXT export","Priority support"]'::jsonb),
('premium','Premium',49,1000,100,5000,'["100 images per batch","1,000 daily generation credits","Full batch processing & retry","Unlimited history (local cap 5,000)","CSV & TXT export","Priority support"]'::jsonb)
on conflict (id) do update set
  name=excluded.name,
  price_monthly=excluded.price_monthly,
  daily_limit=excluded.daily_limit,
  batch_limit=excluded.batch_limit,
  history_limit=excluded.history_limit,
  features=excluded.features,
  updated_at=now();

-- Automatically create the cloud profile/settings/usage record after signup.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer set search_path = public
as $$
begin
  insert into public.profiles (id, full_name, email)
  values (
    new.id,
    coalesce(new.raw_user_meta_data->>'full_name', new.raw_user_meta_data->>'name'),
    new.email
  )
  on conflict (id) do nothing;

  insert into public.user_settings (user_id)
  values (new.id)
  on conflict (user_id) do nothing;

  insert into public.usage (user_id)
  values (new.id)
  on conflict (user_id) do nothing;

  insert into public.subscriptions (
    user_id, plan_id, status, start_date, daily_limit, batch_limit, assigned_by
  )
  select new.id, id, 'active', now(), daily_limit, batch_limit, 'system'
  from public.plans where id='free'
  on conflict do nothing;

  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
after insert on auth.users
for each row execute procedure public.handle_new_user();

-- Keep updated_at current.
create or replace function public.set_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

do $$
declare t text;
begin
  foreach t in array array['profiles','plans','subscriptions','usage','payments','user_settings','app_data'] loop
    execute format('drop trigger if exists set_updated_at on public.%I', t);
    execute format('create trigger set_updated_at before update on public.%I for each row execute procedure public.set_updated_at()', t);
  end loop;
end $$;

-- Admin helper. Only a user's own profile or an existing admin can read/update
-- protected records through the policies below.
create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.profiles
    where id = auth.uid() and role = 'admin' and status = 'active'
  );
$$;

alter table public.profiles enable row level security;
alter table public.plans enable row level security;
alter table public.subscriptions enable row level security;
alter table public.usage enable row level security;
alter table public.generation_history enable row level security;
alter table public.payments enable row level security;
alter table public.user_settings enable row level security;
alter table public.app_data enable row level security;
alter table public.admin_notes enable row level security;

-- Profiles
drop policy if exists "profiles_select_own_or_admin" on public.profiles;
create policy "profiles_select_own_or_admin" on public.profiles for select
using (auth.uid() = id or public.is_admin());

drop policy if exists "profiles_insert_own" on public.profiles;
create policy "profiles_insert_own" on public.profiles for insert
with check (auth.uid() = id);

drop policy if exists "profiles_update_own_or_admin" on public.profiles;
create policy "profiles_update_own_or_admin" on public.profiles for update
using (auth.uid() = id or public.is_admin())
with check (auth.uid() = id or public.is_admin());

-- Plans: customers can read enabled plans; admins manage all.
drop policy if exists "plans_select_enabled_or_admin" on public.plans;
create policy "plans_select_enabled_or_admin" on public.plans for select
using (enabled = true or public.is_admin());

drop policy if exists "plans_admin_insert" on public.plans;
create policy "plans_admin_insert" on public.plans for insert
with check (public.is_admin());

drop policy if exists "plans_admin_update" on public.plans;
create policy "plans_admin_update" on public.plans for update
using (public.is_admin()) with check (public.is_admin());

drop policy if exists "plans_admin_delete" on public.plans;
create policy "plans_admin_delete" on public.plans for delete
using (public.is_admin());

-- User-owned records; admins can manage them.
drop policy if exists "subscriptions_select_own_or_admin" on public.subscriptions;
create policy "subscriptions_select_own_or_admin" on public.subscriptions for select
using (auth.uid() = user_id or public.is_admin());

drop policy if exists "subscriptions_insert_own_or_admin" on public.subscriptions;
create policy "subscriptions_insert_own_or_admin" on public.subscriptions for insert
with check (auth.uid() = user_id or public.is_admin());

drop policy if exists "subscriptions_update_admin" on public.subscriptions;
create policy "subscriptions_update_admin" on public.subscriptions for update
using (public.is_admin()) with check (public.is_admin());

drop policy if exists "usage_select_own_or_admin" on public.usage;
create policy "usage_select_own_or_admin" on public.usage for select
using (auth.uid() = user_id or public.is_admin());

drop policy if exists "usage_insert_own_or_admin" on public.usage;
create policy "usage_insert_own_or_admin" on public.usage for insert
with check (auth.uid() = user_id or public.is_admin());

drop policy if exists "usage_update_own_or_admin" on public.usage;
create policy "usage_update_own_or_admin" on public.usage for update
using (auth.uid() = user_id or public.is_admin())
with check (auth.uid() = user_id or public.is_admin());

drop policy if exists "history_select_own_or_admin" on public.generation_history;
create policy "history_select_own_or_admin" on public.generation_history for select
using (auth.uid() = user_id or public.is_admin());

drop policy if exists "history_insert_own" on public.generation_history;
create policy "history_insert_own" on public.generation_history for insert
with check (auth.uid() = user_id);

drop policy if exists "history_delete_own_or_admin" on public.generation_history;
create policy "history_delete_own_or_admin" on public.generation_history for delete
using (auth.uid() = user_id or public.is_admin());

drop policy if exists "payments_select_own_or_admin" on public.payments;
create policy "payments_select_own_or_admin" on public.payments for select
using (auth.uid() = user_id or public.is_admin());

drop policy if exists "payments_insert_own" on public.payments;
create policy "payments_insert_own" on public.payments for insert
with check (auth.uid() = user_id);

drop policy if exists "payments_update_admin" on public.payments;
create policy "payments_update_admin" on public.payments for update
using (public.is_admin()) with check (public.is_admin());

drop policy if exists "settings_select_own_or_admin" on public.user_settings;
create policy "settings_select_own_or_admin" on public.user_settings for select
using (auth.uid() = user_id or public.is_admin());

drop policy if exists "settings_insert_own" on public.user_settings;
create policy "settings_insert_own" on public.user_settings for insert
with check (auth.uid() = user_id);

drop policy if exists "settings_update_own_or_admin" on public.user_settings;
create policy "settings_update_own_or_admin" on public.user_settings for update
using (auth.uid() = user_id or public.is_admin())
with check (auth.uid() = user_id or public.is_admin());

drop policy if exists "app_data_own_or_admin" on public.app_data;
create policy "app_data_own_or_admin" on public.app_data for all
using (auth.uid() = id or public.is_admin())
with check (auth.uid() = id or public.is_admin());

drop policy if exists "admin_notes_admin" on public.admin_notes;
create policy "admin_notes_admin" on public.admin_notes for all
using (public.is_admin()) with check (public.is_admin());

-- Useful indexes.
create index if not exists subscriptions_user_id_idx on public.subscriptions(user_id);
create index if not exists history_user_created_idx on public.generation_history(user_id, created_at desc);
create index if not exists payments_user_created_idx on public.payments(user_id, created_at desc);
create index if not exists payments_status_idx on public.payments(status);
create index if not exists admin_notes_user_id_idx on public.admin_notes(user_id);
