import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { routes } from './app.routes';
import { cabecalhoApi } from './conta/cabecalho-api';
import { Conta } from './conta/conta';

const ANA = { id: 'ana', nome: 'Ana', email: 'ana@teste.local', papel: 'USUARIO', ativo: true };
const ADMIN = { id: 'adm', nome: 'Davi', email: 'adm@teste.local', papel: 'ADMIN', ativo: true };
const METAS = { limiteBaixo: 70, preMin: 80, preMax: 130, posMax: 180 };

describe('contas', () => {
  let http: HttpTestingController;
  let tela: RouterTestingHarness;
  let pagina: HTMLElement;

  beforeEach(async () => {
    TestBed.configureTestingModule({
      providers: [
        provideRouter(routes),
        provideHttpClient(withInterceptors([cabecalhoApi])),
        provideHttpClientTesting(),
      ],
    });
    http = TestBed.inject(HttpTestingController);
    tela = await RouterTestingHarness.create();
    pagina = tela.fixture.nativeElement;
  });

  afterEach(() => {
    http.match((p) => /^\/api\/(medicoes|metas)/.test(p.url)); // sincronização, testada à parte
    http.verify();
  });

  async function entrarComo(usuario: object) {
    const login = TestBed.inject(Conta).entrar('x', 'x');
    http.expectOne('/api/sessao').flush(usuario);
    await login;
  }

  async function digitar(id: string, texto: string) {
    const campo = pagina.querySelector<HTMLInputElement>('#' + id)!;
    campo.value = texto;
    campo.dispatchEvent(new Event('input'));
    await tela.fixture.whenStable();
  }

  const botoes = (texto: string) =>
    [...pagina.querySelectorAll('button')].filter((b) => b.textContent!.trim() === texto);

  async function clicar(texto: string) {
    botoes(texto)[0].click();
    await tela.fixture.whenStable();
  }

  const mostra = (texto: string) =>
    vi.waitFor(() => expect(pagina.textContent!.replace(/\s+/g, ' ')).toContain(texto));

  it('cria a conta com o token do endereço e entra', async () => {
    await tela.navigateByUrl('/convite#abc-123');
    await digitar('nome', ' Ana ');
    await digitar('email', 'ana@teste.local');
    await digitar('senha', 'curta');
    await clicar('Criar conta');
    await mostra('A senha precisa ter ao menos 10 caracteres.');
    await digitar('senha', 'senha-bem-longa');
    await clicar('Criar conta');
    const pedido = http.expectOne('/api/links/usar');
    expect(pedido.request.body).toEqual({
      token: 'abc-123',
      nome: 'Ana',
      email: 'ana@teste.local',
      senha: 'senha-bem-longa',
    });
    pedido.flush(ANA);
    await mostra('Nova medição');
    expect(TestBed.inject(Router).url).toBe('/');
  });

  it('na nova senha pede só a senha e explica link vencido', async () => {
    await tela.navigateByUrl('/nova-senha#abc');
    expect(pagina.querySelector('#email')).toBeNull();
    await digitar('senha', 'senha-bem-longa');
    await clicar('Salvar nova senha');
    const pedido = http.expectOne('/api/links/usar');
    expect(pedido.request.body).toEqual({ token: 'abc', senha: 'senha-bem-longa' });
    pedido.flush(null, { status: 410, statusText: 'Gone' });
    await mostra('Este link venceu ou já foi usado.');
  });

  it('explica endereço sem token', async () => {
    await tela.navigateByUrl('/convite');
    await mostra('Este endereço está incompleto.');
  });

  it('confere e salva as metas', async () => {
    await entrarComo(ANA);
    await tela.navigateByUrl('/configuracoes');
    http.match('/api/metas').forEach((p) => p.flush(METAS));
    await vi.waitFor(() => expect(pagina.querySelector('#pre-max')).not.toBeNull());
    expect(pagina.textContent).not.toContain('Administração');
    await digitar('pre-max', '80');
    await clicar('Salvar metas');
    await mostra('"De" deve ser menor que "Até"');
    await digitar('pre-max', '120');
    await clicar('Salvar metas');
    const pedido = http.expectOne({ method: 'PUT', url: '/api/metas' });
    expect(pedido.request.body).toEqual({ ...METAS, preMax: 120 });
    pedido.flush(pedido.request.body);
    await mostra('Metas salvas.');
  });

  it('não abre a administração para conta comum', async () => {
    await entrarComo(ANA);
    await tela.navigateByUrl('/administracao');
    expect(TestBed.inject(Router).url).toBe('/');
  });

  it('gera convite e desativa somente após confirmar', async () => {
    await entrarComo(ADMIN);
    await tela.navigateByUrl('/administracao');
    http.expectOne('/api/admin/usuarios').flush([ANA, ADMIN]);
    await mostra('ana@teste.local');

    await clicar('Convidar pessoa');
    http.expectOne('/api/admin/links').flush({ token: 'tok', expiraEm: '2026-12-28T12:00:00Z' });
    await vi.waitFor(() =>
      expect(pagina.querySelector<HTMLInputElement>('#link')?.value).toBe(
        location.origin + '/convite#tok',
      ),
    );

    expect(botoes('Desativar').length).toBe(1); // a própria conta não tem o botão
    await clicar('Desativar');
    await clicar('Sim, desativar');
    const pedido = http.expectOne('/api/admin/usuarios/ana');
    expect(pedido.request.body).toEqual({ ativo: false });
    pedido.flush({ ...ANA, ativo: false });
    await mostra('Conta desativada');
  });
});
