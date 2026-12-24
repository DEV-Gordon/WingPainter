import { camouflageSamples, NOTHING, same, UNDERSIDE, undersideSamples, type Samples } from './colours';
import { markSampler } from './marks';
import type { PositionMap } from './map';
import { linesFor } from './panel-lines';
import type { Platform } from './platform';
import type { Stroke } from './project';
import { planOf, type CamouflageStep, type MarksStep, type PaintStep, type Recipe, type WeatherStep } from './recipe';
import { emptyStrokes, LEVEL, planStrokes, rasterStrokes, type StrokeBuffer } from './strokes';
import { weatherLayer, type WeatherLayer, type WeatherPlan } from './weather';

/** What was worked out for a map, so that the next repaint only redoes what changed. Goes away with the map. */
interface Kept {
  readonly platform: Platform;
  underside?: { readonly key: string; readonly samples: Samples };
  camouflage?: { readonly key: string; readonly samples: Samples };
  weather?: { readonly plan: WeatherPlan; readonly layer: WeatherLayer };
  paint: Map<string, { readonly strokes: readonly Stroke[]; readonly buffer: StrokeBuffer }>;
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

/** New strokes are added on top of what is already there. Anything else starts over. */
const strokesOf = (map: PositionMap, step: PaintStep, kept: Kept): StrokeBuffer => {
  const was = kept.paint.get(step.id);
  if (was?.strokes === step.strokes) return was.buffer;
  const grows = was && was.strokes.length <= step.strokes.length && was.strokes.every((stroke, i) => stroke === step.strokes[i]);
  const buffer = grows
    ? rasterStrokes(map, planStrokes(step.strokes.slice(was.strokes.length)), was.buffer)
    : rasterStrokes(map, planOf(step.strokes), emptyStrokes(map));
  kept.paint.set(step.id, { strokes: step.strokes, buffer });
  return buffer;
};

/** The colour of the point being painted. One object for the whole picture, to leave no garbage behind. */
interface Ink {
  r: number;
  g: number;
  b: number;
}

/** Lays one layer on the colour of point `k`. */
type Coat = (ink: Ink, k: number, x: number, y: number, z: number) => void;

const camouflageCoat = (samples: Samples, step: CamouflageStep, recipe: Recipe): Coat => {
  const { colors, opacity } = step;
  const under = recipe.undersideColor;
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

const paintCoat = (buffer: StrokeBuffer, opacity: number): Coat => {
  const scale = opacity / LEVEL;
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
 * texels that show nothing are left alone. With `only`, a list of points, it repaints just those.
 */
export const paint = (map: PositionMap, recipe: Recipe, out: Uint8ClampedArray, only?: Int32Array): void => {
  if (out.length !== map.width * map.height * 4) throw new RangeError('The picture to paint does not match the map.');
  const kept = keptOf(map, recipe.platform);
  const underside = undersideOf(map, recipe, kept);
  const coats = recipe.steps.map((step): Coat => {
    switch (step.kind) {
      case 'camouflage':
        return camouflageCoat(camouflageOf(map, recipe, step, kept), step, recipe);
      case 'paint':
        return paintCoat(strokesOf(map, step, kept), step.opacity);
      case 'marks':
        return marksCoat(map, step);
      case 'weathering':
        return weatherCoat(map, weatherOf(map, step, kept), step, recipe);
    }
  });
  const used = new Set(recipe.steps.map((step) => (step.kind === 'paint' ? step.id : '')));
  for (const id of kept.paint.keys()) if (!used.has(id)) kept.paint.delete(id);

  const { base, undersideColor: under } = recipe;
  const bare = same(NOTHING);
  const ink: Ink = { r: 0, g: 0, b: 0 };
  for (let e = 0, end = only ? only.length : map.count; e < end; e++) {
    const k = only ? only[e] : e;
    const i = map.texel[k] * 4;
    const shade = map.shade[k];
    out[i + 3] = map.coverage[k];
    if (map.fixed[k]) {
      const v = shade * 255;
      out[i] = v * 0.94;
      out[i + 1] = v * 0.98;
      out[i + 2] = v;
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
    const x = map.position[k * 3];
    const y = map.position[k * 3 + 1];
    const z = map.position[k * 3 + 2];
    for (const coat of coats) coat(ink, k, x, y, z);
    out[i] = ink.r * shade;
    out[i + 1] = ink.g * shade;
    out[i + 2] = ink.b * shade;
  }
};
