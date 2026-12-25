import { Matrix4, Quaternion, Vector3, type PerspectiveCamera } from 'three';

/** What is up while nobody rolls the view. */
const UP = new Vector3(0, 1, 0);
/** How long the view takes to go to another place. */
const GLIDE = 220;

/** Where the camera is and how it is held. */
export interface Stand {
  readonly position: Vector3;
  readonly turn: Quaternion;
  readonly pole: Vector3;
}

/** A camera that looks at `middle` from a side and a distance. */
export const standAt = (middle: Vector3, from: Vector3, up: Vector3, distance: number): Stand => {
  const right = up.clone().cross(from).normalize();
  return { position: middle.clone().addScaledVector(from, distance), turn: new Quaternion().setFromRotationMatrix(new Matrix4().makeBasis(right, from.clone().cross(right), from)), pole: UP.clone() };
};

/**
 * A camera with no limits: it goes over the top, upside down and on its side. It turns sideways around a pole, and the
 * pole only leans when the view is rolled, so dragging around never tilts the horizon by itself.
 */
export class FreeCamera {
  #pole = UP.clone();
  #glide: { readonly from: Stand; readonly to: Stand; readonly around: Vector3; readonly start: number } | null = null;

  constructor(readonly camera: PerspectiveCamera) {}

  get right(): Vector3 {
    return new Vector3(1, 0, 0).applyQuaternion(this.camera.quaternion);
  }
  get up(): Vector3 {
    return new Vector3(0, 1, 0).applyQuaternion(this.camera.quaternion);
  }
  /** From what it looks at, towards the camera. */
  get back(): Vector3 {
    return new Vector3(0, 0, 1).applyQuaternion(this.camera.quaternion);
  }
  get upsideDown(): boolean {
    return this.up.dot(this.#pole) < 0;
  }
  get stand(): Stand {
    return { position: this.camera.position.clone(), turn: this.camera.quaternion.clone(), pole: this.#pole.clone() };
  }
  set stand({ position, turn, pole }: Stand) {
    this.camera.position.copy(position);
    this.camera.quaternion.copy(turn);
    this.#pole.copy(pole);
    this.#placed();
  }

  /** How far in front of the camera a point is, not how far away. */
  depthOf(point: Vector3): number {
    return -point.clone().sub(this.camera.position).dot(this.back);
  }

  /** Around a point, which stays where it is on the screen. */
  turn(around: Vector3, sideways: number, over: number): void {
    this.#rotate(around, new Quaternion().setFromAxisAngle(this.right, over));
    this.#rotate(around, new Quaternion().setFromAxisAngle(this.#pole, sideways));
  }

  roll(around: Vector3, angle: number): void {
    const by = new Quaternion().setFromAxisAngle(this.back, angle);
    this.#pole.applyQuaternion(by).normalize();
    this.#rotate(around, by);
  }

  /** To the right and up of the screen, in metres. */
  move(right: number, up: number): void {
    this.camera.position.addScaledVector(this.right, right).addScaledVector(this.up, up);
    this.#placed();
  }

  /** Closer to a point if `times` is over 1. The point stays where it is on the screen. */
  zoom(towards: Vector3, times: number, closest: number): void {
    const depth = this.depthOf(towards);
    if (depth <= 0) return;
    const most = Math.max(1, depth / closest);
    this.camera.position.sub(towards).divideScalar(Math.min(times, most)).add(towards);
    this.#placed();
  }

  /** The same place, with the horizon straight. */
  level(): Stand {
    const back = this.back;
    const across = Math.hypot(back.x, back.z) > 1e-3 ? UP.clone().cross(back) : this.right.setY(0);
    const right = across.lengthSq() > 1e-6 ? across.normalize() : new Vector3(1, 0, 0);
    const up = back.clone().cross(right).normalize();
    return { position: this.camera.position.clone(), turn: new Quaternion().setFromRotationMatrix(new Matrix4().makeBasis(right, up, back)), pole: UP.clone() };
  }

  /** Goes there around a point, in a moment. */
  glide(to: Stand, around: Vector3, now: number): void {
    this.#glide = { from: this.stand, to, around, start: now };
  }

  /** The next picture of the way. False when there is none left. */
  step(now: number): boolean {
    if (!this.#glide) return false;
    const { from, to, around, start } = this.#glide;
    const part = Math.min(1, Math.max(0, (now - start) / GLIDE));
    if (part === 1) {
      this.settle();
      return false;
    }
    const eased = part * part * (3 - 2 * part);
    const armOf = ({ position, turn }: Stand) => position.clone().sub(around).applyQuaternion(turn.clone().invert());
    const turn = from.turn.clone().slerp(to.turn, eased);
    this.stand = { position: armOf(from).lerp(armOf(to), eased).applyQuaternion(turn).add(around), turn, pole: to.pole };
    return true;
  }

  /** Is already where it was going. */
  settle(): void {
    if (this.#glide) this.stand = this.#glide.to;
    this.#glide = null;
  }

  #rotate(around: Vector3, by: Quaternion): void {
    this.camera.position.sub(around).applyQuaternion(by).add(around);
    this.camera.quaternion.premultiply(by).normalize();
    this.#placed();
  }

  /** Whoever asks what is under the pointer does not wait for the next picture. */
  #placed(): void {
    this.camera.updateMatrixWorld();
  }
}
