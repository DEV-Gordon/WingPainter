/** Where a picture looks from. */
export const ANGLES = ['Three quarters', 'Three quarters from behind', 'Side', 'Top', 'Below', 'As I have it now', 'Four views'] as const;
export type Angle = (typeof ANGLES)[number];
export const SIDES_OF = ['Left', 'Right'] as const;
export type FromSide = (typeof SIDES_OF)[number];
export const BACKGROUNDS = ['Grey', 'Light', 'Color', 'None'] as const;
export type Background = (typeof BACKGROUNDS)[number];
export const SIZES = ['1920 × 1080', '1080 × 1080', '3840 × 2160'] as const;
export type Size = (typeof SIZES)[number];

export interface Choices {
  readonly angle: Angle;
  readonly side: FromSide;
  readonly background: Background;
  readonly color: string;
  readonly size: Size;
  readonly label: boolean;
}
export const FIRST: Choices = { angle: 'Three quarters', side: 'Right', background: 'Grey', color: '#2f4f6f', size: '1920 × 1080', label: true };

/** The angles that can be seen from the left or from the right. */
export const hasSides = (angle: Angle): boolean => angle === 'Side' || angle.startsWith('Three quarters');

export const pixelsOf = (size: Size): { width: number; height: number } => {
  const [width, height] = size.split(' × ').map(Number);
  return { width, height };
};

/** Null for none. */
export const colorOf = ({ background, color }: Choices): string | null => ({ Grey: '#5c5e5d', Light: '#e6e7e5', Color: color, None: null })[background];

/** Whatever was kept, with the usual one in place of what is missing or strange. */
export const readChoices = (kept: unknown): Choices => {
  const found = (typeof kept === 'object' && kept ? kept : {}) as Partial<Record<keyof Choices, unknown>>;
  const oneOf = <T extends string>(all: readonly T[], value: unknown, usual: T): T => all.find((one) => one === value) ?? usual;
  return {
    angle: oneOf(ANGLES, found.angle, FIRST.angle),
    side: oneOf(SIDES_OF, found.side, FIRST.side),
    background: oneOf(BACKGROUNDS, found.background, FIRST.background),
    color: typeof found.color === 'string' && /^#[0-9a-f]{6}$/i.test(found.color) ? found.color : FIRST.color,
    size: oneOf(SIZES, found.size, FIRST.size),
    label: typeof found.label === 'boolean' ? found.label : FIRST.label,
  };
};

/** What the name of the file says of the angle. */
export const slugOf = ({ angle, side }: Pick<Choices, 'angle' | 'side'>): string => {
  if (angle === 'Side') return `${side.toLowerCase()}_side`;
  if (angle === 'As I have it now') return 'view';
  const name = angle.toLowerCase().replaceAll(' ', '_');
  return hasSides(angle) && side === 'Left' ? `${name}_left` : name;
};

type Way = readonly [x: number, y: number, z: number];
/** The nose is at +x, the right wing at +z. */
const QUARTER: Way = [0.62, 0.5, 0.8];
export const WAYS: Readonly<Record<'Left' | 'Right' | 'Top' | 'Below', { from: Way; up: Way }>> = {
  Left: { from: [0, 0, -1], up: [0, 1, 0] },
  Right: { from: [0, 0, 1], up: [0, 1, 0] },
  Top: { from: [0, 1, 0], up: [0, 0, -1] },
  Below: { from: [0, -1, 0], up: [0, 0, 1] },
};

/** From where an angle looks, and what is up. */
export const wayOf = ({ angle, side }: Pick<Choices, 'angle' | 'side'>): { from: Way; up: Way } => {
  if (angle === 'Top' || angle === 'Below') return WAYS[angle];
  if (angle === 'Side') return WAYS[side];
  const [x, y, z] = QUARTER;
  return { from: [angle === 'Three quarters from behind' ? -x : x, y, side === 'Left' ? -z : z], up: [0, 1, 0] };
};

export interface Cell {
  readonly view: 'Left' | 'Right' | 'Top' | 'Below';
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

/** The sheet of four views: the sides above, and below them top and belly, all with the same scale. */
export const fourViews = (width: number, height: number, aircraft: { readonly length: number; readonly height: number; readonly span: number }): { metresPerPixel: number; cells: readonly Cell[] } => {
  const room = Math.round(Math.min(width, height) * 0.04);
  const half = Math.floor(width / 2);
  const metresPerPixel = Math.max(aircraft.length / (half - 2 * room), (aircraft.height + aircraft.span) / (height - 4 * room));
  const [side, top] = [aircraft.height / metresPerPixel, aircraft.span / metresPerPixel];
  const spare = (height - side - top) / 2;
  const first = Math.round(side + spare);
  const cell = (view: Cell['view'], column: number, row: number): Cell => ({ view, x: column * half, y: row * first, width: half, height: row ? height - first : first });
  return { metresPerPixel, cells: [cell('Left', 0, 0), cell('Right', 1, 0), cell('Top', 0, 1), cell('Below', 1, 1)] };
};

/** Heights and room of the label, for the size of the picture. */
export const labelOf = (width: number, height: number) => {
  const unit = Math.min(width, height) / 1080;
  return { room: 36 * unit, name: 36 * unit, aircraft: 22 * unit, made: 16 * unit, view: 18 * unit, band: Math.round(124 * unit) };
};

/** The largest letters, up to `most`, with which a text fits. `widthAt` measures it with letters of one size. */
export const fitting = (most: number, room: number, widthAt: (pixels: number) => number): number => Math.min(most, (most * room) / Math.max(1, widthAt(most)));
