package br.glicemia.seguranca;

import br.glicemia.conta.Sessoes;
import io.quarkus.security.identity.AuthenticationRequestContext;
import io.quarkus.security.identity.IdentityProvider;
import io.quarkus.security.identity.SecurityIdentity;
import io.quarkus.security.identity.request.TokenAuthenticationRequest;
import io.quarkus.security.runtime.QuarkusPrincipal;
import io.quarkus.security.runtime.QuarkusSecurityIdentity;
import io.smallrye.mutiny.Uni;
import jakarta.enterprise.context.ApplicationScoped;
import jakarta.inject.Inject;

@ApplicationScoped
public class IdentidadeDaSessao implements IdentityProvider<TokenAuthenticationRequest> {

    @Inject
    Sessoes sessoes;

    @Override
    public Class<TokenAuthenticationRequest> getRequestType() {
        return TokenAuthenticationRequest.class;
    }

    @Override
    public Uni<SecurityIdentity> authenticate(TokenAuthenticationRequest pedido, AuthenticationRequestContext contexto) {
        return contexto.runBlocking(() -> identidade(pedido.getToken().getToken()));
    }

    /** Sessão inválida vira acesso anônimo. Se fosse erro, um cookie vencido impediria um novo login. */
    private SecurityIdentity identidade(String token) {
        return sessoes.buscar(token)
                .<SecurityIdentity>map(u -> QuarkusSecurityIdentity.builder()
                        .setPrincipal(new QuarkusPrincipal(u.id().toString()))
                        .addRole(u.papel().name())
                        .addAttribute(AutenticacaoPorCookie.USUARIO, u)
                        .build())
                .orElseGet(() -> QuarkusSecurityIdentity.builder().setAnonymous(true).build());
    }
}
