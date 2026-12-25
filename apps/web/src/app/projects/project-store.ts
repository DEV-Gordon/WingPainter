import type { Project } from '@wingpainter/engine';

export interface SavedSkin {
  readonly id: string;
  readonly platform: string;
  readonly name: string;
  /** Milliseconds since 1970. */
  readonly updated: number;
}

/** The relief file of an aircraft, which its user's game wrote. */
export interface PanelFileRow {
  readonly platform: string;
  readonly name: string;
  readonly blob: Blob;
}

/** A skin that the user already had, which a project starts from. */
export interface WornRow {
  readonly id: string;
  readonly name: string;
  /** Its files, one for each texture of the aircraft. */
  readonly sheets: readonly (Blob | null)[];
}

/** Where skins are kept. Today, this browser; it could be a server without touching the screens. */
export abstract class ProjectStore {
  /** The newest first. */
  abstract list(): Promise<readonly SavedSkin[]>;
  abstract load(id: string): Promise<Project | null>;
  abstract save(project: Project): Promise<void>;
  /** Erases a skin, and the images and the skin below it that only it used. */
  abstract remove(id: string): Promise<void>;

  abstract saveImage(id: string, blob: Blob): Promise<void>;
  abstract loadImage(id: string): Promise<Blob | null>;
  /** Erases those that no skin uses. */
  abstract dropImages(ids: readonly string[]): Promise<void>;

  /** It never leaves this browser either. */
  abstract saveWorn(skin: WornRow): Promise<void>;
  abstract loadWorn(id: string): Promise<WornRow | null>;
  /** Erases those that no skin uses. */
  abstract dropWorn(ids: readonly string[]): Promise<void>;

  /** One for each platform, whatever its skins. It never leaves this browser: no server may take it. */
  abstract savePanelFile(file: PanelFileRow): Promise<void>;
  abstract loadPanelFile(platform: string): Promise<PanelFileRow | null>;
  abstract dropPanelFile(platform: string): Promise<void>;
}

/** The same project with other ids for its images. Those that are not listed stay. */
export const renameImages = (project: Project, ids: ReadonlyMap<string, string>): Project => ({
  ...project,
  layers: project.layers.map((layer) =>
    layer.kind !== 'marks'
      ? layer
      : {
          ...layer,
          items: layer.items.map((item) => {
            const id = item.image?.source.startsWith('file:') ? ids.get(item.image.source.slice(5)) : undefined;
            return item.image && id ? { ...item, image: { ...item.image, source: `file:${id}` } } : item;
          }),
        },
  ),
});

/** Ids of the images a project uses. */
export const imagesOf = (project: Project): string[] =>
  project.layers
    .flatMap((layer) => (layer.kind === 'marks' ? layer.items : []))
    .flatMap(({ image }) => (image?.source.startsWith('file:') ? [image.source.slice(5)] : []));

/** Id of the skin a project starts from, if it does. */
export const wornBy = (project: Project): string[] => project.layers.flatMap((layer) => (layer.kind === 'skin' ? [layer.picture] : []));
