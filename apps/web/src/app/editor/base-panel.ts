import { ChangeDetectionStrategy, Component, computed, inject, input, output } from '@angular/core';
import { type BaseLayer, type Platform, type Underside } from '@wingpainter/engine';
import { editBase, editUnderside } from '../projects/edits';
import { firstUnderside } from '../projects/new-project';
import { BASE_COLORS } from './base-colors';
import { ColorPicker } from './controls';
import { OpenSkin } from './open-skin';
import { Painting } from './painting';
import { WornSkin } from './worn-skin';
import { UndersideEdge } from './underside-edge';
import { T } from '../language/t';

/** What Reset puts back. */
const SHAPE = ['color', 'edge', 'height', 'depth', 'length', 'softness'] as const satisfies readonly (keyof Underside)[];

@Component({
  selector: 'wp-base-panel',
  imports: [T, ColorPicker, UndersideEdge],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './base-panel.html',
  styleUrl: './panel.css',
})
export class BasePanel {
  protected readonly skin = inject(OpenSkin);
  readonly layer = input.required<BaseLayer>();
  readonly platform = input.required<Platform>();
  readonly skinWanted = output();
  protected readonly painting = inject(Painting);
  protected readonly worn = inject(WornSkin);
  /** There is nothing else yet. */
  protected readonly bare = computed(() => this.skin.project()?.layers.length === 1);

  protected readonly underside = computed(() => this.layer().underside);
  /** The underside the aircraft opens with. Reset leaves the variation alone. */
  readonly #first = computed(() => {
    const { color, edge, height, depth, length, softness } = firstUnderside(this.platform());
    return { color, edge, height, depth, length, softness };
  });
  protected readonly original = computed(() => SHAPE.every((key) => this.underside()[key] === this.#first()[key]));

  protected readonly paints = BASE_COLORS;
  protected readonly editBase = editBase;

  protected edit(change: Partial<Underside>): void {
    this.skin.edit(editUnderside(change));
  }

  protected reset(): void {
    this.edit(this.#first());
  }
}
