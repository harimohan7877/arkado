begin;
create table if not exists public.admin_security (
  id smallint primary key check (id = 1),
  session_version uuid not null default gen_random_uuid(),
  password_hash text,
  last_step bigint not null default -1,
  recovery_hashes text[] not null default array[]::text[],
  changed_at timestamptz
);
alter table public.admin_security enable row level security;
revoke all on public.admin_security from public, anon, authenticated, service_role;
grant select, update on public.admin_security to service_role;
insert into public.admin_security(id) values (1) on conflict (id) do nothing;
create or replace function public.consume_admin_recovery(digest_value text, expected_version uuid)
returns boolean language plpgsql security invoker set search_path = '' as $$
begin
  update public.admin_security set recovery_hashes = array_remove(recovery_hashes, digest_value)
    where id = 1 and session_version = expected_version and digest_value = any(recovery_hashes);
  return found;
end $$;
revoke all on function public.consume_admin_recovery(text, uuid) from public, anon, authenticated;
grant execute on function public.consume_admin_recovery(text, uuid) to service_role;

create table if not exists public.admin_access_history (
  id bigint generated always as identity primary key,
  logged_at timestamptz not null default now(),
  success boolean not null,
  device text not null check (length(device) <= 32)
);
alter table public.admin_access_history enable row level security;
revoke all on public.admin_access_history from public, anon, authenticated, service_role;
grant select, insert, delete on public.admin_access_history to service_role;
create or replace function public.trim_admin_history()
returns trigger language plpgsql security invoker set search_path = '' as $$
begin
  delete from public.admin_access_history where id <= new.id - 50;
  return new;
end $$;
drop trigger if exists limit_admin_history on public.admin_access_history;
create trigger limit_admin_history after insert on public.admin_access_history
for each row execute function public.trim_admin_history();
commit;
