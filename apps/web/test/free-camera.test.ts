import { PerspectiveCamera, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { FreeCamera, standAt } from '../src/app/viewer/free-camera';
import { SIDES, type Side } from '../src/app/viewer/viewer';

const FROM = new Vector3(0.62, 0.5, 0.8).normalize();
const Y = new Vector3(0, 1, 0);
const start = () => {
  const view = new FreeCamera(new PerspectiveCamera(26, 1.5, 0.1, 500));
  view.camera.updateProjectionMatrix();
  view.stand = standAt(new Vector3(), FROM, Y, 40);
  return view;
};
/** Where a point shows, in pixels of a view of 1200 × 800. */
const onScreen = (view: FreeCamera, point: Vector3) => {
  const { x, y } = point.clone().project(view.camera);
  return [x * 600, y * 400];
};
const apart = (a: readonly number[], b: readonly number[]) => Math.hypot(a[0] - b[0], a[1] - b[1]);

describe('the free camera', () => {
  it('AC-018-1 goes over the top and all the way around, without a stop or a jump', () => {
    for (const [sideways, over] of [[0, 1], [0, -1], [1, 0], [0.7, 0.7]]) {
      const view = start();
      const first = view.stand;
      let upside = false;
      for (let i = 0; i < 360; i++) {
        const before = view.back;
        view.turn(new Vector3(), (sideways * Math.PI) / 180, (over * Math.PI) / 180);
        /* Each step is one degree, never less because of a limit. Near the pole, sideways moves it less. */
        if (!sideways) expect(view.back.angleTo(before)).toBeCloseTo(Math.PI / 180, 5);
        expect(view.back.angleTo(before)).toBeLessThan(0.03);
        expect(view.camera.position.length()).toBeCloseTo(40);
        /* The horizon does not lean by itself. */
        expect(view.right.y).toBeCloseTo(0);
        upside ||= view.upsideDown;
      }
      expect(upside).toBe(over !== 0);
      if (!sideways || !over) {
        expect(view.camera.position.distanceTo(first.position)).toBeLessThan(1e-6);
        expect(view.camera.quaternion.angleTo(first.turn)).toBeLessThan(1e-6);
      }
    }
  });
  it('AC-018-3 what the hand holds stays where it was on the screen', () => {
    const wing = new Vector3(-1, 0.2, 5.5);
    const view = start();
    view.zoom(wing, 5, 0.1);
    const before = onScreen(view, wing);
    for (let i = 0; i < 50; i++) {
      view.turn(wing, 0.03, -0.05);
      expect(apart(onScreen(view, wing), before)).toBeLessThan(0.01);
      view.roll(wing, 0.04);
      view.zoom(wing, i % 2 ? 1.1 : 1 / 1.1, 0.1);
      expect(apart(onScreen(view, wing), before)).toBeLessThan(0.01);
    }
  });
  it('does not go through what it gets closer to', () => {
    const view = start();
    view.zoom(new Vector3(), 1e9, 0.5);
    expect(view.camera.position.length()).toBeCloseTo(0.5);
  });
  it.each(Object.keys(SIDES) as Side[])('AC-018-4 looks from the side %s, level', (side) => {
    const { from, up } = SIDES[side];
    const view = start();
    view.roll(new Vector3(), 2);
    view.glide(standAt(new Vector3(), from, up, 30), new Vector3(), 1000);
    let last = view.back;
    for (let now = 1016; view.step(now); now += 16) {
      expect(now).toBeLessThan(1300);
      expect(view.back.angleTo(last)).toBeLessThan(0.6);
      last = view.back;
    }
    expect(view.back.distanceTo(from)).toBeLessThan(1e-6);
    expect(view.up.distanceTo(up)).toBeLessThan(1e-6);
    expect(view.camera.position.length()).toBeCloseTo(30);
    expect(view.right.y).toBeCloseTo(0);
  });
  it('puts the horizon straight and keeps looking at the same thing', () => {
    const view = start();
    view.turn(new Vector3(), 0.4, -2);
    view.roll(new Vector3(1, 0, 2), 1.3);
    const { position } = view.stand;
    const { back } = view;
    view.stand = view.level();
    expect(view.back.angleTo(back)).toBeLessThan(1e-6);
    expect(view.camera.position.distanceTo(position)).toBeLessThan(1e-9);
    expect(view.right.y).toBeCloseTo(0);
    expect(view.up.y).toBeGreaterThan(0);
    /* Straight down, any way is level. */
    view.stand = standAt(new Vector3(), Y, new Vector3(0, 0, -1), 30);
    view.stand = view.level();
    expect(view.back.distanceTo(Y)).toBeLessThan(1e-6);
  });
});
