import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { routes } from './app.routes';
import { cabecalhoApi } from './conta/cabecalho-api';

const ANA = { id: '1', nome: 'Ana', email: 'ana@teste.local', papel: 'USUARIO' };

describe('login', () => {
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideRouter(routes),
        provideHttpClient(withInterceptors([cabecalhoApi])),
        provideHttpClientTesting(),
      ],
    });
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    http.match((p) => /^\/api\/(medicoes|metas)/.test(p.url)); // sincronização, testada à parte
    http.verify();
  });

  async function abrir(status: number): Promise<HTMLElement> {
    const tela = await RouterTestingHarness.create();
    const navegacao = tela.navigateByUrl('/');
    const pedido = await vi.waitFor(() => http.expectOne('/api/eu'));
    if (status === 200) pedido.flush(ANA);
    else pedido.flush(null, { status, statusText: 'erro' });
    await navegacao;
    await tela.fixture.whenStable();
    return tela.fixture.nativeElement;
  }

  function enviar(pagina: HTMLElement) {
    for (const [id, valor] of [
      ['email', 'ana@teste.local'],
      ['senha', 'segredo'],
    ]) {
      const campo = pagina.querySelector<HTMLInputElement>('#' + id)!;
      campo.value = valor;
      campo.dispatchEvent(new Event('input'));
    }
    pagina.querySelector('form')!.dispatchEvent(new Event('submit'));
    return http.expectOne('/api/sessao');
  }

  it('mostra o início quando há sessão', async () => {
    const pagina = await abrir(200);
    expect(pagina.textContent).toContain('Nova medição');
  });

  it('pede login sem sessão e entra', async () => {
    const pagina = await abrir(401);
    expect(TestBed.inject(Router).url).toBe('/entrar');
    const pedido = enviar(pagina);
    expect(pedido.request.headers.get('X-Glicemia')).toBe('1');
    pedido.flush(ANA);
    await vi.waitFor(() => expect(pagina.textContent).toContain('Nova medição'));
  });

  it('explica credenciais incorretas', async () => {
    const pagina = await abrir(401);
    enviar(pagina).flush(null, { status: 401, statusText: 'erro' });
    await vi.waitFor(() => expect(pagina.textContent).toContain('E-mail ou senha incorretos.'));
  });

  it('avisa quando o servidor não responde', async () => {
    const pagina = await abrir(500);
    expect(pagina.textContent).toContain('Não foi possível falar com o servidor');
  });
});
