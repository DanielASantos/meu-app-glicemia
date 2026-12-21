import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Injectable, inject, signal } from '@angular/core';
import { TimeoutError, firstValueFrom, timeout } from 'rxjs';
import { Conta } from '../conta/conta';
import type { Medicao, Metas } from '../medicao/medicao';
import { ContaMudou, MedicaoLocal, banco, gravarDe } from './banco';

/** Folgado, porque um servidor gratuito pode demorar a acordar. */
const ESPERA_MAXIMA = 60_000;

/** Troca dados com o servidor, conforme a seção 6 do ARQUITETURA.md. */
@Injectable({ providedIn: 'root' })
export class Sincronizacao {
  private readonly http = inject(HttpClient);
  private readonly conta = inject(Conta);

  private emCurso: Promise<void> | null = null;
  private repetir = false;

  private readonly _ocupada = signal(false);
  readonly ocupada = this._ocupada.asReadonly();
  private readonly _situacao = signal<'ok' | 'semConexao' | 'semSessao'>('ok');
  /** Resultado da última tentativa. */
  readonly situacao = this._situacao.asReadonly();

  /** Nunca falha: o resultado fica em `situacao`. Chamada durante outra, faz mais uma volta. */
  agora(): Promise<void> {
    this.repetir = this.emCurso !== null;
    return (this.emCurso ??= this.executar());
  }

  private async executar(): Promise<void> {
    this._ocupada.set(true);
    do {
      this.repetir = false;
      await this.umaVolta();
    } while (this.repetir);
    this._ocupada.set(false);
    this.emCurso = null;
  }

  private async umaVolta(): Promise<void> {
    try {
      const dono = this.conta.usuario()?.id;
      if (dono) {
        await this.enviar(dono);
        await this.receber(dono);
      }
      this._situacao.set('ok');
    } catch (erro) {
      if (erro instanceof ContaMudou) return;
      const status = erro instanceof HttpErrorResponse ? erro.status : 0;
      // 409: o navegador está com a sessão de outra pessoa.
      this._situacao.set(status === 401 || status === 409 ? 'semSessao' : 'semConexao');
      if (!(erro instanceof HttpErrorResponse || erro instanceof TimeoutError)) console.error(erro);
    }
  }

  private async enviar(dono: string): Promise<void> {
    const fila = await banco.medicoes.where({ dono, pendente: 1 }).sortBy('editadoEm');
    for (const local of fila) {
      let salva: Medicao | null = null;
      try {
        salva = await this.pedir<Medicao>('PUT', `/api/medicoes/${local.id}`, dono, corpo(local));
      } catch (erro) {
        // Uma medição recusada não pode segurar as outras.
        const recusada = erro instanceof HttpErrorResponse && [400, 404].includes(erro.status);
        if (!recusada) throw erro;
      }
      await gravarDe(dono, async () => {
        const atual = await banco.medicoes.get(local.id);
        // Editada durante o envio: a versão nova vai na próxima volta.
        if (atual?.editadoEm !== local.editadoEm) return;
        await banco.medicoes.put(
          salva ? { ...salva, dono, pendente: 0 } : { ...atual, recusada: true },
        );
      });
    }
  }

  private async receber(dono: string): Promise<void> {
    const desde = (await banco.recebido.get(dono))?.ate ?? 0;
    const [novas, metas] = await Promise.all([
      this.pedir<Medicao[]>('GET', `/api/medicoes?desde=${desde}`, dono),
      this.pedir<Metas>('GET', '/api/metas', dono),
    ]);
    await gravarDe(dono, async () => {
      for (const nova of novas) {
        const local = await banco.medicoes.get(nova.id);
        // Uma edição ainda não enviada fica. Ao recebê-la, o servidor decide qual vale.
        if (local && (local.pendente || local.revisao > nova.revisao)) continue;
        await banco.medicoes.put({ ...nova, dono, pendente: 0 });
      }
      // Outra aba pode ter avançado mais. Voltar atrás só faria receber de novo, sem perda.
      await banco.recebido.put({
        dono,
        ate: Math.max(desde, ...novas.map((m) => m.revisao)),
        metas,
      });
    });
  }

  private pedir<T>(metodo: string, url: string, dono: string, body?: unknown): Promise<T> {
    return firstValueFrom(
      this.http
        .request<T>(metodo, url, { body, headers: { 'X-Conta': dono } })
        .pipe(timeout(ESPERA_MAXIMA)),
    );
  }
}

function corpo(m: MedicaoLocal) {
  const { id: _id, dono: _dono, pendente: _p, recusada: _r, revisao: _rev, ...dados } = m;
  return dados;
}
