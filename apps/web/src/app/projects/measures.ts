/** What people write after a number, in metres. */
const UNITS: Readonly<Record<string, number>> = { mm: 0.001, cm: 0.01, m: 1, in: 0.0254, '"': 0.0254, ft: 0.3048, "'": 0.3048 };

const partsOf = (text: string): { readonly value: number; readonly unit: string } | null => {
  const [, value, unit] = /^\s*([+-]?(?:\d+(?:[.,]\d*)?|[.,]\d+))\s*(\D*?)\s*$/.exec(text.replace(/[\u2212\u2013]/g, '-')) ?? [];
  return value === undefined ? null : { value: Number(value.replace(',', '.')), unit: unit.toLowerCase() };
};

/** A number, maybe with its % or °. Null if it is anything else. */
export const readNumber = (text: string): number | null => {
  const parts = partsOf(text);
  return parts && ['', '%', '°'].includes(parts.unit) ? parts.value : null;
};

/** A length in metres. Without a unit, it has the one that was `shown`. */
export const readMetres = (text: string, shown: string): number | null => {
  const parts = partsOf(text);
  const unit = parts && UNITS[parts.unit || (partsOf(shown)?.unit ?? '')];
  return parts && unit ? parts.value * unit : null;
};
