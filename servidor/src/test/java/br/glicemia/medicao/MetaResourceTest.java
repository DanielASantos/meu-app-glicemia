package br.glicemia.medicao;

import static io.restassured.RestAssured.given;
import static org.hamcrest.Matchers.equalTo;

import java.util.HashMap;
import java.util.Map;
import java.util.stream.IntStream;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

import io.quarkus.test.junit.QuarkusTest;
import io.restassured.response.ValidatableResponse;

@QuarkusTest
class MetaResourceTest {

    String ana;

    @BeforeEach
    void conta() {
        ana = MedicaoResourceTest.novaSessao();
    }

    static Map<String, Object> metas(Integer baixo, Integer preMin, Integer preMax, Integer posMax) {
        Map<String, Object> m = new HashMap<>();
        m.put("limiteBaixo", baixo);
        m.put("preMin", preMin);
        m.put("preMax", preMax);
        m.put("posMax", posMax);
        return m;
    }

    ValidatableResponse salvar(Map<String, Object> metas) {
        return given().header("X-Glicemia", "1").cookie("sessao", ana).contentType("application/json")
                .body(metas).put("/api/metas").then();
    }

    ValidatableResponse ler() {
        return given().cookie("sessao", ana).get("/api/metas").then().statusCode(200);
    }

    @Test
    void comecaComOPadraoEGuardaAlteracoes() {
        ler().body("", equalTo(metas(70, 80, 130, 180)));
        salvar(metas(75, 85, 120, 160)).statusCode(200);
        salvar(metas(65, 65, 140, 140)).statusCode(200);
        ler().body("", equalTo(metas(65, 65, 140, 140)));
    }

    @Test
    void recusaMetasIncoerentes() {
        salvar(metas(9, 80, 130, 180)).statusCode(400);
        salvar(metas(81, 80, 130, 180)).statusCode(400);
        salvar(metas(70, 130, 130, 180)).statusCode(400);
        salvar(metas(70, 80, 181, 180)).statusCode(400);
        salvar(metas(70, 80, 130, 1000)).statusCode(400);
        salvar(metas(70, null, 130, 180)).statusCode(400);
        ler().body("", equalTo(metas(70, 80, 130, 180)));
    }

    @Test
    void primeirasGravacoesSimultaneasFuncionam() {
        IntStream.range(0, 8).parallel().forEach(i -> salvar(metas(70, 80, 130, 180 + i)).statusCode(200));
    }

    @Test
    void exigeLogin() {
        given().get("/api/metas").then().statusCode(401);
    }
}
