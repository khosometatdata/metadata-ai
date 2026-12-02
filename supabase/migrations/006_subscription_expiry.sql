-- MetaForge AI subscription expiry automation
-- Paid subscriptions run for one month from approval.
-- Expired subscriptions are converted to the Free plan automatically.

create or replace function public.review_payment_and_apply_subscription(
  p_payment_id uuid,
  p_status text,
  p_admin_note text default ''
)
returns public.payments
language plpgsql
security definer
set search_path = public
as $$
declare
  v_admin uuid := auth.uid();
  v_payment public.payments;
  v_plan_price numeric;
  v_expiry timestamptz;
begin
  if v_admin is null then
    raise exception 'Authentication required';
  end if;

  if not exists (
    select 1 from public.profiles
    where id = v_admin
      and role = 'admin'
      and status = 'active'
  ) then
    raise exception 'Administrator access required';
  end if;

  if p_status not in ('approved','rejected') then
    raise exception 'Invalid payment status';
  end if;

  select * into v_payment
  from public.payments
  where id = p_payment_id
  for update;

  if not found then
    raise exception 'Payment not found';
  end if;

  update public.payments
  set status = p_status,
      admin_note = p_admin_note,
      reviewed_by = v_admin,
      reviewed_at = now(),
      updated_at = now()
  where id = p_payment_id
  returning * into v_payment;

  if p_status = 'approved' then
    select price_monthly
    into v_plan_price
    from public.plans
    where id = v_payment.plan_id;

    v_expiry := case
      when coalesce(v_plan_price, 0) > 0 then now() + interval '1 month'
      else null
    end;

    update public.subscriptions
    set status = 'cancelled',
        updated_at = now()
    where user_id = v_payment.user_id
      and status = 'active';

    insert into public.subscriptions (
      user_id,
      plan_id,
      status,
      start_date,
      expiry_date,
      assigned_by,
      payment_reference
    )
    values (
      v_payment.user_id,
      v_payment.plan_id,
      'active',
      now(),
      v_expiry,
      v_admin,
      v_payment.payment_reference
    );
  end if;

  return v_payment;
end;
$$;

revoke all on function public.review_payment_and_apply_subscription(uuid,text,text) from public;
grant execute on function public.review_payment_and_apply_subscription(uuid,text,text) to authenticated;


create or replace function public.expire_metaforge_subscriptions()
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  v_expired_count integer := 0;
  v_user_id uuid;
begin
  for v_user_id in
    select distinct user_id
    from public.subscriptions
    where status = 'active'
      and expiry_date is not null
      and expiry_date <= now()
  loop
    update public.subscriptions
    set status = 'expired',
        updated_at = now()
    where user_id = v_user_id
      and status = 'active'
      and expiry_date is not null
      and expiry_date <= now();

    v_expired_count := v_expired_count + 1;

    insert into public.subscriptions (
      user_id,
      plan_id,
      status,
      start_date,
      expiry_date,
      assigned_by
    )
    select
      v_user_id,
      'free',
      'active',
      now(),
      null,
      null
    where not exists (
      select 1
      from public.subscriptions
      where user_id = v_user_id
        and status = 'active'
    );
  end loop;

  return v_expired_count;
end;
$$;

revoke all on function public.expire_metaforge_subscriptions() from public;
grant execute on function public.expire_metaforge_subscriptions() to authenticated;


-- Supabase provides pg_cron for scheduled database jobs.
create extension if not exists pg_cron with schema extensions;

do $$
begin
  begin
    perform cron.unschedule('metaforge-expire-subscriptions');
  exception when others then
    null;
  end;

  perform cron.schedule(
    'metaforge-expire-subscriptions',
    '*/15 * * * *',
    $job$select public.expire_metaforge_subscriptions();$job$
  );
end
$$;
