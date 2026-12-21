import { Component, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NonNullableFormBuilder, ReactiveFormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { Conta } from '../conta/conta';
import { Instalacao } from '../local/instalacao';
import { Metas } from '../medicao/medicao';
import { mensagemDeErro } from '../medicao/medicoes';
import { MinhasMetas } from '../medicao/metas';

@Component({
  imports: [ReactiveFormsModule, RouterLink],
  selector: 'app-configuracoes',
  styleUrl: './configuracoes.css',
  templateUrl: './configuracoes.html',
})
export class Configuracoes {
  private readonly metas = inject(MinhasMetas);

  protected readonly instalacao = inject(Instalacao);
  protected readonly usuario = inject(Conta).usuario;
  protected readonly pronto = signal(false);
  protected readonly ocupado = signal(false);
  protected readonly salvas = signal(false);
  protected readonly erro = signal('');
  protected readonly formulario = inject(NonNullableFormBuilder).group({
    limiteBaixo: '',
    preMin: '',
    preMax: '',
    posMax: '',
  });

  constructor() {
    this.formulario.valueChanges.pipe(takeUntilDestroyed()).subscribe(() => {
      this.salvas.set(false);
      this.erro.set('');
    });
    void this.carregar();
  }

  protected async carregar(): Promise<void> {
    await this.enviar(async () => {
      const m = await this.metas.carregar();
      this.formulario.setValue({
        limiteBaixo: String(m.limiteBaixo),
        preMin: String(m.preMin),
        preMax: String(m.preMax),
        posMax: String(m.posMax),
      });
      this.pronto.set(true);
    });
  }

  protected async salvar(): Promise<void> {
    if (this.ocupado()) return;
    this.salvas.set(false);
    const f = this.formulario.getRawValue();
    const metas: Metas = {
      limiteBaixo: lerMeta(f.limiteBaixo),
      preMin: lerMeta(f.preMin),
      preMax: lerMeta(f.preMax),
      posMax: lerMeta(f.posMax),
    };
    const problema = conferir(metas);
    if (problema) {
      this.erro.set(problema);
      return;
    }
    await this.enviar(async () => {
      await this.metas.salvar(metas);
      this.salvas.set(true);
    });
  }

  private async enviar(acao: () => Promise<void>): Promise<void> {
    this.erro.set('');
    this.ocupado.set(true);
    try {
      await acao();
    } catch (erro) {
      this.erro.set(mensagemDeErro(erro));
    } finally {
      this.ocupado.set(false);
    }
  }
}

const lerMeta = (texto: string) => (/^\d+$/.test(texto.trim()) ? Number(texto) : NaN);

function conferir(m: Metas): string {
  if (Object.values(m).some((n) => !(n >= 10 && n <= 999))) {
    return 'Preencha todas as metas com números de 10 a 999.';
  }
  if (m.preMin >= m.preMax) return 'Em jejum e antes da refeição, "De" deve ser menor que "Até".';
  if (m.limiteBaixo > m.preMin) {
    return 'O limite de "Baixo" não pode passar do início da meta de jejum e antes da refeição.';
  }
  if (m.posMax < m.preMax) {
    return 'A meta depois da refeição não pode ser menor que a de jejum e antes da refeição.';
  }
  return '';
}
