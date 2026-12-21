import { paraLocal } from '../medicao/datas';
import { Faixa, Medicao, Metas, Momento, classificar } from '../medicao/medicao';

export const PERIODOS = [7, 14, 30, 90] as const;
export type Periodo = (typeof PERIODOS)[number];

/** Momentos com meta. Só eles entram no percentual na faixa. */
const COM_META: Momento[] = ['JEJUM', 'ANTES_REFEICAO', 'DEPOIS_REFEICAO'];

export interface Ponto {
  medicao: Medicao;
  /** Dia e hora no fuso da medição, como no histórico. */
  dia: string;
  hora: string;
  faixa: Faixa | null;
}

export interface Resumo {
  /** Primeiro e último dia do período, inclusive. */
  inicio: string;
  fim: string;
  /** Do mais antigo ao mais recente. */
  pontos: Ponto[];
  /** Média, menor e maior consideram só as leituras com número. */
  comNumero: number;
  media: number | null;
  menor: number | null;
  maior: number | null;
  /** Nulos sem as metas da pessoa. */
  comMeta: number | null;
  porFaixa: Record<Faixa, number> | null;
  percentualNaFaixa: number | null;
}

/** Dia, no formato 2026-12-21, que vem `n` dias antes de `dia`. */
export function diasAntes(dia: string, n: number): string {
  return new Date(Date.parse(dia + 'T00:00Z') - n * 86_400_000).toISOString().slice(0, 10);
}

/**
 * Regras da seção 4 do ARQUITETURA.md, aplicadas aos últimos `dias` dias até `hoje`, inclusive.
 * Cada medição conta no dia em que foi feita, no fuso em que foi feita.
 */
export function resumir(
  medicoes: Medicao[],
  metas: Metas | null,
  dias: number,
  hoje: string,
): Resumo {
  const inicio = diasAntes(hoje, dias - 1);
  const pontos: Ponto[] = [];
  for (const medicao of medicoes) {
    if (medicao.excluido) continue;
    const [dia, hora] = paraLocal(new Date(medicao.medidoEm), medicao.fuso).split('T');
    if (dia < inicio || dia > hoje) continue;
    pontos.push({ medicao, dia, hora, faixa: metas && classificar(medicao, metas) });
  }
  pontos.sort((a, b) => Date.parse(a.medicao.medidoEm) - Date.parse(b.medicao.medidoEm));

  const valores = pontos
    .filter((p) => p.medicao.leitura === 'NORMAL')
    .map((p) => p.medicao.valorMgDl!);
  const soma = valores.reduce((total, v) => total + v, 0);

  let porFaixa: Record<Faixa, number> | null = null;
  let comMeta: number | null = null;
  if (metas) {
    porFaixa = { Baixo: 0, 'Na faixa': 0, Alto: 0 };
    const considerados = pontos.filter((p) => COM_META.includes(p.medicao.momento));
    for (const p of considerados) porFaixa[p.faixa!]++;
    comMeta = considerados.length;
  }

  return {
    inicio,
    fim: hoje,
    pontos,
    comNumero: valores.length,
    media: valores.length ? Math.round(soma / valores.length) : null,
    menor: valores.length ? Math.min(...valores) : null,
    maior: valores.length ? Math.max(...valores) : null,
    comMeta,
    porFaixa,
    percentualNaFaixa: comMeta ? percentual(porFaixa!['Na faixa'], comMeta) : null,
  };
}

/** Arredonda, mas nunca mostra 0% ou 100% quando não é exato. */
export function percentual(parte: number, total: number): number {
  const p = Math.round((parte / total) * 100);
  if (p === 100 && parte < total) return 99;
  if (p === 0 && parte > 0) return 1;
  return p;
}
