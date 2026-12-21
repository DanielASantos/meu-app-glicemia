import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { Conta } from './conta';

/** Só evita mostrar uma tela inútil. Quem protege os dados é o servidor. Usar dentro de exigeLogin. */
export const exigeAdmin: CanActivateFn = () =>
  inject(Conta).usuario()?.papel === 'ADMIN' || inject(Router).parseUrl('/');
