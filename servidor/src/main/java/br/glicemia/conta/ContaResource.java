package br.glicemia.conta;

import java.time.Duration;

import org.eclipse.microprofile.config.inject.ConfigProperty;

import br.glicemia.conta.Sessoes.NovaSessao;
import br.glicemia.conta.Sessoes.UsuarioLogado;
import br.glicemia.seguranca.AutenticacaoPorCookie;
import io.quarkus.security.Authenticated;
import io.quarkus.security.identity.SecurityIdentity;
import jakarta.inject.Inject;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import jakarta.ws.rs.CookieParam;
import jakarta.ws.rs.DELETE;
import jakarta.ws.rs.GET;
import jakarta.ws.rs.POST;
import jakarta.ws.rs.Path;
import jakarta.ws.rs.core.NewCookie;
import jakarta.ws.rs.core.Response;

@Path("/api")
public class ContaResource {

    public record Credenciais(@NotBlank @Size(max = 254) String email, @NotBlank @Size(max = 200) String senha) {
    }

    @Inject
    Sessoes sessoes;
    @Inject
    Links links;
    @Inject
    LimiteDeTentativas limite;
    @Inject
    SecurityIdentity identidade;

    @ConfigProperty(name = "app.sessao.duracao")
    Duration duracao;
    @ConfigProperty(name = "app.sessao.cookie-seguro")
    boolean cookieSeguro;

    @POST
    @Path("sessao")
    public Response entrar(@NotNull @Valid Credenciais credenciais) {
        if (!limite.permitir(credenciais.email())) {
            return Response.status(429).build();
        }
        NovaSessao nova = sessoes.entrar(credenciais.email(), credenciais.senha()).orElse(null);
        if (nova == null) {
            return Response.status(401).build();
        }
        limite.zerar(credenciais.email());
        return comCookie(nova);
    }

    @POST
    @Path("links/usar")
    public Response usarLink(@NotNull @Valid Links.Uso uso) {
        return comCookie(links.usar(uso));
    }

    @DELETE
    @Path("sessao")
    public Response sair(@CookieParam(AutenticacaoPorCookie.COOKIE) String token) {
        if (token != null) {
            sessoes.sair(token);
        }
        return Response.noContent().cookie(cookie("", 0)).build();
    }

    @GET
    @Path("eu")
    @Authenticated
    public UsuarioLogado eu() {
        return identidade.getAttribute(AutenticacaoPorCookie.USUARIO);
    }

    private Response comCookie(NovaSessao nova) {
        return Response.ok(nova.usuario()).cookie(cookie(nova.token(), (int) duracao.toSeconds())).build();
    }

    private NewCookie cookie(String valor, int segundos) {
        return new NewCookie.Builder(AutenticacaoPorCookie.COOKIE)
                .value(valor).path("/api").maxAge(segundos)
                .httpOnly(true).secure(cookieSeguro).sameSite(NewCookie.SameSite.STRICT)
                .build();
    }
}
