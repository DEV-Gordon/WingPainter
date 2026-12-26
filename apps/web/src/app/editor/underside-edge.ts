import { ChangeDetectionStrategy, Component, computed, inject, input, output } from '@angular/core';
import { edgeProfile, EDGES, type Underside } from '@wingpainter/engine';
import { firstUnderside } from '../projects/new-project';
import { Slider, Variation } from './controls';
import { OpenSkin } from './open-skin';
import { T } from '../language/t';

const POINTS = 73;
const edges = EDGES.map((name) => ({ name, path: `M0 40${edgeProfile(name, POINTS).map((h, i) => `L${i} ${(40 - h * 40).toFixed(1)}`).join('')}L72 40z` }));

/** Where the underside begins, and how. The base paints it, and over a skin of the game the camouflage stops there. */
@Component({
  selector: 'wp-underside-edge',
  imports: [T, Slider, Variation],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './underside-edge.html',
  styleUrl: './panel.css',
  styles: ':host { display: contents; }',
})
export class UndersideEdge {
  readonly #skin = inject(OpenSkin);
  readonly underside = input.required<Underside>();
  /** The colours of its pictures. */
  readonly above = input.required<string>();
  readonly below = input.required<string>();
  readonly changed = output<Partial<Underside>>();

  /** The one that the aircraft opens with. */
  protected readonly first = computed(() => {
    const platform = this.#skin.platform();
    return platform ? firstUnderside(platform) : null;
  });
  protected readonly hasDepth = computed(() => this.underside().edge !== 'Straight');
  protected readonly varies = computed(() => this.hasDepth() && this.underside().edge !== 'Curved');
  protected readonly edges = edges;
}
