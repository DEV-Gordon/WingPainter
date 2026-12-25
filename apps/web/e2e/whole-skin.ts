import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { EdgeName, PatternName, Platform, Project } from '@wingpainter/engine';

interface Scheme {
  readonly side: string;
  readonly name: string;
  readonly pattern: PatternName;
  readonly colors: readonly string[];
  readonly under: string;
  readonly size: number;
  readonly belly: { readonly shape?: EdgeName; readonly height?: number; readonly depth?: number; readonly length?: number; readonly soft?: number; readonly cover?: boolean };
}
const schemes = JSON.parse(readFileSync(join(import.meta.dirname, '../../../data/schemes.json'), 'utf8')) as readonly Scheme[];

/** A skin as the ones of before began: with one of each layer. Written by hand, so that it stays as they were. */
export const wholeSkin = ({ id, name, side, start, zones }: Platform): Project => {
  const { pattern, colors, size, under, belly } = schemes.find((scheme) => scheme.name === start.scheme && scheme.side === side)!;
  const [axis, x, y, z, number] = zones['Nose'];
  return {
    format: 'wingpainter',
    version: 4,
    id: randomUUID(),
    platform: id,
    name: `${name} ${start.scheme}`,
    layers: [
      { kind: 'weathering', id: 'weathering', lines: 70, soot: 0, fading: 0, dirt: 0, seed: 310 },
      { kind: 'marks', id: 'marks', items: [] },
      { kind: 'numbers', id: 'numbers', text: start.text, font: start.face, ink: start.ink, edge: start.edge, outline: start.outline, places: [{ id: 'Nose', name: 'Nose', axis, x, y, z, size: number, rotation: 0, bothSides: true, mirrored: false }] },
      { kind: 'camouflage', id: 'camouflage', scheme: start.scheme, pattern, seeds: { [pattern]: 1482 }, colors: { [pattern]: start.colors ?? colors }, size, area: 'Whole aircraft', coversUnderside: belly.cover ?? false },
      {
        kind: 'base',
        id: 'base',
        color: side === 'East' ? '#b09e78' : '#8b9294',
        underside: { on: true, color: start.under ?? under, edge: belly.shape ?? 'Straight', height: belly.height ?? 32, depth: belly.depth ?? 40, length: belly.length ?? 100, softness: belly.soft ?? 0, seed: 1482 },
      },
    ],
  };
};
