import { decodeMap, decodeStrip, releaseMap, type PositionMap } from '../map';
import type { Artwork } from '../marks';
import { landerOf } from '../land';
import { outlineOf } from '../outline';
import { paint } from '../paint';
import { findJoints, PanelLinesError, readPanelLines, type PanelLines } from '../panel-lines';
import type { Platform } from '../platform';
import type { Project } from '../project';
import { prepare, type Recipe } from '../recipe';
import { CancelledError, paintBands, sheetBands, stripBands } from '../sheet';
import { LiveStroke, shapeOver, type Brush } from '../strokes';
import type { Failure, Job, Patch, Port, Reply, Request, Result } from './protocol';
import type { SheetPicture } from '../worn';
import { strokeReceiver } from './strokes-by-id';

/** Maps up to this many rows are painted in one go. Larger ones stop between bands to read messages. */
const AT_ONCE = 1024;

/** The stroke that is being drawn. */
interface Drawing {
  readonly recipe: Recipe;
  readonly layer: string;
  readonly brush: Brush;
  readonly on: Map<PositionMap, LiveStroke>;
}

/** A point of the skin on a texel, or right next to it. */
const pointNear = (map: PositionMap, column: number, row: number): number => {
  for (const [x, y] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]]) {
    const [u, v] = [column + x, row + y];
    const k = u < 0 || v < 0 || u >= map.width || v >= map.height ? -1 : map.pointAt[v * map.width + u];
    if (k >= 0 && !map.fixed[k]) return k;
  }
  return -1;
};

const buffersOf = (result: Result): ArrayBuffer[] => {
  if (result === null || typeof result === 'string') return [];
  if ('body' in result || 'landed' in result) return [];
  return 'texels' in result ? [result.texels.buffer, result.rgba.buffer] : [result.buffer];
};

/**
 * Runs the engine at the far end of a port. `pause` must let waiting messages in before it resolves, for example with
 * `setTimeout`: it is how a cancellation gets through while a sheet is being painted.
 */
export const serveEngine = (port: Port, pause: () => Promise<void>): void => {
  let platform: Platform | null = null;
  let panelLines: PanelLines | null = null;
  let joints: Float32Array | null = null;
  const maps = new Map<string, PositionMap>();
  const art = new Map<string, Artwork>();
  const pictures = new Map<PositionMap, SheetPicture>();
  /** The last strip of a large map, for the memory of the next one. */
  let strip: PositionMap | undefined;
  const cancelled = new Set<number>();
  const running = new Set<number>();

  const received = strokeReceiver();
  let drawing: Drawing | null = null;
  /** Where the points that change are painted. As large as a picture, and kept with its map. */
  const scratches = new WeakMap<PositionMap, Uint8ClampedArray>();

  const send = (reply: Reply, transfer?: ArrayBuffer[]) => port.send(reply, transfer);
  const mapCalled = (name: string) => {
    const map = maps.get(name);
    if (!map) throw new Error(`The map ${name} is not open.`);
    return map;
  };
  const recipeFor = (project: Project, worn: ReadonlyMap<PositionMap, SheetPicture> = pictures) => {
    if (!platform) throw new Error('No platform is open.');
    return prepare(project, platform, { art, panelLines, joints, pictures: worn });
  };
  const paintSome = (map: PositionMap, recipe: Recipe, points: Int32Array, live?: LiveStroke): Patch => {
    let scratch = scratches.get(map);
    if (!scratch) scratches.set(map, (scratch = new Uint8ClampedArray(map.width * map.height * 4)));
    paint(map, recipe, scratch, points, live);
    const texels = new Int32Array(points.length);
    const rgba = new Uint8ClampedArray(points.length * 4);
    for (let i = 0; i < points.length; i++) {
      const texel = map.texel[points[i]];
      texels[i] = texel;
      for (let c = 0; c < 4; c++) rgba[i * 4 + c] = scratch[texel * 4 + c];
    }
    return { texels, rgba };
  };
  const breathe = async (id: number) => {
    await pause();
    if (cancelled.has(id)) throw new CancelledError();
  };

  const run = async (id: number, job: Job): Promise<Result> => {
    /* Before anything can fail: the strokes that come with it are not sent again. */
    const project = 'project' in job ? received.unpack(job.project) : null;
    switch (job.kind) {
      case 'open platform':
        platform = job.platform;
        maps.clear();
        art.clear();
        pictures.clear();
        panelLines = joints = drawing = null;
        received.forget();
        return null;
      case 'add map':
        maps.set(job.map, decodeMap(job.rgba, job.width, job.height, job.options));
        return null;
      case 'drop map': {
        const map = maps.get(job.map);
        if (map) {
          pictures.delete(map);
          releaseMap(map);
        }
        maps.delete(job.map);
        return null;
      }
      case 'set picture': {
        const map = mapCalled(job.map);
        if (!job.rgba) pictures.delete(map);
        else if (job.rgba.length !== map.width * map.height * 4) throw new RangeError('The picture of the skin does not match its map.');
        else pictures.set(map, { width: map.width, firstRow: 0, rgba: job.rgba });
        return null;
      }
      case 'set art':
        if (job.art) art.set(job.id, job.art);
        else art.delete(job.id);
        return null;
      case 'read panel lines': {
        const map = mapCalled(job.joints);
        const lines = readPanelLines(job.tga);
        panelLines = lines;
        joints = findJoints(map, lines);
        return null;
      }
      case 'drop panel lines':
        panelLines = joints = null;
        return null;
      case 'paint': {
        const map = mapCalled(job.map);
        const recipe = recipeFor(project!);
        /* A newer project may have cancelled this one while it waited. */
        await breathe(id);
        const picture = new Uint8ClampedArray(map.width * map.height * 4);
        if (map.height <= AT_ONCE) paint(map, recipe, picture);
        else for (const done of paintBands(map, recipe, picture)) if (done < 1) await breathe(id);
        return picture;
      }
      case 'start stroke':
        drawing = { recipe: recipeFor(project!), layer: job.layer, brush: job.brush, on: new Map() };
        return null;
      case 'draw stroke': {
        const map = mapCalled(job.map);
        if (!drawing) throw new Error('No stroke has begun.');
        const { recipe, layer, brush, on } = drawing;
        let live = on.get(map);
        if (!live) on.set(map, (live = new LiveStroke(map, layer, brush)));
        return paintSome(map, recipe, live.follow(job.path, job.pressure), live);
      }
      case 'outline':
        return outlineOf(job.maps.map(mapCalled));
      case 'land':
        return { landed: job.wishes.map(landerOf(job.maps.map(mapCalled))) };
      case 'shape at': {
        const map = mapCalled(job.map);
        const k = pointNear(map, job.column, job.row);
        const layer = project!.layers.find(({ id }) => id === job.layer);
        return k < 0 || layer?.kind !== 'paint' ? null : (shapeOver(map, layer.strokes, k)?.id ?? null);
      }
      case 'colour at': {
        const recipe = recipeFor(project!);
        const map = mapCalled(job.map);
        const k = pointNear(map, job.column, job.row);
        if (k < 0) return null;
        const { rgba } = paintSome(map, recipe, Int32Array.of(k));
        return `#${[...rgba.subarray(0, 3)].map((v) => Math.min(255, Math.round(v / (map.shade[k] || 1))).toString(16).padStart(2, '0')).join('')}`;
      }
      case 'export strip':
      case 'export': {
        /* One at a time: they share their memory. */
        let bands;
        if (job.kind === 'export') bands = sheetBands(mapCalled(job.map), recipeFor(project!));
        else {
          strip = decodeStrip(job.rgba, job.width, job.height, job.mapRow, job.options, strip);
          const worn = job.picture ? new Map([[strip, { width: job.width, firstRow: job.mapRow, rgba: job.picture }]]) : new Map();
          bands = stripBands(strip, recipeFor(project!, worn), job.firstRow, job.rows);
        }
        let goesOn = false;
        try {
          for (;;) {
            await breathe(id);
            const step = bands.next();
            if (step.done) {
              goesOn = job.kind === 'export strip' && job.firstRow + job.rows < job.width;
              return step.value;
            }
            send({ id, progress: step.value });
          }
        } finally {
          if (!goesOn) {
            if (strip) releaseMap(strip);
            strip = undefined;
          }
        }
      }
    }
  };

  const failureOf = (error: unknown): Failure => {
    if (error instanceof PanelLinesError) return { name: error.name, message: error.message, problem: error.problem };
    return error instanceof Error ? { name: error.name, message: error.message } : { name: 'Error', message: String(error) };
  };

  port.listen((message) => {
    const request = message as Request;
    if ('cancel' in request) {
      if (running.has(request.cancel)) cancelled.add(request.cancel);
      return;
    }
    const { id, job } = request;
    running.add(id);
    run(id, job)
      .then(
        (result) => send({ id, result }, buffersOf(result)),
        (error: unknown) => send({ id, failure: failureOf(error) }),
      )
      .finally(() => {
        running.delete(id);
        cancelled.delete(id);
      });
  });
};
