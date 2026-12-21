import {
  HttpErrorResponse,
  HttpInterceptorFn,
  HttpResponse,
  provideHttpClient,
  withInterceptors,
} from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { defer } from 'rxjs';
import { Conta } from '../conta/conta';
import { DadosMedicao, Medicao } from '../medicao/medicao';
import { Medicoes } from '../medicao/medicoes';
import { Moldura } from '../moldura/moldura';
import { MedicaoLocal, banco } from './banco';
import { Sincronizacao } from './sincronizacao';

const METAS = { limiteBaixo: 70, preMin: 80, preMax: 130, posMax: 180 };
const dados = (valorMgDl: number): DadosMedicao => ({
  valorMgDl,
  leitura: 'NORMAL',
  medidoEm: '2026-12-20T10:00:00.000Z',
  fuso: 'America/Sao_Paulo',
  momento: 'JEJUM',
  insulinaBasal: null,
  insulinaRapida: null,
  refeicao: null,
  carboidratosG: null,
  notas: null,
  remedios: [],
});

/** Mesmas regras de Medicoes.java, em memória. */
class Servidor {
  sessao: string | null = null;
  noAr = true;
  /** Grava, mas a resposta se perde no caminho. */
  perderResposta = false;
  aoReceber: (() => Promise<unknown>) | null = null;
  envios = 0;
  contas = new Map<string, Map<string, Medicao>>();

  de(dono: string) {
    if (!this.contas.has(dono)) this.contas.set(dono, new Map());
    return this.contas.get(dono)!;
  }

  gravar(dono: string, id: string, m: Omit<Medicao, 'id' | 'revisao'>): Medicao {
    const guardadas = this.de(dono);
    const atual = guardadas.get(id);
    if (atual && atual.editadoEm >= m.editadoEm) return atual;
    const revisao = Math.max(0, ...[...guardadas.values()].map((g) => g.revisao)) + 1;
    guardadas.set(id, { ...m, id, revisao });
    return guardadas.get(id)!;
  }

  readonly interceptar: HttpInterceptorFn = (p) =>
    defer(async () => {
      const falha = (status: number) => new HttpErrorResponse({ status, url: p.url });
      if (!this.noAr) throw falha(0);
      const ok = (body: unknown) => new HttpResponse({ status: 200, body });
      if (p.url === '/api/sessao') {
        this.sessao = p.method === 'POST' ? (p.body as { email: string }).email : null;
        return ok(p.method === 'POST' ? { id: this.sessao, nome: 'x', email: 'x' } : null);
      }
      if (!this.sessao) throw falha(401);
      if (p.headers.get('X-Conta') !== this.sessao) throw falha(409);
      if (p.url === '/api/metas') return ok(METAS);
      if (p.method === 'GET') {
        const desde = Number(p.url.split('desde=')[1]);
        return ok([...this.de(this.sessao).values()].filter((m) => m.revisao > desde));
      }
      this.envios++;
      const m = p.body as Medicao;
      if (m.valorMgDl === 999) throw falha(400);
      const salva = this.gravar(this.sessao, p.url.split('/').pop()!, m);
      const aoReceber = this.aoReceber;
      this.aoReceber = null;
      await aoReceber?.();
      if (this.perderResposta) throw falha(0);
      return ok(salva);
    });
}

describe('sincronização', () => {
  let servidor: Servidor;
  let conta: Conta;
  let medicoes: Medicoes;
  let sincronizacao: Sincronizacao;

  function abrirApp() {
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        provideHttpClient(withInterceptors([(p, n) => servidor.interceptar(p, n)])),
      ],
    });
    conta = TestBed.inject(Conta);
    medicoes = TestBed.inject(Medicoes);
    sincronizacao = TestBed.inject(Sincronizacao);
  }

  beforeEach(async () => {
    servidor = new Servidor();
    abrirApp();
    await conta.entrar('ana', 'x');
  });

  const local = (id: string) => banco.medicoes.get(id) as Promise<MedicaoLocal>;

  it('guarda offline, sobrevive a fechar o app e envia quando a conexão volta', async () => {
    servidor.noAr = false;
    await medicoes.salvar('a', dados(100));
    await medicoes.salvar('b', dados(110));
    await sincronizacao.agora();
    expect(sincronizacao.situacao()).toBe('semConexao');

    abrirApp();
    expect((await conta.carregar())?.id).toBe('ana');
    await vi.waitFor(() => expect(medicoes.lista().length).toBe(2));
    expect(medicoes.pendentes()).toBe(2);

    servidor.noAr = true;
    await sincronizacao.agora();
    expect(sincronizacao.situacao()).toBe('ok');
    expect([...servidor.de('ana').keys()].sort()).toEqual(['a', 'b']);
    await vi.waitFor(() => expect(medicoes.pendentes()).toBe(0));
  });

  it('não duplica quando a resposta se perde', async () => {
    servidor.perderResposta = true;
    await medicoes.salvar('a', dados(100));
    await sincronizacao.agora();
    expect((await local('a')).pendente).toBe(1);
    servidor.perderResposta = false;
    await sincronizacao.agora();
    expect(servidor.envios).toBeGreaterThan(1);
    expect(servidor.de('ana').size).toBe(1);
    expect(servidor.de('ana').get('a')!.revisao).toBe(1);
    expect((await local('a')).pendente).toBe(0);
  });

  it('não perde uma edição feita durante o envio', async () => {
    servidor.aoReceber = () => medicoes.salvar('a', dados(120));
    await medicoes.salvar('a', dados(100));
    await sincronizacao.agora();
    expect(servidor.de('ana').get('a')!.valorMgDl).toBe(120);
    expect(await local('a')).toMatchObject({ valorMgDl: 120, pendente: 0 });
  });

  it('em conflito, vale a edição mais recente nos dois lados', async () => {
    await medicoes.salvar('a', dados(100));
    await medicoes.salvar('b', dados(100));
    await sincronizacao.agora();
    servidor.noAr = false;
    await medicoes.salvar('a', dados(110));
    await medicoes.salvar('b', dados(110));
    await sincronizacao.agora();
    const outro = (id: string, segundos: number) =>
      servidor.gravar('ana', id, {
        ...dados(200),
        excluido: false,
        editadoEm: new Date(Date.now() + segundos * 1000).toISOString(),
      });
    outro('a', 60);
    servidor.de('ana').get('b')!.editadoEm = '2026-01-01T00:00:00.000Z';
    outro('b', -3600);
    servidor.noAr = true;
    await sincronizacao.agora();
    for (const [id, valor] of [
      ['a', 200],
      ['b', 110],
    ] as const) {
      expect(servidor.de('ana').get(id)!.valorMgDl).toBe(valor);
      expect(await local(id)).toMatchObject({ valorMgDl: valor, pendente: 0 });
    }
  });

  it('recebe de outro aparelho só o que é novo, inclusive exclusões', async () => {
    servidor.gravar('ana', 'a', { ...dados(100), excluido: false, editadoEm: '2026-12-20' });
    await sincronizacao.agora();
    await vi.waitFor(() => expect(medicoes.lista().length).toBe(1));
    servidor.gravar('ana', 'a', { ...dados(100), excluido: true, editadoEm: '2026-12-21' });
    await sincronizacao.agora();
    await vi.waitFor(() => expect(medicoes.lista().length).toBe(0));
    expect((await banco.recebido.get('ana'))!.ate).toBe(2);
  });

  it('excluir apaga o conteúdo do aparelho e avisa o servidor', async () => {
    await medicoes.salvar('a', { ...dados(100), notas: 'privado' });
    await medicoes.excluir(await local('a'));
    expect(await local('a')).toMatchObject({ excluido: true, notas: null, valorMgDl: null });
    await sincronizacao.agora();
    expect(servidor.de('ana').get('a')!.excluido).toBe(true);
  });

  it('uma medição recusada não segura as outras e pode ser corrigida', async () => {
    await medicoes.salvar('a', dados(999));
    await medicoes.salvar('b', dados(100));
    await sincronizacao.agora();
    expect(sincronizacao.situacao()).toBe('ok');
    expect([...servidor.de('ana').keys()]).toEqual(['b']);
    await vi.waitFor(() => expect(medicoes.recusadas()).toBe(1));
    await medicoes.salvar('a', dados(99));
    await sincronizacao.agora();
    expect(await local('a')).toMatchObject({ valorMgDl: 99, pendente: 0 });
    await vi.waitFor(() => expect(medicoes.recusadas()).toBe(0));
  });

  it('sessão vencida mantém o que falta e envia após novo login da mesma conta', async () => {
    servidor.sessao = null;
    await medicoes.salvar('a', dados(100));
    await sincronizacao.agora();
    expect(sincronizacao.situacao()).toBe('semSessao');
    await conta.entrar('ana', 'x');
    await sincronizacao.agora();
    expect(servidor.de('ana').size).toBe(1);
  });

  it('não entrega pendências de uma conta a outra', async () => {
    await medicoes.salvar('enviada', dados(100));
    await sincronizacao.agora();
    servidor.sessao = 'bia'; // cookie de outra conta, com Ana ainda no aparelho
    await medicoes.salvar('a', dados(100));
    await sincronizacao.agora();
    expect(sincronizacao.situacao()).toBe('semSessao');

    await conta.entrar('bia', 'x');
    await sincronizacao.agora();
    expect(servidor.de('bia').size).toBe(0);
    await vi.waitFor(() => expect(medicoes.prontas()).toBe(true));
    expect(medicoes.lista()).toEqual([]);
    expect(await local('enviada')).toBeUndefined(); // só o que falta enviar fica guardado

    await conta.entrar('ana', 'x');
    await sincronizacao.agora();
    expect([...servidor.de('ana').keys()].sort()).toEqual(['a', 'enviada']);
    expect(await local('enviada')).toBeDefined();
  });

  it('resposta que chega depois de sair não traz os dados de volta', async () => {
    servidor.aoReceber = () => conta.sair();
    await medicoes.salvar('a', dados(100));
    await sincronizacao.agora();
    expect(await banco.medicoes.count()).toBe(0);
    expect(await banco.recebido.count()).toBe(0);
  });

  describe('sair', () => {
    async function clicar(pagina: HTMLElement, texto: string) {
      const botao = await vi.waitFor(() => {
        const b = [...pagina.querySelectorAll('button')].find(
          (b) => b.textContent!.trim() === texto && !b.disabled,
        );
        expect(b).toBeDefined();
        return b!;
      });
      botao.click();
    }

    async function abrirMoldura(): Promise<HTMLElement> {
      const tela = TestBed.createComponent(Moldura);
      await sincronizacao.agora();
      await tela.whenStable();
      vi.spyOn(TestBed.inject(Conta), 'sair');
      return tela.nativeElement;
    }

    it('envia o que falta e apaga os dados', async () => {
      await medicoes.salvar('a', dados(100));
      await clicar(await abrirMoldura(), 'Sair');
      await vi.waitFor(async () => expect(await banco.conta.count()).toBe(0));
      expect(await banco.medicoes.count()).toBe(0);
      expect(servidor.de('ana').size).toBe(1);
    });

    it('sem conexão, não apaga nada', async () => {
      servidor.noAr = false;
      await medicoes.salvar('a', dados(100));
      const pagina = await abrirMoldura();
      await clicar(pagina, 'Sair');
      await vi.waitFor(() => expect(pagina.textContent).toContain('Conecte-se à internet antes'));
      expect(conta.sair).not.toHaveBeenCalled();
      expect((await local('a')).pendente).toBe(1);
    });

    it('com sessão vencida, avisa antes de perder', async () => {
      servidor.sessao = null;
      await medicoes.salvar('a', dados(100));
      const pagina = await abrirMoldura();
      await clicar(pagina, 'Sair');
      await vi.waitFor(() => expect(pagina.textContent).toContain('1 alteração não foi enviada'));
      expect(await banco.medicoes.count()).toBe(1);
      await clicar(pagina, 'Sair e perder');
      await vi.waitFor(async () => expect(await banco.medicoes.count()).toBe(0));
    });
  });
});
