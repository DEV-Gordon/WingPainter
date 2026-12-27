import { say } from '../language/language';
/** A folder that the user chose. It can only be read. */
export interface Place {
  readonly name: string;
  folder(name: string): Promise<Place | null>;
  file(name: string): Promise<File | null>;
  /** The files right inside, or only those whose name ends like that: opening each one takes its time. */
  files(ending?: string): Promise<readonly File[]>;
  /** The folders right inside. */
  folders(): Promise<readonly Place[]>;
}

const isMissing = (error: unknown) => error instanceof DOMException && (error.name === 'NotFoundError' || error.name === 'TypeMismatchError');
const orNull = async <T>(work: Promise<T>): Promise<T | null> => {
  try {
    return await work;
  } catch (error) {
    if (isMissing(error)) return null;
    throw error;
  }
};

/** From `showDirectoryPicker`. */
export const placeOfHandle = (handle: FileSystemDirectoryHandle): Place => ({
  name: handle.name,
  folder: async (name) => {
    const found = await orNull(handle.getDirectoryHandle(name));
    return found && placeOfHandle(found);
  },
  file: async (name) => {
    const found = await orNull(handle.getFileHandle(name));
    return found && found.getFile();
  },
  files: async (ending = '') => {
    const list: Promise<File>[] = [];
    for await (const entry of handle.values()) if (entry.kind === 'file' && entry.name.endsWith(ending)) list.push(entry.getFile());
    return Promise.all(list);
  },
  folders: async () => {
    const list: Place[] = [];
    for await (const entry of handle.values()) if (entry.kind === 'directory') list.push(placeOfHandle(entry));
    return list;
  },
});

const entryIn = (from: FileSystemDirectoryEntry, name: string, kind: 'getDirectory' | 'getFile') => orNull(new Promise<FileSystemEntry>((resolve, reject) => from[kind](name, {}, resolve, reject)));
const fileOf = (entry: FileSystemFileEntry) => new Promise<File>((resolve, reject) => entry.file(resolve, reject));
/** The browser gives them in parts, and an empty one at the end. */
const entriesOf = async (folder: FileSystemDirectoryEntry): Promise<readonly FileSystemEntry[]> => {
  const reader = folder.createReader();
  const all: FileSystemEntry[] = [];
  for (;;) {
    const part = await new Promise<FileSystemEntry[]>((resolve, reject) => reader.readEntries(resolve, reject));
    if (!part.length) return all;
    all.push(...part);
  }
};

/** From a folder that was dropped, in browsers that give no handle for it. */
export const placeOfEntry = (entry: FileSystemDirectoryEntry): Place => ({
  name: entry.name,
  folder: async (name) => {
    const found = await entryIn(entry, name, 'getDirectory');
    return found && placeOfEntry(found as FileSystemDirectoryEntry);
  },
  file: async (name) => {
    const found = await entryIn(entry, name, 'getFile');
    return found && fileOf(found as FileSystemFileEntry);
  },
  files: async (ending = '') => Promise.all((await entriesOf(entry)).filter(({ isFile, name }) => isFile && name.endsWith(ending)).map((one) => fileOf(one as FileSystemFileEntry))),
  folders: async () => (await entriesOf(entry)).filter(({ isDirectory }) => isDirectory).map((one) => placeOfEntry(one as FileSystemDirectoryEntry)),
});

interface Branch {
  readonly folders: Map<string, Branch>;
  readonly files: Map<string, File>;
}

const placeOfBranch = (name: string, { folders, files }: Branch): Place => ({
  name,
  folder: async (inside) => {
    const found = folders.get(inside);
    return found ? placeOfBranch(inside, found) : null;
  },
  file: async (inside) => files.get(inside) ?? null,
  files: async (ending = '') => [...files.values()].filter(({ name }) => name.endsWith(ending)),
  folders: async () => [...folders].map(([inside, branch]) => placeOfBranch(inside, branch)),
});

/** From the plain file chooser, which gives every file with its path. */
export const placeOfFiles = (list: Iterable<File>): Place => {
  const top: Branch = { folders: new Map(), files: new Map() };
  for (const file of list) {
    const path = file.webkitRelativePath.split('/');
    let branch = top;
    for (const name of path.slice(0, -1)) {
      let next = branch.folders.get(name);
      if (!next) branch.folders.set(name, (next = { folders: new Map(), files: new Map() }));
      branch = next;
    }
    branch.files.set(path.at(-1)!, file);
  }
  const [[name, chosen] = ['', top]] = top.folders;
  return placeOfBranch(name, chosen);
};

export interface GamePlace {
  /** Where the shapes are. */
  readonly resources: Place;
  /** Where the textures of the aircraft are at their full size, if it can be reached. */
  readonly textures: Place | null;
  /** Looks for `UserSkins`, which the game may make later. Null if it cannot be reached from the chosen folder. */
  readonly skins: (() => Promise<Place | null>) | null;
}

export const MATERIALS = 'dynModelDesc.bin';
const GAME = 'War Thunder';
/** From the chosen folder down to the game. */
const ABOVE = [[], [GAME], ['WarThunder'], ['common', GAME], ['steamapps', 'common', GAME], ['Steam', 'steamapps', 'common', GAME], ['SteamLibrary', 'steamapps', 'common', GAME]];
/** From a folder of the game down to the shapes. */
const WITHIN = [['base', 'res'], ['res'], []];
const TEXTURES = ['content.hq', 'hq_tex', 'res', 'hq_tex_aircrafts'];
/** Folders of the game from which the rest cannot be reached. */
const INSIDE = /^(UserSkins|UserMissions|template_.+|aircrafts|cache|compiledShaders|content\.hq|levels|locales|sound|ui|video|voice|win32|win64|Replays|Screenshots)$/i;

const walk = async (from: Place, path: readonly string[]): Promise<Place | null> => {
  let place: Place | null = from;
  for (const name of path) place = place && (await place.folder(name));
  return place;
};
const isResources = async (place: Place | null): Promise<boolean> => !!place && !!(await place.file(MATERIALS));

/** What happened and what to do. */
export class FolderError extends Error {}

/** Finds the game in the chosen folder, above it or a bit inside. */
export const findGame = async (chosen: Place): Promise<GamePlace> => {
  for (const path of ABOVE) {
    const game = await walk(chosen, path);
    const resources = game && (await walk(game, ['content', 'base', 'res']));
    if (resources && (await isResources(resources))) return { resources, textures: await walk(game, TEXTURES), skins: () => game.folder('UserSkins') };
  }
  for (const path of WITHIN) {
    const resources = await walk(chosen, path);
    if (resources && (await isResources(resources))) return { resources, textures: null, skins: null };
  }
  if (INSIDE.test(chosen.name)) throw new FolderError(say('{} is a folder inside the game. Go up and choose the one called War Thunder.', chosen.name));
  if (await walk(chosen, ['content', 'base'])) throw new FolderError(say('The game in {} is not complete. Let Steam or its launcher check its files, then choose it again.', chosen.name));
  throw new FolderError(say('War Thunder is not in {}. Choose the folder called War Thunder, which is usually in Steam, steamapps, common.', chosen.name || say('that folder')));
};
