import { ChangeDetectionStrategy, Component, computed, DestroyRef, effect, inject, input, signal, untracked, viewChild } from '@angular/core';
import { RouterLink } from '@angular/router';
import type { Platform, Project } from '@wingpainter/engine';
import { PlatformCatalog } from '../catalogue/platform-catalog';
import { SkinPainter } from '../engine/skin-painter';
import { LookButton } from '../look/look-button';
import { newProject } from '../projects/new-project';
import { ProjectStore } from '../projects/project-store';
import { AircraftView, type ViewMode } from '../viewer/aircraft-view';

/** How long after the last change the skin is saved. */
const SAVE_AFTER = 400;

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
  imports: [RouterLink, LookButton, AircraftView],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './editor-page.html',
  styleUrl: './editor-page.css',
})
export class EditorPage {
  readonly #catalog = inject(PlatformCatalog);
  readonly #store = inject(ProjectStore);

  /** Id of the platform, from the address. */
  readonly id = input.required<string>();

  protected readonly view = viewChild(AircraftView);
  protected readonly platform = signal<Platform | null>(null);
  protected readonly shape = signal<ArrayBuffer | null>(null);
  protected readonly project = signal<Project | null>(null);
  /** The aircraft is on screen, so it can receive its paint. */
  protected readonly opened = signal(false);
  protected readonly painted = signal(false);
  protected readonly unsupported = signal(false);
  protected readonly problem = signal('');
  protected readonly note = signal<'' | 'saved' | 'not saved'>('');

  protected readonly mode = signal<ViewMode>('3D');
  protected readonly sheet = signal(0);
  protected readonly showOutlines = signal(true);
  protected readonly outlines = signal<ImageBitmap | null>(null);
  protected readonly modes: readonly ViewMode[] = ['3D', 'Views', 'Texture'];
  protected readonly hints = computed(() => HINTS[this.mode()]);
  protected readonly sheets = computed(() => this.platform()?.variants[0].textures.map((_, n) => n) ?? []);

  #painter: SkinPainter | null = null;
  #unsaved: Project | null = null;
  #saving = 0;
  /** The page is gone: whatever arrives late is ignored. */
  #left = false;

  constructor() {
    effect(() => {
      const id = this.id();
      untracked(() => void this.#open(id));
    });
    effect(() => {
      const project = this.project();
      if (project && this.opened()) void this.#painter?.paint(project);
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
      void this.#save();
    });
  }

  protected rename(name: string): void {
    this.#edit((project) => ({ ...project, name }));
  }

  protected fail(error: unknown): void {
    console.error(error);
    this.problem.set('The aircraft could not be opened. Check your connection and reload the page.');
  }

  /** Every change to the skin goes through here. */
  #edit(change: (project: Project) => Project): void {
    const project = this.project();
    if (!project) return;
    this.#unsaved = change(project);
    this.project.set(this.#unsaved);
    clearTimeout(this.#saving);
    this.#saving = window.setTimeout(() => void this.#save(), SAVE_AFTER);
  }

  async #save(): Promise<void> {
    clearTimeout(this.#saving);
    const project = this.#unsaved;
    if (!project) return;
    this.#unsaved = null;
    try {
      await this.#store.save(project);
      this.note.set('saved');
    } catch (error) {
      console.warn('Not saved.', error);
      this.#unsaved ??= project;
      this.note.set('not saved');
    }
  }

  async #open(id: string): Promise<void> {
    this.#close();
    await this.#save();
    this.opened.set(false);
    this.painted.set(false);
    this.problem.set('');
    this.sheet.set(0);
    this.platform.set(null);
    this.shape.set(null);
    this.project.set(null);
    try {
      const platform = await this.#catalog.platform(id);
      if (this.id() !== id || this.#left) return;
      if (!platform) {
        this.problem.set('This aircraft is not in the list. Choose another one.');
        return;
      }
      this.platform.set(platform);
      this.#painter = new SkinPainter(
        platform,
        (map) => this.#catalog.picture(id, map),
        (picture) => {
          this.view()?.show(picture);
          this.painted.set(true);
        },
        (error) => this.fail(error),
      );
      const [shape, project] = await Promise.all([this.#catalog.shape(id), this.#lastSkin(platform)]);
      if (this.id() !== id || this.#left) return;
      this.project.set(project);
      this.shape.set(shape);
    } catch (error) {
      if (this.id() === id && !this.#left) this.fail(error);
    }
  }

  async #lastSkin(platform: Platform): Promise<Project> {
    try {
      const last = (await this.#store.list()).find((skin) => skin.platform === platform.id);
      const project = last && (await this.#store.load(last.id));
      if (project) return project;
    } catch (error) {
      console.warn('Saved skins cannot be read.', error);
    }
    return newProject(platform);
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
    this.#painter?.dispose();
    this.#painter = null;
  }
}
