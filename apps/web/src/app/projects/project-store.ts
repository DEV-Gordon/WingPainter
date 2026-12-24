import type { Project } from '@wingpainter/engine';

export interface SavedSkin {
  readonly id: string;
  readonly platform: string;
  readonly name: string;
  /** Milliseconds since 1970. */
  readonly updated: number;
}

/** Where skins are kept. Today, this browser; it could be a server without touching the screens. */
export abstract class ProjectStore {
  /** The newest first. */
  abstract list(): Promise<readonly SavedSkin[]>;
  abstract load(id: string): Promise<Project | null>;
  abstract save(project: Project): Promise<void>;
  /** Erases a skin and the images only it used. */
  abstract remove(id: string): Promise<void>;

  abstract saveImage(id: string, blob: Blob): Promise<void>;
  abstract loadImage(id: string): Promise<Blob | null>;
  /** Erases those that no skin uses. */
  abstract dropImages(ids: readonly string[]): Promise<void>;
}

/** Ids of the images a project uses. */
export const imagesOf = (project: Project): string[] =>
  project.layers
    .flatMap((layer) => (layer.kind === 'marks' ? layer.items : []))
    .flatMap(({ image }) => (image?.source.startsWith('file:') ? [image.source.slice(5)] : []));
