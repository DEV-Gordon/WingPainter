import type { EdgeShape } from '@wingpainter/engine';

/** The height of the underside, as its slider has it, for an edge that goes through a point of the aircraft. The waves go above and below it. */
export const heightAt = ({ low, span }: EdgeShape, y: number): number => Math.min(100, Math.max(0, Math.round((y - low) / span)));
