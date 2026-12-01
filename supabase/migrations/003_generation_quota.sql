-- MetaForge AI atomic generation quota
-- Run this migration on the live Supabase database.

create or replace function public.consume_generation_quota(p_count integer default 1)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user_id uuid := auth.uid();
  v_limit integer;
  v_used integer;
  v_today text := to_char(current_date, 'YYYY-MM-DD');
  v_daily jsonb;
begin
  if v_user_id is null then
    raise exception 'Authentication required';
  end if;

  if p_count is null or p_count < 1 or p_count > 100 then
    raise exception 'Invalid generation count';
  end if;

  select p.daily_limit
    into v_limit
  from public.subscriptions s
  join public.plans p on p.id = s.plan_id
  where s.user_id = v_user_id
    and s.status = 'active'
    and (s.expiry_date is null or s.expiry_date > now())
  order by s.created_at desc
  limit 1;

  if v_limit is null then
    raise exception 'No active subscription';
  end if;

  select coalesce((daily ->> v_today)::integer, 0), daily
    into v_used, v_daily
  from public.usage
  where user_id = v_user_id
  for update;

  if v_daily is null then
    v_daily := '{}'::jsonb;
    v_used := 0;
  end if;

  if v_used + p_count > v_limit then
    return jsonb_build_object(
      'allowed', false,
      'used', v_used,
      'limit', v_limit,
      'remaining', greatest(v_limit - v_used, 0)
    );
  end if;

  v_daily := jsonb_set(v_daily, array[v_today], to_jsonb(v_used + p_count), true);

  insert into public.usage (
    user_id,
    total_images_processed,
    total_metadata_generated,
    batches_completed,
    daily,
    updated_at
  )
  values (
    v_user_id,
    p_count,
    p_count,
    0,
    v_daily,
    now()
  )
  on conflict (user_id) do update
  set
    total_images_processed = public.usage.total_images_processed + p_count,
    total_metadata_generated = public.usage.total_metadata_generated + p_count,
    daily = excluded.daily,
    updated_at = now();

  return jsonb_build_object(
    'allowed', true,
    'used', v_used + p_count,
    'limit', v_limit,
    'remaining', v_limit - (v_used + p_count)
  );
end;
$$;

revoke all on function public.consume_generation_quota(integer) from public;
grant execute on function public.consume_generation_quota(integer) to authenticated;