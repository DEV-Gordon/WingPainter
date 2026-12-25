import { describe, expect, it } from 'vitest';
import { copyName, dateOf } from '../src/app/home/words';

describe('AC-019-4 a duplicate', () => {
  it('has a name of its own, and is never longer than a name can be', () => {
    expect(copyName('Shark', ['Shark'])).toBe('Shark copy');
    expect(copyName('Shark', ['Shark', 'Shark copy'])).toBe('Shark copy 2');
    expect(copyName('Shark copy', ['Shark', 'Shark copy', 'Shark copy 2'])).toBe('Shark copy 3');
    expect(copyName('', [])).toBe('');
    expect(copyName('x'.repeat(40), [])).toBe(`${'x'.repeat(35)} copy`);
  });
});

it('a skin says when it was painted', () => {
  const at = (day: number, hour: number) => new Date(2026, 11, day, hour, 5).getTime();
  expect(dateOf(at(25, 9), at(25, 18))).toBe('Today, 09:05');
  expect(dateOf(at(24, 23), at(25, 1))).toBe('Yesterday, 23:05');
  expect(dateOf(at(3, 12), at(25, 1))).toBe('Dec 3, 2026');
});
