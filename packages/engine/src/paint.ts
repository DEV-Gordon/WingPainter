import { camouflageSamples, NOTHING, same, UNDERSIDE, undersideSamples, type Samples } from './colours';
import { markSampler } from './marks';
import type { PositionMap } from './map';
import { linesFor } from './panel-lines';
import type { Platform } from './platform';
import type { CamouflageStep, MarksStep, PaintStep, Recipe, WeatherStep } from './recipe';
import { LEVEL, PaintedStrokes, type LiveStroke, type StrokeBuffer } from './strokes';
import { pictureReader } from './worn';
import { weatherLayer, type WeatherLayer, type WeatherPlan } from './weather';

/** What was worked out for a map, so that the next repaint only redoes what changed. Goes away with the map. */
interface Kept {
  readonly platform: Platform;
  underside?: { readonly key: string; readonly samples: Samples };
  camouflage?: { readonly key: string; readonly samples: Samples };
  weather?: { readonly plan: WeatherPlan; readonly layer: WeatherLayer };
  /** By the id of their layer. */
  readonly paint: Map<string, PaintedStrokes>;
}
const keptFor = new WeakMap<PositionMap, Kept>();

const keptOf = (map: PositionMap, platform: Platform): Kept => {
  let kept = keptFor.get(map);
  if (!kept || kept.platform !== platform) keptFor.set(map, (kept = { platform, paint: new Map() }));
  return kept;
};

const undersideOf = (map: PositionMap, recipe: Recipe, kept: Kept): Samples => {
  if (kept.underside?.key !== recipe.undersideKey)
    kept.underside = { key: recipe.undersideKey, samples: undersideSamples(map, recipe.platform.edge, recipe.underside) };
  return kept.underside.samples;
};

const camouflageOf = (map: PositionMap, recipe: Recipe, step: CamouflageStep, kept: Kept): Samples => {
  if (kept.camouflage?.key !== step.key)
    kept.camouflage = { key: step.key, samples: camouflageSamples(map, recipe.platform.edge, recipe.underside, step.layer, step.pattern) };
  return kept.camouflage.samples;
};

const weatherOf = (map: PositionMap, step: WeatherStep, kept: Kept): WeatherLayer => {
  if (kept.weather?.plan !== step.plan) kept.weather = { plan: step.plan, layer: weatherLayer(map, step.plan) };
  return kept.weather.layer;
};

const paintedOn = (map: PositionMap, step: PaintStep, platform: Platform): PaintedStrokes => {
  const { paint } = keptOf(map, platform);
  let painted = paint.get(step.id);
  if (!painted) paint.set(step.id, (painted = new PaintedStrokes(map)));
  return painted;
};

/** A band shows its part of what is painted on the whole map: a stroke is looked for once, not once per band. */
const strokesOf = (map: PositionMap, step: PaintStep, platform: Platform): StrokeBuffer => {
  const { map: whole, start } = map.within ?? { map, start: 0 };
  const painted = paintedOn(whole, step, platform);
  /* A preview may be off by a hair while a shape is dragged. What is painted by bands never is. */
  if (map.within) painted.follow(step.strokes);
  else painted.followShape(step.strokes);
  return map.within ? painted.buffer.subarray(start * 4, (start + map.count) * 4) : painted.buffer;
};

/** Strokes painted before letting others work. */
const AT_ONCE = 50;

/** Paints the strokes a map does not have yet, little by little: none of the picture is done yet. Then `paint` finds them done. */
export function* paintStrokes(map: PositionMap, recipe: Recipe): Generator<0, void, void> {
  for (const step of recipe.steps) {
    if (step.kind !== 'paint' || !step.strokes.length) continue;
    const painted = paintedOn(map, step, recipe.platform);
    for (let n = painted.sharedWith(step.strokes) + AT_ONCE; n < step.strokes.length; n += AT_ONCE) {
      painted.follow(step.strokes.slice(0, n));
      yield 0;
    }
    painted.follow(step.strokes);
  }
}

/** The colour of the point being painted. One object for the whole picture, to leave no garbage behind. */
interface Ink {
  r: number;
  g: number;
  b: number;
}

/** Lays one layer on the colour of point `k`. */
type Coat = (ink: Ink, k: number, x: number, y: number, z: number) => void;

const camouflageCoat = (samples: Samples, step: CamouflageStep, under: Recipe['undersideColor'] | null): Coat => {
  const { colors, opacity } = step;
  return (ink, k) => {
    const four = samples[k];
    const code = four & 255;
    if (four === same(code)) {
      /* Nothing to lay, or the underside, which the base already painted. */
      if (code === NOTHING || code === UNDERSIDE) return;
      const c = colors[code];
      ink.r += (c[0] - ink.r) * opacity;
      ink.g += (c[1] - ink.g) * opacity;
      ink.b += (c[2] - ink.b) * opacity;
      return;
    }
    let r = 0;
    let g = 0;
    let b = 0;
    for (let t = 0; t < 32; t += 8) {
      const q = (four >>> t) & 255;
      const c = q === NOTHING ? null : q === UNDERSIDE ? under : colors[q];
      r += c ? c[0] : ink.r;
      g += c ? c[1] : ink.g;
      b += c ? c[2] : ink.b;
    }
    ink.r += (r / 4 - ink.r) * opacity;
    ink.g += (g / 4 - ink.g) * opacity;
    ink.b += (b / 4 - ink.b) * opacity;
  };
};

const paintCoat = (buffer: StrokeBuffer, opacity: number, live?: LiveStroke): Coat => {
  const scale = opacity / LEVEL;
  if (live)
    return (ink, k) => {
      const [r, g, b, a] = live.over(buffer, k);
      if (!a) return;
      const f = 1 - (a / 255) * scale;
      ink.r = ink.r * f + r * scale;
      ink.g = ink.g * f + g * scale;
      ink.b = ink.b * f + b * scale;
    };
  return (ink, k) => {
    const e = k * 4;
    if (!buffer[e + 3]) return;
    const f = 1 - (buffer[e + 3] / 255) * scale;
    ink.r = ink.r * f + buffer[e] * scale;
    ink.g = ink.g * f + buffer[e + 1] * scale;
    ink.b = ink.b * f + buffer[e + 2] * scale;
  };
};

const marksCoat = (map: PositionMap, step: MarksStep): Coat => {
  const marks = step.marks.map((mark) => ({ sample: markSampler(map, mark), opacity: mark.opacity }));
  const px = new Float64Array(4);
  return (ink, k, x, y, z) => {
    for (const { sample, opacity } of marks) {
      if (!sample(k, x, y, z, px)) continue;
      const f = 1 - (px[3] / 255) * opacity;
      ink.r = ink.r * f + px[0] * opacity;
      ink.g = ink.g * f + px[1] * opacity;
      ink.b = ink.b * f + px[2] * opacity;
    }
  };
};

/** Bleaches, dirties, draws the panel lines and blackens, in that order. It never replaces the colour below. */
const weatherCoat = (map: PositionMap, layer: WeatherLayer, step: WeatherStep, recipe: Recipe): Coat => {
  const panel = linesFor(map, recipe.panelLines);
  const o = step.opacity;
  return (ink, k) => {
    let R = ink.r;
    let G = ink.g;
    let B = ink.b;
    const faded = (layer.fading[k] / 255) * step.fading * 0.5;
    const grey = 0.3 * R + 0.59 * G + 0.11 * B;
    R += (grey * 0.45 + R * 0.55 + (232 - grey) * 0.38 - R) * faded;
    G += (grey * 0.45 + G * 0.55 + (230 - grey) * 0.38 - G) * faded;
    B += (grey * 0.45 + B * 0.55 + (224 - grey) * 0.38 - B) * faded;
    const pixel = panel ? panel.pixel(map.texel[k]) : 0;
    const grime = panel ? panel.grime[pixel] / 255 : 0;
    const dirty = Math.min(0.85, ((layer.dirt[k] / 255) * 0.95 + grime * 0.4) * step.dirt);
    R += (50 - R) * dirty;
    G += (43 - G) * dirty;
    B += (34 - B) * dirty;
    if (panel) {
      const dark = 1 - 0.75 * Math.min(1, (panel.lines[pixel] / 255) * step.lines);
      R *= dark;
      G *= dark;
      B *= dark;
    }
    const sooty = (layer.soot[k] / 255) * step.soot * 0.88;
    R += (24 - R) * sooty;
    G += (23 - G) * sooty;
    B += (23 - B) * sooty;
    ink.r = o === 1 ? R : ink.r + (R - ink.r) * o;
    ink.g = o === 1 ? G : ink.g + (G - ink.g) * o;
    ink.b = o === 1 ? B : ink.b + (B - ink.b) * o;
  };
};

/**
 * Paints a map into `out`: RGBA, four bytes per texel, rows from top to bottom. Alpha is the coverage of the map, and
 * texels that show nothing are left alone. With `only`, a list of points, it repaints just those. `live` is a stroke
 * that is not in its layer yet.
 */
export const paint = (map: PositionMap, recipe: Recipe, out: Uint8ClampedArray, only?: Int32Array, live?: LiveStroke): void => {
  if (out.length !== map.width * map.height * 4) throw new RangeError('The picture to paint does not match the map.');
  const kept = keptOf(map, recipe.platform);
  const underside = undersideOf(map, recipe, kept);
  const picture = recipe.skin?.pictures.get(map.within?.map ?? map);
  /* A layer without strokes takes no memory. */
  const steps = recipe.steps.filter((step) => step.kind !== 'paint' || step.strokes.length || step.id === live?.layer);
  const coats = steps.map((step): Coat => {
    switch (step.kind) {
      case 'camouflage':
        /* Over a skin of the game, that skin goes on where the camouflage ends. */
        return camouflageCoat(camouflageOf(map, recipe, step, kept), step, picture ? null : recipe.undersideColor);
      case 'paint':
        return paintCoat(strokesOf(map, step, recipe.platform), step.opacity, live?.layer === step.id ? live : undefined);
      case 'marks':
        return marksCoat(map, step);
      case 'weathering':
        return weatherCoat(map, weatherOf(map, step, kept), step, recipe);
    }
  });
  const used = new Set(steps.map((step) => (step.kind === 'paint' ? step.id : '')));
  const { paint: painted } = keptOf(map.within?.map ?? map, recipe.platform);
  for (const id of painted.keys()) if (!used.has(id)) painted.delete(id);

  const { base, undersideColor: under, skin } = recipe;
  const worn = skin && picture ? pictureReader(map, picture, skin.adjust) : null;
  const solid = skin?.opacity ?? 0;
  const px = new Float64Array(3);
  if (worn && !only)
    /* Where no aircraft shows either: the sheet stays whole. */
    for (let texel = 0; texel < map.width * map.height; texel++) {
      if (map.pointAt[texel] >= 0 || !worn(texel, px)) continue;
      for (let c = 0; c < 3; c++) out[texel * 4 + c] = px[c] * solid;
      out[texel * 4 + 3] = 255;
    }
  const bare = same(NOTHING);
  const ink: Ink = { r: 0, g: 0, b: 0 };
  for (let e = 0, end = only ? only.length : map.count; e < end; e++) {
    const k = only ? only[e] : e;
    const i = map.texel[k] * 4;
    /* Not zero under a picture: what it brings is divided by it, and then multiplied. */
    const shade = worn ? Math.max(0.005, map.shade[k]) : map.shade[k];
    const covers = worn !== null && worn(map.texel[k], px);
    out[i + 3] = map.coverage[k];
    if (map.fixed[k]) {
      const v = shade * 255;
      out[i] = v * 0.94;
      out[i + 1] = v * 0.98;
      out[i + 2] = v;
      if (covers) {
        out[i] = v * 0.94 * (1 - solid) + px[0] * solid;
        out[i + 1] = v * 0.98 * (1 - solid) + px[1] * solid;
        out[i + 2] = v * (1 - solid) + px[2] * solid;
      }
      continue;
    }
    ink.r = base[0];
    ink.g = base[1];
    ink.b = base[2];
    const four = underside[k];
    if (four !== bare) {
      let below = 0;
      for (let t = 0; t < 32; t += 8) if (((four >>> t) & 255) === UNDERSIDE) below += 0.25;
      ink.r += (under[0] - ink.r) * below;
      ink.g += (under[1] - ink.g) * below;
      ink.b += (under[2] - ink.b) * below;
    }
    if (covers) {
      /* The picture has its shadows already. */
      ink.r += (px[0] / shade - ink.r) * solid;
      ink.g += (px[1] / shade - ink.g) * solid;
      ink.b += (px[2] / shade - ink.b) * solid;
    }
    const x = map.position[k * 3];
    const y = map.position[k * 3 + 1];
    const z = map.position[k * 3 + 2];
    for (const coat of coats) coat(ink, k, x, y, z);
    out[i] = ink.r * shade;
    out[i + 1] = ink.g * shade;
    out[i + 2] = ink.b * shade;
  }
};
