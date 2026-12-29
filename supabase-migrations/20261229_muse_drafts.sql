begin;
create table public.arkado_muse_drafts (
 slug text primary key check (slug ~ '^[a-z0-9][a-z0-9_-]{2,119}$'),
 exam_id text not null check (exam_id ~ '^[A-Za-z0-9_-]{1,64}$'),
 title text not null check (char_length(title) between 5 and 220),
 summary text not null check (char_length(summary) between 10 and 500),
 created_at timestamptz not null default now()
);
create unique index arkado_muse_drafts_title on public.arkado_muse_drafts (exam_id,lower(title));
create index arkado_muse_drafts_time on public.arkado_muse_drafts (created_at desc,slug);
alter table public.arkado_muse_drafts enable row level security;
revoke all on public.arkado_muse_drafts from public,anon,authenticated,service_role;
grant select,insert on public.arkado_muse_drafts to service_role;
commit;
