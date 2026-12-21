import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Injectable, computed, inject } from '@angular/core';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { liveQuery } from 'dexie';
import { firstValueFrom, from, of, switchMap } from 'rxjs';
import { Conta } from '../conta/conta';
import { banco, gravarDe } from '../local/banco';
import { Sincronizacao } from '../local/sincronizacao';
import { Faixa, Medicao, Metas, classificar } from './medicao';

/** As metas são lidas do aparelho, onde a sincronização as guarda. Mudar exige conexão. */
@Injectable({ providedIn: 'root' })
export class MinhasMetas {
  private readonly http = inject(HttpClient);
  private readonly conta = inject(Conta);
  private readonly sincronizacao = inject(Sincronizacao);

  private readonly recebido = toSignal(
    toObservable(computed(() => this.conta.usuario()?.id)).pipe(
      switchMap((dono) => (dono ? from(liveQuery(() => banco.recebido.get(dono))) : of(undefined))),
    ),
  );
  /** Nulo enquanto as metas desta conta não chegam. */
  private readonly atuais = computed(() => {
    const r = this.recebido();
    return r && r.dono === this.conta.usuario()?.id ? r.metas : null;
  });

  /** As do servidor. Sem conexão, as últimas recebidas. */
  async carregar(): Promise<Metas> {
    const dono = this.conta.usuario()!.id;
    try {
      return await firstValueFrom(
        this.http.get<Metas>('/api/metas', { headers: { 'X-Conta': dono } }),
      );
    } catch (erro) {
      const guardadas = (await banco.recebido.get(dono))?.metas;
      const semSessao = erro instanceof HttpErrorResponse && [401, 409].includes(erro.status);
      if (!guardadas || semSessao) throw erro;
      return guardadas;
    }
  }

  async salvar(metas: Metas): Promise<void> {
    const dono = this.conta.usuario()!.id;
    const salvas = await firstValueFrom(
      this.http.put<Metas>('/api/metas', metas, { headers: { 'X-Conta': dono } }),
    );
    await gravarDe(dono, async () => {
      const ate = (await banco.recebido.get(dono))?.ate ?? 0;
      await banco.recebido.put({ dono, ate, metas: salvas });
    });
    // Se havia uma busca em curso, ela pode regravar as metas antigas. Outra volta corrige.
    void this.sincronizacao.agora();
  }

  /** Sem as metas da pessoa, não mostra faixa nenhuma, para não mostrar uma errada. */
  faixa(m: Medicao): Faixa | null {
    const metas = this.atuais();
    return metas && classificar(m, metas);
  }
}
