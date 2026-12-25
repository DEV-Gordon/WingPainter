import { ChangeDetectionStrategy, Component, computed, inject, input, output } from '@angular/core';
import type { SkinLayer } from '@wingpainter/engine';
import { findLayer, flipHidden, setOpacity } from '../projects/edits';
import { editWorn } from '../projects/worn-edits';
import { OVER_A_SKIN } from '../projects/new-project';
import { ColorPicker, Slider } from './controls';
import { OpenSkin } from './open-skin';
import { WornSkin } from './worn-skin';
import { T } from '../language/t';

@Component({
  selector: 'wp-skin-panel',
  imports: [T, ColorPicker, Slider],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './skin-panel.html',
  styleUrls: ['./panel.css', './skin-panel.css'],
})
export class SkinPanel {
  protected readonly skin = inject(OpenSkin);
  protected readonly worn = inject(WornSkin);
  readonly layer = input.required<SkinLayer>();
  /** The user wants to choose another one. */
  readonly replaced = output();

  /** The camouflage was made lighter to let this skin show, and still is. */
  protected readonly shared = computed(() => {
    const project = this.skin.project();
    const camouflage = project && findLayer(project, 'camouflage');
    return this.worn.letShow() && !!camouflage && !camouflage.hidden && camouflage.opacity === OVER_A_SKIN;
  });
  protected readonly over = OVER_A_SKIN;
  protected readonly size = computed(() => `${Math.max(1, Math.round((this.worn.held()?.bytes ?? 0) / 1e6))} MB`);
  protected readonly settings = computed(() => {
    const { brightness, contrast, saturation } = this.layer();
    return [
      { key: 'brightness', name: 'Brightness', value: brightness },
      { key: 'contrast', name: 'Contrast', value: contrast },
      { key: 'saturation', name: 'Saturation', value: saturation },
    ];
  });
  protected readonly flipHidden = flipHidden;
  protected readonly setOpacity = setOpacity;

  protected edit(change: Partial<SkinLayer>): void {
    this.skin.edit(editWorn(change));
  }

  protected set(key: string, value: number): void {
    this.edit({ [key]: value });
  }

  protected tint(change: Partial<SkinLayer['tint']>): void {
    this.edit({ tint: { ...this.layer().tint, ...change } });
  }

  protected reset(): void {
    this.edit({ opacity: 100, brightness: 0, contrast: 0, saturation: 0, tint: { ...this.layer().tint, amount: 0 } });
  }
}
