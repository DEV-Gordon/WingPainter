import type { EdgeName, PatternName, SchemeColours, Side, Underside } from '@wingpainter/engine';
import file from '../../../../../data/schemes.json';

/** Pattern, colours, size and underside that go together. */
export interface Scheme extends SchemeColours {
  readonly side: Side;
  readonly name: string;
  readonly underside: Omit<Underside, 'seed'>;
}

interface Entry {
  readonly side: string;
  readonly name: string;
  readonly pattern: string;
  readonly colors: readonly string[];
  readonly under: string;
  readonly size: number;
  readonly belly: { readonly shape?: string; readonly height?: number; readonly depth?: number; readonly length?: number; readonly soft?: number; readonly cover?: boolean };
}

/** `data/schemes.json`, with what it leaves out filled in. */
export const SCHEMES: readonly Scheme[] = (file as readonly Entry[]).map(({ side, name, pattern, colors, size, under, belly }) => ({
  side: side as Side,
  name,
  pattern: pattern as PatternName,
  colors,
  size,
  coversUnderside: belly.cover ?? false,
  underside: {
    on: true,
    color: under,
    edge: (belly.shape ?? 'Straight') as EdgeName,
    height: belly.height ?? 32,
    depth: belly.depth ?? 40,
    length: belly.length ?? 100,
    softness: belly.soft ?? 0,
  },
}));
