import {
  Box3,
  BufferAttribute,
  DataTexture,
  DirectionalLight,
  HemisphereLight,
  LinearFilter,
  LinearMipmapLinearFilter,
  LineBasicMaterial,
  LineLoop,
  BufferGeometry,
  Mesh,
  MeshBasicMaterial,
  MeshLambertMaterial,
  MeshStandardMaterial,
  MOUSE,
  OrthographicCamera,
  PCFShadowMap,
  PerspectiveCamera,
  PlaneGeometry,
  type Quaternion,
  Raycaster,
  RGBAFormat,
  Scene,
  Sphere,
  SRGBColorSpace,
  Texture,
  TOUCH,
  Vector2,
  Vector3,
  WebGLRenderer,
  WebGLRenderTarget,
} from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { flatten, pickFlat } from './flat-skin';
import { FreeCamera, standAt, type Stand } from './free-camera';
import { FreeControls } from './free-controls';
import { MarkFrame, type Frame } from './frame';
import { BrushRing } from './ring';
import { meshesOf, pickSkin, preparePicks, readShape, type Pick, type Shape } from './shape';

export type FlatView = 'left' | 'right' | 'top' | 'bottom';
export type PaneId = '3d' | FlatView | 'texture';
/** A side of the aircraft to look at. */
export type Side = FlatView | 'nose' | 'tail';

export class NoWebGlError extends Error {
  override readonly name = 'NoWebGlError';
}

/** The light of the 3D view. The three amounts are parts of the light that shows a colour as it is. */
export interface Lighting {
  readonly sky: number;
  readonly above: string;
  readonly below: string;
  readonly sun: number;
  readonly sunColor: string;
  /** Towards the sun. */
  readonly from: readonly [x: number, y: number, z: number];
}
/** Light from above and a little from the front. */
export const DAY: Lighting = { sky: 0.52, above: '#ffffff', below: '#8d9497', sun: 0.62, sunColor: '#ffffff', from: [0.35, 1, 0.22] };

/** Where each flat view looks from, and what is up on the screen. */
const FLAT: Readonly<Record<FlatView, { from: Vector3; up: Vector3 }>> = {
  left: { from: new Vector3(0, 0, -1), up: new Vector3(0, 1, 0) },
  right: { from: new Vector3(0, 0, 1), up: new Vector3(0, 1, 0) },
  top: { from: new Vector3(0, 1, 0), up: new Vector3(0, 0, -1) },
  bottom: { from: new Vector3(0, -1, 0), up: new Vector3(0, 0, 1) },
};
/** The same for the 3D view. */
export const SIDES: Readonly<Record<Side, { from: Vector3; up: Vector3 }>> = {
  ...FLAT,
  nose: { from: new Vector3(1, 0, 0), up: new Vector3(0, 1, 0) },
  tail: { from: new Vector3(-1, 0, 0), up: new Vector3(0, 1, 0) },
};
const UP = new Vector3(0, 1, 0);
/** Front right, a little above. */
const START = new Vector3(0.62, 0.5, 0.8).normalize();
const FIELD_OF_VIEW = 26;
const BARE = '#a4adb1';
/** Room left around the aircraft. */
const MARGIN = 1.08;
const CLICK = 4;
/** How long after its first paint the aircraft gets ready to be clicked, unless it is clicked before. */
const UNHURRIED = 400;
/** Letting go of the graphics card can stop the page for a moment: it waits until the next screen is there. */
const GONE = 3000;
/** Points of the aircraft that say whether it is still on the screen. */
const WATCHED = 400;
/** Where a keyboard writes, so the space bar is for that. */
const WRITING = 'input:not([type=range], [type=checkbox], [type=color]), select, textarea';
/** Seconds of a whole turn of the aircraft on the first screen. */
const TURN = 48;

/** What the mouse does on the skin, when it is not moving the view. */
export interface SkinTool {
  /** True to keep the whole gesture: the view stays still until `release`. */
  press(pick: Pick): boolean;
  move(pick: Pick): void;
  release(): void;
  /** Put it back: the gesture was to move the view. */
  cancel(): void;
  /** True if the key was for it. */
  key(event: KeyboardEvent): boolean;
}

/** A point of the skin, and how large it looks: metres in one pixel of the screen. */
export interface Touch extends Pick {
  readonly metresPerPixel: number;
}

/** What is under a point of the page, in the view where the gesture began. */
export type Look = (x: number, y: number) => Touch | null;

/** A point of the page, and how hard the pen presses there, from 0 to 1. A mouse and a finger always give 1. */
export type PenPoint = readonly [x: number, y: number, pressure: number];

/** The keys that are down. */
export interface Held {
  readonly shift: boolean;
  readonly alt: boolean;
}

/** Has the left button for itself, also outside the aircraft. The right one moves the view. */
export interface SkinBrush {
  /** False if there is nothing to do until the next press. */
  start(look: Look, point: PenPoint): boolean;
  /** Every point the pointer went through since the last time. */
  move(points: readonly PenPoint[], held: Held): void;
  end(): void;
  /** Forget it: the gesture was to move the view. */
  cancel(): void;
  /** True if the key was for it. */
  key(event: KeyboardEvent): boolean;
}

/** How the 3D view is held, and how wide it is for its height. */
export interface Held3d extends Stand {
  readonly aspect: number;
}

/** A picture of the aircraft, whole, from one place. Without a background, it is transparent. */
export interface Shot {
  readonly width: number;
  readonly height: number;
  /** From where, and what is up. By default, as the 3D view starts. */
  readonly from?: Vector3;
  readonly up?: Vector3;
  readonly background?: string;
  /** From here instead, with at least all that is seen from here. */
  readonly held?: Held3d;
  /** With no perspective, and with this scale: the middle of the aircraft goes in the middle. */
  readonly metresPerPixel?: number;
  /** This much of a whole turn around the aircraft, always from the same distance. */
  readonly around?: number;
  /** By day, whatever the light of the view is. */
  readonly byDay?: boolean;
}

/** The largest piece of a picture that is drawn at once, in pixels. */
const PIECE = 2048;
const SAMPLES = 4;
const toLinear = Float32Array.from({ length: 256 }, (_, i) => (i <= 10 ? i / 255 / 12.92 : ((i / 255 + 0.055) / 1.055) ** 2.4));
const toByte = (light: number) => Math.round(255 * (light <= 0.0031308 ? light * 12.92 : 1.055 * light ** (1 / 2.4) - 0.055));

interface Pane {
  readonly id: PaneId;
  readonly element: HTMLElement;
  readonly camera: PerspectiveCamera | OrthographicCamera;
  readonly controls: OrbitControls | FreeControls;
  /** Until the user moves it, the view fits the pane again when the pane changes size. */
  moved: boolean;
  width: number;
  height: number;
  readonly release: () => void;
}

/** What a pane showed, to find it the same when it comes back. */
type Place = Stand | { readonly position: Vector3; readonly target: Vector3; readonly zoom: number };

const paintTexture = (rgba: Uint8ClampedArray<ArrayBuffer>, size: number, anisotropy: number): DataTexture => {
  const texture = new DataTexture(rgba, size, size, RGBAFormat);
  texture.colorSpace = SRGBColorSpace;
  texture.magFilter = LinearFilter;
  texture.minFilter = LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.anisotropy = anisotropy;
  /* The first row of the sheet is v = 0, as in the model. */
  texture.flipY = false;
  texture.needsUpdate = true;
  /* While all of it waits to be sent, there is no point in asking for some rows. */
  texture.userData['whole'] = true;
  texture.onUpdate = () => (texture.userData['whole'] = false);
  return texture;
};

/** The three axes, and every way between them. */
const WAYS_OUT = [-1, 0, 1].flatMap((x) => [-1, 0, 1].flatMap((y) => [-1, 0, 1].map((z) => new Vector3(x, y, z)))).filter((way) => way.lengthSq());

/** The points of a shape that go farthest each way: whatever fits them, fits it. */
const farthest = (count: number, at: (i: number) => Vector3): Vector3[] => {
  const best = WAYS_OUT.map(() => ({ reach: -Infinity, point: new Vector3() }));
  for (let i = 0; i < count; i++) {
    const point = at(i);
    for (const [n, way] of WAYS_OUT.entries()) {
      const reach = point.dot(way);
      if (reach > best[n].reach) best[n] = { reach, point };
    }
  }
  return count ? best.map(({ point }) => point) : [];
};

/** Sends to the graphics card only the rows with something new, each from its first texel to its last. */
const addRows = (texture: DataTexture, changed: Int32Array): void => {
  if (texture.userData['whole']) return;
  const { width } = texture.image;
  const rows = new Map<number, [first: number, last: number]>();
  for (const texel of changed) {
    const row = Math.floor(texel / width);
    const ends = rows.get(row);
    if (!ends) rows.set(row, [texel, texel]);
    else if (texel < ends[0]) ends[0] = texel;
    else if (texel > ends[1]) ends[1] = texel;
  }
  for (const [first, last] of rows.values()) texture.addUpdateRange(first * 4, (last - first + 1) * 4);
};

/** At its edges the aircraft comes mixed with black: takes it out, and leaves how much there is of each. */
const clearEdges = (rgba: Uint8ClampedArray): void => {
  for (let i = 0; i < rgba.length; i += 4) {
    const alpha = rgba[i + 3] / 255;
    if (alpha && alpha < 1) for (let c = i; c < i + 3; c++) rgba[c] = toByte(Math.min(1, toLinear[rgba[c]] / alpha));
  }
};

/**
 * Shows the aircraft in one canvas. Each pane is an element laid over it: it says where that view goes and receives the
 * mouse. Nothing is drawn while nothing changes.
 */
export class AircraftViewer {
  readonly #renderer: WebGLRenderer;
  readonly #scene = new Scene();
  readonly #sheetScene = new Scene();
  readonly #sky = new HemisphereLight();
  readonly #sun = new DirectionalLight('#ffffff');
  /** Goes with the view, for the belly when the aircraft is upside down. */
  readonly #lamp = new DirectionalLight('#ffffff', 0);
  readonly #glass = new MeshStandardMaterial({ color: '#23282b', roughness: 0.28, metalness: 0 });
  readonly #metal = new MeshLambertMaterial({ color: '#33383b' });
  readonly #sheet = new Mesh(new PlaneGeometry(1, 1), new MeshBasicMaterial({ color: BARE }));
  readonly #outlines = new Mesh(new PlaneGeometry(1, 1), new MeshBasicMaterial({ transparent: true, depthTest: false }));
  readonly #frame: LineLoop;
  readonly #selection = new MarkFrame();
  readonly #ring = new BrushRing();
  /** The sheet of each texture, to paint on it. Made when it is first needed. */
  readonly #flats = new Map<number, Mesh>();
  #hovered: Pick | null = null;
  #ringRadius = 0;
  #framed: Frame | null = null;
  #brush: SkinBrush | null = null;
  /** Once a pen is used, fingers only move the view. */
  #pen = false;
  /** Pens that do not measure it always say 0.5. */
  #feels = false;
  readonly #resizes: ResizeObserver;
  readonly #panes = new Map<PaneId, Pane>();
  readonly #places = new Map<PaneId, Place>();
  #shape: Shape | null = null;
  #opening: ArrayBuffer | null = null;
  readonly #box = new Box3(new Vector3(-8, -1, -6), new Vector3(8, 3, 6));
  #points: readonly Vector3[] = [];
  /** The space bar is down: the left button moves the view, whoever had it. */
  #space = false;
  /** The last thing that moved was the pointer, over a view. */
  #over = false;
  readonly #keys = new AbortController();
  #textures: DataTexture[] = [];
  #shown = 0;
  #frameAsked = 0;
  #closed = false;
  #preparing = 0;
  #turning = false;
  #lastTurn = 0;
  /** Null is without light or shadows: every colour is that of its texel. */
  #lighting: Lighting | null = DAY;
  /** On while the 3D view is drawn, and only then: what is drawn over the skin there is not in the pictures. */
  readonly dressed = { value: false };
  /** From how far the aircraft fits all the way around, for a width and height. */
  #roundabout: { readonly aspect: number; readonly distance: number } | null = null;

  /** Called with the skin that was clicked, or null outside it. */
  onPick: (pick: Pick | null) => void = () => {};
  tool: SkinTool | null = null;
  /** Called with how the 3D view is held, whenever it is drawn. */
  onView: (held: Quaternion) => void = () => {};

  /** Throws `NoWebGlError` where WebGL 2 is missing. */
  constructor(private readonly canvas: HTMLCanvasElement) {
    try {
      this.#renderer = new WebGLRenderer({ canvas, antialias: true, alpha: true });
    } catch (cause) {
      throw new NoWebGlError('WebGL 2 is missing.', { cause });
    }
    this.#renderer.autoClear = false;
    this.#renderer.shadowMap.enabled = true;
    this.#renderer.shadowMap.type = PCFShadowMap;
    this.#renderer.shadowMap.autoUpdate = false;
    this.#sun.castShadow = true;
    this.#sun.shadow.mapSize.set(2048, 2048);
    this.#sun.shadow.normalBias = 0.03;
    this.#sun.shadow.bias = -0.0004;
    this.#scene.add(this.#sky, this.#sun, this.#sun.target, this.#lamp, this.#lamp.target);

    /* In the plane, v = 1 is the top; in the sheet, v = 0. */
    for (const { geometry } of [this.#sheet, this.#outlines]) {
      const uv = geometry.getAttribute('uv');
      for (let i = 0; i < uv.count; i++) uv.setY(i, 1 - uv.getY(i));
    }
    this.#outlines.position.z = 0.1;
    this.#outlines.visible = false;
    const corners = new BufferGeometry().setAttribute('position', new BufferAttribute(new Float32Array([-0.5, -0.5, 0.2, 0.5, -0.5, 0.2, 0.5, 0.5, 0.2, -0.5, 0.5, 0.2]), 3));
    this.#frame = new LineLoop(corners, new LineBasicMaterial({ color: '#566267' }));
    this.#sheetScene.add(this.#sheet, this.#outlines, this.#frame);

    this.#resizes = new ResizeObserver(() => this.requestFrame());
    this.#resizes.observe(canvas);
    this.#listenSpace(this.#keys.signal);
  }

  /** Shows another aircraft, without paint until `setPicture`. False if there is a newer one, or nobody to see it. */
  async open(glb: ArrayBuffer): Promise<boolean> {
    this.#opening = glb;
    const shape = await readShape(glb);
    if (this.#closed || this.#opening !== glb) {
      for (const mesh of meshesOf(shape)) mesh.geometry.dispose();
      return false;
    }
    this.#clearShape();
    this.#shape = shape;
    for (const mesh of shape.paint) {
      /* The aircraft of the first screen comes with its paint. */
      const map = mesh.material instanceof MeshStandardMaterial ? mesh.material.map : null;
      mesh.material = this.#ring.on(this.#selection.on(new MeshLambertMaterial(map ? { map } : { color: BARE })));
    }
    for (const mesh of shape.glass) mesh.material = this.#glass;
    for (const mesh of shape.dark) mesh.material = this.#metal;
    this.#box.makeEmpty();
    const points: Vector3[] = [];
    for (const mesh of meshesOf(shape)) {
      mesh.castShadow = mesh.receiveShadow = true;
      this.#scene.add(mesh);
      this.#box.expandByObject(mesh);
      const position = mesh.geometry.getAttribute('position');
      const at = (i: number) => new Vector3().fromBufferAttribute(position, i).applyMatrix4(mesh.matrixWorld);
      for (let i = 0; i < position.count; i += 7) points.push(at(i));
      points.push(...farthest(position.count, at));
    }
    this.#points = points;
    this.#roundabout = null;
    this.#placeSun();
    this.#places.clear();
    for (const pane of this.#panes.values()) this.#fit(pane);
    this.requestFrame();
    return true;
  }

  /** Lays a painted sheet on its part of the aircraft. With `changed`, only those texels are other than before. */
  setPicture(texture: number, rgba: Uint8ClampedArray<ArrayBuffer>, size: number, changed?: Int32Array): void {
    const mesh = this.#shape?.paint[texture];
    if (!mesh) return;
    let picture = this.#textures[texture];
    if (picture?.image.width === size) {
      if (changed && picture.image.data === rgba) addRows(picture, changed);
      else {
        picture.clearUpdateRanges();
        picture.userData['whole'] = true;
      }
      picture.image.data = rgba;
      picture.needsUpdate = true;
    } else {
      if (!picture) this.#prepareSoon();
      picture?.dispose();
      picture = this.#textures[texture] = paintTexture(rgba, size, Math.min(8, this.#renderer.capabilities.getMaxAnisotropy()));
      const material = mesh.material as MeshLambertMaterial;
      material.map = picture;
      material.color.set('#ffffff');
      material.needsUpdate = true;
      if (texture === this.#shown) this.showSheet(texture);
    }
    this.requestFrame();
  }

  /** Which texture the flat sheet shows. */
  showSheet(texture: number): void {
    this.#shown = texture;
    const { material } = this.#sheet;
    material.map = this.#textures[texture] ?? null;
    material.color.set(material.map ? '#ffffff' : BARE);
    material.needsUpdate = true;
    for (const [n, flat] of this.#flats) flat.visible = n === texture;
    this.requestFrame();
  }

  /** The edges of the parts, over the flat sheet. Null hides them. */
  setOutlines(picture: ImageBitmap | null): void {
    const { material } = this.#outlines;
    material.map?.dispose();
    material.map = null;
    if (picture) {
      const map = new Texture(picture);
      map.colorSpace = SRGBColorSpace;
      map.flipY = false;
      map.needsUpdate = true;
      material.map = map;
    }
    material.needsUpdate = true;
    this.#outlines.visible = !!picture;
    this.requestFrame();
  }

  /** Draws the aircraft apart from the screen, with the light of the 3D view and nothing else around. Null without one. */
  shoot(shot: Shot): ImageData | null {
    if (!this.#shape || this.#closed) return null;
    const { width, height, background } = shot;
    const { radius } = this.#box.getBoundingSphere(new Sphere());
    const { camera, position, turn } = this.#aim(shot);
    camera.position.copy(position);
    camera.quaternion.copy(turn);
    camera.near = radius / 100;
    camera.far = radius * 30;
    camera.updateMatrixWorld();
    const piece = (size: number) => Math.min(PIECE, size);
    /* The card turns the light into colours, as it does for the screen. */
    const sheet = new WebGLRenderTarget(piece(width), piece(height), { samples: SAMPLES, colorSpace: SRGBColorSpace });
    const picture = new ImageData(width, height);
    const renderer = this.#renderer;
    const [frame, lighting] = [this.#framed, this.#lighting];
    if (shot.byDay) this.setLighting(DAY);
    this.setFrame(null);
    this.#ring.set(null, 0);
    try {
      this.#light({ up: new Vector3(0, 1, 0).applyQuaternion(turn), back: new Vector3(0, 0, 1).applyQuaternion(turn) });
      renderer.setRenderTarget(sheet);
      renderer.setClearColor(background ?? '#000000', background ? 1 : 0);
      for (let top = 0; top < height; top += PIECE)
        for (let left = 0; left < width; left += PIECE) {
          const [w, h] = [piece(width - left), piece(height - top)];
          sheet.viewport.set(0, 0, w, h);
          sheet.scissor.set(0, 0, w, h);
          camera.setViewOffset(width, height, left, top, w, h);
          renderer.setRenderTarget(sheet);
          renderer.clear();
          renderer.render(this.#scene, camera);
          const pixels = new Uint8Array(w * h * 4);
          renderer.readRenderTargetPixels(sheet, 0, 0, w, h, pixels);
          /* The card begins at the bottom. */
          for (let row = 0; row < h; row++) picture.data.set(pixels.subarray((h - 1 - row) * w * 4, (h - row) * w * 4), ((top + row) * width + left) * 4);
        }
    } finally {
      renderer.setRenderTarget(null);
      renderer.setClearColor('#000000', 0);
      sheet.dispose();
      if (shot.byDay) this.setLighting(lighting);
      this.setFrame(frame);
      this.#hover(this.#hovered);
    }
    if (!background) clearEdges(picture.data);
    return picture;
  }

  setLighting(lighting: Lighting | null): void {
    this.#lighting = lighting;
    this.#placeSun();
    this.requestFrame();
  }

  /** The painted meshes, one for each texture. */
  get skins(): readonly Mesh[] {
    return this.#shape?.paint ?? [];
  }

  /** One step closer, or farther, in every view there is. */
  zoom(closer: boolean): void {
    for (const pane of this.#panes.values()) if (this.#byKey(pane, closer ? '+' : '-', false)) pane.moved = true;
    this.requestFrame();
  }

  /** Draws a frame around a mark, wherever it lands. Null takes it off. */
  setFrame(frame: Frame | null): void {
    this.#framed = frame;
    this.#selection.set(frame, getComputedStyle(this.canvas).getPropertyValue('--accent'));
    this.requestFrame();
  }

  /** Who has the left button, instead of the view. */
  setBrush(brush: SkinBrush | null): void {
    if (brush === this.#brush) return;
    this.#brush = brush;
    for (const pane of this.#panes.values()) this.#setButtons(pane);
    this.#hover(null);
  }

  /** The size of the brush, in metres. Zero shows no ring. */
  setRing(radius: number): void {
    this.#ringRadius = radius;
    this.#hover(this.#hovered);
  }

  attach(id: PaneId, element: HTMLElement): void {
    this.detach(id);
    const camera = id === '3d' ? new PerspectiveCamera(FIELD_OF_VIEW, 1, 0.1, 500) : new OrthographicCamera(-1, 1, 1, -1, 0.1, 500);
    if (id !== '3d' && id !== 'texture') camera.up.copy(FLAT[id].up);
    const controls = camera instanceof PerspectiveCamera ? this.#freeControls(camera, element) : new OrbitControls(camera, element);
    const stop = new AbortController();
    const pane: Pane = { id, element, camera, controls, moved: false, width: 0, height: 0, release: () => stop.abort() };
    if (controls instanceof OrbitControls) {
      controls.enableDamping = false;
      controls.enableRotate = false;
      controls.zoomToCursor = true;
      controls.minZoom = 0.5;
      controls.maxZoom = 40;
      controls.addEventListener('start', () => (pane.moved = true));
      controls.addEventListener('change', () => this.requestFrame());
    }
    this.#panes.set(id, pane);
    this.#setButtons(pane);
    this.#sortPointers(pane, stop.signal);
    this.#listen(pane, stop.signal);
    this.#resizes.observe(element);

    const place = this.#places.get(id);
    this.#fit(pane);
    if (place) {
      pane.moved = true;
      if (controls instanceof FreeControls) {
        if ('turn' in place) controls.view.stand = place;
      } else if ('zoom' in place) {
        camera.position.copy(place.position);
        camera.zoom = place.zoom;
        controls.target.copy(place.target);
        controls.update();
      }
    }
    /* Who came first had the room for itself, and now shares its scale. */
    for (const other of this.#panes.values()) if (other !== pane) this.#resize(other, other.width, other.height);
    this.requestFrame();
  }

  detach(id: PaneId): void {
    const pane = this.#panes.get(id);
    if (!pane) return;
    const { camera, controls } = pane;
    if (controls instanceof FreeControls) controls.view.settle();
    if (!pane.moved) this.#places.delete(id);
    else this.#places.set(id, controls instanceof FreeControls ? controls.view.stand : { position: camera.position.clone(), target: controls.target.clone(), zoom: camera.zoom });
    pane.release();
    controls.dispose();
    this.#resizes.unobserve(pane.element);
    this.#panes.delete(id);
    this.requestFrame();
  }

  /** Turns the aircraft slowly, until someone moves it. */
  setTurning(turning: boolean): void {
    this.#turning = turning;
    this.requestFrame();
  }

  /** Puts every view back where it started. */
  resetView(): void {
    this.#places.clear();
    for (const pane of this.#panes.values()) this.#fit(pane);
    this.requestFrame();
  }

  /** Looks at a whole side of the aircraft, level. */
  lookFrom(side: Side): void {
    const pane = this.#panes.get('3d');
    if (!(pane?.controls instanceof FreeControls)) return;
    const { from, up } = SIDES[side];
    const target = this.#box.getCenter(new Vector3());
    const distance = this.#frameSpace(target, pane.width / pane.height, from, up);
    this.#glide(pane, pane.controls.view, standAt(target, from, up, distance), target);
  }

  /** Puts the horizon straight, without going anywhere else. */
  level(): void {
    const pane = this.#panes.get('3d');
    if (!(pane?.controls instanceof FreeControls)) return;
    const { view } = pane.controls;
    this.#glide(pane, view, view.level(), view.camera.position.clone());
  }

  /** What is under a point of the page. */
  pick(id: PaneId, clientX: number, clientY: number): Touch | null {
    const pane = this.#panes.get(id);
    if (!pane || !this.#shape) return null;
    const { camera, element } = pane;
    const ray = new Raycaster();
    ray.setFromCamera(this.#onPane(pane, clientX, clientY), camera);
    /* How much of what is in front fits in a pixel. */
    const flatPixel = camera instanceof OrthographicCamera ? (camera.top - camera.bottom) / camera.zoom / (element.clientHeight || 1) : 0;
    if (id === 'texture') {
      const flat = this.#flat();
      const hit = flat && pickFlat(flat, this.#shown, ray);
      return hit && { ...hit, metresPerPixel: hit.metresPerUnit * flatPixel };
    }
    const hit = pickSkin(this.#shape, ray);
    if (!hit) return null;
    const far = camera.position.distanceTo(new Vector3(...hit.point));
    return { ...hit, metresPerPixel: flatPixel || (2 * far * Math.tan((FIELD_OF_VIEW * Math.PI) / 360)) / (element.clientHeight || 1) };
  }

  requestFrame(): void {
    if (this.#closed || this.#frameAsked) return;
    this.#frameAsked = requestAnimationFrame(() => {
      this.#frameAsked = 0;
      this.#turn();
      const { controls } = this.#panes.get('3d') ?? {};
      if (controls instanceof FreeControls && controls.view.step(performance.now())) this.requestFrame();
      this.#draw();
    });
  }

  dispose(): void {
    this.#closed = true;
    this.#keys.abort();
    cancelAnimationFrame(this.#frameAsked);
    clearTimeout(this.#preparing);
    for (const id of [...this.#panes.keys()]) this.detach(id);
    this.#resizes.disconnect();
    this.#clearShape();
    this.setOutlines(null);
    for (const mesh of [this.#sheet, this.#outlines, this.#frame]) {
      mesh.geometry.dispose();
    }
    for (const { material } of [this.#sheet, this.#outlines]) material.dispose();
    (this.#frame.material as LineBasicMaterial).dispose();
    this.#ring.flat.dispose();
    this.#glass.dispose();
    this.#metal.dispose();
    this.#sun.dispose();
    this.#lamp.dispose();
    this.#renderer.dispose();
    /* Browsers allow few of these at a time, and are slow to let go of them. */
    setTimeout(() => this.#renderer.forceContextLoss(), GONE);
  }

  #prepareSoon(): void {
    clearTimeout(this.#preparing);
    this.#preparing = window.setTimeout(() => this.#shape && preparePicks(this.#shape), UNHURRIED);
  }

  /** The sheet on screen, as a skin that can be picked. */
  #flat(): Mesh | null {
    const skin = this.#shape?.paint[this.#shown];
    if (!skin) return null;
    let flat = this.#flats.get(this.#shown);
    if (!flat) {
      flat = flatten(skin, this.#ring.flat);
      flat.position.z = 0.15;
      flat.updateMatrixWorld();
      this.#flats.set(this.#shown, flat);
      this.#sheetScene.add(flat);
    }
    return flat;
  }

  #hover(pick: Pick | null): void {
    this.#hovered = pick;
    const at = this.#brush && this.#ringRadius && !this.#space ? pick : null;
    if (!at && !this.#ring.shown) return;
    this.#ring.set(at, this.#ringRadius);
    this.requestFrame();
  }

  /** With `busy`, a finger is moving something of the skin. */
  #setButtons({ controls }: Pane, busy = false): void {
    const painting = !!this.#brush;
    const finger = !busy && (!painting || this.#pen);
    if (controls instanceof FreeControls) {
      controls.left = this.#space ? 'move' : painting ? null : 'turn';
      controls.right = painting ? 'turn' : 'move';
      controls.one = finger ? 'turn' : null;
    } else {
      controls.mouseButtons = { LEFT: painting && !this.#space ? null : MOUSE.PAN, MIDDLE: MOUSE.PAN, RIGHT: MOUSE.PAN };
      controls.touches = { ONE: finger ? TOUCH.PAN : null, TWO: TOUCH.DOLLY_PAN };
    }
  }

  #freeControls(camera: PerspectiveCamera, element: HTMLElement): FreeControls {
    return new FreeControls(new FreeCamera(camera), element, {
      under: (x, y) => {
        const hit = this.pick('3d', x, y);
        return hit && new Vector3(...hit.point);
      },
      middle: () => this.#box.getBoundingSphere(new Sphere()),
      inSight: () => this.#inSight(camera),
      taken: () => {
        const pane = this.#panes.get('3d');
        if (pane) pane.moved = true;
      },
      changed: () => this.requestFrame(),
    });
  }

  /** Whether some of the aircraft shows, not too close to the edge. */
  #inSight(camera: PerspectiveCamera): boolean {
    if (!this.#shape || !this.#points.length) return true;
    const seen = new Vector3();
    for (let i = 0; i < this.#points.length; i += Math.ceil(this.#points.length / WATCHED)) {
      seen.copy(this.#points[i]).project(camera);
      if (Math.abs(seen.x) < 0.8 && Math.abs(seen.y) < 0.8 && Math.abs(seen.z) < 1) return true;
    }
    /* From very close, none of those may be on the screen, and still it is full of aircraft. */
    const ray = new Raycaster();
    for (const x of [0, -0.4, 0.4, -0.8, 0.8])
      for (const y of [0, -0.4, 0.4, -0.8, 0.8]) {
        ray.setFromCamera(new Vector2(x, y), camera);
        if (pickSkin(this.#shape, ray)) return true;
      }
    return false;
  }

  #glide(pane: Pane, view: FreeCamera, to: Stand, around: Vector3): void {
    pane.moved = true;
    view.settle();
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) view.stand = to;
    else view.glide(to, around, performance.now());
    this.requestFrame();
  }

  /** While the space bar is down over a view, dragging moves it. With the keyboard, it still presses buttons. */
  #listenSpace(signal: AbortSignal): void {
    const page = this.canvas.ownerDocument;
    const hold = (space: boolean) => {
      if (space === this.#space) return;
      this.#space = space;
      for (const pane of this.#panes.values()) {
        this.#setButtons(pane);
        pane.element.classList.toggle('held', space);
      }
      this.#hover(space ? null : this.#hovered);
    };
    page.addEventListener(
      'keydown',
      (e) => {
        if (e.key === 'Tab' || e.key.startsWith('Arrow')) this.#over = false;
        if (e.key !== ' ' || e.ctrlKey || e.metaKey) return;
        if (!this.#space && (!this.#over || (e.target instanceof Element && e.target.matches(WRITING)))) return;
        e.preventDefault();
        hold(true);
      },
      { signal, capture: true },
    );
    page.addEventListener(
      'keyup',
      (e) => {
        if (e.key !== ' ' || !this.#space) return;
        /* A button with the focus would take it as a click. */
        e.preventDefault();
        hold(false);
      },
      { signal, capture: true },
    );
    page.defaultView?.addEventListener('blur', () => hold(false), { signal });
  }

  #clearShape(): void {
    for (const flat of this.#flats.values()) {
      this.#sheetScene.remove(flat);
      flat.geometry.boundsTree = undefined!;
      flat.geometry.dispose();
    }
    this.#flats.clear();
    if (this.#shape) for (const mesh of meshesOf(this.#shape)) {
      this.#scene.remove(mesh);
      mesh.geometry.boundsTree = undefined!;
      mesh.geometry.dispose();
    }
    for (const mesh of this.#shape?.paint ?? []) {
      const material = mesh.material as MeshLambertMaterial;
      material.map?.dispose();
      material.dispose();
    }
    for (const texture of this.#textures) texture?.dispose();
    this.#textures = [];
    this.#shape = null;
    this.showSheet(0);
  }

  #placeSun(): void {
    const { center, radius } = this.#box.getBoundingSphere(new Sphere());
    this.#sun.target.position.copy(center);
    this.#sun.position.set(...(this.#lighting ?? DAY).from).normalize().multiplyScalar(radius * 2).add(center);
    this.#sun.target.updateMatrixWorld();
    const { camera } = this.#sun.shadow;
    camera.left = camera.bottom = -radius;
    camera.right = camera.top = radius;
    camera.near = radius * 0.5;
    camera.far = radius * 3.5;
    camera.updateProjectionMatrix();
    this.#renderer.shadowMap.needsUpdate = true;
  }

  #onPane(pane: Pane, clientX: number, clientY: number): Vector2 {
    const { left, top, width, height } = pane.element.getBoundingClientRect();
    return new Vector2(((clientX - left) / width) * 2 - 1, 1 - ((clientY - top) / height) * 2);
  }

  /**
   * Decides who hears each pointer. While a pen or a mouse is down, fingers are not there: they are the palm of the hand
   * that draws. The view would mix them up with it.
   */
  #sortPointers({ element }: Pane, signal: AbortSignal): void {
    const held = new Set<number>();
    const fingers = new Set<number>();
    const ignored = new Set<number>();
    const listen = (type: 'pointerdown' | 'pointermove' | 'pointerup' | 'pointercancel', hear: (e: PointerEvent) => void) => element.addEventListener(type, hear, { signal, capture: true });
    listen('pointerdown', (e) => {
      if (e.pointerType === 'pen' && !this.#pen) {
        this.#pen = true;
        for (const pane of this.#panes.values()) this.#setButtons(pane);
      }
      if (e.pointerType === 'touch') {
        if (held.size) {
          ignored.add(e.pointerId);
          return e.stopImmediatePropagation();
        }
        fingers.add(e.pointerId);
      } else {
        held.add(e.pointerId);
        /* The palm was there first. The view listens for the end of its gestures on the whole page. */
        for (const finger of fingers) {
          ignored.add(finger);
          element.ownerDocument.dispatchEvent(new PointerEvent('pointerup', { pointerId: finger, pointerType: 'touch' }));
        }
        fingers.clear();
      }
    });
    listen('pointermove', (e) => void (ignored.has(e.pointerId) && e.stopImmediatePropagation()));
    for (const end of ['pointerup', 'pointercancel'] as const)
      listen(end, (e) => {
        held.delete(e.pointerId);
        fingers.delete(e.pointerId);
        if (ignored.delete(e.pointerId)) e.stopImmediatePropagation();
      });
  }

  #listen(pane: Pane, signal: AbortSignal): void {
    const { element, id } = pane;
    let down: { x: number; y: number } | null = null;
    /** The pointer that the tool has. */
    let working: number | null = null;
    const palm = (e: PointerEvent) => this.#pen && e.pointerType === 'touch';
    const drawing = this.#listenBrush(pane, signal);
    for (const over of ['pointerenter', 'pointermove'] as const) element.addEventListener(over, (e) => void (this.#over = e.pointerType !== 'touch'), { signal });
    element.addEventListener('pointerleave', () => (this.#over = false), { signal });
    /* The middle button would scroll the page. */
    element.addEventListener('mousedown', (e) => void (e.button === 1 && e.preventDefault()), { signal });
    /* The tool goes first: these run before those that move the view. */
    element.addEventListener(
      'pointerdown',
      (e) => {
        if (working !== null) {
          /* A second finger, or a pen after the palm: the mark goes back to its place. */
          working = null;
          this.tool?.cancel();
          this.#setButtons(pane);
          if (e.pointerType === 'touch') return;
        }
        if (this.#space && e.pointerType !== 'touch') return;
        if (this.#brush) return drawing.press(e);
        const hit = id !== 'texture' && this.tool && e.isPrimary && e.button === 0 && !palm(e) && this.pick(id, e.clientX, e.clientY);
        if (!hit || !this.tool?.press(hit)) return;
        working = e.pointerId;
        element.setPointerCapture(e.pointerId);
        /* The view must know of the first finger to understand the second one. */
        if (e.pointerType === 'touch') this.#setButtons(pane, true);
        else e.stopImmediatePropagation();
      },
      { signal, capture: true },
    );
    element.addEventListener(
      'pointermove',
      (e) => {
        const hit = working === e.pointerId && this.pick(id, e.clientX, e.clientY);
        if (hit) this.tool?.move(hit);
      },
      { signal },
    );
    for (const end of ['pointerup', 'pointercancel'] as const)
      element.addEventListener(
        end,
        (e) => {
          if (working !== e.pointerId) return;
          working = null;
          this.#setButtons(pane);
          this.tool?.release();
        },
        { signal },
      );
    element.addEventListener('pointerdown', (e) => (down = e.isPrimary && e.button === 0 && !palm(e) && !this.#space ? { x: e.clientX, y: e.clientY } : null), { signal });
    element.addEventListener(
      'pointerup',
      (e) => {
        if (down && e.isPrimary && id !== 'texture' && Math.hypot(e.clientX - down.x, e.clientY - down.y) < CLICK) this.onPick(this.pick(id, e.clientX, e.clientY));
        down = null;
      },
      { signal },
    );
    element.addEventListener(
      'dblclick',
      (e) => {
        const hit = !this.#brush && !this.#space && this.pick(id, e.clientX, e.clientY);
        if (!hit || !(pane.controls instanceof FreeControls)) return;
        const { view } = pane.controls;
        const point = new Vector3(...hit.point);
        const { turn, pole } = view.stand;
        this.#glide(pane, view, { position: point.clone().addScaledVector(view.back, view.depthOf(point)), turn, pole }, point);
      },
      { signal },
    );
    element.addEventListener(
      'keydown',
      (e) => {
        if (this.tool?.key(e) || this.#brush?.key(e)) return e.preventDefault();
        if (e.ctrlKey || e.metaKey || e.altKey || !this.#byKey(pane, e.key, e.shiftKey)) return;
        e.preventDefault();
        pane.moved = true;
        this.requestFrame();
      },
      { signal },
    );
  }

  /** The view hears the same events: with a brush, its left button and its first finger do nothing. */
  #listenBrush({ element, id }: Pane, signal: AbortSignal): { press(e: PointerEvent): void } {
    /** The one that is drawing, and with which pointer. */
    let at: { readonly brush: SkinBrush; readonly pointer: number; readonly point: (e: PointerEvent) => PenPoint } | null = null;
    const look: Look = (x, y) => this.pick(id, x, y);
    const finish = (how: 'end' | 'cancel') => {
      const { brush } = at!;
      at = null;
      brush[how]();
    };
    element.addEventListener(
      'pointermove',
      (e) => {
        if (at?.pointer === e.pointerId) {
          const all = e.getCoalescedEvents();
          at.brush.move((all.length ? all : [e]).map(at.point), { shift: e.shiftKey, alt: e.altKey });
        }
        if (this.#brush) this.#hover(at?.pointer === e.pointerId || (!e.buttons && e.pointerType !== 'touch') ? look(e.clientX, e.clientY) : null);
      },
      { signal },
    );
    element.addEventListener('pointerup', (e) => void (at?.pointer === e.pointerId && finish('end')), { signal });
    element.addEventListener('pointercancel', (e) => void (at?.pointer === e.pointerId && finish('cancel')), { signal });
    element.addEventListener('pointerleave', () => void (at || this.#hover(null)), { signal });
    signal.addEventListener('abort', () => void (at && finish('cancel')));
    return {
      press: (e) => {
        const touch = e.pointerType === 'touch';
        if (at) {
          finish('cancel');
          /* A second finger: they wanted to move the view. A pen after a finger does draw. */
          if (touch) return;
        }
        if (!this.#brush || !e.isPrimary || e.button !== 0 || (touch && this.#pen)) return;
        const point = ({ clientX, clientY, pressure }: PointerEvent): PenPoint => [clientX, clientY, e.pointerType === 'pen' ? this.#pressed(pressure) : 1];
        /* The view has to know of the first finger to understand the second one, but not of a pen or a mouse. */
        if (!touch) e.stopImmediatePropagation();
        if (!this.#brush.start(look, point(e))) return;
        at = { brush: this.#brush, pointer: e.pointerId, point };
        element.setPointerCapture(e.pointerId);
      },
    };
  }

  /** A light hand already paints well: half the pressure is three quarters of the strength. */
  #pressed(pressure: number): number {
    if (pressure > 0 && pressure !== 0.5) this.#feels = true;
    return this.#feels ? 1 - (1 - pressure) ** 2 : 1;
  }

  /** Arrows turn the aircraft, or move a flat view; plus and minus zoom. */
  #byKey({ camera, controls, height }: Pane, key: string, shift: boolean): boolean {
    if (controls instanceof FreeControls) return controls.key(key, shift);
    if (!(camera instanceof OrthographicCamera)) return false;
    const turn = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] }[key];
    const zoom = { '+': 1.2, '=': 1.2, '-': 1 / 1.2 }[key];
    if (zoom) {
      camera.zoom *= zoom;
      camera.updateProjectionMatrix();
      controls.update();
      return true;
    }
    if (!turn) return false;
    const step = (camera.top * 2 * 40) / height / camera.zoom;
    const move = new Vector3(turn[0] * step, turn[1] * step, 0).applyQuaternion(camera.quaternion);
    camera.position.add(move);
    controls.target.add(move);
    controls.update();
    return true;
  }

  /** Puts the camera where the whole aircraft, or the whole sheet, just fits. */
  #fit(pane: Pane): void {
    const { camera, controls, id, element } = pane;
    pane.moved = false;
    /* With its fractions, as when it is drawn: otherwise it would seem to change size every time. */
    const { width, height } = element.getBoundingClientRect();
    pane.width = width || 1;
    pane.height = height || 1;
    const aspect = pane.width / pane.height;
    const center = this.#box.getCenter(new Vector3());
    if (camera instanceof PerspectiveCamera && controls instanceof FreeControls) {
      camera.aspect = aspect;
      const target = center.clone();
      const distance = this.#frameSpace(target, aspect, START, UP);
      const { radius } = this.#box.getBoundingSphere(new Sphere());
      camera.near = radius / 100;
      camera.far = radius * 30;
      camera.updateProjectionMatrix();
      controls.view.settle();
      controls.view.stand = standAt(target, START, UP, distance);
    } else if (controls instanceof OrbitControls) {
      this.#frameFlat(pane);
      camera.zoom = 1;
      if (id === 'texture') {
        controls.target.set(0, 0, 0);
        camera.position.set(0, 0, 10);
      } else if (id !== '3d') {
        controls.target.copy(center);
        camera.position.copy(FLAT[id].from).multiplyScalar(100).add(center);
      }
      camera.updateProjectionMatrix();
      controls.update();
    }
  }

  /** How far to stand so that every point fits. Moves `target` until the room left is the same on opposite sides. */
  #frameSpace(target: Vector3, aspect: number, from: Vector3, above: Vector3): number {
    if (!this.#points.length) return 40;
    const right = above.clone().cross(from).normalize();
    const up = from.clone().cross(right);
    const offset = new Vector3();
    let distance = 0;
    for (let turn = 0; turn < 4; turn++) {
      distance = this.#reach(target, aspect, from, above);
      const low = new Vector2(Infinity, Infinity);
      const high = new Vector2(-Infinity, -Infinity);
      for (const point of this.#points) {
        offset.copy(point).sub(target);
        const depth = distance - offset.dot(from);
        const seen = new Vector2(offset.dot(right) / depth, offset.dot(up) / depth);
        low.min(seen);
        high.max(seen);
      }
      const middle = low.add(high).multiplyScalar(distance / 2);
      target.addScaledVector(right, middle.x).addScaledVector(up, middle.y);
    }
    return distance;
  }

  /** The camera of a picture, still without its place. */
  #aim({ width, height, from = START, up = UP, held, metresPerPixel, around }: Shot): { camera: PerspectiveCamera | OrthographicCamera; position: Vector3; turn: Quaternion } {
    const middle = this.#box.getCenter(new Vector3());
    if (metresPerPixel) {
      const [w, h] = [(width * metresPerPixel) / 2, (height * metresPerPixel) / 2];
      const { radius } = this.#box.getBoundingSphere(new Sphere());
      return { camera: new OrthographicCamera(-w, w, h, -h), ...standAt(middle, from, up, radius * 2) };
    }
    const camera = new PerspectiveCamera(FIELD_OF_VIEW, width / height);
    if (held) {
      /* A narrower picture sees more above and below, so that nothing of the sides is lost. */
      const tall = Math.tan((FIELD_OF_VIEW * Math.PI) / 360) * Math.max(1, held.aspect / camera.aspect);
      camera.fov = (Math.atan(tall) * 360) / Math.PI;
      return { camera, position: held.position, turn: held.turn };
    }
    if (around !== undefined) {
      if (this.#roundabout?.aspect !== camera.aspect) {
        const steps = Array.from({ length: 36 }, (_, i) => START.clone().applyAxisAngle(UP, (i * Math.PI) / 18));
        this.#roundabout = { aspect: camera.aspect, distance: Math.max(...steps.map((side) => this.#reach(middle, camera.aspect, side, UP))) };
      }
      return { camera, ...standAt(middle, START.clone().applyAxisAngle(UP, around * 2 * Math.PI), UP, this.#roundabout.distance) };
    }
    return { camera, ...standAt(middle, from, up, this.#frameSpace(middle, camera.aspect, from, up)) };
  }

  /** How the 3D view is held now. Null in the other modes. */
  get held(): Held3d | null {
    const pane = this.#panes.get('3d');
    if (!(pane?.controls instanceof FreeControls) || !pane.height) return null;
    const { position, turn, pole } = pane.controls.view.stand;
    return { position: position.clone(), turn: turn.clone(), pole: pole.clone(), aspect: pane.width / pane.height };
  }

  /** Length, height and span, in metres. */
  get size(): Vector3 {
    return this.#box.getSize(new Vector3());
  }

  /** From how far every point fits, without moving what is looked at. */
  #reach(target: Vector3, aspect: number, from: Vector3, above: Vector3): number {
    const right = above.clone().cross(from).normalize();
    const up = from.clone().cross(right);
    const tall = Math.tan((FIELD_OF_VIEW * Math.PI) / 360) / MARGIN;
    const offset = new Vector3();
    let distance = 0;
    for (const point of this.#points) {
      offset.copy(point).sub(target);
      distance = Math.max(distance, offset.dot(from) + Math.max(Math.abs(offset.dot(right)) / (tall * aspect), Math.abs(offset.dot(up)) / tall));
    }
    return distance;
  }

  /** The four views share one scale, set by the largest: length, and span or height. */
  #frameFlat({ id, camera, width, height }: Pane): void {
    if (!(camera instanceof OrthographicCamera)) return;
    const size = this.#box.getSize(new Vector3());
    const alone = this.#panes.size === 1;
    const content = id === 'texture' ? { w: 1, h: 1 } : { w: size.x, h: alone && (id === 'left' || id === 'right') ? size.y : size.z };
    const perPixel = Math.max(content.w / width, content.h / height) * (id === 'texture' ? 1.04 : 1.12);
    camera.right = (perPixel * width) / 2;
    camera.left = -camera.right;
    camera.top = (perPixel * height) / 2;
    camera.bottom = -camera.top;
  }

  #turn(): void {
    const pane = this.#panes.get('3d');
    if (!this.#turning || !this.#shape || !pane || pane.moved) return;
    const now = performance.now();
    /* After a pause, it goes on from where it was. */
    const seconds = Math.min(0.1, (now - this.#lastTurn) / 1000);
    this.#lastTurn = now;
    if (pane.controls instanceof FreeControls) pane.controls.view.turn(this.#box.getCenter(new Vector3()), (seconds * 2 * Math.PI) / TURN, 0);
    this.requestFrame();
  }

  #draw(): void {
    const { width, height, left, top } = this.canvas.getBoundingClientRect();
    if (!width || !height) return;
    const ratio = Math.min(devicePixelRatio, 2);
    const renderer = this.#renderer;
    const drawn = renderer.getSize(new Vector2());
    if (drawn.x !== width || drawn.y !== height || renderer.getPixelRatio() !== ratio) {
      renderer.setPixelRatio(ratio);
      renderer.setSize(width, height, false);
    }
    renderer.setScissorTest(false);
    renderer.clear();
    renderer.setScissorTest(true);
    for (const pane of this.#panes.values()) {
      const at = pane.element.getBoundingClientRect();
      if (!at.width || !at.height) continue;
      if (at.width !== pane.width || at.height !== pane.height) this.#resize(pane, at.width, at.height);
      const y = height - (at.top - top) - at.height;
      renderer.setViewport(at.left - left, y, at.width, at.height);
      renderer.setScissor(at.left - left, y, at.width, at.height);
      this.#light(pane.controls instanceof FreeControls ? pane.controls.view : null);
      if (pane.id === '3d') this.onView(pane.camera.quaternion);
      this.dressed.value = pane.id === '3d';
      renderer.render(pane.id === 'texture' ? this.#sheetScene : this.#scene, pane.camera);
      this.dressed.value = false;
    }
  }

  #resize(pane: Pane, width: number, height: number): void {
    if (!pane.moved) {
      this.#fit(pane);
      return;
    }
    pane.width = width;
    pane.height = height;
    if (pane.camera instanceof PerspectiveCamera) pane.camera.aspect = width / height;
    else this.#frameFlat(pane);
    pane.camera.updateProjectionMatrix();
  }

  /** Flat views are for reading colours: even light, no shadows. */
  #light(view: { readonly up: Vector3; readonly back: Vector3 } | null): void {
    const light = view && this.#lighting;
    this.#sky.intensity = Math.PI * (light ? light.sky : 1);
    this.#sky.color.set(light ? light.above : '#ffffff');
    this.#sky.groundColor.set(light ? light.below : '#ffffff');
    this.#sun.intensity = Math.PI * (light ? light.sun : 0);
    this.#sun.color.set(light ? light.sunColor : '#ffffff');
    this.#lamp.color.copy(this.#sun.color);
    this.#lamp.intensity = view ? this.#sun.intensity * Math.max(0, -view.up.y) : 0;
    if (!view || !this.#lamp.intensity) return;
    /* A light from far away: only where it comes from counts. */
    this.#box.getCenter(this.#lamp.target.position);
    this.#lamp.position.copy(view.up).addScaledVector(view.back, 0.35).add(this.#lamp.target.position);
    this.#lamp.updateMatrixWorld();
    this.#lamp.target.updateMatrixWorld();
  }
}
