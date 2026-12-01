-- MetaForge AI production security
-- Apply after 001_initial_schema.sql.
-- RLS is the row-level security boundary; grants provide only the
-- operations required by the client/admin application.

create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.profiles
    where id = auth.uid()
      and role = 'admin'
      and status = 'active'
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

-- Remove older/duplicate policies when this migration is applied
-- to an existing database.

drop policy if exists "admin_profiles_select" on public.profiles;
drop policy if exists "profiles_select_own" on public.profiles;
drop policy if exists "profiles_select_own_or_admin" on public.profiles;
drop policy if exists "profiles_insert_own" on public.profiles;
drop policy if exists "profiles_update_own" on public.profiles;
drop policy if exists "profiles_update_own_or_admin" on public.profiles;

create policy "profiles_select_own_or_admin"
on public.profiles
for select
to authenticated
using (auth.uid() = id or is_admin());

create policy "profiles_insert_own"
on public.profiles
for insert
to authenticated
with check (auth.uid() = id);

create policy "profiles_update_own_or_admin"
on public.profiles
for update
to authenticated
using (auth.uid() = id or is_admin())
with check (auth.uid() = id or is_admin());

-- Plans

drop policy if exists "plans_select_authenticated" on public.plans;
drop policy if exists "plans_select_enabled_or_admin" on public.plans;
drop policy if exists "plans_admin_insert" on public.plans;
drop policy if exists "plans_admin_update" on public.plans;
drop policy if exists "plans_admin_delete" on public.plans;

create policy "plans_select_enabled_or_admin"
on public.plans
for select
to authenticated
using (enabled = true or is_admin());

create policy "plans_admin_insert"
on public.plans
for insert
to authenticated
with check (is_admin());

create policy "plans_admin_update"
on public.plans
for update
to authenticated
using (is_admin())
with check (is_admin());

create policy "plans_admin_delete"
on public.plans
for delete
to authenticated
using (is_admin());

-- Subscriptions

drop policy if exists "admin_subscriptions_all" on public.subscriptions;
drop policy if exists "subscriptions_insert_own_or_admin" on public.subscriptions;
drop policy if exists "subscriptions_select_own" on public.subscriptions;
drop policy if exists "subscriptions_select_own_or_admin" on public.subscriptions;
drop policy if exists "subscriptions_update_admin" on public.subscriptions;
drop policy if exists "subscriptions_delete_admin" on public.subscriptions;

create policy "subscriptions_select_own_or_admin"
on public.subscriptions
for select
to authenticated
using (auth.uid() = user_id or is_admin());

create policy "subscriptions_insert_admin"
on public.subscriptions
for insert
to authenticated
with check (is_admin());

create policy "subscriptions_update_admin"
on public.subscriptions
for update
to authenticated
using (is_admin())
with check (is_admin());

create policy "subscriptions_delete_admin"
on public.subscriptions
for delete
to authenticated
using (is_admin());

-- Usage

drop policy if exists "usage_insert_own_or_admin" on public.usage;
drop policy if exists "usage_select_own_or_admin" on public.usage;
drop policy if exists "usage_update_own_or_admin" on public.usage;
drop policy if exists "usage_insert_admin" on public.usage;
drop policy if exists "usage_update_admin" on public.usage;

create policy "usage_select_own_or_admin"
on public.usage
for select
to authenticated
using (auth.uid() = user_id or is_admin());

create policy "usage_insert_admin"
on public.usage
for insert
to authenticated
with check (is_admin());

create policy "usage_update_admin"
on public.usage
for update
to authenticated
using (is_admin())
with check (is_admin());

-- Generation history

drop policy if exists "history_own" on public.generation_history;
drop policy if exists "history_insert_own" on public.generation_history;
drop policy if exists "history_select_own_or_admin" on public.generation_history;
drop policy if exists "history_delete_own_or_admin" on public.generation_history;

create policy "history_select_own_or_admin"
on public.generation_history
for select
to authenticated
using (auth.uid() = user_id or is_admin());

create policy "history_insert_own"
on public.generation_history
for insert
to authenticated
with check (auth.uid() = user_id);

create policy "history_delete_own_or_admin"
on public.generation_history
for delete
to authenticated
using (auth.uid() = user_id or is_admin());

-- Payments

drop policy if exists "admin_payments_all" on public.payments;
drop policy if exists "payments_own" on public.payments;
drop policy if exists "payments_insert_own" on public.payments;
drop policy if exists "payments_select_own_or_admin" on public.payments;
drop policy if exists "payments_update_admin" on public.payments;
drop policy if exists "payments_delete_admin" on public.payments;

create policy "payments_select_own_or_admin"
on public.payments
for select
to authenticated
using (auth.uid() = user_id or is_admin());

create policy "payments_insert_own"
on public.payments
for insert
to authenticated
with check (auth.uid() = user_id);

create policy "payments_update_admin"
on public.payments
for update
to authenticated
using (is_admin())
with check (is_admin());

create policy "payments_delete_admin"
on public.payments
for delete
to authenticated
using (is_admin());

-- User settings

drop policy if exists "settings_insert_own" on public.user_settings;
drop policy if exists "settings_select_own_or_admin" on public.user_settings;
drop policy if exists "settings_update_own_or_admin" on public.user_settings;
drop policy if exists "user_settings_insert_own" on public.user_settings;
drop policy if exists "user_settings_select_own" on public.user_settings;
drop policy if exists "user_settings_update_own" on public.user_settings;

create policy "user_settings_select_own_or_admin"
on public.user_settings
for select
to authenticated
using (auth.uid() = user_id or is_admin());

create policy "user_settings_insert_own"
on public.user_settings
for insert
to authenticated
with check (auth.uid() = user_id);

create policy "user_settings_update_own_or_admin"
on public.user_settings
for update
to authenticated
using (auth.uid() = user_id or is_admin())
with check (auth.uid() = user_id or is_admin());

-- App data is application-level data and is admin-only.

drop policy if exists "app_data_own_or_admin" on public.app_data;
drop policy if exists "app_data_admin" on public.app_data;

create policy "app_data_admin"
on public.app_data
for all
to authenticated
using (is_admin())
with check (is_admin());

-- Admin notes are admin-only.

drop policy if exists "admin_notes_admin" on public.admin_notes;
drop policy if exists "admin_notes_all" on public.admin_notes;

create policy "admin_notes_admin"
on public.admin_notes
for all
to authenticated
using (is_admin())
with check (is_admin());

-- Client role grants. RLS controls which rows/actions are actually allowed.

revoke all on table
  public.admin_notes,
  public.app_data,
  public.generation_history,
  public.payments,
  public.plans,
  public.profiles,
  public.subscriptions,
  public.usage,
  public.user_settings
from anon;

revoke all on table
  public.admin_notes,
  public.app_data,
  public.generation_history,
  public.payments,
  public.plans,
  public.profiles,
  public.subscriptions,
  public.usage,
  public.user_settings
from authenticated;

grant select, insert, update
on public.profiles to authenticated;

grant select, insert, update, delete
on public.plans to authenticated;

grant select, insert, update, delete
on public.subscriptions to authenticated;

grant select, insert, update
on public.usage to authenticated;

grant select, insert, delete
on public.generation_history to authenticated;

grant select, insert, update, delete
on public.payments to authenticated;

grant select, insert, update
on public.user_settings to authenticated;

grant select, insert, update, delete
on public.app_data to authenticated;

grant select, insert, update, delete
on public.admin_notes to authenticated;
