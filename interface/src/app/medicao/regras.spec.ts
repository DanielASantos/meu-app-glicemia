import { nomeDoDia, paraInstante, paraLocal } from './datas';
import { Metas, Momento, classificar, incomum } from './medicao';

const METAS: Metas = { limiteBaixo: 70, preMin: 80, preMax: 130, posMax: 180 };

describe('classificação', () => {
  const faixa = (valorMgDl: number, momento: Momento) =>
    classificar({ valorMgDl, momento, leitura: 'NORMAL' }, METAS);

  it.each([
    [69, 'JEJUM', 'Baixo'],
    [70, 'JEJUM', 'Na faixa'],
    [130, 'ANTES_REFEICAO', 'Na faixa'],
    [131, 'JEJUM', 'Alto'],
    [69, 'DEPOIS_REFEICAO', 'Baixo'],
    [179, 'DEPOIS_REFEICAO', 'Na faixa'],
    [180, 'DEPOIS_REFEICAO', 'Alto'],
    [69, 'AO_DEITAR', 'Baixo'],
    [300, 'AO_DEITAR', null],
    [100, 'OUTRO', null],
  ] as const)('%i em %s: %s', (valor, momento, esperado) => {
    expect(faixa(valor, momento)).toBe(esperado);
  });

  it('usa as metas da pessoa', () => {
    const metas = { limiteBaixo: 75, preMin: 85, preMax: 120, posMax: 160 };
    const faixas = (momento: Momento, valores: number[]) =>
      valores.map((valorMgDl) => classificar({ valorMgDl, momento, leitura: 'NORMAL' }, metas));
    expect(faixas('JEJUM', [74, 75, 120, 121])).toEqual(['Baixo', 'Na faixa', 'Na faixa', 'Alto']);
    expect(faixas('DEPOIS_REFEICAO', [159, 160])).toEqual(['Na faixa', 'Alto']);
  });

  it('trata LO e HI em qualquer momento', () => {
    expect(classificar({ valorMgDl: null, momento: 'OUTRO', leitura: 'LO' }, METAS)).toBe('Baixo');
    expect(classificar({ valorMgDl: null, momento: 'OUTRO', leitura: 'HI' }, METAS)).toBe('Alto');
  });

  it('considera incomum abaixo de 40 ou acima de 400', () => {
    expect([39, 40, 400, 401].map(incomum)).toEqual([true, false, false, true]);
  });
});

describe('datas', () => {
  it('converte no fuso da medição, inclusive perto do horário de verão', () => {
    expect(paraInstante('2026-12-18T00:30', 'America/Sao_Paulo').toISOString()).toBe(
      '2026-12-18T03:30:00.000Z',
    );
    expect(paraInstante('2026-03-08T01:30', 'America/New_York').toISOString()).toBe(
      '2026-03-08T06:30:00.000Z',
    );
    expect(paraInstante('2026-03-08T03:30', 'America/New_York').toISOString()).toBe(
      '2026-03-08T07:30:00.000Z',
    );
    expect(paraLocal(new Date('2026-12-18T03:00:00Z'), 'America/Sao_Paulo')).toBe(
      '2026-12-18T00:00',
    );
  });

  it('nomeia os dias', () => {
    expect(nomeDoDia('2026-12-18', '2026-12-18')).toBe('Hoje');
    expect(nomeDoDia('2026-12-31', '2027-01-01')).toBe('Ontem');
    expect(nomeDoDia('2026-12-16', '2026-12-18')).toBe('Quarta-feira, 16 de dezembro');
  });
});
