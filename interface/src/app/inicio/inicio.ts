import { Component, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { Conta } from '../conta/conta';

@Component({
  selector: 'app-inicio',
  styleUrl: './inicio.css',
  templateUrl: './inicio.html',
})
export class Inicio {
  private readonly conta = inject(Conta);
  private readonly router = inject(Router);

  protected readonly usuario = this.conta.usuario;
  protected readonly erro = signal('');

  protected async sair(): Promise<void> {
    this.erro.set('');
    try {
      await this.conta.sair();
      await this.router.navigateByUrl('/entrar');
    } catch {
      this.erro.set('Não foi possível sair. Verifique a conexão e tente de novo.');
    }
  }
}
