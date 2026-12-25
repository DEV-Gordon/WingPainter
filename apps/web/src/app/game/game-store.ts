import { Injectable } from '@angular/core';
import type { Platform } from '@wingpainter/engine';
import { Dexie, type Table } from 'dexie';
import type { PictureFile } from './game-reader';

/** An aircraft that was read once. It stays in this browser, and opens without the folder of the game. */
export interface KeptAircraft {
  /** Of its platform. */
  readonly id: string;
  /** Which version of the measuring made it. */
  readonly made: number;
  /** The files of the game it came from. */
  readonly stamp: string;
  readonly platform: Platform;
  /** What had to be assumed. */
  readonly doubts: readonly string[];
  readonly shape: Blob;
  /** With the strips of the large maps, once a download has needed them. */
  readonly pictures: readonly PictureFile[];
}

/** What comes from the user's game, apart from their skins. None of it leaves this browser. */
@Injectable({ providedIn: 'root' })
export class GameStore {
  readonly #db = new Dexie('wingpainter-game');
  readonly #aircraft: Table<KeptAircraft, string>;
  readonly #folder: Table<{ readonly id: 'game'; readonly handle: FileSystemDirectoryHandle }, string>;

  constructor() {
    this.#db.version(1).stores({ aircraft: 'id', folder: 'id' });
    this.#aircraft = this.#db.table('aircraft');
    this.#folder = this.#db.table('folder');
  }

  ids = async (): Promise<string[]> => this.#aircraft.toCollection().primaryKeys();
  /** How many aircraft there are, and their bytes. */
  size = async (): Promise<{ count: number; bytes: number }> => {
    let [count, bytes] = [0, 0];
    await this.#aircraft.each(({ shape, pictures }) => {
      count++;
      bytes += shape.size + pictures.reduce((sum, { file }) => sum + file.size, 0);
    });
    return { count, bytes };
  };
  clear = async (): Promise<void> => this.#aircraft.clear();
  load = async (id: string): Promise<KeptAircraft | null> => (await this.#aircraft.get(id)) ?? null;
  save = async (aircraft: KeptAircraft): Promise<void> => void (await this.#aircraft.put(aircraft));
  change = async (id: string, changes: Partial<Pick<KeptAircraft, 'platform' | 'pictures'>>): Promise<void> => void (await this.#aircraft.update(id, changes));
  /** The user knows about them. */
  dropDoubts = async (id: string): Promise<void> => void (await this.#aircraft.update(id, { doubts: [] }));

  folder = async (): Promise<FileSystemDirectoryHandle | null> => (await this.#folder.get('game'))?.handle ?? null;
  saveFolder = async (handle: FileSystemDirectoryHandle): Promise<void> => void (await this.#folder.put({ id: 'game', handle }));
}
