import { signal, type Signal } from '@angular/core';

const query = matchMedia('(pointer: coarse)');
const now = signal(query.matches);
query.addEventListener('change', () => now.set(query.matches));

/** Whether this screen is used with the fingers, as the styles see it. */
export const fingers: Signal<boolean> = now.asReadonly();
