-- Apply the approved payment and the customer's active subscription together.
-- This prevents an approved payment from leaving the user on the old plan.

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
begin
  if v_admin is null then
    raise exception 'Authentication required';
  end if;

  if not exists (
    select 1 from public.profiles
    where id = v_admin and role = 'admin' and status = 'active'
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
  set
    status = p_status,
    admin_note = p_admin_note,
    reviewed_by = v_admin,
    reviewed_at = now(),
    updated_at = now()
  where id = p_payment_id
  returning * into v_payment;

  if p_status = 'approved' then
    update public.subscriptions
    set status = 'cancelled', updated_at = now()
    where user_id = v_payment.user_id
      and status = 'active';

    insert into public.subscriptions (
      user_id,
      plan_id,
      status,
      start_date,
      assigned_by,
      payment_reference
    )
    values (
      v_payment.user_id,
      v_payment.plan_id,
      'active',
      now(),
      v_admin,
      v_payment.payment_reference
    );
  end if;

  return v_payment;
end;
$$;

revoke all on function public.review_payment_and_apply_subscription(uuid,text,text) from public;
grant execute on function public.review_payment_and_apply_subscription(uuid,text,text) to authenticated;
