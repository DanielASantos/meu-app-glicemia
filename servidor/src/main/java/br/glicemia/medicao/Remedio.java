package br.glicemia.medicao;

import jakarta.persistence.Embeddable;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

@Embeddable
public record Remedio(@NotBlank @Size(max = 100) String nome, @Size(max = 50) String dose) {
}
