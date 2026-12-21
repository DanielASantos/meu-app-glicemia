import { Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { fusoAtual, nomeDoDia, paraLocal } from '../datas';
import { Faixa, Medicao, nomeMomento, textoValor } from '../medicao';
import { Medicoes, mensagemDeErro } from '../medicoes';
import { MinhasMetas } from '../metas';

const DIAS_POR_VEZ = 14;

@Component({
  imports: [RouterLink],
  selector: 'app-historico',
  styleUrl: './historico.css',
  templateUrl: './historico.html',
})
export class Historico {
  private readonly medicoes = inject(Medicoes);
  private readonly metas = inject(MinhasMetas);

  protected readonly carregando = signal(true);
  protected readonly erro = signal('');
  protected readonly limite = signal(DIAS_POR_VEZ);

  protected readonly dias = computed(() => {
    const hoje = paraLocal(new Date(), fusoAtual()).slice(0, 10);
    const grupos = new Map<string, ReturnType<typeof linha>[]>();
    for (const m of this.medicoes.lista()) {
      const [dia, hora] = paraLocal(new Date(m.medidoEm), m.fuso).split('T');
      if (!grupos.has(dia)) grupos.set(dia, []);
      grupos.get(dia)!.push(linha(m, hora, this.metas.faixa(m)));
    }
    return [...grupos]
      .sort(([a], [b]) => b.localeCompare(a))
      .map(([dia, linhas]) => ({ dia, nome: nomeDoDia(dia, hoje), linhas }));
  });

  constructor() {
    void this.carregar();
  }

  protected async carregar(): Promise<void> {
    this.carregando.set(true);
    this.erro.set('');
    try {
      await Promise.all([this.medicoes.atualizar(), this.metas.carregar()]);
    } catch (erro) {
      this.erro.set(mensagemDeErro(erro));
    } finally {
      this.carregando.set(false);
    }
  }

  protected mostrarMais(): void {
    this.limite.update((n) => n + DIAS_POR_VEZ);
  }
}

function linha(m: Medicao, hora: string, faixa: Faixa | null) {
  const numero = (n: number) => n.toLocaleString('pt-BR');
  const detalhes = [
    m.insulinaBasal !== null && `Basal ${numero(m.insulinaBasal)} U`,
    m.insulinaRapida !== null && `Rápida ${numero(m.insulinaRapida)} U`,
    m.refeicao,
    m.carboidratosG !== null && `${m.carboidratosG} g de carboidratos`,
    ...m.remedios.map((r) => [r.nome, r.dose].filter(Boolean).join(' ')),
    m.notas,
  ].filter(Boolean);
  return {
    id: m.id,
    hora,
    valor: textoValor(m),
    momento: nomeMomento(m.momento),
    faixa,
    detalhes: detalhes.join(' · '),
  };
}
