import { Vector3 } from 'three';
import type { FreeCamera } from './free-camera';

export type Hold = 'turn' | 'move' | null;

/** What the hands need to know of the aircraft. */
export interface Ground {
  /** The skin under a point of the page. */
  under(x: number, y: number): Vector3 | null;
  /** The middle of the aircraft, and how far its ends are from it. */
  middle(): { readonly center: Vector3; readonly radius: number };
  /** True while some of the aircraft is on the screen. */
  inSight(): boolean;
  /** Someone took the view. */
  taken(): void;
  changed(): void;
}

interface Spot {
  readonly x: number;
  readonly y: number;
}

interface Gesture {
  readonly kind: 'turn' | 'move' | 'two fingers';
  /** The point that the hand holds. */
  readonly point: Vector3;
  /** Upside down, the hand would push the wrong way. */
  readonly side: 1 | -1;
  at: Spot;
  spread: number;
  angle: number;
  /** Two fingers never close straight: it does not roll until they mean it. */
  twist: number;
  rolls: boolean;
}

/** As in the flat views. */
const NOTCH = 0.95;
const CLOSEST = 0.04;
const FARTHEST = 8;
const MEANT = 0.14;
/** Closer than this to the middle, a small move would roll too much. */
const ARM = 80;

const STEPS: Readonly<Record<string, readonly [number, number]>> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] };

/** Moves a free camera with the mouse, a pen, fingers and the keys. */
export class FreeControls {
  left: Hold = 'turn';
  right: Hold = 'move';
  /** What one finger does. */
  one: Hold = 'turn';
  readonly #fingers = new Map<number, Spot>();
  #mouse: number | null = null;
  #gesture: Gesture | null = null;
  readonly #stop = new AbortController();

  constructor(
    readonly view: FreeCamera,
    private readonly element: HTMLElement,
    private readonly ground: Ground,
  ) {
    const { signal } = this.#stop;
    element.addEventListener('pointerdown', (e) => this.#down(e), { signal });
    element.addEventListener('pointermove', (e) => this.#move(e), { signal });
    /* The viewer says here that a finger is gone when it was the palm of the hand. */
    for (const end of ['pointerup', 'pointercancel'] as const) element.ownerDocument.addEventListener(end, (e) => this.#up(e), { signal });
    element.addEventListener('contextmenu', (e) => e.preventDefault(), { signal });
    element.addEventListener('wheel', (e) => this.#wheel(e), { signal, passive: false });
  }

  dispose(): void {
    this.#stop.abort();
  }

  /** Arrows turn, with Shift they move, comma and full stop roll, plus and minus zoom. */
  key(key: string, shift: boolean): boolean {
    const zoom = { '+': 1.2, '=': 1.2, '-': 1 / 1.2 }[key];
    const roll = { ',': 0.1, '.': -0.1 }[key];
    const step = STEPS[key];
    if (!zoom && !roll && !step) return false;
    this.view.settle();
    const around = this.#middleOfView();
    if (zoom) this.#zoom(around, zoom);
    else if (roll) this.view.roll(this.#ahead(), roll);
    else if (shift) this.#push(around, -step[0] * 40, step[1] * 40);
    else this.view.turn(around, step[0] * 0.1 * this.#side, -step[1] * 0.1);
    return true;
  }

  get #side(): 1 | -1 {
    return this.view.upsideDown ? -1 : 1;
  }

  #down(e: PointerEvent): void {
    this.view.settle();
    if (e.pointerType === 'touch') {
      this.#fingers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      this.element.setPointerCapture(e.pointerId);
      return this.#regrip();
    }
    const hold = [this.left, 'move' as const, this.right][e.button];
    if (!hold) return;
    this.#mouse = e.pointerId;
    this.element.setPointerCapture(e.pointerId);
    this.#grip(hold === 'turn' && (e.shiftKey || e.ctrlKey || e.metaKey) ? 'move' : hold, { x: e.clientX, y: e.clientY });
  }

  #move(e: PointerEvent): void {
    const at = { x: e.clientX, y: e.clientY };
    if (this.#fingers.has(e.pointerId)) {
      this.#fingers.set(e.pointerId, at);
      if (this.#gesture) this.#follow(this.#middleOfFingers(), false);
    } else if (this.#gesture && this.#mouse === e.pointerId) this.#follow(at, e.altKey);
  }

  #up({ pointerId }: PointerEvent): void {
    if (this.#fingers.delete(pointerId)) this.#regrip();
    else if (this.#mouse === pointerId) {
      this.#mouse = null;
      this.#gesture = null;
    }
  }

  /** One finger more or less is another gesture, from where the fingers are now. */
  #regrip(): void {
    this.#gesture = null;
    const { size } = this.#fingers;
    if (!size || (size === 1 && !this.one)) return;
    this.#grip(size === 2 ? 'two fingers' : size === 1 ? this.one! : 'turn', this.#middleOfFingers());
  }

  #grip(kind: Gesture['kind'], at: Spot): void {
    const point = this.ground.under(at.x, at.y) ?? (kind === 'turn' ? this.#middleOfView() : this.#across(at));
    this.#gesture = { kind, point, side: this.#side, at, ...this.#pinch(), twist: 0, rolls: false };
    this.ground.taken();
  }

  #follow(at: Spot, rolling: boolean): void {
    const gesture = this.#gesture!;
    const { kind, point, side, at: before } = gesture;
    const [dx, dy] = [at.x - before.x, at.y - before.y];
    gesture.at = at;
    if (kind === 'turn' && rolling) this.view.roll(this.#ahead(), this.#wheeled(before, at));
    else if (kind === 'turn') {
      const whole = (2 * Math.PI) / (this.element.clientHeight || 1);
      this.view.turn(point, -dx * whole * side, -dy * whole);
    } else {
      if (kind === 'two fingers') this.#twoFingers(gesture);
      this.#push(point, dx, dy);
    }
    this.ground.changed();
  }

  #twoFingers(gesture: Gesture): void {
    const { spread, angle } = this.#pinch();
    if (spread && gesture.spread) this.#zoom(gesture.point, spread / gesture.spread);
    /* The short way from one angle to the other. */
    const by = Math.atan2(Math.sin(angle - gesture.angle), Math.cos(angle - gesture.angle));
    gesture.spread = spread;
    gesture.angle = angle;
    if (gesture.rolls) return this.view.roll(gesture.point, by);
    gesture.twist += by;
    gesture.rolls = Math.abs(gesture.twist) > MEANT;
  }

  #wheel(e: WheelEvent): void {
    e.preventDefault();
    if (this.#gesture || !e.deltaY) return;
    this.view.settle();
    const at = { x: e.clientX, y: e.clientY };
    const long = e.deltaY * [1, 16, 100][e.deltaMode] * (e.ctrlKey ? 10 : 1);
    this.#zoom(this.ground.under(at.x, at.y) ?? this.#across(at), NOTCH ** (long * 0.01));
    this.ground.taken();
    this.ground.changed();
  }

  /** Moves the aircraft with the hand: the point goes where the pointer goes. */
  #push(point: Vector3, dx: number, dy: number): void {
    const metres = this.#metres(point);
    this.#guard(() => this.view.move(-dx * metres, 0));
    this.#guard(() => this.view.move(0, dy * metres));
  }

  #zoom(towards: Vector3, times: number): void {
    const { center, radius } = this.ground.middle();
    const { camera } = this.view;
    const far = () => camera.position.distanceTo(center) > radius * FARTHEST;
    const before = this.view.stand;
    const wasFar = far();
    this.#guard(() => this.view.zoom(towards, times, radius * CLOSEST));
    if (times < 1 && far() && !wasFar) this.view.stand = before;
  }

  /** The aircraft does not leave the screen. If it was already out, anything goes. */
  #guard(change: () => void): void {
    const before = this.view.stand;
    change();
    if (this.ground.inSight()) return;
    const after = this.view.stand;
    this.view.stand = before;
    if (!this.ground.inSight()) this.view.stand = after;
  }

  /** Metres in a pixel, as far away as that point. */
  #metres(point: Vector3): number {
    const { fov } = this.view.camera;
    return (2 * Math.max(this.view.depthOf(point), 0) * Math.tan((fov * Math.PI) / 360)) / (this.element.clientHeight || 1);
  }

  /** How far away the aircraft is, also when it is not in front. */
  get #depth(): number {
    const { center, radius } = this.ground.middle();
    return Math.max(this.view.depthOf(center), radius * 0.2);
  }

  #ahead(): Vector3 {
    return this.view.camera.position.clone().addScaledVector(this.view.back, -this.#depth);
  }

  /** The point of the air under the pointer, next to the aircraft. */
  #across({ x, y }: Spot): Vector3 {
    const { left, top, width, height } = this.element.getBoundingClientRect();
    const ahead = this.#ahead();
    const metres = this.#metres(ahead);
    return ahead.addScaledVector(this.view.right, (x - left - width / 2) * metres).addScaledVector(this.view.up, (top + height / 2 - y) * metres);
  }

  /** What to turn around when nobody points at anything: the aircraft, or what is seen of it. */
  #middleOfView(): Vector3 {
    const { center } = this.ground.middle();
    const { x, y } = center.clone().project(this.view.camera);
    if (this.view.depthOf(center) > 0 && Math.abs(x) < 0.7 && Math.abs(y) < 0.7) return center.clone();
    const { left, top, width, height } = this.element.getBoundingClientRect();
    return this.ground.under(left + width / 2, top + height / 2) ?? center.clone();
  }

  /** How much a hand that goes from one place to the other rolls the picture, as a steering wheel. */
  #wheeled(from: Spot, to: Spot): number {
    const { left, top, width, height } = this.element.getBoundingClientRect();
    const [x, y] = [from.x - left - width / 2, from.y - top - height / 2];
    return (x * (to.y - from.y) - y * (to.x - from.x)) / Math.max(x * x + y * y, ARM * ARM);
  }

  #middleOfFingers(): Spot {
    const all = [...this.#fingers.values()];
    return { x: all.reduce((sum, { x }) => sum + x, 0) / all.length, y: all.reduce((sum, { y }) => sum + y, 0) / all.length };
  }

  #pinch(): { spread: number; angle: number } {
    const [a, b] = this.#fingers.values();
    return a && b ? { spread: Math.hypot(b.x - a.x, b.y - a.y), angle: Math.atan2(b.y - a.y, b.x - a.x) } : { spread: 0, angle: 0 };
  }
}
