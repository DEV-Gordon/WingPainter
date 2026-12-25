import { ChangeDetectionStrategy, Component, effect } from '@angular/core';
import { RouterLink } from '@angular/router';
import { LookButton } from '../look/look-button';
import { say } from '../language/language';
import { T } from '../language/t';
import { LanguageButton } from '../language/language-button';

/** Each one has its licence in `public/fonts/licenses`. */
const FONTS = [
  { file: 'b612', name: 'B612' },
  { file: 'chakra-petch', name: 'Chakra Petch' },
  { file: 'oswald', name: 'Oswald' },
  { file: 'overpass', name: 'Overpass' },
  { file: 'permanent-marker', name: 'Permanent Marker' },
  { file: 'roboto-slab', name: 'Roboto Slab' },
  { file: 'russo-one', name: 'Russo One' },
  { file: 'saira-extra-condensed', name: 'Saira Extra Condensed' },
  { file: 'saira-stencil-one', name: 'Saira Stencil One' },
  { file: 'stardos-stencil', name: 'Stardos Stencil' },
  { file: 'yellowtail', name: 'Yellowtail' },
];

@Component({
  selector: 'wp-credits-page',
  imports: [T, RouterLink, LanguageButton, LookButton],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './credits-page.html',
  styleUrl: './credits-page.css',
})
export class CreditsPage {
  protected readonly fonts = FONTS;

  constructor() {
    effect(() => (document.title = say('Credits and licences, WingPainter')));
  }
}
