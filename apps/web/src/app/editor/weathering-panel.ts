import { ChangeDetectionStrategy, Component, computed, effect, inject, input, signal } from '@angular/core';
import type { Platform, WeatheringLayer } from '@wingpainter/engine';
import { chosenOf } from '../download/skin-files';
import { editWeathering, findLayer } from '../projects/edits';
import { fullProject } from '../projects/new-project';
import { Slider, Variation } from './controls';
import { OpenSkin } from './open-skin';
import { PanelFile } from './panel-file';
import { reliefNamesOf } from './relief-names';
import { T } from '../language/t';
import { say } from '../language/language';

@Component({
  selector: 'wp-weathering-panel',
  imports: [T, Slider, Variation],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './weathering-panel.html',
  styleUrls: ['./panel.css', './weathering-panel.css'],
})
export class WeatheringPanel {
  protected readonly skin = inject(OpenSkin);
  protected readonly file = inject(PanelFile);
  readonly layer = input.required<WeatheringLayer>();
  readonly platform = input.required<Platform>();

  /** The variant the user is painting: its template is the one they can make. */
  protected readonly variant = computed(() => chosenOf(this.platform(), this.skin.project()?.variants)[0]);
  protected readonly wanted = computed(() => `${reliefNamesOf({ variants: [this.variant()] })[0]}.tga`);
  /** How strong the lines are when the layer is added. */
  protected readonly lines = computed(() => findLayer(fullProject(this.platform()), 'weathering')!.lines);
  protected readonly wear = computed(() => {
    const { soot, fading, dirt } = this.layer();
    const { jet, gun } = this.platform();
    /* An aircraft with propellers has no nozzle, and one without a gun either has nothing that makes soot. */
    const burns = jet.length > 0 || !!(gun && [gun].flat().length);
    return [
      ...(burns ? [{ key: 'soot', name: 'Soot', value: soot, about: jet.length ? 'Behind the engines and the gun' : 'Behind the gun' } as const] : []),
      { key: 'fading', name: 'Fading', value: fading, about: 'Sun-bleached paint, stronger on top' },
      { key: 'dirt', name: 'Dirt', value: dirt, about: this.file.name() ? 'Streaks, and grime in the joints' : 'Streaks along the airflow' },
    ];
  });
  protected readonly over = signal(false);
  /** The file, when the user already made the template: there is nothing to look for. */
  protected readonly inGame = signal<File | null>(null);
  /** The user asked to look again, and it is still not there. */
  protected readonly missing = signal('');

  constructor() {
    effect((onCleanup) => {
      let current = true;
      onCleanup(() => (current = false));
      this.inGame.set(null);
      this.missing.set('');
      const [{ file }, wanted] = [this.variant(), this.wanted()];
      /* Coming back from the game is when the file may have appeared. */
      const look = () => void this.file.inGame(file, wanted).then((found) => current && this.#found(found));
      window.addEventListener('focus', look);
      onCleanup(() => window.removeEventListener('focus', look));
      this.file.canLook();
      look();
    });
  }

  #found(file: File | null): void {
    this.inGame.set(file);
    if (file) this.missing.set('');
  }

  protected async lookAgain(): Promise<void> {
    const { file, name } = this.variant();
    this.missing.set('');
    const found = await this.file.lookAgain(file, this.wanted());
    if (file !== this.variant().file) return;
    this.#found(found);
    if (found) return;
    this.missing.set(this.file.isAsleep() ? say('The browser was not allowed to read the folder of your game. Press Look again and allow it.') : say('It is not there yet. Press the wand of the {} and wait until the game says that it is done.', name));
  }

  protected edit(change: Partial<WeatheringLayer>): void {
    this.skin.edit(editWeathering(change));
  }

  protected set(key: string, value: number): void {
    this.edit({ [key]: value });
  }

  protected choose(input: HTMLInputElement): void {
    const file = input.files?.[0];
    /* So that the same file can be chosen again. */
    input.value = '';
    if (file) void this.file.bring(file, this.wanted());
  }

  protected drag(event: DragEvent): void {
    if (!event.dataTransfer?.types.includes('Files')) return;
    event.preventDefault();
    this.over.set(true);
  }

  protected drop(event: DragEvent): void {
    this.over.set(false);
    const file = event.dataTransfer?.files[0];
    if (!file) return;
    event.preventDefault();
    void this.file.bring(file, this.wanted());
  }
}
