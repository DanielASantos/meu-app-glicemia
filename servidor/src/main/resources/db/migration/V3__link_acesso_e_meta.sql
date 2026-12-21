create table link_acesso (
    id         uuid primary key,
    tipo       varchar(20) not null check (tipo in ('CONVITE', 'NOVA_SENHA')),
    token_hash varchar(64) not null unique,
    usuario_id uuid references usuario (id) on delete cascade,
    criado_por uuid        not null references usuario (id) on delete cascade,
    expira_em  timestamptz not null,
    usado_em   timestamptz,
    check ((tipo = 'NOVA_SENHA') = (usuario_id is not null))
);

create table meta (
    usuario_id   uuid primary key references usuario (id) on delete cascade,
    limite_baixo integer not null,
    pre_min      integer not null,
    pre_max      integer not null,
    pos_max      integer not null,
    check (limite_baixo >= 10 and limite_baixo <= pre_min and pre_min < pre_max
        and pre_max <= pos_max and pos_max <= 999)
);
