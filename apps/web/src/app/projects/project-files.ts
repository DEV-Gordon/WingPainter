import { inject, Injectable } from '@angular/core';
import type { Project } from '@wingpainter/engine';
import { AircraftError, PlatformCatalog } from '../catalogue/platform-catalog';
import { MOST_BYTES, ProjectFileError, TOO_BIG, UNREADABLE } from './project-file-error';
import type { Images } from './project-zip';
import type { Taken } from './taken-skin';
import { say } from '../language/language';

export interface OpenedFile {
  readonly project: Project;
  readonly images: Images;
}

type Answer = { readonly json: unknown; readonly images: Images } | { readonly problem: string; readonly why: string };

/** Away from the page: a file can hold a lot, or be made to hurt. */
export const unpack = async (file: Blob) => {
  const worker = new Worker(new URL('./unpack.worker', import.meta.url), { type: 'module' });
  try {
    const answer = await new Promise<Answer>((resolve, reject) => {
      worker.addEventListener('message', ({ data }: MessageEvent<Answer>) => resolve(data));
      worker.addEventListener('error', (event) => reject(new Error(event.message || 'The file could not be read.')));
      worker.postMessage(file);
    });
    if ('problem' in answer) throw new ProjectFileError(say(answer.problem || UNREADABLE), { cause: answer.why });
    return answer;
  } finally {
    worker.terminate();
  }
};

/** Reads project files, and carries one from the first screen to the editor of its aircraft, or a skin to that of another one. */
@Injectable({ providedIn: 'root' })
export class ProjectFiles {
  readonly #catalog = inject(PlatformCatalog);
  #waiting: { readonly file: OpenedFile | Taken; readonly platform: string } | null = null;

  /** Fails with a `ProjectFileError` and changes nothing. */
  async read(file: File): Promise<OpenedFile> {
    try {
      if (file.size > MOST_BYTES) throw new ProjectFileError(TOO_BIG);
      const [{ json, images }, { platformOf, projectFrom }] = await Promise.all([unpack(file), import('./project-file')]);
      const id = platformOf(json);
      const platform = await this.#catalog.platform(id);
      if (!platform) throw new ProjectFileError(say('This project is for an aircraft that cannot be painted here: {}.', id.slice(0, 20)));
      return { project: projectFrom(json, platform), images };
    } catch (error) {
      console.warn(`${file.name} was not opened.`, error);
      if (error instanceof AircraftError) throw new ProjectFileError(error.message, { cause: error });
      throw error instanceof ProjectFileError ? error : new ProjectFileError(UNREADABLE, { cause: error });
    }
  }

  /** The editor that opens next takes it. */
  leave(file: OpenedFile | Taken, platform = file.project.platform): void {
    this.#waiting = { file, platform };
  }

  take(platform: string): OpenedFile | Taken | null {
    const waiting = this.#waiting;
    this.#waiting = null;
    return waiting?.platform === platform ? waiting.file : null;
  }
}
