package br.glicemia.conta;

import java.time.Instant;

import io.quarkus.hibernate.orm.panache.PanacheEntityBase;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.FetchType;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;

/** Guarda só o hash do token. Quem ler o banco não consegue usar as sessões. */
@Entity
public class Sessao extends PanacheEntityBase {

    @Id
    @Column(name = "token_hash")
    public String tokenHash;
    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "usuario_id")
    public Usuario usuario;
    @Column(name = "expira_em")
    public Instant expiraEm;
}
