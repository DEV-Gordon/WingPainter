import type { Platform } from '@wingpainter/engine';
import { describe, expect, it } from 'vitest';
import { toyPlatform } from '../../../packages/engine/test/support/toy';
import { nameProblem, reliefNamesOf } from '../src/app/editor/relief-names';

const [variant] = toyPlatform.variants;
const platform: Platform = { ...toyPlatform, name: 'Su-25', variants: [{ ...variant, file: 'su_25', normal: 'su_25_n' }, { ...variant, file: 'su_25k', normal: null }] };
const problem = (name: string) => nameProblem(platform, name, 'su_25_n.tga');

describe('AC-007-4 the name of the relief file', () => {
  it('each variant has its own', () => expect(reliefNamesOf(platform)).toEqual(['su_25_n', 'su_25k_n']));
  it.each(['su_25_n.tga', 'SU_25_N.TGA', 'su_25_n (1).tga', 'su_25_n - Copy.tga', 'su_25k_n.tga'])('%s is right', (name) => expect(problem(name)).toBe(''));
  it.each([
    ['su_25_c.tga', 'is the colour file'],
    ['f_35a_n.tga', 'is for another aircraft, not for the Su-25'],
    ['su_25_n.dds', 'is not the relief file'],
    ['photo.png', 'is not the relief file'],
  ])('%s %s, and which one to look for', (name, why) => {
    expect(problem(name)).toContain(why);
    expect(problem(name)).toContain('Look for su_25_n.tga.');
  });
});
