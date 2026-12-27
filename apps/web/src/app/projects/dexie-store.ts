import { Injectable } from '@angular/core';
import type { OwnBrush, Project } from '@wingpainter/engine';
import { Dexie, type Table } from 'dexie';
import { colorsIn, imagesOf, ProjectStore, wornBy, type PanelFileRow, type SavedSkin, type WornRow } from './project-store';

interface SkinRow {
  readonly id: string;
  readonly platform: string;
  readonly updated: number;
  readonly project: Project;
}

interface ImageRow {
  readonly id: string;
  readonly blob: Blob;
}

interface BrushRow extends OwnBrush {
  readonly added: number;
}

@Injectable()
export class DexieProjectStore extends ProjectStore {
  readonly #db = new Dexie('wingpainter');
  readonly #skins: Table<SkinRow, string>;
  readonly #images: Table<ImageRow, string>;
  readonly #panelFiles: Table<PanelFileRow, string>;
  readonly #worn: Table<WornRow, string>;
  readonly #pictures: Table<ImageRow, string>;
  readonly #brushes: Table<BrushRow, string>;

  constructor() {
    super();
    this.#db.version(1).stores({ skins: 'id, platform, updated', images: 'id' });
    this.#db.version(2).stores({ panelFiles: 'platform' });
    this.#db.version(3).stores({ worn: 'id' });
    this.#db.version(4).stores({ pictures: 'id' });
    this.#db.version(5).stores({ brushes: 'id, added' });
    this.#skins = this.#db.table('skins');
    this.#images = this.#db.table('images');
    this.#panelFiles = this.#db.table('panelFiles');
    this.#worn = this.#db.table('worn');
    this.#pictures = this.#db.table('pictures');
    this.#brushes = this.#db.table('brushes');
  }

  override async list(): Promise<readonly SavedSkin[]> {
    const rows = await this.#skins.orderBy('updated').reverse().toArray();
    return rows.map(({ id, platform, updated, project }) => ({ id, platform, updated, name: project.name, variant: project.variants?.[0], colors: colorsIn(project) }));
  }

  override async load(id: string): Promise<Project | null> {
    const project = (await this.#skins.get(id))?.project;
    /* Those kept before there were shapes, or tips of the user, only differ in the number. */
    return project ? { ...project, version: 4 } : null;
  }

  override async save(project: Project): Promise<void> {
    await this.#skins.put({ id: project.id, platform: project.platform, updated: Date.now(), project });
  }

  override add(project: Project, updated: number, images: ReadonlyMap<string, Blob>): Promise<boolean> {
    return this.#db.transaction('rw', this.#skins, this.#images, async () => {
      if (await this.#skins.get(project.id)) return false;
      await this.#images.bulkPut([...images].map(([id, blob]) => ({ id, blob })));
      await this.#skins.put({ id: project.id, platform: project.platform, updated, project });
      return true;
    });
  }

  override async remove(id: string): Promise<void> {
    /* All or nothing: a failure in the middle erases nothing. */
    await this.#db.transaction('rw', this.#skins, this.#images, this.#worn, this.#pictures, async () => {
      const mine = await this.#skins.get(id);
      if (!mine) return;
      await this.#skins.delete(id);
      await this.#pictures.delete(id);
      await this.dropImages(imagesOf(mine.project));
      await this.dropWorn(wornBy(mine.project));
    });
  }

  override async rename(id: string, name: string): Promise<void> {
    await this.#db.transaction('rw', this.#skins, async () => {
      const mine = await this.#skins.get(id);
      if (mine) await this.#skins.put({ ...mine, project: { ...mine.project, name } });
    });
  }

  override duplicate(id: string, name: string): Promise<string | null> {
    return this.#db.transaction('rw', this.#skins, this.#pictures, async () => {
      const mine = await this.#skins.get(id);
      if (!mine) return null;
      const copy = crypto.randomUUID();
      /* Both use the same images and the same skin below: they stay while anyone does. */
      await this.#skins.put({ ...mine, id: copy, updated: Date.now(), project: { ...mine.project, id: copy, name } });
      const picture = await this.#pictures.get(id);
      if (picture) await this.#pictures.put({ ...picture, id: copy });
      return copy;
    });
  }

  override async savePicture(id: string, picture: Blob): Promise<void> {
    /* The skin may have been deleted in another tab. */
    await this.#db.transaction('rw', this.#skins, this.#pictures, async () => {
      if (await this.#skins.get(id)) await this.#pictures.put({ id, blob: picture });
    });
  }

  override async loadPicture(id: string): Promise<Blob | null> {
    return (await this.#pictures.get(id))?.blob ?? null;
  }

  override async saveImage(id: string, blob: Blob): Promise<void> {
    await this.#images.put({ id, blob });
  }

  override async loadImage(id: string): Promise<Blob | null> {
    return (await this.#images.get(id))?.blob ?? null;
  }

  override async dropImages(ids: readonly string[]): Promise<void> {
    if (!ids.length) return;
    await this.#db.transaction('rw', this.#skins, this.#images, async () => {
      const inUse = new Set((await this.#skins.toArray()).flatMap((row) => imagesOf(row.project)));
      await this.#images.bulkDelete(ids.filter((image) => !inUse.has(image)));
    });
  }

  override async listBrushes(): Promise<readonly OwnBrush[]> {
    return (await this.#brushes.orderBy('added').toArray()).map(({ id, name, cover }) => ({ id, name, cover }));
  }

  override async saveBrush(brush: OwnBrush): Promise<void> {
    await this.#brushes.put({ ...brush, added: Date.now() });
  }

  override async dropBrush(id: string): Promise<void> {
    await this.#brushes.delete(id);
  }

  override async saveWorn(skin: WornRow): Promise<void> {
    await this.#worn.put(skin);
  }

  override async loadWorn(id: string): Promise<WornRow | null> {
    return (await this.#worn.get(id)) ?? null;
  }

  override async dropWorn(ids: readonly string[]): Promise<void> {
    if (!ids.length) return;
    await this.#db.transaction('rw', this.#skins, this.#worn, async () => {
      const inUse = new Set((await this.#skins.toArray()).flatMap((row) => wornBy(row.project)));
      await this.#worn.bulkDelete(ids.filter((id) => !inUse.has(id)));
    });
  }

  override async savePanelFile(file: PanelFileRow): Promise<void> {
    await this.#panelFiles.put(file);
  }

  override async loadPanelFile(platform: string): Promise<PanelFileRow | null> {
    return (await this.#panelFiles.get(platform)) ?? null;
  }

  override async dropPanelFile(platform: string): Promise<void> {
    await this.#panelFiles.delete(platform);
  }
}
