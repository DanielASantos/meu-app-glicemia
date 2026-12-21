import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { DestroyRef, Injectable, inject, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { banco } from '../local/banco';

export interface Usuario {
  id: string;
  nome: string;
  email: string;
  papel: 'ADMIN' | 'USUARIO';
}

/** A conta em uso fica guardada no aparelho, para o app abrir sem internet. */
@Injectable({ providedIn: 'root' })
export class Conta {
  private readonly http = inject(HttpClient);
  private readonly _usuario = signal<Usuario | null>(null);
  readonly usuario = this._usuario.asReadonly();

  private readonly outrasAbas = new BroadcastChannel('glicemia-conta');

  constructor() {
    // Outra aba entrou ou saiu. Recarregar evita mostrar dados da conta anterior.
    this.outrasAbas.onmessage = () => location.reload();
    inject(DestroyRef).onDestroy(() => this.outrasAbas.close());
  }

  /**
   * Primeiro o que está no aparelho. Se a sessão tiver vencido, quem descobre é a
   * sincronização, sem impedir a pessoa de registrar.
   */
  async carregar(): Promise<Usuario | null> {
    if (this._usuario()) return this._usuario();
    const guardado = await banco.conta.get('atual');
    if (guardado) {
      const { chave: _, ...usuario } = guardado;
      this._usuario.set(usuario);
      return usuario;
    }
    try {
      await this.usar(await firstValueFrom(this.http.get<Usuario>('/api/eu')));
    } catch (erro) {
      if (!(erro instanceof HttpErrorResponse && erro.status === 401)) throw erro;
    }
    return this._usuario();
  }

  async entrar(email: string, senha: string): Promise<void> {
    await this.usar(await firstValueFrom(this.http.post<Usuario>('/api/sessao', { email, senha })));
  }

  /** Cria a conta ou troca a senha, conforme o link, e já entra. */
  async usarLink(dados: {
    token: string;
    nome?: string;
    email?: string;
    senha: string;
  }): Promise<void> {
    await this.usar(await firstValueFrom(this.http.post<Usuario>('/api/links/usar', dados)));
  }

  /** Encerra a sessão e apaga os dados deste aparelho, inclusive o que não foi enviado. */
  async sair(): Promise<void> {
    const dono = this._usuario()!.id;
    // Sem resposta do servidor, nada é apagado: a sessão continuaria aberta no navegador.
    await firstValueFrom(this.http.delete('/api/sessao'));
    await banco.transaction('rw', banco.tables, async () => {
      await banco.conta.clear();
      await banco.medicoes.where({ dono }).delete();
      await banco.recebido.delete(dono);
    });
    this._usuario.set(null);
    this.outrasAbas.postMessage('');
  }

  private async usar({ id, nome, email, papel }: Usuario): Promise<void> {
    const usuario = { id, nome, email, papel };
    const mudou = await banco.transaction('rw', banco.tables, async () => {
      const anterior = await banco.conta.get('atual');
      await banco.conta.put({ ...usuario, chave: 'atual' });
      // Da conta anterior fica só o que falta enviar, à espera de um novo login dela.
      await banco.medicoes.filter((m) => m.dono !== id && !m.pendente).delete();
      await banco.recebido.where('dono').notEqual(id).delete();
      return anterior?.id !== id;
    });
    this._usuario.set(usuario);
    if (mudou) this.outrasAbas.postMessage('');
  }
}
