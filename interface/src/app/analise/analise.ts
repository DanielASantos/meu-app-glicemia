import { Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Sincronizacao } from '../local/sincronizacao';
import { fusoAtual, nomeDoDia, paraLocal } from '../medicao/datas';
import { nomeMomento, textoValor } from '../medicao/medicao';
import { Medicoes } from '../medicao/medicoes';
import { MinhasMetas } from '../medicao/metas';
import { Grafico } from './grafico/grafico';
import { PERIODOS, Periodo, resumir } from './resumo';

@Component({
  imports: [Grafico, RouterLink],
  selector: 'app-analise',
  styleUrl: './analise.css',
  templateUrl: './analise.html',
})
export class Analise {
  private readonly medicoes = inject(Medicoes);
  protected readonly metas = inject(MinhasMetas);
  private readonly sincronizacao = inject(Sincronizacao);

  protected readonly periodos = PERIODOS;
  protected readonly periodo = signal<Periodo>(14);
  protected readonly carregando = computed(
    () => !this.medicoes.prontas() || this.sincronizacao.ocupada(),
  );

  private readonly hoje = paraLocal(new Date(), fusoAtual()).slice(0, 10);
  protected readonly resumo = computed(() =>
    resumir(this.medicoes.lista(), this.metas.atuais(), this.periodo(), this.hoje),
  );

  /** A mesma informação do gráfico, em texto, da mais recente à mais antiga. */
  protected readonly linhas = computed(() =>
    this.resumo()
      .pontos.map((p) => ({
        id: p.medicao.id,
        dia: nomeDoDia(p.dia, this.hoje),
        hora: p.hora,
        valor: textoValor(p.medicao),
        momento: nomeMomento(p.medicao.momento),
        faixa: p.faixa,
      }))
      .reverse(),
  );

  constructor() {
    void this.sincronizacao.agora();
  }

  protected medicoesTexto(n: number): string {
    return n === 1 ? '1 medição' : `${n} medições`;
  }
}
