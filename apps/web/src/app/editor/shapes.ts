import { computed, effect, inject, Injectable, linkedSignal, signal, untracked } from '@angular/core';
import { isSeated, shapeAt, type DrawnShape, type Extent, type Outline, type PaintLayer, type ShapeStroke, type SignShape } from '@wingpainter/engine';
import type { SkinPainter } from '../engine/skin-painter';
import type { Edit } from '../projects/edits';
import { addStroke, MOST_STROKES } from '../projects/paint-edits';
import { dragged, freeZone, isShared, zonesOf, type Point } from '../projects/places';
import { addShapeCopy, copyOfShape, drawnShape, dropShape, editShape, fittedShape, INCH, longOf, middleOf, moveShape, nudgedShape, offered, seatAt, seatFrom, seatIn, shapesOf, signShape, type DrawnName, type FittedName, type Seat, type ShapeChange, type SignName } from '../projects/shape-edits';
import type { Frame } from '../viewer/frame';
import type { Held, Look, PenPoint, Touch } from '../viewer/viewer';
import { OpenSkin } from './open-skin';
import { RecentColors } from './recent-colors';

const ARROWS: Readonly<Record<string, readonly [right: number, up: number]>> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] };
/** Pixels of the screen that make a drag, and not a click with a shaky hand. */
const SHAKY = 6;
/** Of a shape that is clicked instead of drawn. */
const PLAIN = 20 * INCH;
const FAR = 9;

/** What the next press on the aircraft makes. */
type Armed = { readonly drawn: DrawnName } | { readonly sign: SignName };
type Seated = DrawnShape | SignShape;

type Gesture = { readonly look: Look; readonly start: PenPoint; readonly from: Touch; moved: boolean } & (
  | { readonly kind: 'move'; readonly shape: Seated; readonly copy: boolean }
  /** `id` is that of the shape once there is one. */
  | { readonly kind: 'draw'; readonly name: DrawnName; readonly color: string; readonly bothSides: boolean; id: string }
  | { readonly kind: 'click'; readonly act: () => void }
);

/** Closer to the middle than this, a frame has no other side: only what is in the middle, at 0, does without it. */
const boxFrame = (axis: 'side' | 'top', x: number, y: number, z: number, width: number, height: number, sides: 'Both' | 'Left' | 'Right', angle = 0): Frame => {
  const left = sides === 'Left' ? -1 : 1;
  return { place: { axis, x, y, z: z && left * Math.max(0.31, z), size: 1, rotation: -angle * left, bothSides: sides === 'Both' }, art: { width, height, sizeInPixels: 1 }, reach: FAR, mirrored: true };
};
const around = (axis: 'side' | 'top', extent: Extent, sides: 'Both' | 'Left' | 'Right'): Frame => {
  const [x, y, z] = [0, 1, 2].map((c) => middleOf(extent, c));
  return axis === 'side' ? boxFrame(axis, x, y, z, longOf(extent, 0), longOf(extent, 1), sides) : boxFrame(axis, x, y, z, longOf(extent, 2), longOf(extent, 0), sides);
};

/** The frame of a shape on the skin. Of those that go with the aircraft, it is the box around what they paint. */
export const frameOf = (shape: ShapeStroke, outline: Outline | null): Frame | null => {
  if (isSeated(shape)) {
    const { axis, x, y, z, rotation, bothSides, width, height, reach } = shape;
    return { place: { axis, x, y, z, size: 1, rotation, bothSides }, art: { width, height, sizeInPixels: 1 }, reach, mirrored: true };
  }
  if (!outline) return null;
  const { body, wing, fin, surfaces } = outline;
  const { sides } = shape;
  switch (shape.shape) {
    case 'Wing tips':
      return wing && around('top', [[wing.extent[0][0], wing.extent[0][1], shape.tip - shape.width], wing.extent[1]], sides);
    case 'Fin tip':
      return fin && around('side', [[fin.extent[0][0], shape.tip - shape.width, fin.extent[0][2]], fin.extent[1]], sides);
    case 'Nose': {
      const box: Extent = [[shape.tip - shape.length, body[0][1], 0], [shape.tip, body[1][1], body[1][2]]];
      return shape.topOnly ? boxFrame('top', middleOf(box, 0), body[1][1], 0, shape.width, shape.length, 'Right') : around('side', box, sides);
    }
    case 'Band':
      if (shape.on === 'Wings') return wing && boxFrame('top', shape.middle, middleOf(wing.extent, 1), shape.at, shape.count * shape.width, longOf(wing.extent, 0) * 1.5, sides, shape.angle);
      return boxFrame('side', shape.at, shape.middle, body[1][2], shape.count * shape.width, longOf(body, 1) * 1.5, sides, shape.angle);
    case 'Leading edges':
      return shape.wings.length && wing ? around('top', wing.extent, sides) : fin && around('side', fin.extent, sides);
    case 'Control surface': {
      const extent = surfaces[shape.surface];
      return extent ? around(shape.surface === 'Rudder' ? 'side' : 'top', extent, sides) : null;
    }
  }
};

/** The shapes of the paint layer in use: which one is selected, and what the pointer and the keys do to them. */
@Injectable()
export class Shapes {
  readonly #skin = inject(OpenSkin);
  readonly #recent = inject(RecentColors);

  readonly painter = signal<SkinPainter | null>(null);
  /** Null until it has been worked out. */
  readonly outline = signal<Outline | null>(null);
  readonly offered = computed(() => {
    const outline = this.outline();
    return outline && offered(outline);
  });

  readonly #layer = computed((): PaintLayer | null => {
    const layer = this.#skin.project()?.layers.find((l) => l.id === this.#skin.selected());
    return layer?.kind === 'paint' ? layer : null;
  });
  /** The last one, which is on top, goes first. */
  readonly list = computed(() => {
    const layer = this.#layer();
    return layer ? shapesOf(layer).toReversed() : [];
  });
  readonly #chosen = signal('');
  readonly selected = computed((): ShapeStroke | null => this.list().find(({ id }) => id === this.#chosen()) ?? null);
  readonly armed = linkedSignal<string | undefined, Armed | null>({ source: () => this.#layer()?.id, computation: () => null });
  readonly frame = computed((): Frame | null => {
    const shape = this.selected();
    return shape && !shape.hidden && !this.#layer()?.hidden ? frameOf(shape, this.outline()) : null;
  });
  /** Whether the selected one looks backwards on one side. */
  readonly backwards = computed(() => {
    const platform = this.#skin.platform();
    const shape = this.selected();
    return !!platform && !!shape && isSeated(shape) && (platform.shared ?? []).some((id) => isShared(platform, { id, x: shape.x, y: shape.y, z: shape.z }));
  });
  readonly zones = computed(() => {
    const platform = this.#skin.platform();
    return platform ? zonesOf(platform) : [];
  });

  #gesture: Gesture | null = null;

  constructor() {
    effect((onCleanup) => {
      const painter = this.painter();
      let old = false;
      onCleanup(() => (old = true));
      untracked(() => this.outline.set(null));
      painter?.outline().then(
        (outline) => {
          if (!old) this.outline.set(outline);
        },
        (error: unknown) => {
          if (!old) console.warn('The outline of the aircraft is not known.', error);
        },
      );
    });
  }

  choose(id: string): void {
    this.#chosen.set(id);
    this.armed.set(null);
  }

  addFitted(name: FittedName, color: string): void {
    const outline = this.outline();
    const shape = outline && fittedShape(name, outline, color);
    if (shape) this.#add(shape);
  }

  /** The next press makes one. With the keyboard, which cannot press, it goes to a zone. */
  arm(next: Armed, byKey: boolean, color: string, bothSides: boolean): void {
    if (!byKey) {
      const now = this.armed();
      this.armed.set(JSON.stringify(now) === JSON.stringify(next) ? null : next);
      this.#chosen.set('');
      return;
    }
    const platform = this.#skin.platform();
    if (!platform) return;
    const marks = (this.#skin.project()?.layers ?? []).flatMap((l) => (l.kind === 'numbers' ? l.places : l.kind === 'marks' ? l.items.flatMap((item) => item.places) : []));
    const used = [...marks, ...this.list().flatMap((shape) => (isSeated(shape) ? [shape] : []))];
    const taken = zonesOf(platform).filter((zone) => used.some((place) => place.x === platform.zones[zone][1] && place.z === platform.zones[zone][3]));
    const at = seatIn(platform, freeZone(platform, taken.map((id) => ({ id }))));
    const seat = (width: number, height: number): Seat => ({ ...seatAt({ point: [at.x, at.y, at.z], normal: [0, at.axis === 'side' ? 0 : at.axis === 'top' ? 1 : -1, 1] }, width, height), ...at });
    this.#add('drawn' in next ? drawnShape(next.drawn, seat(PLAIN, PLAIN), color, bothSides) : signShape(next.sign, seat, bothSides));
  }

  change(change: ShapeChange): void {
    const layer = this.#layer();
    const shape = this.selected();
    if (layer && shape) this.#skin.edit(editShape(layer.id, shape.id, change));
  }

  remove(): void {
    const layer = this.#layer();
    const shape = this.selected();
    if (layer && shape) this.#skin.edit(dropShape(layer.id, shape.id), true);
  }

  /** Changes one of the list, whichever is selected. */
  flip({ id, hidden }: ShapeStroke): void {
    const layer = this.#layer();
    if (layer) this.#skin.edit(editShape(layer.id, id, { hidden: hidden ? undefined : true }), true);
  }

  /** The list goes from top to bottom: up is over the others. */
  sort(id: string, by: 1 | -1): void {
    const layer = this.#layer();
    if (layer) this.#skin.edit(moveShape(layer.id, id, by), true);
  }

  duplicate(): boolean {
    const layer = this.#layer();
    const shape = this.selected();
    if (!layer || !shape || layer.strokes.length >= MOST_STROKES) return false;
    const copy = copyOfShape(shape);
    this.#skin.edit(addShapeCopy(layer.id, shape.id, copy), true);
    this.choose(copy.id);
    return true;
  }

  moveTo(zone: string): void {
    const platform = this.#skin.platform();
    if (platform && zone in platform.zones) this.change(seatIn(platform, zone));
  }

  /* ---- On the aircraft ---- */

  start(look: Look, start: PenPoint, color: string, bothSides: boolean): boolean {
    const layer = this.#layer();
    const from = look(start[0], start[1]);
    if (!layer || layer.hidden || !from) return false;
    const armed = this.armed();
    const common = { look, start, from, moved: false };
    if (armed && 'drawn' in armed) {
      this.#gesture = { ...common, kind: 'draw', name: armed.drawn, color, bothSides, id: '' };
      return true;
    }
    if (armed) {
      this.#gesture = { ...common, kind: 'click', act: () => this.#add(signShape(armed.sign, (width, height) => seatAt(from, width, height), bothSides)) };
      return true;
    }
    for (const shape of this.list()) {
      const at = isSeated(shape) && !shape.hidden && shapeAt(shape, from.point, from.normal);
      if (!at || !isSeated(shape)) continue;
      this.choose(shape.id);
      this.#gesture = { ...common, kind: 'move', shape, copy: at === 'copy' };
      return true;
    }
    this.#gesture = { ...common, kind: 'click', act: () => void this.#chooseUnder(from) };
    return true;
  }

  move([x, y]: PenPoint, held: Held): void {
    const gesture = this.#gesture;
    const layer = this.#layer();
    if (!gesture || !layer || gesture.kind === 'click') return;
    if (!gesture.moved && Math.hypot(x - gesture.start[0], y - gesture.start[1]) < SHAKY) return;
    const to = gesture.look(x, y);
    if (!to) return;
    if (gesture.kind === 'move') {
      const change = dragged(gesture.shape, gesture.copy, gesture.from.point, to.point, to.normal);
      if (!change) return;
      this.#skin.edit(editShape(layer.id, gesture.shape.id, change));
    } else {
      const seat = seatFrom(gesture.from, to.point as Point, { square: held.shift, centred: held.alt });
      if (gesture.id) this.#skin.edit(editShape(layer.id, gesture.id, { ...seat, ...(gesture.name === 'Ring' && { border: drawnShape('Ring', seat, gesture.color, true).border! }) }));
      else gesture.id = this.#add(drawnShape(gesture.name, seat, gesture.color, gesture.bothSides), false);
    }
    gesture.moved = true;
  }

  end(): void {
    const gesture = this.#gesture;
    this.#gesture = null;
    if (gesture?.kind === 'click') gesture.act();
    else if (gesture?.kind === 'draw' && !gesture.moved) this.#add(drawnShape(gesture.name, seatAt(gesture.from, PLAIN, PLAIN), gesture.color, gesture.bothSides));
    if (gesture?.kind === 'draw') this.armed.set(null);
  }

  cancel(): void {
    const gesture = this.#gesture;
    this.#gesture = null;
    if (gesture?.moved) this.#skin.undo();
  }

  get busy(): boolean {
    return !!this.#gesture;
  }

  key({ key, shiftKey, target }: KeyboardEvent): boolean {
    if (key === 'Escape') {
      if (this.armed()) this.armed.set(null);
      else if (this.selected()) this.#chosen.set('');
      else return false;
      return true;
    }
    const shape = this.selected();
    /* There, these keys already do something. */
    if (!shape || (target instanceof Element && target.matches('input, select, textarea'))) return false;
    if (key === 'Delete' || key === 'Backspace') {
      this.remove();
      return true;
    }
    const arrow = ARROWS[key];
    const step = shiftKey ? INCH * 6 : INCH;
    const change = arrow && nudgedShape(shape, arrow[0] * step, arrow[1] * step);
    if (!change) return false;
    this.change(change);
    return true;
  }

  /** Those that go with the aircraft have no box of their own: the painter knows what they cover. */
  async #chooseUnder({ texture, texel }: Touch): Promise<void> {
    const project = this.#skin.project();
    const layer = this.#layer();
    if (!project || !layer) return;
    try {
      const id = await this.painter()?.shapeAt(project, layer.id, texture, texel);
      if (id !== undefined && this.#layer()?.id === layer.id) this.#chosen.set(id ?? '');
    } catch (error) {
      console.warn('No shape.', error);
    }
  }

  #add(shape: ShapeStroke, alone = true): string {
    const layer = this.#layer();
    if (!layer) return '';
    const add: Edit = addStroke(layer.id, shape);
    this.#skin.edit(add, alone);
    this.#recent.use(shape.color);
    this.#chosen.set(shape.id);
    if (alone) this.armed.set(null);
    return shape.id;
  }
}
