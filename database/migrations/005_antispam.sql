alter table sites add column if not exists protection text not null default 'standard';
alter table sites add column if not exists rate_limit int not null default 600;

alter table challenges add column if not exists ip_hash text;
create index if not exists challenges_site_ip on challenges(site_id, ip_hash);

create table if not exists blocked_ips(
  id serial primary key,
  site_id int not null references sites(id) on delete cascade,
  rule text not null,
  note text not null default '',
  created timestamptz not null default now(),
  unique(site_id, rule)
);
