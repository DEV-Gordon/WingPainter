import type { Routes } from '@angular/router';
import { HomePage } from './home/home-page';

export const routes: Routes = [
  { path: '', component: HomePage, title: 'WingPainter' },
  { path: 'editor/:id', loadComponent: () => import('./editor/editor-page').then((m) => m.EditorPage), title: 'WingPainter' },
  { path: '**', redirectTo: '' },
];
