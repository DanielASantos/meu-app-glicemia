import { Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { NonNullableFormBuilder, ReactiveFormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { fusoAtual, paraInstante, paraLocal } from '../datas';
import { DadosMedicao, Leitura, MOMENTOS, Medicao, Momento, incomum, textoValor } from '../medicao';
import { MedicaoLocal } from '../../local/banco';
import { Sincronizacao } from '../../local/sincronizacao';
import { Medicoes } from '../medicoes';
import { MinhasMetas } from '../metas';

const MAXIMO_REMEDIOS = 20;

/** Problema de preenchimento, com o id do campo a corrigir. */
class Invalido extends Error {
  constructor(
    readonly campo: string,
    mensagem: string,
  ) {
    super(mensagem);
  }
}

/** Serve para criar e, quando a rota tem id, para editar. */
@Component({
  imports: [ReactiveFormsModule, RouterLink],
  selector: 'app-formulario',
  styleUrl: './formulario.css',
  templateUrl: './formulario.html',
})
export class Formulario {
  private readonly medicoes = inject(Medicoes);
  private readonly metas = inject(MinhasMetas);
  private readonly sincronizacao = inject(Sincronizacao);
  private readonly router = inject(Router);
  private readonly fb = inject(NonNullableFormBuilder);

  private readonly idEditado = inject(ActivatedRoute).snapshot.paramMap.get('id');
  /** Mantido entre tentativas, para uma repetição não criar duas medições. */
  private idNovo = crypto.randomUUID() as string;
  private original: MedicaoLocal | null = null;

  protected readonly editando = this.idEditado !== null;
  protected readonly momentos = MOMENTOS;
  protected readonly maximoRemedios = MAXIMO_REMEDIOS;
  protected readonly pronto = signal(!this.editando);
  protected readonly ocupado = signal(false);
  protected readonly erro = signal('');
  protected readonly confirmando = signal<'valor' | 'exclusao' | null>(null);
  protected readonly salva = signal<Medicao | null>(null);
  /** Calculado à parte, porque as metas podem chegar depois de salvar. */
  protected readonly resultado = computed(() => {
    const m = this.salva();
    return m && { texto: textoValor(m), faixa: this.metas.faixa(m) };
  });
  protected readonly detalhesAbertos = signal(false);

  protected readonly formulario = this.fb.group({
    valor: '',
    leitura: 'NORMAL' as Leitura,
    momento: '' as Momento | '',
    quando: paraLocal(new Date(), fusoAtual()),
    insulinaBasal: '',
    insulinaRapida: '',
    refeicao: '',
    carboidratos: '',
    remedios: this.fb.array([this.novoRemedio()]),
    notas: '',
  });
  private readonly campos = this.formulario.controls;
  protected readonly remedios = this.campos.remedios;
  protected readonly leitura = toSignal(this.campos.leitura.valueChanges, {
    initialValue: this.campos.leitura.value,
  });
  protected readonly titulo = computed(() => (this.editando ? 'Editar medição' : 'Nova medição'));

  constructor() {
    // Mudou algo: a confirmação anterior não vale mais.
    this.formulario.valueChanges.pipe(takeUntilDestroyed()).subscribe(() => {
      this.confirmando.set(null);
      this.erro.set('');
    });
    if (this.editando) {
      void this.carregar();
    } else {
      const relogio = setInterval(() => this.acertarHora(), 10_000);
      inject(DestroyRef).onDestroy(() => clearInterval(relogio));
    }
  }

  protected alternarLeitura(leitura: Leitura): void {
    const nova = this.campos.leitura.value === leitura ? 'NORMAL' : leitura;
    this.campos.leitura.setValue(nova);
    if (nova !== 'NORMAL') this.campos.valor.setValue('');
  }

  protected digitouValor(): void {
    this.campos.leitura.setValue('NORMAL');
  }

  protected adicionarRemedio(): void {
    this.remedios.push(this.novoRemedio());
  }

  protected removerRemedio(indice: number): void {
    this.remedios.removeAt(indice);
  }

  protected async salvar(confirmado = false): Promise<void> {
    if (this.ocupado()) return;
    this.salva.set(null);
    this.acertarHora();
    let dados: DadosMedicao;
    try {
      dados = this.lerDados();
    } catch (erro) {
      if (!(erro instanceof Invalido)) throw erro;
      this.mostrarInvalido(erro);
      return;
    }
    const valor = dados.valorMgDl;
    if (!confirmado && valor !== null && incomum(valor) && valor !== this.original?.valorMgDl) {
      this.confirmando.set('valor');
      return;
    }
    await this.enviar(async () => {
      const salva = await this.medicoes.salvar(this.idEditado ?? this.idNovo, dados);
      if (this.editando) {
        await this.router.navigateByUrl('/historico');
        return;
      }
      this.limpar();
      this.salva.set(salva);
    });
  }

  protected async excluir(): Promise<void> {
    await this.enviar(async () => {
      await this.medicoes.excluir(this.original!);
      await this.router.navigateByUrl('/historico');
    });
  }

  protected async carregar(): Promise<void> {
    await this.enviar(async () => {
      const m = await this.medicoes.buscar(this.idEditado!);
      if (!m) {
        this.erro.set(
          this.sincronizacao.situacao() === 'ok'
            ? 'Medição não encontrada. Ela pode ter sido excluída.'
            : 'Medição não encontrada neste aparelho. Verifique a conexão e tente de novo.',
        );
        return;
      }
      this.original = m;
      this.preencher(m);
      this.pronto.set(true);
    });
  }

  private async enviar(acao: () => Promise<void>): Promise<void> {
    this.erro.set('');
    this.ocupado.set(true);
    try {
      await acao();
    } catch (erro) {
      this.confirmando.set(null);
      console.error(erro);
      this.erro.set('Não foi possível usar os dados deste aparelho. Tente de novo.');
    } finally {
      this.ocupado.set(false);
    }
  }

  /** Enquanto a pessoa não mexe na hora, ela acompanha o relógio. */
  private acertarHora(): void {
    if (!this.editando && this.campos.quando.pristine && !this.confirmando()) {
      this.campos.quando.setValue(paraLocal(new Date(), fusoAtual()), { emitEvent: false });
    }
  }

  private limpar(): void {
    this.idNovo = crypto.randomUUID();
    this.remedios.clear();
    this.remedios.push(this.novoRemedio());
    this.formulario.reset();
    this.campos.quando.setValue(paraLocal(new Date(), fusoAtual()));
    this.detalhesAbertos.set(false);
  }

  private novoRemedio(nome = '', dose = '') {
    return this.fb.group({ nome, dose });
  }

  private preencher(m: Medicao): void {
    const texto = (n: number | null) => (n === null ? '' : String(n).replace('.', ','));
    if (m.remedios.length) {
      this.remedios.clear();
      for (const r of m.remedios) this.remedios.push(this.novoRemedio(r.nome, r.dose ?? ''));
    }
    this.formulario.patchValue({
      valor: texto(m.valorMgDl),
      leitura: m.leitura,
      momento: m.momento,
      quando: paraLocal(new Date(m.medidoEm), m.fuso),
      insulinaBasal: texto(m.insulinaBasal),
      insulinaRapida: texto(m.insulinaRapida),
      refeicao: m.refeicao ?? '',
      carboidratos: texto(m.carboidratosG),
      notas: m.notas ?? '',
    });
    this.detalhesAbertos.set(
      !!(m.refeicao || m.notas || m.remedios.length) ||
        [m.insulinaBasal, m.insulinaRapida, m.carboidratosG].some((n) => n !== null),
    );
  }

  private lerDados(): DadosMedicao {
    const f = this.formulario.getRawValue();
    const valor = f.leitura === 'NORMAL' ? lerInteiro(f.valor) : null;
    if (f.leitura === 'NORMAL' && (valor === null || !(valor >= 10 && valor <= 999))) {
      throw new Invalido('valor', 'Informe a glicemia com um número de 10 a 999.');
    }
    if (!f.momento) throw new Invalido('momento-JEJUM', 'Escolha o momento da medição.');

    const { medidoEm, fuso } = this.lerQuando(f.quando);
    const insulina = (texto: string, campo: string) => {
      const n = lerDecimal(texto);
      if (n !== null && !(n >= 0.5 && n <= 300 && Number.isInteger(n * 2))) {
        throw new Invalido(campo, 'Informe a insulina de 0,5 a 300 unidades, de meia em meia.');
      }
      return n;
    };
    const carboidratosG = lerInteiro(f.carboidratos);
    if (carboidratosG !== null && !(carboidratosG <= 1000)) {
      throw new Invalido('carboidratos', 'Informe os carboidratos com um número inteiro até 1000.');
    }
    const remedios = f.remedios
      .map((r, i) => ({ nome: r.nome.trim(), dose: r.dose.trim() || null, i }))
      .filter((r) => r.nome || r.dose)
      .map(({ nome, dose, i }) => {
        if (!nome) throw new Invalido('remedio-' + i, 'Informe o nome do remédio.');
        return { nome, dose };
      });
    return {
      valorMgDl: valor,
      leitura: f.leitura,
      momento: f.momento,
      medidoEm,
      fuso,
      insulinaBasal: insulina(f.insulinaBasal, 'insulina-basal'),
      insulinaRapida: insulina(f.insulinaRapida, 'insulina-rapida'),
      refeicao: f.refeicao.trim() || null,
      carboidratosG,
      remedios,
      notas: f.notas.trim() || null,
    };
  }

  private lerQuando(quando: string): { medidoEm: string; fuso: string } {
    const original = this.original;
    const fuso = original?.fuso ?? fusoAtual();
    // Sem mudança na tela, preserva os segundos que o campo não mostra.
    if (original && quando === paraLocal(new Date(original.medidoEm), fuso)) {
      return { medidoEm: original.medidoEm, fuso };
    }
    if (!quando) throw new Invalido('quando', 'Informe a data e a hora.');
    const instante = paraInstante(quando, fuso);
    if (instante.getTime() > Date.now()) {
      throw new Invalido('quando', 'A data e a hora não podem estar no futuro.');
    }
    if (quando < '2000-01-02') throw new Invalido('quando', 'Confira o ano da medição.');
    return { medidoEm: instante.toISOString(), fuso };
  }

  private mostrarInvalido(erro: Invalido): void {
    this.erro.set(erro.message);
    if (/^(insulina|carboidratos|remedio)/.test(erro.campo)) this.detalhesAbertos.set(true);
    setTimeout(() => document.getElementById(erro.campo)?.focus());
  }
}

/** Vazio vira nulo. Texto que não é número vira NaN, que falha em qualquer comparação. */
function lerDecimal(texto: string): number | null {
  const limpo = texto.trim().replace(',', '.');
  if (!limpo) return null;
  return /^\d+(\.\d+)?$/.test(limpo) ? Number(limpo) : NaN;
}

function lerInteiro(texto: string): number | null {
  const n = lerDecimal(texto);
  return n === null || Number.isInteger(n) ? n : NaN;
}
