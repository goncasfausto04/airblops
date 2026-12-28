-- Bug reports and requests sent from Discord (supabase/functions/discord).
-- Row level security with no policy: only the function and the project's owner can read it.
create table if not exists airblops_reports (
  id bigint generated always as identity primary key,
  kind text not null check (kind in ('bug', 'request')),
  body text not null,
  place text,
  mode text,
  steps text,
  discord_id text not null,
  discord_name text not null,
  status text not null default 'new' check (status in ('new', 'accepted', 'done', 'dismissed')),
  created_at timestamptz not null default now()
);
alter table airblops_reports enable row level security;
create index if not exists airblops_reports_sender on airblops_reports (discord_id, created_at);
