import { ChangeDetectionStrategy, Component, computed, effect, inject, input, signal } from '@angular/core';
import type { Platform, WeatheringLayer } from '@wingpainter/engine';
import { chosenOf } from '../download/skin-files';
import { editWeathering } from '../projects/edits';
import { Slider, Variation } from './controls';
import { OpenSkin } from './open-skin';
import { PanelFile } from './panel-file';
import { reliefNamesOf } from './relief-names';

@Component({
  selector: 'wp-weathering-panel',
  imports: [Slider, Variation],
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
  protected readonly wear = computed(() => {
    const { soot, fading, dirt } = this.layer();
    return [
      { key: 'soot', name: 'Soot', value: soot, about: 'Behind the engines and the gun' },
      { key: 'fading', name: 'Fading', value: fading, about: 'Sun-bleached paint, stronger on top' },
      { key: 'dirt', name: 'Dirt', value: dirt, about: this.file.name() ? 'Streaks, and grime in the joints' : 'Streaks along the airflow' },
    ];
  });
  protected readonly over = signal(false);
  /** The file, when the user already made the template: there is nothing to look for. */
  protected readonly inGame = signal<File | null>(null);

  constructor() {
    effect((onCleanup) => {
      let current = true;
      onCleanup(() => (current = false));
      this.inGame.set(null);
      void this.file.inGame(this.variant().file, this.wanted()).then((file) => current && this.inGame.set(file));
    });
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
