import { ChangeDetectionStrategy, Component, type ElementRef, inject, viewChild } from '@angular/core';
import { T } from '../language/t';
import { Slider } from './controls';
import { BACKDROPS, LIGHTS, LOWEST_SUN, SHOWS, WaysToLook } from './ways';

const GAP = 6;

/** The light, the background and what the skin shows in the 3D view. The browser closes it with Escape or a click outside. */
@Component({
  selector: 'wp-ways-panel',
  imports: [T, Slider],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<button #button type="button" class="open" popovertarget="ways" [title]="'Light, background and what the skin shows' | t">
      <svg aria-hidden="true" width="16" height="16" viewBox="0 0 20 20"><circle cx="10" cy="10" r="7" /><path class="half" d="M10 3a7 7 0 0 1 0 14z" /></svg><span>{{ 'Look|ways' | t }}</span><svg aria-hidden="true" width="8" height="8" viewBox="0 0 8 8"><path d="M1 2.5l3 3 3-3" /></svg>
    </button>
    <div #panel popover id="ways" role="group" [attr.aria-label]="'Look|ways' | t" (toggle)="place()">
      <h3>{{ 'Light|lamp' | t }}</h3>
      <div class="many" role="group" [attr.aria-label]="'Light|lamp' | t">
        @for (light of lights; track light) {
          <button type="button" class="button" [attr.aria-pressed]="ways.light() === light" (click)="ways.change({ light })">{{ light | t }}</button>
        }
      </div>
      @if (ways.hasSun()) {
        <div class="sun">
          <h3>{{ 'Sun' | t }}</h3>
          <button type="button" class="button" [disabled]="!ways.movedSun()" [attr.aria-label]="'Reset the sun' | t" (click)="ways.change({ sun: null })">{{ 'Reset' | t }}</button>
        </div>
        <wp-slider [label]="'Around|sun' | t" [min]="-180" [max]="180" [value]="ways.sun().around" [text]="ways.sun().around + '°'" [start]="ways.start().around" (changed)="ways.change({ sun: { around: $event, height: ways.sun().height } })" />
        <wp-slider [label]="'Height' | t" [min]="lowest" [max]="90" [value]="ways.sun().height" [text]="ways.sun().height + '°'" [start]="ways.start().height" (changed)="ways.change({ sun: { around: ways.sun().around, height: $event } })" />
      }
      <h3>{{ 'Show' | t }}</h3>
      <div class="ones" role="group" [attr.aria-label]="'Show' | t">
        @for (each of shows; track each.show) {
          <button type="button" class="button" [attr.aria-pressed]="ways.show() === each.show" (click)="ways.show.set(each.show)">{{ each.name | t }}</button>
        }
      </div>
      @if (ways.show() === 'Shared') {
        <p>{{ 'A text would read backwards on one side where there are stripes.' | t }}</p>
      }
      <label class="check"><input #edges type="checkbox" [checked]="ways.edges()" (change)="ways.change({ edges: edges.checked })" /> {{ 'Part outlines' | t }}</label>
      <h3>{{ 'Background' | t }}</h3>
      <div class="many" role="group" [attr.aria-label]="'Background' | t">
        @for (name of backdrops; track name) {
          <button type="button" class="button" [attr.aria-pressed]="ways.backdropName() === name" (click)="ways.change({ backdrop: name })">{{ name | t }}</button>
        }
      </div>
    </div>`,
  styles: `
    .open { display: flex; align-items: center; gap: 6px; height: 28px; padding: 0 8px; border: 0; border-radius: 2px; background: transparent; color: var(--ink); white-space: nowrap; }
    .open:hover, .open:has(+ :popover-open) { background: var(--rowsel); }
    .open svg { flex: none; fill: none; stroke: currentColor; stroke-width: 1.6; }
    .open .half { fill: currentColor; }
    @media (max-width: 1420px) { .open span { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); } }
    [popover] { position: fixed; inset: auto; width: 256px; margin: 0; padding: 12px; overflow-y: auto; border: 1px solid var(--line2); border-radius: 2px; background: var(--panel); color: var(--ink); }
    [popover]:popover-open { display: grid; gap: 8px; }
    h3 { font-size: 12px; }
    .many { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 6px; }
    .ones { display: grid; gap: 6px; }
    .button { height: 28px; padding: 0 4px; }
    .button[aria-pressed='true'] { background: var(--sel); color: var(--selink); }
    .sun { display: flex; align-items: center; justify-content: space-between; }
    .sun .button { height: 24px; padding: 0 8px; }
    .check { display: flex; align-items: center; gap: 8px; cursor: pointer; }
    .check input { width: 15px; height: 15px; margin: 0; accent-color: var(--ctl); }
    p { color: var(--muted); }
    @media (pointer: coarse) { .open, .check { min-height: 36px; } .open { justify-content: center; min-width: 36px; } .check input { width: 20px; height: 20px; } }
  `,
})
export class WaysPanel {
  protected readonly ways = inject(WaysToLook);
  protected readonly lights = LIGHTS;
  protected readonly shows = SHOWS;
  protected readonly backdrops = Object.keys(BACKDROPS);
  protected readonly lowest = LOWEST_SUN;
  protected readonly panel = viewChild.required<ElementRef<HTMLElement>>('panel');
  protected readonly button = viewChild.required<ElementRef<HTMLElement>>('button');

  /** Under its button, which is over the aircraft. */
  protected place(): void {
    const panel = this.panel().nativeElement;
    if (!panel.matches(':popover-open')) return;
    const { left, bottom } = this.button().nativeElement.getBoundingClientRect();
    panel.style.left = `${Math.max(GAP, Math.min(left, innerWidth - GAP - panel.offsetWidth))}px`;
    panel.style.top = `${bottom + GAP}px`;
    panel.style.maxHeight = `${innerHeight - bottom - 2 * GAP}px`;
  }
}
