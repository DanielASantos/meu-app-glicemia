package br.glicemia.medicao;

import static io.restassured.RestAssured.given;
import static org.hamcrest.Matchers.contains;
import static org.hamcrest.Matchers.empty;
import static org.hamcrest.Matchers.equalTo;
import static org.hamcrest.Matchers.hasSize;
import static org.hamcrest.Matchers.nullValue;
import static org.junit.jupiter.api.Assertions.assertEquals;

import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.stream.IntStream;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

import br.glicemia.conta.Papel;
import br.glicemia.conta.Senhas;
import br.glicemia.conta.Usuario;
import io.quarkus.narayana.jta.QuarkusTransaction;
import io.quarkus.test.junit.QuarkusTest;
import io.restassured.response.ValidatableResponse;

@QuarkusTest
class MedicaoResourceTest {

    static final String SENHA = "senha-de-teste-123";
    static final String HASH = Senhas.gerarHash(SENHA);
    static final Instant BASE = Instant.now().minusSeconds(3600).truncatedTo(ChronoUnit.MILLIS);

    String ana;
    String bia;
    final String id = UUID.randomUUID().toString();

    @BeforeEach
    void contas() {
        ana = novaSessao();
        bia = novaSessao();
    }

    static String novaSessao() {
        String email = UUID.randomUUID() + "@teste.local";
        QuarkusTransaction.requiringNew().run(() -> {
            Usuario u = new Usuario();
            u.id = UUID.randomUUID();
            u.nome = "Teste";
            u.email = email;
            u.senhaHash = HASH;
            u.papel = Papel.USUARIO;
            u.persist();
        });
        return given().header("X-Glicemia", "1").contentType("application/json")
                .body(Map.of("email", email, "senha", SENHA)).post("/api/sessao").getCookie("sessao");
    }

    static Map<String, Object> corpo(int valor, Instant editadoEm) {
        Map<String, Object> c = new HashMap<>();
        c.put("valorMgDl", valor);
        c.put("leitura", "NORMAL");
        c.put("medidoEm", BASE.toString());
        c.put("fuso", "America/Sao_Paulo");
        c.put("momento", "JEJUM");
        c.put("remedios", List.of());
        c.put("editadoEm", editadoEm.toString());
        return c;
    }

    static ValidatableResponse salvar(String sessao, String id, Map<String, Object> corpo) {
        return given().header("X-Glicemia", "1").cookie("sessao", sessao).contentType("application/json")
                .body(corpo).put("/api/medicoes/" + id).then();
    }

    static ValidatableResponse listar(String sessao, long desde) {
        return given().cookie("sessao", sessao).get("/api/medicoes?desde=" + desde).then().statusCode(200);
    }

    @Test
    void gravaTodosOsCampos() {
        var c = corpo(112, BASE);
        c.put("insulinaBasal", 10.5);
        c.put("insulinaRapida", 4);
        c.put("refeicao", "Pão");
        c.put("carboidratosG", 30);
        c.put("notas", "Caminhada");
        c.put("remedios", List.of(Map.of("nome", "Metformina", "dose", "850 mg"), Map.of("nome", "Outro")));
        salvar(ana, id, c).statusCode(200).body("revisao", equalTo(1));

        listar(ana, 0).body("", hasSize(1)).body("[0].id", equalTo(id)).body("[0].valorMgDl", equalTo(112))
                .body("[0].medidoEm", equalTo(BASE.toString())).body("[0].fuso", equalTo("America/Sao_Paulo"))
                .body("[0].momento", equalTo("JEJUM")).body("[0].insulinaBasal", equalTo(10.5f))
                .body("[0].refeicao", equalTo("Pão")).body("[0].carboidratosG", equalTo(30))
                .body("[0].notas", equalTo("Caminhada"))
                .body("[0].remedios.nome", contains("Metformina", "Outro"));
    }

    @Test
    void edicaoMaisNovaValeEAntigaOuRepetidaNaoMudaNada() {
        salvar(ana, id, corpo(100, BASE.plusSeconds(10)));
        salvar(ana, id, corpo(120, BASE.plusSeconds(20))).body("valorMgDl", equalTo(120)).body("revisao", equalTo(2));
        salvar(ana, id, corpo(90, BASE.plusSeconds(15))).statusCode(200).body("valorMgDl", equalTo(120));
        salvar(ana, id, corpo(120, BASE.plusSeconds(20))).body("revisao", equalTo(2));
        listar(ana, 1).body("valorMgDl", contains(120));
        listar(ana, 2).body("", empty());
    }

    @Test
    void relogioAdiantadoNaoBloqueiaEdicoesFuturas() {
        salvar(ana, id, corpo(100, Instant.now().plus(365, ChronoUnit.DAYS))).statusCode(200);
        salvar(ana, id, corpo(130, Instant.now().plusSeconds(1))).body("valorMgDl", equalTo(130));
    }

    @Test
    void exclusaoApagaConteudoEApareceNasAlteracoes() {
        var c = corpo(100, BASE);
        c.put("notas", "privado");
        c.put("remedios", List.of(Map.of("nome", "Metformina")));
        salvar(ana, id, c);
        c.put("excluido", true);
        c.put("editadoEm", BASE.plusSeconds(1).toString());
        salvar(ana, id, c).statusCode(200);
        listar(ana, 1).body("[0].excluido", equalTo(true)).body("[0].valorMgDl", nullValue())
                .body("[0].notas", nullValue()).body("[0].remedios", empty());
    }

    @Test
    void umaPessoaNaoVeNemAlteraDadosDeOutra() {
        salvar(ana, id, corpo(100, BASE)).statusCode(200);
        listar(bia, 0).body("", empty());
        salvar(bia, id, corpo(200, BASE.plusSeconds(60))).statusCode(404);
        listar(ana, 0).body("valorMgDl", contains(100));
    }

    @Test
    void recusaDadosGuardadosPorOutraConta() {
        String idDaAna = given().cookie("sessao", ana).get("/api/eu").path("id");
        for (var caso : Map.of(ana, 200, bia, 409, "vencida", 401).entrySet()) {
            var pedido = given().header("X-Glicemia", "1").header("X-Conta", idDaAna)
                    .cookie("sessao", caso.getKey()).contentType("application/json");
            pedido.body(corpo(100, BASE)).put("/api/medicoes/" + id).then().statusCode(caso.getValue());
            given().header("X-Conta", idDaAna).cookie("sessao", caso.getKey()).get("/api/medicoes")
                    .then().statusCode(caso.getValue());
        }
        listar(bia, 0).body("", empty());
    }

    @Test
    void exigeLogin() {
        given().get("/api/medicoes").then().statusCode(401);
        given().header("X-Glicemia", "1").contentType("application/json").body(corpo(100, BASE))
                .put("/api/medicoes/" + id).then().statusCode(401);
    }

    @Test
    void aceitaLoEHiSomenteSemValor() {
        var c = corpo(100, BASE);
        c.put("leitura", "LO");
        salvar(ana, id, c).statusCode(400);
        c.put("valorMgDl", null);
        salvar(ana, id, c).statusCode(200).body("leitura", equalTo("LO"));
        c.put("leitura", "NORMAL");
        salvar(ana, UUID.randomUUID().toString(), c).statusCode(400);
    }

    @Test
    void recusaDadosInvalidos() {
        Map<String, Object> invalidos = Map.of("valorMgDl", 9, "fuso", "Marte/Base", "momento", "NUNCA",
                "medidoEm", Instant.now().plus(3, ChronoUnit.DAYS).toString(), "insulinaBasal", -1,
                "carboidratosG", -1, "notas", "x".repeat(1001), "remedios", List.of(Map.of("nome", " ")));
        invalidos.forEach((campo, valor) -> {
            var c = corpo(100, BASE);
            c.put(campo, valor);
            assertEquals(400, salvar(ana, id, c).extract().statusCode(), campo);
        });
        listar(ana, 0).body("", empty());
    }

    @Test
    void gravacoesSimultaneasRecebemRevisoesDistintas() {
        IntStream.range(0, 12).parallel()
                .forEach(i -> salvar(ana, UUID.randomUUID().toString(), corpo(100 + i, BASE)).statusCode(200));
        List<Integer> revisoes = listar(ana, 0).extract().path("revisao");
        assertEquals(IntStream.rangeClosed(1, 12).boxed().toList(), revisoes);
    }
}
