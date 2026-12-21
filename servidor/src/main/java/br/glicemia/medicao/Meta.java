package br.glicemia.medicao;

import java.util.UUID;

import io.quarkus.hibernate.orm.panache.PanacheEntityBase;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;

/** Metas de quem já as alterou. Sem registro, valem os valores iniciais. */
@Entity
public class Meta extends PanacheEntityBase {

    @Id
    @Column(name = "usuario_id")
    public UUID usuarioId;
    @Column(name = "limite_baixo")
    public int limiteBaixo = 70;
    @Column(name = "pre_min")
    public int preMin = 80;
    @Column(name = "pre_max")
    public int preMax = 130;
    @Column(name = "pos_max")
    public int posMax = 180;
}
