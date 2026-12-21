import { Component, inject } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { Instalacao } from './local/instalacao';

@Component({
  imports: [RouterOutlet],
  selector: 'app-root',
  template: '<router-outlet />',
})
export class App {
  constructor() {
    // Criada já na abertura, porque o navegador oferece a instalação uma única vez.
    inject(Instalacao);
  }
}
