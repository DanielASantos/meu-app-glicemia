import { HttpErrorResponse } from '@angular/common/http';
import { Injectable, computed, inject } from '@angular/core';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { liveQuery } from 'dexie';
import { from, of, switchMap } from 'rxjs';
import { Conta } from '../conta/conta';
import { MedicaoLocal, banco, gravarDe } from '../local/banco';
import { Sincronizacao } from '../local/sincronizacao';
import { DadosMedicao } from './medicao';

/** Lê e grava somente no aparelho. A sincronização leva ao servidor depois. */
@Injectable({ providedIn: 'root' })
export class Medicoes {
  private readonly conta = inject(Conta);
  private readonly sincronizacao = inject(Sincronizacao);

  /** Acompanha o banco local, inclusive o que outra aba grava. */
  private readonly guardadas = toSignal(
    toObservable(computed(() => this.conta.usuario()?.id)).pipe(
      switchMap((dono) =>
        dono
          ? from(
              liveQuery(async () => ({
                dono,
                medicoes: await banco.medicoes.where({ dono }).toArray(),
              })),
            )
          : of(null),
      ),
    ),
  );

  /** Nulo até a primeira leitura do banco local. */
  private readonly daConta = computed(() => {
    const g = this.guardadas();
    return g && g.dono === this.conta.usuario()?.id ? g.medicoes : null;
  });
  readonly prontas = computed(() => this.daConta() !== null);
  private readonly todas = computed(() => this.daConta() ?? []);

  /** Da mais recente à mais antiga, sem as excluídas. */
  readonly lista = computed(() =>
    this.todas()
      .filter((m) => !m.excluido)
      .sort((a, b) => Date.parse(b.medidoEm) - Date.parse(a.medidoEm)),
  );
  /** Alterações por enviar, inclusive exclusões, sem contar as recusadas. */
  readonly pendentes = computed(() => this.todas().filter((m) => m.pendente && !m.recusada).length);
  readonly recusadas = computed(() => this.todas().filter((m) => m.recusada).length);

  /** Procura no aparelho e, se não houver, tenta receber do servidor. */
  async buscar(id: string): Promise<MedicaoLocal | null> {
    const dono = this.conta.usuario()!.id;
    const ler = async () => {
      const m = await banco.medicoes.get(id);
      return m && m.dono === dono && !m.excluido ? m : null;
    };
    const m = await ler();
    if (m) return m;
    await this.sincronizacao.agora();
    return ler();
  }

  async salvar(id: string, dados: DadosMedicao): Promise<MedicaoLocal> {
    return this.gravar(id, dados, false);
  }

  /** Apaga o conteúdo na hora. Fica só o aviso de exclusão para os outros aparelhos. */
  async excluir({ id, medidoEm, fuso }: MedicaoLocal): Promise<void> {
    await this.gravar(
      id,
      {
        valorMgDl: null,
        leitura: 'NORMAL',
        medidoEm,
        fuso,
        momento: 'OUTRO',
        insulinaBasal: null,
        insulinaRapida: null,
        refeicao: null,
        carboidratosG: null,
        notas: null,
        remedios: [],
      },
      true,
    );
  }

  /** Quantas alterações se perdem se os dados deste aparelho forem apagados agora. */
  naoEnviadas(): Promise<number> {
    return banco.medicoes.where({ dono: this.conta.usuario()!.id, pendente: 1 }).count();
  }

  private async gravar(id: string, dados: DadosMedicao, excluido: boolean): Promise<MedicaoLocal> {
    const dono = this.conta.usuario()!.id;
    const salva = await gravarDe(dono, async () => {
      const anterior = await banco.medicoes.get(id);
      // Quem edita viu a versão anterior. Esta edição deve valer mesmo com o relógio atrasado.
      const agora = Math.max(Date.now(), anterior ? Date.parse(anterior.editadoEm) + 1 : 0);
      const nova: MedicaoLocal = {
        ...dados,
        id,
        dono,
        editadoEm: new Date(agora).toISOString(),
        excluido,
        revisao: anterior?.revisao ?? 0,
        pendente: 1,
      };
      await banco.medicoes.put(nova);
      return nova;
    });
    void this.sincronizacao.agora();
    return salva;
  }
}

export function mensagemDeErro(erro: unknown): string {
  const status = erro instanceof HttpErrorResponse ? erro.status : 0;
  if (status === 401 || status === 409) return 'Sua sessão terminou. Entre de novo.';
  if (status === 400) return 'O servidor recusou os dados. Confira os campos.';
  return 'Não foi possível falar com o servidor. Verifique a conexão e tente de novo.';
}
