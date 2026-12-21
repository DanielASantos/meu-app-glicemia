package br.glicemia.medicao;

import java.util.UUID;

import com.fasterxml.jackson.annotation.JsonIgnore;

import br.glicemia.conta.Sessoes.UsuarioLogado;
import br.glicemia.conta.Usuario;
import br.glicemia.seguranca.AutenticacaoPorCookie;
import io.quarkus.security.Authenticated;
import io.quarkus.security.identity.SecurityIdentity;
import jakarta.inject.Inject;
import jakarta.persistence.LockModeType;
import jakarta.transaction.Transactional;
import jakarta.validation.Valid;
import jakarta.validation.constraints.AssertTrue;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;
import jakarta.ws.rs.GET;
import jakarta.ws.rs.PUT;
import jakarta.ws.rs.Path;

@Path("/api/metas")
@Authenticated
public class MetaResource {

    public record Metas(@NotNull @Min(10) Integer limiteBaixo, @NotNull Integer preMin, @NotNull Integer preMax,
            @NotNull @Max(999) Integer posMax) {

        @JsonIgnore
        @AssertTrue(message = "limites fora de ordem")
        public boolean isEmOrdem() {
            return limiteBaixo == null || preMin == null || preMax == null || posMax == null
                    || (limiteBaixo <= preMin && preMin < preMax && preMax <= posMax);
        }

        static Metas de(Meta m) {
            return new Metas(m.limiteBaixo, m.preMin, m.preMax, m.posMax);
        }
    }

    @Inject
    SecurityIdentity identidade;

    @GET
    @Transactional
    public Metas ler() {
        return Metas.de(Meta.<Meta>findByIdOptional(usuarioId()).orElseGet(Meta::new));
    }

    @PUT
    @Transactional
    public Metas salvar(@NotNull @Valid Metas metas) {
        UUID usuarioId = usuarioId();
        Usuario.findById(usuarioId, LockModeType.PESSIMISTIC_WRITE); // evita criar duas vezes ao mesmo tempo
        Meta meta = Meta.findById(usuarioId);
        boolean nova = meta == null;
        if (nova) {
            meta = new Meta();
            meta.usuarioId = usuarioId;
        }
        meta.limiteBaixo = metas.limiteBaixo();
        meta.preMin = metas.preMin();
        meta.preMax = metas.preMax();
        meta.posMax = metas.posMax();
        if (nova) {
            meta.persist();
        }
        return Metas.de(meta);
    }

    private UUID usuarioId() {
        return identidade.<UsuarioLogado>getAttribute(AutenticacaoPorCookie.USUARIO).id();
    }
}
