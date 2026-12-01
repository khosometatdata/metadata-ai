-- MetaForge AI production database foundation
-- Run this entire file once in Supabase SQL Editor.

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
  price_monthly numeric(12,2) not null default 0,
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
  status text not null default 'active' check (status in ('active','pending','expired','cancelled')),
  start_date timestamptz not null default now(),
  expiry_date timestamptz,
  assigned_by uuid references auth.users(id),
  payment_reference text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index if not exists subscriptions_one_active_per_user
on public.subscriptions(user_id)
where status = 'active';

create table if not exists public.user_settings (
  user_id uuid primary key references auth.users(id) on delete cascade,
  theme text not null default 'light',
  language text not null default 'English',
  default_keyword_count integer not null default 25,
  notifications boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.gemini_keys (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  label text not null default 'primary',
  api_key text not null,
  selected_model text,
  connection_status text not null default 'untested',
  health_status text not null default 'unknown',
  last_tested_at timestamptz,
  last_error text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique(user_id, label)
);

create table if not exists public.generation_history (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  filename text not null,
  title text,
  keywords jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists generation_history_user_created_idx
on public.generation_history(user_id, created_at desc);

create table if not exists public.usage_daily (
  user_id uuid not null references auth.users(id) on delete cascade,
  usage_date date not null default current_date,
  images_processed integer not null default 0,
  metadata_generated integer not null default 0,
  batches_completed integer not null default 0,
  primary key(user_id, usage_date)
);

create table if not exists public.usage_totals (
  user_id uuid primary key references auth.users(id) on delete cascade,
  total_images_processed integer not null default 0,
  total_metadata_generated integer not null default 0,
  batches_completed integer not null default 0,
  updated_at timestamptz not null default now()
);

create table if not exists public.payments (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  plan_id text not null references public.plans(id),
  amount numeric(12,2) not null,
  currency text not null default 'USD',
  method text not null default 'manual',
  payment_reference text,
  proof_url text,
  status text not null default 'pending' check (status in ('pending','approved','rejected')),
  admin_note text,
  reviewed_by uuid references auth.users(id),
  reviewed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists payments_status_created_idx
on public.payments(status, created_at desc);

create table if not exists public.gemini_models (
  id text primary key,
  enabled boolean not null default true,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.admin_notes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  note text not null,
  created_by uuid references auth.users(id),
  created_at timestamptz not null default now()
);

insert into public.plans (id,name,price_monthly,daily_limit,batch_limit,history_limit,features)
values
('free','Free',0,10,3,25,'["3 images per batch","10 daily generation credits","Up to 50 keywords & 100-char title","Basic metadata generation","CSV & TXT export"]'),
('pro','Pro',19,200,25,500,'["25 images per batch","200 daily generation credits","Full batch processing & retry","30-day generation history","CSV & TXT export","Priority support"]'),
('premium','Premium',49,1000,100,5000,'["100 images per batch","1,000 daily generation credits","Full batch processing & retry","Unlimited history","CSV & TXT export","Priority support"]')
on conflict (id) do update set
  name=excluded.name,
  price_monthly=excluded.price_monthly,
  daily_limit=excluded.daily_limit,
  batch_limit=excluded.batch_limit,
  history_limit=excluded.history_limit,
  features=excluded.features;

insert into public.gemini_models (id, enabled, sort_order)
values
('gemini-3.8-flash',true,1),
('gemini-3.6-flash',true,2),
('gemini-3.1-pro-preview',true,3),
('gemini-3.5-flash-lite',true,4),
('gemini-2.5-flash',true,5)
on conflict (id) do nothing;

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer set search_path = public
as $$
begin
  insert into public.profiles (id, full_name, email)
  values (
    new.id,
    coalesce(new.raw_user_meta_data->>'full_name',''),
    new.email
  )
  on conflict (id) do nothing;

  insert into public.user_settings (user_id)
  values (new.id)
  on conflict (user_id) do nothing;

  insert into public.usage_totals (user_id)
  values (new.id)
  on conflict (user_id) do nothing;

  insert into public.subscriptions (user_id, plan_id, status)
  values (new.id, 'free', 'active')
  on conflict do nothing;

  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
after insert on auth.users
for each row execute procedure public.handle_new_user();

alter table public.profiles enable row level security;
alter table public.plans enable row level security;
alter table public.subscriptions enable row level security;
alter table public.user_settings enable row level security;
alter table public.gemini_keys enable row level security;
alter table public.generation_history enable row level security;
alter table public.usage_daily enable row level security;
alter table public.usage_totals enable row level security;
alter table public.payments enable row level security;
alter table public.gemini_models enable row level security;
alter table public.admin_notes enable row level security;

drop policy if exists profiles_select_own on public.profiles;
create policy profiles_select_own on public.profiles for select using (auth.uid() = id);

drop policy if exists profiles_update_own on public.profiles;
create policy profiles_update_own on public.profiles for update using (auth.uid() = id) with check (auth.uid() = id);

drop policy if exists plans_select_authenticated on public.plans;
create policy plans_select_authenticated on public.plans for select to authenticated using (true);

drop policy if exists subscriptions_select_own on public.subscriptions;
create policy subscriptions_select_own on public.subscriptions for select using (auth.uid() = user_id);

drop policy if exists user_settings_select_own on public.user_settings;
create policy user_settings_select_own on public.user_settings for select using (auth.uid() = user_id);

drop policy if exists user_settings_insert_own on public.user_settings;
create policy user_settings_insert_own on public.user_settings for insert with check (auth.uid() = user_id);

drop policy if exists user_settings_update_own on public.user_settings;
create policy user_settings_update_own on public.user_settings for update using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists gemini_keys_own on public.gemini_keys;
create policy gemini_keys_own on public.gemini_keys for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists history_own on public.generation_history;
create policy history_own on public.generation_history for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists usage_daily_own on public.usage_daily;
create policy usage_daily_own on public.usage_daily for select using (auth.uid() = user_id);

drop policy if exists usage_totals_own on public.usage_totals;
create policy usage_totals_own on public.usage_totals for select using (auth.uid() = user_id);

drop policy if exists payments_own on public.payments;
create policy payments_own on public.payments for select using (auth.uid() = user_id);
create policy payments_insert_own on public.payments for insert with check (auth.uid() = user_id);

drop policy if exists gemini_models_select_authenticated on public.gemini_models;
create policy gemini_models_select_authenticated on public.gemini_models for select to authenticated using (true);

drop policy if exists admin_profiles_select on public.profiles;
create policy admin_profiles_select on public.profiles for select using (
  auth.uid() = id or exists (
    select 1 from public.profiles p where p.id = auth.uid() and p.role = 'admin'
  )
);

drop policy if exists admin_subscriptions_all on public.subscriptions;
create policy admin_subscriptions_all on public.subscriptions for all using (
  auth.uid() = user_id or exists (
    select 1 from public.profiles p where p.id = auth.uid() and p.role = 'admin'
  )
) with check (
  auth.uid() = user_id or exists (
    select 1 from public.profiles p where p.id = auth.uid() and p.role = 'admin'
  )
);

drop policy if exists admin_payments_all on public.payments;
create policy admin_payments_all on public.payments for all using (
  auth.uid() = user_id or exists (
    select 1 from public.profiles p where p.id = auth.uid() and p.role = 'admin'
  )
) with check (
  auth.uid() = user_id or exists (
    select 1 from public.profiles p where p.id = auth.uid() and p.role = 'admin'
  )
);

drop policy if exists admin_usage_daily on public.usage_daily;
create policy admin_usage_daily on public.usage_daily for select using (
  auth.uid() = user_id or exists (
    select 1 from public.profiles p where p.id = auth.uid() and p.role = 'admin'
  )
);

drop policy if exists admin_usage_totals on public.usage_totals;
create policy admin_usage_totals on public.usage_totals for select using (
  auth.uid() = user_id or exists (
    select 1 from public.profiles p where p.id = auth.uid() and p.role = 'admin'
  )
);

drop policy if exists admin_notes_all on public.admin_notes;
create policy admin_notes_all on public.admin_notes for all using (
  exists (select 1 from public.profiles p where p.id = auth.uid() and p.role = 'admin')
) with check (
  exists (select 1 from public.profiles p where p.id = auth.uid() and p.role = 'admin')
);

-- Never expose Gemini API secrets from a server/service key in the browser.
-- The gemini_keys table is intentionally protected by RLS; we will later move
-- Gemini calls behind a Cloudflare Worker for stronger production security.
