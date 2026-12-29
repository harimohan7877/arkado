-- Apply before setting MUSE_ACCESS_MANAGED=1. Each revision is immutable.
begin;
create table if not exists public.arkado_muse_access (
  revision integer primary key check (revision > 0),
  stopped boolean not null,
  orders boolean not null,
  catalog boolean not null,
  queue boolean not null,
  sales boolean not null,
  drafts boolean not null,
  changed_at timestamptz not null default now()
);
alter table public.arkado_muse_access enable row level security;
revoke all on public.arkado_muse_access from public, anon, authenticated, service_role;
grant select, insert on public.arkado_muse_access to service_role;
insert into public.arkado_muse_access(revision,stopped,orders,catalog,queue,sales,drafts)
values(1,false,true,false,false,false,false) on conflict(revision) do nothing;
commit;
