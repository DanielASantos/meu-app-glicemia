import { NgTemplateOutlet } from '@angular/common';
import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Component, inject, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { Conta, Usuario } from '../conta/conta';
import { mensagemDeErro } from '../medicao/medicoes';

interface ContaListada extends Usuario {
  ativo: boolean;
}

interface LinkGerado {
  /** Nulo no convite. */
  contaId: string | null;
  titulo: string;
  endereco: string;
  validade: string;
}

@Component({
  imports: [NgTemplateOutlet],
  selector: 'app-administracao',
  styleUrl: './administracao.css',
  templateUrl: './administracao.html',
})
export class Administracao {
  private readonly http = inject(HttpClient);

  protected readonly usuario = inject(Conta).usuario;
  protected readonly contas = signal<ContaListada[]>([]);
  protected readonly ocupado = signal(false);
  protected readonly erro = signal('');
  protected readonly link = signal<LinkGerado | null>(null);
  protected readonly copiado = signal('');
  /** Conta à espera de confirmação para ser desativada. */
  protected readonly confirmando = signal<string | null>(null);

  constructor() {
    void this.carregar();
  }

  protected async carregar(): Promise<void> {
    await this.enviar(async () => {
      this.contas.set(await firstValueFrom(this.http.get<ContaListada[]>('/api/admin/usuarios')));
    });
  }

  protected gerarConvite(): Promise<void> {
    return this.gerar({ tipo: 'CONVITE' }, '/convite', 'Link de convite', null);
  }

  protected gerarNovaSenha(conta: ContaListada): Promise<void> {
    return this.gerar(
      { tipo: 'NOVA_SENHA', usuarioId: conta.id },
      '/nova-senha',
      `Link de nova senha para ${conta.nome}`,
      conta.id,
    );
  }

  protected async mudarSituacao(conta: ContaListada, ativo: boolean): Promise<void> {
    await this.enviar(async () => {
      const mudada = await firstValueFrom(
        this.http.patch<ContaListada>(`/api/admin/usuarios/${conta.id}`, { ativo }),
      );
      this.contas.update((lista) => lista.map((c) => (c.id === mudada.id ? mudada : c)));
      // Desativar cancela o link de nova senha que estiver na tela.
      if (this.link()?.contaId === conta.id) this.link.set(null);
    });
    this.confirmando.set(null);
  }

  protected async copiar(campo: HTMLInputElement): Promise<void> {
    try {
      await navigator.clipboard.writeText(campo.value);
      this.copiado.set('Link copiado.');
    } catch {
      // Sem HTTPS ou sem permissão, a cópia fica por conta da pessoa.
      campo.focus();
      this.copiado.set('Link selecionado. Copie manualmente.');
    }
  }

  private async gerar(
    pedido: { tipo: string; usuarioId?: string },
    caminho: string,
    titulo: string,
    contaId: string | null,
  ): Promise<void> {
    this.link.set(null);
    this.copiado.set('');
    await this.enviar(async () => {
      const novo = await firstValueFrom(
        this.http.post<{ token: string; expiraEm: string }>('/api/admin/links', pedido),
      );
      this.link.set({
        contaId,
        titulo,
        endereco: `${location.origin}${caminho}#${novo.token}`,
        validade: new Intl.DateTimeFormat('pt-BR', {
          dateStyle: 'short',
          timeStyle: 'short',
        }).format(new Date(novo.expiraEm)),
      });
    });
  }

  private async enviar(acao: () => Promise<void>): Promise<void> {
    this.erro.set('');
    this.ocupado.set(true);
    try {
      await acao();
    } catch (erro) {
      const mudou = erro instanceof HttpErrorResponse && [404, 409].includes(erro.status);
      this.erro.set(
        mudou ? 'Esta conta mudou. Recarregue a página e tente de novo.' : mensagemDeErro(erro),
      );
    } finally {
      this.ocupado.set(false);
    }
  }
}
