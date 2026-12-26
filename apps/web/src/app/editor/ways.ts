import { computed, effect, Injectable, signal } from '@angular/core';
import { recall, remember } from '../look/remember';
import type { Show } from '../viewer/over-skin';
import { DAY, type Lighting } from '../viewer/viewer';

export const LIGHTS = ['Day', 'Flat', 'Sunset', 'Overcast', 'Night'] as const;
export type Light = (typeof LIGHTS)[number];
export const SHOWS: readonly { readonly show: Show; readonly name: string }[] = [
  { show: 'Paint', name: 'Paint' },
  { show: 'Shape', name: 'Shape' },
  { show: 'Shared', name: 'Same paint on both sides' },
];
/** What is behind the aircraft, and the text over that. The first one is that of the interface. */
export const BACKDROPS: Readonly<Record<string, { readonly color: string; readonly ink: string } | null>> = {
  'Hangar grey': null,
  Dark: { color: '#17191a', ink: '#ffffff' },
  Light: { color: '#dcdedd', ink: '#1f2121' },
  'Sky blue': { color: '#8fb3d1', ink: '#16191b' },
};

/** Degrees: around the aircraft from its nose, and over the horizon. */
export interface Sun {
  readonly around: number;
  readonly height: number;
}
const PRESETS: Readonly<Record<Exclude<Light, 'Flat'>, Lighting>> = {
  Day: DAY,
  Sunset: { sky: 0.42, above: '#aebbd8', below: '#6d5b52', sun: 0.95, sunColor: '#ffab63', from: [0.7, 0.27, 0.6] },
  Overcast: { sky: 0.94, above: '#f6f8f9', below: '#8f9496', sun: 0, sunColor: '#ffffff', from: DAY.from },
  Night: { sky: 0.14, above: '#8fa6d6', below: '#1d212b', sun: 0.13, sunColor: '#b4c6ea', from: [-0.4, 1, 0.5] },
};
const sunOf = ([x, y, z]: Lighting['from']): Sun => ({ around: Math.round((Math.atan2(z, x) * 180) / Math.PI), height: Math.round((Math.atan2(y, Math.hypot(x, z)) * 180) / Math.PI) });
const towards = ({ around, height }: Sun): Lighting['from'] => {
  const [a, h] = [(around * Math.PI) / 180, (height * Math.PI) / 180];
  return [Math.cos(h) * Math.cos(a), Math.sin(h), Math.cos(h) * Math.sin(a)];
};

export const LOWEST_SUN = 5;
const KEY = 'wingpainter-ways';
interface Ways {
  readonly light: Light;
  readonly sun: Sun | null;
  readonly edges: boolean;
  readonly backdrop: string;
}
const kept = (): Ways => {
  const found = (recall(KEY) ?? {}) as Partial<Record<keyof Ways, unknown>>;
  const sun = found.sun as Partial<Sun> | null | undefined;
  const within = (value: unknown, low: number, high: number) => typeof value === 'number' && value >= low && value <= high;
  return {
    light: LIGHTS.find((light) => light === found.light) ?? 'Day',
    sun: sun && within(sun.around, -180, 180) && within(sun.height, LOWEST_SUN, 90) ? { around: sun.around!, height: sun.height! } : null,
    edges: found.edges === true,
    backdrop: typeof found.backdrop === 'string' && Object.hasOwn(BACKDROPS, found.backdrop) ? found.backdrop : 'Hangar grey',
  };
};

/** How the 3D view shows the aircraft. Nothing of it is in the skin. This browser remembers it, except what it shows. */
@Injectable()
export class WaysToLook {
  readonly #ways = signal(kept());
  readonly light = computed(() => this.#ways().light);
  readonly edges = computed(() => this.#ways().edges);
  readonly backdropName = computed(() => this.#ways().backdrop);
  readonly backdrop = computed(() => BACKDROPS[this.backdropName()]);
  readonly show = signal<Show>('Paint');

  readonly hasSun = computed(() => this.light() === 'Day' || this.light() === 'Sunset');
  readonly movedSun = computed(() => !!this.#ways().sun);
  /** Where the sun is until somebody moves it. */
  readonly start = computed(() => {
    const light = this.light();
    return sunOf(PRESETS[light === 'Flat' ? 'Day' : light].from);
  });
  readonly sun = computed(() => this.#ways().sun ?? this.start());
  /** Null is flat. */
  readonly lighting = computed((): Lighting | null => {
    const light = this.light();
    if (light === 'Flat') return null;
    const { sun } = this.#ways();
    return sun && this.hasSun() ? { ...PRESETS[light], from: towards(sun) } : PRESETS[light];
  });

  constructor() {
    effect(() => remember(KEY, this.#ways()));
  }

  change(change: Partial<Ways>): void {
    this.#ways.update((ways) => ({ ...ways, ...change }));
  }

  /** The change that is used most. */
  flipLight(): void {
    this.change({ light: this.light() === 'Flat' ? 'Day' : 'Flat' });
  }
}
