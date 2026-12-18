import { HttpErrorResponse } from '@angular/common/http';
import { Component, inject, signal } from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { Conta } from '../conta/conta';

const SEM_CONEXAO = 'Não foi possível falar com o servidor. Tente de novo em instantes.';

@Component({
  imports: [ReactiveFormsModule],
  selector: 'app-entrar',
  styleUrl: './entrar.css',
  templateUrl: './entrar.html',
})
export class Entrar {
  private readonly conta = inject(Conta);
  private readonly router = inject(Router);

  protected readonly erro = signal(
    inject(ActivatedRoute).snapshot.queryParamMap.has('semConexao') ? SEM_CONEXAO : '',
  );
  protected readonly enviando = signal(false);
  protected readonly formulario = inject(NonNullableFormBuilder).group({
    email: ['', Validators.required],
    senha: ['', Validators.required],
  });

  protected async entrar(): Promise<void> {
    if (this.enviando()) return;
    if (this.formulario.invalid) {
      this.erro.set('Preencha o e-mail e a senha.');
      return;
    }
    this.erro.set('');
    this.enviando.set(true);
    const { email, senha } = this.formulario.getRawValue();
    try {
      await this.conta.entrar(email, senha);
      await this.router.navigateByUrl('/');
    } catch (erro) {
      this.erro.set(mensagem(erro));
    } finally {
      this.enviando.set(false);
    }
  }
}

function mensagem(erro: unknown): string {
  const status = erro instanceof HttpErrorResponse ? erro.status : 0;
  if (status === 401) return 'E-mail ou senha incorretos.';
  if (status === 429) return 'Muitas tentativas. Aguarde 15 minutos e tente de novo.';
  return SEM_CONEXAO;
}
