-- Refund generation quota for failed generations.
-- Run this migration on the live Supabase database.

create or replace function public.refund_generation_quota(p_count integer default 1)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user_id uuid := auth.uid();
  v_today text := to_char(current_date, 'YYYY-MM-DD');
  v_used integer;
  v_daily jsonb;
  v_refund integer;
begin
  if v_user_id is null then
    raise exception 'Authentication required';
  end if;

  if p_count is null or p_count < 1 or p_count > 100 then
    raise exception 'Invalid refund count';
  end if;

  select coalesce((daily ->> v_today)::integer, 0), daily
    into v_used, v_daily
  from public.usage
  where user_id = v_user_id
  for update;

  if v_daily is null then
    return jsonb_build_object('refunded', 0, 'used', 0);
  end if;

  v_refund := least(p_count, v_used);
  v_daily := jsonb_set(v_daily, array[v_today], to_jsonb(greatest(v_used - v_refund, 0)), true);

  update public.usage
  set daily = v_daily,
      total_images_processed = greatest(total_images_processed - v_refund, 0),
      total_metadata_generated = greatest(total_metadata_generated - v_refund, 0),
      updated_at = now()
  where user_id = v_user_id;

  return jsonb_build_object('refunded', v_refund, 'used', greatest(v_used - v_refund, 0));
end;
$$;

revoke all on function public.refund_generation_quota(integer) from public;
grant execute on function public.refund_generation_quota(integer) to authenticated;
