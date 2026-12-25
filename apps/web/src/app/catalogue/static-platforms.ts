import { Injectable } from '@angular/core';
import type { Platform } from '@wingpainter/engine';

/** Where this copy of the app keeps them, such as `platforms/`. The published site has none, and does not say it does. */
const ROOT = document.documentElement.dataset['aircraft'] ?? '';

const getFile = async (path: string, signal: AbortSignal | null = null): Promise<Response> => {
  const response = await fetch(path, { signal });
  /* A server that sends its first page instead of "not found" would pass as a good answer. */
  if (!response.ok || response.headers.get('content-type')?.startsWith('text/html')) throw new Error(`${path} was not found.`);
  return response;
};

/** Maps made before the app could read the game. They serve to try it without the game, and to test it. */
@Injectable({ providedIn: 'root' })
export class StaticPlatforms {
  #platforms: Promise<readonly Platform[]> | undefined;
  /** The last shape: the editor opens the one the first screen was showing. */
  #shape: { readonly id: string; readonly file: Promise<ArrayBuffer>; readonly stop: AbortController } | undefined;

  /** Addresses in memory of the pictures of the aircraft that is held. */
  #kept: { readonly id: string; readonly pictures: ReadonlyMap<string, string> } | undefined;
  /** The aircraft that was asked for last. */
  #keeping = '';

  shape(id: string): Promise<ArrayBuffer> {
    if (this.#shape?.id === id) return this.#shape.file;
    this.#shape?.stop.abort();
    const stop = new AbortController();
    const file = getFile(`${ROOT}${id}/maps/viewer.glb`, stop.signal).then((response) => response.arrayBuffer());
    const shape = (this.#shape = { id, file, stop });
    file.catch(() => {
      /* So that the next try downloads it again. */
      if (this.#shape === shape) this.#shape = undefined;
    });
    return file;
  }

  picture(id: string, name: string): string {
    const kept = this.#kept?.id === id ? this.#kept.pictures.get(name) : undefined;
    return kept ?? new URL(`${ROOT}${id}/maps/${name}.webp`, document.baseURI).href;
  }

  async keep({ id, variants }: Platform): Promise<void> {
    this.#keeping = id;
    if (this.#kept?.id === id) return;
    const sheets = Math.max(...variants.map(({ textures }) => textures.length));
    const outlines = Array.from({ length: sheets }, (_, i) => (i ? `outlines-${i + 1}` : 'outlines'));
    const names = [...new Set(variants.flatMap(({ textures }) => textures.map(({ map }) => map))), ...outlines];
    const files = await Promise.all(names.map(async (name) => [name, await (await getFile(this.picture(id, name))).blob()] as const));
    if (this.#keeping !== id) return;
    for (const address of this.#kept?.pictures.values() ?? []) URL.revokeObjectURL(address);
    this.#kept = { id, pictures: new Map(files.map(([name, file]) => [name, URL.createObjectURL(file)])) };
  }

  all(): Promise<readonly Platform[]> {
    return (this.#platforms ??= this.#read());
  }

  async #read(): Promise<readonly Platform[]> {
    if (!ROOT) return [];
    let ids: string[];
    try {
      ids = (await (await getFile(`${ROOT}index.json`)).json()) as string[];
    } catch (error) {
      /* A copy of the public repository has none. */
      console.warn('No maps in this copy.', error);
      this.#platforms = undefined;
      return [];
    }
    return Promise.all(ids.map(async (id) => (await getFile(`${ROOT}${id}/platform.json`)).json() as Promise<Platform>));
  }
}
