import type { CanDeactivateFn, Routes } from '@angular/router';
import { HomePage } from './home/home-page';
import { say } from './language/language';

const leave: CanDeactivateFn<{ leave(): Promise<true> }> = (page) => page.leave();

export const routes: Routes = [
  { path: '', component: HomePage, title: 'WingPainter' },
  { path: 'editor/:id', loadComponent: () => import('./editor/editor-page').then((m) => m.EditorPage), canDeactivate: [leave], title: 'WingPainter' },
  { path: 'credits', loadComponent: () => import('./credits/credits-page').then((m) => m.CreditsPage), title: () => say('Credits and licences, WingPainter') },
  { path: '**', redirectTo: '' },
];
