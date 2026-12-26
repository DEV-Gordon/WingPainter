import type { Layer, Platform, Project, Underside } from '@wingpainter/engine';
import { findLayer, type Edit } from './edits';
import { firstZone, placeIn } from './places';
import { SCHEMES } from './schemes';

const SEED = 1482;

/** A skin with one of each layer, as they begin. */
export const fullProject = (platform: Platform, variant?: string): Project => {
  const { start, side } = platform;
  const scheme = SCHEMES.find((s) => s.name === start.scheme && s.side === side);
  if (!scheme) throw new Error(`${platform.name} starts with ${start.scheme}, which is not an ${side}ern scheme.`);
  const { pattern } = scheme;
  return {
    format: 'wingpainter',
    version: 4,
    id: crypto.randomUUID(),
    platform: platform.id,
    name: '',
    ...(platform.variants.length > 1 && platform.variants.some(({ id }) => id === variant) ? { variants: [variant!] } : {}),
    layers: [
      { kind: 'weathering', id: 'weathering', lines: 70, soot: 0, fading: 0, dirt: 0, seed: 310 },
      { kind: 'marks', id: 'marks', items: [] },
      { kind: 'numbers', id: 'numbers', text: start.text, font: start.face, ink: start.ink, edge: start.edge, outline: start.outline, places: [placeIn(platform, firstZone(platform), 'numbers')] },
      {
        kind: 'camouflage',
        id: 'camouflage',
        scheme: scheme.name,
        pattern,
        seeds: { [pattern]: SEED },
        colors: { [pattern]: start.colors ?? scheme.colors },
        size: scheme.size,
        area: 'Whole aircraft',
        coversUnderside: scheme.coversUnderside,
      },
      {
        kind: 'base',
        id: 'base',
        color: side === 'East' ? '#b09e78' : '#8b9294',
        underside: { ...scheme.underside, color: start.under ?? scheme.underside.color, seed: SEED },
      },
    ],
  };
};

/** The skin every aircraft opens with: only its base. With a `variant`, the download offers that one first. */
export const newProject = (platform: Platform, variant?: string): Project => {
  const full = fullProject(platform, variant);
  return { ...full, layers: full.layers.slice(-1) };
};

/** The underside that every aircraft opens with. */
export const firstUnderside = (platform: Platform): Underside => findLayer(newProject(platform), 'base')!.underside;

/** From top to bottom, where each one goes when it is added. */
const ORDER: readonly Layer['kind'][] = ['weathering', 'marks', 'numbers', 'paint', 'camouflage', 'skin', 'base'];
/** Those that a skin has once, or not at all. */
export type SingleKind = 'weathering' | 'marks' | 'numbers' | 'camouflage';
export const SINGLES: readonly SingleKind[] = ['weathering', 'marks', 'numbers', 'camouflage'];

/** A camouflage over a skin of the game lets it show. */
export const OVER_A_SKIN = 50;

/** Adds one of the layers that a skin has once, in its usual place. */
export const addLayer =
  (platform: Platform, kind: SingleKind): Edit =>
  (project) => {
    if (findLayer(project, kind)) return project;
    const fresh = findLayer(fullProject(platform), kind)!;
    const worn = findLayer(project, 'skin');
    const layer: Layer = kind === 'camouflage' && worn && !worn.hidden ? { ...fresh, opacity: OVER_A_SKIN } : fresh;
    const at = project.layers.findIndex((l) => ORDER.indexOf(l.kind) > ORDER.indexOf(kind));
    return { ...project, layers: project.layers.toSpliced(at, 0, layer) };
  };
