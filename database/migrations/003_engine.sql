alter table sites add column if not exists adaptive boolean not null default true;
alter table sites add column if not exists block_automation boolean not null default true;
alter table sites add column if not exists token_ttl int not null default 300;

create index if not exists tokens_expires on tokens(expires);
create index if not exists challenges_expires on challenges(expires);
