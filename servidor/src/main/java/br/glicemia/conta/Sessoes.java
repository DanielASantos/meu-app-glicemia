package br.glicemia.conta;

import java.time.Duration;
import java.time.Instant;
import java.util.Optional;
import java.util.UUID;

import org.eclipse.microprofile.config.inject.ConfigProperty;

import jakarta.enterprise.context.ApplicationScoped;
import jakarta.enterprise.context.control.ActivateRequestContext;
import jakarta.transaction.Transactional;

@ApplicationScoped
public class Sessoes {

    public record UsuarioLogado(UUID id, String nome, String email, Papel papel) {
        static UsuarioLogado de(Usuario u) {
            return new UsuarioLogado(u.id, u.nome, u.email, u.papel);
        }
    }

    public record NovaSessao(String token, UsuarioLogado usuario) {
    }

    @ConfigProperty(name = "app.sessao.duracao")
    Duration duracao;

    @Transactional
    public Optional<NovaSessao> entrar(String email, String senha) {
        Usuario usuario = Usuario.porEmail(email);
        boolean senhaCerta = Senhas.confere(senha, usuario == null ? null : usuario.senhaHash);
        if (!senhaCerta || !usuario.ativo) {
            return Optional.empty();
        }
        Sessao.delete("expiraEm < ?1", Instant.now());
        return Optional.of(abrir(usuario));
    }

    /** Para quem já provou ser o usuário, com a senha ou com um link de acesso. */
    @Transactional
    NovaSessao abrir(Usuario usuario) {
        String token = Tokens.gerar();
        Sessao sessao = new Sessao();
        sessao.tokenHash = Tokens.hash(token);
        sessao.usuario = usuario;
        sessao.expiraEm = Instant.now().plus(duracao);
        sessao.persist();
        return new NovaSessao(token, UsuarioLogado.de(usuario));
    }

    @Transactional
    @ActivateRequestContext
    public Optional<UsuarioLogado> buscar(String token) {
        return Sessao.<Sessao>find("from Sessao s join fetch s.usuario u "
                + "where s.tokenHash = ?1 and s.expiraEm > ?2 and u.ativo", Tokens.hash(token), Instant.now())
                .firstResultOptional()
                .map(s -> UsuarioLogado.de(s.usuario));
    }

    @Transactional
    public void sair(String token) {
        Sessao.deleteById(Tokens.hash(token));
    }
}
