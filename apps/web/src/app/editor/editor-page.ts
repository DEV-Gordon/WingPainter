import { ChangeDetectionStrategy, Component, computed, DestroyRef, effect, inject, input, signal, untracked, viewChild } from '@angular/core';
import { RouterLink } from '@angular/router';
import { PlatformCatalog } from '../catalogue/platform-catalog';
import { DownloadDialog } from '../download/download-dialog';
import { SkinPainter } from '../engine/skin-painter';
import { LookButton } from '../look/look-button';
import { findLayer, randomSeed, setOpacity, setSeed } from '../projects/edits';
import { AircraftView, type ViewMode } from '../viewer/aircraft-view';
import { BasePanel } from './base-panel';
import { CamouflagePanel } from './camouflage-panel';
import { Slider } from './controls';
import { LayerList, titleOf } from './layer-list';
import { OpenSkin } from './open-skin';

/** Where the letter R writes instead of shuffling. */
const WRITING = 'input:not([type=range], [type=checkbox]), select, textarea';

const HINTS: Readonly<Record<ViewMode, readonly { readonly key: string; readonly does: string }[]>> = {
  '3D': [
    { key: 'Drag', does: 'turn' },
    { key: 'Right drag', does: 'move' },
    { key: 'Wheel', does: 'zoom' },
    { key: 'Double click', does: 'look at a point' },
  ],
  Views: [
    { key: 'Drag', does: 'move' },
    { key: 'Wheel', does: 'zoom' },
  ],
  Texture: [
    { key: '2048 × 2048', does: 'the sheet the game loads' },
    { key: 'Drag', does: 'move' },
    { key: 'Wheel', does: 'zoom' },
  ],
};

@Component({
  selector: 'wp-editor-page',
  imports: [RouterLink, LookButton, AircraftView, BasePanel, CamouflagePanel, DownloadDialog, LayerList, Slider],
  providers: [OpenSkin],
  host: { '(document:keydown)': 'onKey($event)' },
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './editor-page.html',
  styleUrl: './editor-page.css',
})
export class EditorPage {
  readonly #catalog = inject(PlatformCatalog);
  protected readonly skin = inject(OpenSkin);

  /** Id of the platform, from the address. */
  readonly id = input.required<string>();

  protected readonly view = viewChild(AircraftView);
  protected readonly download = viewChild(DownloadDialog);
  protected readonly platform = this.skin.platform;
  protected readonly shape = signal<ArrayBuffer | null>(null);
  protected readonly project = this.skin.project;
  protected readonly layer = computed(() => this.project()?.layers.find((l) => l.id === this.skin.selected()) ?? null);
  protected readonly base = computed(() => {
    const project = this.project();
    return project && findLayer(project, 'base');
  });
  /** The aircraft is on screen, so it can receive its paint. */
  protected readonly opened = signal(false);
  protected readonly painted = signal(false);
  protected readonly unsupported = signal(false);
  protected readonly problem = signal('');

  protected readonly mode = signal<ViewMode>('3D');
  protected readonly sheet = signal(0);
  protected readonly showOutlines = signal(true);
  protected readonly outlines = signal<ImageBitmap | null>(null);
  protected readonly modes: readonly ViewMode[] = ['3D', 'Views', 'Texture'];
  protected readonly titleOf = titleOf;
  protected readonly setOpacity = setOpacity;
  protected readonly hints = computed(() => HINTS[this.mode()]);
  protected readonly sheets = computed(() => this.platform()?.variants[0].textures.map((_, n) => n) ?? []);

  protected readonly painter = signal<SkinPainter | null>(null);
  /** The page is gone: whatever arrives late is ignored. */
  #left = false;

  constructor() {
    effect(() => {
      const id = this.id();
      untracked(() => void this.#open(id));
    });
    effect(() => {
      const project = this.project();
      if (project && this.opened()) this.painter()?.paint(project);
    });
    effect((onCleanup) => {
      const platform = this.platform();
      if (!platform || this.mode() !== 'Texture' || !this.showOutlines()) {
        this.outlines.set(null);
        return;
      }
      const sheet = this.sheet();
      const stop = new AbortController();
      onCleanup(() => stop.abort());
      void this.#readOutlines(platform.id, sheet, stop.signal);
    });
    inject(DestroyRef).onDestroy(() => {
      this.#left = true;
      this.#close();
      void this.skin.save();
    });
  }

  protected rename(name: string): void {
    this.skin.edit((project) => ({ ...project, name }));
  }

  protected fail(error: unknown): void {
    console.error(error);
    this.problem.set('The aircraft could not be opened. Check your connection and reload the page.');
  }

  protected onKey(event: KeyboardEvent): void {
    const key = event.key.toLowerCase();
    if ((event.ctrlKey || event.metaKey) && key === 'e') {
      event.preventDefault();
      this.download()?.start();
    }
    if (key !== 'r' || event.ctrlKey || event.metaKey || event.altKey || this.download()?.isOpen) return;
    if (event.target instanceof Element && event.target.matches(WRITING)) return;
    this.skin.edit(setSeed(randomSeed()));
  }

  async #open(id: string): Promise<void> {
    this.#close();
    await this.skin.close();
    this.opened.set(false);
    this.painted.set(false);
    this.problem.set('');
    this.sheet.set(0);
    this.shape.set(null);
    try {
      const platform = await this.#catalog.platform(id);
      if (this.id() !== id || this.#left) return;
      if (!platform) {
        this.problem.set('This aircraft is not in the list. Choose another one.');
        return;
      }
      this.platform.set(platform);
      const painter = new SkinPainter(
        platform,
        (map) => this.#catalog.picture(id, map),
        (picture) => {
          this.view()?.show(picture);
          this.painted.set(true);
        },
        (error) => this.fail(error),
      );
      this.painter.set(painter);
      const [shape, project] = await Promise.all([this.#catalog.shape(id), this.skin.lastOf(platform)]);
      if (this.id() !== id || this.#left) return;
      this.skin.open(project);
      this.shape.set(shape);
    } catch (error) {
      if (this.id() === id && !this.#left) this.fail(error);
    }
  }

  async #readOutlines(id: string, sheet: number, signal: AbortSignal): Promise<void> {
    try {
      const response = await fetch(this.#catalog.picture(id, sheet ? `outlines-${sheet + 1}` : 'outlines'), { signal });
      const picture = response.ok ? await createImageBitmap(await response.blob(), { premultiplyAlpha: 'none' }) : null;
      if (!signal.aborted) this.outlines.set(picture);
    } catch (error) {
      /* The sheet is still there without them. */
      if (!signal.aborted) console.warn('No outlines.', error);
    }
  }

  #close(): void {
    untracked(this.painter)?.dispose();
    this.painter.set(null);
  }
}
