-- CaseTurn keeps everything as JSON records: sessions (case, conversation, trace) and cached industry research.
create table if not exists records (
  kind text not null,
  id text not null,
  data jsonb not null,
  created_at timestamptz not null default now(),
  primary key (kind, id)
);
-- Only the server (service role key) reads and writes; nothing is exposed to the browser.
alter table records enable row level security;
