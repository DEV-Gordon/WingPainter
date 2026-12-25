import { ChangeDetectionStrategy, Component, computed, inject, input, output } from '@angular/core';
import { edgeProfile, EDGES, type BaseLayer, type Platform, type Underside } from '@wingpainter/engine';
import { editBase, editUnderside, findLayer } from '../projects/edits';
import { newProject } from '../projects/new-project';
import { BASE_COLORS } from './base-colors';
import { ColorPicker, Slider, Variation } from './controls';
import { OpenSkin } from './open-skin';
import { Painting } from './painting';
import { T } from '../language/t';

const POINTS = 73;
const edges = EDGES.map((name) => ({ name, path: `M0 40${edgeProfile(name, POINTS).map((h, i) => `L${i} ${(40 - h * 40).toFixed(1)}`).join('')}L72 40z` }));
/** What Reset puts back. */
const SHAPE = ['color', 'edge', 'height', 'depth', 'length', 'softness'] as const satisfies readonly (keyof Underside)[];

@Component({
  selector: 'wp-base-panel',
  imports: [T, ColorPicker, Slider, Variation],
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
  /** There is nothing else yet. */
  protected readonly bare = computed(() => this.skin.project()?.layers.length === 1);

  protected readonly underside = computed(() => this.layer().underside);
  /** The underside the aircraft opens with. Reset leaves the variation alone. */
  readonly #first = computed(() => {
    const { color, edge, height, depth, length, softness } = findLayer(newProject(this.platform()), 'base')!.underside;
    return { color, edge, height, depth, length, softness };
  });
  protected readonly original = computed(() => SHAPE.every((key) => this.underside()[key] === this.#first()[key]));
  protected readonly hasDepth = computed(() => this.underside().edge !== 'Straight');
  protected readonly varies = computed(() => this.hasDepth() && this.underside().edge !== 'Curved');

  protected readonly paints = BASE_COLORS;
  protected readonly edges = edges;
  protected readonly editBase = editBase;

  protected edit(change: Partial<Underside>): void {
    this.skin.edit(editUnderside(change));
  }

  protected reset(): void {
    this.edit(this.#first());
  }
}
