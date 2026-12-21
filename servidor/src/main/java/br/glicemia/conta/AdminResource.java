package br.glicemia.conta;

import java.util.List;
import java.util.UUID;

import br.glicemia.conta.LinkAcesso.Tipo;
import br.glicemia.conta.Sessoes.UsuarioLogado;
import br.glicemia.seguranca.AutenticacaoPorCookie;
import io.quarkus.security.identity.SecurityIdentity;
import jakarta.annotation.security.RolesAllowed;
import jakarta.inject.Inject;
import jakarta.persistence.LockModeType;
import jakarta.transaction.Transactional;
import jakarta.validation.Valid;
import jakarta.validation.constraints.AssertTrue;
import jakarta.validation.constraints.NotNull;
import jakarta.ws.rs.ClientErrorException;
import jakarta.ws.rs.GET;
import jakarta.ws.rs.NotFoundException;
import jakarta.ws.rs.PATCH;
import jakarta.ws.rs.POST;
import jakarta.ws.rs.Path;
import jakarta.ws.rs.core.Response.Status;

/** Gerencia contas. Não dá acesso às medições nem às metas de ninguém. */
@Path("/api/admin")
@RolesAllowed("ADMIN")
public class AdminResource {

    public record PedidoDeLink(@NotNull Tipo tipo, UUID usuarioId) {

        @AssertTrue(message = "usuarioId deve ser informado somente para nova senha")
        public boolean isUsuarioCoerente() {
            return tipo == null || (tipo == Tipo.NOVA_SENHA) == (usuarioId != null);
        }
    }

    public record Situacao(@NotNull Boolean ativo) {
    }

    public record ContaListada(UUID id, String nome, String email, Papel papel, boolean ativo) {
        static ContaListada de(Usuario u) {
            return new ContaListada(u.id, u.nome, u.email, u.papel, u.ativo);
        }
    }

    @Inject
    Links links;
    @Inject
    SecurityIdentity identidade;

    @POST
    @Path("links")
    public Links.NovoLink gerarLink(@NotNull @Valid PedidoDeLink pedido) {
        return links.gerar(adminId(), pedido.tipo(), pedido.usuarioId());
    }

    @GET
    @Path("usuarios")
    @Transactional
    public List<ContaListada> listar() {
        return Usuario.<Usuario>list("order by lower(nome), email").stream().map(ContaListada::de).toList();
    }

    @PATCH
    @Path("usuarios/{id}")
    @Transactional
    public ContaListada mudarSituacao(UUID id, @NotNull @Valid Situacao situacao) {
        if (id.equals(adminId())) { // evita ficar sem nenhum administrador
            throw new ClientErrorException(Status.CONFLICT);
        }
        // Sem a trava, gravar o usuário poderia desfazer uma revisão dada ao mesmo tempo por Medicoes.
        Usuario usuario = Usuario.findById(id, LockModeType.PESSIMISTIC_WRITE);
        if (usuario == null) {
            throw new NotFoundException();
        }
        usuario.ativo = situacao.ativo();
        if (!usuario.ativo) { // para uma reativação não reviver acessos antigos
            Sessao.delete("usuario.id", id);
            LinkAcesso.delete("usuarioId", id);
        }
        return ContaListada.de(usuario);
    }

    private UUID adminId() {
        return identidade.<UsuarioLogado>getAttribute(AutenticacaoPorCookie.USUARIO).id();
    }
}
