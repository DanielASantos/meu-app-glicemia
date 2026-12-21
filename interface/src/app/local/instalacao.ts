import { Injectable, signal } from '@angular/core';

/** Evento do Chrome e do Edge, ainda fora dos tipos do TypeScript. */
interface ConviteDeInstalacao extends Event {
  prompt(): Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

@Injectable({ providedIn: 'root' })
export class Instalacao {
  private convite: ConviteDeInstalacao | null = null;

  readonly instalado = signal(window.matchMedia?.('(display-mode: standalone)').matches ?? false);
  /** O navegador permite instalar por um botão do próprio app. */
  readonly temBotao = signal(false);

  constructor() {
    window.addEventListener('beforeinstallprompt', (evento) => {
      evento.preventDefault();
      this.convite = evento as ConviteDeInstalacao;
      this.temBotao.set(true);
    });
    window.addEventListener('appinstalled', () => this.instalado.set(true));
  }

  async instalar(): Promise<void> {
    const convite = this.convite;
    this.convite = null; // só pode ser usado uma vez
    this.temBotao.set(false);
    await convite?.prompt();
  }
}
