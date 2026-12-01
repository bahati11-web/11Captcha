create table if not exists admins(
  id serial primary key,
  email text unique not null,
  salt text not null,
  hash text not null,
  created timestamptz default now()
);

create table if not exists sites(
  id serial primary key,
  admin_id int references admins(id) on delete cascade,
  name text not null,
  domain text not null,
  site_key text unique not null,
  secret_key text unique not null,
  type text default 'math',
  difficulty int default 4,
  lang text default 'fr',
  theme text default 'light',
  created timestamptz default now()
);

create table if not exists challenges(
  id text primary key,
  site_id int references sites(id) on delete cascade,
  type text,
  data jsonb,
  expires bigint
);

create table if not exists tokens(
  id text primary key,
  site_id int references sites(id) on delete cascade,
  expires bigint,
  used boolean default false
);

create table if not exists events(
  id bigserial primary key,
  site_id int references sites(id) on delete cascade,
  kind text,
  ts timestamptz default now()
);

create index if not exists events_site_ts on events(site_id, ts);
