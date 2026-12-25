import { expect, test } from 'vitest';
import { decodeMap, landerOf } from '../src';
import { RANGE, SIDE, STEP, toyMap } from './support/toy';

const land = landerOf([decodeMap(toyMap(), SIDE, SIDE * 3, { metresPerTexel: STEP, range: RANGE })]);
const size = { width: 0.4, height: 0.4 };

test('what is over the skin is laid on it, on its own side', () => {
  const [x, y, z] = land({ axis: 'side', at: [1, 0, -0.9], ...size })!;
  expect([x, y]).toEqual([1, 0]);
  expect(z).toBeCloseTo(-0.6, 1);
  expect(land({ axis: 'top', at: [0, 2, 3], ...size })![1]).toBeCloseTo(0.15, 1);
  expect(land({ axis: 'bottom', at: [0, -2, 3], ...size })![1]).toBeCloseTo(0.05, 1);
});

test('its depth stays when the skin is within reach', () => {
  expect(land({ axis: 'side', at: [1, 0, 0.5], ...size, loose: true })).toEqual([1, 0, 0.5]);
  expect(land({ axis: 'side', at: [1, 0, 2], ...size, loose: true })![2]).toBeCloseTo(0.6, 1);
});

test('off the skin, it moves towards a place with room until it fits, or to the nearest skin', () => {
  const wing = land({ axis: 'top', at: [0, 0.15, 8], ...size, toward: [0, 0.15, 3] })!;
  /* The wing ends at 5.4. What is tried is 0.14 from the middle, and may be 0.08 from the skin. */
  expect(wing[2]).toBeLessThan(5.4 - 0.14 + 0.08);
  expect(wing[2]).toBeGreaterThan(4.8);
  expect(land({ axis: 'top', at: [0, 0.15, 8], ...size })![2]).toBeCloseTo(5.4, 0);
  expect(landerOf([])({ axis: 'top', at: [0, 0, 0], ...size })).toBeNull();
});
