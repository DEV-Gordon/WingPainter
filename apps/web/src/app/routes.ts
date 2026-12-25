import type { Routes } from '@angular/router';
import { HomePage } from './home/home-page';

export const routes: Routes = [
  { path: '', component: HomePage, title: 'WingPainter' },
  { path: 'editor/:id', loadComponent: () => import('./editor/editor-page').then((m) => m.EditorPage), title: 'WingPainter' },
  { path: 'credits', loadComponent: () => import('./credits/credits-page').then((m) => m.CreditsPage), title: 'Credits and licences, WingPainter' },
  { path: '**', redirectTo: '' },
];
