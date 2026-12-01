alter table admins add column if not exists session_version int not null default 1;

alter table sites add column if not exists secret_hash text;
alter table sites add column if not exists secret_hint text;
alter table sites add column if not exists allow_localhost boolean not null default false;

do $$
begin
  if exists (
    select 1 from information_schema.columns
    where table_schema = current_schema() and table_name = 'sites' and column_name = 'secret_key'
  ) then
    update sites
      set secret_hash = encode(sha256(convert_to(secret_key, 'UTF8')), 'hex'),
          secret_hint = right(secret_key, 4)
      where secret_hash is null;
    alter table sites drop column secret_key;
  end if;
end $$;

alter table sites alter column secret_hash set not null;
alter table sites alter column secret_hint set default '';
create unique index if not exists sites_secret_hash on sites(secret_hash);

alter table challenges add column if not exists created bigint not null default 0;

alter table tokens add column if not exists ip_hash text;
alter table tokens add column if not exists host text;
alter table tokens add column if not exists created bigint not null default 0;

create table if not exists settings(
  key text primary key,
  value text not null
);
