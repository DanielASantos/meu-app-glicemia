import { HttpClient } from '@angular/common/http';
import { Injectable, computed, inject, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { Conta } from '../conta/conta';
import { Faixa, Medicao, Metas, classificar } from './medicao';

@Injectable({ providedIn: 'root' })
export class MinhasMetas {
  private readonly http = inject(HttpClient);
  private readonly conta = inject(Conta);
  private readonly guardado = signal<{ dono: string; metas: Metas } | null>(null);

  /** Nulo enquanto as metas desta conta não chegam. */
  private readonly atuais = computed(() => {
    const g = this.guardado();
    return g && g.dono === this.conta.usuario()?.id ? g.metas : null;
  });

  async carregar(): Promise<Metas> {
    const dono = this.conta.usuario()!.id;
    const metas = await firstValueFrom(this.http.get<Metas>('/api/metas'));
    this.guardado.set({ dono, metas });
    return metas;
  }

  async salvar(metas: Metas): Promise<void> {
    const dono = this.conta.usuario()!.id;
    const salvas = await firstValueFrom(this.http.put<Metas>('/api/metas', metas));
    this.guardado.set({ dono, metas: salvas });
  }

  /** Sem as metas da pessoa, não mostra faixa nenhuma, para não mostrar uma errada. */
  faixa(m: Medicao): Faixa | null {
    const metas = this.atuais();
    return metas && classificar(m, metas);
  }
}
