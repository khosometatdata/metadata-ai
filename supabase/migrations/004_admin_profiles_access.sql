-- Admin profile access without recursive RLS policies.
-- SECURITY DEFINER avoids querying public.profiles through its own RLS policy.

create or replace function public.is_admin()
returns boolean
language sql
security definer
set search_path = public
stable
as $$
  select exists (
    select 1
    from public.profiles
    where id = auth.uid()
      and role = 'admin'
      and status = 'active'
  );
$$;

revoke all on function public.is_admin() from public;
grant execute on function public.is_admin() to authenticated;

drop policy if exists "profiles_select_admin" on public.profiles;

create policy "profiles_select_admin"
on public.profiles
for select
to authenticated
using (public.is_admin());

-- Keep customers restricted to their own INSERT/UPDATE.
-- Admin pages only need SELECT here; privileged admin mutations are
-- handled by the existing RLS policies on the affected tables.
