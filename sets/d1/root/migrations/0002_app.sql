-- The app's own tables. Every row has its owner; nothing here protects it but the routes (server/api).
create table notes (
  id text not null primary key,
  owner_id text not null references "user" (id) on delete cascade,
  title text not null,
  body text not null default '',
  created_at text not null,
  updated_at text not null
);

create index notes_owner_idx on notes (owner_id, updated_at);

create table feedback (
  id text not null primary key,
  owner_id text not null references "user" (id) on delete cascade,
  message text not null,
  page text not null default '',
  created_at text not null
);

create index feedback_owner_idx on feedback (owner_id);
