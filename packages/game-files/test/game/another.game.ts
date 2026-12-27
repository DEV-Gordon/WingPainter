import { describe, expect, test } from 'vitest';
import { floating, fullSkin, stopOf, travel, type Stop } from '../support/journey';
import { isInstalled, openGame } from './installed';

/* One of each category, one with a delta wing and one of rank V. */
const MODELS = ['fa_18a', 'su_25', 'b_52h', 'mirage_2000c_s5', 'mig_15bis_nr23'];

describe.skipIf(!isInstalled)('A skin on another aircraft of the installed game', () => {
  const stops = new Map<string, Stop>();
  const game = isInstalled ? openGame() : null;
  const stopAt = (model: string): Stop => {
    let stop = stops.get(model);
    if (!stop) stops.set(model, (stop = stopOf(model, game!(model))));
    return stop;
  };

  test.each(MODELS.flatMap((from) => MODELS.filter((to) => to !== from).map((to) => [from, to] as const)))('AC-014-4 AC-014-7 AC-033-5 from %s to %s every mark lies on the skin, and those in zones come back', (a, b) => {
    const [from, to] = [stopAt(a), stopAt(b)];
    const before = fullSkin(from);
    const { project, looks } = travel(before, from, to);
    console.log(`${a} to ${b}: ${looks.join(' ')}`);
    expect(floating(to, project)).toEqual([]);
    const back = travel(project, to, from).project;
    const zonesOf = ({ layers }: typeof before) => layers.flatMap((l) => (l.kind === 'numbers' ? l.places : [])).filter(({ id }) => id in from.platform.zones);
    const after = zonesOf(back);
    zonesOf(before).forEach((was, i) => expect(Math.hypot(after[i].x - was.x, after[i].y - was.y, after[i].z - was.z), was.name).toBeLessThan(0.01));
  });
});
