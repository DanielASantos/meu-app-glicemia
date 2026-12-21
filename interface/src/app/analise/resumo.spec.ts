import { paraInstante } from '../medicao/datas';
import { Leitura, Medicao, Metas, Momento } from '../medicao/medicao';
import { diasAntes, percentual, resumir } from './resumo';

const METAS: Metas = { limiteBaixo: 70, preMin: 80, preMax: 130, posMax: 180 };
const SP = 'America/Sao_Paulo';
const TOQUIO = 'Asia/Tokyo';

let contador = 0;
function medicao(
  local: string,
  momento: Momento,
  valor: number | 'LO' | 'HI',
  fuso = SP,
  excluido = false,
): Medicao {
  const leitura: Leitura = typeof valor === 'number' ? 'NORMAL' : valor;
  return {
    id: String(++contador),
    valorMgDl: typeof valor === 'number' ? valor : null,
    leitura,
    medidoEm: paraInstante(local, fuso).toISOString(),
    fuso,
    momento,
    insulinaBasal: null,
    insulinaRapida: null,
    refeicao: null,
    carboidratosG: null,
    notas: null,
    remedios: [],
    editadoEm: '2026-12-21T12:00:00Z',
    excluido,
    revisao: 1,
  };
}

/**
 * Conjunto conhecido, conferido à mão. Período de 7 dias até 21/12: de 15/12 a 21/12.
 *
 * Com número: 69, 130, 180, 250, 131, 179, 95, 40, 110 e 150. São 10, somam 1334.
 * Média 133,4, menor 40, maior 250.
 * Com meta: 9 (jejum, antes e depois da refeição). Baixo 2, na faixa 5, alto 2: 56%.
 */
const CONHECIDO = [
  medicao('2026-12-14T23:50', 'JEJUM', 100), // fora: dia anterior ao período
  medicao('2026-12-15T00:10', 'JEJUM', 69), // baixo
  medicao('2026-12-16T08:00', 'ANTES_REFEICAO', 130), // na faixa: o limite conta
  medicao('2026-12-16T10:00', 'DEPOIS_REFEICAO', 180), // alto: a partir de 180
  medicao('2026-12-17T12:00', 'DEPOIS_REFEICAO', 'LO'), // baixo, sem número
  medicao('2026-12-18T22:00', 'AO_DEITAR', 250), // só nos números
  medicao('2026-12-19T22:00', 'AO_DEITAR', 'HI'), // em nada além do gráfico
  medicao('2026-12-20T07:00', 'JEJUM', 131), // alto
  medicao('2026-12-20T13:00', 'DEPOIS_REFEICAO', 179), // na faixa
  medicao('2026-12-21T07:00', 'JEJUM', 95), // na faixa
  medicao('2026-12-21T08:00', 'OUTRO', 40), // baixo, mas fora do percentual
  medicao('2026-12-21T09:00', 'JEJUM', 300, SP, true), // excluída
  medicao('2026-12-21T23:30', 'JEJUM', 110, TOQUIO), // na faixa: dia 21 em Tóquio
  medicao('2026-12-15T06:00', 'DEPOIS_REFEICAO', 150, TOQUIO), // na faixa: dia 15 em Tóquio, 14 em São Paulo
  medicao('2026-12-22T08:00', 'JEJUM', 100), // fora: depois de hoje
];

describe('resumo', () => {
  it('confere com o conjunto conhecido', () => {
    const r = resumir(CONHECIDO, METAS, 7, '2026-12-21');
    expect(r).toMatchObject({
      inicio: '2026-12-15',
      fim: '2026-12-21',
      comNumero: 10,
      media: 133,
      menor: 40,
      maior: 250,
      comMeta: 9,
      porFaixa: { Baixo: 2, 'Na faixa': 5, Alto: 2 },
      percentualNaFaixa: 56,
    });
    expect(r.pontos).toHaveLength(12);
  });

  it('põe os pontos em ordem de tempo, com dia e hora do fuso da medição', () => {
    const r = resumir(CONHECIDO, METAS, 7, '2026-12-21');
    expect(r.pontos.slice(0, 2).map((p) => [p.dia, p.hora, p.medicao.valorMgDl])).toEqual([
      ['2026-12-15', '06:00', 150],
      ['2026-12-15', '00:10', 69],
    ]);
    expect(r.pontos.at(-1)!.faixa).toBe('Na faixa');
  });

  it('usa as metas da pessoa', () => {
    const r = resumir(
      CONHECIDO,
      { ...METAS, limiteBaixo: 60, preMax: 140, posMax: 200 },
      7,
      '2026-12-21',
    );
    // 69 e 131 passam a contar como na faixa; 180 também.
    expect(r.porFaixa).toEqual({ Baixo: 1, 'Na faixa': 8, Alto: 0 });
    expect(r.percentualNaFaixa).toBe(89);
    expect(r.media).toBe(133);
  });

  it('sem as metas, mostra os números mas não o percentual', () => {
    const r = resumir(CONHECIDO, null, 7, '2026-12-21');
    expect(r).toMatchObject({ media: 133, comMeta: null, porFaixa: null, percentualNaFaixa: null });
    expect(r.pontos.every((p) => p.faixa === null)).toBe(true);
  });

  it('muda com o período', () => {
    expect(resumir(CONHECIDO, METAS, 14, '2026-12-21')).toMatchObject({
      inicio: '2026-12-08',
      comNumero: 11,
      media: Math.round(1434 / 11),
      comMeta: 10,
    });
    const doisDias = resumir(CONHECIDO, METAS, 2, '2026-12-21');
    expect(doisDias).toMatchObject({ comNumero: 5, menor: 40, maior: 179, comMeta: 4 });
  });

  it('sem medições com número, deixa média, menor e maior vazios', () => {
    const r = resumir([medicao('2026-12-21T07:00', 'JEJUM', 'HI')], METAS, 7, '2026-12-21');
    expect(r).toMatchObject({ comNumero: 0, media: null, menor: null, maior: null, comMeta: 1 });
    expect(r.percentualNaFaixa).toBe(0);
    expect(resumir([], METAS, 7, '2026-12-21').percentualNaFaixa).toBeNull();
  });

  it('não arredonda para 0% nem 100% quando não é exato', () => {
    expect([percentual(199, 200), percentual(1, 200), percentual(2, 3), percentual(3, 3)]).toEqual([
      99, 1, 67, 100,
    ]);
  });

  it('conta dias atravessando meses e anos', () => {
    expect(diasAntes('2027-01-03', 6)).toBe('2026-12-28');
    expect(diasAntes('2027-03-01', 89)).toBe('2026-12-02');
  });
});
