package br.glicemia.seguranca;

import br.glicemia.conta.Sessoes.UsuarioLogado;
import io.quarkus.security.identity.SecurityIdentity;
import jakarta.inject.Inject;
import jakarta.ws.rs.container.ContainerRequestContext;
import jakarta.ws.rs.container.ContainerRequestFilter;
import jakarta.ws.rs.core.Response;
import jakarta.ws.rs.ext.Provider;

/**
 * O aparelho informa de quem são os dados guardados nele. Se a sessão for de outra pessoa, recusa
 * o pedido, para medições feitas offline nunca irem para a conta errada.
 */
@Provider
public class MesmaConta implements ContainerRequestFilter {

    public static final String CABECALHO = "X-Conta";

    @Inject
    SecurityIdentity identidade;

    @Override
    public void filter(ContainerRequestContext pedido) {
        String dono = pedido.getHeaderString(CABECALHO);
        UsuarioLogado usuario = identidade.getAttribute(AutenticacaoPorCookie.USUARIO);
        if (dono != null && usuario != null && !dono.equals(usuario.id().toString())) {
            pedido.abortWith(Response.status(409).build());
        }
    }
}
