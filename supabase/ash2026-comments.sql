create table public.ash2026_comments (
  id uuid primary key default gen_random_uuid(),
  entry_id integer not null references public.ash2026_abstracts(number) on delete cascade,
  body text not null check (length(btrim(body)) between 1 and 20000),
  author text not null check (length(btrim(author)) between 1 and 100),
  author_is_admin boolean not null default false,
  created_at timestamptz not null default now(),
  version integer not null default 0 check (version >= 0),
  check (not author_is_admin or author = 'Admin')
);
create index ash2026_comments_entry_created_idx on public.ash2026_comments(entry_id, created_at, id);
alter table public.ash2026_comments enable row level security;
-- The existing archive API verifies administrator sessions and limits guest posts.
revoke all privileges on public.ash2026_comments from public, anon, authenticated;
grant select, insert, update, delete on public.ash2026_comments to service_role;
