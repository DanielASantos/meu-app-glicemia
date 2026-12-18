package br.glicemia.conta;

import static io.restassured.RestAssured.given;
import static org.hamcrest.Matchers.equalTo;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.time.Instant;
import java.util.Map;
import java.util.UUID;

import org.junit.jupiter.api.Test;

import io.quarkus.narayana.jta.QuarkusTransaction;
import io.quarkus.test.junit.QuarkusTest;
import io.restassured.response.Response;

@QuarkusTest
class ContaResourceTest {

    static final String EMAIL = "admin@teste.local";
    static final String SENHA = "senha-de-teste-123";

    static Response entrar(String email, String senha) {
        return given().header("X-Glicemia", "1").contentType("application/json")
                .body(Map.of("email", email, "senha", senha)).post("/api/sessao");
    }

    static Response eu(String token) {
        return given().cookie("sessao", token).get("/api/eu");
    }

    @Test
    void entraConsultaContaESai() {
        Response login = entrar(" ADMIN@teste.local ", SENHA);
        login.then().statusCode(200).body("email", equalTo(EMAIL)).body("papel", equalTo("ADMIN"));
        assertFalse(login.asString().toLowerCase().contains("hash"));

        var cookie = login.getDetailedCookie("sessao");
        assertTrue(cookie.isHttpOnly());
        assertTrue(cookie.isSecured());
        assertTrue("Strict".equalsIgnoreCase(cookie.getSameSite()));

        eu(cookie.getValue()).then().statusCode(200).body("nome", equalTo("Admin Teste"));

        given().header("X-Glicemia", "1").cookie("sessao", cookie.getValue())
                .delete("/api/sessao").then().statusCode(204);
        eu(cookie.getValue()).then().statusCode(401);
    }

    @Test
    void recusaCredenciaisErradas() {
        entrar(EMAIL, "senha-errada").then().statusCode(401);
        entrar("ninguem@teste.local", SENHA).then().statusCode(401);
        entrar(EMAIL, "").then().statusCode(400);
    }

    @Test
    void exigeLogin() {
        given().get("/api/eu").then().statusCode(401);
        eu("token-invalido").then().statusCode(401);
    }

    @Test
    void cookieVencidoNaoImpedeNovoLogin() {
        given().header("X-Glicemia", "1").cookie("sessao", "token-vencido").contentType("application/json")
                .body(Map.of("email", EMAIL, "senha", SENHA)).post("/api/sessao").then().statusCode(200);
    }

    @Test
    void sessaoExpiradaNaoVale() {
        String token = entrar(EMAIL, SENHA).getCookie("sessao");
        QuarkusTransaction.requiringNew()
                .run(() -> Sessao.update("expiraEm = ?1", Instant.now().minusSeconds(1)));
        eu(token).then().statusCode(401);
    }

    @Test
    void contaDesativadaPerdeAcesso() {
        String email = "inativo@teste.local";
        QuarkusTransaction.requiringNew().run(() -> {
            Usuario u = new Usuario();
            u.id = UUID.randomUUID();
            u.nome = "Teste";
            u.email = email;
            u.senhaHash = Senhas.gerarHash(SENHA);
            u.papel = Papel.USUARIO;
            u.persist();
        });
        String token = entrar(email, SENHA).getCookie("sessao");
        eu(token).then().statusCode(200);
        QuarkusTransaction.requiringNew().run(() -> Usuario.update("ativo = false where email = ?1", email));
        eu(token).then().statusCode(401);
        entrar(email, SENHA).then().statusCode(401);
    }

    @Test
    void recusaPedidoSemCabecalhoProprio() {
        given().contentType("application/json").body(Map.of("email", EMAIL, "senha", SENHA))
                .post("/api/sessao").then().statusCode(403);
    }

    @Test
    void limitaTentativas() {
        String alvo = "alvo@teste.local";
        for (int i = 0; i < LimiteDeTentativas.MAXIMO; i++) {
            entrar(alvo, "errada").then().statusCode(401);
        }
        entrar(alvo, "errada").then().statusCode(429);
        entrar(EMAIL, SENHA).then().statusCode(200);
    }
}
