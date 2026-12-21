import { provideHttpClient } from '@angular/common/http';
import {
  HttpTestingController,
  TestRequest,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { Conta } from '../../conta/conta';
import { Formulario } from './formulario';

const METAS = { limiteBaixo: 70, preMin: 80, preMax: 130, posMax: 180 };

describe('formulário de medição', () => {
  let http: HttpTestingController;
  let tela: ComponentFixture<Formulario>;
  let pagina: HTMLElement;
  let metas: TestRequest;

  beforeEach(async () => {
    TestBed.configureTestingModule({
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    });
    http = TestBed.inject(HttpTestingController);
    const login = TestBed.inject(Conta).entrar('ana', 'x');
    http.expectOne('/api/sessao').flush({ id: 'ana', nome: 'Ana' });
    await login;
    tela = TestBed.createComponent(Formulario);
    pagina = tela.nativeElement;
    metas = http.expectOne('/api/metas');
    await tela.whenStable();
  });

  afterEach(() => http.verify());

  async function digitar(id: string, texto: string) {
    const campo = pagina.querySelector<HTMLInputElement>('#' + id)!;
    campo.value = texto;
    campo.dispatchEvent(new Event('input'));
    await tela.whenStable();
  }

  async function clicar(texto: string) {
    [...pagina.querySelectorAll('button')].find((b) => b.textContent!.trim() === texto)!.click();
    await tela.whenStable();
  }

  async function escolherJejum() {
    pagina.querySelector<HTMLInputElement>('#momento-JEJUM')!.click();
    await tela.whenStable();
  }

  const pedido = () => http.expectOne((p) => p.url.startsWith('/api/medicoes/'));

  it('exige valor e momento', async () => {
    await clicar('Salvar');
    expect(pagina.textContent).toContain('Informe a glicemia');
    await digitar('valor', '110');
    await clicar('Salvar');
    expect(pagina.textContent).toContain('Escolha o momento');
  });

  it('salva, mostra a faixa e limpa os campos', async () => {
    await digitar('valor', '110');
    await digitar('insulina-basal', '10,5');
    await escolherJejum();
    await clicar('Salvar');
    const p = pedido();
    expect(p.request.body).toMatchObject({
      valorMgDl: 110,
      momento: 'JEJUM',
      insulinaBasal: 10.5,
      remedios: [],
      excluido: false,
    });
    p.flush({ ...p.request.body, id: p.request.url.split('/').pop(), revisao: 1 });
    await vi.waitFor(() => expect(pagina.textContent).toContain('Medição salva: 110 mg/dL'));
    // As metas ainda não chegaram: nenhuma faixa. Com o limite em 100, 110 é alto.
    expect(pagina.querySelector('.faixa')).toBeNull();
    metas.flush({ ...METAS, preMax: 100 });
    await vi.waitFor(() => expect(pagina.querySelector('.faixa')!.textContent).toBe('Alto'));
    expect(pagina.querySelector<HTMLInputElement>('#valor')!.value).toBe('');
  });

  it('pede confirmação de valor incomum e a descarta se o valor mudar', async () => {
    await digitar('valor', '35');
    await escolherJejum();
    await clicar('Salvar');
    expect(pagina.textContent).toContain('é um valor incomum');
    await digitar('valor', '36');
    expect(pagina.textContent).not.toContain('é um valor incomum');
    await clicar('Salvar');
    await clicar('Sim, salvar');
    expect(pedido().request.body.valorMgDl).toBe(36);
  });

  it('repete com o mesmo id depois de uma falha, sem perder o que foi digitado', async () => {
    await digitar('valor', '110');
    await escolherJejum();
    await clicar('Salvar');
    const primeiro = pedido();
    primeiro.error(new ProgressEvent('error'));
    await vi.waitFor(() => expect(pagina.textContent).toContain('Verifique a conexão'));
    await tela.whenStable();
    expect(pagina.querySelector<HTMLInputElement>('#valor')!.value).toBe('110');
    await clicar('Salvar');
    expect(pedido().request.url).toBe(primeiro.request.url);
  });

  it('registra LO sem valor', async () => {
    await digitar('valor', '50');
    await clicar('LO');
    await escolherJejum();
    await clicar('Salvar');
    expect(pedido().request.body).toMatchObject({ leitura: 'LO', valorMgDl: null });
  });
});
