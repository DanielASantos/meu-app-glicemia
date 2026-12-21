package br.glicemia.conta;

import java.time.Instant;
import java.util.UUID;

import org.hibernate.exception.ConstraintViolationException;

import br.glicemia.conta.LinkAcesso.Tipo;
import br.glicemia.conta.Sessoes.NovaSessao;
import jakarta.enterprise.context.ApplicationScoped;
import jakarta.inject.Inject;
import jakarta.persistence.LockModeType;
import jakarta.transaction.Transactional;
import jakarta.validation.constraints.AssertTrue;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import jakarta.ws.rs.BadRequestException;
import jakarta.ws.rs.ClientErrorException;
import jakarta.ws.rs.NotFoundException;
import jakarta.ws.rs.core.Response.Status;

@ApplicationScoped
public class Links {

    /** Nome e e-mail só valem no convite. */
    public record Uso(@NotBlank @Size(max = 100) String token, @Size(max = 100) String nome,
            @Email @Size(max = 254) String email, @NotNull String senha) {

        @AssertTrue(message = "senha curta ou longa demais")
        public boolean isSenhaAceitavel() {
            return senha == null || Senhas.aceitavel(senha);
        }
    }

    public record NovoLink(Tipo tipo, String token, Instant expiraEm) {
    }

    @Inject
    Sessoes sessoes;
    @Inject
    LimiteDeTentativas limite;

    @Transactional
    public NovoLink gerar(UUID adminId, Tipo tipo, UUID usuarioId) {
        Instant agora = Instant.now();
        LinkAcesso.delete("expiraEm < ?1", agora);
        if (tipo == Tipo.NOVA_SENHA) {
            Usuario usuario = Usuario.findById(usuarioId, LockModeType.PESSIMISTIC_WRITE);
            if (usuario == null) {
                throw new NotFoundException();
            }
            if (!usuario.ativo) {
                throw new ClientErrorException(Status.CONFLICT);
            }
            LinkAcesso.delete("usuarioId", usuarioId); // só o link mais novo vale
        }
        String token = Tokens.gerar();
        LinkAcesso link = new LinkAcesso();
        link.id = UUID.randomUUID();
        link.tipo = tipo;
        link.tokenHash = Tokens.hash(token);
        link.usuarioId = usuarioId;
        link.criadoPor = adminId;
        link.expiraEm = agora.plus(tipo.validade);
        link.persist();
        return new NovoLink(tipo, token, link.expiraEm);
    }

    /** Cria a conta ou troca a senha e já entra. Se algo for recusado, o link continua valendo. */
    @Transactional
    public NovaSessao usar(Uso uso) {
        // A trava faz um segundo uso simultâneo esperar e então encontrar o link já usado.
        LinkAcesso link = LinkAcesso
                .<LinkAcesso>find("tokenHash = ?1 and usadoEm is null and expiraEm > ?2",
                        Tokens.hash(uso.token()), Instant.now())
                .withLock(LockModeType.PESSIMISTIC_WRITE).firstResult();
        if (link == null) {
            throw new ClientErrorException(Status.GONE);
        }
        link.usadoEm = Instant.now();
        Usuario usuario = link.tipo == Tipo.CONVITE ? criarConta(uso) : trocarSenha(link.usuarioId, uso.senha());
        return sessoes.abrir(usuario);
    }

    private static Usuario criarConta(Uso uso) {
        if (uso.nome() == null || uso.nome().isBlank() || uso.email() == null || uso.email().isBlank()) {
            throw new BadRequestException();
        }
        if (Usuario.porEmail(uso.email()) != null) {
            throw new ClientErrorException(Status.CONFLICT);
        }
        Usuario usuario = new Usuario();
        usuario.id = UUID.randomUUID();
        usuario.nome = uso.nome().strip();
        usuario.email = Usuario.normalizar(uso.email());
        usuario.senhaHash = Senhas.gerarHash(uso.senha());
        usuario.papel = Papel.USUARIO;
        try {
            usuario.persistAndFlush();
        } catch (ConstraintViolationException e) { // outro convite usou o mesmo e-mail neste instante
            throw new ClientErrorException(Status.CONFLICT);
        }
        return usuario;
    }

    private Usuario trocarSenha(UUID usuarioId, String senha) {
        Usuario usuario = Usuario.findById(usuarioId, LockModeType.PESSIMISTIC_WRITE);
        if (!usuario.ativo) {
            throw new ClientErrorException(Status.GONE);
        }
        usuario.senhaHash = Senhas.gerarHash(senha);
        Sessao.delete("usuario.id", usuarioId);
        limite.zerar(usuario.email);
        return usuario;
    }
}
