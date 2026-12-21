package br.glicemia.conta;

import java.time.Duration;
import java.time.Instant;
import java.util.UUID;

import io.quarkus.hibernate.orm.panache.PanacheEntityBase;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

/** Link de uso único que o administrador gera e envia por fora do app. */
@Entity
@Table(name = "link_acesso")
public class LinkAcesso extends PanacheEntityBase {

    public enum Tipo {
        CONVITE(Duration.ofDays(7)), NOVA_SENHA(Duration.ofHours(1));

        final Duration validade;

        Tipo(Duration validade) {
            this.validade = validade;
        }
    }

    @Id
    public UUID id;
    @Enumerated(EnumType.STRING)
    public Tipo tipo;
    @Column(name = "token_hash")
    public String tokenHash;
    /** Só para nova senha. */
    @Column(name = "usuario_id")
    public UUID usuarioId;
    @Column(name = "criado_por")
    public UUID criadoPor;
    @Column(name = "expira_em")
    public Instant expiraEm;
    @Column(name = "usado_em")
    public Instant usadoEm;
}
