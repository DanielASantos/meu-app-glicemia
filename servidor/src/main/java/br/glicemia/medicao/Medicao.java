package br.glicemia.medicao;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;

import io.quarkus.hibernate.orm.panache.PanacheEntityBase;
import jakarta.persistence.CollectionTable;
import jakarta.persistence.Column;
import jakarta.persistence.ElementCollection;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.OrderColumn;

@Entity
public class Medicao extends PanacheEntityBase {

    @Id
    public UUID id;
    @Column(name = "usuario_id")
    public UUID usuarioId;
    @Column(name = "valor_mg_dl")
    public Integer valorMgDl;
    @Enumerated(EnumType.STRING)
    public Leitura leitura;
    @Column(name = "medido_em")
    public Instant medidoEm;
    public String fuso;
    @Enumerated(EnumType.STRING)
    public Momento momento;
    @Column(name = "insulina_basal", precision = 4, scale = 1)
    public BigDecimal insulinaBasal;
    @Column(name = "insulina_rapida", precision = 4, scale = 1)
    public BigDecimal insulinaRapida;
    public String refeicao;
    @Column(name = "carboidratos_g")
    public Integer carboidratosG;
    public String notas;
    @ElementCollection
    @CollectionTable(name = "medicao_remedio", joinColumns = @JoinColumn(name = "medicao_id"))
    @OrderColumn(name = "ordem")
    public List<Remedio> remedios = new ArrayList<>();
    @Column(name = "editado_em")
    public Instant editadoEm;
    public boolean excluido;
    public long revisao;
}
