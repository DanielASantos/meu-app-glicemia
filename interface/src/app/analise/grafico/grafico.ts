import {
  Component,
  DestroyRef,
  ElementRef,
  computed,
  inject,
  input,
  signal,
  viewChild,
} from '@angular/core';
import { Metas, nomeMomento } from '../../medicao/medicao';
import { Ponto } from '../resumo';

const ALTURA = 260;
const MARGEM = { topo: 12, direita: 12, base: 28, esquerda: 40 };
const DIA = 86_400_000;

/** Glicemia ao longo do período, com a meta ao fundo. A lista da tela traz os mesmos valores. */
@Component({
  selector: 'app-grafico',
  styleUrl: './grafico.css',
  templateUrl: './grafico.html',
})
export class Grafico {
  readonly pontos = input.required<Ponto[]>();
  readonly inicio = input.required<string>();
  readonly fim = input.required<string>();
  /** Sem as metas, o gráfico sai sem faixa ao fundo. */
  readonly metas = input<Metas | null>(null);

  protected readonly altura = ALTURA;
  protected readonly margem = MARGEM;
  protected readonly largura = signal(640);
  protected readonly escolhido = signal<number | null>(null);
  private readonly area = viewChild.required<ElementRef<HTMLElement>>('area');

  private readonly dias = computed(
    () => (Date.parse(this.fim()) - Date.parse(this.inicio())) / DIA + 1,
  );

  /** Escala vertical: de 40 a 250 no mínimo, alargada quando algum valor sai disso. */
  private readonly faixaY = computed(() => {
    const valores = this.pontos()
      .filter((p) => p.medicao.leitura === 'NORMAL')
      .map((p) => p.medicao.valorMgDl!);
    const metas = this.metas();
    const menor = Math.min(40, ...valores);
    const maior = Math.max(250, metas ? metas.posMax + 20 : 0, ...valores);
    const passo = maior - menor > 320 ? 100 : 50;
    const base = menor < 40 ? Math.floor(menor / 10) * 10 : 40;
    return { base, topo: Math.ceil(maior / passo) * passo, passo };
  });

  private x(dia: string, hora: string): number {
    const largura = this.largura() - MARGEM.esquerda - MARGEM.direita;
    const desde = Date.parse(`${dia}T${hora}Z`) - Date.parse(this.inicio() + 'T00:00Z');
    return MARGEM.esquerda + (desde / (this.dias() * DIA)) * largura;
  }

  private y(valor: number): number {
    const { base, topo } = this.faixaY();
    const altura = ALTURA - MARGEM.topo - MARGEM.base;
    return MARGEM.topo + ((topo - valor) / (topo - base)) * altura;
  }

  protected readonly linhasY = computed(() => {
    const { base, topo, passo } = this.faixaY();
    const linhas = [];
    for (let v = Math.ceil(base / passo) * passo; v <= topo; v += passo) {
      linhas.push({ valor: v, y: this.y(v) });
    }
    return linhas;
  });

  /** Um rótulo por dia em 7 dias; menos rótulos nos períodos longos. */
  protected readonly marcasX = computed(() => {
    const dias = this.dias();
    const cada = dias <= 7 ? 1 : dias <= 14 ? 2 : dias <= 30 ? 5 : 15;
    const marcas = [];
    // Conta do fim para trás, para hoje sempre ter rótulo.
    for (let i = dias - 1; i >= 0; i -= cada) {
      const dia = new Date(Date.parse(this.inicio()) + i * DIA).toISOString().slice(0, 10);
      marcas.push({ dia, x: this.x(dia, '12:00'), texto: `${dia.slice(8)}/${dia.slice(5, 7)}` });
    }
    return marcas;
  });

  protected readonly meta = computed(() => {
    const metas = this.metas();
    if (!metas) return null;
    return {
      faixaTopo: this.y(metas.preMax),
      faixaAltura: this.y(metas.preMin) - this.y(metas.preMax),
      baixo: this.y(metas.limiteBaixo),
      alto: this.y(metas.posMax),
      metas,
    };
  });

  protected readonly marcas = computed(() => {
    const { base, topo } = this.faixaY();
    return this.pontos().map((p) => {
      const m = p.medicao;
      // LO e HI não têm número: ficam nas bordas da escala.
      const valor = m.leitura === 'LO' ? base : m.leitura === 'HI' ? topo : m.valorMgDl!;
      return {
        id: m.id,
        x: this.x(p.dia, p.hora),
        y: this.y(valor),
        faixa: p.faixa,
        forma: p.faixa === 'Baixo' ? 'baixo' : p.faixa === 'Alto' ? 'alto' : 'circulo',
        valor: m.leitura === 'NORMAL' ? `${m.valorMgDl} mg/dL` : m.leitura,
        descricao: `${nomeMomento(m.momento)} · ${p.dia.slice(8)}/${p.dia.slice(5, 7)} às ${p.hora}`,
      };
    });
  });

  protected readonly detalhe = computed(() => {
    const i = this.escolhido();
    return i === null ? null : (this.marcas()[i] ?? null);
  });

  /** Em períodos longos os pontos se acumulam: ficam menores, mas nunca abaixo de 8 px. */
  protected readonly raio = computed(() => (this.dias() > 30 ? 4 : 5));

  /** Triângulos com a mesma área visual do círculo. */
  protected triangulo(x: number, y: number, paraCima: boolean): string {
    const s = (paraCima ? 1 : -1) * (this.raio() / 5);
    const l = 6.5 * Math.abs(s);
    return `M${x},${y - 6.5 * s} L${x + l},${y + 4.5 * s} L${x - l},${y + 4.5 * s} Z`;
  }

  constructor() {
    if (typeof ResizeObserver === 'undefined') return;
    const observador = new ResizeObserver(([e]) => {
      if (e.contentRect.width > 0) this.largura.set(Math.round(e.contentRect.width));
    });
    queueMicrotask(() => observador.observe(this.area().nativeElement));
    inject(DestroyRef).onDestroy(() => observador.disconnect());
  }

  /** Escolhe o ponto mais próximo do ponteiro, sem exigir acertar a marca. */
  protected aproximar(evento: PointerEvent): void {
    const caixa = (evento.currentTarget as SVGElement).getBoundingClientRect();
    const escala = this.largura() / (caixa.width || this.largura());
    const px = (evento.clientX - caixa.left) * escala;
    const py = (evento.clientY - caixa.top) * escala;
    let melhor: number | null = null;
    let menor = Infinity;
    this.marcas().forEach((m, i) => {
      const d = Math.hypot(m.x - px, m.y - py);
      if (d < menor) [menor, melhor] = [d, i];
    });
    this.escolhido.set(menor <= 48 ? melhor : null);
  }

  protected teclar(evento: KeyboardEvent): void {
    const total = this.marcas().length;
    if (!total) return;
    const atual = this.escolhido();
    const passos: Record<string, number> = {
      ArrowRight: atual === null ? 0 : Math.min(total - 1, atual + 1),
      ArrowLeft: atual === null ? total - 1 : Math.max(0, atual - 1),
      Home: 0,
      End: total - 1,
    };
    if (evento.key in passos) {
      evento.preventDefault();
      this.escolhido.set(passos[evento.key]);
    } else if (evento.key === 'Escape') {
      this.escolhido.set(null);
    }
  }
}
