import { Dexie, Table } from 'dexie';
import type { Usuario } from '../conta/conta';
import type { Medicao, Metas } from '../medicao/medicao';

export interface MedicaoLocal extends Medicao {
  dono: string;
  /** 1 enquanto o servidor não confirmar. Número, porque o IndexedDB não indexa booleanos. */
  pendente: 0 | 1;
  /** O servidor recusou os dados. Continua pendente, para a pessoa corrigir. */
  recusada?: boolean;
}

/** O que já veio do servidor para uma conta. */
export interface Recebido {
  dono: string;
  /** Maior revisão recebida. */
  ate: number;
  metas: Metas;
}

class Banco extends Dexie {
  /** No máximo um registro: a conta em uso neste aparelho. */
  conta!: Table<Usuario & { chave: 'atual' }, string>;
  medicoes!: Table<MedicaoLocal, string>;
  recebido!: Table<Recebido, string>;

  constructor() {
    super('glicemia');
    this.version(1).stores({
      conta: 'chave',
      medicoes: 'id, dono, [dono+pendente]',
      recebido: 'dono',
    });
  }
}

export const banco = new Banco();

export class ContaMudou extends Error {}

/**
 * Grava dados de uma conta só se ela ainda for a conta em uso. Assim, uma resposta atrasada ou
 * outra aba não traz de volta o que "Sair" apagou.
 */
export function gravarDe<T>(dono: string, acao: () => Promise<T>): Promise<T> {
  return banco.transaction('rw', banco.conta, banco.medicoes, banco.recebido, async () => {
    if ((await banco.conta.get('atual'))?.id !== dono) throw new ContaMudou();
    return acao();
  });
}
