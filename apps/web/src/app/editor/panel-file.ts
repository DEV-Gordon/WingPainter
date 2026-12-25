import { computed, inject, Injectable, signal } from '@angular/core';
import { PanelLinesError, type Platform } from '@wingpainter/engine';
import type { SkinPainter } from '../engine/skin-painter';
import { ProjectStore } from '../projects/project-store';
import { InstalledGame } from '../game/installed-game';
import { nameProblem } from './relief-names';
import { say } from '../language/language';

/** Four bytes for each pixel of 8192 × 8192, and some more. The game writes nothing larger. */
const MOST_BYTES = 280_000_000;

/** The relief file of the open aircraft. Only the painter and this browser's storage ever see it. */
@Injectable()
export class PanelFile {
  readonly #store = inject(ProjectStore);
  readonly #game = inject(InstalledGame);
  #open: { readonly platform: Platform; readonly painter: SkinPainter } | null = null;

  readonly #name = signal('');
  readonly #reading = signal('');
  readonly #problem = signal('');
  readonly #version = signal(0);
  /** Of the file in use, or empty. */
  readonly name = this.#name.asReadonly();
  /** Name of the file that is being read, or empty. */
  readonly reading = this.#reading.asReadonly();
  readonly problem = this.#problem.asReadonly();
  /** Changes with the lines. */
  readonly version = this.#version.asReadonly();

  /** Gives the painter the file that was brought another day. It does not wait until it is read, and never fails. */
  async open(platform: Platform, painter: SkinPainter): Promise<void> {
    const mine = (this.#open = { platform, painter });
    try {
      const saved = await this.#store.loadPanelFile(platform.id);
      const tga = await saved?.blob.arrayBuffer();
      if (!saved || !tga || this.#open !== mine) return;
      this.#name.set(saved.name);
      painter.setPanelLines(tga).catch((error: unknown) => {
        if (this.#open !== mine) return;
        console.warn('The panel lines that were kept cannot be used.', error);
        this.#name.set('');
      });
    } catch (error) {
      console.warn('No panel lines.', error);
    }
  }

  close(): void {
    this.#open = null;
    for (const text of [this.#name, this.#reading, this.#problem]) text.set('');
  }

  /** If it is not the right one, says so, with the name of the one that is `wanted`, and changes nothing. */
  async bring(file: File, wanted: string): Promise<void> {
    const mine = this.#open;
    if (!mine || this.#reading()) return;
    const { platform, painter } = mine;
    const wrong = nameProblem(platform, file.name, wanted);
    this.#problem.set(wrong);
    if (wrong) return;
    this.#reading.set(file.name);
    try {
      if (file.size > MOST_BYTES) throw new PanelLinesError('wrong size');
      await painter.setPanelLines(await file.arrayBuffer());
      if (this.#open !== mine) return;
      this.#name.set(file.name);
      this.#version.update((n) => n + 1);
    } catch (error) {
      if (this.#open !== mine) return;
      console.warn(`${file.name} was not used.`, error);
      this.#problem.set(error instanceof PanelLinesError ? `${say(error.message)} ${say('Look for {}.', wanted)}` : say('The file could not be read. Try again.'));
      return;
    } finally {
      if (this.#open === mine) this.#reading.set('');
    }
    try {
      await this.#store.savePanelFile({ platform: platform.id, name: file.name, blob: file });
    } catch (error) {
      console.warn('The panel lines were not kept.', error);
      if (this.#open === mine) this.#problem.set(say('This browser could not keep the file. It works now, but you will have to bring it again next time.'));
    }
  }

  /** The file that the game wrote for the template of an aircraft, if it is there. */
  inGame(aircraft: string, wanted: string): Promise<File | null> {
    return this.#game.relief(aircraft, wanted);
  }

  /** Whether a file that the game writes from now on will be found. */
  readonly canLook = this.#game.seesTemplates;
  /** The browser has to ask before reading the folder. */
  readonly isAsleep = computed(() => this.#game.state() === 'asleep');

  /** The same, and asks for permission to read the folder if the browser forgot it. */
  async lookAgain(aircraft: string, wanted: string): Promise<File | null> {
    if (this.#game.state() === 'asleep') await this.#game.wake();
    return this.inGame(aircraft, wanted);
  }

  async remove(): Promise<void> {
    const mine = this.#open;
    if (!mine || this.#reading()) return;
    this.#problem.set('');
    this.#name.set('');
    try {
      await mine.painter.setPanelLines(null);
      this.#version.update((n) => n + 1);
      await this.#store.dropPanelFile(mine.platform.id);
    } catch (error) {
      if (this.#open === mine) console.warn('The panel lines were not erased.', error);
    }
  }
}
