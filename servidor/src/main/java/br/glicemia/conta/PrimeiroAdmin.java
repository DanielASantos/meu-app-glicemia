package br.glicemia.conta;

import java.util.Optional;
import java.util.UUID;

import org.eclipse.microprofile.config.inject.ConfigProperty;

import io.quarkus.logging.Log;
import io.quarkus.runtime.StartupEvent;
import jakarta.enterprise.context.ApplicationScoped;
import jakarta.enterprise.event.Observes;
import jakarta.transaction.Transactional;

@ApplicationScoped
public class PrimeiroAdmin {

    @ConfigProperty(name = "app.admin.nome")
    String nome;
    @ConfigProperty(name = "app.admin.email")
    Optional<String> email;
    @ConfigProperty(name = "app.admin.senha")
    Optional<String> senha;

    @Transactional
    void aoIniciar(@Observes StartupEvent evento) {
        if (Usuario.count("papel", Papel.ADMIN) > 0) {
            return;
        }
        if (email.isEmpty() || senha.isEmpty()) {
            Log.warn("Nenhum administrador cadastrado. Defina ADMIN_EMAIL e ADMIN_SENHA e reinicie.");
            return;
        }
        if (!Senhas.aceitavel(senha.get())) {
            throw new IllegalStateException("ADMIN_SENHA deve ter ao menos " + Senhas.MINIMO
                    + " caracteres e no máximo " + Senhas.MAXIMO_BYTES + " bytes.");
        }
        Usuario admin = new Usuario();
        admin.id = UUID.randomUUID();
        admin.nome = nome;
        admin.email = Usuario.normalizar(email.get());
        admin.senhaHash = Senhas.gerarHash(senha.get());
        admin.papel = Papel.ADMIN;
        admin.persist();
        Log.info("Primeiro administrador criado.");
    }
}
