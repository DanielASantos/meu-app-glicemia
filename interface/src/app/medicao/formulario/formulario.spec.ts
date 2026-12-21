import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { Conta } from '../../conta/conta';
import { banco } from '../../local/banco';
import { Formulario } from './formulario';

const METAS = { limiteBaixo: 70, preMin: 80, preMax: 130, posMax: 180 };

describe('formulário de medição', () => {
  let http: HttpTestingController;
  let tela: ComponentFixture<Formulario>;
  let pagina: HTMLElement;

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
    await tela.whenStable();
  });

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

  const guardadas = () => banco.medicoes.toArray();

  it('exige valor e momento', async () => {
    await clicar('Salvar');
    expect(pagina.textContent).toContain('Informe a glicemia');
    await digitar('valor', '110');
    await clicar('Salvar');
    expect(pagina.textContent).toContain('Escolha o momento');
    expect(await guardadas()).toEqual([]);
  });

  it('salva no aparelho sem esperar o servidor, mostra a faixa e limpa os campos', async () => {
    await digitar('valor', '110');
    await digitar('insulina-basal', '10,5');
    await escolherJejum();
    await clicar('Salvar');
    await vi.waitFor(() => expect(pagina.textContent).toContain('Medição salva: 110 mg/dL'));
    expect(await guardadas()).toMatchObject([
      { valorMgDl: 110, momento: 'JEJUM', insulinaBasal: 10.5, dono: 'ana', pendente: 1 },
    ]);
    expect(pagina.querySelector<HTMLInputElement>('#valor')!.value).toBe('');
    // As metas ainda não chegaram: nenhuma faixa. Com o limite em 100, 110 é alto.
    expect(pagina.querySelector('.faixa')).toBeNull();
    await banco.recebido.put({ dono: 'ana', ate: 0, metas: { ...METAS, preMax: 100 } });
    await vi.waitFor(() => expect(pagina.querySelector('.faixa')?.textContent).toBe('Alto'));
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
    await vi.waitFor(async () => expect(await guardadas()).toMatchObject([{ valorMgDl: 36 }]));
  });

  it('registra LO sem valor', async () => {
    await digitar('valor', '50');
    await clicar('LO');
    await escolherJejum();
    await clicar('Salvar');
    await vi.waitFor(async () =>
      expect(await guardadas()).toMatchObject([{ leitura: 'LO', valorMgDl: null }]),
    );
  });
});
