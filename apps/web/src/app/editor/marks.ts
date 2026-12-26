import { computed, inject, Injectable, linkedSignal, signal } from '@angular/core';
import { markAt, type Mark, type MarkImage, type MarksLayer, type NumbersLayer, type Place } from '@wingpainter/engine';
import { SkinArt, type Drawable } from '../engine/art';
import { SkinImages } from '../engine/skin-images';
import { findLayer } from '../projects/edits';
import { addLayer } from '../projects/new-project';
import { addCopy, addItems, addPlace, copyItem, dropItem, dropPlace, editImage, editItem, editPlace, MOST, newItem, newText } from '../projects/mark-edits';
import { dragged, freeZone, nudged, placeAt, placeIn, type MarkKind, type Point } from '../projects/places';
import type { Frame } from '../viewer/frame';
import type { Pick } from '../viewer/shape';
import type { SkinTool } from '../viewer/viewer';
import { OpenSkin } from './open-skin';
import { say } from '../language/language';

const NUDGE = 0.02;
const ARROWS: Readonly<Record<string, readonly [right: number, up: number]>> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] };
/** Files saved by phones and chats have names that say nothing. */
const NO_NAME = /^[0-9a-f-]{20,}$/i;

interface Found {
  readonly layer: NumbersLayer | MarksLayer;
  readonly owner: Drawable;
  readonly place: Place;
  /** It is the one of the other side. */
  readonly copy: boolean;
}

/** Which mark and which of its places are selected, and what the mouse does to them. */
@Injectable()
export class Marks implements SkinTool {
  readonly #skin = inject(OpenSkin);
  readonly #art = inject(SkinArt);
  readonly #images = inject(SkinImages);

  /** The layer whose settings show, if it holds marks. */
  readonly layer = computed((): NumbersLayer | MarksLayer | null => {
    const layer = this.#skin.project()?.layers.find((l) => l.id === this.#skin.selected());
    return layer?.kind === 'numbers' || layer?.kind === 'marks' ? layer : null;
  });
  readonly #itemId = signal('');
  readonly item = computed((): Mark | null => {
    const layer = this.layer();
    return layer?.kind === 'marks' ? (layer.items.find((item) => item.id === this.#itemId()) ?? layer.items[0] ?? null) : null;
  });
  /** What the places belong to: the numbers, or the item. */
  readonly owner = computed((): Drawable | null => {
    const layer = this.layer();
    return layer?.kind === 'numbers' ? layer : this.item();
  });
  readonly kind = computed((): MarkKind => this.layer()?.kind ?? 'marks');
  readonly #chosen = signal<ReadonlyMap<string, string>>(new Map());
  /** The first one, until another is chosen. */
  readonly place = computed((): Place | null => {
    const owner = this.owner();
    if (!owner) return null;
    const id = this.#chosen().get(owner.id);
    return id === undefined ? (owner.places[0] ?? null) : (owner.places.find((place) => place.id === id) ?? null);
  });
  /** The next click on the aircraft places the mark. */
  readonly placing = linkedSignal({ source: () => this.owner()?.id, computation: () => false });
  readonly frame = computed((): Frame | null => {
    const owner = this.owner();
    const place = this.place();
    const art = owner && this.#art.sizes().get(owner.id);
    return art && place && !owner.hidden && !this.layer()?.hidden ? { place, art } : null;
  });
  readonly full = computed(() => {
    const layer = this.layer();
    return layer?.kind === 'marks' && layer.items.length >= MOST;
  });
  /** What went wrong with the last files. */
  readonly problem = signal('');
  readonly reading = signal(false);

  #drag: { readonly owner: string; readonly place: Place; readonly copy: boolean; readonly from: Point; moved: boolean } | null = null;

  choose(item: Mark): void {
    this.#itemId.set(item.id);
  }

  /** Puts the mark in a zone, or selects it if it is already there. */
  goTo(zone: string): void {
    const owner = this.owner();
    const platform = this.#skin.platform();
    if (!owner || !platform) return;
    if (!owner.places.some((place) => place.id === zone)) this.#skin.edit(addPlace(owner.id, placeIn(platform, zone, this.kind())));
    this.#choosePlace(owner.id, zone);
    this.placing.set(false);
  }

  change(change: Partial<Place>): void {
    const owner = this.owner();
    const place = this.place();
    if (owner && place) this.#skin.edit(editPlace(owner.id, place.id, change));
  }

  removePlace(): void {
    const owner = this.owner();
    const place = this.place();
    if (!owner || !place) return;
    this.#skin.edit(dropPlace(owner.id, place.id));
    this.#chosen.update((chosen) => new Map([...chosen].filter(([id]) => id !== owner.id)));
  }

  addText(): void {
    this.#add([(places) => newItem({ text: newText }, places)]);
  }

  addSample(id: string, name: string): void {
    this.#add([(places) => newItem({ name, image: { source: `sample:${id}`, shape: 'Original' } }, places)]);
  }

  /** They go to the layer of images, which comes with them if there is none. */
  async addFiles(files: readonly File[]): Promise<void> {
    if (!files.length) return;
    const project = this.#skin.project();
    if (!project) return;
    if (!findLayer(project, 'marks')) this.#skin.add('marks');
    const layer = findLayer(this.#skin.project()!, 'marks')!;
    const read = await this.#read(files.slice(0, MOST - layer.items.length));
    this.#add(read.map(({ name, source }) => (places) => newItem({ name, image: { source, shape: 'Original' } }, places)));
  }

  /** The new image keeps the places and the settings of the old one. */
  async replace(item: Mark, file: File): Promise<void> {
    const [read] = await this.#read([file]);
    if (!read) return;
    this.#skin.edit((project) => editItem(item.id, { name: read.name })(editImage(item.id, { source: read.source })(project)), true);
  }

  duplicate(item: Mark): void {
    const platform = this.#skin.platform();
    if (!platform) return;
    const copy = copyItem(item, placeIn(platform, freeZone(platform, this.#taken()), 'marks'));
    this.#skin.edit(addCopy(item.id, copy));
    this.choose(copy);
  }

  remove(item: Mark): void {
    this.#skin.edit(dropItem(item.id));
  }

  /* ---- On the aircraft ---- */

  /** Where the aircraft was clicked without dragging. */
  click(pick: Pick | null): void {
    const owner = this.owner();
    if (!pick || !owner || !this.placing()) return;
    const place = placeAt(pick.point, pick.normal, this.kind(), owner.places);
    this.#skin.edit(addPlace(owner.id, place));
    this.#choosePlace(owner.id, place.id);
    this.placing.set(false);
  }

  /** There is one on the aircraft. */
  readonly some = computed(() => !!this.#skin.project()?.layers.some((l) => !l.hidden && (l.kind === 'numbers' ? l.places.length : l.kind === 'marks' && l.items.some((item) => !item.hidden && item.places.length))));

  /** Goes to the mark that was clicked, whatever layer it is in. One of the layer in use goes first. */
  find(pick: Pick): void {
    const own = this.layer();
    const found = (own && this.#under(own, pick)) ?? this.#skin.project()?.layers.reduce<Found | null>((before, layer) => before ?? (layer.kind === 'numbers' || layer.kind === 'marks' ? this.#under(layer, pick) : null), null);
    if (!found) return;
    this.#skin.selected.set(found.layer.id);
    this.#take(found);
  }

  #take({ layer, owner, place }: Found): void {
    if (layer.kind === 'marks') this.#itemId.set(owner.id);
    this.#choosePlace(owner.id, place.id);
  }

  press(pick: Pick): boolean {
    const layer = this.layer();
    const found = layer && !this.placing() && !this.#skin.without() ? this.#under(layer, pick) : null;
    if (!found) return false;
    this.#take(found);
    this.#drag = { owner: found.owner.id, place: found.place, copy: found.copy, from: pick.point, moved: false };
    return true;
  }

  /** The mark of a layer that shows at a point. */
  #under(layer: NumbersLayer | MarksLayer, { point, normal }: Pick): Found | null {
    if (layer.hidden) return null;
    for (const owner of layer.kind === 'numbers' ? [layer] : layer.items) {
      const art = this.#art.sizes().get(owner.id);
      if (!art || owner.hidden) continue;
      /* The last place is painted over the others. */
      for (const place of [...owner.places].reverse()) {
        const at = markAt(place, art, point, normal);
        if (at) return { layer, owner, place, copy: at === 'copy' };
      }
    }
    return null;
  }

  move({ point, normal }: Pick): void {
    if (!this.#drag) return;
    const { owner, place, copy, from } = this.#drag;
    const change = dragged(place, copy, from, point, normal);
    if (!change) return;
    this.#drag.moved = true;
    this.#skin.edit(editPlace(owner, place.id, change));
  }

  release(): void {
    this.#drag = null;
  }

  cancel(): void {
    if (this.#drag?.moved) this.#skin.undo();
    this.#drag = null;
  }

  key({ key, shiftKey, ctrlKey, metaKey, altKey }: KeyboardEvent): boolean {
    const owner = this.owner();
    if (!owner || ctrlKey || metaKey || altKey) return false;
    const place = this.place();
    if (key === 'Escape') {
      if (this.#drag) this.cancel();
      else if (this.placing()) this.placing.set(false);
      else if (place) this.#choosePlace(owner.id, '');
      else return false;
      return true;
    }
    if (!place) return false;
    const arrow = ARROWS[key];
    if (arrow) {
      const step = shiftKey ? NUDGE * 5 : NUDGE;
      this.change(nudged(place, arrow[0] * step, arrow[1] * step));
    } else if (key === 'Delete' || key === 'Backspace') this.removePlace();
    else return false;
    return true;
  }

  #choosePlace(owner: string, place: string): void {
    this.#chosen.update((chosen) => new Map(chosen).set(owner, place));
  }

  /** Every place in use, by the numbers too. */
  #taken(): Place[] {
    return (this.#skin.project()?.layers ?? []).flatMap((l) => (l.kind === 'numbers' ? l.places : l.kind === 'marks' ? l.items.flatMap((item) => item.places) : []));
  }

  /** Each new item goes to a zone that nobody uses. */
  #add(makers: readonly ((places: readonly Place[]) => Mark)[]): void {
    const platform = this.#skin.platform();
    const project = this.#skin.project();
    /* Another layer may be selected by the time the files are read. */
    if (!platform || !project || !makers.length || (findLayer(project, 'marks')?.items.length ?? 0) >= MOST) return;
    const taken = this.#taken();
    const items = makers.map((make) => {
      const place = placeIn(platform, freeZone(platform, taken), 'marks');
      taken.push(place);
      return make([place]);
    });
    this.#skin.edit((now) => addItems(items)(addLayer(platform, 'marks')(now)), true);
    this.#skin.selected.set('marks');
    this.choose(items[0]);
  }

  async #read(files: readonly File[]): Promise<{ name: string; source: string }[]> {
    const read: { name: string; source: string }[] = [];
    const bad: string[] = [];
    this.problem.set('');
    this.reading.set(true);
    for (const file of files) {
      const plain = file.name.replace(/\.[^.]+$/, '').trim();
      try {
        const id = await this.#images.add(file);
        read.push({ name: !plain || NO_NAME.test(plain) ? 'Image' : plain.slice(0, 40), source: `file:${id}` satisfies MarkImage['source'] });
      } catch (error) {
        console.warn(`${file.name} was not read.`, error);
        bad.push(file.name);
      }
    }
    this.reading.set(false);
    if (bad.length) this.problem.set(say(bad.length > 1 ? '{} are not images this browser can read. Use PNG, JPG or WebP.' : '{} is not an image this browser can read. Use PNG, JPG or WebP.', bad.join(', ')));
    return read;
  }
}

