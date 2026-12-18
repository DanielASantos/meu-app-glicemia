package br.glicemia.conta;

import java.time.Duration;
import java.time.Instant;
import java.util.HashMap;
import java.util.Map;

import jakarta.enterprise.context.ApplicationScoped;

/** Limita tentativas de login por e-mail. Fica em memória, pois há uma só instância do servidor. */
@ApplicationScoped
public class LimiteDeTentativas {

    static final int MAXIMO = 10;
    private static final Duration JANELA = Duration.ofMinutes(15);

    private record Contagem(int total, Instant fim) {
    }

    private final Map<String, Contagem> contagens = new HashMap<>();

    /** Conta a tentativa antes de conferir a senha, para pedidos simultâneos não furarem o limite. */
    public synchronized boolean permitir(String email) {
        Instant agora = Instant.now();
        contagens.values().removeIf(c -> !c.fim().isAfter(agora));
        String chave = Usuario.normalizar(email);
        Contagem atual = contagens.getOrDefault(chave, new Contagem(0, agora.plus(JANELA)));
        if (atual.total() >= MAXIMO) {
            return false;
        }
        contagens.put(chave, new Contagem(atual.total() + 1, atual.fim()));
        return true;
    }

    public synchronized void zerar(String email) {
        contagens.remove(Usuario.normalizar(email));
    }
}
