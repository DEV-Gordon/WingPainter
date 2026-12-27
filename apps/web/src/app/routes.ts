import { type CanDeactivateFn, type Routes, type UrlMatcher } from '@angular/router';
import { HomePage } from './home/home-page';
import { say } from './language/language';

const leave: CanDeactivateFn<{ leave(): Promise<true> }> = (page) => page.leave();

/** `questions` and `questions/bans` are the same page, so that opening an answer does not make it again. */
const questions: UrlMatcher = (parts) => (parts[0]?.path === 'questions' && parts.length < 3 ? { consumed: parts, posParams: parts[1] ? { id: parts[1] } : {} } : null);

export const routes: Routes = [
  { path: '', component: HomePage, title: 'WingPainter' },
  { path: 'editor/:id', loadComponent: () => import('./editor/editor-page').then((m) => m.EditorPage), canDeactivate: [leave], title: 'WingPainter' },
  { path: 'credits', loadComponent: () => import('./credits/credits-page').then((m) => m.CreditsPage), title: () => say('Credits and licences, WingPainter') },
  { matcher: questions, loadComponent: () => import('./questions/questions-page').then((m) => m.QuestionsPage), title: () => say('Questions, WingPainter') },
  { path: '**', redirectTo: '' },
];
