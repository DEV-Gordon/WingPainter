import { rgb, type Rgb } from './maths';
import { prepareArt, type Artwork, type PlacedMark } from './marks';
import type { PositionMap } from './map';
import { learnBrushes } from './own-brushes';
import type { PanelLines } from './panel-lines';
import { defaultSeed, patternFn, PATTERNS, type PatternFn } from './patterns';
import type { Platform } from './platform';
import type { BaseLayer, CamouflageLayer, Layer, NumbersLayer, MarksLayer, PaintLayer, Place, Project, SkinLayer, Stroke, Underside, WeatheringLayer } from './project';
import { planWeather, type WeatherPlan } from './weather';
import { adjustOf, type Adjust, type SheetPicture } from './worn';

/** What a project needs besides its own data. */
export interface Assets {
  /** Pictures already drawn. The key is the id of the mark, or of the numbers layer. A mark without its picture is left out. */
  readonly art?: ReadonlyMap<string, Artwork>;
  readonly panelLines?: PanelLines | null;
  /** From `findJoints`, on the preview map. Use the same for every map, so that streaks match. */
  readonly joints?: Float32Array | null;
  /** The skin of the project, by the map it goes on. A map without its picture shows the base. */
  readonly pictures?: ReadonlyMap<PositionMap, SheetPicture>;
}

export interface CamouflageStep {
  readonly kind: 'camouflage';
  readonly opacity: number;
  readonly layer: CamouflageLayer;
  readonly pattern: PatternFn;
  readonly colors: readonly Rgb[];
  /** Changes only when the shapes do, not with the colours. */
  readonly key: string;
}

export interface PaintStep {
  readonly kind: 'paint';
  readonly opacity: number;
  readonly id: string;
  readonly strokes: readonly Stroke[];
}

export interface MarksStep {
  readonly kind: 'marks';
  /** From bottom to top. */
  readonly marks: readonly PlacedMark[];
}

export interface WeatherStep {
  readonly kind: 'weathering';
  readonly opacity: number;
  readonly plan: WeatherPlan;
  /** From 0 to 1, and to 1.5 for the lines. */
  readonly lines: number;
  readonly soot: number;
  readonly fading: number;
  readonly dirt: number;
}

export type Step = CamouflageStep | PaintStep | MarksStep | WeatherStep;

/** The skin that everything else is painted on. */
export interface SkinStep {
  readonly opacity: number;
  readonly adjust: Adjust | null;
  readonly pictures: ReadonlyMap<PositionMap, SheetPicture>;
}

/** A project ready to paint on any map of its platform. */
export interface Recipe {
  readonly platform: Platform;
  readonly base: Rgb;
  readonly underside: Underside;
  readonly undersideColor: Rgb;
  readonly undersideKey: string;
  readonly skin: SkinStep | null;
  /** From bottom to top. */
  readonly steps: readonly Step[];
  readonly panelLines: PanelLines | null;
}

const preparedArt = new WeakMap<Artwork, ReturnType<typeof prepareArt>>();
const weatherPlans = new WeakMap<Platform, WeatherPlan>();

const remember = <K extends object, V>(kept: WeakMap<K, V>, key: K, make: () => V): V => {
  let value = kept.get(key);
  if (value === undefined) kept.set(key, (value = make()));
  return value;
};

const weatherPlan = (platform: Platform, seed: number, joints: Float32Array | null): WeatherPlan => {
  const kept = weatherPlans.get(platform);
  if (kept && kept.seed === seed && kept.joints === joints) return kept;
  const plan = planWeather(platform, seed, joints);
  weatherPlans.set(platform, plan);
  return plan;
};

const opacityOf = (o: { readonly opacity?: number }) => (o.opacity ?? 100) / 100;

const camouflageStep = (layer: CamouflageLayer, undersideKey: string): CamouflageStep => {
  const { pattern } = layer;
  const seed = layer.seeds[pattern] ?? defaultSeed(pattern);
  const colors = PATTERNS[pattern].colors.map((color, i) => rgb(layer.colors[pattern]?.[i] ?? color));
  const key = [pattern, seed, layer.size, layer.area, layer.coversUnderside, undersideKey].join('|');
  return { kind: 'camouflage', opacity: opacityOf(layer), layer, pattern: patternFn(pattern, seed), colors, key };
};

const marksStep = (layer: NumbersLayer | MarksLayer, art: ReadonlyMap<string, Artwork>): MarksStep => {
  const place = (id: string, places: readonly Place[], opacity: number): PlacedMark[] => {
    const picture = art.get(id);
    if (!picture) return [];
    const prepared = remember(preparedArt, picture, () => prepareArt(picture));
    return places.map((p) => ({ place: p, art: prepared, opacity }));
  };
  if (layer.kind === 'numbers') return { kind: 'marks', marks: place(layer.id, layer.places, opacityOf(layer)) };
  const visible = [...layer.items].reverse().filter((item) => !item.hidden);
  return { kind: 'marks', marks: visible.flatMap((item) => place(item.id, item.places, opacityOf(item) * opacityOf(layer))) };
};

const weatherStep = (layer: WeatheringLayer, platform: Platform, assets: Assets): WeatherStep | null => {
  const panel = assets.panelLines ?? null;
  if (!layer.soot && !layer.fading && !layer.dirt && !(panel && layer.lines)) return null;
  return {
    kind: 'weathering',
    opacity: opacityOf(layer),
    plan: weatherPlan(platform, layer.seed, assets.joints ?? null),
    lines: layer.lines / 100,
    soot: layer.soot / 100,
    fading: layer.fading / 100,
    dirt: layer.dirt / 100,
  };
};

/** Does once the work that does not depend on the map: patterns, noise, stroke index, smaller copies of the images. */
export const prepare = (project: Project, platform: Platform, assets: Assets = {}): Recipe => {
  if (project.platform !== platform.id) throw new Error(`The project is for ${project.platform}, not for ${platform.id}.`);
  const base = project.layers.find((layer): layer is BaseLayer => layer.kind === 'base');
  if (!base) throw new Error('The project has no base layer.');
  learnBrushes(project.brushes);
  const { underside } = base;
  const undersideKey = [underside.on, underside.edge, underside.height, underside.depth, underside.length, underside.softness, underside.seed].join('|');

  const stepOf = (layer: Layer): Step | null => {
    switch (layer.kind) {
      case 'base':
      case 'skin':
        return null;
      case 'camouflage':
        return camouflageStep(layer, undersideKey);
      case 'numbers':
      case 'marks':
        return marksStep(layer, assets.art ?? new Map());
      case 'paint':
        return paintStep(layer);
      case 'weathering':
        return weatherStep(layer, platform, assets);
    }
  };
  const steps = [...project.layers]
    .reverse()
    .filter((layer) => !layer.hidden)
    .map(stepOf)
    .filter((step) => step !== null);
  const worn = project.layers.find((layer): layer is SkinLayer => layer.kind === 'skin' && !layer.hidden);
  const skin = worn && assets.pictures?.size ? { opacity: opacityOf(worn), adjust: adjustOf(worn), pictures: assets.pictures } : null;
  return { platform, skin, base: rgb(base.color), underside, undersideColor: rgb(underside.color), undersideKey, steps, panelLines: assets.panelLines ?? null };
};

const paintStep = (layer: PaintLayer): PaintStep => ({ kind: 'paint', opacity: opacityOf(layer), id: layer.id, strokes: layer.strokes });
