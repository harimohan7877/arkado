-- Optional, apply only after approval. No changes to order rows or checkout schema.
begin;
create schema if not exists arkado_jobs;
revoke all on schema arkado_jobs from public, anon, authenticated;
create table if not exists arkado_jobs.recovery (
  merchant_id text primary key,
  checks integer not null default 0,
  alerts integer not null default 0,
  next_at timestamptz not null default now(),
  warned boolean not null default false
);
alter table arkado_jobs.recovery enable row level security;
revoke all on arkado_jobs.recovery from public, anon, authenticated;

create or replace function public.arkado_recovery_batch(dry_run boolean default true)
returns table (merchant text, task text, attempt int)
language plpgsql security definer set search_path = '' set timezone = 'UTC' as $$
begin
  if dry_run is false then
    if not pg_try_advisory_xact_lock(7711222601) then return; end if;
    delete from arkado_jobs.recovery where next_at < now() - interval '7 days';
  end if;
  for merchant,task,attempt in
    with candidates as (
      select o.razorpay_order_id as mid,
        case when o.delivery_status in ('processing','pending_link') or coalesce(r.checks,0)>=3
          then 'review' else 'verify' end as kind,
        coalesce(r.checks,0) as n, coalesce(r.alerts,0) as a,
        o.created_at as placed
      from public.marketplace_orders o
      left join arkado_jobs.recovery r on r.merchant_id=o.razorpay_order_id
      where o.created_at between now()-interval '24 hours' and now()-interval '5 minutes'
        and o.razorpay_order_id ~ '^ARK-[0-9]{4}-[A-Z0-9]{8}$'
        and o.payment_status in ('pending','paid')
        and (o.delivery_status='pending' or
          (o.payment_status='paid' and o.delivery_status in ('processing','pending_link')
            and o.created_at <= now()-interval '15 minutes'))
        and (r.next_at is null or r.next_at<=now()) and not coalesce(r.warned,false)
    )
    select mid,kind,case when kind='verify' then n+1 else a+1 end
    from candidates where a<2 order by placed,mid limit 4
  loop
    if dry_run is false then
      insert into arkado_jobs.recovery as r (merchant_id, checks,alerts,next_at)
      values(merchant,(task='verify')::int,(task='review')::int,now()+interval '10 minutes')
      on conflict (merchant_id) do update set
        checks=r.checks+(task='verify')::int,
        alerts=r.alerts+(task='review')::int,
        next_at=now()+case when task='review' then interval '15 minutes'
          when attempt=2 then interval '20 minutes' else interval '10 minutes' end;
    end if;
    return next;
  end loop;
end $$;

create or replace function public.arkado_recovery_warned(mid text)
returns void language sql security definer set search_path = '' as $$
  update arkado_jobs.recovery set warned=true where merchant_id=mid and alerts>0;
$$;
revoke all on function public.arkado_recovery_batch(boolean), public.arkado_recovery_warned(text) from public,anon,authenticated;
grant execute on function public.arkado_recovery_batch(boolean), public.arkado_recovery_warned(text) to service_role;
commit;
