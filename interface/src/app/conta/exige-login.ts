import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { Conta } from './conta';

export const exigeLogin: CanActivateFn = async () => {
  const conta = inject(Conta);
  const router = inject(Router);
  try {
    return (await conta.carregar()) ? true : router.parseUrl('/entrar');
  } catch {
    return router.parseUrl('/entrar?semConexao=1');
  }
};
