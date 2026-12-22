package br.glicemia;

import static io.restassured.RestAssured.given;
import static org.hamcrest.Matchers.containsString;
import static org.hamcrest.Matchers.not;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;

import io.quarkus.test.junit.QuarkusTest;

/** Usa as telas de mentira de src/test/resources/META-INF/resources. */
@QuarkusTest
class TelasTest {

    @ParameterizedTest
    @ValueSource(strings = { "/", "/historico", "/medicoes/0b0e7c1e-6a55-4d0e-9a53-0d1f6a1f3c11", "/convite?x=1" })
    void enderecosDoAngularAbremAPaginaInicial(String endereco) {
        given().get(endereco).then().statusCode(200)
                .contentType("text/html")
                .header("Cache-Control", "no-cache")
                .body(containsString("<app-root>"));
    }

    @Test
    void soArquivosComCodigoNoNomeFicamEmCache() {
        given().get("/main-ABCD1234.js").then().statusCode(200)
                .header("Cache-Control", "public, max-age=31536000, immutable");
        given().get("/ngsw.json").then().statusCode(200).header("Cache-Control", "no-cache");
    }

    @Test
    void arquivoOuApiInexistenteNaoViraPagina() {
        given().get("/antigo-ABCD1234.js").then().statusCode(404).header("Cache-Control", "no-cache");
        given().get("/api/nao-existe").then().statusCode(404).body(not(containsString("<app-root>")));
        given().get("/api/eu").then().statusCode(401);
    }
}
