import { Component, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { filter, fromEvent, interval, merge } from 'rxjs';
import { Conta } from '../conta/conta';
import { Sincronizacao } from '../local/sincronizacao';
import { Medicoes } from '../medicao/medicoes';

@Component({
  imports: [RouterLink, RouterLinkActive, RouterOutlet],
  selector: 'app-moldura',
  styleUrl: './moldura.css',
  templateUrl: './moldura.html',
})
export class Moldura {
  private readonly conta = inject(Conta);
  private readonly router = inject(Router);
  private readonly sincronizacao = inject(Sincronizacao);
  private readonly medicoes = inject(Medicoes);

  protected readonly usuario = this.conta.usuario;
  protected readonly situacao = this.sincronizacao.situacao;
  protected readonly pendentes = this.medicoes.pendentes;
  protected readonly recusadas = this.medicoes.recusadas;
  protected readonly erro = signal('');
  protected readonly saindo = signal(false);
  /** Quantas medições se perdem ao sair, à espera de confirmação. */
  protected readonly perdaAoSair = signal(0);

  constructor() {
    const voltou = fromEvent(document, 'visibilitychange').pipe(
      filter(() => document.visibilityState === 'visible'),
    );
    // O aviso de conexão não cobre um servidor que estava fora do ar.
    const novaTentativa = interval(60_000).pipe(filter(() => this.situacao() === 'semConexao'));
    merge(voltou, fromEvent(window, 'online'), novaTentativa)
      .pipe(takeUntilDestroyed())
      .subscribe(() => void this.sincronizacao.agora());
    void this.sincronizacao.agora();
    // Pede ao navegador para não limpar os dados locais por falta de espaço.
    void navigator.storage?.persist?.();
  }

  protected async sair(confirmado = false): Promise<void> {
    if (this.saindo()) return;
    this.erro.set('');
    this.saindo.set(true);
    try {
      await this.sincronizacao.agora();
      const perda = await this.medicoes.naoEnviadas();
      if (perda && this.situacao() === 'semConexao') {
        this.erro.set('Há medições por enviar. Conecte-se à internet antes de sair.');
        return;
      }
      if (perda && !confirmado) {
        this.perdaAoSair.set(perda);
        return;
      }
      await this.conta.sair();
      await this.router.navigateByUrl('/entrar');
    } catch {
      this.erro.set('Não foi possível sair. Verifique a conexão e tente de novo.');
    } finally {
      this.saindo.set(false);
    }
  }
}
