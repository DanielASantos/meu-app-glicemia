import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Injectable, computed, inject, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { Conta } from '../conta/conta';
import { DadosMedicao, Medicao } from './medicao';

interface Guardado {
  dono: string;
  porId: Map<string, Medicao>;
  /** Até onde as alterações do servidor já foram recebidas. */
  recebidoAte: number;
}

@Injectable({ providedIn: 'root' })
export class Medicoes {
  private readonly http = inject(HttpClient);
  private readonly conta = inject(Conta);
  private readonly _guardado = signal<Guardado>({ dono: '', porId: new Map(), recebidoAte: 0 });

  /** Da mais recente à mais antiga, sem as excluídas. Vazia se os dados forem de outra conta. */
  readonly lista = computed(() =>
    [...this.de(this.conta.usuario()?.id ?? '').porId.values()]
      .filter((m) => !m.excluido)
      .sort((a, b) => Date.parse(b.medidoEm) - Date.parse(a.medidoEm)),
  );

  async atualizar(): Promise<void> {
    const dono = this.conta.usuario()!.id;
    const desde = this.de(dono).recebidoAte;
    const novas = await firstValueFrom(
      this.http.get<Medicao[]>('/api/medicoes', { params: { desde } }),
    );
    this.juntar(dono, novas, Math.max(desde, ...novas.map((m) => m.revisao)));
  }

  async salvar(id: string, dados: DadosMedicao, excluido = false): Promise<Medicao> {
    const dono = this.conta.usuario()!.id;
    // Quem edita viu a versão anterior. Esta edição deve valer mesmo com o relógio atrasado.
    const anterior = this.de(dono).porId.get(id);
    const editadoEm = new Date(
      Math.max(Date.now(), anterior ? Date.parse(anterior.editadoEm) + 1 : 0),
    ).toISOString();
    const salva = await firstValueFrom(
      this.http.put<Medicao>(`/api/medicoes/${id}`, { ...dados, editadoEm, excluido }),
    );
    // Não avança recebidoAte: outro aparelho pode ter gravado revisões anteriores a esta.
    this.juntar(dono, [salva], 0);
    return salva;
  }

  private de(dono: string): Guardado {
    const atual = this._guardado();
    return atual.dono === dono ? atual : { dono, porId: new Map(), recebidoAte: 0 };
  }

  private juntar(dono: string, novas: Medicao[], recebidoAte: number): void {
    if (this.conta.usuario()?.id !== dono) return;
    const atual = this.de(dono);
    const porId = new Map(atual.porId);
    for (const m of novas) {
      if (m.revisao >= (porId.get(m.id)?.revisao ?? 0)) porId.set(m.id, m);
    }
    this._guardado.set({ dono, porId, recebidoAte: Math.max(atual.recebidoAte, recebidoAte) });
  }
}

export function mensagemDeErro(erro: unknown): string {
  const status = erro instanceof HttpErrorResponse ? erro.status : 0;
  if (status === 401) return 'Sua sessão terminou. Saia e entre de novo.';
  if (status === 400) return 'O servidor recusou os dados. Confira os campos.';
  if (status === 404) return 'Medição não encontrada.';
  return 'Não foi possível falar com o servidor. Verifique a conexão e tente de novo.';
}
