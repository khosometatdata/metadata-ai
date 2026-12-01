-- MetaForge AI production database baseline
-- This migration is the schema baseline for fresh Supabase projects.
-- Security policies and client-role grants are applied in 002_production_security.sql.

create extension if not exists pgcrypto;

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null default '',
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
  start_date timestamptz not null default now(),
  expiry_date timestamptz,
  assigned_by uuid references auth.users(id) on delete set null,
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
  filename text not null,
  title text,
  keywords jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now()
);

create table if not exists public.payments (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  plan_id text not null references public.plans(id),
  amount numeric(10,2) not null default 0,
  currency text not null default 'USD',
  method text not null default 'manual',
  payment_reference text,
  proof_url text,
  status text not null default 'pending' check (status in ('pending','approved','rejected')),
  admin_note text,
  reviewed_by uuid references auth.users(id) on delete set null,
  reviewed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.user_settings (
  user_id uuid primary key references auth.users(id) on delete cascade,
  theme text not null default 'light',
  language text not null default 'English',
  default_keyword_count integer not null default 25,
  notifications boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.app_data (
  id uuid primary key default gen_random_uuid(),
  key text not null,
  value jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

create table if not exists public.admin_notes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  note text not null,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);

insert into public.plans (
  id, name, price_monthly, daily_limit, batch_limit, history_limit, features
)
values
(
  'free', 'Free', 0, 10, 3, 25,
  '["3 images per batch","10 daily generation credits","Up to 50 keywords & 100-char title","Basic metadata generation","CSV & TXT export"]'::jsonb
),
(
  'pro', 'Pro', 19, 200, 25, 500,
  '["25 images per batch","200 daily generation credits","Full batch processing & retry","30-day generation history","CSV & TXT export","Priority support"]'::jsonb
),
(
  'premium', 'Premium', 49, 1000, 100, 5000,
  '["100 images per batch","1,000 daily generation credits","Full batch processing & retry","Unlimited history (local cap 5,000)","CSV & TXT export","Priority support"]'::jsonb
)
on conflict (id) do update set
  name = excluded.name,
  price_monthly = excluded.price_monthly,
  daily_limit = excluded.daily_limit,
  batch_limit = excluded.batch_limit,
  history_limit = excluded.history_limit,
  features = excluded.features,
  updated_at = now();

create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

do $$
declare
  t text;
begin
  foreach t in array array[
    'profiles',
    'plans',
    'subscriptions',
    'usage',
    'payments',
    'user_settings',
    'app_data'
  ] loop
    execute format(
      'drop trigger if exists set_updated_at on public.%I',
      t
    );
    execute format(
      'create trigger set_updated_at before update on public.%I for each row execute function public.set_updated_at()',
      t
    );
  end loop;
end
$$;

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (
    id,
    full_name,
    email,
    role,
    status
  )
  values (
    new.id,
    coalesce(
      new.raw_user_meta_data->>'full_name',
      new.raw_user_meta_data->>'name',
      ''
    ),
    new.email,
    'customer',
    'active'
  )
  on conflict (id) do update
  set
    email = excluded.email,
    full_name = excluded.full_name,
    updated_at = now();

  insert into public.user_settings (user_id)
  values (new.id)
  on conflict (user_id) do nothing;

  insert into public.usage (user_id)
  values (new.id)
  on conflict (user_id) do nothing;

  insert into public.subscriptions (
    user_id,
    plan_id,
    status,
    start_date,
    assigned_by
  )
  select
    new.id,
    p.id,
    'active',
    now(),
    null
  from public.plans p
  where p.id = 'free'
    and not exists (
      select 1
      from public.subscriptions s
      where s.user_id = new.id
    );

  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;

create trigger on_auth_user_created
after insert on auth.users
for each row
execute function public.handle_new_user();

create index if not exists subscriptions_user_id_idx
  on public.subscriptions(user_id);

create index if not exists history_user_created_idx
  on public.generation_history(user_id, created_at desc);

create index if not exists payments_user_created_idx
  on public.payments(user_id, created_at desc);

create index if not exists payments_status_idx
  on public.payments(status);

create index if not exists admin_notes_user_id_idx
  on public.admin_notes(user_id);
