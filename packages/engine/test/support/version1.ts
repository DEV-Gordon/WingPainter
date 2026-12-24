import type { AreaName, EdgeName, Layer, PatternName, Project, Stroke, TipName } from '../../src';

/** What the golden projects use of the prototype's format. Reading any old project is the work of spec 006. */
interface Stroke1 {
  t: 'brush' | 'air' | 'erase' | 'fill' | 'group';
  c?: string;
  r?: number;
  s?: number;
  a: number;
  m?: boolean;
  b?: TipName;
  k?: number;
  p?: number[];
  area?: AreaName;
  strokes?: Stroke1[];
}

export interface Project1 {
  aircraft: string;
  doc: {
    name: string;
    belly: { on: boolean; shape: EdgeName; height: number; depth: number; length: number; soft: number; seed: number; cover: boolean };
    paints: { id: string; name: string; strokes: Stroke1[] }[];
    weather: { lines: number; soot: number; fading: number; dirt: number; seed: number };
    pattern: PatternName;
    seeds: Partial<Record<PatternName, number>>;
    colors: Partial<Record<PatternName, string[]>>;
    under: string;
    size: number;
    area: AreaName;
    paint: string;
    order: string[];
    hidden: Record<string, boolean>;
    opacity: Record<string, number>;
  };
}

const strokeOf = (q: Stroke1): Stroke => {
  if (q.t === 'group') return { tool: 'group', strength: q.a, strokes: q.strokes!.map(strokeOf) };
  if (q.t === 'fill') return { tool: 'fill', color: q.c!, area: q.area!, strength: q.a };
  return {
    tool: q.t === 'air' ? 'airbrush' : q.t === 'erase' ? 'eraser' : 'brush',
    ...(q.c && { color: q.c }),
    ...(q.b && { tip: q.b, tipSeed: q.k ?? 0 }),
    radius: q.r!,
    softness: q.s!,
    strength: q.a,
    bothSides: !!q.m,
    path: q.p!,
  };
};

export const upgrade = ({ aircraft, doc: d }: Project1): Project => {
  const common = (name: string) => ({ hidden: !!d.hidden[name], opacity: d.opacity[name] ?? 100 });
  const layers = d.order.flatMap((name): Layer[] => {
    if (name === 'Weathering') return [{ kind: 'weathering', id: 'w', ...d.weather, hidden: !!d.hidden[name] }];
    if (name === 'Camouflage')
      return [{ kind: 'camouflage', id: 'c', ...common(name), pattern: d.pattern, seeds: d.seeds, colors: d.colors, size: d.size, area: d.area, coversUnderside: d.belly.cover }];
    const paint = d.paints.find((p) => p.id === name);
    return paint ? [{ kind: 'paint', id: paint.id, name: paint.name, ...common(name), strokes: paint.strokes.map(strokeOf) }] : [];
  });
  const { on, shape, height, depth, length, soft, seed } = d.belly;
  layers.push({ kind: 'base', id: 'b', color: d.paint, underside: { on, color: d.under, edge: shape, height, depth, length, softness: soft, seed } });
  return { format: 'wingpainter', version: 2, id: '00000000-0000-4000-8000-000000000000', platform: aircraft, name: d.name, layers };
};
