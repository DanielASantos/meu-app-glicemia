package br.glicemia.conta;

import static io.restassured.RestAssured.given;
import static org.hamcrest.Matchers.contains;
import static org.hamcrest.Matchers.empty;
import static org.hamcrest.Matchers.equalTo;
import static org.hamcrest.Matchers.hasItem;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.time.Duration;
import java.time.Instant;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.stream.IntStream;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

import io.quarkus.narayana.jta.QuarkusTransaction;
import io.quarkus.test.junit.QuarkusTest;
import io.restassured.response.Response;
import io.restassured.specification.RequestSpecification;

@QuarkusTest
class ContasPorLinkTest {

    static final String SENHA = "senha-de-teste-123";
    static final Map<String, Integer> METAS = Map.of("limiteBaixo", 75, "preMin", 85, "preMax", 120, "posMax", 160);

    String admin;

    @BeforeEach
    void entrarComoAdmin() {
        admin = ContaResourceTest.entrar(ContaResourceTest.EMAIL, ContaResourceTest.SENHA).getCookie("sessao");
    }

    static RequestSpecification como(String sessao) {
        return given().header("X-Glicemia", "1").cookie("sessao", sessao).contentType("application/json");
    }

    static String novoEmail() {
        return UUID.randomUUID() + "@teste.local";
    }

    String convite() {
        return como(admin).body(Map.of("tipo", "CONVITE")).post("/api/admin/links")
                .then().statusCode(200).extract().path("token");
    }

    Response pedirNovaSenha(String usuarioId) {
        return como(admin).body(Map.of("tipo", "NOVA_SENHA", "usuarioId", usuarioId)).post("/api/admin/links");
    }

    static Response usar(String token, String nome, String email, String senha) {
        Map<String, Object> corpo = new HashMap<>();
        corpo.put("token", token);
        corpo.put("nome", nome);
        corpo.put("email", email);
        corpo.put("senha", senha);
        return given().header("X-Glicemia", "1").contentType("application/json").body(corpo).post("/api/links/usar");
    }

    Response criarConta(String email) {
        Response resposta = usar(convite(), "Teste", email, SENHA);
        resposta.then().statusCode(200);
        return resposta;
    }

    Response mudarSituacao(String usuarioId, boolean ativo) {
        return como(admin).body(Map.of("ativo", ativo)).patch("/api/admin/usuarios/" + usuarioId);
    }

    @Test
    void duasContasConvidadasNaoVeemDadosUmaDaOutra() {
        String ana = criarConta(novoEmail()).getCookie("sessao");
        String bia = criarConta(novoEmail()).getCookie("sessao");
        Map<String, Object> medicao = Map.of("valorMgDl", 100, "leitura", "NORMAL", "momento", "JEJUM",
                "medidoEm", Instant.now().toString(), "editadoEm", Instant.now().toString(),
                "fuso", "America/Sao_Paulo", "remedios", List.of());
        como(ana).body(medicao).put("/api/medicoes/" + UUID.randomUUID()).then().statusCode(200);
        como(ana).body(METAS).put("/api/metas").then().statusCode(200);

        como(ana).get("/api/medicoes").then().body("valorMgDl", contains(100));
        como(ana).get("/api/metas").then().body("preMax", equalTo(120));
        for (String outra : List.of(bia, admin)) {
            como(outra).get("/api/medicoes").then().statusCode(200).body("", empty());
            como(outra).get("/api/metas").then().statusCode(200).body("preMax", equalTo(130));
        }
    }

    @Test
    void conviteCriaContaComumEValeUmaVez() {
        String token = convite();
        String email = novoEmail();
        Response criada = usar(token, " Ana ", email.toUpperCase(), SENHA);
        criada.then().statusCode(200).body("nome", equalTo("Ana")).body("email", equalTo(email))
                .body("papel", equalTo("USUARIO"));
        assertTrue(criada.getDetailedCookie("sessao").isHttpOnly());
        ContaResourceTest.entrar(email, SENHA).then().statusCode(200);
        usar(token, "Bia", novoEmail(), SENHA).then().statusCode(410);
    }

    @Test
    void usosSimultaneosDoConviteCriamUmaConta() {
        String token = convite();
        long criadas = IntStream.range(0, 6).parallel()
                .filter(i -> usar(token, "Teste", novoEmail(), SENHA).statusCode() == 200).count();
        assertEquals(1, criadas);
    }

    @Test
    void emailRepetidoEmConvitesSimultaneosCriaUmaConta() {
        String email = novoEmail();
        List<String> convites = List.of(convite(), convite(), convite(), convite());
        List<Integer> respostas = convites.parallelStream()
                .map(t -> usar(t, "Teste", email, SENHA).statusCode()).sorted().toList();
        assertEquals(List.of(200, 409, 409, 409), respostas);
    }

    @Test
    void dadosRecusadosNaoGastamOConvite() {
        String token = convite();
        usar(token, "Ana", novoEmail(), "curta").then().statusCode(400);
        usar(token, "Ana", novoEmail(), "é".repeat(40)).then().statusCode(400);
        usar(token, " ", novoEmail(), SENHA).then().statusCode(400);
        usar(token, "Ana", null, SENHA).then().statusCode(400);
        usar(token, "Ana", "sem-arroba", SENHA).then().statusCode(400);
        usar(token, "Ana", ContaResourceTest.EMAIL, SENHA).then().statusCode(409);
        usar(token, "Ana", novoEmail(), SENHA).then().statusCode(200);
    }

    @Test
    void linkVencidoOuInventadoNaoVale() {
        String token = convite();
        QuarkusTransaction.requiringNew().run(() -> LinkAcesso.update("expiraEm = ?1 where tokenHash = ?2",
                Instant.now().minusSeconds(1), Tokens.hash(token)));
        usar(token, "Ana", novoEmail(), SENHA).then().statusCode(410);
        usar("inventado", "Ana", novoEmail(), SENHA).then().statusCode(410);
    }

    @Test
    void validadeDependeDoTipo() {
        String id = criarConta(novoEmail()).path("id");
        String convite = como(admin).body(Map.of("tipo", "CONVITE")).post("/api/admin/links").path("expiraEm");
        String senha = pedirNovaSenha(id).path("expiraEm");
        assertEquals(7, Duration.between(Instant.now(), Instant.parse(convite)).plusMinutes(1).toDays());
        assertEquals(1, Duration.between(Instant.now(), Instant.parse(senha)).plusMinutes(1).toHours());
    }

    @Test
    void novaSenhaTrocaASenhaEEncerraSessoesAntigas() {
        String email = novoEmail();
        Response conta = criarConta(email);
        String antigo = pedirNovaSenha(conta.path("id")).path("token");
        String token = pedirNovaSenha(conta.path("id")).path("token");
        usar(antigo, null, null, "outra-senha-456").then().statusCode(410);

        for (int i = 0; i <= LimiteDeTentativas.MAXIMO; i++) {
            ContaResourceTest.entrar(email, "esquecida");
        }
        Response troca = usar(token, null, null, "outra-senha-456");
        troca.then().statusCode(200).body("email", equalTo(email));

        ContaResourceTest.eu(conta.getCookie("sessao")).then().statusCode(401);
        ContaResourceTest.eu(troca.getCookie("sessao")).then().statusCode(200);
        ContaResourceTest.entrar(email, SENHA).then().statusCode(401);
        ContaResourceTest.entrar(email, "outra-senha-456").then().statusCode(200);
        usar(token, null, null, "mais-uma-senha-789").then().statusCode(410);
    }

    @Test
    void desativarCortaOAcessoEReativarNaoReviveSessoesNemLinks() {
        String email = novoEmail();
        Response conta = criarConta(email);
        String id = conta.path("id");
        String token = pedirNovaSenha(id).path("token");

        mudarSituacao(id, false).then().statusCode(200).body("ativo", equalTo(false));
        ContaResourceTest.entrar(email, SENHA).then().statusCode(401);
        pedirNovaSenha(id).then().statusCode(409);

        mudarSituacao(id, true).then().statusCode(200);
        ContaResourceTest.eu(conta.getCookie("sessao")).then().statusCode(401);
        usar(token, null, null, SENHA).then().statusCode(410);
        ContaResourceTest.entrar(email, SENHA).then().statusCode(200);
    }

    @Test
    void administradorNaoSeDesativa() {
        String id = ContaResourceTest.eu(admin).path("id");
        mudarSituacao(id, false).then().statusCode(409);
        ContaResourceTest.eu(admin).then().statusCode(200);
    }

    @Test
    void recusaPedidosDeAdministracaoInvalidos() {
        String ninguem = UUID.randomUUID().toString();
        pedirNovaSenha(ninguem).then().statusCode(404);
        mudarSituacao(ninguem, false).then().statusCode(404);
        como(admin).body(Map.of("tipo", "NOVA_SENHA")).post("/api/admin/links").then().statusCode(400);
        como(admin).body(Map.of("tipo", "CONVITE", "usuarioId", ninguem)).post("/api/admin/links")
                .then().statusCode(400);
        como(admin).body("{}").patch("/api/admin/usuarios/" + ninguem).then().statusCode(400);
    }

    @Test
    void administracaoSoParaAdministrador() {
        String email = novoEmail();
        Response conta = criarConta(email);
        String sessao = conta.getCookie("sessao");
        como(sessao).get("/api/admin/usuarios").then().statusCode(403);
        como(sessao).body(Map.of("tipo", "CONVITE")).post("/api/admin/links").then().statusCode(403);
        como(sessao).body(Map.of("ativo", true)).patch("/api/admin/usuarios/" + conta.path("id"))
                .then().statusCode(403);
        given().get("/api/admin/usuarios").then().statusCode(401);

        Response lista = como(admin).get("/api/admin/usuarios");
        lista.then().statusCode(200).body("email", hasItem(email));
        assertFalse(lista.asString().toLowerCase().contains("senha"));
    }
}
