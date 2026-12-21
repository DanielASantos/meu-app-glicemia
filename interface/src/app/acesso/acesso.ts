import { HttpErrorResponse } from '@angular/common/http';
import { Component, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { NonNullableFormBuilder, ReactiveFormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { Conta } from '../conta/conta';

/**
 * Criar conta ou definir nova senha, conforme o link. O token vem depois do # no endereço,
 * parte que o navegador não envia ao servidor e por isso não aparece em logs de acesso.
 */
@Component({
  imports: [ReactiveFormsModule, RouterLink],
  selector: 'app-acesso',
  styleUrl: '../entrar/entrar.css',
  templateUrl: './acesso.html',
})
export class Acesso {
  private readonly conta = inject(Conta);
  private readonly router = inject(Router);
  private readonly rota = inject(ActivatedRoute);

  protected readonly convite: boolean = this.rota.snapshot.data['convite'];
  protected readonly token = toSignal(this.rota.fragment);
  protected readonly senhaVisivel = signal(false);
  protected readonly erro = signal('');
  protected readonly enviando = signal(false);
  protected readonly formulario = inject(NonNullableFormBuilder).group({
    nome: '',
    email: '',
    senha: '',
  });

  protected async enviar(): Promise<void> {
    if (this.enviando()) return;
    const { nome, email, senha } = this.formulario.getRawValue();
    const problema = this.conferir(nome, email, senha);
    this.erro.set(problema);
    if (problema) return;
    this.enviando.set(true);
    try {
      const token = this.token()!;
      await this.conta.usarLink(
        this.convite ? { token, nome: nome.trim(), email: email.trim(), senha } : { token, senha },
      );
      await this.router.navigateByUrl('/', { replaceUrl: true });
    } catch (erro) {
      this.erro.set(mensagem(erro));
    } finally {
      this.enviando.set(false);
    }
  }

  private conferir(nome: string, email: string, senha: string): string {
    if (this.convite && !nome.trim()) return 'Informe seu nome.';
    if (this.convite && !/^\S+@\S+$/.test(email.trim())) return 'Informe um e-mail válido.';
    if (senha.length < 10) return 'A senha precisa ter ao menos 10 caracteres.';
    // Limite do bcrypt, em bytes: letras acentuadas contam dobrado.
    if (new TextEncoder().encode(senha).length > 72) return 'A senha é longa demais.';
    return '';
  }
}

function mensagem(erro: unknown): string {
  const status = erro instanceof HttpErrorResponse ? erro.status : 0;
  if (status === 410) return 'Este link venceu ou já foi usado. Peça outro ao administrador.';
  if (status === 409) return 'Já existe uma conta com este e-mail.';
  if (status === 400) return 'O servidor recusou os dados. Confira os campos.';
  return 'Não foi possível falar com o servidor. Tente de novo em instantes.';
}
