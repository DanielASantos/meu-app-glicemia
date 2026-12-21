import { Routes } from '@angular/router';
import { Acesso } from './acesso/acesso';
import { Administracao } from './administracao/administracao';
import { Configuracoes } from './configuracoes/configuracoes';
import { exigeAdmin } from './conta/exige-admin';
import { exigeLogin } from './conta/exige-login';
import { Entrar } from './entrar/entrar';
import { Formulario } from './medicao/formulario/formulario';
import { Historico } from './medicao/historico/historico';
import { Moldura } from './moldura/moldura';

export const routes: Routes = [
  { path: 'entrar', component: Entrar, title: 'Entrar | Glicemia' },
  {
    path: 'convite',
    component: Acesso,
    data: { convite: true },
    title: 'Criar conta | Glicemia',
  },
  {
    path: 'nova-senha',
    component: Acesso,
    data: { convite: false },
    title: 'Nova senha | Glicemia',
  },
  {
    path: '',
    component: Moldura,
    canActivate: [exigeLogin],
    children: [
      { path: '', component: Formulario, title: 'Nova medição | Glicemia' },
      { path: 'historico', component: Historico, title: 'Histórico | Glicemia' },
      {
        path: 'analise',
        loadComponent: () => import('./analise/analise').then((m) => m.Analise),
        title: 'Análise | Glicemia',
      },
      { path: 'medicoes/:id', component: Formulario, title: 'Editar medição | Glicemia' },
      { path: 'configuracoes', component: Configuracoes, title: 'Configurações | Glicemia' },
      {
        path: 'administracao',
        component: Administracao,
        canActivate: [exigeAdmin],
        title: 'Administração | Glicemia',
      },
    ],
  },
  { path: '**', redirectTo: '' },
];
