import { strToU8, zipSync, type Zippable } from 'fflate';
import type { SkinFile } from './skin-files';

/** A higher level takes several times longer and saves a tenth. */
const LEVEL = 3;

export type Sheets = ReadonlyMap<string, Uint8Array<ArrayBuffer>>;

export const zipSkin = (files: readonly SkinFile[], sheets: Sheets): Uint8Array<ArrayBuffer> => {
  const contents: Zippable = {};
  for (const file of files) {
    const data = 'text' in file ? strToU8(file.text) : sheets.get(file.sheet);
    if (!data) throw new Error(`${file.path} was not painted.`);
    contents[file.path] = data;
  }
  return zipSync(contents, { level: LEVEL });
};
