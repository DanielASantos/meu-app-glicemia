package br.glicemia.seguranca;

import java.util.Set;

import jakarta.ws.rs.container.ContainerRequestContext;
import jakarta.ws.rs.container.ContainerRequestFilter;
import jakarta.ws.rs.core.Response;
import jakarta.ws.rs.ext.Provider;

/**
 * Exige um cabeçalho próprio em pedidos que alteram dados. Outro site não consegue enviá-lo
 * sem permissão de CORS, que o servidor não concede.
 */
@Provider
public class ProtecaoCsrf implements ContainerRequestFilter {

    public static final String CABECALHO = "X-Glicemia";
    private static final Set<String> SOMENTE_LEITURA = Set.of("GET", "HEAD", "OPTIONS");

    @Override
    public void filter(ContainerRequestContext pedido) {
        if (!SOMENTE_LEITURA.contains(pedido.getMethod()) && pedido.getHeaderString(CABECALHO) == null) {
            pedido.abortWith(Response.status(403).build());
        }
    }
}
