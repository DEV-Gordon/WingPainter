import type { Platform, Project } from '@wingpainter/engine';
import { firstZone, placeIn } from './places';
import { SCHEMES } from './schemes';

const SEED = 1482;

/** The skin every aircraft opens with. With a `variant`, the download offers that one first. */
export const newProject = (platform: Platform, variant?: string): Project => {
  const { start, side } = platform;
  const scheme = SCHEMES.find((s) => s.name === start.scheme && s.side === side);
  if (!scheme) throw new Error(`${platform.name} starts with ${start.scheme}, which is not an ${side}ern scheme.`);
  const { pattern } = scheme;
  return {
    format: 'wingpainter',
    version: 3,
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
