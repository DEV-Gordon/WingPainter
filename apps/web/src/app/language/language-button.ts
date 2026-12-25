import { ChangeDetectionStrategy, Component, computed } from '@angular/core';
import { setLanguage } from './choose';
import { language } from './language';

/** Goes to the other language. It says which one in that language, for whoever does not read this one. */
@Component({
  selector: 'wp-language-button',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<button type="button" class="icon" [lang]="other()" [attr.aria-label]="name()" [title]="name()" (click)="flip()">{{ other() === 'es' ? 'ES' : 'EN' }}</button>`,
  styles: '.icon { font-weight: 700; }',
})
export class LanguageButton {
  protected readonly other = computed(() => (language() === 'en' ? 'es' : 'en'));
  protected readonly name = computed(() => (this.other() === 'es' ? 'ES, español' : 'EN, English'));

  protected flip(): void {
    setLanguage(this.other()).catch((error: unknown) => console.warn('The language could not be loaded.', error));
  }
}
