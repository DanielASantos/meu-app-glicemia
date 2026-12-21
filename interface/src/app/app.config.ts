import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { ApplicationConfig, isDevMode, provideBrowserGlobalErrorListeners } from '@angular/core';
import { provideRouter } from '@angular/router';
import { provideServiceWorker } from '@angular/service-worker';
import { routes } from './app.routes';
import { cabecalhoApi } from './conta/cabecalho-api';

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    provideRouter(routes),
    provideHttpClient(withInterceptors([cabecalhoApi])),
    // Guarda os arquivos do app no aparelho, para ele abrir sem internet.
    provideServiceWorker('ngsw-worker.js', { enabled: !isDevMode() }),
  ],
};
