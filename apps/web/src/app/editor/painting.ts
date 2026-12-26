import { computed, inject, Injectable, signal } from '@angular/core';
import type { Areas, Brush, FillStroke, OwnBrush, PaintLayer, PathStroke, TipName, Turn } from '@wingpainter/engine';
import type { SkinPainter } from '../engine/skin-painter';
import { addPaint, addStroke, brushesIn, copyPaint, LONGEST_PATH, mergeDown, mergeTarget, MOST_BRUSHES, MOST_PAINTS, MOST_STROKES, paintsOf } from '../projects/paint-edits';
import { StrokePath } from '../projects/stroke-path';
import type { Held, Look, PenPoint, SkinBrush, Touch } from '../viewer/viewer';
import { OpenSkin } from './open-skin';
import { RecentColors } from './recent-colors';
import { Shapes } from './shapes';

export type ToolName = 'Brush' | 'Airbrush' | 'Line' | 'Eraser' | 'Shapes' | 'Fill' | 'Pick color';
export const TOOL_KEYS: Readonly<Record<string, ToolName>> = { b: 'Brush', a: 'Airbrush', l: 'Line', e: 'Eraser', s: 'Shapes', f: 'Fill', i: 'Pick color' };

/** Pixels of the screen between two looks at the skin, and the most of them each time. */
const STEP = 3;
const MOST_LOOKS = 200;
/** What a tip needs to show what it does. */
const ROOMY = 60;

/** The end of a line, turned to the nearest 15° on the screen. */
const straight = ([x, y]: PenPoint, [toX, toY]: PenPoint): readonly [number, number] => {
  const angle = (Math.round((Math.atan2(toY - y, toX - x) * 12) / Math.PI) * Math.PI) / 12;
  const long = Math.hypot(toX - x, toY - y);
  return [x + long * Math.cos(angle), y + long * Math.sin(angle)];
};

/** What the settings begin with. */
export const START = { size: 34, spacing: 25, softness: 10, strength: 100, spray: 45 } as const;

/** The radius of the smallest brush, in metres, and how many times that is the largest. */
const THINNEST = 0.012;
const WIDEST = 75;
/** Where the slider of the size has to be for a radius. */
export const sizeOf = (radius: number): number => (radius > 0 ? (100 * Math.log(radius / THINNEST)) / Math.log(WIDEST) : 0);

interface Stroke {
  readonly layer: string;
  readonly brush: Brush;
  readonly own: OwnBrush | null;
  readonly look: Look;
  /** Where a straight line begins. Null for the rest. */
  readonly from: PenPoint | null;
  at: PenPoint;
  path: StrokePath;
  /** The hardest a pen pressed. */
  most: number;
}

/** The tools of the paint layers, and what they do on the aircraft. */
@Injectable()
export class Painting implements SkinBrush {
  readonly #skin = inject(OpenSkin);
  readonly #shapes = inject(Shapes);
  readonly #recent = inject(RecentColors);

  readonly painter = signal<SkinPainter | null>(null);
  /** The layer whose settings show, if it is one of paint. */
  readonly layer = computed((): PaintLayer | null => {
    const layer = this.#skin.project()?.layers.find((l) => l.id === this.#skin.selected());
    return layer?.kind === 'paint' ? layer : null;
  });
  readonly full = computed(() => {
    const project = this.#skin.project();
    return !!project && paintsOf(project).length >= MOST_PAINTS;
  });
  /** The one below, if both can become one. */
  readonly target = computed(() => {
    const project = this.#skin.project();
    const layer = this.layer();
    return project && layer ? mergeTarget(project, layer.id) : null;
  });
  readonly tooMany = computed(() => (this.layer()?.strokes.length ?? 0) >= MOST_STROKES);

  /** A project holds so many tips of the user, and no more. */
  noRoomFor(brush: OwnBrush): boolean {
    const project = this.#skin.project();
    const used = project ? brushesIn(project) : [];
    return used.length >= MOST_BRUSHES && used.every(({ id }) => id !== brush.id);
  }

  readonly #tool = signal<ToolName>('Brush');
  readonly tool = this.#tool.asReadonly();
  /** The one that comes back after picking a colour. */
  #before: ToolName = 'Brush';
  readonly #tip = signal<TipName | null>(null);
  readonly #own = signal<OwnBrush | null>(null);
  /** One of the app, one of the user, or neither: the round one. */
  readonly tip = this.#tip.asReadonly();
  readonly own = this.#own.asReadonly();
  /** Of a tip of the user: from one drawing to the next, as a percentage of its size. */
  readonly spacing = signal<number>(START.spacing);
  readonly turn = signal<Turn>('Along');
  readonly color = signal('#d3222a');
  /** Percentages, all of them. */
  readonly size = signal<number>(START.size);
  readonly softness = signal<number>(START.softness);
  readonly strength = signal<number>(START.strength);
  readonly spray = signal<number>(START.spray);
  readonly bothSides = signal(true);
  readonly area = signal<Areas>('Whole aircraft');

  /** In metres: from an inch to six feet across. */
  readonly radius = computed(() => THINNEST * WIDEST ** (this.size() / 100));
  readonly hasTips = computed(() => ['Brush', 'Line', 'Eraser'].includes(this.tool()));
  readonly draws = computed(() => !['Shapes', 'Fill', 'Pick color'].includes(this.tool()));
  readonly ring = computed(() => (this.layer() && !this.layer()!.hidden && this.draws() ? this.radius() : 0));

  readonly #keeping = signal<ReadonlySet<string>>(new Set());
  /** What the camouflage does to this layer, unless they said that it is fine. */
  readonly camouflage = computed((): 'below' | 'above' | null => {
    const project = this.#skin.project();
    const layer = this.layer();
    const at = project?.layers.findIndex((l) => l.kind === 'camouflage' && !l.hidden) ?? -1;
    if (!project || !layer || layer.hidden || at < 0) return null;
    if (at < project.layers.indexOf(layer)) return 'above';
    return this.#keeping().has(project.id) ? null : 'below';
  });

  #stroke: Stroke | null = null;
  /** What a click will do when it ends: a second finger may still turn it into a move of the view. */
  #click: (() => void) | null = null;

  choose(tool: ToolName): void {
    this.cancel();
    if (this.tool() !== 'Pick color') this.#before = this.tool();
    this.#tool.set(tool);
  }

  chooseTip(tip: TipName | null): void {
    if (tip) this.#makeRoomy();
    this.#own.set(null);
    this.#tip.set(tip);
  }

  chooseOwn(brush: OwnBrush): void {
    this.#makeRoomy();
    this.#tip.set(null);
    this.#own.set(brush);
  }

  #makeRoomy(): void {
    if (!this.tip() && !this.own() && this.size() < 55) this.size.set(ROOMY);
  }

  keepCamouflage(): void {
    const id = this.#skin.project()?.id;
    if (id) this.#keeping.update((ids) => new Set(ids).add(id));
  }

  /* ---- Layers ---- */

  addLayer(): void {
    const id = crypto.randomUUID();
    this.#skin.edit(addPaint(id, this.#skin.selected()), true);
    this.#skin.selected.set(id);
  }

  duplicate(): void {
    const layer = this.layer();
    if (!layer || this.full()) return;
    const id = crypto.randomUUID();
    this.#skin.edit(copyPaint(layer.id, id), true);
    this.#skin.selected.set(id);
  }

  merge(): void {
    const layer = this.layer();
    const target = this.target();
    if (!layer || !target) return;
    this.#skin.edit(mergeDown(layer.id), true);
    this.#skin.selected.set(target.id);
  }

  remove(): void {
    const layer = this.layer();
    if (layer) this.#skin.remove(layer.id);
  }

  fill(): void {
    const layer = this.layer();
    if (!layer) return;
    const stroke: FillStroke = { tool: 'fill', color: this.color(), area: this.area(), strength: this.strength() / 100 };
    if (this.tooMany()) return;
    this.#skin.edit(addStroke(layer.id, stroke), true);
    this.#recent.use(stroke.color);
  }

  /* ---- On the aircraft ---- */

  start(look: Look, point: PenPoint): boolean {
    const layer = this.layer();
    const project = this.#skin.project();
    if (!layer || !project || this.#skin.without()) return false;
    const tool = this.tool();
    if (tool === 'Pick color') {
      const touch = look(point[0], point[1]);
      this.#click = touch && (() => void this.#pick(touch));
      return !!touch;
    }
    if (tool === 'Shapes') return (!this.tooMany() || !this.#shapes.armed()) && this.#shapes.start(look, point, this.color(), this.bothSides());
    if (layer.hidden || this.tooMany()) return false;
    if (tool === 'Fill') {
      this.#click = look(point[0], point[1]) && (() => this.fill());
      return !!this.#click;
    }
    const tip = this.hasTips() ? this.tip() : null;
    const own = this.hasTips() ? this.own() : null;
    if (own && this.noRoomFor(own)) return false;
    const brush: Brush = {
      tool: tool === 'Airbrush' ? 'airbrush' : tool === 'Eraser' ? 'eraser' : 'brush',
      ...(tool !== 'Eraser' && { color: this.color() }),
      ...(tip && { tip }),
      ...(own && { own: { brush: own.id, spacing: this.spacing() / 100, turn: this.turn() } }),
      ...((tip || own) && { tipSeed: 1 + Math.floor(Math.random() * 99) }),
      radius: this.radius(),
      softness: this.softness() / 100,
      strength: (tool === 'Airbrush' ? this.spray() : this.strength()) / 100,
      bothSides: this.bothSides(),
    };
    this.#stroke = { layer: layer.id, brush, own, look, from: tool === 'Line' ? point : null, at: point, path: new StrokePath(brush.radius), most: point[2] };
    this.painter()?.startStroke(this.#skin.seen(project), layer.id, brush, own);
    this.#stroke.path.add(look(point[0], point[1]), 0, point[2]);
    this.#show();
    return true;
  }

  move(points: readonly PenPoint[], held: Held): void {
    if (this.#shapes.busy) return this.#shapes.move(points.at(-1)!, held);
    const stroke = this.#stroke;
    if (!stroke) return;
    if (stroke.from) {
      const [x, y] = held.shift ? straight(stroke.from, points.at(-1)!) : points.at(-1)!;
      /* One strength from end to end: the most it was pressed. */
      const pressure = (stroke.most = Math.max(stroke.most, ...points.map((point) => point[2])));
      stroke.path = new StrokePath(stroke.brush.radius);
      stroke.path.add(stroke.look(stroke.from[0], stroke.from[1]), 0, pressure);
      this.#follow(stroke, [stroke.from[0], stroke.from[1], pressure], [x, y, pressure]);
    } else
      for (const point of points) {
        this.#follow(stroke, stroke.at, point);
        stroke.at = point;
      }
    this.#show();
    /* No stroke may be longer: another one goes on from here. */
    if (stroke.path.numbers.length < LONGEST_PATH - MOST_LOOKS * 6 * 2) return;
    this.end();
    this.start(stroke.look, stroke.at);
  }

  end(): void {
    if (this.#shapes.busy) return this.#shapes.end();
    const click = this.#click;
    this.#click = null;
    click?.();
    const stroke = this.#stroke;
    this.#stroke = null;
    if (!stroke) return;
    const { numbers: path, pressure } = stroke.path;
    if (!path.length) return this.painter()?.cancelStroke();
    this.#skin.edit(addStroke(stroke.layer, { ...stroke.brush, path, ...(pressure && { pressure }) } satisfies PathStroke, stroke.own), true);
    this.#recent.use(stroke.brush.color);
    this.painter()?.endStroke(this.#skin.seen(this.#skin.project()!));
  }

  cancel(): void {
    if (this.#shapes.busy) return this.#shapes.cancel();
    this.#click = null;
    if (!this.#stroke) return;
    this.#stroke = null;
    this.painter()?.cancelStroke();
  }

  /** True while the button is down: nothing else may change the skin. */
  get busy(): boolean {
    return !!(this.#stroke || this.#click) || this.#shapes.busy;
  }

  key(event: KeyboardEvent): boolean {
    const { key, ctrlKey, metaKey, altKey } = event;
    if (!this.layer() || ctrlKey || metaKey || altKey) return false;
    if (key === 'Escape' && this.busy) this.cancel();
    else if (this.busy) return false;
    else if (this.tool() === 'Shapes' && this.#shapes.key(event)) return true;
    else if (key === '[' || key === ']') this.size.update((size) => Math.min(100, Math.max(0, size + (key === '[' ? -5 : 5))));
    else if (TOOL_KEYS[key.toLowerCase()]) this.choose(TOOL_KEYS[key.toLowerCase()]);
    else return false;
    return true;
  }

  /** Looks at the skin all along the way: far points joined by a straight line would go through it. */
  #follow({ look, path }: Stroke, [x, y, pressure]: PenPoint, [toX, toY, toPressure]: PenPoint): void {
    const far = Math.hypot(toX - x, toY - y);
    const looks = Math.min(MOST_LOOKS, Math.ceil(far / STEP));
    for (let i = 1; i <= looks; i++) path.add(look(x + ((toX - x) * i) / looks, y + ((toY - y) * i) / looks), far / looks, pressure + ((toPressure - pressure) * i) / looks);
  }

  #show(): void {
    const { numbers, pressure } = this.#stroke!.path;
    this.painter()?.moveStroke([...numbers], pressure);
  }

  async #pick(touch: Touch): Promise<void> {
    const project = this.#skin.project();
    if (!project) return;
    try {
      const color = await this.painter()?.colourAt(this.#skin.seen(project), touch.texture, touch.texel);
      if (!color) return;
      this.color.set(color);
      if (this.tool() === 'Pick color') this.#tool.set(this.#before);
    } catch (error) {
      console.warn('No color.', error);
    }
  }
}
