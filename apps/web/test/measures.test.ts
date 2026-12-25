import { describe, expect, it } from 'vitest';
import { readMetres, readNumber } from '../src/app/projects/measures';

describe('AC-023-8 a written value', () => {
  it('is a number, with or without what it is shown with', () => {
    expect(['80', ' 80 % ', '80%', '-12.5°', '−12,5 °', '+3', '.5'].map(readNumber)).toEqual([80, 80, 80, -12.5, -12.5, 3, 0.5]);
  });
  it('is a length in the unit that was shown, or in the one that was written', () => {
    expect(readMetres('30', '20 in')).toBeCloseTo(0.762);
    expect(readMetres('2.5', '1.0 ft')).toBeCloseTo(0.762);
    expect(readMetres('30 in', '1.0 ft')).toBeCloseTo(0.762);
    expect(readMetres('1,2 m', '45 cm')).toBeCloseTo(1.2);
    expect(readMetres('60', '45 cm')).toBeCloseTo(0.6);
    expect(readMetres('60 CM', '1,0 m')).toBeCloseTo(0.6);
  });
  it('is nothing if it makes no sense', () => {
    for (const text of ['', 'abc', '%', '1 2', '80 kg', '1.2.3', '--4', 'NaN', '1e3']) {
      expect(readNumber(text), text).toBeNull();
      expect(readMetres(text, '20 in'), text).toBeNull();
    }
    expect(readNumber('80 in')).toBeNull();
  });
});
