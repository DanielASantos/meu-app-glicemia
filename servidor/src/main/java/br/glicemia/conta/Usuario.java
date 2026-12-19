package br.glicemia.conta;

import java.util.Locale;
import java.util.UUID;

import io.quarkus.hibernate.orm.panache.PanacheEntityBase;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.Id;

@Entity
public class Usuario extends PanacheEntityBase {

    @Id
    public UUID id;
    public String nome;
    public String email;
    @Column(name = "senha_hash")
    public String senhaHash;
    @Enumerated(EnumType.STRING)
    public Papel papel;
    public boolean ativo = true;
    /** Última revisão dada a uma medição deste usuário. */
    @Column(name = "revisao_atual")
    public long revisaoAtual;

    public static Usuario porEmail(String email) {
        return find("email", normalizar(email)).firstResult();
    }

    public static String normalizar(String email) {
        return email.strip().toLowerCase(Locale.ROOT);
    }
}
