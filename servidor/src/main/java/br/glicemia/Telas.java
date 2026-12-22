package br.glicemia;

import java.util.regex.Pattern;

import io.vertx.core.http.HttpHeaders;
import io.vertx.core.http.HttpMethod;
import io.vertx.ext.web.Router;
import io.vertx.ext.web.RoutingContext;
import jakarta.enterprise.context.ApplicationScoped;
import jakarta.enterprise.event.Observes;

/** Entrega as telas do Angular, que ficam em META-INF/resources na versão de produção. */
@ApplicationScoped
public class Telas {

    /** O Angular põe no nome um código que muda com o conteúdo, como em main-ABCD1234.js. */
    private static final Pattern NOME_COM_CODIGO = Pattern.compile("/[^/]+-[A-Z0-9]{8}\\.(js|css)");

    void rotas(@Observes Router rotas) {
        rotas.route().order(Integer.MIN_VALUE).method(HttpMethod.GET).method(HttpMethod.HEAD).handler(this::entregar);
    }

    private void entregar(RoutingContext contexto) {
        String caminho = contexto.normalizedPath();
        if (caminho.matches("/(api|q)(/.*)?")) {
            contexto.next();
            return;
        }
        // Endereços como /historico só existem no Angular: quem os abre recebe a página inicial.
        boolean arquivo = caminho.substring(caminho.lastIndexOf('/')).contains(".");
        if (!arquivo && !caminho.equals("/")) {
            contexto.reroute("/");
            return;
        }
        // Os demais arquivos são sempre conferidos, para uma atualização do app chegar logo.
        contexto.addHeadersEndHandler(v -> {
            boolean fixo = contexto.response().getStatusCode() < 400 && NOME_COM_CODIGO.matcher(caminho).matches();
            contexto.response().putHeader(HttpHeaders.CACHE_CONTROL,
                    fixo ? "public, max-age=31536000, immutable" : "no-cache");
        });
        contexto.next();
    }
}
