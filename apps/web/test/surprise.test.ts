import { PATTERNS, type CamouflageLayer, type Project } from '@wingpainter/engine';
import { expect, it } from 'vitest';
import { toyPlatform } from '../../../packages/engine/test/support/toy';
import { colorsOf, editCamouflage, editUnderside, findLayer } from '../src/app/projects/edits';
import { fullProject } from '../src/app/projects/new-project';
import { PALETTES, surprise } from '../src/app/projects/surprise';

/** How far two colours look from each other (CIE 1976). One that can just be told is at 2. */
const lab = (hex: string): readonly number[] => {
  const [r, g, b] = [1, 3, 5].map((at) => parseInt(hex.slice(at, at + 2), 16) / 255).map((v) => (v > 0.04045 ? ((v + 0.055) / 1.055) ** 2.4 : v / 12.92));
  const [x, y, z] = [(0.4124 * r + 0.3576 * g + 0.1805 * b) / 0.9505, 0.2126 * r + 0.7152 * g + 0.0722 * b, (0.0193 * r + 0.1192 * g + 0.9505 * b) / 1.089].map((t) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116));
  return [116 * y - 16, 500 * (x - y), 200 * (y - z)];
};
const apart = (a: string, b: string) => {
  const other = lab(b);
  return Math.hypot(...lab(a).map((v, i) => v - other[i]));
};
const camouflageOf = (project: Project) => findLayer(project, 'camouflage')!;
const start = (): Project => editUnderside({ on: true })(editCamouflage({ area: 'Wings', opacity: 60, coversUnderside: true })(fullProject({ ...toyPlatform, zones: { Nose: ['side', 3, 0, 0.6, 0.4, 0.5] } })));

it('AC-031-2 two hundred in a row have colours that can be told apart, and none repeats the one before', () => {
  let project = start();
  const seen = new Set<string>();
  for (let n = 0; n < 200; n++) {
    const [before, next] = [camouflageOf(project), surprise()(project)];
    const after = camouflageOf(next);
    const colors = colorsOf(after, after.pattern);
    expect(after.pattern).not.toBe(before.pattern);
    expect(colors).not.toEqual(colorsOf(before, before.pattern).slice(0, colors.length));
    expect(colors).toHaveLength(PATTERNS[after.pattern].colors.length);
    colors.forEach((a, i) => colors.slice(i + 1).forEach((b) => expect(apart(a, b), `${a} and ${b}`).toBeGreaterThan(13)));
    expect(PALETTES.find(({ under }) => under === findLayer(next, 'base')!.underside.color)?.colors.slice(0, colors.length)).toEqual(colors);
    expect(after.size).toBeGreaterThanOrEqual(70);
    expect(after.size).toBeLessThanOrEqual(160);
    seen.add(`${after.pattern} ${colors.join()}`);
    project = next;
  }
  expect(seen.size).toBeGreaterThan(80);
});

it('AC-031-3 the other layers and Where do not change', () => {
  const project = start();
  const next = surprise()(project);
  const place = ({ id, area, opacity, coversUnderside }: CamouflageLayer) => ({ id, area, opacity, coversUnderside });
  expect(place(camouflageOf(next))).toEqual(place(camouflageOf(project)));
  const base = findLayer(project, 'base')!;
  expect(findLayer(next, 'base')).toEqual({ ...base, underside: { ...base.underside, color: findLayer(next, 'base')!.underside.color } });
  const others = ({ layers }: Project) => layers.filter(({ kind }) => kind !== 'camouflage' && kind !== 'base');
  expect(others(next).length).toBeGreaterThan(1);
  others(next).forEach((layer, i) => expect(layer).toBe(others(project)[i]));
  expect(next.layers.map(({ id }) => id)).toEqual(project.layers.map(({ id }) => id));
  expect({ ...next, layers: [] }).toEqual({ ...project, layers: [] });
});
