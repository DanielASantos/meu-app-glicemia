import { HttpInterceptorFn } from '@angular/common/http';

/** O servidor recusa alterações sem este cabeçalho, como proteção contra CSRF. */
export const cabecalhoApi: HttpInterceptorFn = (pedido, proximo) =>
  proximo(
    pedido.url.startsWith('/api/') ? pedido.clone({ setHeaders: { 'X-Glicemia': '1' } }) : pedido,
  );
