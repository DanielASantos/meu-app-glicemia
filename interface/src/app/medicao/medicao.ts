export type Leitura = 'NORMAL' | 'LO' | 'HI';
export type Momento = 'JEJUM' | 'ANTES_REFEICAO' | 'DEPOIS_REFEICAO' | 'AO_DEITAR' | 'OUTRO';

export interface Remedio {
  nome: string;
  dose: string | null;
}

export interface DadosMedicao {
  valorMgDl: number | null;
  leitura: Leitura;
  medidoEm: string;
  fuso: string;
  momento: Momento;
  insulinaBasal: number | null;
  insulinaRapida: number | null;
  refeicao: string | null;
  carboidratosG: number | null;
  notas: string | null;
  remedios: Remedio[];
}

export interface Medicao extends DadosMedicao {
  id: string;
  editadoEm: string;
  excluido: boolean;
  revisao: number;
}

export const MOMENTOS: { codigo: Momento; nome: string }[] = [
  { codigo: 'JEJUM', nome: 'Jejum' },
  { codigo: 'ANTES_REFEICAO', nome: 'Antes da refeição' },
  { codigo: 'DEPOIS_REFEICAO', nome: 'Depois da refeição' },
  { codigo: 'AO_DEITAR', nome: 'Ao deitar' },
  { codigo: 'OUTRO', nome: 'Outro' },
];

export const nomeMomento = (codigo: Momento) => MOMENTOS.find((m) => m.codigo === codigo)!.nome;

export const textoValor = (m: Pick<DadosMedicao, 'leitura' | 'valorMgDl'>) =>
  m.leitura === 'NORMAL' ? `${m.valorMgDl} mg/dL` : m.leitura;

export interface Metas {
  limiteBaixo: number;
  preMax: number;
  posMax: number;
}

export const METAS_PADRAO: Metas = { limiteBaixo: 70, preMax: 130, posMax: 180 };

export type Faixa = 'Baixo' | 'Na faixa' | 'Alto';

/** Regras da seção 4 do ARQUITETURA.md. Nulo quando o momento não tem meta. */
export function classificar(
  m: Pick<DadosMedicao, 'leitura' | 'valorMgDl' | 'momento'>,
  metas: Metas = METAS_PADRAO,
): Faixa | null {
  if (m.leitura === 'LO') return 'Baixo';
  if (m.leitura === 'HI') return 'Alto';
  const valor = m.valorMgDl!;
  if (valor < metas.limiteBaixo) return 'Baixo';
  switch (m.momento) {
    case 'JEJUM':
    case 'ANTES_REFEICAO':
      return valor > metas.preMax ? 'Alto' : 'Na faixa';
    case 'DEPOIS_REFEICAO':
      return valor >= metas.posMax ? 'Alto' : 'Na faixa';
    default:
      return null;
  }
}

/** Valores raros, que podem ser erro de digitação. */
export const incomum = (valor: number) => valor < 40 || valor > 400;
