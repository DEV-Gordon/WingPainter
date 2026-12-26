import { expect, it } from 'vitest';
import { heightAt } from '../src/app/projects/underside';

it('AC-023-17 the height of the edge for a point of the aircraft, and never out of its slider', () => {
  const edge = { low: -0.7, span: 0.012, half: 1.2, curve: [0, 1.5, 1.3, 7] } as const;
  expect(heightAt(edge, -0.7 + 0.012 * 34)).toBe(34);
  expect([heightAt(edge, -5), heightAt(edge, 5)]).toEqual([0, 100]);
});
