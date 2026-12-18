import { Routes } from '@angular/router';
import { exigeLogin } from './conta/exige-login';
import { Entrar } from './entrar/entrar';
import { Inicio } from './inicio/inicio';

export const routes: Routes = [
  { path: 'entrar', component: Entrar, title: 'Entrar | Glicemia' },
  { path: '', component: Inicio, canActivate: [exigeLogin], title: 'Glicemia' },
  { path: '**', redirectTo: '' },
];
