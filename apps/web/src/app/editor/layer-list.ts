import { afterNextRender, ChangeDetectionStrategy, Component, computed, ElementRef, inject, Injector, signal } from '@angular/core';
import { patternSwatch, weatherSwatch, type Layer } from '@wingpainter/engine';
import { colorsOf, fixedIn, flipHidden, isFixed, moveLayer, seedOf } from '../projects/edits';
import { BASE_COLORS } from './base-colors';
import { fontOf } from '../engine/fonts';
import { renamePaint } from '../projects/paint-edits';
import { labelOf } from '../projects/mark-edits';
import { Swatch } from './controls';
import { LayerMenu } from './layer-menu';
import { MarkPicture } from './mark-picture';
import { OpenSkin } from './open-skin';
import { PaintPicture } from './paint-picture';
import { PanelFile } from './panel-file';
import { SMALL } from '../engine/sheet-reader';
import { WornSkin } from './worn-skin';
import { T } from '../language/t';
import { say } from '../language/language';
import { layerName, placeName } from '../language/names';

const WIDTH = 88;
const HEIGHT = 64;

export const titleOf = (layer: Layer): string => {
  if (layer.kind === 'paint') return layerName(layer.name.trim()) || say('Paint');
  if (layer.kind === 'skin') return layer.name.trim() || say('Skin');
  return say({ base: 'Base', camouflage: 'Camouflage', numbers: 'Numbers', marks: 'Images, text', weathering: 'Weathering' }[layer.kind]);
};

export const noteOf = (layer: Layer, hasLines: boolean): string => {
  switch (layer.kind) {
    case 'base':
      return say(BASE_COLORS.find(({ hex }) => hex === layer.color)?.name ?? layer.color);
    case 'camouflage':
      return say(layer.pattern);
    case 'numbers': {
      const { places } = layer;
      return `${layer.text.trim() || say('No text')}, ${places.length === 0 ? say('not placed') : places.length === 1 ? placeName(places[0].name).toLowerCase() : say('{} places', places.length)}`;
    }
    case 'marks': {
      const [first] = layer.items;
      return !first ? say('Empty') : layer.items.length > 1 ? say('{} items', layer.items.length) : labelOf(first);
    }
    case 'weathering': {
      const names = (['lines', 'soot', 'fading', 'dirt'] as const).filter((name) => layer[name] && (name !== 'lines' || hasLines)).map((name) => say(name)).join(', ');
      return names ? names[0].toUpperCase() + names.slice(1) : say('Off');
    }
    case 'skin':
      return say('From your game');
    case 'paint':
      if (!layer.strokes.length) return say('Empty');
      if (layer.strokes.some(({ tool }) => tool !== 'shape')) return say('Free painting');
      return layer.strokes.length === 1 ? say('One shape') : say('{} shapes', layer.strokes.length);
  }
};

/** The layers, from top to bottom. */
@Component({
  selector: 'wp-layer-list',
  imports: [T, LayerMenu, MarkPicture, PaintPicture, Swatch],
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
  /** Id of the one that is being dragged, and the place between two rows where it would fall, from 0. */
  protected readonly dragged = signal('');
  protected readonly gap = signal(-1);
  /** The one whose name is being written. */
  protected readonly renaming = signal('');
  readonly #injector = inject(Injector);
  readonly #host = inject<ElementRef<HTMLElement>>(ElementRef);

  protected drag(event: DragEvent, layer: Layer): void {
    this.dragged.set(layer.id);
    /* Firefox drags nothing without data. */
    event.dataTransfer?.setData('text/plain', titleOf(layer));
  }

  /** Over the upper half of a row it goes above it, and below it over the other one. */
  protected over(event: DragEvent, at: number): void {
    if (!this.dragged()) return;
    const { top, height } = (event.currentTarget as HTMLElement).getBoundingClientRect();
    const gap = event.clientY < top + height / 2 ? at : at + 1;
    const from = this.layers().findIndex((l) => l.id === this.dragged());
    const moves = gap <= this.lowest() + 1 && gap !== from && gap !== from + 1;
    this.gap.set(moves ? gap : -1);
    if (moves) event.preventDefault();
  }

  protected drop(event: DragEvent): void {
    const [gap, from] = [this.gap(), this.layers().findIndex((l) => l.id === this.dragged())];
    if (gap < 0) return;
    event.preventDefault();
    this.skin.edit(moveLayer(this.dragged(), gap > from ? gap - 1 : gap));
    this.stop();
  }

  /** Out of the list. From one row to the next, the other one already says where it falls. */
  protected leave(event: DragEvent): void {
    if (!(event.relatedTarget instanceof Node && (event.currentTarget as HTMLElement).parentElement!.contains(event.relatedTarget))) this.gap.set(-1);
  }

  protected stop(): void {
    this.dragged.set('');
    this.gap.set(-1);
  }

  protected ask(event: MouseEvent, menu: LayerMenu): void {
    /* The keyboard has its own key for it, and says no place. */
    if (event.target instanceof HTMLInputElement) return;
    event.preventDefault();
    const { left, bottom } = (event.currentTarget as HTMLElement).getBoundingClientRect();
    menu.open(event.clientX || event.clientY ? { x: event.clientX, y: event.clientY } : { x: left, y: bottom });
  }

  protected remove(event: Event, layer: Layer): void {
    if (layer.kind === 'base') return;
    event.preventDefault();
    this.skin.remove(layer.id);
  }

  protected startRenaming(id: string): void {
    this.skin.selected.set(id);
    this.renaming.set(id);
    /* It is not there yet. */
    afterNextRender(() => this.#host.nativeElement.querySelector<HTMLInputElement>('.rename')?.select(), { injector: this.#injector });
  }

  protected rename(id: string, name: string): void {
    if (this.renaming() !== id) return;
    this.renaming.set('');
    const layer = this.layers().find((l) => l.id === id);
    if (layer && name.trim() && name !== titleOf(layer)) this.skin.edit(renamePaint(id, name.trim()), true);
  }

}
