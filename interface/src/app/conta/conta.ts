import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Injectable, inject, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';

export interface Usuario {
  id: string;
  nome: string;
  email: string;
  papel: 'ADMIN' | 'USUARIO';
}

@Injectable({ providedIn: 'root' })
export class Conta {
  private readonly http = inject(HttpClient);
  private readonly _usuario = signal<Usuario | null>(null);
  readonly usuario = this._usuario.asReadonly();

  /** Recupera a sessão após recarregar a página. Só trata 401 como "não logado". */
  async carregar(): Promise<Usuario | null> {
    if (this._usuario()) return this._usuario();
    try {
      this._usuario.set(await firstValueFrom(this.http.get<Usuario>('/api/eu')));
    } catch (erro) {
      if (!(erro instanceof HttpErrorResponse && erro.status === 401)) throw erro;
    }
    return this._usuario();
  }

  async entrar(email: string, senha: string): Promise<void> {
    this._usuario.set(
      await firstValueFrom(this.http.post<Usuario>('/api/sessao', { email, senha })),
    );
  }

  /** Cria a conta ou troca a senha, conforme o link, e já entra. */
  async usarLink(dados: {
    token: string;
    nome?: string;
    email?: string;
    senha: string;
  }): Promise<void> {
    this._usuario.set(await firstValueFrom(this.http.post<Usuario>('/api/links/usar', dados)));
  }

  async sair(): Promise<void> {
    await firstValueFrom(this.http.delete('/api/sessao'));
    this._usuario.set(null);
  }
}
