import { afterNextRender, ChangeDetectionStrategy, Component, DestroyRef, Directive, effect, ElementRef, inject, input, output, signal, viewChild } from '@angular/core';
import type { Quaternion, Vector3 } from 'three';
import type { Picture } from '../engine/skin-painter';
import type { Frame } from './frame';
import type { Pick } from './shape';
import { SideCube } from './side-cube';
import { AircraftViewer, NoWebGlError, type FlatView, type Held3d, type PaneId, type Shot, type SkinBrush, type SkinTool } from './viewer';
import { T } from '../language/t';

export type ViewMode = '3D' | 'Views' | 'Texture';

/** Marks the element where a view goes. */
@Directive({ selector: '[wpPane]' })
export class ViewPane {
  readonly wpPane = input.required<PaneId>();
  readonly viewer = input.required<AircraftViewer>();

  constructor() {
    const element = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
    effect((onCleanup) => {
      const id = this.wpPane();
      const viewer = this.viewer();
      viewer.attach(id, element);
      onCleanup(() => viewer.detach(id));
    });
  }
}

const VIEWS: readonly { readonly id: FlatView; readonly name: string }[] = [
  { id: 'left', name: 'Left' },
  { id: 'right', name: 'Right' },
  { id: 'top', name: 'Top' },
  { id: 'bottom', name: 'Bottom' },
];

/** The aircraft, in 3D, in four flat views, or its flat sheet. */
@Component({
  selector: 'wp-aircraft-view',
  imports: [T, ViewPane, SideCube],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './aircraft-view.html',
  styleUrl: './aircraft-view.css',
  host: { '[class.placing]': 'placing() || !!brush()' },
})
export class AircraftView {
  /** Name of the aircraft, for those who cannot see it. */
  readonly name = input.required<string>();
  /** What it is painted with, for them too. */
  readonly about = input('');
  readonly shape = input<ArrayBuffer | null>(null);
  readonly mode = input<ViewMode>('3D');
  readonly sheet = input(0);
  readonly outlines = input<ImageBitmap | null>(null);

  /** Receives the mouse on the skin, and the keys, before the view does. */
  readonly tool = input<SkinTool | null>(null);
  /** Paints with the left button. */
  readonly brush = input<SkinBrush | null>(null);
  /** Radius of the ring that follows the pointer, in metres. Zero shows none. */
  readonly ring = input(0);
  /** A click will place something. */
  readonly placing = input(false);
  /** Turns by itself until it is touched. */
  readonly turning = input(false);
  /** With a small cube to choose a side in 3D. */
  readonly cube = input(false);
  /** The mark that is selected. */
  readonly frame = input<Frame | null>(null);

  readonly picked = output<Pick | null>();
  /** How the 3D view is held, each time it is drawn. */
  readonly turned = output<Quaternion>();
  /** The aircraft is on screen, still without paint. */
  readonly opened = output<void>();
  /** This browser has no WebGL 2. The view already says so. */
  readonly unsupported = output<void>();
  readonly failed = output<unknown>();

  protected readonly canvas = viewChild.required<ElementRef<HTMLCanvasElement>>('canvas');
  protected readonly sides = viewChild(SideCube);
  readonly viewer = signal<AircraftViewer | null>(null);
  protected readonly noWebGl = signal(false);
  protected readonly alone = signal<FlatView | null>(null);
  protected readonly views = VIEWS;

  constructor() {
    afterNextRender(() => {
      try {
        const viewer = new AircraftViewer(this.canvas().nativeElement);
        viewer.onPick = (pick) => this.picked.emit(pick);
        viewer.onView = (held) => {
          this.sides()?.turn(held);
          this.turned.emit(held);
        };
        this.viewer.set(viewer);
      } catch (error) {
        if (error instanceof NoWebGlError) {
          this.noWebGl.set(true);
          this.unsupported.emit();
        } else this.failed.emit(error);
      }
    });
    inject(DestroyRef).onDestroy(() => this.viewer()?.dispose());
    effect(() => {
      const viewer = this.viewer();
      const shape = this.shape();
      if (viewer && shape)
        viewer.open(shape).then(
          (isShown) => isShown && this.opened.emit(),
          (error: unknown) => this.failed.emit(error),
        );
    });
    effect(() => this.viewer()?.showSheet(this.sheet()));
    effect(() => this.viewer()?.setOutlines(this.outlines()));
    effect(() => this.viewer()?.setFrame(this.frame()));
    effect(() => this.viewer()?.setBrush(this.brush()));
    effect(() => this.viewer()?.setRing(this.ring()));
    effect(() => this.viewer()?.setTurning(this.turning()));
    effect(() => {
      const viewer = this.viewer();
      if (viewer) viewer.tool = this.tool();
    });
  }

  show({ texture, rgba, size }: Picture, changed?: Int32Array): void {
    this.viewer()?.setPicture(texture, rgba, size, changed);
  }

  /** A picture of the aircraft with what it wears now. Null if there is none yet. */
  shoot(shot: Shot): ImageData | null {
    return this.viewer()?.shoot(shot) ?? null;
  }

  /** How the 3D view is held now. Null in the other modes. */
  held(): Held3d | null {
    return this.viewer()?.held ?? null;
  }

  /** Length, height and span of the aircraft, in metres. */
  size(): Vector3 | null {
    return this.viewer()?.size ?? null;
  }

  resetView(): void {
    this.viewer()?.resetView();
  }

  zoom(closer: boolean): void {
    this.viewer()?.zoom(closer);
  }

  level(): void {
    this.viewer()?.level();
  }

  protected enlarge(view: FlatView): void {
    this.alone.update((now) => (now ? null : view));
  }
}
