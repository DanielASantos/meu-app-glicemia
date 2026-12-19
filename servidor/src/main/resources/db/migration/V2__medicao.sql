alter table usuario add column revisao_atual bigint not null default 0;

create table medicao (
    id              uuid primary key,
    usuario_id      uuid         not null references usuario (id) on delete cascade,
    valor_mg_dl     integer check (valor_mg_dl between 10 and 999),
    leitura         varchar(10)  not null check (leitura in ('NORMAL', 'LO', 'HI')),
    medido_em       timestamptz  not null,
    fuso            varchar(64)  not null,
    momento         varchar(20)  not null
        check (momento in ('JEJUM', 'ANTES_REFEICAO', 'DEPOIS_REFEICAO', 'AO_DEITAR', 'OUTRO')),
    insulina_basal  numeric(4, 1) check (insulina_basal > 0),
    insulina_rapida numeric(4, 1) check (insulina_rapida > 0),
    refeicao        varchar(500),
    carboidratos_g  integer check (carboidratos_g >= 0),
    notas           varchar(1000),
    editado_em      timestamptz  not null,
    excluido        boolean      not null,
    revisao         bigint       not null,
    unique (usuario_id, revisao),
    check (excluido or (leitura = 'NORMAL') = (valor_mg_dl is not null))
);

create table medicao_remedio (
    medicao_id uuid         not null references medicao (id) on delete cascade,
    ordem      integer      not null,
    nome       varchar(100) not null,
    dose       varchar(50),
    primary key (medicao_id, ordem)
);
