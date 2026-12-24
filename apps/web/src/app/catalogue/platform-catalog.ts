import { Injectable } from '@angular/core';
import type { Platform } from '@wingpainter/engine';
import { buildModels, type CatalogueFile, type Model } from './catalogue';

/** Where aircraft come from. Today, static files; it could be a server without touching the screens. */
export abstract class PlatformCatalog {
  abstract models(): Promise<readonly Model[]>;
  /** Null if there is no such platform. */
  abstract platform(id: string): Promise<Platform | null>;
  abstract shape(id: string): Promise<ArrayBuffer>;
  /** Absolute address of a map or a picture of a platform. */
  abstract picture(id: string, name: string): string;
}

const ROOT = 'platforms/';

const getFile = async (path: string, signal: AbortSignal | null = null): Promise<Response> => {
  const response = await fetch(path, { signal });
  /* A server that sends its first page instead of "not found" would pass as a good answer. */
  if (!response.ok || response.headers.get('content-type')?.startsWith('text/html')) throw new Error(`${path} was not found.`);
  return response;
};

@Injectable()
export class StaticPlatformCatalog extends PlatformCatalog {
  #platforms: Promise<readonly Platform[]> | undefined;
  /** The last shape: the editor opens the one the first screen was showing. */
  #shape: { readonly id: string; readonly file: Promise<ArrayBuffer>; readonly stop: AbortController } | undefined;

  override async models(): Promise<readonly Model[]> {
    const [file, platforms] = await Promise.all([import('../../../../../data/catalog.json'), this.#all()]);
    return buildModels(file.default as CatalogueFile, platforms);
  }

  override async platform(id: string): Promise<Platform | null> {
    return (await this.#all()).find((p) => p.id === id) ?? null;
  }

  override shape(id: string): Promise<ArrayBuffer> {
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

  override picture(id: string, name: string): string {
    return new URL(`${ROOT}${id}/maps/${name}.webp`, document.baseURI).href;
  }

  #all(): Promise<readonly Platform[]> {
    return (this.#platforms ??= this.#read());
  }

  async #read(): Promise<readonly Platform[]> {
    let ids: string[];
    try {
      ids = (await (await getFile(`${ROOT}index.json`)).json()) as string[];
    } catch (error) {
      /* A copy of the public repository has no aircraft: the catalogue still opens, with all of them planned. */
      console.warn('No aircraft to paint.', error);
      this.#platforms = undefined;
      return [];
    }
    return Promise.all(ids.map(async (id) => (await getFile(`${ROOT}${id}/platform.json`)).json() as Promise<Platform>));
  }
}
