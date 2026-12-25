import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { patternSwatch, weatherSwatch, type Layer } from '@wingpainter/engine';
import { colorsOf, fixedIn, flipHidden, isFixed, moveLayer, seedOf } from '../projects/edits';
import { BASE_COLORS } from './base-colors';
import { fontOf } from '../engine/fonts';
import { labelOf } from '../projects/mark-edits';
import { Swatch } from './controls';
import { MarkPicture } from './mark-picture';
import { OpenSkin } from './open-skin';
import { PaintPicture } from './paint-picture';
import { PanelFile } from './panel-file';
import { SMALL } from '../engine/sheet-reader';
import { WornSkin } from './worn-skin';

const WIDTH = 88;
const HEIGHT = 64;

export const titleOf = (layer: Layer): string => {
  if (layer.kind === 'paint') return layer.name.trim() || 'Paint';
  if (layer.kind === 'skin') return layer.name.trim() || 'Skin';
  return { base: 'Base', camouflage: 'Camouflage', numbers: 'Numbers', marks: 'Images, text', weathering: 'Weathering' }[layer.kind];
};

export const noteOf = (layer: Layer, hasLines: boolean): string => {
  switch (layer.kind) {
    case 'base':
      return BASE_COLORS.find(({ hex }) => hex === layer.color)?.name ?? layer.color;
    case 'camouflage':
      return layer.pattern;
    case 'numbers': {
      const { places } = layer;
      return `${layer.text.trim() || 'No text'}, ${places.length === 0 ? 'not placed' : places.length === 1 ? places[0].name.toLowerCase() : `${places.length} places`}`;
    }
    case 'marks': {
      const [first] = layer.items;
      return !first ? 'Empty' : layer.items.length > 1 ? `${layer.items.length} items` : labelOf(first);
    }
    case 'weathering': {
      const names = (['lines', 'soot', 'fading', 'dirt'] as const).filter((name) => layer[name] && (name !== 'lines' || hasLines)).join(', ');
      return names ? names[0].toUpperCase() + names.slice(1) : 'Off';
    }
    case 'skin':
      return 'From your game';
    case 'paint':
      if (!layer.strokes.length) return 'Empty';
      if (layer.strokes.some(({ tool }) => tool !== 'shape')) return 'Free painting';
      return layer.strokes.length === 1 ? 'One shape' : `${layer.strokes.length} shapes`;
  }
};

/** The layers, from top to bottom. */
@Component({
  selector: 'wp-layer-list',
  imports: [MarkPicture, PaintPicture, Swatch],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './layer-list.html',
  styleUrl: './layer-list.css',
})
export class LayerList {
  protected readonly skin = inject(OpenSkin);
  protected readonly file = inject(PanelFile);
  protected readonly wear = weatherSwatch(WIDTH, HEIGHT);
  protected readonly layers = computed(() => this.skin.project()?.layers ?? []);
  readonly #camouflage = computed(() => this.layers().find((l) => l.kind === 'camouflage') ?? null);
  protected readonly pattern = computed(() => {
    const layer = this.#camouflage();
    return layer && patternSwatch(layer.pattern, seedOf(layer, layer.pattern), colorsOf(layer, layer.pattern), WIDTH, HEIGHT);
  });

  protected readonly worn = inject(WornSkin);
  protected readonly small = SMALL;
  protected readonly isFixed = isFixed;
  /** The lowest place that a layer can go to. */
  protected readonly lowest = computed(() => {
    const project = this.skin.project();
    return project ? project.layers.length - fixedIn(project) - 1 : 0;
  });
  protected readonly width = WIDTH;
  protected readonly titleOf = titleOf;
  protected readonly noteOf = noteOf;
  protected readonly flipHidden = flipHidden;
  protected readonly moveLayer = moveLayer;
  protected readonly fontOf = fontOf;
  #dragged = '';

  protected drag(event: DragEvent, layer: Layer): void {
    this.#dragged = layer.id;
    /* Firefox drags nothing without data. */
    event.dataTransfer?.setData('text/plain', titleOf(layer));
  }

  protected over(event: DragEvent, layer: Layer): void {
    if (this.#dragged && !isFixed(layer)) event.preventDefault();
  }

  protected drop(event: DragEvent, at: number): void {
    event.preventDefault();
    this.skin.edit(moveLayer(this.#dragged, at));
    this.#dragged = '';
  }
}
