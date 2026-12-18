create table usuario (
    id         uuid primary key,
    nome       varchar(100) not null,
    email      varchar(254) not null unique check (email = lower(email)),
    senha_hash varchar(100) not null,
    papel      varchar(20)  not null check (papel in ('ADMIN', 'USUARIO')),
    ativo      boolean      not null default true
);

create table sessao (
    token_hash varchar(64) primary key,
    usuario_id uuid        not null references usuario (id) on delete cascade,
    expira_em  timestamptz not null
);

create index sessao_usuario on sessao (usuario_id);
create index sessao_expira_em on sessao (expira_em);
