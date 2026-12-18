package br.glicemia.conta;

import java.nio.charset.StandardCharsets;

import io.quarkus.elytron.security.common.BcryptUtil;

public final class Senhas {

    public static final int MINIMO = 10;
    /** O bcrypt ignora o que passa de 72 bytes. */
    public static final int MAXIMO_BYTES = 72;

    private static final int CUSTO = 12;
    private static final String HASH_FICTICIO = gerarHash("senha-ficticia");

    private Senhas() {
    }

    public static boolean aceitavel(String senha) {
        return senha.length() >= MINIMO && cabeNoBcrypt(senha);
    }

    public static String gerarHash(String senha) {
        return BcryptUtil.bcryptHash(senha, CUSTO);
    }

    /** Com hash nulo, gasta o mesmo tempo, para não revelar se o e-mail existe. */
    public static boolean confere(String senha, String hash) {
        boolean igual = BcryptUtil.matches(senha, hash == null ? HASH_FICTICIO : hash);
        return igual && hash != null && cabeNoBcrypt(senha);
    }

    private static boolean cabeNoBcrypt(String senha) {
        return senha.getBytes(StandardCharsets.UTF_8).length <= MAXIMO_BYTES;
    }
}
