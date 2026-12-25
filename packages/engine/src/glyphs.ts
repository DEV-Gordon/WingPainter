/* The lettering of the signs, drawn by us: straight strokes on a grid 4 wide and 6 high, as if cut in cardboard. Each
   line is a list of points, two digits each: across from the left, and up from the bottom. */

const LINES: Readonly<Record<string, string>> = {
  A: '00 04 16 36 44 40|03 43', B: '00 06 36 45 44 33 42 41 30 00|03 33', C: '45 36 16 05 01 10 30 41', D: '00 06 26 44 42 20 00',
  E: '46 06 00 40|03 33', F: '46 06 00|03 33', G: '45 36 16 05 01 10 30 41 43 23', H: '00 06|40 46|03 43', I: '20 26', J: '46 41 30 10 01',
  K: '00 06|46 03 40', L: '06 00 40', M: '00 06 23 46 40', N: '00 06 40 46', O: '10 01 05 16 36 45 41 30 10', P: '00 06 36 45 44 33 03',
  Q: '10 01 05 16 36 45 41 30 10|22 40', R: '00 06 36 45 44 33 03|23 40', S: '45 36 16 05 04 13 33 42 41 30 10 01', T: '06 46|26 20',
  U: '06 01 10 30 41 46', V: '06 20 46', W: '06 10 23 30 46', X: '00 46|06 40', Y: '06 23 46|23 20', Z: '06 46 00 40',
  '0': '10 01 05 16 36 45 41 30 10', '1': '15 26 20|10 30', '2': '05 16 36 45 44 00 40', '3': '05 16 36 45 44 33 42 41 30 10 01|13 33',
  '4': '30 36 02 42', '5': '46 06 03 33 42 41 30 10 01', '6': '45 36 16 05 01 10 30 41 42 33 03', '7': '06 46 10',
  '8': '10 01 02 13 33 44 45 36 16 05 04 13|33 42 41 30 10', '9': '01 10 30 41 45 36 16 05 04 13 43',
  '-': '13 33', '+': '13 33|22 24', '/': '00 46', '.': '20 20', ',': '21 10', '!': '26 22|20 20', '?': '05 16 36 45 44 23 22|20 20', "'": '26 25', ':': '21 21|24 24',
  '(': '36 25 21 30', ')': '16 25 21 10', '%': '00 46|16 16|30 30', '&': '40 05 16 25 01 10 20 42',
  Б: '46 06 00 30 41 42 33 03', Г: '00 06 46', Ґ: '00 05 45 46', Д: '0- 00 40 4-|10 26 30', Ж: '00 23 06|40 23 46|20 26', З: '05 16 36 45 44 33 42 41 30 10 01|13 33',
  И: '06 00 46 40', Й: '05 00 45 40|16 36', Л: '00 26 40', П: '00 06 46 40', У: '06 23|46 10', Ф: '20 26|15 04 03 12 32 43 44 35 15', Ц: '06 00 40 4-|30 36',
  Ч: '06 04 13 43|46 40', Ш: '06 00 40 46|20 26', Щ: '06 00 40 4-|36 30|16 10', Ъ: '06 16 10 30 41 42 33 13', Ы: '06 00 20 31 32 23 03|46 40', Ь: '06 00 30 41 42 33 03',
  Э: '05 16 36 45 41 30 10 01|23 43', Ю: '00 06|03 13|20 11 15 26 36 45 41 30 20', Я: '40 46 16 05 04 13 43|23 00', Є: '45 36 16 05 01 10 30 41|03 23', І: '20 26',
};
/** Cyrillic capitals that look like Latin ones. */
const SAME: Readonly<Record<string, string>> = { А: 'A', В: 'B', Е: 'E', Ё: 'E', К: 'K', М: 'M', Н: 'H', О: 'O', Р: 'P', С: 'C', Т: 'T', Х: 'X', Ї: 'I' };
/** What would fall out of the cardboard: a bridge holds the middle. */
const BRIDGED = new Set('ABDOPQR04689ДФЮЯ');

const HALF = 0.42;
const BRIDGE = 0.17;
/** From one letter to the next, and the grid with its strokes. */
const PITCH = 5.6;
export const TALL = 6 + 2 * HALF;

interface Glyph {
  /** Four numbers per stroke: from and to. */
  readonly strokes: readonly number[];
  readonly bridged: boolean;
}

const glyphs = new Map<string, Glyph>();
const glyphOf = (letter: string): Glyph => {
  let glyph = glyphs.get(letter);
  if (glyph) return glyph;
  const strokes: number[] = [];
  const digit = (c: string) => (c === '-' ? -0.8 : Number(c));
  for (const line of (LINES[SAME[letter] ?? letter] ?? '').split('|')) {
    const points = line.split(' ').filter(Boolean).map((p) => [digit(p[0]), digit(p[1])]);
    for (let i = 1; i < points.length; i++) strokes.push(...points[i - 1], ...points[i]);
  }
  glyphs.set(letter, (glyph = { strokes, bridged: BRIDGED.has(SAME[letter] ?? letter) }));
  return glyph;
};

/** Whether we know how to draw a letter. */
export const hasLetter = (letter: string): boolean => letter === ' ' || letter in LINES || letter in SAME;

/** How wide a text is for its height. */
export const textShape = (text: string): number => (Math.max(1, text.length) * PITCH - (PITCH - 4) + 2 * HALF) / TALL;

/** How far inside the letters a point is, in metres; negative outside. The text is centred, `tall` metres high. */
export const insideText = (text: string, tall: number, u: number, v: number): number => {
  const unit = tall / TALL;
  const x = u / unit + (text.length * PITCH - (PITCH - 4)) / 2;
  const y = v / unit + 3;
  const at = Math.floor((x + (PITCH - 4) / 2) / PITCH);
  if (at < 0 || at >= text.length || y < -2 || y > 7.5) return -unit;
  const { strokes, bridged } = glyphOf(text[at]);
  const a = x - at * PITCH;
  let least = 2;
  for (let i = 0; i < strokes.length; i += 4) {
    const [bx, by] = [strokes[i + 2] - strokes[i], strokes[i + 3] - strokes[i + 1]];
    const l = bx * bx + by * by;
    const t = l ? Math.max(0, Math.min(1, ((a - strokes[i]) * bx + (y - strokes[i + 1]) * by) / l)) : 0;
    least = Math.min(least, Math.hypot(a - strokes[i] - t * bx, y - strokes[i + 1] - t * by));
  }
  return (bridged ? Math.min(HALF - least, Math.abs(a - 2) - BRIDGE) : HALF - least) * unit;
};
