import { NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, input, linkedSignal } from '@angular/core';
import { PATTERN_NAMES, patternSwatch, schemeSwatch, type AreaName, type CamouflageLayer, type Side, type Underside } from '@wingpainter/engine';
import { applyScheme, choosePattern, colorsOf, editCamouflage, findLayer, originalColors, resetColors, sameColors, seedOf, setColor, setOpacity, setSeed, wearsScheme } from '../projects/edits';
import { SCHEMES } from '../projects/schemes';
import { ColorPicker, Slider, Swatch, Variation } from './controls';
import { Fold } from './fold';
import { OpenSkin } from './open-skin';
import { T } from '../language/t';

const WIDTH = 144;
const HEIGHT = 84;
const schemes = SCHEMES.map((scheme) => ({ scheme, rgba: schemeSwatch(scheme, WIDTH, HEIGHT) }));

@Component({
  selector: 'wp-camouflage-panel',
  imports: [T, Fold, NgTemplateOutlet, ColorPicker, Slider, Swatch, Variation],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './camouflage-panel.html',
  styleUrl: './panel.css',
})
export class CamouflagePanel {
  protected readonly skin = inject(OpenSkin);
  readonly layer = input.required<CamouflageLayer>();
  readonly underside = input.required<Underside>();
  /** The side of the platform. */
  readonly home = input.required<Side>();

  /** There is a skin of the game below: what mixes both goes first. */
  protected readonly worn = computed(() => {
    const project = this.skin.project();
    return !!project && !!findLayer(project, 'skin');
  });
  protected readonly side = linkedSignal(() => this.home());
  protected readonly schemes = computed(() => schemes.filter(({ scheme }) => scheme.side === this.side()));
  protected readonly patterns = PATTERN_NAMES.map((name) => {
    /* Each picture is drawn again only when its own seed or colours change. */
    const seed = computed(() => seedOf(this.layer(), name));
    const colors = computed(() => colorsOf(this.layer(), name));
    return { name, rgba: computed(() => patternSwatch(name, seed(), colors(), WIDTH, HEIGHT)) };
  });
  protected readonly colors = computed(() => colorsOf(this.layer(), this.layer().pattern));
  protected readonly seed = computed(() => seedOf(this.layer(), this.layer().pattern));
  protected readonly original = computed(() => sameColors(this.colors(), originalColors(this.layer())));

  protected readonly width = WIDTH;
  protected readonly sides: readonly { readonly id: Side; readonly name: string }[] = [
    { id: 'East', name: 'Eastern' },
    { id: 'West', name: 'Western' },
  ];
  protected readonly areas: readonly AreaName[] = ['Whole aircraft', 'Wings', 'Fuselage', 'Tail'];
  protected readonly applyScheme = applyScheme;
  protected readonly choosePattern = choosePattern;
  protected readonly editCamouflage = editCamouflage;
  protected readonly resetColors = resetColors;
  protected readonly setColor = setColor;
  protected readonly setOpacity = setOpacity;
  protected readonly setSeed = setSeed;
  protected readonly wearsScheme = wearsScheme;

  protected setArea(area: string): void {
    this.skin.edit(editCamouflage({ area: area as AreaName }));
  }
}
