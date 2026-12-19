package br.glicemia.medicao;

import java.math.BigDecimal;
import java.time.DateTimeException;
import java.time.Duration;
import java.time.Instant;
import java.time.ZoneId;
import java.time.temporal.ChronoUnit;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

import br.glicemia.conta.Usuario;
import jakarta.enterprise.context.ApplicationScoped;
import jakarta.persistence.LockModeType;
import jakarta.transaction.Transactional;
import jakarta.validation.Valid;
import jakarta.validation.constraints.AssertTrue;
import jakarta.validation.constraints.DecimalMax;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Digits;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

@ApplicationScoped
public class Medicoes {

    public record Entrada(
            @Min(10) @Max(999) Integer valorMgDl,
            @NotNull Leitura leitura,
            @NotNull Instant medidoEm,
            @NotNull @Size(max = 64) String fuso,
            @NotNull Momento momento,
            @DecimalMin("0.5") @DecimalMax("300") @Digits(integer = 3, fraction = 1) BigDecimal insulinaBasal,
            @DecimalMin("0.5") @DecimalMax("300") @Digits(integer = 3, fraction = 1) BigDecimal insulinaRapida,
            @Size(max = 500) String refeicao,
            @Min(0) @Max(1000) Integer carboidratosG,
            @Size(max = 1000) String notas,
            @NotNull @Size(max = 20) List<@NotNull @Valid Remedio> remedios,
            @NotNull Instant editadoEm,
            boolean excluido) {

        @AssertTrue(message = "deve haver valor somente quando a leitura é NORMAL")
        public boolean isValorCoerente() {
            return excluido || leitura == null || (leitura == Leitura.NORMAL) == (valorMgDl != null);
        }

        /** Tolera um dia no futuro, porque o relógio do aparelho pode estar adiantado. */
        @AssertTrue(message = "data fora do intervalo aceito")
        public boolean isDataAceitavel() {
            return medidoEm == null || (medidoEm.isAfter(Instant.parse("2000-01-01T00:00:00Z"))
                    && medidoEm.isBefore(Instant.now().plus(Duration.ofDays(1))));
        }

        @AssertTrue(message = "fuso desconhecido")
        public boolean isFusoConhecido() {
            try {
                return fuso == null || ZoneId.of(fuso) != null;
            } catch (DateTimeException e) {
                return false;
            }
        }
    }

    public record Saida(UUID id, Integer valorMgDl, Leitura leitura, Instant medidoEm, String fuso, Momento momento,
            BigDecimal insulinaBasal, BigDecimal insulinaRapida, String refeicao, Integer carboidratosG, String notas,
            List<Remedio> remedios, Instant editadoEm, boolean excluido, long revisao) {

        static Saida de(Medicao m) {
            return new Saida(m.id, m.valorMgDl, m.leitura, m.medidoEm, m.fuso, m.momento, m.insulinaBasal,
                    m.insulinaRapida, m.refeicao, m.carboidratosG, m.notas, List.copyOf(m.remedios), m.editadoEm,
                    m.excluido, m.revisao);
        }
    }

    /** Alterações posteriores à revisão dada, inclusive exclusões, da mais antiga à mais nova. */
    @Transactional
    public List<Saida> desde(UUID usuarioId, long revisao) {
        return Medicao.<Medicao>list("from Medicao m left join fetch m.remedios "
                + "where m.usuarioId = ?1 and m.revisao > ?2 order by m.revisao", usuarioId, revisao)
                .stream().map(Saida::de).toList();
    }

    /**
     * Grava se a edição for mais nova que a guardada e devolve o estado que ficou valendo.
     * Vazio quando a medição é de outra pessoa.
     */
    @Transactional
    public Optional<Saida> salvar(UUID usuarioId, UUID id, Entrada entrada) {
        // A trava faz as revisões serem confirmadas em ordem. Sem ela, um aparelho poderia
        // ler a revisão 6 antes de a 5 existir e nunca receber a 5.
        Usuario usuario = Usuario.findById(usuarioId, LockModeType.PESSIMISTIC_WRITE);
        Medicao medicao = Medicao.findById(id);
        if (medicao != null && !medicao.usuarioId.equals(usuarioId)) {
            return Optional.empty();
        }
        Instant agora = Instant.now().truncatedTo(ChronoUnit.MILLIS);
        Instant editadoEm = entrada.editadoEm().isAfter(agora) ? agora : entrada.editadoEm();
        if (medicao != null && !editadoEm.isAfter(medicao.editadoEm)) {
            return Optional.of(Saida.de(medicao));
        }
        boolean nova = medicao == null;
        if (nova) {
            medicao = new Medicao();
            medicao.id = id;
            medicao.usuarioId = usuarioId;
        }
        copiar(entrada, medicao);
        medicao.editadoEm = editadoEm;
        medicao.revisao = ++usuario.revisaoAtual;
        if (nova) {
            medicao.persist();
        }
        return Optional.of(Saida.de(medicao));
    }

    /** Na exclusão, apaga o conteúdo e deixa só o necessário para avisar os outros aparelhos. */
    private static void copiar(Entrada e, Medicao m) {
        boolean fica = !e.excluido();
        m.excluido = e.excluido();
        m.leitura = fica ? e.leitura() : Leitura.NORMAL;
        m.medidoEm = e.medidoEm();
        m.fuso = e.fuso();
        m.momento = fica ? e.momento() : Momento.OUTRO;
        m.valorMgDl = fica ? e.valorMgDl() : null;
        m.insulinaBasal = fica ? e.insulinaBasal() : null;
        m.insulinaRapida = fica ? e.insulinaRapida() : null;
        m.refeicao = fica ? e.refeicao() : null;
        m.carboidratosG = fica ? e.carboidratosG() : null;
        m.notas = fica ? e.notas() : null;
        m.remedios.clear();
        if (fica) {
            m.remedios.addAll(e.remedios());
        }
    }
}
