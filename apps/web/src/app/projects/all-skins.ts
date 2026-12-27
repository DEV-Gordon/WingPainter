import { inject, Injectable, signal } from '@angular/core';
import { brushId, coverOf, type OwnBrush, type Project } from '@wingpainter/engine';
import { saveFile } from '../download/save';
import { folderName } from '../download/skin-files';
import { say } from '../language/language';
import { copyName } from '../home/words';
import { noteCopy } from './last-copy';
import { filesInside, ManyFiles } from './many-files';
import { LONGEST } from './names';
import { withoutIdleBrushes } from './paint-edits';
import { projectFrom } from './project-file';
import { MOST_BYTES } from './project-file-error';
import { unpack } from './project-files';
import { imagesOf, ProjectStore, renameImages } from './project-store';
import { packProject, SKINS } from './project-zip';

const FORMAT = 'wingpainter-skins';
const END = '.wingpainter';
/** Names of damaged skins that are said. The rest are counted. */
const MOST_NAMES = 5;

interface Listed {
  readonly name: string;
  readonly updated: number;
}

interface List {
  readonly skins: ReadonlyMap<string, Listed>;
  readonly brushes: readonly OwnBrush[];
}

type Bytes = Uint8Array<ArrayBuffer>;
type Fields = Readonly<Record<string, unknown>>;
const fieldsOf = (value: unknown): Fields => (typeof value === 'object' && value !== null ? (value as Fields) : {});
const each = (value: unknown): readonly Fields[] => (Array.isArray(value) ? value.map(fieldsOf) : []);

/** What the list says, as far as it makes sense. Without it, the skins are still there. */
const listFrom = (bytes: Bytes | null, now: number): List => {
  let list: Fields = {};
  try {
    if (bytes) list = fieldsOf(JSON.parse(new TextDecoder().decode(bytes)));
  } catch (error) {
    console.warn('The list of the skins is damaged.', error);
  }
  return {
    skins: new Map(each(list['skins']).flatMap(({ file, name, updated }) => (typeof file === 'string' && typeof name === 'string' ? [[file, { name: name.slice(0, LONGEST), updated: typeof updated === 'number' && updated > 0 && updated < now ? updated : now }] as const] : []))),
    brushes: each(list['brushes']).flatMap(({ id, name, cover }) => (typeof name === 'string' && typeof cover === 'string' && coverOf(cover) && id === brushId(cover) ? [{ id, name: name.slice(0, LONGEST), cover }] : [])),
  };
};

/** Always the same for the same bytes. */
const idFrom = async (bytes: Bytes): Promise<string> => {
  const hash = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes)).slice(0, 16);
  hash[6] = (hash[6] & 0x0f) | 0x50;
  hash[8] = (hash[8] & 0x3f) | 0x80;
  return [...hash].map((byte) => byte.toString(16).padStart(2, '0')).join('').replace(/^(.{8})(.{4})(.{4})(.{4})/, '$1-$2-$3-$4-');
};

const sorted = (_: string, value: unknown) => (typeof value === 'object' && value !== null && !Array.isArray(value) ? Object.fromEntries(Object.entries(value).sort(([a], [b]) => (a < b ? -1 : 1))) : value);

/** What is painted, to know whether two are the same. Its name and what was downloaded do not count. */
const paintedIn = (project: Project): string => {
  const { platform, brushes, layers } = projectFrom(JSON.parse(JSON.stringify(withoutIdleBrushes(project))), null);
  return JSON.stringify({ platform, brushes, layers }, sorted);
};

const sameBytes = (a: Uint8Array, b: Uint8Array) => a.length === b.length && a.every((byte, i) => byte === b[i]);
const bytesOf = async (blob: Blob): Promise<Bytes> => new Uint8Array(await blob.arrayBuffer());

/** All the skins of this browser in one file, and back. A ZIP with a project file for each one, and a list. */
@Injectable({ providedIn: 'root' })
export class AllSkins {
  readonly #store = inject(ProjectStore);
  readonly #busy = signal('');
  readonly #note = signal('');
  readonly #problem = signal('');
  /** What it is doing, and how far it is. */
  readonly busy = this.#busy.asReadonly();
  readonly note = this.#note.asReadonly();
  readonly problem = this.#problem.asReadonly();

  forget(): void {
    this.#note.set('');
    this.#problem.set('');
  }

  async save(): Promise<void> {
    await this.#work(say('The skins could not be saved. Try again.'), async () => {
      const skins = await this.#store.list();
      const file = new ManyFiles();
      const listed: (Listed & { readonly file: string })[] = [];
      const taken = new Set<string>();
      /* One at a time: together they may not fit in memory. */
      for (const [i, { id, updated }] of skins.entries()) {
        this.#busy.set(say('Saving {} of {}', i + 1, skins.length));
        const project = await this.#store.load(id);
        /* Deleted in another tab. */
        if (!project) continue;
        const images = new Map<string, Bytes>();
        for (const image of new Set(imagesOf(project))) {
          const blob = await this.#store.loadImage(image);
          if (blob) images.set(image, await bytesOf(blob));
        }
        const stem = folderName(project.name) || 'My_skin';
        let name = stem + END;
        for (let n = 2; taken.has(name.toLowerCase()); n++) name = `${stem}_${n}${END}`;
        taken.add(name.toLowerCase());
        file.add(name, packProject(project, images));
        listed.push({ file: name, name: project.name, updated });
      }
      file.add(SKINS, new TextEncoder().encode(JSON.stringify({ format: FORMAT, version: 1, skins: listed, brushes: await this.#store.listBrushes() })));
      const now = new Date();
      const name = `WingPainter_skins_${[now.getFullYear(), now.getMonth() + 1, now.getDate()].map((n) => `${n}`.padStart(2, '0')).join('-')}.zip`;
      saveFile(file.close(), name);
      noteCopy();
      this.#note.set(say('{} is with your downloads.', name));
    });
  }

  /** Whether a file has many skins, and not one. */
  async isOne(file: Blob): Promise<boolean> {
    const files = await filesInside(file).catch(() => null);
    return !!files?.some(({ name }) => name === SKINS || name.endsWith(END));
  }

  /** Adds the skins of a file that are not here. Those that are here never change. */
  async recover(file: File): Promise<void> {
    await this.#work(say('The skins could not be recovered. Try again.'), async () => {
      const files = await filesInside(file);
      const inside = files?.filter(({ name }) => name.endsWith(END)) ?? [];
      const index = files?.find(({ name }) => name === SKINS);
      /* The file of one skin is fine too. */
      if (files?.some(({ name }) => name === 'project.json')) inside.push({ name: file.name, size: file.size, read: () => bytesOf(file) });
      if (!inside.length && !index) {
        this.#problem.set(say(files ? 'There are no WingPainter skins in this file.' : 'This file is damaged or is not of WingPainter. Choose the one that Save all my skins gave you.'));
        return;
      }
      const now = Date.now();
      const { skins, brushes } = listFrom((await index?.read(MOST_BYTES)) ?? null, now);
      const names = (await this.#store.list()).map(({ name }) => name);
      const damaged = [...skins].flatMap(([name, skin]) => (inside.some((each) => each.name === name) ? [] : [skin.name || name]));
      const all = inside.length + damaged.length;
      let [added, same] = [0, 0];
      for (const [i, { name, read }] of inside.entries()) {
        this.#busy.set(say('Recovering {} of {}', i + 1, all));
        const listed = skins.get(name);
        const opened = await this.#open(await read(MOST_BYTES));
        if (!opened) damaged.push(listed?.name || name.replace(/\.[^.]*$/, ''));
        /* A failure of the storage is of all of them, and it stops here. */
        else if (await this.#add(opened.project, opened.images, listed?.updated ?? now, names)) added++;
        else same++;
      }
      const mine = new Set((await this.#store.listBrushes()).map(({ id }) => id));
      for (const brush of brushes) if (!mine.has(brush.id)) await this.#store.saveBrush(brush);
      if (!damaged.length) noteCopy();
      this.#note.set(
        [added || !same ? say(added === 1 ? '{} skin recovered.' : '{} skins recovered.', added) : '', same ? say(same === 1 ? '{} was already here.' : '{} were already here.', same) : '']
          .filter(Boolean)
          .join(' '),
      );
      if (damaged.length) {
        const more = damaged.length - MOST_NAMES;
        this.#problem.set(say('Damaged, so not recovered: {}.', damaged.slice(0, MOST_NAMES).join(', ')) + (more > 0 ? ` ${say('And {} more.', more)}` : ''));
      }
    });
  }

  async #open(bytes: Bytes | null) {
    try {
      if (!bytes) throw new Error('It is not as it was written.');
      const { json, images } = await unpack(new Blob([bytes]));
      const project = projectFrom(json, null);
      for (const png of images.values()) (await createImageBitmap(new Blob([png], { type: 'image/png' }))).close();
      return { project, images };
    } catch (error) {
      console.warn('A skin was not recovered.', error);
      return null;
    }
  }

  /** Says whether it was not here. */
  async #add(found: Project, images: ReadonlyMap<string, Bytes>, updated: number, names: string[]): Promise<boolean> {
    const used = new Set(imagesOf(found));
    const ids = new Map<string, string>();
    const files = new Map<string, Blob>();
    for (const [id, png] of images) {
      if (!used.has(id)) continue;
      const mine = await this.#store.loadImage(id);
      /* The image of another skin may have this name. It stays as it is, and the next time this one gets the same name again. */
      const free = !mine || sameBytes(await bytesOf(mine), png) ? id : await idFrom(png);
      ids.set(id, free);
      files.set(free, new Blob([png], { type: 'image/png' }));
    }
    let project = renameImages(found, ids);
    const mine = await this.#store.load(project.id);
    if (mine) {
      const painted = paintedIn(project);
      if (paintedIn(mine) === painted) return false;
      /* It was changed since. The one of the file goes next to it, always with the same id. */
      const id = await idFrom(new TextEncoder().encode(project.id + painted));
      if (await this.#store.load(id)) return false;
      project = { ...project, id, name: copyName(project.name, names) };
    }
    if (!(await this.#store.add(project, updated, files))) return false;
    names.push(project.name);
    return true;
  }

  async #work(problem: string, work: () => Promise<void>): Promise<void> {
    if (this.#busy()) return;
    this.forget();
    this.#busy.set(say('One moment'));
    try {
      await work();
    } catch (error) {
      console.warn('The skins were not saved or recovered.', error);
      this.#problem.set(problem);
    } finally {
      this.#busy.set('');
    }
  }
}
