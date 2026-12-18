package br.glicemia.seguranca;

import java.util.Set;

import io.quarkus.security.credential.TokenCredential;
import io.quarkus.security.identity.IdentityProviderManager;
import io.quarkus.security.identity.SecurityIdentity;
import io.quarkus.security.identity.request.AuthenticationRequest;
import io.quarkus.security.identity.request.TokenAuthenticationRequest;
import io.quarkus.vertx.http.runtime.security.ChallengeData;
import io.quarkus.vertx.http.runtime.security.HttpAuthenticationMechanism;
import io.smallrye.mutiny.Uni;
import io.vertx.core.http.Cookie;
import io.vertx.ext.web.RoutingContext;
import jakarta.enterprise.context.ApplicationScoped;

@ApplicationScoped
public class AutenticacaoPorCookie implements HttpAuthenticationMechanism {

    public static final String COOKIE = "sessao";
    public static final String USUARIO = "usuario";

    @Override
    public Uni<SecurityIdentity> authenticate(RoutingContext contexto, IdentityProviderManager provedores) {
        Cookie cookie = contexto.request().getCookie(COOKIE);
        if (cookie == null || cookie.getValue().isEmpty()) {
            return Uni.createFrom().nullItem();
        }
        return provedores.authenticate(
                new TokenAuthenticationRequest(new TokenCredential(cookie.getValue(), COOKIE)));
    }

    @Override
    public Uni<ChallengeData> getChallenge(RoutingContext contexto) {
        return Uni.createFrom().item(new ChallengeData(401));
    }

    @Override
    public Set<Class<? extends AuthenticationRequest>> getCredentialTypes() {
        return Set.of(TokenAuthenticationRequest.class);
    }
}
