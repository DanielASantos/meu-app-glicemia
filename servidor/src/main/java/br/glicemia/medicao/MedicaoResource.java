package br.glicemia.medicao;

import java.util.List;
import java.util.UUID;

import br.glicemia.conta.Sessoes.UsuarioLogado;
import br.glicemia.seguranca.AutenticacaoPorCookie;
import io.quarkus.security.Authenticated;
import io.quarkus.security.identity.SecurityIdentity;
import jakarta.inject.Inject;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
import jakarta.ws.rs.DefaultValue;
import jakarta.ws.rs.GET;
import jakarta.ws.rs.NotFoundException;
import jakarta.ws.rs.PUT;
import jakarta.ws.rs.Path;
import jakarta.ws.rs.QueryParam;

@Path("/api/medicoes")
@Authenticated
public class MedicaoResource {

    @Inject
    Medicoes medicoes;
    @Inject
    SecurityIdentity identidade;

    @GET
    public List<Medicoes.Saida> listar(@QueryParam("desde") @DefaultValue("0") long desde) {
        return medicoes.desde(usuarioId(), desde);
    }

    @PUT
    @Path("{id}")
    public Medicoes.Saida salvar(UUID id, @NotNull @Valid Medicoes.Entrada entrada) {
        return medicoes.salvar(usuarioId(), id, entrada).orElseThrow(NotFoundException::new);
    }

    private UUID usuarioId() {
        return identidade.<UsuarioLogado>getAttribute(AutenticacaoPorCookie.USUARIO).id();
    }
}
