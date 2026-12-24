import type { Place, Platform, Project } from '@wingpainter/engine';
import { SCHEMES } from './schemes';

const SEED = 1482;

/** The number on the nose, where the platform says. */
const nose = (platform: Platform): Place => {
  const [axis, x, y, z, size] = platform.zones['Nose'];
  return { id: 'Nose', name: 'Nose', axis, x, y, z, size, rotation: 0, bothSides: true, mirrored: false };
};

/** The skin every aircraft opens with. */
export const newProject = (platform: Platform): Project => {
  const { start, side } = platform;
  const scheme = SCHEMES.find((s) => s.name === start.scheme && s.side === side);
  if (!scheme) throw new Error(`${platform.name} starts with ${start.scheme}, which is not an ${side}ern scheme.`);
  const { pattern } = scheme;
  return {
    format: 'wingpainter',
    version: 2,
    id: crypto.randomUUID(),
    platform: platform.id,
    name: '',
    layers: [
      { kind: 'weathering', id: 'weathering', lines: 70, soot: 0, fading: 0, dirt: 0, seed: 310 },
      { kind: 'marks', id: 'marks', items: [] },
      { kind: 'numbers', id: 'numbers', text: start.text, font: start.face, ink: start.ink, edge: start.edge, outline: start.outline, places: [nose(platform)] },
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
