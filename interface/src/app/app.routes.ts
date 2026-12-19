import { Routes } from '@angular/router';
import { exigeLogin } from './conta/exige-login';
import { Entrar } from './entrar/entrar';
import { Formulario } from './medicao/formulario/formulario';
import { Historico } from './medicao/historico/historico';
import { Moldura } from './moldura/moldura';

export const routes: Routes = [
  { path: 'entrar', component: Entrar, title: 'Entrar | Glicemia' },
  {
    path: '',
    component: Moldura,
    canActivate: [exigeLogin],
    children: [
      { path: '', component: Formulario, title: 'Nova medição | Glicemia' },
      { path: 'historico', component: Historico, title: 'Histórico | Glicemia' },
      { path: 'medicoes/:id', component: Formulario, title: 'Editar medição | Glicemia' },
    ],
  },
  { path: '**', redirectTo: '' },
];
