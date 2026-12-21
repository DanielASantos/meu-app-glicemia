import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { Conta } from '../conta/conta';
import { MedicaoLocal, banco } from '../local/banco';
import { fusoAtual, paraInstante, paraLocal } from '../medicao/datas';
import { Momento } from '../medicao/medicao';
import { Analise } from './analise';

const METAS = { limiteBaixo: 70, preMin: 80, preMax: 130, posMax: 180 };

function medicao(diasAtras: number, momento: Momento, valor: number | 'LO'): MedicaoLocal {
  const fuso = fusoAtual();
  const dia = new Date(Date.now() - diasAtras * 86_400_000);
  const local = paraLocal(dia, fuso).slice(0, 10) + 'T08:00';
  return {
    id: crypto.randomUUID(),
    dono: 'ana',
    valorMgDl: valor === 'LO' ? null : valor,
    leitura: valor === 'LO' ? 'LO' : 'NORMAL',
    medidoEm: paraInstante(local, fuso).toISOString(),
    fuso,
    momento,
    insulinaBasal: null,
    insulinaRapida: null,
    refeicao: null,
    carboidratosG: null,
    notas: null,
    remedios: [],
    editadoEm: new Date().toISOString(),
    excluido: false,
    revisao: 1,
    pendente: 0,
  };
}

describe('análise', () => {
  let http: HttpTestingController;
  let tela: ComponentFixture<Analise>;
  let pagina: HTMLElement;

  beforeEach(async () => {
    TestBed.configureTestingModule({
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    });
    http = TestBed.inject(HttpTestingController);
    const login = TestBed.inject(Conta).entrar('ana', 'x');
    http.expectOne('/api/sessao').flush({ id: 'ana', nome: 'Ana' });
    await login;
    await banco.medicoes.bulkPut([
      medicao(0, 'JEJUM', 100),
      medicao(1, 'DEPOIS_REFEICAO', 200),
      medicao(3, 'JEJUM', 'LO'),
      medicao(6, 'AO_DEITAR', 60),
      medicao(20, 'JEJUM', 300),
    ]);
    await banco.recebido.put({ dono: 'ana', ate: 1, metas: METAS });
    tela = TestBed.createComponent(Analise);
    pagina = tela.nativeElement;
  });

  const numero = (nome: string) =>
    [
      ...[...pagina.querySelectorAll('.numeros > div')]
        .find((d) => d.querySelector('dt')!.textContent!.trim() === nome)!
        .querySelectorAll('dd > span'),
    ]
      .map((e) => e.textContent!.replace(/\s+/g, ' ').trim())
      .join(' ');

  async function escolher(dias: number) {
    pagina.querySelector<HTMLInputElement>('#periodo-' + dias)!.click();
    await tela.whenStable();
  }

  it('mostra o resumo, o gráfico e a lista do período', async () => {
    await vi.waitFor(() => expect(pagina.querySelector('.numeros')).not.toBeNull());
    await escolher(7);
    // 100, 200 e 60: média 120. LO não entra. Com meta: 100, 200 e LO.
    expect(numero('Média')).toBe('120 mg/dL 3 medições');
    expect(numero('Menor')).toBe('60 mg/dL');
    expect(numero('Maior')).toBe('200 mg/dL');
    expect(numero('Na faixa')).toBe('33% 1 de 3 medições');
    expect(pagina.querySelector('.faixas')!.textContent).toMatch(/Baixo: 1.*Na faixa: 1.*Alto: 1/s);
    expect(pagina.querySelectorAll('app-grafico .ponto')).toHaveLength(4);
    expect(pagina.querySelectorAll('tbody tr')).toHaveLength(4);
    expect(pagina.querySelector('tbody tr')!.textContent).toContain('Hoje');
  });

  it('recalcula ao mudar o período', async () => {
    await vi.waitFor(() => expect(pagina.querySelector('.numeros')).not.toBeNull());
    await escolher(30);
    expect(numero('Média')).toBe('165 mg/dL 4 medições');
    expect(numero('Na faixa')).toBe('25% 1 de 4 medições');
    expect(pagina.querySelectorAll('tbody tr')).toHaveLength(5);
  });

  it('avisa quando não há medições no período', async () => {
    await banco.medicoes.clear();
    // Sem conexão, a tela para de esperar a sincronização.
    await vi.waitFor(async () => {
      for (const pedido of http.match(() => true)) pedido.error(new ProgressEvent('error'));
      await tela.whenStable();
      expect(pagina.textContent).toContain('Nenhuma medição nos últimos 14 dias');
    });
  });
});
